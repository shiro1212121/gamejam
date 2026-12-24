import { CONFIG, activeMap } from './data/load';
import { compileDice, equipDice } from './data/gearDice';
import { registerChestQualities } from './data/chestRules';
import type { GameConfig, UpgradeDefData } from './data/types';
import type {
  ItemDef, EnemyDef, EventDef, RingDef, EquipSlot, DiceDef,
  DiceColorDef, DiceFace, DiceType, FaceKind, TechniqueDef, LootPoolDef, StyleDef,
} from './types';

/**
 * 运行时的配置视图。
 * 所有数值与内容表的**唯一事实来源**是 src/data/game.json（编辑器可导出定稿），
 * 本文件只负责把数据装配成各模块已经在用的常量名，并保留无法 JSON 化的派生函数。
 * 改数值请改配置，不要改这里。
 */
export { CONFIG, activeMap };
export const DUEL=CONFIG.duel;
export type { GameConfig };

// ---------------------------------------------------------------- 骰子
/** 一个面：null = 空面（没有图标）；其它 = 该图标 */
const f = (icon: FaceKind | null): DiceFace => ({ icon });

/** 造一枚骰子（编辑器与脚本里构造 DiceDef 用） */
const D = (name: string, color: string, type: DiceType, icons: (FaceKind | null)[]): DiceDef => ({
  name, color, type, faces: icons.map(f),
});
export { D, f };

export function diceCategory(type: DiceType): 'combat' | 'resource' {
  return type === 'attack' || type === 'defense' ? 'combat' : 'resource';
}

export const DICE_TYPE_LABEL: Record<DiceType, string> = {
  attack: '攻击骰', defense: '防御骰', move: '移动骰', search: '搜集骰',
};
export const DICE_TYPE_COLOR: Record<DiceType, string> = {
  attack: '#ff7a72', defense: '#6fb7ff', move: '#57d9c8', search: '#f0b560',
};

/** 未穿戴对应装备时使用的基础骰。 */
export const BARE_DICE = CONFIG.dice.bare;

/** 骰面颜色预设：心法条件按这里的 id 统计颜色 */
export const DICE_COLORS: DiceColorDef[] = CONFIG.diceColors;
export const DICE_COLOR_MAP: Record<string, DiceColorDef> = Object.fromEntries(DICE_COLORS.map(c => [c.id, c]));

/** 骰子库：装备 / 敌人 / 心魔按 id 引用，一件装备可带多枚 */
export const DICE_DEFS: DiceDef[] = CONFIG.diceDefs;
export const DICE_MAP: Record<string, DiceDef> = Object.fromEntries(DICE_DEFS.map(d => [d.id || '', d]));
export function diceByIds(ids?: string[]): DiceDef[] {
  return (ids || []).map(id => DICE_MAP[id]).filter(Boolean);
}

/** 道具库表：格子上的搜集配置按 id 引用；entries 里的 count 是一次产出的件数 */
export const LOOT_POOLS: LootPoolDef[] = CONFIG.lootPools;
export const LOOT_POOL_MAP: Record<string, LootPoolDef> = Object.fromEntries(LOOT_POOLS.map(p => [p.id, p]));

/** 心法表 */
export const TECHNIQUES: TechniqueDef[] = CONFIG.techniques;
export const TECHNIQUE_MAP: Record<string, TechniqueDef> = Object.fromEntries(TECHNIQUES.map(t => [t.id, t]));

export const STYLES = CONFIG.styles || [];
export const STYLE_MAP: Record<string,StyleDef> = Object.fromEntries(STYLES.map(x=>[x.id,x]));
export const EVENT_POOL_MAP = Object.fromEntries((CONFIG.eventPools || []).map(p=>[p.id,p]));

