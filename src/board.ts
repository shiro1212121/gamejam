import {
  BASE, BARE_DICE, BOARD, DICE_COLOR_MAP, ENEMY_MAP, EQUIP_SLOTS, FACE_ICON, GHOST_MAP,
  ITEM_MAP, RINGS, activeMap, diceByIds, diceCategory,
} from './config';
import {
  G, addLog, bonuses, defOf, discoveredDoorKeys, emptyEquipped, exploredIds, markExplored, markObserved,
  observedIds, openedDoorKeys,
} from './state';
import { rollTileLoot } from './loot';
import type {
  BoardDoor, BoardTile, DiceDef, DiceType, FaceKind, RollDieView, RunState,
} from './types';
import type { MapTileDef } from './data/types';

// ---------------------------------------------------------------- 圈层
/** 兼容旧调用：列号 → 圈层，改由当前固定地图决定（位置与圈层无推进关系，仅按坐标取参考） */
export function ringOfCol(col: number): number {
  return activeMap().tiles.find(t => t.col === col)?.ring ?? 0;
}
/** 旧名兼容别名 */
export const ringOfLayer = ringOfCol;

export function ringName(r: number): string {
  return RINGS[r]?.name || '灰雾';
}

export function curTile(): BoardTile {
  return G.run.board[G.run.cur];
}

export function tileById(id: number): BoardTile | undefined {
  return G.run.board[id];
}

/**
 * 到达一格后的「已观察」范围：本格、所有与它直接连接的格子、
 * 以及网格坐标上十字距离一格内的地块（|Δcol| + |Δrow| ≤ 1）。
 * 观察是跨局累计的：看到过的格子会立刻记进存档，走到下一格不会把之前看到的盖回去。
 */
export function observeAround(t: BoardTile): void {
  const b = G.run.board;
  t.observed = true;
  for (const id of t.links) b[id].observed = true;
  for (const o of b) {
    if (Math.abs(o.col - t.col) + Math.abs(o.row - t.row) <= 1) o.observed = true;
  }
  for (const o of b) {
    if (o.observed) markObserved(G.run.mapId, o.defId);
  }
}

/** 场景里能不能看到这个格子：已探索（跨局）或已观察（跨局） */
export function tileKnown(t: BoardTile): boolean { return t.explored || t.observed; }

// ---------------------------------------------------------------- 门
/** 找一条连线上的门（门只定义在其中一端，两个方向都查得到） */
export function doorForLink(a: number, b: number): BoardDoor | undefined {
  return G.run.doors.find(d =>
    (d.hostId === a && d.toId === b) || (d.hostId === b && d.toId === a));
}

/**
 * 门的可见性：
 * - 普通门：两侧都能看到；
 * - 普通暗门：只有门所属地块（区域 A）被探索过之后才显现；
 * - 搜集型暗门（discoverBySearch）：在上面两条基础上，还必须已经被搜集发现过，
 *   未发现前连线和门都不画、方向也不列出，不泄露隐藏通路。
 */
export function doorVisible(d: BoardDoor): boolean {
  if (d.discoverBySearch && !d.discovered) return false;
  return d.kind !== 'secret' || !!G.run.board[d.hostId]?.explored;
}

/**
 * 当前格上「靠搜集才能发现、且还没被发现」的暗门（门挂在本格 host 上）。
 * 用来判定本格是否还有可搜目标，以及搜集结算时是否该把暗门搜出来。
 */
export function pendingDiscoverDoor(tileId: number): BoardDoor | undefined {
  return G.run.doors.find(d =>
    d.hostId === tileId && d.discoverBySearch && !d.discovered);
}

/** 未开启的门，这条连接不可进入 */
export function linkBlocked(a: number, b: number): boolean {
  const d = doorForLink(a, b);
  return !!d && !d.opened;
}

/** 一条连线画不画：两端都要被玩家知道，且暗门不能还藏着 */
export function linkVisible(a: number, b: number): boolean {
  const b0 = G.run.board;
  if (!b0[a] || !b0[b] || !tileKnown(b0[a]) || !tileKnown(b0[b])) return false;
  const d = doorForLink(a, b);
  return !d || doorVisible(d);
}

/** 当前格相邻的、能看得见的门（给底部横条与画布点击用） */
export function adjacentDoors(): BoardDoor[] {
  if (!G.run.active) return [];
  const cur = G.run.cur;
  return G.run.doors.filter(d => (d.hostId === cur || d.toId === cur) && doorVisible(d));
}

export function doorByKey(key: string): BoardDoor | undefined {
  const d = G.run.doors.find(x => x.key === key);
  return d && doorVisible(d) ? d : undefined;
}

