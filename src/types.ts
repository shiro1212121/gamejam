export type Rarity = 'common' | 'rare' | 'epic';
/** consumable = 食物，放在行囊或脚下，战斗外主动按份食用 */
export type ItemKind = 'equipment' | 'material' | 'consumable' | 'quest';
export type EquipSlot = 'weapon' | 'armor' | 'shoes' | 'trinket' | 'backpack';

/** 骰面图标类型。null / 空面 = 什么都没有 */
export type FaceKind = 'attack' | 'defense' | 'move' | 'search' | 'heal' | 'crit' | 'energy'
  | 'critUp' | 'poison' | 'seal' | 'star' | 'divine';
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

/** 复合面仍只有一个颜色，两个图标分别参与计算。 */
export interface DiceFace {
  icon: FaceKind | null;
  extra?: FaceKind;
  /** 同一图标超过两点及暴伤、神符的点数。没有 value 时每个图标算一点。 */
  value?: number;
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
  quality?: number;
  grade?: number;
  styleId?: StyleId;
  /** 器灵保留原装备的稳定 ID，独立于当前穿戴。 */
  spirit?: string;
  special?: 'chase'|'damage'|'riposte'|'divineAttack'|'divineDefense'|'forcedCrit';
  /** 通常 6 面。哪几面有图标、是什么图标、什么颜色，全部可配置 */
  faces: DiceFace[];
}

export const STYLE_IDS = ['combo','crit','ward','counter','poison','seal','fortune','avatar'] as const;
export type StyleId = typeof STYLE_IDS[number];
export interface StyleDef {
  id: StyleId;
  name: string;
  colorId: string;
  desc: string;
  unit: string;
  /** 每多少次命中触发一次 */
  threshold: number;
  /** 一至四件的基础上限与第五档上限 */
  caps: number[];
  /** 配套心法额外提升几档，旧表缺省时直接到顶 */
  trainingSteps?: number;
  techniqueId: string;
  /** 分阶追投骰或降神后的整套攻防骰 */
  bonusDice?: string[];
  guardDice?: string[];
}
export interface StyleRank {
  def: StyleDef;
  pieces: number;
  grade: number;
  trained: boolean;
  limit: number;
}

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  kind: ItemKind;
  rarity: Rarity;
  desc: string;
  slot?: EquipSlot;
  grade?: number;
  /** 非宝箱奖励的默认光色。宝箱装备按自身阶数和最终命中数逐件判定。 */
  lootLevel?: number;
  /** 开箱得到的同款品质版本，仍使用原款的地区品阶。 */
  baseId?: string;
  /** 由开箱品质计算，穿戴时节省灵力的概率（百分点）。 */
  qualityManaSave?: number;
  /** 每趟首次穿戴时增加的搜集重骰次数。 */
  chestRerolls?: number;
  styleId?: StyleId;
  /** 成功带回时另计同阶修行用料 */
  refine?: boolean;
  /** 持久开门后，钥匙战利品改给这一材料 */
  afterUnlock?: string;
  /** 仅允许该事件发放 */
  exclusiveEventId?: string;
  /** 提供的骰子：引用 diceDefs 里的 id，一件装备可以带多枚 */
  diceIds?: string[];
  color?: string;
  materialValue?: number;
  /** 可制作食物按 grade 消耗一份同阶库存。 */
  recipe?: boolean;
  hpRestore?: number;
  manaRestore?: number;
  power?: number;
  /** 背包网格中占用的宽 / 高（格数）。不填则由 itemSize() 按 kind / slot 推断 */
  w?: number;
  h?: number;
  /** 仅背包装备。这里是基础尺寸，生效行数还要加上行囊修行等级。 */
  bagCols?: number;
  bagRows?: number;
}

/** 一个物品实例。在背包里时 x/y 是左上角坐标；穿在装备栏里时不占格子、没有坐标 */
/** stack 按件保留首件之外的同款物品 ID 与品质。 */
export interface ItemInstance { uid: string; defId: string; stack?: string[]; x?: number; y?: number; }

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
  /** 每场斗法增加的重骰次数，和每次重骰后当轮增加的盾。 */
  combatRerolls?: number;
  rerollShield?: number;
  /** 装备心法后开箱的常驻效果，与斗法触发条件独立。 */
  chestRerolls?: number;
  id: string;
  name: string;
  desc: string;
  color: string;
  condition: TechniqueCondition;
  effects: TechniqueEffect[];
}

/** 预告招式只替换当回合的骰池，基础攻与先后手保持不变。 */
export interface SignatureDef {
  name: string;
  at: number;
  period: number;
  diceIds: string[];
  /** 首次半血时先用一次预警骰池，再按新间隔出招。 */
  halfHp?: {period:number; diceIds:string[]};
}

