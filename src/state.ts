import { AFFIXES, AFFIX_MAP, BAG, BASE, ITEM_MAP, UPGRADE_DEFS, itemSize } from './config';
import type { AffixDef, EquipSlot, ItemDef, ItemInstance, RunState, SaveData } from './types';

const SAVE_KEY = 'mistfall-save-v1';

let uidCounter = 0;
export function newUid(): string {
  uidCounter += 1;
  return `i${Date.now().toString(36)}${uidCounter.toString(36)}`;
}
export function makeItem(defId: string): ItemInstance {
  return { uid: newUid(), defId };
}
export function defOf(inst: ItemInstance): ItemDef {
  return ITEM_MAP[inst.defId];
}

function defaultSave(): SaveData {
  return {
    version: 4,
    materials: 12,
    upgrades: { affix: 0, bag: 0, vault: 0, rare: 0 },
    stash: [],
    vault: [],
    unlockedRing: 0,
    quizDone: false,
    initialAffixes: [],
    affixes: [],
    runs: 0,
    wins: 0,
  };
}

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw) as SaveData;
    // 玩法大改过几轮，旧存档里可能残留已经不存在的词条 / 道具，清洗一遍。
    // 仓库 / 保险库不存网格坐标（进图时会重新摆放），顺手剥掉 x/y。
    const cleanItems = (arr: unknown): ItemInstance[] =>
      Array.isArray(arr)
        ? arr.filter(i => i && ITEM_MAP[(i as ItemInstance).defId])
          .map(i => ({ uid: (i as ItemInstance).uid, defId: (i as ItemInstance).defId })) as ItemInstance[]
        : [];
    const cleanAffixes = (arr: unknown): string[] =>
      Array.isArray(arr) ? arr.filter(id => AFFIX_MAP[id as string]) as string[] : [];
    const base = defaultSave();
    return {
      ...base, ...parsed,
      version: 4,
      upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
      stash: cleanItems(parsed.stash),
      vault: cleanItems(parsed.vault),
      affixes: cleanAffixes(parsed.affixes),
      initialAffixes: cleanAffixes(parsed.initialAffixes),
    };
  } catch {
    return defaultSave();
  }
}

export function saveGame(): void {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.save)); } catch { /* 隐私模式下静默失败 */ }
}

export function resetSave(): void {
  G.save = defaultSave();
  saveGame();
}

export function createEmptyRun(): RunState {
  return {
    active: false, board: [], cur: 0, prev: 0,
    hp: 0, maxHp: 0, mana: BASE.manaMax, maxMana: BASE.manaMax,
    ring: 0, maxRing: 0,
    bag: [], broughtUids: [], equipped: { weapon: null, armor: null, head: null, trinket: null },
    affixes: [], log: [], step: 0, pendingMp: 0, lastRoll: null,
  };
}

export const G: { save: SaveData; run: RunState } = {
  save: loadSave(),
  run: createEmptyRun(),
};

// ---------------------------------------------------------------- 派生数值
export function affixSlots(): number { return BASE.affixSlots + G.save.upgrades.affix; }
export function vaultSlots(): number { return BASE.vaultSlots + G.save.upgrades.vault * 3; }

/** 背包网格尺寸：4 列固定，行数随「背包扩容」+1 */
export function bagCols(): number { return BAG.cols; }
export function bagRows(): number { return BAG.rows + G.save.upgrades.bag; }
export function bagCells(): number { return bagCols() * bagRows(); }
/** 兼容旧调用：现在表示「背包总格数」而非「物品件数上限」 */
export function bagSlots(): number { return bagCells(); }

/** 词条种类随局外养成增加：初始答题解锁 3 个，每级「词条容量」再解锁 1 个 */
export function availableAffixes(): string[] {
  const owned = new Set(G.save.initialAffixes);
  const extra = AFFIXES.filter(a => !owned.has(a.id));
  return G.save.initialAffixes.concat(extra.slice(0, G.save.upgrades.affix).map(a => a.id));
}

export function activeAffixes(): AffixDef[] {
  return G.run.active
    ? G.run.affixes.map(id => AFFIX_MAP[id]).filter(Boolean)
    : G.save.affixes.map(id => AFFIX_MAP[id]).filter(Boolean);
}

export interface Bonuses {
  atk: number; shield: number; hp: number;
  move: number; search: number;
  extraDie: boolean; manaSave: boolean;
}

export function bonuses(): Bonuses {
  const b: Bonuses = {
    atk: G.save.upgrades.rare,
    shield: 0,
    hp: G.save.upgrades.rare * 2,
    move: 0,
    search: 0,
    extraDie: false,
    manaSave: false,
  };
  for (const a of activeAffixes()) {
    const s = a.stats;
    b.atk += s.atk || 0;
    b.shield += s.shield || 0;
    b.hp += s.hp || 0;
    b.move += s.move || 0;
    b.search += s.search || 0;
    if (s.extraDie) b.extraDie = true;
    if (s.manaSave) b.manaSave = true;
  }
  return b;
}

