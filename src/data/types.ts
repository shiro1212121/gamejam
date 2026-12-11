import type {
  AffixDef, DiceDef, EnemyDef, EventDef, ItemDef, LootEntry, Rarity, RingDef, TileKind,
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
  /** 携带构筑的道具 id */
  gear: string[];
  /** 战胜后的奖励道具 id */
  rewards: string[];
}

/** 地图上的一个格子（配置态）。运行时 BoardTile 由它装配而来 */
export interface MapTileDef {
  id: string;
  layer: number;
  lane: number;
  ring: number;
  kind: TileKind;
  /** 相邻格子的 id（配置态用稳定字符串 id） */
  links: string[];
  moveCost: number;
  /** 侧枝死路 */
  pocket?: boolean;
  /** 按 kind 指向 enemy / ghost / boss / event 的 id */
  refId?: string;
  /** 战胜后奖励，覆盖敌人 / 心魔的默认奖励 */
  rewards?: string[];
  /** 固定战利品：id = 道具 id，need = 需要的累计搜集进度 */
  loot: LootEntry[];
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
  key: 'affix' | 'bag' | 'vault' | 'rare';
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
      layers: number; laneCount: number; layerGap: number; laneGap: number;
      originX: number; originY: number; tileSize: number;
      gateLayers: number[]; pocketChance: number;
    };
    view: { tiles: number; minScale: number; maxScale: number; dragLimit: number };
    bag: { cols: number; rows: number };
  };
  rings: RingDef[];
  dice: { bare: Record<'attack' | 'defense' | 'move' | 'search', DiceDef> };
  items: ItemDef[];
  affixes: AffixDef[];
  quiz: { q: string; a: { label: string; desc: string; affix: string }[] }[];
  enemies: EnemyDef[];
  ghosts: GhostDef[];
  events: EventDef[];
  maps: MapDef[];
}

export { type Rarity };