export interface EnemyDef {
  elite?: boolean;
  signature?: SignatureDef;
  /** 敌人实际运转的心法。获胜后单独判定领悟，不占用道具掉落位。 */
  techniqueId?: string;
  techniqueChance?: number;
  id: string;
  name: string;
  icon: string;
  hp: number;
  /** 撤退时损失的气血，不参与掷骰或攻击。 */
  retreatDamage?: number;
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
  items?: string[];
  poolId?: string;
  hpCost?: number;
  manaCost?: number;
  reply?: string;
  /** 穿戴至少一件对应装备即可。 */
  wearStyle?: StyleId;
  /** 仅当上集选了指定选项才出现。按配置顺序从 1 开始，和编辑器一致。 */
  fromChoice?: number;
  check?: { type: 'move' | 'search'; need: number; miss: string; loanDieId?:string };
}
export interface EventDef {
  id: string; title: string; text: string; options: EventOption[];
  series?: string;
  /** 已选完上一集才可抽取。回顾按上一集的选择编号取用。 */
  after?: string;
  /** 外传第一集。前一集须是另一条连载的结局。 */
  sideStory?: boolean;
  recaps?: string[];
}
export interface EventPoolDef { id: string; name: string; events: string[]; }
export interface EventMemory {
  count: number;
  choice: number;
  /** 最后一次选择的检定记录。旧档没有结果，回看时不猜测。 */
  check?: { score:number; need:number };
}

/** 道具库里的一组道具信息：一次抽中它就产出 count 件 itemId，weight 是被抽中的相对权重 */
export interface LootPoolEntry { itemId: string; count: number; weight: number; }
/** 道具库：多组道具信息，按权重随机抽一组 */
export interface LootPoolDef {
  id: string; name: string; entries: LootPoolEntry[];
  /** 仅调整装备的流派比重。fixed 表示有合适的流派就只从该支抽。 */
  favor?: number | 'fixed';
}
/** 地块搜集配置，进图判断出现概率，开箱再抽取。 */
export interface TileLootRoll {
  /** 道具库 id */
  poolId: string;
  /** 命中概率，0..100 */
  chance: number;
  /** true = 每局都可刷新，false = 实际开箱后跨局永久耗用 */
  refresh: boolean;
  /** 每圈在已经踏足过的产地中轮换一次，须为最后一条固定材料。 */
  rotating?: boolean;
  /** 这条配置最多抽取几次（留空 = 用地块剩余额度） */
  max?: number;
}
export type ChestTier='low'|'medium'|'high';
/** 进图只决定哪些库会出现。开箱前没有物品 ID 或已掷出的品质。 */
export interface BoardChest {
  tier:ChestTier;
  draws:{poolId:string;key:string;rotating?:boolean;refresh:boolean}[];
  opened:boolean;
}
/** 地上只有已揭晓的实物。手动放下和战利品溢出的 rollKey 为空。 */
export interface BoardLootItem {
  id: string; uid?: string; count: number; rollKey: string; rotating?:boolean;
}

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
  /** 随机巡逻队的原型，独立于本趟实际位置 defId。 */
  patrolSource?: string;
  label?: string;
  waymark?: string;
  sign?: string;
  eventPoolId?: string;
  rewardRolls?: TileLootRoll[];
  /** 本局亲自走到，区别于往局已见 */
  visited?: boolean;
  /** 本局在绕路或开门才能到的地块搜齐物品。后续丢物不撤销。 */
  recovered?: boolean;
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
  /** 只记地形与移动消耗。是否可以显示本局内容必须看 visited。 */
  explored: boolean;
  /** 已观察：到达某格后观察半径内的格子（跨局持久化，下局仍记得位置但不揭晓内容） */
  observed: boolean;
  /** 未探索时进入所需的移动力 */
  moveCost: number;
  chest?: BoardChest;
  /** 已经揭晓，随时可免费捡起。 */
  loot: BoardLootItem[];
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
  /** 该地区宝箱可抽取的道具原型最高品阶，与白到红的品质独立。 */
  chestGradeMax?:number;
  mul: number;
  color: string;
  glow: string;
  bossName: string;
}

