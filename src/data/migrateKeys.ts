import type { GameConfig, MapTileDef } from './types';

// v14 的持钥遭遇在随机组里。旧版地图识别仍按当时的原型位置比对。
const moves=[
  ['a7','a14','a3','竹径','ty_wild_bean','锁上缺半只铜铃。竹林、两溪口、灯笼亭连着茶摊和后巷，守卫会在这几处巡逻。'],
  ['b5','b4','b1','巡哨','ty_wild_stamp','听见下班哨才开门。过悬桥，朝云廊、夜班鼓亭一带找巡哨人。'],
  ['c19','c16','c13','点卯','ty_wild_seal','凹槽里刚好能嵌一块点名木牌。去借剑台后面的院子听听点名声。'],
];
function exchange(a:MapTileDef,b:MapTileDef){
  const encounter=({kind,refId,rewardRolls,rewards,lootRolls,lootMax,chestTier,spawnChance}:MapTileDef)=>
    ({kind,refId,rewardRolls,rewards,lootRolls,lootMax,chestTier,spawnChance});
  const previous=encounter(a);
  Object.assign(a,encounter(b));Object.assign(b,previous);
}

export function oldMapReference(c:GameConfig,defaults:GameConfig){
  const m=c.maps.find(x=>x.id==='taoyuan');
  if(!m||m.tiles.some(t=>t.doors?.some(d=>d.keyGuard))||
     (m.mainStory!==undefined&&m.tiles.some(t=>t.shuffleGroup)))return defaults;
  const map=structuredClone(defaults.maps.find(x=>x.id==='taoyuan'));
  const at=(id:string)=>map.tiles.find(t=>t.id===id);
  for(const [from,to,,group,variant] of moves){
    const a=at(from),b=at(to);
    exchange(a,b);
    a.refId='ty_foe_'+from;a.enemyVariants=[variant];b.shuffleGroup=group;
  }
  return {...defaults,maps:defaults.maps.map(x=>x.id===map.id?map:x)};
}

/** 只交换原版的两张内容卡，地名、道路、自编掉落和剧情文本留在草稿中。 */
export function migrateKeys(c:GameConfig,defaults:GameConfig){
  const m=c.maps.find(x=>x.id==='taoyuan'),base=defaults.maps.find(x=>x.id==='taoyuan');
  if(!m)return;
  const tasks=m.mainStory?.tasks;
  if(Array.isArray(tasks)&&tasks.every(q=>q&&q.reward===undefined)){
    const oldGoals=['找挂铃的守卫，带半只铜铃回岔口开门，进仓看接引簿。','去桥下滩放绳梯捞锅盖，或找下班哨开哨子库。',
      '到后殿寻找点名木牌，回值房开天字内院，替锅留个座。'];
    for(const q of tasks){
      const ref=base.mainStory.tasks.find(t=>t.id===q.id);
      if(!ref)continue;
      q.reward={...ref.reward};
      if(oldGoals.includes(q.goal))q.goal=ref.goal;
    }
  }
  if(m.tiles.some(t=>t.doors?.some(d=>d.keyGuard)))return;
  const at=(id:string)=>m.tiles.find(t=>t.id===id);
  for(const [from,to,host,group,,message] of moves){
    const a=at(from),b=at(to),d=at(host)?.doors?.find(x=>x.cost?.length);
    const guard=base.tiles.find(t=>t.id===to),lock=base.tiles.find(t=>t.id===host).doors.find(x=>x.keyGuard===to);
    if(!a||!b||a.kind!=='enemy'||a.refId!=='ty_foe_'+from||b.kind!=='empty'||
      a.shuffleGroup!==group||b.shuffleGroup!==group||d?.to!==lock.to||d.cost?.[0]?.id!==lock.cost[0].id||
      !a.rewardRolls?.some(r=>r.poolId===guard.rewardRolls[0].poolId))continue;
    exchange(a,b);
    delete a.enemyVariants;delete b.shuffleGroup;
    b.refId=guard.refId;
    d.keyGuard=to;
    if(d.message===message)d.message=lock.message;
    if(!c.enemies.some(e=>e.id===b.refId)){
      c.enemies.push(structuredClone(defaults.enemies.find(e=>e.id===b.refId)));
      c.assets??={};c.assets.portraits??={};
      c.assets.portraits[b.refId]??=defaults.assets.portraits[b.refId];
    }
    if(from==='a7'&&Array.isArray(m.mainStory?.signs)){
      const s=m.mainStory.signs;
      if(s.some(t=>t.task==='ledger'&&t.at==='a4'&&t.next==='a5'&&t.mark==='铃')&&
        s.some(t=>t.task==='ledger'&&t.at==='a4'&&t.next==='a14'&&t.mark==='茶')&&s.filter(t=>t.task==='ledger').length===2)
        m.mainStory.signs=[...structuredClone(base.mainStory.signs.filter(t=>t.task==='ledger')),...s.filter(t=>t.task!=='ledger')];
    }
  }
}
