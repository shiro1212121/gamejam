import defaults from './game.json';
import { validateConfig } from './validate';
import type { GameConfig } from './types';

/** 编辑器草稿：只在浏览器本地生效，导出定稿后才会进仓库 / 随包发布 */
export const DRAFT_KEY = 'soushenbang-config-draft-v1';
export const SCHEMA_VERSION = 1;

/**
 * 结构归一化：旧草稿（v0.8.x）里 ItemDef 还是单个内嵌 dice、没有骰子库 / 颜色预设 / 心法。
 * 这里就地补齐，让运行时代码只需要面对新结构；编辑器导出的 JSON 也是新结构。
 */
function normalizeConfig(c: GameConfig): GameConfig {
  const any = c as any;
  if (!Array.isArray(any.diceColors)) any.diceColors = [];
  if (!Array.isArray(any.diceDefs)) any.diceDefs = [];
  if (!Array.isArray(any.techniques)) any.techniques = [];
  if (!Array.isArray(any.lootPools)) any.lootPools = [];
  if (!any.dice) any.dice = { bare: {} };
  if (!any.dice.bare) any.dice.bare = {};
  if (!any.balance) any.balance = {};
  if (typeof any.balance.techniqueSlots !== 'number') any.balance.techniqueSlots = 0;
  if (!Array.isArray(any.balance.upgradeDefs)) any.balance.upgradeDefs = [];
  if (!any.balance.upgradeDefs.some((u: any) => u?.key === 'technique')) {
    any.balance.upgradeDefs.push({
      key: 'technique', name: '心法容量', desc: '最大可装备心法数 +1（初始为 0）',
      max: 3, costBase: 12, costStep: 9,
    });
  }
  const colorIds = new Set<string>(any.diceColors.map((x: any) => x?.id));
  const fallbackColor = colorIds.has('ash') ? 'ash' : (any.diceColors[0]?.id || '');
  const iconColor: Record<string, string> = {
    attack: 'red', defense: 'azure', move: 'jade', search: 'gold',
    heal: 'jade', crit: 'violet', energy: 'violet',
  };
  const paint = (def: any) => {
    if (!def || !Array.isArray(def.faces)) return;
    def.faces = def.faces.slice(0, 6).map((f: any) => {
      const icon = f?.icon ?? null;
      const want = f?.color || iconColor[icon] || 'ash';
      return { icon, ...(colorIds.has(want) ? { color: want } : fallbackColor ? { color: fallbackColor } : {}) };
    });
    while (def.faces.length < 6) def.faces.push({ icon: null, ...(fallbackColor ? { color: fallbackColor } : {}) });
  };
  for (const d of Object.values(any.dice.bare) as any[]) paint(d);
  for (const d of any.diceDefs) paint(d);

  // 旧内嵌骰 → 骰子库条目 + 装备上的 diceIds
  const used = new Set<string>(any.diceDefs.map((d: any) => d?.id).filter(Boolean));
  for (const it of any.items || []) {
    // 旧槽位 head（头部）已改为 shoes（鞋子）
    if (it.slot === 'head') it.slot = 'shoes';
    const legacy = it.dice;
    if (legacy) {
      const list = Array.isArray(legacy) ? legacy : [legacy];
      const ids: string[] = [];
      list.forEach((d: any, k: number) => {
        let id = `die_${it.id}${k ? `_${k + 1}` : ''}`;
        while (used.has(id)) id += '_x';
        used.add(id);
        const def = { ...d, id };
        paint(def);
        any.diceDefs.push(def);
        ids.push(id);
      });
      it.diceIds = ids;
      delete it.dice;
    }
    if (!Array.isArray(it.diceIds)) it.diceIds = [];
  }
  for (const e of any.enemies || []) {
    if (typeof e.attack !== 'number') e.attack = 0;
    if (!Array.isArray(e.diceIds)) e.diceIds = [];
  }
  for (const t of any.techniques) {
    if (!t.condition) t.condition = { kind: 'always' };
    if (!Array.isArray(t.effects)) t.effects = [];
  }

  // 旧草稿（v0.9.x）：格子上写死 loot[{id,need}]，没有道具库 / 搜集进度在道具上。
  // 把每格旧掉落折成一个专属道具库 + 一条 100% 的搜集配置，保持默认体验不塌。
  for (const it of any.items || []) {
    if (typeof it.searchNeed !== 'number')
      it.searchNeed = it.kind === 'consumable' ? 3 : it.kind === 'material' ? 6 : 5;
  }
  const poolIds = new Set<string>(any.lootPools.map((p: any) => p?.id).filter(Boolean));
  // 旧草稿（v0.11.x）用 layer/lane 表示地图坐标；现在是纯位置 col（列）/ row（行），无层级语义。
  const board = any.layout?.board;
  if (board) {
    if (typeof board.cols !== 'number' && typeof board.layers === 'number') { board.cols = board.layers; delete board.layers; }
    if (typeof board.rowCount !== 'number' && typeof board.laneCount === 'number') { board.rowCount = board.laneCount; delete board.laneCount; }
    if (typeof board.colGap !== 'number' && typeof board.layerGap === 'number') { board.colGap = board.layerGap; delete board.layerGap; }
    if (typeof board.rowGap !== 'number' && typeof board.laneGap === 'number') { board.rowGap = board.laneGap; delete board.laneGap; }
    if (Array.isArray(board.gateLayers)) { board.gateCols = board.gateLayers; delete board.gateLayers; }
  }
  for (const mp of any.maps || []) {
    for (const t of mp.tiles || []) {
      if (typeof t.col !== 'number' && typeof t.layer === 'number') { t.col = t.layer; delete t.layer; }
      if (typeof t.row !== 'number' && typeof t.lane === 'number') { t.row = t.lane; delete t.lane; }
      if (Array.isArray(t.loot) && !Array.isArray(t.lootRolls)) {
        const entries = new Map<string, number>();
        for (const l of t.loot) if (l?.id) entries.set(l.id, (entries.get(l.id) || 0) + 1);
        const n = t.loot.length;
        if (n && entries.size) {
          const pid = `pool_${mp.id}_${t.id}`;
          if (!poolIds.has(pid)) {
            any.lootPools.push({
              id: pid, name: `${t.id} · 旧掉落`,
              entries: [...entries].map(([itemId, count]) => ({ itemId, count, weight: 1 })),
            });
            poolIds.add(pid);
          }
          t.lootRolls = [{ poolId: pid, chance: 100, refresh: true }];
          t.lootMax = n;
        } else {
          t.lootRolls = [];
          t.lootMax = 0;
        }
        delete t.loot;
      }
      if (!Array.isArray(t.lootRolls)) t.lootRolls = [];
      if (typeof t.lootMax !== 'number') t.lootMax = 0;
      for (const r of t.lootRolls) {
        if (typeof r.chance !== 'number') r.chance = 100;
        if (typeof r.refresh !== 'boolean') r.refresh = true;
      }
      for (const d of t.doors || []) {
        if (typeof d.discoverBySearch !== 'boolean') d.discoverBySearch = false;
        // 搜集型暗门补一个默认发现进度，让编辑器里能直接看到 / 修改
        if (d.discoverBySearch && !(typeof d.searchNeed === 'number' && Number.isFinite(d.searchNeed) && d.searchNeed >= 1)) d.searchNeed = 8;
      }
    }
  }
  return c;
}

