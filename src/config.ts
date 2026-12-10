import type {
  ItemDef, AffixDef, EnemyDef, EventDef, RingDef, EquipSlot, DiceDef,
  DiceFace, DiceType, FaceKind,
} from './types';

/** 所有可调数值与内容都集中在这里。改平衡只改这个文件。 */

// ---------------------------------------------------------------- 骰子
/** 一个面：null = 空面（没有图标）；其它 = 该图标 */
const f = (icon: FaceKind | null): DiceFace => ({ icon });

/**
 * 造一枚骰子。faces 里逐面写出「有没有图标 / 是什么图标」，完全可配置。
 * 基础骰 = 6 面里 3 面有图标、3 面空；装备骰可以配置更多图标面。
 */
const D = (name: string, color: string, type: DiceType, icons: (FaceKind | null)[]): DiceDef => ({
  name, color, type, faces: icons.map(f),
});

export function diceCategory(type: DiceType): 'combat' | 'resource' {
  return type === 'attack' || type === 'defense' ? 'combat' : 'resource';
}

export const DICE_TYPE_LABEL: Record<DiceType, string> = {
  attack: '攻击骰', defense: '防御骰', move: '移动骰', search: '搜集骰',
};
export const DICE_TYPE_COLOR: Record<DiceType, string> = {
  attack: '#ff7a72', defense: '#6fb7ff', move: '#57d9c8', search: '#f0b560',
};

/** 徒手基础骰：3 个图标面 + 3 个空面 */
export const BARE_DICE: Record<DiceType, DiceDef> = {
  attack: D('徒手', '#8fa0ac', 'attack', ['attack', 'attack', 'attack', null, null, null]),
  defense: D('格挡', '#8fa0ac', 'defense', ['defense', 'defense', 'defense', null, null, null]),
  move: D('徒步', '#8fa0ac', 'move', ['move', 'move', 'move', null, null, null]),
  search: D('徒手', '#8fa0ac', 'search', ['search', 'search', 'search', null, null, null]),
};

export const FACE_LABEL: Record<FaceKind | 'blank', string> = {
  attack: '攻击', defense: '防御', move: '移动', search: '搜集',
  heal: '治疗', crit: '暴击', energy: '能量', blank: '空',
};
export const FACE_ICON: Record<FaceKind | 'blank', string> = {
  attack: '⚔', defense: '⛨', move: '➜', search: '⌕',
  heal: '✚', crit: '✦', energy: '◇', blank: '·',
};

// ---------------------------------------------------------------- 圈层
export const RINGS: RingDef[] = [
  { name: '外圈 · 灰雾', mul: 1.0, color: '#12222a', glow: '#57d9c8', bossName: '雾门守卒' },
  { name: '内圈 · 沉矿', mul: 1.35, color: '#1d1c33', glow: '#8f9bff', bossName: '沉矿监察者' },
  { name: '核心圈 · 余烬', mul: 1.8, color: '#2c1724', glow: '#ff9b6b', bossName: '余烬回响' },
];

// ---------------------------------------------------------------- 棋盘布局 / 相机
/**
 * 棋盘按「层」向右推进。地块很大（世界单位 ×2，给后续美术留空间），
 * 相机只拍到角色格与相邻一格。层距 / 车道距 ≈ 地块尺寸 + 间隙。
 */
export const BOARD = {
  layers: 18,
  laneCount: 4,
  layerGap: 312,
  laneGap: 300,
  originX: 280,
  originY: 280,
  /** 地块边长（世界单位）—— 相比上一版放大两倍 */
  tileSize: 236,
  gateLayers: [6, 12, 17],
  pocketChance: 0.55,
};

export const VIEW = {
  /** 相机视野约等于几格高：拉近一点，让大地块在屏幕上更饱满 */
  tiles: 2.6,
  minScale: 0.34,
  maxScale: 1.1,
  /** 拖动画面时允许偏离角色多远（世界单位） */
  dragLimit: 520,
};

