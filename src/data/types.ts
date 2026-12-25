import type {
  DiceColorDef, DiceDef, DoorCost, DoorKind, EnemyDef, EventDef, FaceKind, ItemDef,
  LootPoolDef, Rarity, RingDef, TechniqueDef, TileKind, TileLootRoll, EventPoolDef, StyleDef,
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
  /** 按玩家强度追加实际投出的战斗骰。 */
  powerDieId?: string;
  diceBase: number;
  dicePerPower: number;
  diceCap: number;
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
  /** 持钥精英的配置地块。运行时按本趟巡逻落点核发钥匙。 */
  keyGuard?: string;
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
  /** 每行代表一支巡逻队，从同区可达地块中任选一处。复用普通敌人时各队独立抽取。 */
  patrolRoutes?: string[][];
  /** 同一地图、同一圈层、同一组的内容在出发时重排。留空固定在原格。 */
  shuffleGroup?: string;
  /** 整份内容的入场概率。未入场时留一个普通空格。 */
  spawnChance?: number;
  /** 普通敌人的同档候选，与 refId 等概率选一。 */
  enemyVariants?: string[];
  /** 向玩家公开的地名和路条，独立于 name 和 note。 */
  label?: string;
  /** 本趟到过之后，回看方向时显示的短路签。 */
  waymark?: string;
  sign?: string;
  eventPoolId?: string;
  /** 战胜后才抽的奖池，每条只抽一次，不占地块搜集次数 */
  rewardRolls?: TileLootRoll[];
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
   * 缺省时由地图与地块 ID 固定挑选桃源格面。锚点和间距见 src/art/taoyuan.json。
   */
  art?: string;
  /** 战胜后奖励，覆盖敌人 / 心魔的默认奖励 */
  rewards?: string[];
  /** 搜集配置：按顺序判断概率的多个道具库引用 */
  lootRolls?: TileLootRoll[];
  chestTier?: import('../types').ChestTier;
  /** 本格本局最多抽取几次道具（达到后停止后续所有库的判断） */
  lootMax?: number;
  /** 本格上的门：每条指向一个相邻格 */
  doors?: DoorDef[];
}

export interface Landmark {
  from: string;
  to: string;
  kind: 'gap' | 'door';
  hint: string;
  /** 临近目标的一段顺路提示。最后一项是目标，未发现的边不提前显示。 */
  returnPath?: string[];
}
export interface MapDef {
  /** 以包含捷径的完整路网检查空窗。每区预留普通巡逻队补足密度。 */
  encounterSpacing?: {average:number;maxEmpty:number;reserves:{source:string;poolId:string}[]};
  mainStory?: import('./story').StoryMap | null;
  landmarks?: Landmark[];
  /** 这一地图产出分阶用料，修行时需要按阶支付 */
  useStock?: boolean;
  id: string;
  name: string;
  startTileId: string;
  /** 局外「传送」到某圈层时落在哪个格子 */
  spawnByRing: Record<string, string>;
  tiles: MapTileDef[];
}

export interface UpgradeDefData {
  key: import('../types').UpgradeKey;
  name: string;
  desc: string;
  max: number;
  costs: number[];
  /** 每级用料独立列出，空数组表示只需灵钱。 */
  needs: {grade:number; count:number}[][];
  /** 强身、养气、调息每级的增量。 */
  gains?: number[];
}

/** 随包发布 / 编辑器导出的唯一配置事实来源 */
/** 每组四个数依次对应一到四阶。结构从随包配置推导，数值允许编辑器覆盖。 */
export type DuelRules = typeof import('./game.json')['duel'];
export interface ChestGearQuality {
  pointsPerHit:number;
  maxGoldPct:number;
  thresholds:{blue:number;gold:number}[];
}

export interface GameConfig {
  duel:DuelRules;
  schemaVersion: number;
  meta: { title: string; activeMapId: string };
  balance: {
    /** 开启器灵后，在修行等级以外增加的槽位。 */
    techniqueSlots: number;
    /** 留足剩余修行后，解锁小灶需额外持有的桃丝。只检查，不额外扣。 */
    cookingSurplus: number;
    /** 允许敌人携带心法的最低圈层（从 0 起）。 */
    techniqueStartRing: number;
    vaultSlots: number; maxHp: number;
    manaMax: number; manaCostMove: number; manaCostSearch: number;
    manaCostCombat: number; manaCostFlee: number;
    /** 每场斗法共享的自选重骰次数。 */
    combatRerolls: number;
    manaStarveDamage: number;
    fleeMoveBase: number; fleeMovePerTier: number;
    moveRollBase: number; searchRollBase: number;
    /** 材料与补给按最终命中数索引。超过表尾使用末档。 */
    chestQualityByHits:number[];
    /** 同箱各件装备按自己的阶数分别判定，整箱只留一件金装。 */
    chestGearQuality:ChestGearQuality;
    /** 无战斗骰的开箱装备每提升一品增加的省灵力概率（百分点）。 */
    qualityManaSave:number;
    basePower: number;
    upgradeDefs: UpgradeDefData[];
    initialStash: string[];
  };
  layout: {
    board: {
      cols: number; rowCount: number; colGap: number; rowGap: number;
      originX: number; originY: number; tileSize: number;
      gateCols: number[]; pocketChance: number;
      /** 玩家立绘：public 下的图片路径；缺省使用桃源小剑仙 */
      heroArt?: string;
      /** 场景底图：public 下的图片路径（png / webp）；缺省使用桃源空景 */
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
  styles?: StyleDef[];
  eventPools?: EventPoolDef[];
  /** 道具库：库里多组「道具 / 个数 / 权重」，格子上的搜集配置按 id 引用 */
  lootPools: LootPoolDef[];
  items: ItemDef[];
  /** 心法：一次攻击掷骰满足条件即释放额外效果 */
  techniques: TechniqueDef[];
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
    theme?: string;
    overrides?: Record<string,string>;
    portraits?: Record<string,string>;
  };
}

export { type Rarity };