export type UpgradeKey = 'bag'|'health'|'rare'|'technique'|'search'|'mana'|'cooking'|'recovery';
export const GUIDE_IDS = ['move','search','battle','gear'] as const;
export type GuideId = typeof GUIDE_IDS[number];
export interface SaveData {
  story: import('./data/story').StorySave;
  version: number;
  /** 跨局持久化的已探索地块：地图 id → 配置态格子 id 列表 */
  exploredTiles: Record<string, string[]>;
  /** 跨局持久化的已观察（看到过、未必探索过）地块：地图 id → 配置态格子 id 列表 */
  observedTiles: Record<string, string[]>;
  /** 随机地图仅记实际发现的装备、地区和获得方式。兼容原先按地块保存的搜集记录。 */
  searchFinds: Record<string, string[]>;
  /** 不刷新的库一旦刷出过就跨局耗尽：地图 id → "格子id#配置序号" 列表 */
  exhaustedLoot: Record<string, string[]>;
  /** 已开启过的门跨局永久保留：地图 id → 门的稳定 key（`<host>><to>`）列表 */
  openedDoors: Record<string, string[]>;
  /** 地图 → 获得过的专属钥匙。已开启的门保留钥匙图鉴。 */
  keyring: Record<string, string[]>;
  /** 已通过搜集发现的暗门跨局永久保留：地图 id → 门的稳定 key 列表 */
  discoveredDoors: Record<string, string[]>;
  /** 灵钱。旧存档沿用 materials 字段。 */
  materials: number;
  /** 按阶分开保存，避免加载其他地图时丢弃已有用料 */
  stock: Record<string,number>;
  focus?: StyleId;
  encounters: Record<string,EventMemory>;
  revisit?: string;
  upgrades: Record<UpgradeKey,number>;
  /** v19 起沿用旧槽位，内容是已献祭的原款 ID 与选用的子集。 */
  spiritSeen?: boolean;
  dummyDefeated?: boolean;
  unlockedTechniques: string[];
  techniques: string[];
  stash: ItemInstance[];
  vault: ItemInstance[];
  /** 家中五个装备栏的实物，按装备部位归位，不占随身行囊。 */
  worn: ItemInstance[];
  unlockedRing: number;
  introSeen: boolean;
  /** 四项引导各自随档记录，未遇到的内容可在下一趟继续。 */
  guides: GuideId[];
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
  faceColors?: (string|undefined)[];
  /** 本次投中的是第几面（0..5）：3D 骰子定格时把这一面转到正面 */
  faceIndex: number;
}
export interface RollView { type: 'move' | 'search'; dice: RollDieView[]; total: number; note: string; found?: string[]; chestSummary?:string; rerolls?:number; }

export type DeathCause = 'combat' | 'starve' | 'event';

/** 背包弹窗里「装不下、留在原地」的提示 */
export interface BagNotice { missing: string[]; }

export interface RunState {
  searchRetries?:number;
  searchGearBonuses?:string[];
  lastMoveRollStep?:number;
  story?: import('./data/story').StoryRun;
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
  /** 本趟新入袋且尚未打开行囊查看的物品。 */
  unreadBag?: string[];
  /** 地图不读档续局。意外刷新时只恢复出发原物，结算时作废。 */
  departure?: Pick<SaveData,'worn'|'vault'>;
  /** 出发带入的装备，仅用于提示、图鉴和新收获对比。 */
  broughtUids: string[];
  broughtIds?: string[];
  /** 已穿戴的装备（不占背包格；卸下 / 拖出时再处理去留） */
  equipped: Record<EquipSlot, ItemInstance | null>;
  /** 本局带入的器灵原款 id（局外装配，局内不可换） */
  techniques: string[];
  log: LogLine[];
  eventIds?: string[];
  /** 本趟首次走到的格子，跨局总数仍从原有探索记录计算。 */
  firstSteps?: string[];
  step: number;
  /** 已投出、还没用掉的移动力；>0 表示等待选择方向 */
  pendingMp: number;
  /** 本趟新领悟，已即时存入永久记录，只用于结算回顾。 */
  newTechniques?: string[];
  lastRoll: RollView | null;
  outcome?: 'success' | 'dead';
  deathCause?: DeathCause;
  summary?: ResultReport;
  summit?: boolean;
}