/** 「提纯晶核 ×2」这样的材料文案，UI 与日志共用 */
export function doorCostLabel(cost: { id: string; count: number }[]): string {
  if (!cost.length) return '无消耗';
  return cost.map(c => `${ITEM_MAP[c.id]?.name || c.id} ×${c.count}`).join('、');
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
  const everExplored = new Set(exploredIds(map.id));
  const everObserved = new Set(observedIds(map.id));

  const board: BoardTile[] = map.tiles.map((d, i) => ({
    id: i,
    defId: d.id,
    col: d.col,
    row: d.row,
    x: BOARD.originX + d.col * BOARD.colGap,
    y: BOARD.originY + d.row * BOARD.rowGap,
    ring: d.ring,
    kind: d.kind,
    links: d.links.map(id => index.get(id)).filter((v): v is number => v !== undefined),
    explored: everExplored.has(d.id),
    observed: everObserved.has(d.id),
    moveCost: d.moveCost,
    moveProgress: 0,
    searchProgress: 0,
    loot: rollTileLoot(d, map.id),
    lootMax: Math.floor(d.lootMax || 0),
    found: [],
    cleared: false,
    tier: tierOfTile(d),
    pocket: !!d.pocket,
    ...(d.refId ? { refId: d.refId } : {}),
    ...(d.art ? { art: d.art } : {}),
    ...(d.rewards ? { rewards: [...d.rewards] } : {}),
  }));

  // 门：开启状态、搜集发现状态都跨局永久保留；只装配「to 确实在这格 links 里」的门
  const doors: BoardDoor[] = [];
  const everOpened = new Set(openedDoorKeys(map.id));
  const everDiscovered = new Set(discoveredDoorKeys(map.id));
  map.tiles.forEach((d, i) => {
    for (const dr of d.doors || []) {
      const to = index.get(dr.to);
      if (to === undefined || !d.links.includes(dr.to)) continue;
      const key = `${d.id}>${dr.to}`;
      const discoverBySearch = dr.kind === 'secret' && !!dr.discoverBySearch;
      doors.push({
        key,
        hostId: i, toId: to,
        kind: dr.kind,
        cost: (dr.cost || []).map(c => ({ ...c })),
        message: dr.message || '',
        opened: everOpened.has(key),
        discoverBySearch,
        searchNeed: typeof dr.searchNeed === 'number' && Number.isFinite(dr.searchNeed) && dr.searchNeed >= 1 ? dr.searchNeed : 8,
        discoverProgress: 0,   // 本局进度，每局重新从 0 累计（发现状态本身跨局永久）
        // 非搜集型门恒为已发现；搜集型门按存档恢复（或若存档已标记开启也视为已发现）
        discovered: !discoverBySearch || everDiscovered.has(key) || everOpened.has(key),
      });
    }
  });

  const startIdx = index.get(map.startTileId) ?? 0;
  const spawn = board[startIdx];
  spawn.explored = true;
  spawn.observed = true;
  markExplored(map.id, spawn.defId);

  const run: RunState = {
    active: true,
    mapId: map.id,
    doors,
    board,
    cur: spawn.id,
    prev: spawn.id,
    hp: 0, maxHp: 0,
    mana: BASE.manaMax, maxMana: BASE.manaMax,
    ring: spawn.ring,
    maxRing: Math.max(startRing, spawn.ring),
    bag: [],
    broughtUids: [],
    equipped: emptyEquipped(),
    affixes: [],
    techniques: G.save.techniques.slice(0, G.save.upgrades.technique + (BASE.techniqueSlots || 0)),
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
    target.explored = true;
    markExplored(map.id, target.defId);
    run.cur = target.id;
    run.prev = target.id;
    run.ring = target.ring;
    run.maxRing = Math.max(startRing, target.ring);
  }

  run.affixes = [...G.save.affixes];
  const b = bonuses();
  run.maxHp = BASE.maxHp + b.hp;
  run.hp = run.maxHp;

  observeAround(curTile());
  addLog(`你在${ringName(run.ring)}睁开眼。只看得见相连的地块和十字方向一格，更远的地方什么都看不见。`, 'key');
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
  if (t.explored) return 1;
  return Math.max(1, t.moveCost - t.moveProgress);
}

export function moveOptions(): MoveOption[] {
  const from = curTile();
  if (!from) return [];
  return from.links.filter(id => !linkBlocked(from.id, id)).map(id => {
    const to = G.run.board[id];
    return {
      id,
      cost: entryCost(to),
      angle: neighborAngle(from, to),
      label: dirLabel(from, to),
    };
  });
}

/**
 * 被「看得见的、尚未开启的门」挡住的方向。
 * 这些方向仍然可以被玩家选中（画布箭头 / 方向键 / 骰子托盘按钮），
 * 但选中不代表通过：stepTo() 会在这里拦下来并弹出门上配置的提示。
 * 暗门未显现时不列出，否则会提前泄露隐藏连接。
 */
export interface BlockedOption {
  id: number;
  angle: number;
  label: string;
  door: BoardDoor;
}

export function blockedOptions(): BlockedOption[] {
  const from = curTile();
  if (!G.run.active || !from) return [];
  return from.links.flatMap(id => {
    if (!linkBlocked(from.id, id)) return [];
    const d = doorForLink(from.id, id);
    if (!d || !doorVisible(d)) return [];
    const to = G.run.board[id];
    return [{ id, angle: neighborAngle(from, to), label: dirLabel(from, to), door: d }];
  });
}

// ---------------------------------------------------------------- 骰子池与投掷
/** 已装备道具提供的全部骰子（一件装备可以带多枚） */
export function equippedDice(): DiceDef[] {
  const out: DiceDef[] = [];
  for (const slot of EQUIP_SLOTS) {
    const inst = G.run.equipped[slot];
    if (inst) out.push(...diceByIds(defOf(inst).diceIds));
  }
  return out;
}

/** 取某一类骰子；没装备该类骰子时用 3 图标 / 3 空 的基础骰 */
export function dicePool(type: DiceType): DiceDef[] {
  const out = equippedDice().filter(d => d.type === type);
  if (bonuses().extraDie) out.push({ ...BARE_DICE[type], name: '赌徒', color: '#c77bff' });
  if (!out.length) out.push(BARE_DICE[type]);
  return out;
}

/** 战斗骰池 = 装备里的所有战斗骰 + 两枚徒手基础骰（攻击 / 格挡）
 *  徒手基础骰始终在，保证新手就算全带资源骰也打得过前期的弱怪。 */
export function combatDicePool(): DiceDef[] {
  const out = equippedDice().filter(d => diceCategory(d.type) === 'combat');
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
      faceColorId: face.color,
      faceColorHex: face.color ? DICE_COLOR_MAP[face.color]?.hex : undefined,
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
