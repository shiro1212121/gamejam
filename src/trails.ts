import { RINGS, activeMap } from './config';
import { G, exploredIds, observedIds, openedDoorKeys } from './state';

export function progress(ring:number) {
  const map=activeMap(),visited=new Set(exploredIds(map.id));
  const local=map.tiles.filter(t=>t.ring===ring);
  const n=local.filter(t=>visited.has(t.id)).length;
  return {area:RINGS[ring]?.name.split(' · ').pop(),n,total:local.length,complete:!!local.length&&n===local.length};
}

export interface Trail {to:string;from:string;name:string;steps:number;route:string[]}
/** 逐层走已知的区内路径。最后一格只标未探，不借路签透出内容。 */
export function trails(ring:number):Trail[] {
  const map=activeMap();
  if(ring>G.save.unlockedRing)return [];
  const byId=new Map(map.tiles.filter(t=>t.ring===ring).map(t=>[t.id,t]));
  const start=byId.get(ring?map.spawnByRing?.[ring]:map.startTileId);
  const walked=new Set(exploredIds(map.id));
  if(!start||!walked.has(start.id))return [];
  const seen=new Set(observedIds(map.id)),open=new Set(openedDoorKeys(map.id));
  const visited=new Set([start.id]);
  const todo=[{tile:start,steps:0,route:[start.label||'出发点']}];
  const result:Trail[]=[];
  for(const {tile,steps,route} of todo)for(const id of tile.links){
    const next=byId.get(id);
    if(!next||visited.has(id)||(!walked.has(id)&&!seen.has(id)))continue;
    const host=tile.doors?.some(d=>d.to===id)?tile:next.doors?.some(d=>d.to===tile.id)?next:null;
    if(host&&!open.has(host.id+'>'+(host===tile?id:tile.id)))continue;
    visited.add(id);
    if(walked.has(id))todo.push({tile:next,steps:steps+1,route:[...route,next.label||'小径']});
    else result.push({to:id,from:tile.label||'岔口',name:'未探小径',steps:steps+1,route});
  }
  return result;
}

export function trailReceipt(firstSteps:string[]) {
  if(!firstSteps?.length)return [];
  const just=new Set(firstSteps),map=activeMap();
  return [...new Set(map.tiles.filter(t=>just.has(t.id)).map(t=>t.ring))].map(ring=>{
    const p=progress(ring);
    const n=map.tiles.filter(t=>t.ring===ring&&just.has(t.id)).length;
    return `${p.area} · 新到 ${n} 格　${p.n}/${p.total}${p.complete?' · 已走遍':''}`;
  });
}