export const FACE_LABEL: Record<FaceKind | 'blank', string> = {
  attack: '攻击', defense: '防御', move: '移动', search: '搜集',
  heal: '治疗', crit: '暴击', energy: '能量', blank: '空',
  critUp:'暴伤', poison:'火', seal:'封', star:'星', divine:'神符',
};
export const FACE_ICON: Record<FaceKind | 'blank', string> = {
  attack: '⚔', defense: '⛨', move: '➜', search: '⌕',
  heal: '✚', crit: '✦', energy: '◇', blank: '·',
  critUp:'✷', poison:'火', seal:'封', star:'★', divine:'神',
};
/** 骰面美术：语义图标 → public 下的图片路径（编辑器「资源」页配置，缺省用上面的符号） */
export const DICE_FACE_ART: Partial<Record<FaceKind, string>> = CONFIG.assets?.diceFaces || {};
/** 把配置里的美术路径转成运行时 URL */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}
/** 由显示符号反查语义图标（3D 骰子逐面刷新时拿到的是符号） */
export function faceKindOfGlyph(glyph: string): FaceKind | null {
  for (const [k, g] of Object.entries(FACE_ICON)) {
    if (k !== 'blank' && g === glyph) return k as FaceKind;
  }
  return null;
}

// ---------------------------------------------------------------- 圈层 / 布局 / 背包
export const RINGS: RingDef[] = CONFIG.rings;
export const BOARD = CONFIG.layout.board;
export const VIEW = CONFIG.layout.view;
export const BAG = CONFIG.layout.bag;

/**
 * 道具在背包里占几格。可在 ItemDef 上用 w/h 覆盖，默认按类型 / 槽位推断：
 *   衣服(护甲) 2×2 · 剑(武器) 1×2 · 鞋子 2×1 · 饰品 / 背包道具 / 材料 / 食物 1×1
 */
export function itemSize(d: ItemDef): { w: number; h: number } {
  if (d.w && d.h) return { w: d.w, h: d.h };
  if (d.kind === 'consumable' || d.kind === 'material') return { w: 1, h: 1 };
  if (d.slot === 'armor') return { w: 2, h: 2 };
  if (d.slot === 'weapon') return { w: 1, h: 2 };
  if (d.slot === 'shoes') return { w: 2, h: 1 };
  return { w: 1, h: 1 };
}

// ---------------------------------------------------------------- 内容表
compileDice(DUEL,DICE_MAP,Object.fromEntries(STYLES.map(s=>[s.id,s.name])));
export const ITEMS: ItemDef[] = CONFIG.items.map(base=>{
  const d={...base};
  if(d.kind==='equipment'&&d.slot==='backpack')d.diceIds=[];
  equipDice(DUEL,d,1);
  return d;
});
export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEMS.map(i => [i.id, i]));
registerChestQualities(ITEMS,ITEM_MAP,DUEL);
export const MEALS = ITEMS.filter(it=>it.kind==='consumable'&&it.recipe);

export const ENEMIES: EnemyDef[] = CONFIG.enemies;
export const ENEMY_MAP: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.map(e => [e.id, e]));
export const GHOSTS = CONFIG.ghosts;
export const GHOST_MAP = Object.fromEntries(GHOSTS.map(g => [g.id, g]));

export const EVENTS: EventDef[] = CONFIG.events;
export const EVENT_MAP: Record<string, EventDef> = Object.fromEntries(EVENTS.map(e => [e.id, e]));

// ---------------------------------------------------------------- 全局数值
export const BASE = CONFIG.balance;

export function fleeCostOf(tier: number): number {
  return BASE.fleeMoveBase + tier * BASE.fleeMovePerTier;
}

export const UPGRADE_DEFS = BASE.upgradeDefs.map(u => ({
  ...u, cost:(lv:number)=>u.costs[lv] ?? 0,
}));

export function levelGain(key:UpgradeDefData['key'],level:number) {
  const gains=UPGRADE_DEFS.find(u=>u.key===key)?.gains || [];
  return gains.slice(0,level).reduce((n,x)=>n+x,0);
}

export const SLOT_LABEL: Record<EquipSlot, string> = {
  weapon: '武器', armor: '衣服', shoes: '鞋子', trinket: '头冠', backpack: '背包',
};
export const EQUIP_SLOTS: EquipSlot[] = ['weapon', 'armor', 'shoes', 'trinket', 'backpack'];

export const INITIAL_STASH = BASE.initialStash;
