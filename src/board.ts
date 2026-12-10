import {
  BASE, BARE_DICE, BOARD, ENEMIES, EQUIP_SLOTS, FACE_ICON, ITEMS, MANA_PILL, RINGS,
  diceCategory,
} from './config';
import { G, addLog, bonuses, defOf } from './state';
import type {
  BoardTile, DiceDef, DiceType, FaceKind, ItemDef, LootEntry, Rarity,
  RollDieView, RunState, TileKind,
} from './types';

// ---------------------------------------------------------------- 圈层
export function ringOfLayer(layer: number): number {
  if (layer <= BOARD.gateLayers[0]) return 0;
  if (layer <= BOARD.gateLayers[1]) return 1;
  return 2;
}

export function ringName(r: number): string {
  return RINGS[r]?.name || '灰雾';
}

export function curTile(): BoardTile {
  return G.run.board[G.run.cur];
}

export function tileById(id: number): BoardTile | undefined {
  return G.run.board[id];
}

/** 进入一个格子后，驱散它和相邻一格的迷雾 */
export function revealAround(t: BoardTile): void {
  t.revealed = true;
  for (const id of t.links) G.run.board[id].revealed = true;
}

// ---------------------------------------------------------------- 棋盘生成
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function link(board: BoardTile[], a: number, b: number): void {
  if (a === b) return;
  if (!board[a].links.includes(b)) board[a].links.push(b);
  if (!board[b].links.includes(a)) board[b].links.push(a);
}

const RARITY_W: Record<Rarity, number> = { common: 10, rare: 4, epic: 1.1 };

function lootPool(ring: number, rich: boolean): { id: string; w: number }[] {
  return ITEMS.filter(i => i.kind !== 'equipment' || i.dice).map((i: ItemDef) => {
    let w = RARITY_W[i.rarity];
    if (i.rarity === 'common') w *= 1 - ring * 0.18;
    if (i.rarity !== 'common') w *= 1 + ring * 0.7;
    if (i.id === MANA_PILL) w = 9 + ring * 2;      // 灵力丹要能搜得到
    if (i.kind === 'material') {
      w = i.id === 'core' ? (ring === 2 ? 7 : 0.4) : i.id === 'crystal' ? 5 : 8;
    }
    if (rich) w *= 1.35;
    return { id: i.id, w: Math.max(0.05, w) };
  }).filter(p => p.w > 0);
}

export function pickLootId(ring: number, rich = false): string {
  const pool = lootPool(ring, rich);
  const total = pool.reduce((s, p) => s + p.w, 0);
  let r = Math.random() * total;
  for (const p of pool) { r -= p.w; if (r <= 0) return p.id; }
  return pool[0].id;
}

export function rollLootIds(ring: number, count: number, rich = false): string[] {
  return Array.from({ length: count }, () => pickLootId(ring, rich));
}

/** 按格子属性铺上可搜集的物品 */
function fillLoot(t: BoardTile): void {
  const r = Math.random();
  let count: number;
  if (t.kind === 'gate' || t.kind === 'start') count = 0;
  else if (t.kind === 'extract') count = r < 0.55 ? 0 : r < 0.9 ? 1 : 2;
  else if (t.pocket) count = r < 0.15 ? 1 : r < 0.6 ? 2 : 3;
  else count = r < 0.22 ? 0 : r < 0.7 ? 1 : r < 0.94 ? 2 : 3;

  const entries: LootEntry[] = [];
  for (let i = 0; i < count; i++) {
    const need = 2 + t.ring + Math.floor(Math.random() * 3) + (t.pocket ? 1 : 0) + i;
    entries.push({ id: pickLootId(t.ring, t.pocket), need });
  }
  entries.sort((a, b) => a.need - b.need);
  t.loot = entries;
}

function tierOf(kind: TileKind, ring: number): number {
  if (kind === 'gate') return 4 + ring;
  if (kind === 'ghost') return 3 + ring;
  if (kind === 'enemy') return 1 + ring;
  return 0;
}

