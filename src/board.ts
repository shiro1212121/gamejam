import {
  BASE, BARE_DICE, BOARD, ENEMY_MAP, EQUIP_SLOTS, FACE_ICON, GHOST_MAP, RINGS,
  activeMap, diceCategory,
} from './config';
import { G, addLog, bonuses, defOf } from './state';
import type {
  BoardTile, DiceDef, DiceType, FaceKind, RollDieView, RunState,
} from './types';
import type { MapTileDef } from './data/types';

// ---------------------------------------------------------------- 圈层
/** 兼容旧调用：层 → 圈层，改由当前固定地图决定 */
export function ringOfLayer(layer: number): number {
  return activeMap().tiles.find(t => t.layer === layer)?.ring ?? 0;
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

// ---------------------------------------------------------------- 固定地图装配
/**
 * 从配置里的固定地图装配出一局棋盘。这里**没有任何随机**：
 * 拓扑、圈层、格子类型、移动消耗、敌人 / 心魔 / 事件引用、战利品全部来自 game.json。
 * 连通性 / 每圈撤离点 / Boss 门单通道由 data/validate.ts 在编辑器里守住。
 */
function tierOfTile(d: MapTileDef): number {
  if (d.kind === 'gate' || d.kind === 'enemy') {
    const e = ENEMY_MAP[d.refId || ''];
    if (e) return e.tier;
    return d.kind === 'gate' ? 4 + d.ring : 1 + d.ring;
  }
  if (d.kind === 'ghost') {
    const g = GHOST_MAP[d.refId || ''];
    return g ? g.tier : 3 + d.ring;
  }
  return 0;
}

export function instantiateBoard(startRing: number): RunState {
  const map = activeMap();
  const index = new Map<string, number>(map.tiles.map((t, i) => [t.id, i]));

  const board: BoardTile[] = map.tiles.map((d, i) => ({
    id: i,
    layer: d.layer,
    lane: d.lane,
    x: BOARD.originX + d.layer * BOARD.layerGap,
    y: BOARD.originY + d.lane * BOARD.laneGap,
    ring: d.ring,
    kind: d.kind,
    links: d.links.map(id => index.get(id)).filter((v): v is number => v !== undefined),
    visited: false,
    revealed: false,
    moveCost: d.moveCost,
    moveProgress: 0,
    searchProgress: 0,
    loot: (d.loot || []).map(l => ({ ...l })).sort((a, b) => a.need - b.need),
    found: [],
    cleared: false,
    tier: tierOfTile(d),
    pocket: !!d.pocket,
    ...(d.refId ? { refId: d.refId } : {}),
    ...(d.rewards ? { rewards: [...d.rewards] } : {}),
  }));

  const startIdx = index.get(map.startTileId) ?? 0;
  const spawn = board[startIdx];
  spawn.visited = true;
  spawn.revealed = true;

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

  // 局外「传送」：直接落到配置里为该圈层指定的格子
  if (startRing > 0) {
    const spawnId = map.spawnByRing[String(startRing)];
    const target = board[index.get(spawnId) ?? -1] || spawn;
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

// ---------------------------------------------------------------- 边界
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
