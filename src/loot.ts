import { lootLights } from './art/lootLight';
import { BASE, ITEM_MAP, LOOT_POOL_MAP, RINGS, activeMap } from './config';
import { G, hasKey, lockFor, exhaustedLootKeys, exploredIds, markLootExhausted } from './state';
import type { MapTileDef } from './data/types';
import type { ChestRoll } from './chestRoll';
import { chestCap, defaultTier, gearQualities, qualityId, qualityName, regionalItem } from './data/chestRules';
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

/** 战后箱须真正获胜才能搜，绕行只解除拦路。掉落和开箱各结算一次。 */
export function unopened(tile:BoardTile){
  if(!tile.chest||tile.chest.opened)return;
  if((tile.kind==='enemy'||tile.kind==='ghost'||tile.kind==='gate')&&(!tile.cleared||tile.bypassed))return;
  if(tile.kind==='event'&&!tile.cleared)return;
  return tile.chest;
}

/** 用实际揭晓的装备汇总，包含行囊放不下的部分。补给单独指明，不冒充金装。 */
export function chestSummary(items:BoardLootItem[]){
  const counts=new Map<number,number>();
  for(const {id,count} of items){
    const item=ITEM_MAP[id];
    if(item.kind==='equipment')counts.set(item.lootLevel,(counts.get(item.lootLevel)||0)+count);
  }
  if(!counts.size)return items.length?'补给 · '+qualityName(ITEM_MAP[items[0].id].lootLevel):'空箱';
  return [5,3,1].filter(q=>counts.has(q)).map(q=>lootLights[q-1].name+'装×'+counts.get(q)).join(' ');
}

/** 最终确认后才查库。品质改变当地原款的附加效果，永远不用于选择更高地区。 */
export function openTileChest(tile:BoardTile,roll:ChestRoll):BoardLootItem[]{
  const chest=unopened(tile);
  if(!chest||!roll||roll.tier!==chest.tier||!Number.isSafeInteger(roll.hits)||
    roll.hits<0||roll.hits>roll.views.length||![1,3,5].includes(roll.supplyQuality))return [];
  const out:BoardLootItem[]=[],gear:BoardLootItem[]=[],spent=new Set<string>();
  for(const r of chest.draws){
    const base=weightedPick(chestEntries(r.poolId,tile.ring));
    if(!base)continue;
    const id=base.itemId,count=Math.floor(base.count);
    if(ITEM_MAP[id].kind==='equipment'){
      for(let i=0;i<count;i++){
        const entry={id,count:1,rollKey:r.key,rotating:r.rotating};
        gear.push(entry);out.push(entry);
      }
    }else{
      out.push({id:qualityId(id,roll.supplyQuality),count,rollKey:r.key,rotating:r.rotating});
    }
    if(!r.refresh)spent.add(r.key);
  }
  const levels=gearQualities(BASE.chestGearQuality,gear.map(x=>ITEM_MAP[x.id].grade),roll.hits);
  gear.forEach((x,i)=>x.id=qualityId(x.id,levels[i]));
  chest.opened=true;
  for(const key of spent)markLootExhausted(G.run.mapId,key);
  return out;
}