export function generateBoard(startRing: number): RunState {
  const board: BoardTile[] = [];
  const byLayer: number[][] = [];

  const push = (layer: number, lane: number, pocket = false): BoardTile => {
    const t: BoardTile = {
      id: board.length,
      layer, lane,
      x: BOARD.originX + layer * BOARD.layerGap,
      y: BOARD.originY + lane * BOARD.laneGap,
      ring: ringOfLayer(layer),
      kind: 'empty',
      links: [],
      visited: false,
      revealed: false,
      moveCost: 1,
      moveProgress: 0,
      searchProgress: 0,
      loot: [],
      found: [],
      cleared: false,
      tier: 0,
      pocket,
    };
    board.push(t);
    return t;
  };

  // ---- 主干与分叉
  let spine = 1;
  let converge = false;
  let lastDrift = -9;
  for (let l = 0; l < BOARD.layers; l++) {
    let lanes: number[];
    if (l === 0) lanes = [1];
    else if (BOARD.gateLayers.includes(l) || BOARD.gateLayers.includes(l + 1)) lanes = [1];
    else if (converge) { lanes = [spine]; converge = false; }
    else {
      // 主干尽量走直线，隔两层以上才允许换道，棋盘才读得出「一条路」
      if (l - lastDrift >= 2 && Math.random() < 0.3) {
        spine = clamp(spine + (Math.random() < 0.5 ? -1 : 1), 1, 2);
        lastDrift = l;
      }
      lanes = [spine];
      if (Math.random() < 0.34 && BOARD.laneCount > 2) {
        lanes.push(spine === 1 ? 2 : 1);
        converge = true;
      }
    }
    byLayer[l] = [...new Set(lanes)].sort((a, b) => a - b).map(lane => push(l, lane).id);
  }

  // ---- 连线：往下一层，车道差 ≤ 1
  for (let l = 0; l < BOARD.layers - 1; l++) {
    for (const a of byLayer[l]) {
      for (const b of byLayer[l + 1]) {
        if (Math.abs(board[a].lane - board[b].lane) <= 1) link(board, a, b);
      }
    }
    // 出口 / 入口兜底，保证不会出现断头路
    for (const a of byLayer[l]) {
      if (board[a].links.some(id => board[id].layer === l + 1)) continue;
      const b = byLayer[l + 1].reduce((best, id) =>
        Math.abs(board[id].lane - board[a].lane) < Math.abs(board[best].lane - board[a].lane) ? id : best,
        byLayer[l + 1][0]);
      link(board, a, b);
    }
    for (const b of byLayer[l + 1]) {
      if (board[b].links.some(id => board[id].layer === l)) continue;
      const a = byLayer[l].reduce((best, id) =>
        Math.abs(board[id].lane - board[b].lane) < Math.abs(board[best].lane - board[b].lane) ? id : best,
        byLayer[l][0]);
      link(board, a, b);
    }
  }

  // ---- 侧枝死路：只能原路返回，东西更好
  for (let l = 2; l < BOARD.layers - 1; l++) {
    if (Math.random() > BOARD.pocketChance) continue;
    const host = byLayer[l][Math.floor(Math.random() * byLayer[l].length)];
    if (board[host].kind === 'gate') continue;
    const free = [board[host].lane - 1, board[host].lane + 1, board[host].lane - 2, board[host].lane + 2]
      .filter(v => v >= 0 && v < BOARD.laneCount && !byLayer[l].some(id => board[id].lane === v));
    if (!free.length) continue;
    const p = push(l, free[Math.floor(Math.random() * free.length)], true);
    p.ring = board[host].ring;
    byLayer[l].push(p.id);
    link(board, host, p.id);
  }

  // ---- 起点 / Boss 门
  board[0].kind = 'start';
  board[0].visited = true;
  board[0].revealed = true;
  for (let i = 0; i < BOARD.gateLayers.length; i++) {
    const l = BOARD.gateLayers[i];
    const gate = byLayer[l][0];
    board[gate].kind = 'gate';
    board[gate].refId = `boss${ringOfLayer(l)}`;
    board[gate].moveCost = 1 + ringOfLayer(l);
  }

  // ---- 撤离点：每个圈层至少一个，优先放在侧枝死路
  for (let ring = 0; ring < 3; ring++) {
    const cands = board.filter(t =>
      t.ring === ring && t.kind === 'empty' && !t.visited && t.layer < BOARD.layers - 1);
    if (!cands.length) continue;
    const pockets = cands.filter(t => t.pocket);
    const pick = (pockets.length ? pockets : cands)[Math.floor(Math.random() * (pockets.length || cands.length))];
    pick.kind = 'extract';
  }

  // ---- 其余格子的内容
  for (const t of board) {
    if (t.kind !== 'empty') continue;
    const r = Math.random();
    const [enemyP, ghostP, eventP] = t.ring === 0 ? [0.26, 0.07, 0.16]
      : t.ring === 1 ? [0.32, 0.12, 0.12]
        : [0.38, 0.15, 0.10];
    if (t.pocket) { if (r < 0.3) t.kind = 'enemy'; }
    else if (r < enemyP) t.kind = 'enemy';
    else if (r < enemyP + ghostP) t.kind = 'ghost';
    else if (r < enemyP + ghostP + eventP) t.kind = 'event';
    if (t.kind === 'ghost' && !t.pocket) t.refId = 'ghost';
  }

  // ---- 移动需求、等级与战利品
  for (const t of board) {
    if (t.kind === 'extract' || t.kind === 'gate') {
      t.moveCost = Math.min(4, 1 + t.ring + (t.kind === 'gate' ? 0 : 1));
    } else {
      t.moveCost = Math.min(4, 1 + t.ring + (t.pocket ? 1 : 0) + (Math.random() < 0.35 ? 1 : 0));
    }
    if (!t.moveCost) t.moveCost = 1;
    t.tier = tierOf(t.kind, t.ring);
    fillLoot(t);
  }

  const spawn = board[0];
  const run: RunState = {
    active: true,
    board,
    cur: spawn.id,
    prev: spawn.id,
    hp: 0, maxHp: 0,
    mana: BASE.manaMax, maxMana: BASE.manaMax,
    ring: spawn.ring,
    maxRing: Math.max(startRing, spawn.ring),
    bag: [],
    broughtUids: [],
    equipped: { weapon: null, armor: null, head: null, trinket: null },
    affixes: [],
    log: [],
    step: 0,
    pendingMp: 0,
    lastRoll: null,
  };
  G.run = run;

  // 局外「传送」：直接落到目标圈层的第一格
  if (startRing > 0) {
    const target = board.find(t => t.ring === startRing && t.kind !== 'gate' && !t.pocket) || spawn;
    target.visited = true;
    run.cur = target.id;
    run.prev = target.id;
    run.ring = target.ring;
    run.maxRing = Math.max(startRing, target.ring);
  }

  run.affixes = [...G.save.affixes];
  const b = bonuses();
  run.maxHp = BASE.maxHp + b.hp;
  run.hp = run.maxHp;

  revealAround(curTile());
  addLog(`你在${ringName(run.ring)}睁开眼。雾只散开了身边一格，更远的地方什么都看不见。`, 'key');
  addLog('灵力支撑着每一次移动、搜集和战斗。灵力耗尽后，每动一次都要拿命来换。', 'key');
  return run;
}