// ---------------------------------------------------------------- 背包网格
/** 基础 4 列 × 5 行 = 20 格；「背包扩容」每级 +1 行 */
export const BAG = { cols: 4, rows: 5 };

/**
 * 道具在背包里占几格。可在 ItemDef 上用 w/h 覆盖，默认按类型 / 槽位推断：
 *   衣服(护甲) 2×2 · 剑(武器) 1×2 · 头部 2×1 · 饰品 / 材料 1×1 · 消耗品 0（不占）
 */
export function itemSize(d: ItemDef): { w: number; h: number } {
  if (d.w && d.h) return { w: d.w, h: d.h };
  if (d.kind === 'consumable') return { w: 0, h: 0 };
  if (d.kind === 'material') return { w: 1, h: 1 };
  if (d.slot === 'armor') return { w: 2, h: 2 };
  if (d.slot === 'weapon') return { w: 1, h: 2 };
  if (d.slot === 'head') return { w: 2, h: 1 };
  return { w: 1, h: 1 };
}

// ---------------------------------------------------------------- 道具
export const ITEMS: ItemDef[] = [
  // ---- 武器（默认 1×2，长条）
  {
    id: 'rusty_blade', name: '锈铁短剑', icon: '🗡', kind: 'equipment', rarity: 'common',
    slot: 'weapon', color: '#c9704a', power: 3,
    desc: '最普通的一把刃。攻击骰 ×1。',
    dice: D('锈刃', '#c9704a', 'attack', ['attack', 'attack', 'attack', null, null, null]),
  },
  {
    id: 'wood_bow', name: '雾木弓', icon: '🏹', kind: 'equipment', rarity: 'common',
    slot: 'weapon', color: '#a8c06a', power: 3,
    desc: '轻，偶尔能扎中要害。攻击骰 ×1（带暴击面）。',
    dice: D('雾弓', '#a8c06a', 'attack', ['attack', 'attack', 'crit', null, null, null]),
  },
  {
    id: 'scav_hook', name: '拾荒钩', icon: '🪝', kind: 'equipment', rarity: 'common',
    slot: 'weapon', color: '#c9a06a', power: 3,
    desc: '探进缝里把东西勾出来。搜集骰 ×1。',
    dice: D('荒钩', '#c9a06a', 'search', ['search', 'search', 'search', null, null, null]),
  },
  {
    id: 'void_lantern', name: '虚空灯', icon: '🔮', kind: 'equipment', rarity: 'epic',
    slot: 'weapon', color: '#b98bff', power: 8, w: 2, h: 2,
    desc: '灯芯里烧着别人的记忆。强力攻击骰 ×1。个头也大，占 2×2。',
    dice: D('虚灯', '#b98bff', 'attack', ['attack', 'attack', 'attack', 'attack', 'crit', null]),
  },

  // ---- 护甲（默认 2×2，衣服最大件）
  {
    id: 'cloth_armor', name: '粗布甲', icon: '🧥', kind: 'equipment', rarity: 'common',
    slot: 'armor', color: '#6f9f7f', power: 3,
    desc: '聊胜于无。防御骰 ×1。占 2×2。',
    dice: D('布甲', '#6f9f7f', 'defense', ['defense', 'defense', 'defense', null, null, null]),
  },
  {
    id: 'iron_mail', name: '铁锁甲', icon: '🛡', kind: 'equipment', rarity: 'rare',
    slot: 'armor', color: '#8fa8c8', power: 5,
    desc: '沉，但能扛。防御骰 ×1（带治疗面）。占 2×2。',
    dice: D('铁锁', '#8fa8c8', 'defense', ['defense', 'defense', 'defense', 'heal', null, null]),
  },
  {
    id: 'mist_coat', name: '雾行衣', icon: '🥼', kind: 'equipment', rarity: 'rare',
    slot: 'armor', color: '#7fc7b8', power: 5,
    desc: '布料吸雾，走起来轻。移动骰 ×1。占 2×2。',
    dice: D('行衣', '#7fc7b8', 'move', ['move', 'move', 'move', 'move', null, null]),
  },

  // ---- 头部（默认 2×1，横放）
  {
    id: 'leather_cap', name: '皮帽', icon: '🎩', kind: 'equipment', rarity: 'common',
    slot: 'head', color: '#b08b62', power: 3,
    desc: '压低帽檐，雾就没那么刺眼。混合骰 ×1。占 2×1。',
    dice: D('皮帽', '#b08b62', 'defense', ['defense', 'attack', 'defense', null, null, null]),
  },
  {
    id: 'probe_lamp', name: '探查灯', icon: '🔦', kind: 'equipment', rarity: 'rare',
    slot: 'head', color: '#e8d488', power: 5,
    desc: '光柱扫过的地方，藏不住东西。搜集骰 ×1。',
    dice: D('探灯', '#e8d488', 'search', ['search', 'search', 'search', 'search', null, null]),
  },
  {
    id: 'crown_shard', name: '冠冕碎片', icon: '👑', kind: 'equipment', rarity: 'rare',
    slot: 'head', color: '#f0cf7a', power: 5,
    desc: '某个失败者的东西。攻击骰 ×1（偏暴击）。',
    dice: D('碎冠', '#f0cf7a', 'attack', ['crit', 'attack', 'attack', null, null, null]),
  },

  // ---- 饰品（默认 1×1，最小件）
  {
    id: 'lucky_coin', name: '幸运币', icon: '🪙', kind: 'equipment', rarity: 'common',
    slot: 'trinket', color: '#e8b45c', power: 3,
    desc: '两面都是正面，只是你不知道哪一面。混合骰 ×1。',
    dice: D('幸币', '#e8b45c', 'attack', ['attack', 'defense', 'heal', null, null, null]),
  },
  {
    id: 'brass_compass', name: '铜罗盘', icon: '🧭', kind: 'equipment', rarity: 'common',
    slot: 'trinket', color: '#c7a86b', power: 3,
    desc: '指针不指北，只指「那边雾薄一点」。移动骰 ×1。',
    dice: D('罗盘', '#c7a86b', 'move', ['move', 'move', 'move', null, null, null]),
  },
  {
    id: 'spyglass', name: '窥镜', icon: '🔍', kind: 'equipment', rarity: 'epic',
    slot: 'trinket', color: '#9bd8ff', power: 8, w: 1, h: 2,
    desc: '看得越远，拿得越多。强力搜集骰 ×1。细长，占 1×2。',
    dice: D('窥镜', '#9bd8ff', 'search', ['search', 'search', 'search', 'search', 'search', null]),
  },
  {
    id: 'ember_charm', name: '余烬护符', icon: '🔥', kind: 'equipment', rarity: 'epic',
    slot: 'trinket', color: '#ff8f5e', power: 8,
    desc: '还烫着。高数值攻击骰 ×1。',
    dice: D('余烬', '#ff8f5e', 'attack', ['attack', 'crit', 'attack', 'attack', 'heal', null]),
  },
  {
    id: 'gale_bell', name: '风铃', icon: '🎐', kind: 'equipment', rarity: 'epic',
    slot: 'head', color: '#a8e8ff', power: 8, w: 2, h: 1,
    desc: '风推着你走。强力移动骰 ×1。占 2×1。',
    dice: D('风铃', '#a8e8ff', 'move', ['move', 'move', 'move', 'move', 'move', null]),
  },

  // ---- 消耗品（搜到即生效，不占背包）
  {
    id: 'mana_pill', name: '灵力丹', icon: '◉', kind: 'consumable', rarity: 'common',
    manaRestore: 8, power: 0,
    desc: '含住一颗，雾里的凉意会退开一点。搜到即恢复 8 点灵力，不占背包。',
  },

  // ---- 养成材料（1×1）
  { id: 'dust', name: '净化尘', icon: '✦', kind: 'material', rarity: 'common', materialValue: 1, desc: '局外养成的基础材料。', power: 0 },
  { id: 'crystal', name: '提纯晶核', icon: '◆', kind: 'material', rarity: 'rare', materialValue: 3, desc: '提纯链条的中段产物。', power: 0 },
  { id: 'core', name: '核心残片', icon: '⬢', kind: 'material', rarity: 'epic', materialValue: 8, desc: '只从核心圈带得出来。', power: 0 },
];

