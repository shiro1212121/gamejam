import type { GameConfig, MapDef, MapTileDef } from './types';
import { reinforce } from './encounterSpacing';
import { openRoads, shuffleGroups } from './routes';

export type Placement={source:MapTileDef;sites:string[]};
export const patrolMap=(m:MapDef)=>m.tiles.some(t=>t.patrolRoutes?.length);

/** 先排巡逻和奇遇。两者占用抵达时的交互，搜集另排。校验时不给随机数。 */
export function placements(m:MapDef,present:Set<string>,groups=shuffleGroups(m)) {
  const requests:Placement[]=[];
  for(const source of m.tiles){
    if(!present.has(source.id))continue;
    if(source.patrolRoutes?.length){
      for(const sites of source.patrolRoutes)requests.push({source,sites});
    }else if(source.shuffleGroup&&source.kind!=='empty'){
      const group=groups.find(g=>g.includes(source))||[];
      requests.push({source,sites:group.map(t=>t.id)});
    }
  }
  return requests;
}

/** 候选重叠时把已安排的遭遇挪到它的其他候选点。不能静默吞掉精英或奇遇。 */
export function matchSites(entries:Placement[],order:(s:string[])=>string[]=s=>s) {
  const assigned=new Map<string,Placement>();
  const choices=entries.map(q=>({...q,sites:order(q.sites)}));
  function fit(q:Placement,seen:Set<string>){
    for(const id of q.sites){
      if(seen.has(id))continue;
      seen.add(id);
      const other=assigned.get(id);
      if(other&&!fit(other,seen))continue;
      assigned.set(id,q);
      return true;
    }
    return false;
  }
  for(const q of choices)if(!fit(q,new Set()))return;
  return assigned;
}
export function checkPatrols(c:GameConfig,m:MapDef,fail:(msg:string)=>void) {
  if(!patrolMap(m)&&!m.tiles.some(t=>t.patrolRoutes!=null))return;
  const open=openRoads(m),tiles=new Map(m.tiles.map(t=>[t.id,t]));
  const spawns=new Set([m.startTileId,...Object.values(m.spawnByRing||{})]);
  const guards=new Set(m.tiles.flatMap(t=>(t.doors||[]).map(d=>d.keyGuard).filter(Boolean)));
  let invalid=false;
  const error=(msg:string)=>{invalid=true;fail(msg);};
  for(const t of m.tiles){
    const routes=t.patrolRoutes;
    if(routes==null){
      if(t.shuffleGroup&&(t.kind==='enemy'||t.kind==='ghost'))error(t.id+' 随机战斗需要巡逻路线');
      continue;
    }
    if(!['enemy','ghost'].includes(t.kind)||!Array.isArray(routes)||!routes.length||
        guards.has(t.id)&&routes.length!==1||routes.length>1&&t.lootRolls?.some(r=>!r.refresh)){
      error(t.id+' 巡逻仅用于战斗，持钥精英和一次性箱子只能安排一队');
      continue;
    }
    for(const row of routes){
      if(!Array.isArray(row)||!row.length||new Set(row).size!==row.length){
        error(t.id+' 巡逻候选点缺失或重复');continue;
      }
      for(const id of row){
        const d=tiles.get(id);
        if(!d||d.ring!==t.ring||!open.has(id)||spawns.has(id)||!d.patrolRoutes&&!d.shuffleGroup||
          ['start','gate','extract'].includes(d.kind))error(t.id+' 巡逻需在同区无门可达的普通地块 '+id);
      }
    }
  }
  if(invalid)return;
  const spacing=m.encounterSpacing;
  if(spacing){
    if(!Number.isInteger(spacing.average)||spacing.average<2||!Number.isInteger(spacing.maxEmpty)||
       spacing.maxEmpty<spacing.average-1||!Array.isArray(spacing.reserves)){
      fail('巡逻间距需要正整数，连续空格上限不小于平均间距减一');return;
    }
    for(const ring of new Set(m.tiles.map(t=>t.ring))){
      const reserve=spacing.reserves[ring],source=tiles.get(reserve?.source);
      const foe=c.enemies.find(e=>e.id===source?.refId);
      const pool=c.lootPools.find(p=>p.id===reserve?.poolId);
      if(!source?.patrolRoutes||source.ring!==ring||!foe||foe.elite||foe.boss||
         !pool?.entries.some(e=>e.weight>0&&c.items.some(i=>i.id===e.itemId&&i.kind==='material'&&
          (i.grade??1)<=(c.rings[ring]?.chestGradeMax??1)))||pool?.entries.some(e=>c.items.find(i=>i.id===e.itemId)?.kind!=='material'))
        fail('巡逻补位需要本区普通怪和材料库 '+ring);
    }
    const movable=m.tiles.filter(t=>t.shuffleGroup||t.patrolRoutes);
    if(!reinforce(m,new Set(m.tiles.filter(t=>t.kind==='gate').map(t=>t.id)),movable))
      fail('地图含无法补足巡逻的连续空地');
  }
  const all=new Set(tiles.keys());
  if(!matchSites(placements(m,all)))fail('巡逻与奇遇的候选点冲突，无法全部放下');
  for(const ring of new Set(m.tiles.map(t=>t.ring))){
    const area=m.tiles.filter(t=>t.ring===ring);
    const sites=area.filter(t=>t.patrolRoutes||t.shuffleGroup);
    const demand=sites.reduce((n,t)=>n+(t.lootMax>0?(t.patrolRoutes?.length||1):0),0);
    if(demand>sites.length)fail('本区独立搜集点不足 '+ring);
  }
}
