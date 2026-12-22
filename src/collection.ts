import { EQUIP_SLOTS, ITEM_MAP, STYLES, activeMap } from './config';
import { chestEntries, poolEntries } from './loot';
import { G, defOf, exhaustedLootKeys, exploredIds, saveGame } from './state';
import type { CollectionGain, EquipSlot, ItemDef, TileLootRoll } from './types';
import type { MapTileDef } from './data/types';

export const outfitSlots=EQUIP_SLOTS.filter(slot=>slot!=='backpack');

/** 对比本趟所得时计入出门前就有的装备。 */
function priorGear(){
  return [...G.save.vault,...G.save.stash,...G.save.worn].map(defOf)
    .concat(G.run.active?(G.run.broughtIds||[]).map(id=>ITEM_MAP[id]):[]);
}
export function collection(styleId:string,items=priorGear()) {
  return outfitSlots.map(slot=>{
    const matches=items.filter(d=>d?.slot===slot&&d.styleId===styleId);
    const best=matches.sort((a,b)=>b.grade-a.grade||(b.lootLevel??1)-(a.lootLevel??1))[0];
    return {slot,best,count:matches.length};
  });
}

/** 在随身物品归还前计算，保证同一栏最多出现一条本趟进步。 */
export function collectionGains(fresh:ItemDef[]):CollectionGain[] {
  const prior=priorGear();
  const gains:CollectionGain[]=[];
  for(const style of STYLES){
    if(!fresh.some(d=>d?.styleId===style.id))continue;
    const old=collection(style.id,prior),next=collection(style.id,[...prior,...fresh]);
    const slots=next.flatMap(({best},i)=>{
      const before=old[i].best?.grade||0;
      const beforeQuality=old[i].best?.lootLevel??1;
      if(best?.grade>before)return [{itemId:best.id,before}];
      if(best && best.grade===before && (best.lootLevel??1)>beforeQuality)
        return [{itemId:best.id,before,beforeQuality}];
      return [];
    });
    if(slots.length)gains.push({styleId:style.id,held:next.filter(row=>row.best).length,slots});
  }
  return gains.sort((a,b)=>Number(b.styleId===G.save.focus)-Number(a.styleId===G.save.focus));
}

export interface Source {
  id:string;
  name:string;
  ring:number;
  slot:EquipSlot;
  grades:number[];
  fixed:boolean;
  action:'搜集'|'战胜';
}
const sourceKey=(mapId:string,tileId:string)=>JSON.stringify([mapId,tileId]);
const areaKey=(mapId:string,ring:number,action:Source['action'])=>JSON.stringify([mapId,ring,action]);

/** 以搜出为准。即使行囊满了，玩家也见过这件装备。 */
export function rememberGear(tileId:string,itemId:string,action:Source['action']){
  if(!ITEM_MAP[itemId]?.styleId)return;
  itemId=ITEM_MAP[itemId].baseId||itemId;
  const run=G.run,random=activeMap().tiles.some(t=>t.shuffleGroup);
  if(!random&&action==='战胜')return;
  const key=random?areaKey(run.mapId,run.ring,action):sourceKey(run.mapId,tileId);
  const ids=G.save.searchFinds[key]??=[];
  if(ids.includes(itemId))return;
  ids.push(itemId);
  saveGame();
}

/** 随机地图只记录实际见过的装备和地区。旧记录按原地块所属地区合并，不推算本趟落点。 */
function regionalSources(styleId:string,map:ReturnType<typeof activeMap>){
  const list:Source[]=[];
  for(const ring of new Set(map.tiles.map(t=>t.ring))){
    for(const action of ['搜集','战胜'] as const){
      const id=areaKey(map.id,ring,action);
      const ids=new Set(G.save.searchFinds[id]||[]);
      if(action==='搜集')for(const t of map.tiles){
        if(t.ring!==ring)continue;
        for(const item of G.save.searchFinds[sourceKey(map.id,t.id)]||[])ids.add(item);
      }
      for(const slot of outfitSlots){
        const matches=[...ids].map(k=>ITEM_MAP[k]).filter(d=>d?.styleId===styleId&&d.slot===slot&&!d.exclusiveEventId);
        if(!matches.length)continue;
        const grades=[...new Set(matches.map(d=>d.grade))].sort((a,b)=>a-b);
        list.push({id,name:'',ring,slot,grades,fixed:false,action});
      }
    }
  }
  return list.sort((a,b)=>b.ring-a.ring);
}
export function knownSources(styleId:string,map=activeMap()):Source[] {
  if(map.tiles.some(t=>t.shuffleGroup))return regionalSources(styleId,map);
  const visited=new Set(exploredIds(map.id));
  const spent=new Set(exhaustedLootKeys(map.id));
  const list:Source[]=[];
  function add(t:MapTileDef,roll:TileLootRoll,action:Source['action'],certain:boolean){
    if(!(roll.chance>0))return;
    const seen=action==='搜集' ? G.save.searchFinds[sourceKey(map.id,t.id)] || [] : undefined;
    if(seen && !seen.length)return;
    const entries=(action==='搜集'?chestEntries(roll.poolId,t.ring,styleId):poolEntries(roll.poolId,styleId)).filter(e=>e.weight>0&&e.count>0);
    const defs=entries.map(e=>ITEM_MAP[e.itemId]);
    for(const slot of outfitSlots) {
      const matches=defs.filter(d=>d?.styleId===styleId&&d.slot===slot&&!d.exclusiveEventId&&(!seen||seen.includes(d.id)));
      if(!matches.length)continue;
      const grades=[...new Set(matches.map(d=>d.grade))].sort((a,b)=>a-b);
      const fixed=certain&&roll.chance===100&&matches.length===defs.length;
      list.push({id:t.id,name:t.label||t.waymark,ring:t.ring,slot,grades,fixed,action});
    }
  }
  for(const t of map.tiles) {
    if(!t.label&&!t.waymark)continue;
    if(!visited.has(t.id))continue;
    // 计算前置抽取最少、最多占用的次数，随机前置不能算必中。
    const cap=t.lootMax||0;
    let min=0,max=0;
    for(const [index,roll] of (t.lootRolls||[]).entries()){
      if(!roll.refresh&&spent.has(`${t.id}#${index}`))continue;
      if(!roll.chance||min>=cap||!chestEntries(roll.poolId,t.ring,'').length)continue;
      const n=roll.max??cap;
      if(n<=0)continue;
      add(t,roll,'搜集',max<cap);
      if(roll.chance===100)min+=n;
      max+=n;
    }
    for(const r of t.rewardRolls||[])add(t,r,'战胜',true);
  }
  return list.sort((a,b)=>b.grades.at(-1)-a.grades.at(-1)||Number(b.fixed)-Number(a.fixed)||b.ring-a.ring);
}