export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const MANA_PILL = 'mana_pill';

// ---------------------------------------------------------------- 词条
export const AFFIXES: AffixDef[] = [
  { id: 'keen', name: '锋锐', desc: '每个攻击图标额外 +1 伤害', color: '#ff6b4a', power: 4, stats: { atk: 1 } },
  { id: 'bulwark', name: '坚壁', desc: '每个防御图标额外 +1 护盾', color: '#4aa8ff', power: 4, stats: { shield: 1 } },
  { id: 'swift', name: '疾行', desc: '投出的移动力 +1', color: '#57d9c8', power: 4, stats: { move: 1 } },
  { id: 'scout', name: '锐眼', desc: '投出的搜集进度 +1', color: '#f0b560', power: 4, stats: { search: 1 } },
  { id: 'vitality', name: '生机', desc: '最大生命 +10', color: '#6bffa0', power: 3, stats: { hp: 10 } },
  { id: 'gambler', name: '赌徒', desc: '行动时额外投 1 枚同类基础骰', color: '#c77bff', power: 5, stats: { extraDie: true } },
  { id: 'scavenger', name: '拾荒', desc: '行动时 25% 概率不消耗灵力', color: '#9fb0c0', power: 3, stats: { manaSave: true } },
];
export const AFFIX_MAP: Record<string, AffixDef> = Object.fromEntries(AFFIXES.map(a => [a.id, a]));

