import type { GameConfig, MapDef, MapTileDef } from './types';
import { openRoads } from './routes';

/** 门是唯一配置入口。普通材料门和可搜出的捷径继续走原来的规则。 */
export function keyLocks(map:MapDef){
  return map.tiles.flatMap(host=>(host.doors||[]).filter(d=>d.keyGuard&&d.cost?.length===1).map(d=>({
    id:d.cost[0].id, door:host.id+'>'+d.to, host, guard:map.tiles.find(t=>t.id===d.keyGuard),
    destination:map.tiles.find(t=>t.id===d.to)
  })));
}

/** 从门外出发，只走同区且不需要任何门或机关的路，至多三步。 */
function nearby(map:MapDef,host:MapTileDef,guard:MapTileDef){
  const seen=new Set([host.id]),queue=[{t:host,n:0}];
  for(const {t,n} of queue){
    if(t===guard)return true;
    if(n===3)continue;
    for(const id of t.links){
      const next=map.tiles.find(p=>p.id===id);
      if(!next||seen.has(id)||next.ring!==host.ring||t.doors?.some(d=>d.to===id)||next.doors?.some(d=>d.to===t.id))continue;
      seen.add(id);queue.push({t:next,n:n+1});
    }
  }
  return false;
}
export function checkKeyLocks(c:GameConfig,m:MapDef,fail:(msg:string)=>void){
  const locks=keyLocks(m);
  const doors=m.tiles.flatMap(t=>t.doors||[]);
  if(doors.some(d=>d.keyGuard!=null&&(!d.keyGuard||d.kind!=='normal'||d.cost?.length!==1||d.cost[0].count!==1)))
    fail('持钥精英只对应一扇单钥匙明锁');
  if(!locks.length)return;
  const reachable=openRoads(m);
  for(const {id,host,guard:g} of locks){
    const error=(msg:string)=>fail(host.id+' · '+id+' '+msg);
    const enemy=c.enemies.find(e=>e.id===g?.refId);
    if(!g||!enemy?.elite||enemy.boss||enemy.ring!==host.ring||g.kind!=='enemy'||g.shuffleGroup||g.enemyVariants?.length||
      g.spawnChance!=null||!reachable.has(host.id)||(!g.patrolRoutes&&(!reachable.has(g.id)||!nearby(m,host,g)))||
      m.mainStory?.errandRivals?.some(r=>r.from===g.refId&&m.mainStory.paths.errand.includes(g.id))){
      error('需用同区必出的持钥精英，巡逻路线不可依赖开门');continue;
    }
    if(doors.filter(d=>d.cost?.some(x=>x.id===id)).length!==1||locks.filter(l=>l.guard===g).length!==1)
      error('一把钥匙只能对应一扇门和一名精英');
    const pools=c.lootPools.filter(p=>p.entries?.some(e=>e.itemId===id));
    const rolls=(t:MapTileDef)=>Array.isArray(t.rewardRolls)?t.rewardRolls.filter(r=>pools.some(p=>p.id===r.poolId)):[];
    const list=rolls(g),entry=pools[0]?.entries;
    if(pools.length!==1||entry?.length!==1||entry[0].count!==1||!(entry[0].weight>0)||
      list.length!==1||list[0].chance!==100||!list[0].refresh)error('精英必须必掉一把专属钥匙');
    const uses=(pool?:string)=>pools.some(p=>p.id===pool);
    if(m.tiles.some(t=>t!==g&&rolls(t).length||t.rewards?.includes(id)||t.lootRolls?.some(r=>uses(r.poolId)))||
      [...c.enemies,...c.ghosts].some(e=>e.rewards?.includes(id))||
      c.events.some(e=>e.options?.some(o=>o.items?.includes(id)||uses(o.poolId)))||
      c.items.some(i=>i.afterUnlock===id)||c.balance.initialStash?.includes(id))error('不能从精英以外的途径产出');
  }
}
