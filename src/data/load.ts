import defaults from './game.json';
import { validateConfig } from './validate';
import type { GameConfig } from './types';

/** 编辑器草稿：只在浏览器本地生效，导出定稿后才会进仓库 / 随包发布 */
export const DRAFT_KEY = 'soushenbang-config-draft-v1';
export const SCHEMA_VERSION = 1;

/** 返回干净的副本：编辑器会直接 mutate config，绝不能让它改到随包默认对象 */
export function defaultConfig(): GameConfig {
  return JSON.parse(JSON.stringify(defaults)) as GameConfig;
}

export function parseConfig(text: string): GameConfig {
  const c = JSON.parse(text) as GameConfig;
  if (!c || typeof c !== 'object' || !Array.isArray(c.maps)) throw new Error('不是有效的游戏配置');
  if (c.schemaVersion !== SCHEMA_VERSION) throw new Error(`schemaVersion 应为 ${SCHEMA_VERSION}`);
  return c;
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
