import type { GameConfig, MapDef } from './types';

export interface ConfigIssue {
  level: 'error' | 'warn';
  scope: string;
  msg: string;
}

const EFFECTS = ['heal', 'mana', 'loot', 'material', 'damage', 'nothing'];
const KINDS = ['start', 'empty', 'enemy', 'ghost', 'event', 'gate', 'extract'];
const ITEM_KINDS = ['equipment', 'material', 'consumable'];
const SLOTS = ['weapon', 'armor', 'head', 'trinket'];

/** 配置校验：编辑器实时显示问题，运行时用来拒绝坏草稿 */
export function validateConfig(c: GameConfig): ConfigIssue[] {
  const out: ConfigIssue[] = [];
  const err = (scope: string, msg: string) => out.push({ level: 'error', scope, msg });
  const warn = (scope: string, msg: string) => out.push({ level: 'warn', scope, msg });
  if (!c || typeof c !== 'object') { err('config', '配置不是对象'); return out; }
  if (c.schemaVersion !== 1) err('config', `schemaVersion 应为 1，当前 ${c.schemaVersion}`);

  const ids = <T extends { id: string }>(arr: T[] | undefined, scope: string): Set<string> => {
    const s = new Set<string>();
    if (!Array.isArray(arr)) { err(scope, '缺少数组'); return s; }
    for (const x of arr) {
      if (!x || !x.id) { err(scope, '存在没有 id 的条目'); continue; }
      if (s.has(x.id)) err(scope, `id 重复：${x.id}`);
      s.add(x.id);
    }
    return s;
  };
  const itemIds = ids(c.items, '道具');
  const affixIds = ids(c.affixes, '词条');
  const enemyIds = ids(c.enemies, '敌人');
  const ghostIds = ids(c.ghosts, '心魔');
  const eventIds = ids(c.events, '事件');
  const mapIds = ids(c.maps, '地图');
  const ringCount = Array.isArray(c.rings) ? c.rings.length : 0;

  // ---- 道具 / 词条 / 骰面 / 答题
  for (const it of c.items || []) {
    if (!it.name) err('道具', `${it.id} 没有名称`);
    if (!ITEM_KINDS.includes(it.kind)) err('道具', `${it.id} 的 kind 非法：${it.kind}`);
    if (it.kind === 'equipment' && it.slot && !SLOTS.includes(it.slot)) err('道具', `${it.id} 的 slot 非法`);
    if (it.dice) {
      if (!Array.isArray(it.dice.faces) || it.dice.faces.length !== 6)
        err('道具', `${it.id} 的骰子必须是 6 面（3D 骰动画依赖）`);
      for (const f of it.dice.faces || []) {
        if (f.icon && !['attack', 'defense', 'move', 'search', 'heal', 'crit', 'energy'].includes(f.icon))
          err('道具', `${it.id} 的骰面图标非法：${f.icon}`);
      }
    }
    for (const k of ['w', 'h'] as const) {
      if (it[k] !== undefined && (it[k]! < 1 || it[k]! > 4)) err('道具', `${it.id} 的 ${k} 应在 1..4`);
    }
  }
  for (const a of c.affixes || []) if (!a.stats) err('词条', `${a.id} 缺少 stats`);
  for (const q of c.quiz || []) for (const a of q.a || [])
    if (!affixIds.has(a.affix)) err('答题', `${q.q} 引用了不存在的词条 ${a.affix}`);
  if (Array.isArray(c.balance?.initialStash)) {
    for (const id of c.balance.initialStash) if (!itemIds.has(id)) err('数值', `初始装备引用了不存在的道具 ${id}`);
  }
  for (const type of ['attack', 'defense', 'move', 'search'] as const) {
    const d = c.dice?.bare?.[type];
    if (!d || d.faces?.length !== 6) err('骰面', `基础骰 ${type} 必须是 6 面`);
  }

  // ---- 敌人 / 心魔 / 事件
  for (const e of c.enemies || []) {
    if (!(e.hp > 0) || !(e.attack >= 0)) err('敌人', `${e.id} 的 hp / attack 非法`);
    for (const id of (e as any).rewards || []) if (!itemIds.has(id)) err('敌人', `${e.id} 奖励引用了不存在的道具 ${id}`);
  }
  for (const g of c.ghosts || []) {
    for (const id of g.gear || []) if (!itemIds.has(id)) err('心魔', `${g.id} 构筑引用了不存在的道具 ${id}`);
    for (const id of g.rewards || []) if (!itemIds.has(id)) err('心魔', `${g.id} 掉落引用了不存在的道具 ${id}`);
    if (!(g.hpCap > 0) || !(g.attackCap >= 0)) err('心魔', `${g.id} 的强度上限非法`);
  }
  for (const ev of c.events || []) {
    if (!ev.options?.length) err('事件', `${ev.id} 没有选项`);
    for (const o of ev.options || []) if (!EFFECTS.includes(o.effect)) err('事件', `${ev.id} 的 effect 非法：${o.effect}`);
  }

  // ---- 地图
  if (!c.maps?.length) err('地图', '至少要有一张地图');
  if (c.meta?.activeMapId && !mapIds.has(c.meta.activeMapId)) err('地图', `activeMapId 指向不存在的地图 ${c.meta.activeMapId}`);
  for (const m of c.maps || []) validateMap(m, c, { err, warn, itemIds, enemyIds, ghostIds, eventIds, ringCount });
  return out;
}

