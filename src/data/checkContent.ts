import { checkQuestItems, checkStory } from './story';
import { checkKeyLocks } from './keyLocks';
import { openRoads, shuffleGroups } from './routes';
import { chestCap, chestTiers, defaultQuality, regionalItem } from './chestRules';
import { lootLights } from '../art/lootLight';
import { STYLE_IDS, type EventDef } from '../types';
import type { GameConfig } from './types';

type Issue=(scope:string,msg:string)=>void;
const positive=(n:unknown)=>Number.isSafeInteger(n) && Number(n)>0;
const grade=(n:unknown)=>positive(n)&&Number(n)<=4;

/** 配置校验的一部分，专门核对新内容之间的交叉引用。 */
export function checkContent(c:GameConfig,err:Issue,warn:Issue) {
  checkQuestItems(c,msg=>err('任务',msg));
  const items=new Map(c.items.map(d=>[d.id,d]));
  const styles=new Set((c.styles||[]).map(s=>s.id));
  const actions=new Map(c.events.map(e=>[e.id,e]));
  const pools=new Set(c.lootPools.map(p=>p.id));
  const enemies=new Map(c.enemies.map(e=>[e.id,e]));
  const stories=new Map((c.eventPools||[]).map(p=>[p.id,p]));
  const dice=[...c.diceDefs,...Object.values(c.dice.bare)];
  const quality=c.balance?.chestQualityByHits;
  if(!Array.isArray(quality)||quality.length!==defaultQuality.length||
    defaultQuality.some((_,i)=>!positive(quality[i])||quality[i]>lootLights.length||i>0&&quality[i]<quality[i-1]))
    err('宝箱','请按 0 到 7 个搜集面填写八档品质，每档取 1 至 6 的整数，命中更多时品质不能降低');
  for(const [index,ring] of (c.rings||[]).entries()){
    if(!grade(chestCap(ring,index)))err('圈层 · '+index,'宝箱最高品阶应为 1 至 4 的整数');
  }
  const retries=(n:number|undefined,scope:string)=>{
    if(n!==undefined&&(!Number.isSafeInteger(n)||n<0))err(scope,'每趟搜集重骰次数应为非负整数');
  };
  const nonnegative=(n:number)=>Number.isSafeInteger(n)&&n>=0;
  if(!nonnegative(c.balance?.combatRerolls))err('斗法','每场重投次数应为非负整数');
  if(!nonnegative(c.balance?.qualityManaSave)||c.balance.qualityManaSave>20)
    err('宝箱','无战斗骰装备每品省灵力的百分点应为 0 到 20 的整数');
  for(const t of c.techniques||[]){
    const scope='心法 · '+t.id;
    retries(t.chestRerolls,scope);
    if(t.combatRerolls!==undefined&&!nonnegative(t.combatRerolls))err(scope,'每场额外重投次数应为非负整数');
    if(t.rerollShield!==undefined&&!nonnegative(t.rerollShield))err(scope,'每次重投增加的护盾应为非负整数');
  }
  function common(id:string,scope:string) {
    const d=items.get(id);
    if(d?.exclusiveEventId)err(scope,`${d.name} 只能从事件 ${d.exclusiveEventId} 取得`);
  }
  for(const s of c.styles||[]) {
    const scope='流派 · '+s.id;
    if(!STYLE_IDS.includes(s.id))err(scope,'未定义这种流派机制');
    if(!s.name || !s.unit || !s.desc)err(scope,'需要名称、计数单位和效果说明');
    if(!c.diceColors.some(x=>x.id===s.colorId))err(scope,'找不到骰面颜色 '+s.colorId);
    if(!c.techniques.some(t=>t.id===s.techniqueId))err(scope,'找不到配套心法 '+s.techniqueId);
    if(s.trainingSteps!=null&&!grade(s.trainingSteps))err(scope,'心法提升档数应为 1 到 4 的整数');
    if(!positive(s.threshold))err(scope,'触发阈值必须是正整数');
    if(!Array.isArray(s.caps)||s.caps.length!==5||s.caps.some(x=>!positive(x)))err(scope,'需要按一到五档填五个正整数');
    else {
      if(['combo','crit'].includes(s.id)&&s.caps.some(x=>x>32))err(scope,'单回合追投最多 32 枚');
      if(s.caps.some((x,i)=>i&&x<s.caps[i-1]))warn(scope,'较高件数或心法降低了效果上限');
    }
    const tierDice=(ids:string[],type:'attack'|'defense')=>{
      if(!Array.isArray(ids)||ids.length!==4||ids.some(id=>!c.diceDefs.some(d=>d.id===id&&d.type===type)))
        err(scope,(type==='attack'?'追加或神明攻击':'神明防御')+'骰需逐阶指定四个有效的同类骰 ID');
    };
    if(['combo','crit','avatar'].includes(s.id))tierDice(s.bonusDice,'attack');
    if(s.id==='avatar')tierDice(s.guardDice,'defense');
  }
  const battlePool=(ids:string[])=>Array.isArray(ids)&&ids.length>0&&ids.every(id=>
    c.diceDefs.some(d=>d.id===id&&(d.type==='attack'||d.type==='defense')));
  for(const e of c.enemies) {
    if(e.techniqueId){
      const scope='敌人心法 · '+e.id;
      if(!c.techniques.some(t=>t.id===e.techniqueId))err(scope,'心法不存在 '+e.techniqueId);
      if(!Number.isInteger(e.techniqueChance)||e.techniqueChance<1||e.techniqueChance>100)err(scope,'领悟概率应为 1 至 100 的整数');
      if(e.ring!=null&&e.ring<c.balance.techniqueStartRing)warn(scope,'低于心法起始圈层，在该区域不会生效或掉落');
    }
    const a=e.signature;
    if(a==null)continue;
    const scope='敌人招式 · '+e.id;
    if(typeof a.name!=='string'||!a.name.trim())err(scope,'需要招式名称');
    if(!positive(a.at)||!positive(a.period))err(scope,'首次回合、招式间隔必须为正整数');
    if(!battlePool(a.diceIds))err(scope,'替换骰池需要有效的攻击或防御骰');
    if(a.halfHp!=null){
      if(!positive(a.halfHp.period))err(scope,'半血后的招式间隔必须为正整数');
      if(!battlePool(a.halfHp.diceIds))err(scope,'半血伏身骰池需要有效的攻击或防御骰');
    }
  }
  for(const d of dice) {
    if(d.id?.startsWith('@箱'))err('骰子','@箱 前缀保留给宝箱品质强化骰');
    if((d.type==='move'||d.type==='search')&&d.faces?.some(f=>f?.extra))err('骰子',d.name+' 的资源骰只支持单图标');
  }
  for(const it of c.items) {
    const scope='道具 · '+it.id;
    if(it.id?.startsWith('@箱')||it.baseId!=null)err(scope,'@箱 前缀和 baseId 由开箱时的品质版本使用，请填写原款');
    retries(it.chestRerolls,scope);
    if(it.chestRerolls&&it.kind!=='equipment')err(scope,'增加重骰次数需要是可穿戴的装备');
    if(it.grade!=null&&!grade(it.grade))err(scope,'品阶应在 1 到 4');
    if(it.lootLevel!=null&&(!positive(it.lootLevel)||it.lootLevel>lootLights.length))
      err(scope,'光球等级应为 1 到 '+lootLights.length+' 的整数，也可留空跟随品阶');
    if(it.styleId && (!styles.has(it.styleId)||it.kind!=='equipment'||it.slot==='backpack'||!it.slot||!grade(it.grade)))
      err(scope,'流派只适用于有品阶的武器、衣服、鞋或饰品，需要有效的流派 ID');
    if(it.refine && (it.kind!=='material'||!grade(it.grade)))err(scope,'修行用料需要分阶材料');
    if(it.recipe&&(it.kind!=='consumable'||!grade(it.grade)||!positive(it.hpRestore)||!nonnegative(it.manaRestore)))
      err(scope,'食物需设置食材品阶、正整数回血量及非负整数回灵量');
    if(it.kind==='consumable'&&[it.hpRestore,it.manaRestore].some(n=>n!=null&&!nonnegative(n)))err(scope,'食物回复量无效');
    if(it.afterUnlock){
      const next=items.get(it.afterUnlock);
      if(it.kind!=='material'||next?.kind!=='material'||it.id===it.afterUnlock)err(scope,'开门后的替代物需为其他材料');
      common(it.afterUnlock,scope);
    }
    if(it.exclusiveEventId&&!actions.get(it.exclusiveEventId)?.options?.some(o=>o.items?.includes(it.id)))
      err(scope,'专属道具在指定事件里没有对应的发放选项');
  }
  for(const u of c.balance.upgradeDefs){
    if(!Array.isArray(u.needs)||u.needs.length!==u.max||
        u.needs.some(list=>!Array.isArray(list)||list.some(n=>!grade(n?.grade)||!positive(n?.count))||
          new Set(list.map(n=>n.grade)).size!==list.length))
      err('修行',u.name+' 需逐级填写有效用料，同一级不能重复指定同阶材料');
    else if(c.maps.some(m=>m.useStock)&&u.needs.flat().some(n=>!c.items.some(d=>d.refine&&d.grade===n.grade)))
      err('修行',u.name+' 需要的同阶材料没有定义');
    if((u.key==='health'||u.key==='mana'||u.key==='recovery')&&(!Array.isArray(u.gains)||u.gains.length!==u.max||!u.gains.every(positive)))
      err('修行',u.name+' 需逐级设置正整数增量');
  }
  for(const id of c.balance.initialStash||[])common(id,'初始装备');
  for(const e of [...c.enemies,...c.ghosts])for(const id of e.rewards||[])common(id,e.name);
  for(const p of c.lootPools) {
    if(p.favor!=null&&p.favor!=='fixed'&&!(Number.isFinite(p.favor)&&p.favor>0))err('道具库',p.id+' 的定向倍率无效');
    for(const e of p.entries||[])common(e.itemId,'道具库 · '+p.id);
  }
  function checkEvent(e:EventDef) {
    const scope='事件 · '+e.id;
    if(e.sideStory!=null&&typeof e.sideStory!=='boolean')err(scope,'外传标记应为开关');
    if(e.sideStory&&!e.after)err(scope,'外传第一集需要指定前作结局');
    if(e.after) {
      const prev=actions.get(e.after);
      if(!prev)err(scope,'找不到前集 '+e.after);
      else if(e.sideStory){
        if(!e.series||!prev.series||e.series===prev.series)err(scope,'外传和前作需要各自的系列名');
        if(c.events.some(other=>other!==e&&other.after===prev.id))
          err(scope,'外传需要接在前作结局，且同一结局只能开启一条外传');
      }else if(!e.series||e.series!==prev.series)err(scope,'前后集的系列名必须相同');
      if(e.recaps&&(!Array.isArray(e.recaps)||e.recaps.length!==prev?.options?.length))
        err(scope,'回顾条数需要与前集选项数相同');
      const visited=new Set<string>();
      for(let next=e;next?.after;next=actions.get(next.after)) {
        if(visited.has(next.id)){err(scope,'前置事件形成循环');break;}
        visited.add(next.id);
      }
    }
    if(e.options?.length&&e.options.every(o=>o.hpCost||o.manaCost||o.wearStyle||o.fromChoice!=null))err(scope,'至少要有一个无消耗选项，且不要求穿戴或特定前情，以免卡住');
    for(const o of e.options||[]) {
      if(o.effect!=='nothing'&&(!Number.isSafeInteger(o.value)||o.value<0))err(scope,'效果值应是非负整数');
      if(o.items!==undefined&&!Array.isArray(o.items)){err(scope,'物品奖励必须是列表');continue;}
      for(const id of o.items||[]){
        const d=items.get(id);
        if(!d)err(scope,'奖励道具不存在 '+id);
        else if(d.exclusiveEventId&&d.exclusiveEventId!==e.id)common(id,scope);
      }
      if(o.poolId&&!pools.has(o.poolId))err(scope,'奖励池不存在 '+o.poolId);
      if([o.manaCost,o.hpCost].some(n=>n!=null&&(!Number.isSafeInteger(n)||n<0)))err(scope,'选项代价应为非负整数');
      if(o.fromChoice!=null&&(!positive(o.fromChoice)||!e.after||o.fromChoice>(actions.get(e.after)?.options?.length||0)))
        err(scope,'前集选项编号超出范围，请指定前集并选择实际存在的选项');
      if(o.wearStyle!=null&&!styles.has(o.wearStyle))err(scope,'选项穿戴流派不存在');
      if(o.check?.loanDieId!=null&&!c.diceDefs.some(d=>d.id===o.check.loanDieId&&d.type===o.check.type))
        err(scope,'借用骰须存在且与检定类型一致');
      if(o.check&&(!['move','search'].includes(o.check.type)||!positive(o.check.need)||!o.check.miss))
        err(scope,'检定需指定资源骰、正整数目标和未通过时的反馈');
    }
  }
  for(const e of actions.values())checkEvent(e);
  for(const p of stories.values()){
    if(!Array.isArray(p.events)||!p.events.length){err('事件池',p.id+' 缺少候选');continue;}
    if(p.events.length!==new Set(p.events).size)err('事件池',p.id+' 有重复事件');
    for(const id of p.events)if(!actions.has(id))err('事件池',p.id+' 引用了不存在的事件 '+id);
    if(!p.events.some(id=>actions.has(id)&&!actions.get(id).after))err('事件池',p.id+' 缺少无前置的候选');
  }
  for(const m of c.maps) {
    const scope='地图 · '+m.id;
    checkStory(c,m,msg=>err(scope,msg));
    checkKeyLocks(c,m,msg=>err(scope,msg));
    const tiles=new Map(m.tiles.map(t=>[t.id,t]));
    const roads=openRoads(m),groups=shuffleGroups(m);
    const mobile=new Set(groups.flat());
    const keys=new Set(m.tiles.flatMap(t=>(t.doors||[]).flatMap(d=>(d.cost||[]).map(i=>i.id))));
    const keyPools=new Set(c.lootPools.filter(p=>p.entries?.some(e=>keys.has(e.itemId))).map(p=>p.id));
    for(const group of groups){
      const n=group.filter(t=>t.kind==='enemy'||t.kind==='ghost').length;
      const name=group[0].shuffleGroup;
      if(n>group.filter(t=>roads.has(t.id)).length)err(scope,`随机组 ${name} 的战斗格太多，必须能沿本区无门道路抵达所有战斗`);
      if(group.length===1)warn(scope,`随机组 ${name} 只有一个落点，内容无法换位置`);
    }
    if(m.landmarks!=null&&!Array.isArray(m.landmarks))err(scope,'预告地标必须是列表');
    else for(const h of m.landmarks||[]){
      const a=tiles.get(h.from),b=tiles.get(h.to);
      if(!a||!b||a===b||!h.hint||!['gap','door'].includes(h.kind)){err(scope,'无效的预告地标 '+h.from+' → '+h.to);continue;}
      const via=h.returnPath;
      if(via!=null&&(!Array.isArray(via)||via.length>0&&(
        via.length<2||via.at(-1)!==h.to||new Set(via).size!==via.length||
        via.some((id,i)=>!tiles.has(id)||i>0&&!tiles.get(via[i-1])?.links.includes(id))||
        h.kind==='door'&&via.at(-2)!==h.from)))err(scope,a.id+' 的回收路线需要逐格相连、不可重复并以地标为终点。锁箱应从对应门前进入');
      const door=a.doors?.find(x=>x.to===b.id)||b.doors?.find(x=>x.to===a.id);
      if(h.kind==='door'&&(!door||door.kind!=='normal'))err(scope,a.id+' 的门提示缺普通门');
      if(h.kind==='gap'&&a.links.includes(b.id)&&door?.kind!=='secret')err(scope,a.id+' 的隔断已有可见路径');
    }
    for(const t of m.tiles) {
      if(t.shuffleGroup!=null&&(typeof t.shuffleGroup!=='string'||t.shuffleGroup!==t.shuffleGroup.trim()))err(scope,t.id+' 随机组名要填文字，去掉首尾空白');
      if(t.shuffleGroup&&!mobile.has(t))err(scope,t.id+' 是起点、落点、关主或撤离点，不能参与随机分配');
      if(t.spawnChance!=null&&(!t.shuffleGroup||!Number.isFinite(t.spawnChance)||t.spawnChance<0||t.spawnChance>100))
        err(scope,t.id+' 出现率仅供随机组使用，范围为 0 到 100');
      if(t.spawnChance<100&&(t.rewards?.some(id=>keys.has(id))||Array.isArray(t.rewardRolls)&&t.rewardRolls.some(r=>keyPools.has(r.poolId))))
        err(scope,t.id+' 负责掉落开门道具，出现率必须为 100%');
      if(t.enemyVariants!=null){
        if(t.kind!=='enemy'||!Array.isArray(t.enemyVariants)||!t.refId)err(scope,t.id+' 备选敌人需要先设普通敌人的引用');
        else {
          const all=[t.refId,...t.enemyVariants];
          if(new Set(all).size!==all.length)err(scope,t.id+' 备选敌人不能重复');
          for(const id of all){
            const e=enemies.get(id);
            if(!e||e.boss||e.ring!=null&&e.ring!==t.ring)err(scope,t.id+' 要选同圈层普通敌人，检查 '+id);
          }
        }
      }
      if([t.label,t.sign,t.waymark].some(s=>s!=null&&typeof s!=='string'))err(scope,t.id+' 地名、路条和路签应填文字');
      if(typeof t.waymark==='string'&&[...t.waymark].length>9)warn(scope,t.id+' 选路短签建议控制在九字内');
      if(t.eventPoolId&&(t.kind!=='event'||!stories.has(t.eventPoolId)))err(scope,t.id+' 事件池无效');
      if(t.eventPoolId&&t.refId)warn(scope,t.id+' 设置了事件池，直连事件将不生效');
      if(t.chestTier!==undefined&&!Object.hasOwn(chestTiers,t.chestTier))err(scope,t.id+' 的宝箱等级应为 low、medium 或 high');
      const cap=chestCap(c.rings?.[t.ring],t.ring);
      if(Array.isArray(t.lootRolls))for(const [i,r] of t.lootRolls.entries()){
        const pool=c.lootPools.find(p=>p.id===r.poolId);
        if(pool&&r.chance>0&&t.lootMax>0&&!pool.entries?.some(e=>e.count>0&&e.weight>0&&regionalItem(items.get(e.itemId),cap)))
          err(scope,t.id+' 的道具库 '+pool.id+' 在当地没有可开出的物品，最高 '+cap+' 阶');
        if(r.rotating!=null&&typeof r.rotating!=='boolean')err(scope,t.id+' 的特产标记只接受开关');
        if(!r.rotating)continue;
        const entry=pool?.entries?.[0];
        const used=t.lootRolls.slice(0,i).reduce((n,a)=>n+(a.max??Infinity),0);
        if(!m.useStock||t.kind!=='empty'||i!==t.lootRolls.length-1||!(t.lootMax>=used+1))
          err(scope,t.id+' 特产需在分阶修行地图的空地，放在搜集末尾并预留一个额度');
        if(!r.refresh||r.max!==1||r.chance!==100||pool?.entries?.length!==1||entry?.count!==1||!items.get(entry?.itemId)?.refine)
          err(scope,t.id+' 特产需 100% 刷新、上限 1、库里只有一份修行用料');
      }
      if(t.rewardRolls!=null&&!Array.isArray(t.rewardRolls))err(scope,t.id+' 胜利奖池必须是列表');
      else if(t.rewardRolls?.length){
        if(!['gate','enemy','ghost'].includes(t.kind))err(scope,t.id+' 没有战斗，不能配置胜利奖池');
        for(const r of t.rewardRolls){
          if(!pools.has(r.poolId)||!(r.chance>=0&&r.chance<=100))err(scope,t.id+' 的胜利奖池或概率无效');
          if(r.rotating)err(scope,t.id+' 特产只能放在搜集奖励内');
          if(!r.refresh||(r.max??1)!==1)err(scope,t.id+' 的胜利奖励每局可领，单条抽一次');
        }
      }
      for(const id of t.rewards||[])common(id,scope+' · '+t.id);
    }
  }
}