/** 投骰时记录真实索引。演出只读本回合报告，不依赖战报文字或下一回合状态。 */
export interface FaceResult {
  /** 点卯锁定原骰位，重投仍在此位。 */
  called?: boolean;
  bonus?: 'combo'|'crit';
  fire?: number;
  ignited?: number;
  upgraded?: boolean;
  guaranteed?: boolean;
  sealed?: boolean;
  divine?: boolean;
  face: DiceFace;
  diceName: string;
  index: number;
  die: DiceDef;
}
export type ContactKind='block'|'break'|'hit'|'finish';
export interface Impact {
  /** 降神消耗的星、超出星数且一并挡掉的伤害。 */
  starsLost?:number;
  spared?:number;
  raw: number;
  guard: number;
  absorbed: number;
  remaining: number;
  loss: number;
  hpBefore: number;
  hpAfter: number;
  acted: boolean;
}
export interface CombatBreakdown {
  attack: {name:string;value:number}[];
  guard: {name:string;value:number}[];
  converted: number;
  counterLimit: number;
  comboChases: number;
  critChases: number;
  critUpgraded: boolean;
  techniqueStar: boolean;
}
export type HitKind='normal'|'combo'|'crit'|'ward'|'counter'|'poison'|'seal'|'divine';
export interface StrikeBeat {kind:HitKind; impact:Impact; die?:number}
export interface TurnReport {
  hits?:StrikeBeat[];
  starsBefore?:number;
  starsAfter?:number;
  gainedStars?:number;
  entered?:string;
  exited?:string;
  deity?:string;
  deityGrade?:number;
  startFire?:boolean;
  rerollGain?:number;
  breakdown?: CombatBreakdown;
  rerolls?: number;
  enemyTechnique?: {name:string;detail:string};
  signature?: string;
  turn: number;
  hero: FaceResult[];
  foe: FaceResult[];
  before: {hero:number;foe:number;energy:number};
  after: {hero:number;foe:number;energy:number};
  heal: number;
  energyGain: number;
  burst: number;
  triggered: {name:string;detail:string}[];
  effects?: {name:string;detail:string}[];
  strike: Impact;
  counter: Impact;
}
export interface CollectionGain {
  styleId:string;
  held:number;
  slots:{itemId:string;before:number;beforeQuality?:number}[];
}

export interface ResultReport {
  storyLine?: string;
  collection?: CollectionGain[];
  brought:number; lost:number; bossRing:number;
  /** 随身材料的待入仓价值，尚未写入玩家余额。 */
  deposit?: {materials:number;stock:Record<string,number>};
  summit?: boolean;
  recovered?: string[];
  eventIds?: string[];
  /** 本趟首次走到的格子，跨局总数仍从原有探索记录计算。 */
  firstSteps?: string[];
  gainedIds:string[]; wornIds:string[]; lostIds:string[];
}

/** 只在当场战斗保留数字与结果，避免复制每枚骰子。 */
export interface GuardRecord {
  turn:number; signature?:string;
  hero:Impact; foe:Impact;
  sources:{name:string;value:number}[];
  spent:number; charge:number;
}

/** 掷骰只改变待定的手牌。确认出手后才追投、计入装备效果和战斗状态。 */
export interface CombatRoll {
  hero: FaceResult[];
  foe: FaceResult[];
  /** 偶数轮已把过桥票兑换成重投，本轮不再减攻。 */
  ticketTraded?: boolean;
  foeRerolled?: boolean;
  rerolls: number;
  changed: number[];
}
export interface CombatState {
  gear?: Partial<Record<EquipSlot,ItemDef>>;
  /** 以下记录只用于本场，回合预览复制可变数据，不消耗随机数。 */
  dummy?:boolean;
  /** 只在本次验票仙鹤的收翅与双翅两轮之间有效。 */
  bridgeTicket?:boolean;
  opening?:{divine?:string; fire?:number; seals?:number; rerolls?:number; flipped?:boolean};
  divine?:boolean;
  /** 降神冠在本次变身后仍能补回重投的轮数。 */
  divineRefundTurns?:number;
  fires?:number[];
  targets?:number[];
  sparks?:number[];
  ignite?:boolean;
  refund?:boolean;
  sealedTotal?:number;
  crownCount?:number;
  shoeUses?:number;
  counterDice?:number;
  hitDice?:number;
  carry?:number;
  lastDamage?:number;
  returnGuard?:number;
  rerollGain?:number;
  /** 只属于当前遭遇。不写入探索或营地存档。 */
  rerollsLeft: number;
  pending?: CombatRoll;
  guardLog?:GuardRecord[];
  foeId: string;
  report?: TurnReport;
  styles?: StyleRank[];
  warningTurn?: number;
  limitedWard?: boolean;
  wardUsed?: boolean;
  limitedCounter?: boolean;
  counterUsed?: boolean;
  gold?: number;
  prevMiss?: number;
  charge?: number;
  poison?: number;
  stars?: number;
  divineTurns?: number;
  enemyName: string;
  enemyIcon: string;
  enemyHp: number;
  enemyMaxHp: number;
  /** 仅在玩家主动撤退时使用。 */
  retreatDamage: number;
  /** 敌人的骰子池：每回合也掷骰决定打多少 / 挡多少 */
  enemyDice: DiceDef[];
  enemyTechnique?: TechniqueDef;
  techniqueChance?: number;
  enemyRerollsLeft?: number;
  techniqueChecked?: boolean;
  learnedTechnique?: string;
  signature?: Omit<SignatureDef,'diceIds'> & { dice:DiceDef[] };
  enemyLastRoll: FaceResult[];
  enemyShield: number;
  playerShield: number;
  energy: number;
  turn: number;
  dice: DiceDef[];
  lastRoll: FaceResult[];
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