function validateMap(
  m: MapDef, c: GameConfig,
  ctx: {
    err: (s: string, m: string) => void; warn: (s: string, m: string) => void;
    itemIds: Set<string>; enemyIds: Set<string>; ghostIds: Set<string>;
    eventIds: Set<string>; ringCount: number;
  },
): void {
  const { err, warn, itemIds, enemyIds, ghostIds, eventIds, ringCount } = ctx;
  const scope = `地图·${m.name || m.id}`;
  const tiles = m.tiles || [];
  const byId = new Map(tiles.map(t => [t.id, t]));
  if (tiles.length !== byId.size) err(scope, '存在重复格子 id');
  if (!byId.has(m.startTileId)) err(scope, `起点 ${m.startTileId} 不存在`);
  else if (byId.get(m.startTileId)!.kind !== 'start') err(scope, '起点格子的类型必须是 start');
  const starts = tiles.filter(t => t.kind === 'start');
  if (starts.length !== 1) err(scope, `start 格子应恰好 1 个，当前 ${starts.length} 个`);
  for (const [ring, id] of Object.entries(m.spawnByRing || {})) {
    if (!byId.has(id)) err(scope, `圈层 ${ring} 的落点 ${id} 不存在`);
    else if (byId.get(id)!.ring !== Number(ring)) warn(scope, `圈层 ${ring} 的落点 ${id} 不属于该圈层`);
  }

  const byLayer = new Map<number, typeof tiles>();
  for (const t of tiles) {
    if (!KINDS.includes(t.kind)) err(scope, `${t.id} 的类型非法：${t.kind}`);
    if (!(t.ring >= 0 && t.ring < ringCount)) err(scope, `${t.id} 的圈层 ${t.ring} 越界`);
    if (!(t.layer >= 0) || !(t.lane >= 0)) err(scope, `${t.id} 的层 / 车道 非法`);
    if (t.lane >= (c.layout?.board?.laneCount ?? 4)) err(scope, `${t.id} 的车道超出 laneCount`);
    if (!(t.moveCost >= 1)) err(scope, `${t.id} 的 moveCost 必须 ≥1`);
    if (byLayer.has(t.layer)) byLayer.get(t.layer)!.push(t); else byLayer.set(t.layer, [t]);
    for (const id of t.links || []) {
      if (!byId.has(id)) err(scope, `${t.id} 连向不存在的格子 ${id}`);
      else if (!byId.get(id)!.links.includes(t.id)) err(scope, `${t.id} → ${id} 的连线不是双向的`);
    }
    if (t.kind === 'enemy' && t.refId && !enemyIds.has(t.refId)) err(scope, `${t.id} 引用了不存在的敌人 ${t.refId}`);
    if (t.kind === 'ghost' && t.refId && !ghostIds.has(t.refId)) err(scope, `${t.id} 引用了不存在的心魔 ${t.refId}`);
    if (t.kind === 'gate' && t.refId && !enemyIds.has(t.refId)) err(scope, `${t.id} 引用了不存在的 Boss ${t.refId}`);
    if (t.kind === 'event' && t.refId && !eventIds.has(t.refId)) err(scope, `${t.id} 引用了不存在的事件 ${t.refId}`);
    if (['enemy', 'ghost', 'gate'].includes(t.kind) && !t.refId) warn(scope, `${t.id}（${t.kind}）没有指定 refId`);
    if (t.kind === 'event' && !t.refId) err(scope, `${t.id} 是事件格，必须指定 refId`);
    for (const l of t.loot || []) if (!itemIds.has(l.id)) err(scope, `${t.id} 的掉落引用了不存在的道具 ${l.id}`);
    for (const id of t.rewards || []) if (!itemIds.has(id)) err(scope, `${t.id} 的奖励引用了不存在的道具 ${id}`);
  }

  // 相邻层的出边 / 入边（pocket 是同层死路，不参与）
  const layers = [...byLayer.keys()].sort((a, b) => a - b);
  for (let i = 0; i < layers.length - 1; i++) {
    const cur = byLayer.get(layers[i])!.filter(t => !t.pocket);
    const next = byLayer.get(layers[i + 1])!.filter(t => !t.pocket);
    if (layers[i + 1] !== layers[i] + 1) warn(scope, `第 ${layers[i]} 层与第 ${layers[i + 1]} 层不连续`);
    for (const t of cur) if (!t.links.some(id => byId.get(id)?.layer === layers[i + 1]))
      err(scope, `第 ${layers[i]} 层的 ${t.id} 没有通往下一层的出口`);
    for (const t of next) if (!t.links.some(id => byId.get(id)?.layer === layers[i]))
      err(scope, `第 ${layers[i + 1]} 层的 ${t.id} 没有来自上一层的入口`);
  }
  // Boss 门单通道
  for (const t of tiles.filter(x => x.kind === 'gate')) {
    const same = tiles.filter(x => x.layer === t.layer && !x.pocket);
    if (same.length !== 1) err(scope, `Boss 门 ${t.id} 所在第 ${t.layer} 层必须只有一个节点`);
  }
  // 每圈至少一个撤离点
  for (let r = 0; r < ringCount; r++) {
    if (!tiles.some(t => t.ring === r && t.kind === 'extract')) err(scope, `圈层 ${r} 没有撤离点`);
  }
  // 从起点可达性
  const seen = new Set<string>();
  const queue = [m.startTileId];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id) || !byId.has(id)) continue;
    seen.add(id);
    for (const n of byId.get(id)!.links) queue.push(n);
  }
  for (const t of tiles) if (!seen.has(t.id)) err(scope, `${t.id} 从起点不可达`);
}
