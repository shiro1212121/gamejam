export type Rarity = 'common' | 'rare' | 'epic';
/** consumable = 搜到即生效的消耗品（灵力丹），不占背包 */
export type ItemKind = 'equipment' | 'material' | 'consumable';
export type EquipSlot = 'weapon' | 'armor' | 'shoes' | 'trinket' | 'backpack';

/** 骰面图标类型。null / 空面 = 什么都没有 */
export type FaceKind = 'attack' | 'defense' | 'move' | 'search' | 'heal' | 'crit' | 'energy';
/**
 * 骰子分两大类：
 *   战斗骰 combat  → attack 攻击骰 / defense 防御骰
 *   资源骰 resource → move 移动骰 / search 搜集骰
 */
export type DiceType = 'attack' | 'defense' | 'move' | 'search';
export type DiceCategory = 'combat' | 'resource';

/**
 * 骰面颜色必须先预设再引用。心法条件里的「掷出 N 个 XX 颜色」按 id 统计。
 * id 用英文 / 数字 / 下划线最稳；hex 只是显示用的色值。
 */
export interface DiceColorDef { id: string; name: string; hex: string; }

/** 骰面上没有数字，只有「有没有图标 / 是什么图标」+ 一个预设颜色 */
export interface DiceFace {
  icon: FaceKind | null;
  /** DiceColorDef.id；空面也可以带颜色（心法按颜色统计时仍然算数） */
  color?: string;
}
export interface DiceDef {
  /** 骰子库里的稳定 id；基础骰（dice.bare）没有 id */
  id?: string;
  name: string;
  /** 骰子本体的展示色（hex），与骰面预设颜色是两回事 */
  color: string;
  type: DiceType;
  /** 通常 6 面。哪几面有图标、是什么图标、什么颜色，全部可配置 */
  faces: DiceFace[];
}

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  kind: ItemKind;
  rarity: Rarity;
  desc: string;
  slot?: EquipSlot;
  /** 提供的骰子：引用 diceDefs 里的 id，一件装备可以带多枚 */
  diceIds?: string[];
  color?: string;
  materialValue?: number;
  /** 灵力丹：搜到即恢复灵力，不占背包 */
  manaRestore?: number;
  /** 搜集这件道具所需的本格累计搜集进度（配置在道具上，不再写在格子上） */
  searchNeed?: number;
  power?: number;
  /** 背包网格中占用的宽 / 高（格数）。不填则由 itemSize() 按 kind / slot 推断 */
  w?: number;
  h?: number;
  /** 仅背包道具（slot = backpack）：装备后把角色背包替换为该列数 × 行数 */
  bagCols?: number;
  bagRows?: number;
}

/** 一个物品实例。在背包里时 x/y 是左上角坐标；穿在装备栏里时不占格子、没有坐标 */
export interface ItemInstance { uid: string; defId: string; x?: number; y?: number; }

export interface AffixStats {
  atk?: number;
  shield?: number;
  hp?: number;
  move?: number;
  search?: number;
  extraDie?: boolean;
  /** 行动时有概率不消耗灵力 */
  manaSave?: boolean;
}

export interface AffixDef {
  id: string;
  name: string;
  desc: string;
  color: string;
  power: number;
  stats: AffixStats;
}

/** 心法条件比较方式：达到 / 恰好 / 不超过 */
export type CondCmp = '>=' | '==' | '<=';
/** 心法条件的递归节点：与 / 或 / 非可以任意嵌套 */
export type TechniqueCondition =
  | { kind: 'always' }
  | { kind: 'icon'; icon: FaceKind | 'blank'; n: number; cmp: CondCmp }
  | { kind: 'color'; color: string; n: number; cmp: CondCmp }
  | { kind: 'and' | 'or'; children: TechniqueCondition[] }
  | { kind: 'not'; child: TechniqueCondition };

/** 公式的一项：op 是它与上一项的运算；第一项忽略 op。kind=const 用 value，icon/color 用本次掷骰统计 */
export interface FormulaTerm {
  op: '+' | '-' | '*' | '/';
  kind: 'const' | 'icon' | 'color';
  value?: number;
  icon?: FaceKind | 'blank';
  color?: string;
}
export interface TechniqueEffect {
  type: 'damage' | 'shield';
  /** 从左到右依次做加减乘除，结果四舍五入取整；除零按 0 处理 */
  terms: FormulaTerm[];
}
/** 心法：一次攻击掷骰满足条件，就释放额外效果 */
export interface TechniqueDef {
  id: string;
  name: string;
  desc: string;
  color: string;
  condition: TechniqueCondition;
  effects: TechniqueEffect[];
}

