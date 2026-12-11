import './editor.css';
import {
  state, subscribe, touch, setPage, draftStatus, errCount,
  exportFinal, importText, resetDraft, saveNow,
} from './store';
import { SECTIONS } from './schema';
import { convert, bindSet, esc } from './fields';
import { renderTable, handleTableClick } from './tables';
import {
  renderMapPage, handleMapClick, handleNodeClick, previewDrag, finishDrag,
} from './mapview';
import { renderGlobal, handleGlobalClick } from './global';
import { validateConfig } from '../data/validate';
import { saveDraft } from '../data/load';

const $ = (id: string) => document.getElementById(id)!;
const NAV = [
  { key: 'map', label: '地图', group: '关卡' },
  ...SECTIONS.map(s => ({ key: s.key, label: s.label, group: '内容' })),
  { key: 'global', label: '全局', group: '系统' },
];

function currentConfig(): string {
  const p = state.page;
  if (p === 'map') return renderMapPage();
  if (p === 'global') return renderGlobal();
  return renderTable(p);
}

function renderStatus(): void {
  const s = draftStatus();
  const cls = s === 'default' ? 'default' : s === 'exported' ? 'exported' : 'draft';
  const label = s === 'default' ? '随包默认 · 未修改'
    : s === 'exported' ? '本地草稿 · 已导出定稿' : '本地草稿 · 未导出';
  $('ed-status').innerHTML = `<span class="tag ${cls}">${label}</span>`;
  const list = state.issues;
  $('ed-issue-count').textContent = list.length ? `${errCount()} 错 / ${list.length} 条` : '通过';
  $('ed-issues').innerHTML = list.length
    ? list.slice(0, 120).map(i => `<div class="ed-issue ${i.level}" data-scope="${esc(i.scope)}">
        <span class="sc">${esc(i.scope)} · ${i.level === 'error' ? '错误' : '提醒'}</span>${esc(i.msg)}</div>`).join('')
    : '<div class="ed-ok">✓ 没有发现问题：连通性、每圈撤离点、Boss 门单通道、引用完整性都通过。</div>';
}

function render(): void {
  $('ed-nav').innerHTML = NAV.map((n, i) => {
    const sep = i === 0 || NAV[i - 1].group !== n.group ? `<div class="ed-nav-sep">${n.group}</div>` : '';
    const badge = n.key === 'map' ? state.config.maps.reduce((s, m) => s + m.tiles.length, 0)
      : (state.config as any)[n.key]?.length ?? '';
    return `${sep}<div class="ed-nav-item ${state.page === n.key ? 'on' : ''}" data-page="${n.key}">
      ${n.label}<span class="badge">${badge}</span></div>`;
  }).join('');
  $('ed-main').innerHTML = currentConfig();
  renderStatus();
}
subscribe(render);

let toastTimer = 0;
function toast(msg: string): void {
  const el = $('ed-toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('on'), 2400);
}

// ---------------------------------------------------------------- 顶栏
$('ed-save').onclick = () => { saveNow(); toast('已写入本地草稿，刷新游戏页即可试玩'); };
$('ed-export').onclick = async () => {
  try {
    const r = await exportFinal();
    if (r === 'cancelled') return;
    toast('已导出 game.json · 放回 src/data/ 即可随包发布');
    renderStatus();
  } catch (e: any) { toast(e?.message || '导出失败'); }
};
$('ed-import').onclick = () => $('ed-file').click();
$('ed-file').onchange = async () => {
  const file = ($('ed-file') as HTMLInputElement).files?.[0];
  if (!file) return;
  try { importText(await file.text()); toast(`已导入 ${file.name}`); }
  catch (e: any) { toast('导入失败：' + (e?.message || '格式错误')); }
  ($('ed-file') as HTMLInputElement).value = '';
};
$('ed-reset').onclick = () => {
  if (!confirm('清除本地草稿，回到随包默认配置？未导出的改动会丢失。')) return;
  resetDraft(); toast('已回到随包默认配置');
};
$('ed-play').onclick = () => { saveNow(); window.open('../', '_blank'); };

// ---------------------------------------------------------------- 导航 / 校验面板
$('ed-nav').onclick = e => {
  const item = (e.target as Element).closest('[data-page]') as HTMLElement | null;
  if (item) setPage(item.dataset.page!);
};
$('ed-issues').onclick = e => {
  const it = (e.target as Element).closest('[data-scope]') as HTMLElement | null;
  if (!it) return;
  const s = it.dataset.scope || '';
  const key = s.includes('地图') ? 'map'
    : SECTIONS.find(x => s.includes(x.label))?.key || 'global';
  setPage(key);
};

// ---------------------------------------------------------------- 编辑输入
const main = $('ed-main');
function bindInput(el: HTMLInputElement | HTMLSelectElement): void {
  const path = el.dataset.bind;
  if (!path) return;
  bindSet(path, convert(el, el.dataset.kind || 'text'));
}
/** 输入过程中只更新数据与校验，不重绘（否则会丢焦点） */
main.addEventListener('input', e => {
  const el = e.target as HTMLInputElement;
  if (!el.dataset.bind || el.dataset.kind === 'bool') return;
  bindInput(el);
  state.issues = validateConfig(state.config);
  try { saveDraft(state.config); } catch { /* ignore */ }
  renderStatus();
});
main.addEventListener('change', e => {
  const el = e.target as HTMLInputElement | HTMLSelectElement;
  if (el.id === 'ed-map-select') {
    state.mapId = el.value; state.selectedTileId = ''; state.linkFrom = '';
    touch(); return;
  }
  if (!el.dataset.bind) return;
  bindInput(el);
  // 改格子类型时，旧 refId 若不属于新类型的可选范围就清掉
  if (el.dataset.bind === 'tile.kind') {
    const t = state.config.maps.find(m => m.id === state.mapId)?.tiles.find(x => x.id === state.selectedTileId);
    if (t) {
      const opts: Record<string, string> = {
        enemy: 'enemies', gate: 'enemies', ghost: 'ghosts', event: 'events',
      };
      const src = opts[t.kind];
      if (!src || !(state.config as any)[src].some((x: any) => x.id === t.refId)) delete t.refId;
    }
  }
  touch();
});

// ---------------------------------------------------------------- 点击动作
let suppressClick = false;
main.addEventListener('click', e => {
  if (suppressClick) { suppressClick = false; return; }
  const node = (e.target as Element).closest('.ed-node') as HTMLElement | null;
  if (node?.dataset.tile) { handleNodeClick(node.dataset.tile); return; }
  const el = (e.target as Element).closest('[data-ed-act]') as HTMLElement | null;
  if (!el) return;
  const act = el.dataset.edAct!;
  if (handleMapClick(act, el.dataset)) return;
  if (state.page === 'global' && handleGlobalClick(act, el.dataset)) return;
  if (SECTIONS.some(s => s.key === state.page) && handleTableClick(act, el.dataset, state.page)) return;
});

// ---------------------------------------------------------------- 画布拖拽
let drag: { id: string; x: number; y: number; moved: boolean } | null = null;
main.addEventListener('mousedown', e => {
  const g = (e.target as Element).closest('.ed-node') as HTMLElement | null;
  if (!g?.dataset.tile || state.linkMode) return;
  drag = { id: g.dataset.tile, x: e.clientX, y: e.clientY, moved: false };
});
document.addEventListener('mousemove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
  drag.moved = true;
  previewDrag(drag.id, dx, dy);
});
document.addEventListener('mouseup', e => {
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.moved) return;
  suppressClick = true;
  finishDrag(d.id, e.clientX - d.x, e.clientY - d.y);
});

render();