/** 返回干净的副本：编辑器会直接 mutate config，绝不能让它改到随包默认对象 */
export function defaultConfig(): GameConfig {
  return normalizeConfig(JSON.parse(JSON.stringify(defaults)) as GameConfig);
}

export function parseConfig(text: string): GameConfig {
  const c = JSON.parse(text) as GameConfig;
  if (!c || typeof c !== 'object' || !Array.isArray(c.maps)) throw new Error('不是有效的游戏配置');
  if (c.schemaVersion !== SCHEMA_VERSION) throw new Error(`schemaVersion 应为 ${SCHEMA_VERSION}`);
  return normalizeConfig(c);
}

export function exportConfig(c: GameConfig): string {
  return JSON.stringify(c, null, 2) + '\n';
}

export function readDraft(): GameConfig | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? parseConfig(raw) : null;
  } catch { return null; }
}

export function saveDraft(c: GameConfig): void {
  localStorage.setItem(DRAFT_KEY, exportConfig(c));
}

export function clearDraft(): void {
  localStorage.removeItem(DRAFT_KEY);
}

/** 草稿与随包配置是否不同（用于编辑器显示「未导出」） */
export function isDraftDirty(c: GameConfig = readDraft() || defaultConfig()): boolean {
  return exportConfig(c) !== exportConfig(defaultConfig());
}

function resolve(): { config: GameConfig; source: 'draft' | 'default' } {
  const draft = readDraft();
  if (draft) {
    const errors = validateConfig(draft).filter(x => x.level === 'error');
    if (!errors.length) return { config: draft, source: 'draft' };
    console.warn('[config] 本地草稿有错，已回退到随包配置：', errors.slice(0, 5));
  }
  return { config: defaultConfig(), source: 'default' };
}

const resolved = resolve();
/** 运行时配置：进程内只读，编辑器改草稿后刷新游戏页才会生效 */
export const CONFIG: GameConfig = resolved.config;
export const CONFIG_SOURCE: 'draft' | 'default' = resolved.source;

export function activeMap(c: GameConfig = CONFIG) {
  return c.maps.find(m => m.id === c.meta.activeMapId) || c.maps[0];
}