export interface EnemyDef {
  id: string;
  name: string;
  icon: string;
  hp: number;
  /** 基础攻击：叠加在敌人掷骰结果上（不再是固定攻击力） */
  attack?: number;
  /** 敌人的骰子：引用 diceDefs 里的 id；不填则用一枚基础攻击骰 */
  diceIds?: string[];
  /** 等级：越高，撤退后绕开所需移动力越多 */
  tier: number;
  boss?: boolean;
  ring?: number;
  ghost?: boolean;
  /** 战胜后的固定奖励道具 id */
  rewards?: string[];
}

export interface EventOption {
  label: string;
  effect: 'heal' | 'mana' | 'loot' | 'material' | 'damage' | 'nothing';
  value: number;
}
export interface EventDef { id: string; title: string; text: string; options: EventOption[]; }

/** 道具库里的一组道具信息：一次抽中它就产出 count 件 itemId，weight 是被抽中的相对权重 */
export interface LootPoolEntry { itemId: string; count: number; weight: number; }
/** 道具库：多组道具信息，按权重随机抽一组 */
export interface LootPoolDef { id: string; name: string; entries: LootPoolEntry[]; }
/** 格子上的一条搜集配置：依次判断概率，命中就从道具库里抽取 */
export interface TileLootRoll {
  /** 道具库 id */
  poolId: string;
  /** 命中概率，0..100 */
  chance: number;
  /** true = 每局重新进图都可再刷；false = 一旦刷出过，跨局永久不再出 */
  refresh: boolean;
  /** 这条配置最多抽取几次（留空 = 用地块剩余额度） */
  max?: number;
}
/** 本局预掷出来的待搜集道具：need 来自道具定义，rollKey 用于标记不刷新库的耗尽 */
export interface BoardLootItem { id: string; count: number; need: number; rollKey: string; }

/** 门的两种：普通门（两侧都看得见）/ 暗门（只在门所属地块被探索后才看得见） */
export type DoorKind = 'normal' | 'secret';
/** 开门要消耗的一种材料：材料道具 id + 数量 */
export interface DoorCost { id: string; count: number; }

/** 一扇门位于 hostId 地块中、与 toId 地块相连的地方 */
export interface BoardDoor {
  /** 稳定标识：`<host 配置 id>><to 配置 id>` */
  key: string;
  /** 门所属的地块（区域 A，暗门只在它被探索过之后显现） */
  hostId: number;
  /** 门连接的另一地块（区域 B） */
  toId: number;
  kind: DoorKind;
  cost: DoorCost[];
  /** 配置在门上的通行提示；空串 = 不弹提示 */
  message: string;
  /** 是否已开启：开门后跨局永久保留（由存档 openedDoors 恢复），默认关闭 */
  opened: boolean;
  /** 是否靠「在本格搜集」才能发现（仅 secret 门）。未发现前整条连线隐藏 */
  discoverBySearch: boolean;
  /** 发现所需搜集进度（本格道具清空后逐次累计，达标才发现） */
  searchNeed: number;
  /** 本局已累计的暗门发现进度（不进存档，每局从 0 开始） */
  discoverProgress: number;
  /** 是否已被搜集发现（由存档 discoveredDoors 恢复）；非搜集型门恒为 true */
  discovered: boolean;
}

/** 棋盘上的一个格子（大地块） */
export interface BoardTile {
  id: number;
  /** 配置态稳定 id，用于跨局持久化「已探索」 */
  defId: string;
  col: number;
  row: number;
  x: number;   // 世界坐标（像素）
  y: number;
  ring: number;
  kind: TileKind;
  links: number[];
  /** 已探索：本场或以往的探索曾经到过（跨局持久化，回头只需 1 点移动力） */
  explored: boolean;
  /** 已观察：到达某格后观察半径内的格子（跨局持久化，下局仍记得位置但不揭晓内容） */
  observed: boolean;
  /** 未探索时进入所需的移动力 */
  moveCost: number;
  /** 已经投入、但还不够进去的移动力 */
  moveProgress: number;
  /** 该格累计的搜集进度 */
  searchProgress: number;
  /** 本局进图时预掷好的待搜集道具，按 need 升序 */
  loot: BoardLootItem[];
  /** 本格累计最多抽取几次（进图预掷时的上限快照） */
  lootMax: number;
  /** 已经搜出来并拿走的物品 id */
  found: string[];
  /** 敌人 / 事件 / Boss 门是否已处理 */
  cleared: boolean;
  /** 从这里撤退过：下次再遇见可以投移动骰绕开 */
  fled?: boolean;
  /** 已成功绕开 */
  bypassed?: boolean;
  /** 敌人等级：决定绕开所需移动力 */
  tier: number;
  /** 支线端点：拓扑上只有一个相邻格，仍可双向自由进出（编辑器可视化标记，运行时不读） */
  pocket: boolean;
  /** 按 kind 指向 enemy / ghost / boss / event 的配置 id */
  refId?: string;
  /** 地块美术图片路径（public 下）；缺省按 kind 兜底 */
  art?: string;
  /** 战胜后的固定奖励道具 id（覆盖敌人 / 心魔的默认奖励） */
  rewards?: string[];
}

