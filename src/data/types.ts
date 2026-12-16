import type {
  AffixDef, DiceColorDef, DiceDef, DoorCost, DoorKind, EnemyDef, EventDef, FaceKind, ItemDef,
  LootPoolDef, Rarity, RingDef, TechniqueDef, TileKind, TileLootRoll,
} from '../types';

/** 心魔（异步对手）实体：固定的名称、强度匹配参数、构筑与掉落 */
export interface GhostDef {
  id: string;
  name: string;
  icon: string;
  /** 撤退后绕开所需移动力的基准等级 */
  tier: number;
  /** hp = min(hpCap, hpBase + 玩家强度 * hpPerPower) */
  hpBase: number;
  hpPerPower: number;
  hpCap: number;
  /** attack = min(attackCap, attackBase + 玩家强度 * attackPerPower) */
  attackBase: number;
  attackPerPower: number;
  attackCap: number;
  /** 携带构筑的道具 id（心魔骰子缺省由这些道具的骰子组成） */
  gear: string[];
  /** 心魔额外指定的骰子 id；不填则用携带构筑上的骰子 */
  diceIds?: string[];
  /** 战胜后的奖励道具 id */
  rewards: string[];
}

/**
 * 门（配置态）：位于本格中、与本格 links 里的某个相邻格相连的地方。
 * kind = normal（两侧都可见）/ secret（只有本格被探索过之后，门与连线才显现）。
 * cost = 开启要消耗的材料道具（背包里的 material 类物品）与数量；未开启时该连接不可通行。
 */
export interface DoorDef {
  /** 相邻格子 id，必须出现在本格 links 中 */
  to: string;
  kind: DoorKind;
  cost: DoorCost[];
  /**
   * 玩家「尝试通过这扇门」时弹出的提示文本（可多行）。
   * 留空则不弹窗，只给一条简短的材料提示。纯展示，不影响判定。
   */
  message?: string;
  /**
   * 仅对 secret 门有意义：这扇暗门要靠「在本格搜集」才能发现。
   * 未发现前连线和门都不显现、也无法通过；发现后跨局永久保留，但通行仍需 materials 开门。
   * 暗门是本格最后才搜出来的东西：本格道具全部搜完后，再逐次搜集累计进度才发现它。
   */
  discoverBySearch?: boolean;
  /** 发现这扇暗门所需的搜集进度（仅 discoverBySearch 暗门有意义；缺省 8，约 2~4 次搜集） */
  searchNeed?: number;
}

/** 地图上的一个格子（配置态）。运行时 BoardTile 由它装配而来 */
export interface MapTileDef {
  id: string;
  /** 网格列号（横向 x），只是位置，不表示推进顺序 */
  col: number;
  /** 网格行号（纵向 y），只是位置 */
  row: number;
  ring: number;
  kind: TileKind;
  /** 相邻格子的 id（配置态用稳定字符串 id） */
  links: string[];
  moveCost: number;
  /** 支线端点：拓扑上只有一个相邻格，仍可双向自由进出（编辑器可视化标记，运行时不读） */
  pocket?: boolean;
  /** 按 kind 指向 enemy / ghost / boss / event 的 id */
  refId?: string;
  /** 编辑器内部名称：只给编排者看，不会显示给玩家（不装配到 BoardTile） */
  name?: string;
  /** 编辑器备注：记录这个格子的设计用途，可多行，不会显示给玩家 */
  note?: string;
  /**
   * 地块美术：public 下的图片路径（如 art/tiles/taoyuan.png）。
   * 缺省时渲染层按 kind 取兜底图；地块图按 2:1 等距菱形台面绘制，锚点在图片 (0.5, 0.55)。
   */
  art?: string;
  /** 战胜后奖励，覆盖敌人 / 心魔的默认奖励 */
  rewards?: string[];
  /** 搜集配置：按顺序判断概率的多个道具库引用 */
  lootRolls?: TileLootRoll[];
  /** 本格本局最多抽取几次道具（达到后停止后续所有库的判断） */
  lootMax?: number;
  /** 本格上的门：每条指向一个相邻格 */
  doors?: DoorDef[];
}

export interface MapDef {
  id: string;
  name: string;
  startTileId: string;
  /** 局外「传送」到某圈层时落在哪个格子 */
  spawnByRing: Record<string, string>;
  tiles: MapTileDef[];
}

export interface UpgradeDefData {
  key: 'affix' | 'bag' | 'vault' | 'rare' | 'technique';
  name: string;
  desc: string;
  max: number;
  costBase: number;
  costStep: number;
}

/** 随包发布 / 编辑器导出的唯一配置事实来源 */
export interface GameConfig {
  schemaVersion: number;
  meta: { title: string; activeMapId: string };
  balance: {
    /** 初始可装备心法数量（0 = 玩家开局不能装备心法，靠局外养成逐级解锁） */
    techniqueSlots: number;
    vaultSlots: number; affixSlots: number; maxHp: number;
    manaMax: number; manaCostMove: number; manaCostSearch: number;
    manaCostCombat: number; manaCostFlee: number;
    manaStarveDamage: number; manaPillRestore: number;
    fleeMoveBase: number; fleeMovePerTier: number;
    moveRollBase: number; searchRollBase: number;
    rarePowerPerLevel: number; basePower: number; rareShareCap: number;
    upgradeDefs: UpgradeDefData[];
    initialStash: string[];
  };
  layout: {
    board: {
      cols: number; rowCount: number; colGap: number; rowGap: number;
      originX: number; originY: number; tileSize: number;
      gateCols: number[]; pocketChance: number;
      /** 玩家立绘：public 下的图片路径；缺省时不画图像，回退到程序化小人 */
      heroArt?: string;
      /** 场景底图：public 下的图片路径（png / webp）；缺省时用程序化暗底 */
      sceneArt?: string;
    };
    view: { tiles: number; minScale: number; maxScale: number; dragLimit: number };
    bag: { cols: number; rows: number };
  };
  rings: RingDef[];
  dice: { bare: Record<'attack' | 'defense' | 'move' | 'search', DiceDef> };
  /** 骰面颜色预设：心法条件按 id 引用，不能临时写色值 */
  diceColors: DiceColorDef[];
  /** 骰子库：装备 / 敌人 / 心魔都按 id 引用这里，一件装备可引用多枚 */
  diceDefs: DiceDef[];
  /** 道具库：库里多组「道具 / 个数 / 权重」，格子上的搜集配置按 id 引用 */
  lootPools: LootPoolDef[];
  items: ItemDef[];
  affixes: AffixDef[];
  /** 心法：一次攻击掷骰满足条件即释放额外效果 */
  techniques: TechniqueDef[];
  quiz: { q: string; a: { label: string; desc: string; affix: string }[] }[];
  enemies: EnemyDef[];
  ghosts: GhostDef[];
  events: EventDef[];
  maps: MapDef[];
  /**
   * 美术资源映射：骰面按语义图标（attack/defense/…）指向 public 下的图片路径。
   * 骰面的语义 kind 仍写在 dice faces 的 icon 字段里（战斗逻辑依赖它），这里只换显示图。
   */
  assets?: {
    diceFaces?: Partial<Record<FaceKind, string>>;
  };
}

export { type Rarity };
