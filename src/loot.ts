import { ITEM_MAP, LOOT_POOL_MAP } from './config';
import { exhaustedLootKeys, markLootExhausted } from './state';
import type { MapTileDef } from './data/types';
import type { BoardLootItem, LootPoolEntry } from './types';

/**
 * 搜集掉落：每次进入地图时，为每个格子重新预掷一遍本局产出。
 *
 * 规则（按格子上的 lootRolls 顺序）：
 * - 累计抽取次数达到 lootMax（地块最大道具数量）后，停止后续所有库的判断；
 * - 每条配置先掷 chance%，未通过就看下一个库；
 * - 通过后按库内权重抽若干次，次数受该条配置的 max 与剩余额度限制；
 * - 每抽中一组，产出 count 件该道具；所需搜集进度 need 取自道具定义（不在格子上）；
 * - refresh=false 的库只要刷出过一次就跨局永久耗尽（写存档），之后进图不再参与。
 */
export function weightedPick(entries: LootPoolEntry[]): LootPoolEntry | null {
  const valid = (entries || []).filter(e => e && e.weight > 0 && e.count >= 1);
  const sum = valid.reduce((s, e) => s + e.weight, 0);
  if (!sum) return null;
  let r = Math.random() * sum;
  for (const e of valid) { r -= e.weight; if (r < 0) return e; }
  return valid[valid.length - 1] || null;
}

export function rollTileLoot(d: MapTileDef, mapId: string): BoardLootItem[] {
  const cap = Math.floor(d.lootMax ?? 0);
  const rolls = d.lootRolls || [];
  if (!(cap > 0) || !rolls.length) return [];
  const spent = new Set(exhaustedLootKeys(mapId));
  const out: BoardLootItem[] = [];
  let drawn = 0;

  for (let i = 0; i < rolls.length && drawn < cap; i++) {
    const r = rolls[i];
    const key = `${d.id}#${i}`;
    if (!r.refresh && spent.has(key)) continue;                 // 跨局永久耗尽
    if (Math.random() * 100 >= (r.chance ?? 0)) continue;      // 概率未通过 → 下一个库
    const pool = LOOT_POOL_MAP[r.poolId];
    if (!pool?.entries?.length) continue;

    const times = Math.min(Math.max(1, Math.floor(r.max ?? (cap - drawn))), cap - drawn);
    let produced = false;
    for (let k = 0; k < times; k++) {
      const e = weightedPick(pool.entries);
      if (!e) break;
      out.push({
        id: e.itemId,
        count: Math.floor(e.count),
        need: ITEM_MAP[e.itemId]?.searchNeed ?? 0,
        rollKey: '',
      });
      drawn += 1;
      produced = true;
    }
    if (produced && !r.refresh) { markLootExhausted(mapId, key); spent.add(key); }
  }
  return out.sort((a, b) => a.need - b.need);
}
