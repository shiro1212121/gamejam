export type Rarity = 'common' | 'rare' | 'epic';
/** consumable = 搜到即生效的消耗品（灵力丹），不占背包 */
export type ItemKind = 'equipment' | 'material' | 'consumable';
export type EquipSlot = 'weapon' | 'armor' | 'head' | 'trinket';

/** 骰面图标类型。null / 空面 = 什么都没有 */
export type FaceKind = 'attack' | 'defense' | 'move' | 'search' | 'heal' | 'crit' | 'energy';
/**
 * 骰子分两大类：
 *   战斗骰 combat  → attack 攻击骰 / defense 防御骰
 *   资源骰 resource → move 移动骰 / search 搜集骰
 */
export type DiceType = 'attack' | 'defense' | 'move' | 'search';
export type DiceCategory = 'combat' | 'resource';

/** 骰面上没有数字，只有「有没有图标 / 是什么图标」 */
export interface DiceFace { icon: FaceKind | null; }
export interface DiceDef {
  name: string;
  color: string;
  type: DiceType;
  /** 通常 6 面。哪几面有图标、图标是什么，全部可配置 */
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
  dice?: DiceDef;
  color?: string;
  materialValue?: number;
  /** 灵力丹：搜到即恢复灵力，不占背包 */
  manaRestore?: number;
  power?: number;
  /** 背包网格中占用的宽 / 高（格数）。不填则由 itemSize() 按 kind / slot 推断 */
  w?: number;
  h?: number;
}

/** 一个物品实例。x/y 是它在 4×5 背包网格里的左上角坐标 */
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

export interface EnemyDef {
  id: string;
  name: string;
  icon: string;
  hp: number;
  attack: number;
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

/** 一个可被搜集的物品：need = 需要的累计搜集进度 */
export interface LootEntry { id: string; need: number; }

/** 棋盘上的一个格子（大地块） */
export interface BoardTile {
  id: number;
  layer: number;
  lane: number;
  x: number;   // 世界坐标（像素）
  y: number;
  ring: number;
  kind: TileKind;
  links: number[];
  /** 是否进入过（回头只需 1 点移动力） */
  visited: boolean;
  /** 迷雾是否已驱散（能否看到格子里有什么） */
  revealed: boolean;
  /** 未探索时进入所需的移动力 */
  moveCost: number;
  /** 已经投入、但还不够进去的移动力 */
  moveProgress: number;
  /** 该格累计的搜集进度 */
  searchProgress: number;
  /** 尚未搜出 / 尚未拿走的物品，按 need 升序 */
  loot: LootEntry[];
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
  /** 侧枝死路 */
  pocket: boolean;
  /** 按 kind 指向 enemy / ghost / boss / event 的配置 id */
  refId?: string;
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
  materials: number;
  upgrades: { affix: number; bag: number; vault: number; rare: number };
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
  equipped: Record<EquipSlot, string | null>;
  affixes: string[];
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
  enemyAttack: number;
  playerShield: number;
  energy: number;
  turn: number;
  dice: DiceDef[];
  lastRoll: { face: DiceFace; diceName: string }[];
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