/** 用于强度匹配：装备 + 词条 + 稀有属性 */
export function playerPower(): number {
  let p = BASE.basePower;
  for (const inst of G.run.active ? G.run.bag : G.save.stash.concat(G.save.vault)) {
    const d = defOf(inst);
    if (d && d.kind === 'equipment') p += d.power || 0;
  }
  for (const a of activeAffixes()) p += a.power;
  return p;
}

export function rareShare(): number {
  return (G.save.upgrades.rare * BASE.rarePowerPerLevel) / playerPower();
}

export function upgradeCapReached(key: 'affix' | 'bag' | 'vault' | 'rare'): boolean {
  if (key !== 'rare') return false;
  const def = UPGRADE_DEFS.find(u => u.key === key)!;
  if (G.save.upgrades.rare >= def.max) return true;
  return ((G.save.upgrades.rare + 1) * BASE.rarePowerPerLevel) / playerPower() > BASE.rareShareCap;
}

export function equipList(): { slot: EquipSlot; inst: ItemInstance | null }[] {
  const src = G.run.active ? G.run.equipped : null;
  if (!src) return [];
  return (Object.keys(src) as EquipSlot[]).map(slot => ({
    slot,
    inst: src[slot] ? (G.run.bag.find(i => i.uid === src[slot]) || null) : null,
  }));
}

// ---------------------------------------------------------------- 网格背包
/** 已占用格标记（rows × cols） */
function occupancy(bag: ItemInstance[], cols: number, rows: number): boolean[][] {
  const occ = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  for (const inst of bag) {
    const d = defOf(inst);
    if (!d) continue;
    const { w, h } = itemSize(d);
    const x = inst.x ?? 0, y = inst.y ?? 0;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const yy = y + j, xx = x + i;
        if (yy >= 0 && yy < rows && xx >= 0 && xx < cols) occ[yy][xx] = true;
      }
    }
  }
  return occ;
}

/** 行优先找第一个能放下 w×h 的空位 */
function findSpot(w: number, h: number, occ: boolean[][], cols: number, rows: number): { x: number; y: number } | null {
  for (let y = 0; y + h <= rows; y++) {
    for (let x = 0; x + w <= cols; x++) {
      let ok = true;
      for (let j = 0; j < h && ok; j++) {
        for (let i = 0; i < w; i++) {
          if (occ[y + j][x + i]) { ok = false; break; }
        }
      }
      if (ok) return { x, y };
    }
  }
  return null;
}

/** 已占用格数（用于 HUD） */
export function bagUsedCells(bag: ItemInstance[] = G.run.bag): number {
  let n = 0;
  for (const inst of bag) {
    const d = defOf(inst);
    if (d) { const s = itemSize(d); n += s.w * s.h; }
  }
  return n;
}

/** 背包里是否还放得下这件物品（只判断，不修改） */
export function canFitItem(defId: string): boolean {
  const d = ITEM_MAP[defId];
  if (!d) return false;
  const { w, h } = itemSize(d);
  if (!w || !h) return false;
  const cols = bagCols(), rows = bagRows();
  return !!findSpot(w, h, occupancy(G.run.bag, cols, rows), cols, rows);
}

/** 自动摆放：成功返回带 x/y 的实例，装不下返回 null */
export function placeInBag(defId: string, uid?: string): ItemInstance | null {
  const d = ITEM_MAP[defId];
  if (!d) return null;
  const { w, h } = itemSize(d);
  if (!w || !h) return null;              // 消耗品不进背包
  const cols = bagCols(), rows = bagRows();
  const spot = findSpot(w, h, occupancy(G.run.bag, cols, rows), cols, rows);
  if (!spot) return null;
  const inst: ItemInstance = { uid: uid || newUid(), defId, x: spot.x, y: spot.y };
  G.run.bag.push(inst);
  return inst;
}

/** 整理背包：按面积从大到小重排，解决 2×2 / 1×2 造成的碎片空间 */
export function compactBag(): void {
  const items = [...G.run.bag].sort((a, b) => {
    const sa = itemSize(defOf(a)), sb = itemSize(defOf(b));
    return sb.w * sb.h - sa.w * sa.h || sb.h - sa.h;
  });
  G.run.bag = [];
  for (const it of items) {
    if (!placeInBag(it.defId, it.uid)) {
      // 理论上不会；兜底保留（无坐标时渲染会落在左上角）
      G.run.bag.push({ uid: it.uid, defId: it.defId });
    }
  }
}

/** 丢弃一件物品，并清掉对应装备槽 */
export function discardFromBag(uid: string): void {
  const i = G.run.bag.findIndex(x => x.uid === uid);
  if (i < 0) return;
  G.run.bag.splice(i, 1);
  for (const s of Object.keys(G.run.equipped) as EquipSlot[]) {
    if (G.run.equipped[s] === uid) G.run.equipped[s] = null;
  }
}

export function addLog(text: string, cls?: string): void {
  if (!G.run.active) return;
  G.run.log.unshift({ text, cls });
  if (G.run.log.length > 60) G.run.log.length = 60;
}
