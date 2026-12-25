/** 随包装备回归。固定流派、部位和品质逐阶检查，再固定阶数逐品质检查。 */
import assert from 'node:assert/strict';
import {createServer} from 'vite';

// 每行依次为武器、衣服、头冠和鞋。降神武器的成长在实际神符骰上。
const fields={
  combo:['need cap','whenHit','rerollEvery rerolls','rounds extra'],
  crit:['dice bonusCap','lowHpPct','rerollEvery rerolls','flipPct uses'],
  ward:['need damagePct','carryCap','rerollEvery rerolls','rounds extra'],
  counter:['need dice cap','shieldPct','rerollEvery rerolls','extra uses'],
  poison:['ignitePct targets','firePerShield shield fireShieldCap','rerollEvery rerolls','startFire'],
  seal:['damage escalate damageCap','need shield','rerollEvery rerolls','rounds chancePct targets'],
  fortune:['attack','shield','rerolls refundCap','refundPct uses'],
  avatar:['','exitShield','rerolls sustain','startStars'],
};
const slots=['weapon','armor','trinket','shoes'];
const thresholds=new Set(['need','rerollEvery','firePerShield','escalate']);

// 不依赖骰面顺序。同一面内的重复图标各算一点，一面不能用来覆盖旧骰的两面。
function covers(before,after){
  const rest=after.slice();
  for(const icon of before){
    const index=rest.indexOf(icon);
    if(index<0)return false;
    rest.splice(index,1);
  }
  return true;
}
function canPair(before,after){
  if(!before.length)return true;
  return after.some((face,i)=>covers(before[0],face)&&canPair(before.slice(1),after.filter((_,j)=>i!==j)));
}

globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
try {
  const {DUEL,STYLES,ITEM_MAP,DICE_MAP,SLOT_LABEL,FACE_LABEL}=await load('config');
  const {activeAtOne,effectFields,specialRoles}=await load('data/duelFields');
  const {diceSlot,diceTitle,gearDieId,qualityNames,qualityKey}=await load('data/gearDice');
  const {qualityId}=await load('data/chestRules');
  const {icons}=await load('schools');
  const {spiritDie}=await load('spirits');
  const quality=q=>qualityNames[qualityKey(q)];
  const describe=faces=>faces.map(f=>f.map(icon=>FACE_LABEL[icon]).join('+')||'空').join(' / ');
  let steps=0,items=0,pairs=0;
  assert.deepEqual(STYLES.map(s=>s.id).sort(),Object.keys(fields).sort(),'请检查流派覆盖范围');
  for(const {id,name} of STYLES){
    const group=DUEL.effects[id];
    const bySlot=fields[id].map(s=>s?s.split(' '):[]);
    assert.deepEqual(bySlot.flat().sort(),Object.keys(group).sort(),name+' 的技能字段与检查清单不一致');
    for(const [i,slot] of slots.entries()){
      const label=name+' · '+SLOT_LABEL[slot],keys=bySlot[i];
      const isDivine=id==='avatar'&&slot==='weapon';
      for(let grade=1;grade<=4;grade++){
        const enabled=grade>1||activeAtOne(id);
        const step=label+' '+(grade-1)+'阶升'+grade+'阶';
        let improved=false;
        for(const key of keys){
          const values=group[key],value=values[grade-1],prior=values[grade-2];
          const field=effectFields[id][key]+' ('+key+')';
          assert.ok(Number.isInteger(value)&&value>=0,label+' '+grade+'阶 '+field+' 数值无效');
          if(!enabled)assert.equal(value,0,label+' 一阶应未启用 '+field);
          else if(key!=='sustain')assert.ok(value>0,label+' '+grade+'阶未启用 '+field);
          if(grade===1)continue;
          // 从未启用到启用时，门槛由 0 变为正数是获得技能。
          const down=thresholds.has(key)&&prior>0;
          assert.ok(down?value<=prior:value>=prior,step+' '+field+' 倒退 '+prior+' → '+value);
          if(key==='damagePct')assert.ok(value>prior,step+' 盾牌猛击伤害比例必须提高');
          improved||=value!==prior;
        }
        if(grade>1){
          assert.ok(isDivine||improved,step+' 技能没有提升，检查 '+keys.join('、'));
          steps++;
        }

        const base='ty_'+id+'_'+slot+grade;
        for(const q of [1,3,5,6]){
          const item=ITEM_MAP[qualityId(base,q)],title=label+' '+grade+'阶'+quality(q)+'装';
          if(q===6&&(grade!==4||!['weapon','armor'].includes(slot))){
            assert.equal(item,undefined,title+' 不应生成红装');
            continue;
          }
          const count=grade+(q===6?2:q===5?1:0);
          const die=gearDieId(id,diceSlot[slot],grade,q);
          assert.equal(DUEL.counts[qualityKey(q)][grade-1],count,title+' 配置骰数错误');
          assert.equal(item?.lootLevel,q,title+' 缺少装备或品质错误');
          assert.deepEqual(item.diceIds,Array(count).fill(die),title+' 基础骰数量或来源错误');
          if(q===5)assert.equal(spiritDie(base)?.id,die,title+' 器灵应沿用金装第一颗骰');
          items++;
        }
      }
    }

    const roles=[...Object.values(diceSlot),...specialRoles[id]];
    if(id==='crit')roles.push('forcedCrit');
    if(id==='avatar')for(const key of ['divineAttack','divineDefense']){
      assert.ok(roles.includes(key),'降神武器缺少'+diceTitle[key]+'骰的成长检查');
    }
    for(const role of roles){
      const resource=role==='move'||role==='search';
      const die=(g,q)=>DICE_MAP[gearDieId(id,role,g,q)];
      const title=(g,q)=>g+'阶'+quality(q);
      const compare=(from,to,strict)=>{
        const step=name+' · '+diceTitle[role]+'骰 '+title(...from)+' → '+title(...to);
        const [a,b]=[from,to].map(args=>{
          const d=die(...args);
          assert.equal(d?.faces.length,6,step+' 缺少六面骰 '+title(...args));
          return d.faces.map(f=>icons(f).filter(Boolean));
        });
        const detail=step+' ['+describe(a)+'] → ['+describe(b)+']';
        assert.ok(canPair(a,b),detail+' 无法逐面匹配为不降');
        // 降神武器按攻防神符的单骰总伤害分别判断，不能只看神名或基础骰数量。
        if(strict)assert.ok(b.flat().length>a.flat().length,detail+' 骰面没有提升');
        // 暴击鞋翻至首个含暴面。即使六面总和提高，也不能让翻暴结果倒退。
        const first=faces=>faces.find(f=>f.includes('crit'))||[];
        assert.ok(covers(first(a),first(b)),detail+' 首个含暴面倒退');
        pairs++;
      };
      for(let g=1;g<=4;g++){
        const fixed=role==='forcedCrit';
        compare([g,1],[g,3],!fixed);
        assert.deepEqual(die(g,5)?.faces,die(g,3).faces,name+' '+g+'阶'+diceTitle[role]+'金骰必须沿用蓝面');
        if(g>1){
          // 资源骰随装备升阶增加颗数，必暴骰固定全暴。一阶暴伤骰尚未启用。
          const strict=!resource&&!fixed&&!(role==='damage'&&g===2);
          for(const q of [1,3])compare([g-1,q],[g,q],strict);
        }
      }
      if(!resource)compare([4,5],[4,6],role!=='forcedCrit');
    }
  }
  console.log('装备成长通过：'+steps+' 段部位技能升阶，'+items+' 件常规品质变体，'+pairs+' 组六面匹配（含降神攻防骰）');
}finally{
  await server.close();
}