// ---------------------------------------------------------------- 移动 判定
export interface MoveOption {
  id: number;
  cost: number;
  angle: number;
  label: string;
}

const DIR_LABEL: Record<string, string> = { north: '北', east: '东', south: '南', west: '西' };

export function neighborAngle(from: BoardTile, to: BoardTile): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

export function dirLabel(from: BoardTile, to: BoardTile): string {
  const a = neighborAngle(from, to);
  const deg = (a * 180) / Math.PI;
  if (deg > -45 && deg <= 45) return DIR_LABEL.east;
  if (deg > 45 && deg <= 135) return DIR_LABEL.south;
  if (deg > -135 && deg <= -45) return DIR_LABEL.north;
  return DIR_LABEL.west;
}

/** 进入某格还需要多少移动力 */
export function entryCost(t: BoardTile): number {
  if (t.visited) return 1;
  return Math.max(1, t.moveCost - t.moveProgress);
}

export function moveOptions(): MoveOption[] {
  const from = curTile();
  if (!from) return [];
  return from.links.map(id => {
    const to = G.run.board[id];
    return {
      id,
      cost: entryCost(to),
      angle: neighborAngle(from, to),
      label: dirLabel(from, to),
    };
  });
}

// ---------------------------------------------------------------- 骰子池与投掷
/** 取某一类骰子；没装备该类骰子时用 3 图标 / 3 空 的基础骰 */
export function dicePool(type: DiceType): DiceDef[] {
  const out: DiceDef[] = [];
  for (const slot of EQUIP_SLOTS) {
    const uid = G.run.equipped[slot];
    const inst = uid ? G.run.bag.find(i => i.uid === uid) : null;
    if (!inst) continue;
    const d = defOf(inst).dice;
    if (d && d.type === type) out.push(d);
  }
  if (bonuses().extraDie) out.push({ ...BARE_DICE[type], name: '赌徒', color: '#c77bff' });
  if (!out.length) out.push(BARE_DICE[type]);
  return out;
}

