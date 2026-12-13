import {
  defaultConfig, readDraft, saveDraft, clearDraft, exportConfig, parseConfig,
} from '../data/load';
import { validateConfig, type ConfigIssue } from '../data/validate';
import type { GameConfig, MapDef, MapTileDef } from '../data/types';

const EXPORTED_KEY = 'soushenbang-config-exported-v1';

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
const textOf = (c: GameConfig) => exportConfig(c);
const DEFAULT_HASH = hash(textOf(defaultConfig()));

export interface EdState {
  config: GameConfig;
  issues: ConfigIssue[];
  page: string;
  mapId: string;
  selectedTileId: string;
  /** 框选 / Shift 多选的格子（id 稳定，插入行列后不需要重算） */
  selectedTileIds: string[];
  /** 正在等「点第二个格子」的连线起点，空串表示不在连线中 */
  linkFrom: string;
  /** 当前选中的连线（稳定的 "a|b" 键，两端 id 排序后拼成）；Delete 删除它 */
  selectedLink: string;
  /** 全局搜索跳转的目标：在哪个页面、哪个 id 的行 / 格子上高亮 */
  focusPage: string;
  focusId: string;
}
export const state: EdState = {
  config: readDraft() || defaultConfig(),
  issues: [],
  page: 'map',
  mapId: '',
  selectedTileId: '',
  selectedTileIds: [],
  linkFrom: '',
  selectedLink: '',
  focusPage: '',
  focusId: '',
};
state.mapId = state.config.meta.activeMapId || state.config.maps[0]?.id || '';
state.issues = validateConfig(state.config);

const listeners: (() => void)[] = [];
export function subscribe(fn: () => void): void { listeners.push(fn); }
export function notify(): void { for (const fn of listeners) fn(); }

/** 所有编辑的唯一出口：校验 → 写本地草稿 → 重绘 */
export function touch(): void {
  state.issues = validateConfig(state.config);
  try { saveDraft(state.config); } catch { /* 隐私模式 */ }
  notify();
}

export function map(): MapDef {
  return state.config.maps.find(m => m.id === state.mapId) || state.config.maps[0];
}
export function tile(id: string): MapTileDef | undefined {
  return map().tiles.find(t => t.id === id);
}
export function selected(): MapTileDef | undefined {
  return tile(state.selectedTileId);
}
export function errCount(): number {
  return state.issues.filter(i => i.level === 'error').length;
}
export type DraftStatus = 'default' | 'exported' | 'dirty';
export function draftStatus(): DraftStatus {
  const h = hash(textOf(state.config));
  if (h === DEFAULT_HASH) return 'default';
  if (localStorage.getItem(EXPORTED_KEY) === h) return 'exported';
  return 'dirty';
}
export function setPage(p: string): void {
  state.page = p;
  if (p !== 'map') { state.linkFrom = ''; state.selectedLink = ''; }
  notify();
}

/** 全局搜索跳转：切页 + 记住要高亮的目标（重绘后由 main.ts 滚动过去） */
export function setFocus(page: string, id: string): void {
  state.focusPage = page;
  state.focusId = id;
  if (state.page !== page) setPage(page);
  else notify();
}

export async function exportFinal(): Promise<'ok' | 'cancelled'> {
  if (errCount()) throw new Error(`还有 ${errCount()} 个校验错误，修好后再导出定稿`);
  const text = textOf(state.config);
  const doDownload = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'game.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const picker = (window as any).showSaveFilePicker;
  if (picker) {
    try {
      const handle = await picker({
        suggestedName: 'game.json',
        types: [{ description: '游戏配置', accept: { 'application/json': ['.json'] } }],
      });
      const w = await handle.createWritable();
      await w.write(text);
      await w.close();
    } catch (e: any) {
      if (e?.name === 'AbortError') return 'cancelled';
      doDownload();
    }
  } else doDownload();
  localStorage.setItem(EXPORTED_KEY, hash(text));
  notify();
  return 'ok';
}

export function importText(text: string): void {
  const c = parseConfig(text);
  state.config = c;
  state.mapId = c.meta.activeMapId || c.maps[0]?.id || '';
  state.selectedTileId = '';
  state.selectedTileIds = [];
  state.linkFrom = '';
  state.selectedLink = '';
  state.focusPage = ''; state.focusId = '';
  touch();
}

export function resetDraft(): void {
  clearDraft();
  localStorage.removeItem(EXPORTED_KEY);
  state.config = defaultConfig();
  state.mapId = state.config.meta.activeMapId;
  state.selectedTileId = '';
  state.selectedTileIds = [];
  state.linkFrom = '';
  state.selectedLink = '';
  state.focusPage = ''; state.focusId = '';
  state.issues = validateConfig(state.config);
  notify();
}

export function saveNow(): void {
  saveDraft(state.config);
  notify();
}

export function newId(prefix: string, existing: string[]): string {
  let i = 1;
  while (existing.includes(`${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}
