import { DICE_MAP, DUEL } from './config';
import { gearDieId, type DieRole } from './data/gearDice';
import { G } from './state';
import type { CombatBreakdown, CombatState, DiceDef, DiceFace, EquipSlot, FaceKind, FaceResult, ItemDef, StyleId } from './types';

export type EffectCue={name:string;detail:string};
export type Roll=(die:DiceDef)=>FaceResult;
export const icons=(f:DiceFace):FaceKind[]=>f.extra?[f.icon,f.extra]:f.value?Array(f.value).fill(f.icon):[f.icon];
export const countIcons=(set:FaceResult[],k:FaceKind)=>set.reduce((n,d)=>n+icons(d.face).filter(x=>x===k).length,0);
export const countDice=(set:FaceResult[],k:FaceKind)=>set.filter(d=>icons(d.face).includes(k)).length;
export const sum=(xs:number[])=>xs.reduce((a,b)=>a+b,0);
export const trait=(d:ItemDef|undefined,key:string)=>DUEL.effects[d?.styleId]?.[key]?.[d.grade-1]??0;
export const value=(s:CombatState,slot:EquipSlot,id:StyleId,key:string)=>{
  const d=s.gear?.[slot];
  return d?.styleId===id?trait(d,key):0;
};
export const pieceDie=(item:ItemDef,role:DieRole)=>DICE_MAP[gearDieId(item.styleId,role,item.grade,item.lootLevel||1)];
export const deity=(s:CombatState)=>s.divine?DUEL.avatarNames[s.gear.weapon.grade-1]:undefined;
export const chance=(pct:number)=>pct>0&&(pct>=100||Math.random()*100<pct);
export function grantRerolls(s:CombatState,n:number){
  const gain=Math.min(Math.max(0,DUEL.rerollCap-s.rerollsLeft),n);
  s.rerollsLeft+=gain;
  return gain;
}
export function addSource(list:CombatBreakdown['attack'],name:string,value:number){
  if(value>0)list.push({name,value});
}
export const totalOf=(list:CombatBreakdown['attack'])=>list.reduce((sum,row)=>sum+row.value,0);

/** 敌人沿用自己的暴击倍率，玩家暴击按斗法配置；一颗双面骰只选中一次。 */
export function enemyPips(d:Pick<FaceResult,'face'>,hero=false){
  let damage=0,guard=0;
  for(const icon of icons(d.face)){
    if(icon==='attack'||icon==='divine')damage++;
    if(icon==='crit')damage+=hero?DUEL.critHit:2;
    if(icon==='defense')guard++;
  }
  return {damage,guard};
}

/** 常规、器灵、上轮获得和回合开始时产生的实骰。只读，不消费次数。 */
export function nextDice(s:CombatState){
  const pool=s.dice.slice(),{weapon,armor,shoes}=s.gear||{};
  const append=(item:ItemDef,role:DieRole,n:number)=>{
    if(n>0)pool.push(...Array(n).fill(pieceDie(item,role)));
  };
  if(s.turn<=trait(shoes,'rounds')&&(shoes.styleId==='combo'||shoes.styleId==='ward'))
    append(shoes,shoes.styleId==='combo'?'attack':'defense',trait(shoes,'extra'));
  if(s.hitDice)append(armor,'attack',s.hitDice);
  if(s.counterDice)append(weapon,'riposte',s.counterDice);
  if(armor?.styleId==='crit'&&G.run.hp*100<G.run.maxHp*trait(armor,'lowHpPct'))append(armor,'forcedCrit',1);
  if(!s.divine)return pool;
  // 神符只造成攻击。保留骰子的来源、品质、原部位和索引，器灵也随之变身。
  return pool.map(d=>{
    const role=d.type==='attack'?'divineAttack':'divineDefense';
    const die=DICE_MAP[gearDieId('avatar',role,d.grade||weapon.grade,d.quality||weapon.lootLevel||1)];
    return d.spirit?{...die,spirit:d.spirit,name:d.name+'·神符'}:die;
  });
}