/** 战斗骰池 = 装备里的所有战斗骰 + 两枚徒手基础骰（攻击 / 格挡）
 *  徒手基础骰始终在，保证新手就算全带资源骰也打得过前期的弱怪。 */
export function combatDicePool(): DiceDef[] {
  const out: DiceDef[] = [];
  for (const slot of EQUIP_SLOTS) {
    const uid = G.run.equipped[slot];
    const inst = uid ? G.run.bag.find(i => i.uid === uid) : null;
    if (!inst) continue;
    const d = defOf(inst).dice;
    if (d && diceCategory(d.type) === 'combat') out.push(d);
  }
  out.push(BARE_DICE.attack, BARE_DICE.defense);
  if (bonuses().extraDie) out.push({ ...BARE_DICE.attack, name: '赌徒', color: '#c77bff' });
  return out;
}

/** 投一串骰子，统计「命中某个图标」的面数。骰面只有图标，没有数字 */
export function rollIconDice(pool: DiceDef[], wanted: FaceKind): { views: RollDieView[]; total: number } {
  const views: RollDieView[] = [];
  let total = 0;
  for (const die of pool) {
    // 六面骰：随机落在 0..5 的某一面上，并把整枚骰子的 6 个面一起交给 UI 做 3D 还原
    const faceIndex = Math.floor(Math.random() * die.faces.length);
    const face = die.faces[faceIndex];
    const hit = face.icon === wanted;
    if (hit) total += 1;
    views.push({
      name: die.name,
      color: die.color,
      icon: face.icon ? FACE_ICON[face.icon] : FACE_ICON.blank,
      hit,
      faces: die.faces.map(f => f.icon ? FACE_ICON[f.icon] : FACE_ICON.blank),
      faceIndex,
    });
  }
  return { views, total };
}

/** 资源行动：投该类资源骰，返回移动力 / 搜集进度（图标数 + 基数 + 词条） */
export function rollResource(type: 'move' | 'search'): { views: RollDieView[]; total: number; icons: number } {
  const { views, total: icons } = rollIconDice(dicePool(type), type);
  const bonus = type === 'move' ? bonuses().move : bonuses().search;
  const base = type === 'move' ? BASE.moveRollBase : BASE.searchRollBase;
  return { views, total: icons + base + bonus, icons };
}

// ---------------------------------------------------------------- 内容挑选
export function enemyForRing(ring: number): string {
  const normal = ENEMIES.filter(e => !e.boss);
  // 外圈几乎只出最弱的拾荒鼠，越深才逐步换成硬茬
  const weights = [7 - ring * 2, 3 + ring, 1 + ring * 2];
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < normal.length; i++) {
    r -= weights[i];
    if (r <= 0) return normal[i].id;
  }
  return normal[0].id;
}

export function makeGhostItems(power: number): string[] {
  const gear = ['rusty_blade', 'cloth_armor', 'lucky_coin'];
  if (power > 55) gear.push('iron_mail', 'crown_shard');
  if (power > 75) gear.push('ember_charm');
  if (power > 95) gear.push('void_lantern');
  return gear;
}

export function boardBounds(): { minX: number; maxX: number; minY: number; maxY: number } {
  const b = G.run.board;
  if (!b.length) return { minX: 0, maxX: 1200, minY: 0, maxY: 480 };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const t of b) {
    minX = Math.min(minX, t.x); maxX = Math.max(maxX, t.x);
    minY = Math.min(minY, t.y); maxY = Math.max(maxY, t.y);
  }
  const pad = BOARD.tileSize;
  return { minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad };
}