export const QUIZ: { q: string; a: { label: string; desc: string; affix: string }[] }[] = [
  {
    q: '你第一次走进灰雾，先靠什么认路？',
    a: [
      { label: '脚下的步子', desc: '雾再厚，也能一步一步踩出去。', affix: 'swift' },
      { label: '眼睛里的光', desc: '先看清哪一格里有东西。', affix: 'scout' },
    ],
  },
  {
    q: '雾里有个没打开的箱子，身后传来脚步声。',
    a: [
      { label: '先开箱', desc: '来都来了，先摸一把。', affix: 'keen' },
      { label: '先找掩体', desc: '活着才算数。', affix: 'bulwark' },
    ],
  },
  {
    q: '灵力快见底了，前方还有一格没搜过。',
    a: [
      { label: '再摇一次', desc: '总该有更好的点数。', affix: 'gambler' },
      { label: '省着点用', desc: '把每一分灵力都算清楚。', affix: 'scavenger' },
    ],
  },
];

// ---------------------------------------------------------------- 敌人
/** 前期强度刻意压低：新手带四件初始装备也能打赢，靠圈层倍率 / Boss / 幽灵逐步抬难度 */
export const ENEMIES: EnemyDef[] = [
  { id: 'rat', name: '拾荒鼠', icon: '🐀', hp: 3, attack: 1, tier: 1 },
  { id: 'wraith', name: '雾影', icon: '👻', hp: 5, attack: 2, tier: 2 },
  { id: 'guard', name: '锈卫', icon: '🗿', hp: 7, attack: 3, tier: 3 },
  { id: 'boss0', name: '雾门守卒', icon: '⚔', hp: 10, attack: 3, tier: 4, boss: true, ring: 0 },
  { id: 'boss1', name: '沉矿监察者', icon: '⛓', hp: 16, attack: 4, tier: 5, boss: true, ring: 1 },
  { id: 'boss2', name: '余烬回响', icon: '☄', hp: 24, attack: 5, tier: 6, boss: true, ring: 2 },
];
export const ENEMY_MAP: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.map(e => [e.id, e]));

