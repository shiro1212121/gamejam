import './editor.css';
import {
  state, map, subscribe, touch, setFocus, setPage, draftStatus, errCount,
  exportFinal, importText, resetDraft, saveNow,
} from './store';
import { SECTIONS } from './schema';
import { convert, bindSet, esc } from './fields';
import { renderTable, handleTableClick, handleTechFieldChange } from './tables';
import {
  renderMapPage, handleMapClick, handleNodeClick, previewDrag, finishDrag,
  applyCanvasZoom, zoomCanvas, getCanvasZoom, fitCanvasAll, onCanvasScroll, refreshTileVisual,
  clientToSvg, selectInRect, setSelection, selectionIds, notifyPropsOnly,
  deleteSelectedLink, cancelLink, clearCanvasSelection, focusTile,
} from './mapview';
import { renderDuel } from './duel';
import { refreshChestPreview } from './chestSettings';
import { renderGlobal, handleGlobalClick } from './global';
import { renderStoryEditor, selectStoryTab } from './story';
import { validateConfig } from '../data/validate';
import { cleanMoveFaces, saveDraft } from '../data/load';
import { SAVE_KEY } from '../data/keys';
import { initSearch } from './search';
import {
  renderAssets, bindAssetsPage, handleAssetsClick, initAssets, setAssetToast, assetCount,
} from './assets';

const $ = (id: string) => document.getElementById(id)!;
const NAV = [
  { key: 'map', label: '地图', group: '关卡' },
  { key: 'story', label: '主线', group: '关卡' },
  { key: 'duel', label: '斗法与器灵', group: '内容' },
  ...SECTIONS.map(s => ({ key: s.key, label: s.label, group: '内容' })),
  { key: 'assets', label: '资源', group: '系统' },
  { key: 'global', label: '全局', group: '系统' },
];

