import { state } from './store';

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>
  )[c]!);
}

/** 路径：cfg.items.3.name / tile.col / map.name / global.balance.maxHp */
function rootOf(path: string): { obj: any; rest: string[] } | null {
  if (path.startsWith('cfg.')) return { obj: state.config, rest: path.slice(4).split('.') };
  if (path.startsWith('global.')) return { obj: state.config, rest: path.slice(7).split('.') };
  if (path.startsWith('tile.')) {
    const t = state.config.maps.find(m => m.id === state.mapId)?.tiles.find(x => x.id === state.selectedTileId);
    return t ? { obj: t, rest: path.slice(5).split('.') } : null;
  }
  if (path.startsWith('map.')) {
    const m = state.config.maps.find(x => x.id === state.mapId);
    return m ? { obj: m, rest: path.slice(4).split('.') } : null;
  }
  return null;
}
export function bindGet(path: string): any {
  const r = rootOf(path);
  if (!r) return undefined;
  let cur = r.obj;
  for (const key of r.rest) { if (cur == null) return undefined; cur = cur[key]; }
  return cur;
}
export function bindSet(path: string, value: any): void {
  const r = rootOf(path);
  if (!r) return;
  let cur = r.obj;
  for (let i = 0; i < r.rest.length - 1; i++) {
    const key = r.rest[i];
    if (cur[key] == null) cur[key] = /^\d+$/.test(r.rest[i + 1]) ? [] : {};
    cur = cur[key];
  }
  cur[r.rest[r.rest.length - 1]] = value;
}

/** 把 input 的 DOM 值转成配置值；kind 由控件上的 data-kind 指定 */
export function convert(el: HTMLInputElement | HTMLSelectElement, kind: string): any {
  if (kind === 'bool') return (el as HTMLInputElement).checked;
  if (kind === 'number') {
    const n = Number(el.value);
    return el.value === '' || Number.isNaN(n) ? undefined : n;
  }
  if (kind === 'idlist') return el.value.split(/[,，\s]+/).map(s => s.trim()).filter(Boolean);
  if (kind === 'patrol') return el.value.trim()?el.value.trim().split(/[；;]/).map(row=>row.trim().split(/[,，\s]+/).filter(Boolean)):undefined;
  if (kind === 'recaps') return el.value.trim()?el.value.trim().split(/\r?\n/):undefined;
  if (kind === 'favor') return el.value.trim()==='fixed'?'fixed':el.value.trim()?Number(el.value):undefined;
  if (kind === 'optional') return el.value === '' ? undefined : el.value;
  if (kind === 'face') return el.value === '' ? null : el.value;
  return el.value;
}

export function inputHtml(path: string, value: any, kind: string, extra = ''): string {
  if (kind === 'bool') return `<input type="checkbox" data-bind="${path}" data-kind="bool" ${value ? 'checked' : ''} ${extra} />`;
  if (kind === 'number') return `<input type="number" step="any" data-bind="${path}" data-kind="number" value="${esc(value ?? '')}" ${extra} />`;
  if (kind === 'color') return `<input type="color" data-bind="${path}" data-kind="text" value="${esc(value || '#8fa0ac')}" ${extra} />`;
  if (kind === 'idlist') return `<input type="text" data-bind="${path}" data-kind="idlist" value="${esc((value || []).join(', '))}" ${extra.includes('placeholder=')?'':'placeholder="道具 id，逗号分隔"'} ${extra} />`;
  return `<input type="text" data-bind="${path}" data-kind="${kind}" value="${esc(value ?? '')}" ${extra} />`;
}
export function selectHtml(path: string, value: any, options: string[], kind = 'text', labels?: Record<string, string>): string {
  const opts = options.map(o => `<option value="${esc(o)}" ${String(value ?? '') === o ? 'selected' : ''}>${esc(labels?.[o] || o || '—')}</option>`).join('');
  return `<select data-bind="${path}" data-kind="${kind}">${opts}</select>`;
}
/** 多行文本（备注）：空串写成 undefined，避免把空字段导出到 game.json */
export function textareaHtml(path: string, value: any, extra = ''): string {
  return `<textarea data-bind="${path}" data-kind="optional" ${extra}>${esc(value ?? '')}</textarea>`;
}