/** 不对重投或反复打开预览重新抽签。火附在敌骰槽位，关主切换招式时休眠的槽位不会掉层。 */
export function opening(s:CombatState,foeCount:number){
  const first=s.turn===1,wear=s.gear?.shoes;
  s.opening={};s.refund=false;
  s.stars??=0;
  if(first)s.stars+=value(s,'shoes','avatar','startStars');
  if(!s.divine&&s.gear?.weapon?.styleId==='avatar'&&s.stars>=DUEL.avatarStars){
    s.divine=true;
    s.opening.divine=deity(s);
    s.opening.rerolls=grantRerolls(s,value(s,'trinket','avatar','rerolls'));
    s.divineRefundTurns=value(s,'trinket','avatar','sustain');
  }else if(s.divine&&s.divineRefundTurns>0){
    s.opening.rerolls=grantRerolls(s,1);
    s.divineRefundTurns--;
  }
  s.fires??=[];
  while(s.fires.length<foeCount)s.fires.push(0);
  if(first&&foeCount){
    const n=value(s,'shoes','poison','startFire');
    for(let i=0;i<n;i++)s.fires[Math.floor(Math.random()*foeCount)]++;
    s.opening.fire=n;
  }
  if(wear?.styleId==='seal'&&s.turn<=trait(wear,'rounds')&&chance(trait(wear,'chancePct')))
    s.opening.seals=trait(wear,'targets');
}
export function lockTargets(s:CombatState,hero:FaceResult[],foe:FaceResult[]){
  s.targets=foe.map((_,i)=>i).filter(i=>foe[i].face.icon!=null);
  const pool=nextDice(s),n=foe.length;
  if(s.opening.seals||pool.some(d=>d.faces.some(f=>icons(f).includes('seal')))){
    for(let i=s.targets.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [s.targets[i],s.targets[j]]=[s.targets[j],s.targets[i]];
    }
  }
  s.ignite=chance(value(s,'weapon','poison','ignitePct'));
  const max=pool.reduce((total,d)=>total+Math.max(...d.faces.map(f=>icons(f).filter(k=>k==='poison').length)),0);
  s.sparks=Array.from({length:max},()=>Math.floor(Math.random()*n));
  if(s.ignite){
    const targets=foe.map((_,i)=>i);
    for(let i=0;i<value(s,'weapon','poison','targets')&&targets.length;i++)
      s.sparks.push(targets.splice(Math.floor(Math.random()*targets.length),1)[0]);
  }
  const shoes=s.gear?.shoes;
  if(shoes?.styleId==='crit'&&(s.shoeUses||0)<trait(shoes,'uses')){
    const candidates=hero.filter(d=>!icons(d.face).includes('crit')&&d.die.faces.some(f=>icons(f).includes('crit')));
    const chosen=candidates.find(d=>!d.face.icon)||candidates[0];
    if(chosen&&chance(trait(shoes,'flipPct'))){
      const index=chosen.die.faces.findIndex(f=>icons(f).includes('crit'));
      Object.assign(chosen,{face:chosen.die.faces[index],index,upgraded:true});
      s.shoeUses=(s.shoeUses||0)+1;
      s.opening.flipped=true;
    }
  }
}

/** 追击按有攻的实骰计数。每投出一颗只检查一次，追击命中也能继续凑数。 */
export function followDice(s:CombatState,base:FaceResult[],b:CombatBreakdown,roll?:Roll) {
  const hero=base.map(d=>({...d})),w=s.gear?.weapon;
  const need=value(s,'weapon','combo','need');
  let hits=countDice(hero,'attack');
  if(need){
    const cap=trait(w,'cap');
    while(hits>=need&&b.comboChases<cap){
      hits-=need;b.comboChases++;
      if(roll){
        const d=roll(pieceDie(w,'chase'));
        if(icons(d.face).includes('attack'))hits++;
        hero.push({...d,bonus:'combo'});
      }
    }
  }
  if(countIcons(hero,'crit')){
    b.critChases=value(s,'weapon','crit','dice');
    if(roll)for(let i=0;i<b.critChases;i++)hero.push({...roll(pieceDie(w,'damage')),bonus:'crit'});
  }
  b.critUpgraded=hero.some(d=>d.upgraded);
  return hero;
}

/** 头冠只读取已确认的骰面或结算结果。超出持有上限的次数不储存，后续仍可继续得到。 */
export function crownReward(s:CombatState,hero:FaceResult[],sealed:number,burn:number){
  const d=s.gear?.trinket;
  if(!d?.styleId)return 0;
  let progress=0;
  switch(d.styleId){
    case 'fortune':return grantRerolls(s,Math.min(trait(d,'refundCap'),countDice(hero,'star')*trait(d,'rerolls')));
    case 'combo':progress=hero.filter(v=>v.bonus==='combo').length;break;
    case 'counter':progress=hero.filter(v=>v.die.special==='riposte').length;break;
    case 'crit':progress=countIcons(hero,'crit');break;
    case 'ward':progress=countDice(hero,'defense');break;
    case 'seal':progress=sealed;break;
    case 'poison':progress=burn;break;
  }
  const each=trait(d,'rerollEvery');
  if(!each)return 0;
  const total=(s.crownCount||0)+progress;
  s.crownCount=total%each;
  return grantRerolls(s,Math.floor(total/each)*trait(d,'rerolls'));
}

/** 同一次受击只计一次。盾挡与扣血都计入反击，获得的骰子只用于下一轮。 */
export function chargeReturn(s:CombatState,damage:number){
  const w=s.gear?.weapon,shoes=s.gear?.shoes;
  s.hitDice=damage>0?value(s,'armor','combo','whenHit'):0;
  s.counterDice=0;
  const need=value(s,'weapon','counter','need');
  if(!need||damage<need)return;
  const base=Math.floor(damage/need)*trait(w,'dice'),cap=trait(w,'cap');
  s.counterDice=Math.min(cap,base);
  if(shoes?.styleId==='counter'&&s.counterDice>0&&s.counterDice<cap&&(s.shoeUses||0)<trait(shoes,'uses')){
    s.counterDice=Math.min(cap,s.counterDice+trait(shoes,'extra'));
    s.shoeUses=(s.shoeUses||0)+1;
  }
}