function currentConfig(): string {
  const p = state.page;
  if (p === 'map') return renderMapPage();
  if (p === 'story') return renderStoryEditor();
  if (p === 'duel') return renderDuel();
  if (p === 'global') return renderGlobal();
  if (p === 'assets') return renderAssets();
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

/** 内容表重绘（增删行 / 改字段）后保持横向与纵向位置，否则每次都要重新找列 */
let lastTablePage = '';
let tableScroll = { left: 0, top: 0 };

/** 底部常驻横滚条 ↔ 表格本体：宽度、滚动位置双向同步 */
let hObserver: ResizeObserver | null = null;
function bindHScroll(): void {
  hObserver?.disconnect();
  hObserver = null;
  const wrap = $('ed-main').querySelector('.ed-table-wrap') as HTMLElement | null;
  const bar = $('ed-main').querySelector('.ed-hscroll') as HTMLElement | null;
  if (!wrap || !bar) return;
  const spacer = bar.firstElementChild as HTMLElement;
  const thumb = bar.parentElement?.querySelector('.ed-hscroll-thumb') as HTMLElement | null;
  const table = wrap.querySelector('table');
  const paint = () => {
    if (!thumb) return;
    const w = Math.min(bar.clientWidth, Math.max(46, bar.clientWidth * bar.clientWidth / Math.max(bar.scrollWidth, 1)));
    const max = bar.scrollWidth - bar.clientWidth;
    const x = max > 0 ? (bar.scrollLeft / max) * (bar.clientWidth - w) : 0;
    thumb.style.width = `${w}px`;
    thumb.style.transform = `translateX(${x}px)`;
  };
  const sync = () => {
    const overflow = wrap.scrollWidth > wrap.clientWidth + 2;
    spacer.style.width = `${wrap.scrollWidth}px`;
    bar.style.visibility = overflow ? 'visible' : 'hidden';
    if (thumb) thumb.style.display = overflow ? '' : 'none';
    if (bar.scrollLeft !== wrap.scrollLeft) bar.scrollLeft = wrap.scrollLeft;
    paint();
  };
  let lock = false;
  wrap.addEventListener('scroll', () => {
    if (lock) return;
    lock = true; bar.scrollLeft = wrap.scrollLeft; lock = false;
    paint();
  });
  bar.addEventListener('scroll', () => {
    if (lock) return;
    lock = true; wrap.scrollLeft = bar.scrollLeft; lock = false;
    paint();
  });
  hObserver = new ResizeObserver(sync);
  hObserver.observe(wrap);
  if (table) hObserver.observe(table);
  sync();
}

function render(): void {
  const prevWrap = $('ed-main').querySelector('.ed-table-wrap') as HTMLElement | null;
  if (prevWrap && lastTablePage === state.page) tableScroll = { left: prevWrap.scrollLeft, top: prevWrap.scrollTop };
  else tableScroll = { left: 0, top: 0 };
  lastTablePage = state.page;
  $('ed-nav').innerHTML = NAV.map((n, i) => {
    const sep = i === 0 || NAV[i - 1].group !== n.group ? `<div class="ed-nav-sep">${n.group}</div>` : '';
    const badge = n.key === 'map' ? state.config.maps.reduce((s, m) => s + m.tiles.length, 0)
      : n.key === 'story' ? (map()?.mainStory?.tasks?.length || '')
      : n.key === 'assets' ? (assetCount() || '')
        : (state.config as any)[n.key]?.length ?? '';
    return `${sep}<div class="ed-nav-item ${state.page === n.key ? 'on' : ''}" data-page="${n.key}">
      ${n.label}<span class="badge">${badge}</span></div>`;
  }).join('');
  $('ed-main').innerHTML = currentConfig();
  $('ed-main').classList.toggle('ed-map-main', state.page === 'map');
  const isTable = SECTIONS.some(s => s.key === state.page);
  $('ed-main').classList.toggle('ed-table-main', isTable);
  if (isTable && $('ed-main').querySelector('.ed-table-wrap')) {
    const wrap = $('ed-main').querySelector('.ed-table-wrap') as HTMLElement;
    wrap.scrollLeft = tableScroll.left;
    wrap.scrollTop = tableScroll.top;
    bindHScroll();
  }
  if (state.page === 'map') {
    const box = $('ed-canvas-box');
    box.addEventListener('scroll', () => onCanvasScroll(box.scrollLeft, box.scrollTop));
    applyCanvasZoom();
  }
  if (state.page === 'assets') bindAssetsPage();
  // 全局搜索跳转后，把命中的那一行滚到视野中间并高亮
  if (state.focusPage === state.page && state.focusId) {
    const row = ($('ed-main').querySelector('.ed-row-focus')
      || $('ed-main').querySelector(`[data-global-id="${CSS.escape(state.focusId)}"]`)) as HTMLElement | null;
    if (row) requestAnimationFrame(() => row.scrollIntoView({ block: 'center', inline: 'center' }));
  }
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
$('ed-clear-save').onclick = () => {
  if (!confirm('清除当前游戏进度存档？\n\n探索过的格子、背包与仓库、已开的门、器灵与养成进度都会重置，且不可撤销。\n（配置草稿不受影响；若游戏页已打开，请关掉重开，否则内存里的存档会被写回）')) return;
  try {
    localStorage.removeItem(SAVE_KEY);
    toast('已清除游戏存档 · 重新打开游戏页即可从零开始');
  } catch { toast('清除失败：浏览器存储不可用'); }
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
  const key = s.includes('地图') ? 'map' : s.startsWith('斗法') ? 'duel'
    : SECTIONS.find(x => s.includes(x.label))?.key || 'global';
  if(key==='duel'){
    const [,label,field]=s.split(' · ');
    const branch=state.config.styles.find(row=>row.name===label);
    if(branch){
      setFocus('duel',branch.id);
      const input=Array.from(main.querySelectorAll<HTMLTextAreaElement>('.branch[open] textarea')).find(el=>el.getAttribute('aria-label')===field);
      if(input)requestAnimationFrame(()=>{
        input.focus();
        input.scrollIntoView({block:'center',inline:'center'});
      });
      return;
    }
  }
  setPage(key);
};

// ---------------------------------------------------------------- 编辑输入
const main = $('ed-main');
function bindInput(el: HTMLInputElement | HTMLSelectElement): void {
  const path = el.dataset.bind;
  if (!path) return;
  bindSet(path, convert(el, el.dataset.kind || 'text'));
  if(path.startsWith('global.balance.chestGearQuality.'))refreshChestPreview(main,state.config.balance.chestGearQuality);
  const die=path.match(/^cfg\.diceDefs\.(\d+)\.type$/);
  if(die&&el.value==='move')cleanMoveFaces(state.config.diceDefs[Number(die[1])]);
}
/** 心法的条件节点 / 公式项改「类型」时要连带重建节点结构，交给 tables.ts 在 change 里处理 */
function isTechStructSelect(el: HTMLInputElement | HTMLSelectElement): boolean {
  const p = el.dataset.bind || '';
  return p.startsWith('cfg.techniques.') && p.endsWith('.kind')
    && (p.includes('.condition') || p.includes('.terms.'));
}
/** 输入过程中只更新数据与校验，不重绘（否则会丢焦点） */
main.addEventListener('input', e => {
  const el = e.target as HTMLInputElement;
  if (!el.dataset.bind || el.dataset.kind === 'bool' || isTechStructSelect(el)) return;
  bindInput(el);
  state.issues = validateConfig(state.config);
  try { saveDraft(state.config); } catch { /* ignore */ }
  renderStatus();
});
main.addEventListener('change', e => {
  const el = e.target as HTMLInputElement | HTMLSelectElement;
  if (el.id === 'ed-map-select') {
    // 重绘可能让前一个文本框才失焦。先让它把最后一个字写回原地图。
    const editing=document.activeElement;
    if(editing!==el&&editing instanceof HTMLElement&&main.contains(editing))editing.blur();
    state.mapId = el.value; setSelection([]); state.linkFrom = ''; state.selectedLink = '';
    touch(); return;
  }
  if (!el.dataset.bind) return;
  if (isTechStructSelect(el)) { handleTechFieldChange(el.dataset.bind, el.value); return; }
  bindInput(el);
  // 名称 / 备注 / 门的通行提示是纯编辑器元数据：只局部刷新画布节点，不整页重绘，
  // 否则失焦的 change 会把「紧接着点下一个输入框」的点击吞掉。
  const bind = el.dataset.bind;
  const pureText = state.page==='duel'||bind==='tile.label'||bind==='tile.sign'||bind.endsWith('.hint')||bind === 'tile.name' || bind === 'tile.note' || /^tile\.doors\.\d+\.message$/.test(bind);
  if (pureText || (bind.startsWith('map.mainStory.') && !bind.startsWith('map.mainStory.paths.'))) {
    state.issues = validateConfig(state.config);
    try { saveDraft(state.config); } catch { /* ignore */ }
    renderStatus();
    if (bind === 'tile.name' || bind === 'tile.note') refreshTileVisual();
    return;
  }
  // 改格子类型时，旧 refId 若不属于新类型的可选范围就清掉
  if(bind==='tile.refId'||bind==='tile.eventPoolId') {
    const t=state.config.maps.find(m=>m.id===state.mapId)?.tiles.find(x=>x.id===state.selectedTileId);
    if(t?.kind==='event'&&el.value){if(bind==='tile.refId')delete t.eventPoolId;else delete t.refId;}
  }
  if(bind==='tile.shuffleGroup'&&!el.value.trim()){
    const t=state.config.maps.find(m=>m.id===state.mapId)?.tiles.find(x=>x.id===state.selectedTileId);
    if(t)delete t.spawnChance;
  }
  if (el.dataset.bind === 'tile.kind') {
    const t = state.config.maps.find(m => m.id === state.mapId)?.tiles.find(x => x.id === state.selectedTileId);
    if (t) {
      const opts: Record<string, string> = {
        enemy: 'enemies', gate: 'enemies', ghost: 'ghosts', event: 'events',
      };
      if(t.kind!=='event')delete t.eventPoolId;
      if(t.kind!=='enemy')delete t.enemyVariants;
      if(!['enemy','ghost'].includes(t.kind))delete t.patrolRoutes;
      if(['start','gate','extract'].includes(t.kind)){delete t.shuffleGroup;delete t.spawnChance;}
      if(!['enemy','ghost','gate'].includes(t.kind))delete t.rewardRolls;
      const src = opts[t.kind];
      if (!src || !(state.config as any)[src].some((x: any) => x.id === t.refId)) delete t.refId;
    }
  }
  touch();
});

// ---------------------------------------------------------------- 点击动作
// 拖拽后浏览器可能不再派发 click（起终点落在不同元素、或拖拽已重绘 DOM），
// 因此按「刚发生过手势 + 同位置」抑制误点，而不是等一个可能不存在的 click 来消费标记。
let lastGesture: { t: number; x: number; y: number } | null = null;
function markGesture(e: MouseEvent): void { lastGesture = { t: performance.now(), x: e.clientX, y: e.clientY }; }
main.addEventListener('click', e => {
  const g = lastGesture;
  if (g && performance.now() - g.t < 300 && Math.abs(e.clientX - g.x) < 8 && Math.abs(e.clientY - g.y) < 8) return;
  // 按钮（含格子右上角的连线 ＋）优先于节点：加号嵌在 .ed-node 内部
  const el = (e.target as Element).closest('[data-ed-act]') as HTMLElement | null;
  if (el) {
    const act = el.dataset.edAct!;
    if (act === 'story-tab') {
      selectStoryTab(el.dataset.tab);
      setPage('story');
      main.scrollTop=0;
      return;
    }
    if (act === 'story-map') {
      const id=el.dataset.tile;
      if(id)setSelection([id]);
      setPage('map');
      if(id)requestAnimationFrame(()=>focusTile(id));
      return;
    }
    if (act === 'zoom-in') { zoomCanvas(1.2); return; }
    if (act === 'zoom-out') { zoomCanvas(1 / 1.2); return; }
    if (act === 'zoom-fit') { applyCanvasZoom(true); return; }
    if (act === 'zoom-all') { fitCanvasAll(); return; }
    if (state.page === 'assets' && handleAssetsClick(act, el.dataset)) return;
    if (handleMapClick(act, el.dataset)) return;
    if (state.page === 'global' && handleGlobalClick(act, el.dataset)) return;
    if (SECTIONS.some(s => s.key === state.page) && handleTableClick(act, el.dataset, state.page)) return;
  }
  const node = (e.target as Element).closest('.ed-node') as HTMLElement | null;
  if (node?.dataset.tile) { handleNodeClick(node.dataset.tile, e.shiftKey || e.ctrlKey || e.metaKey); return; }
  // 点画布空白处（没拖动、没点按钮 / 格子）清掉框选、连线选中与连线起点
  if ((e.target as Element).closest('#ed-canvas-box') &&
      (selectionIds().length || state.selectedLink || state.linkFrom)) clearCanvasSelection();
});

// ---------------------------------------------------------------- 画布拖拽 / 框选 / 平移 / 缩放
let drag: { ids: string[]; x: number; y: number; moved: boolean } | null = null;
let pan: { box: HTMLElement; x: number; y: number; left: number; top: number; moved: boolean } | null = null;
let marquee: { x0: number; y0: number; rect: SVGRectElement | null; moved: boolean } | null = null;
let spaceDown = false;
const NS = 'http://www.w3.org/2000/svg';

window.addEventListener('keydown', e => {
  const target = e.target as HTMLElement | null;
  const editing = /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName || '') || !!target?.isContentEditable;
  if (state.page !== 'map' || editing) return;
  if (e.code === 'Space') {
    spaceDown = true;
    document.getElementById('ed-canvas-box')?.classList.add('pan-ready');
    e.preventDefault();
    return;
  }
  if (e.key === 'Escape') { cancelLink(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (deleteSelectedLink()) e.preventDefault();   // 防止 Backspace 触发浏览器后退
  }
});
function releaseSpace(): void {
  spaceDown = false;
  document.getElementById('ed-canvas-box')?.classList.remove('pan-ready');
}
window.addEventListener('keyup', e => { if (e.code === 'Space') releaseSpace(); });
window.addEventListener('blur', releaseSpace);

main.addEventListener('mousedown', e => {
  const box = (e.target as Element).closest('#ed-canvas-box') as HTMLElement | null;
  if (!box) return;
  // 平移：中键 / Alt / 空格 + 左键（框选占用了普通左键拖动）
  if (e.button === 1 || (e.button === 0 && (e.altKey || spaceDown))) {
    e.preventDefault();
    pan = { box, x: e.clientX, y: e.clientY, left: box.scrollLeft, top: box.scrollTop, moved: false };
    box.classList.add('panning');
    return;
  }
  if (e.button !== 0) return;
  // 按钮（轴带 ＋、格子右上角 ＋、连线组）不触发拖格 / 框选
  if ((e.target as Element).closest('[data-ed-act]')) return;
  // 等点目标格时左键只用来点，不启动拖格 / 框选
  if (state.linkFrom) return;
  const g = (e.target as Element).closest('.ed-node') as HTMLElement | null;
  if (g?.dataset.tile) {
    // 拖已选中的格子 = 整组移动；拖未选中的格子 = 只拖它自己
    const ids = selectionIds();
    const group = ids.length > 1 && ids.includes(g.dataset.tile) ? ids : [g.dataset.tile];
    drag = { ids: group, x: e.clientX, y: e.clientY, moved: false };
    return;
  }
  const p = clientToSvg(e.clientX, e.clientY);
  marquee = { x0: p.x, y0: p.y, rect: null, moved: false };
});
document.addEventListener('mousemove', e => {
  if (drag) {
    const rdx = e.clientX - drag.x, rdy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(rdx) + Math.abs(rdy) < 5) return;
    drag.moved = true;
    const z = getCanvasZoom();
    previewDrag(drag.ids, rdx / z, rdy / z);
    return;
  }
  if (pan) {
    if (!pan.moved && Math.abs(e.clientX - pan.x) + Math.abs(e.clientY - pan.y) < 4) return;
    pan.moved = true;
    pan.box.scrollLeft = pan.left - (e.clientX - pan.x);
    pan.box.scrollTop = pan.top - (e.clientY - pan.y);
    return;
  }
  if (marquee) {
    const p = clientToSvg(e.clientX, e.clientY);
    if (!marquee.moved && Math.abs(p.x - marquee.x0) + Math.abs(p.y - marquee.y0) < 6) return;
    marquee.moved = true;
    const svg = document.getElementById('ed-map-svg');
    if (!svg) return;
    if (!marquee.rect) {
      marquee.rect = document.createElementNS(NS, 'rect');
      marquee.rect.setAttribute('class', 'ed-marquee');
      svg.appendChild(marquee.rect);
    }
    const x = Math.min(marquee.x0, p.x), y = Math.min(marquee.y0, p.y);
    marquee.rect.setAttribute('x', String(x));
    marquee.rect.setAttribute('y', String(y));
    marquee.rect.setAttribute('width', String(Math.abs(p.x - marquee.x0)));
    marquee.rect.setAttribute('height', String(Math.abs(p.y - marquee.y0)));
  }
});
document.addEventListener('mouseup', e => {
  if (pan) { pan.box.classList.remove('panning'); if (pan.moved) markGesture(e); pan = null; }
  if (marquee) {
    const m = marquee; marquee = null;
    m.rect?.remove();
    if (m.moved) {
      markGesture(e);
      const p = clientToSvg(e.clientX, e.clientY);
      selectInRect(m.x0, m.y0, p.x, p.y);
    }
  }
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.moved) return;
  markGesture(e);
  const z = getCanvasZoom();
  finishDrag(d.ids, (e.clientX - d.x) / z, (e.clientY - d.y) / z);
});
main.addEventListener('wheel', e => {
  // 横向滚轮 / 触控板横滑交给容器原生滚动；其余滚轮用于缩放
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  if (!(e.target as Element).closest('#ed-canvas-box')) return;
  e.preventDefault();
  zoomCanvas(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
}, { passive: false });
window.addEventListener('resize', () => { if (state.page === 'map') applyCanvasZoom(); });

initSearch();
initAssets();
setAssetToast(toast);
render();
