import type { MapDef, MapTileDef } from './types';

/** 只交换本区同组的配置。传送点、撤离点和关主负责通路，始终留在原地。 */
export function shuffleGroups(map:MapDef) {
  const fixed=new Set([map.startTileId,...Object.values(map.spawnByRing||{})]);
  const groups=new Map<string, MapTileDef[]>();
  for(const t of map.tiles){
    if(!t.shuffleGroup || fixed.has(t.id) || ['start','gate','extract'].includes(t.kind))continue;
    const key=t.ring+'#'+t.shuffleGroup;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(t);
  }
  return [...groups.values()];
}

/** 从各区入口沿普通道路走。按所有门均未打开计算，避免把携带钥匙的敌人放在门后。 */
export function openRoads(map:MapDef) {
  const byId=new Map(map.tiles.map(t=>[t.id,t]));
  const reached=new Set([map.startTileId,...Object.values(map.spawnByRing||{})]);
  for(const id of reached){
    const t=byId.get(id);
    if(!t||t.kind==='gate')continue;
    for(const next of t.links||[]){
      const n=byId.get(next);
      if(!n||n.ring!==t.ring||reached.has(next))continue;
      if(t.doors?.some(d=>d.to===next)||n.doors?.some(d=>d.to===id))continue;
      reached.add(next);
    }
  }
  return reached;
}
