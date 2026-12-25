import type { MapDef, MapTileDef } from './types';
import { openRoads } from './routes';

/** 连通块包括渡口、传送点和所有已经可能打开的捷径。即便在空地间折返也只算不同地块。 */
function gaps(tiles:Map<string,MapTileDef>,occupied:Set<string>){
  const seen=new Set(occupied),out:MapTileDef[][]=[];
  for(const t of tiles.values()){
    if(seen.has(t.id))continue;
    const group=[t];seen.add(t.id);
    for(const x of group)for(const id of x.links){
      if(seen.has(id)||!tiles.has(id))continue;
      seen.add(id);group.push(tiles.get(id)!);
    }
    out.push(group);
  }
  return out;
}

/** 先切断最长空路，再补各区密度。候选顺序由出发随机数给定，同分时不偏向编号小的地块。 */
export function reinforce(map:MapDef,occupied:Set<string>,candidates:MapTileDef[]){
  if(!map.encounterSpacing)return [];
  const {average,maxEmpty}=map.encounterSpacing;
  const tiles=new Map(map.tiles.map(t=>[t.id,t])),open=openRoads(map);
  const zones=[...new Set(map.tiles.map(t=>t.ring))].map(ring=>map.tiles.filter(t=>t.ring===ring));
  const free=candidates.filter(t=>open.has(t.id));
  const added:MapTileDef[]=[];
  const preference=average-1;
  const cost=(areas:MapTileDef[][])=>areas.reduce((n,a)=>n+
    Math.max(0,a.length-maxEmpty)*100+Math.max(0,a.length-preference)**2,0);
  while(true){
    const areas=gaps(tiles,occupied);
    const longest=areas.filter(a=>a.length>maxEmpty).sort((a,b)=>b.length-a.length)[0];
    const sparse=zones.filter(z=>z.filter(t=>occupied.has(t.id)).length*average<z.length);
    const target=longest||sparse[0];
    if(!target)return added;
    let best:MapTileDef,low=Infinity;
    for(const t of free){
      if(occupied.has(t.id)||!target.includes(t))continue;
      occupied.add(t.id);
      const adjacent=t.links.filter(id=>occupied.has(id)).length;
      const score=cost(gaps(tiles,occupied))+adjacent*adjacent*5+
        (sparse.some(z=>z.includes(t))?0:5);
      occupied.delete(t.id);
      if(score<low){best=t;low=score;}
    }
    if(!best)return; // 不可移动的地块组成过长空路，交给地图校验报错。
    occupied.add(best.id);
    added.push(best);
  }
}
