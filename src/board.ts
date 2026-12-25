import {
  BASE, BARE_DICE, BOARD, DICE_MAP, DICE_COLOR_MAP, ENEMY_MAP, EQUIP_SLOTS, FACE_ICON, GHOST_MAP,
  ITEM_MAP, RINGS, activeMap, diceByIds, diceCategory,
} from './config';
import {
  G, addLog, defOf, discoveredDoorKeys, emptyEquipped, equippedInstances, exploredIds, markExplored, markObserved,
  activeSpirits, observedIds, openedDoorKeys, startingHp, startingMana, equippedTechniqueIds,
} from './state';
import { unopened } from './loot';
import { dealContents } from './expedition';
import type {
  BoardDoor, BoardTile, DiceDef, DiceType, FaceKind, ItemDef, RollDieView, RunState,
} from './types';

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

/** 地块位置可以跨局记住，名字里可能有内容提示，本趟落脚后才公开。 */
export function locationLabel(t: BoardTile): string {
  return t.visited ? t.label || `${t.col}列${t.row}行` : '未探地块';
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

/** 按钮和快捷键共用。已找到的物品可以免费拾回，清空地块后才搜暗门。 */
export function searchTarget(tile: BoardTile): 'loot' | 'door' | undefined {
  if(!tile.cleared&&['enemy','ghost','gate','event'].includes(tile.kind))return;
  if (unopened(tile)) return 'loot';
  if (!tile.loot.length && pendingDiscoverDoor(tile.id)) return 'door';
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
 * 从配置里的固定地图装配出一局棋盘。
 * 路网和记忆绑定在地块上，遭遇只在本趟有效。搜集骰落定后才抽物品，奇遇抵达时抽，战利品胜利时抽。
 * 连通性 / 每圈撤离点 / Boss 门单通道由 data/validate.ts 在编辑器里守住。
 */
function tierOfTile(d: Pick<BoardTile,'kind'|'refId'|'ring'>): number {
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

  const dealt=dealContents(map);
  const story=map.mainStory;
  if(story?.errandRivals&&!G.save.story.done.includes('soy')){
    // 只在交酱油前按落点匹配同区对手。原卡的路线、出现率、奖励保持不变，不额外抽取随机数。
    for(const id of story.paths.errand){
      const card=dealt.get(id);
      if(card?.kind!=='enemy')continue;
      const change=story.errandRivals.find(x=>x.from===card.refId);
      if(change)card.refId=change.to;
    }
  }
  const board: BoardTile[] = map.tiles.map((d, i) => ({
    id: i,
    defId: d.id,
    label: d.label, waymark:d.waymark, sign: d.sign,
    col: d.col,
    row: d.row,
    x: BOARD.originX + d.col * BOARD.colGap,
    y: BOARD.originY + d.row * BOARD.rowGap,
    ring: d.ring,
    ...dealt.get(d.id)!,
    links: d.links.map(id => index.get(id)).filter((v): v is number => v !== undefined),
    explored: everExplored.has(d.id),
    observed: everObserved.has(d.id),
    moveCost: d.moveCost,
    loot: [],
    found: [],
    cleared: false,
    tier: tierOfTile({...dealt.get(d.id)!,ring:d.ring}),
    pocket: !!d.pocket,
    ...(d.art ? { art: d.art } : {}),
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

  const maxHp = startingHp(), maxMana = startingMana();
  const run: RunState = {
    active: true,
    mapId: map.id,
    doors,
    board,
    cur: spawn.id,
    prev: spawn.id,
    hp: maxHp, maxHp,
    mana: maxMana, maxMana,
    ring: spawn.ring,
    maxRing: Math.max(startRing, spawn.ring),
    bag: [],
    broughtUids: [],
    equipped: emptyEquipped(),
    techniques: equippedTechniqueIds(),
    log: [],
    step: 0,
    pendingMp: 0,
    lastRoll: null,
  };
  G.run = run;
  run.searchRetries = G.save.upgrades.search || 0;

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

  curTile().visited=true;
  run.firstSteps=everExplored.has(curTile().defId)?[]:[curTile().defId];
  observeAround(curTile());
  addLog(`从${ringName(run.ring)}出发。`, 'key');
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
  // 桃源后两区只按本趟足迹折返。旧探索记录仍保留，但不会减免下趟的地形价格。
  if (G.run.mapId === 'taoyuan' && (t.ring === 1 || t.ring === 2)) {
    if (t.visited || t.kind === 'extract' || t.defId === 'b0' || t.defId === 'c0') return 1;
  } else if (t.explored) return 1;
  return Math.max(1, t.moveCost);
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

/** 已有余力时只在存在走得通、但点数不够的路时允许补投。 */
export function canRollMove(): boolean {
  const r = G.run;
  return r.pendingMp === 0 || moveOptions().some(o => r.board[o.id].ring <= r.maxRing && o.cost > r.pendingMp);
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
  return equippedInstances().flatMap(inst=>diceByIds(defOf(inst).diceIds));
}

/** 按钮和路签按第一颗主骰显示。器灵只追加，不替换主骰。 */
export function primaryDie(type:DiceType):DiceDef {
  for(const it of equippedInstances()){
    for(const id of defOf(it).diceIds||[]){
      const d=DICE_MAP[id];
      if(d?.type===type)return d;
    }
  }
  return BARE_DICE[type];
}

/** 取某类骰子，没有可用骰时使用对应基础骰。只计与行动匹配的图标。 */
export function dicePool(type: DiceType, gearDice: DiceDef[] = equippedDice()): DiceDef[] {
  const out = gearDice.filter(d => d.type === type);
  if (!out.length) out.push(BARE_DICE[type]);
  return out.concat(activeSpirits().filter(d=>d.type===type));
}

/** 试穿与实战共用。武器提供攻击骰、衣服提供防御骰时，分别替换对应的徒手骰。 */
export function combatDicePool(gear: ItemDef[] = equippedInstances().map(defOf)): DiceDef[] {
  const out: DiceDef[] = [];
  let armed=false, clothed=false;
  for(const item of gear) {
    for(const die of diceByIds(item.diceIds)) {
      if(diceCategory(die.type)!=='combat')continue;
      if(item.slot==='weapon' && die.type==='attack')armed=true;
      if(item.slot==='armor' && die.type==='defense')clothed=true;
      out.push(die);
    }
  }
  if(!armed)out.push(BARE_DICE.attack);
  if(!clothed)out.push(BARE_DICE.defense);
  return out.concat(activeSpirits().filter(d=>diceCategory(d.type)==='combat'));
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
      faceColors: die.faces.map(f => f.color),
      faceColorId: face.color,
      faceColorHex: face.color ? DICE_COLOR_MAP[face.color]?.hex : undefined,
    });
  }
  return { views, total };
}

/** 移动、暗门和奇遇的成功率预览与实际投掷共用基数。宝箱只统计最终骰面。 */
export function resourceBase(type: 'move' | 'search'): number {
  return type === 'move' ? BASE.moveRollBase : BASE.searchRollBase;
}

export function rollResource(type: 'move' | 'search', pool=dicePool(type)): { views: RollDieView[]; total: number; icons: number } {
  const { views, total: icons } = rollIconDice(pool, type);
  return { views, total: icons + resourceBase(type), icons };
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