export type TileKind = 'start' | 'empty' | 'enemy' | 'ghost' | 'event' | 'gate' | 'extract';

export interface RingDef {
  name: string;
  mul: number;
  color: string;
  glow: string;
  bossName: string;
}

export interface SaveData {
  version: number;
  /** 跨局持久化的已探索地块：地图 id → 配置态格子 id 列表 */
  exploredTiles: Record<string, string[]>;
  /** 跨局持久化的已观察（看到过、未必探索过）地块：地图 id → 配置态格子 id 列表 */
  observedTiles: Record<string, string[]>;
  /** 不刷新的库一旦刷出过就跨局耗尽：地图 id → "格子id#配置序号" 列表 */
  exhaustedLoot: Record<string, string[]>;
  /** 已开启过的门跨局永久保留：地图 id → 门的稳定 key（`<host>><to>`）列表 */
  openedDoors: Record<string, string[]>;
  /** 已通过搜集发现的暗门跨局永久保留：地图 id → 门的稳定 key 列表 */
  discoveredDoors: Record<string, string[]>;
  materials: number;
  upgrades: { affix: number; bag: number; vault: number; rare: number; technique: number };
  /** 局外装配的心法 id（受心法容量限制，初始为 0 槽） */
  techniques: string[];
  stash: ItemInstance[];
  vault: ItemInstance[];
  unlockedRing: number;
  quizDone: boolean;
  initialAffixes: string[];
  affixes: string[];
  runs: number;
  wins: number;
}

export interface LogLine { text: string; cls?: string; }

/** 托盘里的一枚骰：只显示图标，不显示数字 */
export interface RollDieView {
  name: string; color: string; icon: string; hit: boolean;
  /** 投中那一面的预设颜色 id / 色值（心法按颜色统计、骰面染色用） */
  faceColorId?: string; faceColorHex?: string;
  /** 这枚骰子 6 个面的图标字符（空面为 '·'），供 3D 六面骰逐面还原 */
  faces: string[];
  /** 本次投中的是第几面（0..5）：3D 骰子定格时把这一面转到正面 */
  faceIndex: number;
}
export interface RollView { type: 'move' | 'search'; dice: RollDieView[]; total: number; note: string; found?: string[]; }

export type DeathCause = 'combat' | 'starve' | 'event';

/** 背包弹窗里「装不下、留在原地」的提示 */
export interface BagNotice { missing: string[]; }

export interface RunState {
  active: boolean;
  /** 本局所用地图的 id（已探索记录按地图分开存） */
  mapId: string;
  /** 本局所有门及其开启状态 */
  doors: BoardDoor[];
  board: BoardTile[];
  cur: number;
  prev: number;
  hp: number;
  maxHp: number;
  /** 灵力：移动 / 搜集 / 战斗都消耗；归零后每次行动掉血 */
  mana: number;
  maxMana: number;
  ring: number;
  maxRing: number;
  /** 网格背包：每个实例自带 x/y，占 w×h 格 */
  bag: ItemInstance[];
  /** 出发时从保险库带进来的物品 uid */
  broughtUids: string[];
  /** 已穿戴的装备（不占背包格；卸下 / 拖出时再处理去留） */
  equipped: Record<EquipSlot, ItemInstance | null>;
  affixes: string[];
  /** 本局带入的心法 id（局外装配，局内不可换） */
  techniques: string[];
  log: LogLine[];
  step: number;
  /** 已投出、还没用掉的移动力；>0 表示等待选择方向 */
  pendingMp: number;
  lastRoll: RollView | null;
  outcome?: 'success' | 'dead';
  deathCause?: DeathCause;
  summary?: { brought: number; lost: number; materials: number; bossRing: number };
}

export interface CombatState {
  enemyName: string;
  enemyIcon: string;
  enemyHp: number;
  enemyMaxHp: number;
  /** 基础攻击：叠加在敌人掷骰结果上 */
  enemyAttack: number;
  /** 敌人的骰子池：每回合也掷骰决定打多少 / 挡多少 */
  enemyDice: DiceDef[];
  enemyLastRoll: { face: DiceFace; diceName: string }[];
  enemyShield: number;
  playerShield: number;
  energy: number;
  turn: number;
  dice: DiceDef[];
  lastRoll: { face: DiceFace; diceName: string }[];
  /** 本局生效的心法名称（战斗弹窗展示） */
  techniqueNames: string[];
  lines: string[];
  over: boolean;
  victory: boolean;
  isBoss: boolean;
  bossRing: number;
  isGhost: boolean;
  /** 敌人等级：撤退后再次遇见的绕开难度 */
  tier: number;
  fleeCost: number;
  ghostGear?: string[];
  rewardIds: string[];
}

/** 撤退后再次遇见敌人时的绕开判定 */
export interface FleeCheckState {
  need: number;
  roll: RollDieView[];
  total: number;
  success: boolean;
  resolved: boolean;
}