export const GHOST_NAMES = ['旅人·阿岚', '灰鸽', '第七次撤离', '未命名构筑', '拾灯者', '空背包'];

// ---------------------------------------------------------------- 随机事件
export const EVENTS: EventDef[] = [
  {
    id: 'well', title: '雾中水井', text: '井口结着一层薄霜，水面映不出你的脸。',
    options: [
      { label: '喝一口', effect: 'heal', value: 10 },
      { label: '把井绳拆走', effect: 'material', value: 2 },
      { label: '绕开', effect: 'nothing', value: 0 },
    ],
  },
  {
    id: 'camp', title: '熄灭的营火', text: '有人比你先到，但没来得及撤离。灰烬还是温的。',
    options: [
      { label: '翻找遗物', effect: 'loot', value: 2 },
      { label: '坐下歇一会', effect: 'mana', value: 10 },
      { label: '别碰', effect: 'nothing', value: 0 },
    ],
  },
  {
    id: 'shrine', title: '提纯祭坛', text: '石台上刻着链条状的纹路，把手放上去会有轻微的刺痛。',
    options: [
      { label: '献出体力', effect: 'damage', value: 6 },
      { label: '刮下纹路里的结晶', effect: 'material', value: 4 },
      { label: '记下位置就走', effect: 'nothing', value: 0 },
    ],
  },
  {
    id: 'mirror', title: '碎镜', text: '镜里的人穿着你没见过的装备，动作比你慢半拍。',
    options: [
      { label: '伸手进去', effect: 'loot', value: 1 },
      { label: '砸碎它', effect: 'mana', value: 6 },
      { label: '快步离开', effect: 'nothing', value: 0 },
    ],
  },
];

// ---------------------------------------------------------------- 全局数值
export const BASE = {
  vaultSlots: 6,
  affixSlots: 3,
  maxHp: 46,

  // ---- 灵力
  manaMax: 28,
  manaCostMove: 1,
  manaCostSearch: 1,
  manaCostCombat: 1,
  manaCostFlee: 1,
  /** 灵力为 0 时，每次行动掉多少血 */
  manaStarveDamage: 3,
  manaPillRestore: 8,

  // ---- 绕开敌人
  /** 绕开所需移动力 = base + tier * perTier */
  fleeMoveBase: 1,
  fleeMovePerTier: 1,

  // ---- 投骰基数
  moveRollBase: 1,
  searchRollBase: 1,

  // ---- 强度
  rarePowerPerLevel: 2,
  basePower: 40,
  rareShareCap: 0.2,
};

export function fleeCostOf(tier: number): number {
  return BASE.fleeMoveBase + tier * BASE.fleeMovePerTier;
}

export const UPGRADE_DEFS: { key: 'affix' | 'bag' | 'vault' | 'rare'; name: string; desc: string; max: number; cost: (lv: number) => number }[] = [
  { key: 'affix', name: '词条容量', desc: '最大可装备词条数 +1', max: 4, cost: lv => 8 + lv * 6 },
  { key: 'bag', name: '背包扩容', desc: '背包 +1 行（4 格）', max: 3, cost: lv => 6 + lv * 5 },
  { key: 'vault', name: '保险库扩容', desc: '保险库格子 +3', max: 4, cost: lv => 10 + lv * 7 },
  { key: 'rare', name: '稀有属性', desc: '攻击 +1 / 生命 +2（占总强度 ≤20%）', max: 3, cost: lv => 14 + lv * 10 },
];

export const SLOT_LABEL: Record<EquipSlot, string> = {
  weapon: '武器', armor: '护甲', head: '头部', trinket: '饰品',
};
export const EQUIP_SLOTS: EquipSlot[] = ['weapon', 'armor', 'head', 'trinket'];

export const INITIAL_STASH = ['rusty_blade', 'cloth_armor', 'probe_lamp', 'brass_compass'];
