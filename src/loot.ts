import { ITEM_MAP, LOOT_POOL_MAP, RINGS, activeMap } from './config';
import { G, hasKey, lockFor, exhaustedLootKeys, exploredIds, markLootExhausted } from './state';
import type { MapTileDef } from './data/types';
import { chestCap, defaultTier, qualityId, regionalItem } from './data/chestRules';
import type { BoardChest, BoardLootItem, BoardTile, LootPoolEntry, TileLootRoll } from './types';

/** 只在开箱、战利品或事件实际结算时按权重抽取原款。 */
export function weightedPick(entries: LootPoolEntry[]): LootPoolEntry | null {
  const valid = (entries || []).filter(e => e && e.weight > 0 && e.count >= 1);
  const sum = valid.reduce((s, e) => s + e.weight, 0);
  if (!sum) return null;
  let r = Math.random() * sum;
  for (const e of valid) { r -= e.weight; if (r < 0) return e; }
  return valid[valid.length - 1] || null;
}

/** 查询产地和实际抽取都从这里读取权重。查询不消耗随机数。 */
export function poolEntries(poolId:string,focus:string=G.save.focus):LootPoolEntry[] {
  const pool=LOOT_POOL_MAP[poolId];
  if(!pool)return [];
  return applyFocus(pool.entries,pool.favor,focus);
}
function applyFocus(entries:LootPoolEntry[],factor:number|'fixed'|undefined,focus:string){
  if(!focus||!factor)return entries;
  const matches=(e:LootPoolEntry)=>ITEM_MAP[e.itemId]?.styleId===focus;
  if(factor==='fixed'){
    const preferred=entries.filter(matches);
    return preferred.length?preferred:entries;
  }
  return entries.map(e=>matches(e)?{...e,weight:e.weight*factor}:e);
}

export function drawPool(poolId:string) {
  return weightedPick(poolEntries(poolId));
}

export function takePool(poolId:string) {
  const e=drawPool(poolId);
  return e? Array<string>(e.count).fill(e.itemId) : [];
}

/** 按胜利时的开门状态发物，绕行和撤退不会刷钥匙。 */
export function victoryDrops(fixed:string[],rolls:TileLootRoll[]=[]){
  const ids=[...fixed];
  for(const r of rolls){
    if(Math.random()*100 < r.chance) ids.push(...takePool(r.poolId));
  }
  return ids.flatMap(id=>{
    const replacement=ITEM_MAP[id]?.afterUnlock;
    if(lockFor(id))return hasKey(id)?(replacement?[replacement]:[]):[id];
    if(!replacement)return id;
    const doors=G.run.doors.filter(d=>d.cost.some(x=>x.id===id));
    return doors.length&&doors.every(d=>d.opened)?replacement:id;
  });
}

/** 在走过的地区轮换特产原型，入场时随箱子移位，不在营地预告具体地点。 */
export function localFind(ring:number,present:Set<string>) {
  const map=activeMap();
  if(ring>G.save.unlockedRing)return;
  const past=new Set(exploredIds(map.id));
  const revisiting=map.tiles.some(t=>t.ring===ring&&past.has(t.id));
  const list=map.tiles.filter(t=>t.ring===ring && (t.shuffleGroup?revisiting:past.has(t.id)) &&
    present.has(t.id) && t.lootRolls?.at(-1)?.rotating);
  if(!list.length)return;
  const tile=list[G.save.runs%list.length];
  if(chestEntries(tile.lootRolls.at(-1).poolId,ring,'').length)return {tile};
}

/** 先按宝箱所在地过滤其候选原款，再对该区域内的流派做加权。 */
export function chestEntries(poolId:string,ring:number,focus:string=G.save.focus){
  const pool=LOOT_POOL_MAP[poolId];
  if(!pool)return [];
  const cap=chestCap(RINGS[ring],ring);
  const entries=pool.entries.filter(e=>e.count>0&&e.weight>0&&regionalItem(ITEM_MAP[e.itemId],cap));
  return applyFocus(entries,pool.favor,focus);
}

/** 只掷出现概率。没有具体物品，不预扣一次性库，也不读取角色装备。 */
export function makeChest(d:MapTileDef,mapId:string,local=false):BoardChest|undefined {
  const cap=Math.floor(d.lootMax??0);
  if(cap<=0)return;
  const spent=new Set(exhaustedLootKeys(mapId));
  const draws:BoardChest['draws']=[];
  for(const [i,r] of (d.lootRolls||[]).entries()){
    if(draws.length>=cap)break;
    const key=d.id+'#'+i;
    if(r.rotating&&!local||!r.refresh&&spent.has(key))continue;
    if(!chestEntries(r.poolId,d.ring,'').length)continue;
    if(!r.rotating&&Math.random()*100>=r.chance)continue;
    const count=Math.min(r.rotating?1:Math.floor(r.max??cap),cap-draws.length);
    for(let n=0;n<count;n++)draws.push({poolId:r.poolId,key,rotating:r.rotating,refresh:r.refresh});
  }
  if(draws.length)return {tier:d.chestTier??defaultTier(d.ring),draws,opened:false};
}

export const unopened=(tile:BoardTile)=>tile.chest&&!tile.chest.opened?tile.chest:undefined;

/** 最终确认后才查库。品质改变当地原款的附加效果，永远不用于选择更高地区。 */
export function openTileChest(tile:BoardTile,level:number):BoardLootItem[]{
  const chest=unopened(tile);
  // 彩蛋红装不属于任何宝箱。非法品质不吞掉当次开箱机会。
  if(!chest||![1,3,5].includes(level))return [];
  chest.opened=true;
  const out:BoardLootItem[]=[],spent=new Set<string>();
  for(const r of chest.draws){
    const base=weightedPick(chestEntries(r.poolId,tile.ring));
    if(!base)continue;
    out.push({id:qualityId(base.itemId,level),count:Math.floor(base.count),rollKey:r.key,rotating:r.rotating});
    if(!r.refresh)spent.add(r.key);
  }
  for(const key of spent)markLootExhausted(G.run.mapId,key);
  return out;
}
