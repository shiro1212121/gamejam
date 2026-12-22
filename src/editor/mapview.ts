import { tilePath } from '../art/refs';
import { chestCap, chestTiers, defaultTier } from '../data/chestRules';
import { state, touch, map, tile, selected, newId } from './store';
import {
  TILE_KINDS, KIND_LABEL, KIND_COLOR, refOptions, itemOptions, poolOptions, poolLabels,
} from './schema';
import { esc, inputHtml, selectHtml, textareaHtml } from './fields';
import { assetSelectHtml, assetPreviewHtml } from './assets';
import type { DoorDef, MapTileDef } from '../data/types';

const CW = 118, CH = 84, PX = 48, PY = 42, NW = 100, NH = 60;
const px = (t: { col: number }) => PX + t.col * CW;
const py = (t: { row: number }) => PY + t.row * CH;

/** 一条连线上的门（门只定义在其中一个端点上，两个方向都查） */
function doorOnLink(a: MapTileDef, b: MapTileDef): DoorDef | undefined {
  return (a.doors || []).find(d => d.to === b.id) || (b.doors || []).find(d => d.to === a.id);
}
/** 断线 / 删格时把挂在这条连接上的门一并清掉，避免出现悬空门 */
function removeDoorsForLink(m: MapTileDef[], aId: string, bId: string): void {
  for (const x of m) x.doors = (x.doors || []).filter(d => !(d.to === bId && x.id === aId) && !(d.to === aId && x.id === bId));
}
/** 连线的稳定键：两端 id 排序后拼接，重绘 / 坐标顺移后都不变 */
const linkKey = (a: string, b: string) => [a, b].sort().join('|');
function linkEnds(key: string): [string, string] {
  const [a, b] = key.split('|');
  return [a, b];
}
/** 删除一条连线：双向 links + 挂在这条连接上的门一并清掉 */
export function deleteLink(key: string): void {
  const [aId, bId] = linkEnds(key);
  const m = map();
  const a = tile(aId), b = tile(bId);
  if (!a || !b) return;
  a.links = a.links.filter(x => x !== bId);
  b.links = b.links.filter(x => x !== aId);
  removeDoorsForLink(m.tiles, aId, bId);
}
const DOOR_KIND_LABEL: Record<string, string> = { normal: '普通门', secret: '暗门' };
/** SVG 文本不换行，给节点上的内部名称 / 副标题做截断（完整内容在 title 里） */
const clip = (s: string, n: number) => s.length > n ? s.slice(0, n - 1) + '…' : s;

/** 画布横向列数（col 轴）：取配置列数与实际最大列号的较大值 */
function columnCount(): number {
  return Math.max(1, state.config.layout.board.cols,
    ...state.config.maps.flatMap(m => m.tiles.map(t => t.col + 1)));
}
function rowCount(): number { return Math.max(1, state.config.layout.board.rowCount); }

/** 插在第 k 行 / 列之前的空位说明（给画布上的 ＋ 按钮做 tooltip） */
function insertLabel(axis: 'row' | 'col', k: number, n: number): string {
  return axis === 'row'
    ? (k === 0 ? '在第 0 行上方插入一行' : k === n ? `在第 ${n - 1} 行下方插入一行` : `在第 ${k - 1} / ${k} 行之间插入一行`)
    : (k === 0 ? '在第 0 列左侧插入一列' : k === n ? `在第 ${n - 1} 列右侧插入一列` : `在第 ${k - 1} / ${k} 列之间插入一列`);
}
/** 顶部轴带的列插入按钮：k = 插在第 k 列之前 */
const addColX = (k: number) => PX + k * CW - (CW - NW) / 2;
/** 左侧轴带的行插入按钮：k = 插在第 k 行之前 */
const addRowY = (k: number) => PY + k * CH - (CH - NH) / 2;

/** 网格边界上的小 ＋：列在顶部轴带、行在左侧轴带，各 n+1 个 */
function insertButtons(): string {
  const colN = columnCount(), rowN = rowCount();
  const out: string[] = [];
  for (let k = 0; k <= colN; k++) {
    const x = addColX(k), y = 20;
    out.push(`<g class="ed-add" data-ed-act="insert-col" data-at="${k}" transform="translate(${x},${y})">
      <title>${esc(insertLabel('col', k, colN))}</title>
      <circle r="8" /><text y="4">+</text></g>`);
  }
  for (let k = 0; k <= rowN; k++) {
    const x = 18, y = addRowY(k);
    out.push(`<g class="ed-add" data-ed-act="insert-row" data-at="${k}" transform="translate(${x},${y})">
      <title>${esc(insertLabel('row', k, rowN))}</title>
      <circle r="8" /><text y="4">+</text></g>`);
  }
  return out.join('');
}

/**
 * 插入一条空行 / 空列：把 axis 上 >= at 的格子坐标整体顺移 1。
 * 连线 / 门 / 起点 / 落点都按稳定 id 引用，因此不需要改动。
 * 同时扩张 layout.board 的计数，让新空行 / 空列在画布上有位置、且不被校验判越界。
 */
function insertGridLine(axis: 'row' | 'col', at: number): void {
  const b = state.config.layout.board;
  const n = axis === 'row' ? rowCount() : columnCount();
  const k = Math.max(0, Math.min(n, Math.round(at)));
  const m = map();
  if (axis === 'row') {
    for (const t of m.tiles) if (t.row >= k) t.row += 1;
    b.rowCount = n + 1;
  } else {
    for (const t of m.tiles) if (t.col >= k) t.col += 1;
    b.cols = n + 1;
    // gateCols 是Boss门所在列的参考元数据，跟着当前启用地图的列一起顺移
    if (m.id === state.config.meta.activeMapId && Array.isArray(b.gateCols))
      b.gateCols = b.gateCols.map(l => l >= k ? l + 1 : l);
  }
}

/** 工具条上的连线状态提示 */
function linkTipText(): string {
  if (state.linkFrom) return `连线：从 ${state.linkFrom} 出发 · 点另一个格子完成（Esc 取消）`;
  if (state.selectedLink) {
    const [a, b] = linkEnds(state.selectedLink);
    return `已选中连线 ${a} ↔ ${b} · 按 Delete 删除`;
  }
  return '选中格子 → 点右上角 ＋ → 点目标格 = 连线';
}

export function renderMapPage(): string {
  const m = map();
  const opts = state.config.maps.map(x =>
    `<option value="${esc(x.id)}" ${x.id === m.id ? 'selected' : ''}>${esc(x.name)} (${x.tiles.length} 格)</option>`).join('');
  return `<div class="ed-h">地图</div>
    <div class="ed-sub">自由地图编排：地块只有「第几列 / 第几行」的位置，没有层级或推进方向——连线双向、可以走回头路，起点可以在任意位置。点格子编辑右侧属性（内部名称 / 备注不会显示给玩家）；选中格子后点右上角 ＋，再点目标格即可连线；点连线选中后按 Delete 删除。顶部 / 左侧轴带的小 ＋ 可插入空行空列；空白处拖框可多选并整体拖动；往下拖出最后一行会自动新建行。</div>
    <div class="ed-toolbar">
      <select id="ed-map-select" style="min-width:180px">${opts}</select>
      <button class="ed-btn" data-ed-act="new-map">＋ 新地图</button>
      <button class="ed-btn" data-ed-act="use-map">设为启用</button>
      <button class="ed-btn danger" data-ed-act="del-map">删除地图</button>
      <span style="width:12px"></span>
      <button class="ed-btn primary" data-ed-act="add-tile">＋ 格子</button>
      <button class="ed-btn danger" data-ed-act="del-tile" ${state.selectedTileId ? '' : 'disabled'}>删除格子</button>
      <span id="ed-link-tip" class="ed-hint">${linkTipText()}</span>
      <span class="spacer"></span>
      <span class="ed-hint">启用地图：<b style="color:var(--ed-accent)">${esc(state.config.meta.activeMapId)}</b></span>
    </div>
    <div class="ed-map-layout">
      <div class="ed-canvas-wrap">
        <div class="ed-canvas-box" id="ed-canvas-box">${renderMapSvg()}</div>
        <div class="ed-zoom">
          <button class="ed-btn" data-ed-act="zoom-out" title="缩小">－</button>
          <span id="ed-zoom-label">100%</span>
          <button class="ed-btn" data-ed-act="zoom-in" title="放大">＋</button>
          <button class="ed-btn" data-ed-act="zoom-fit" title="按高度铺满画布">适应</button>
          <button class="ed-btn" data-ed-act="zoom-all" title="缩放至整张地图可见">全图</button>
        </div>
        <div class="ed-canvas-hint">选中格右上角 ＋ 连线 · 点连线选中后 Delete 删除 · 拖框多选 / 整体移动 · 轴带 ＋ 插入行列 · Alt / 空格 / 中键平移 · 滚轮缩放 · ✎ 有备注</div>
      </div>
      <div class="ed-props" id="ed-props">${renderProps()}</div>
    </div>`;
}

export function renderMapSvg(): string {
  const m = map();
  const tiles = m.tiles;
  const maxL = columnCount() - 1;
  const maxC = Math.max(0, ...tiles.map(t => t.row), rowCount() - 1);
  const W = PX * 2 + (maxL + 1) * CW, H = PY * 2 + (maxC + 1) * CH;
  const grid: string[] = [];
  for (let l = 0; l <= maxL + 1; l++) {
    grid.push(`<line class="ed-grid" x1="${PX + l * CW - CW / 2}" y1="0" x2="${PX + l * CW - CW / 2}" y2="${H}" />`);
    if (l <= maxL) grid.push(`<text class="ed-axis" x="${PX + l * CW + 40}" y="22" text-anchor="middle">列 ${l}</text>`);
  }
  for (let c = 0; c <= maxC; c++) grid.push(`<text class="ed-axis" x="18" y="${PY + c * CH + 34}" text-anchor="middle">行 ${c}</text>`);
  const byId = new Map(tiles.map(t => [t.id, t]));
  const links: string[] = [];
  for (const t of tiles) for (const id of t.links || []) {
    if (t.id > id || !byId.has(id)) continue;
    const o = byId.get(id)!;
    const pocket = t.pocket || o.pocket;
    const door = doorOnLink(t, o);
    const secret = door?.kind === 'secret';
    const cls = door ? (secret ? 'secret-door' : 'has-door') : (pocket ? 'pocket' : '');
    const key = linkKey(t.id, id);
    const x1 = px(t) + NW / 2, y1 = py(t) + NH / 2, x2 = px(o) + NW / 2, y2 = py(o) + NH / 2;
    const doorMarks = door ? (() => {
      const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
      return `<circle class="ed-door-mark ${secret ? 'secret' : ''}" cx="${cx}" cy="${cy}" r="9" />
        <text class="ed-door-text ${secret ? 'secret' : ''}" x="${cx}" y="${cy + 3.5}">${secret ? '暗' : '门'}</text>`;
    })() : '';
    // 整条线（含门标记）作为一个可点选的组；透明粗线扩大命中范围
    links.push(`<g class="ed-link-group ${state.selectedLink === key ? 'sel' : ''}" data-ed-act="select-link" data-link="${esc(key)}">
      <title>连线 ${esc(t.id)} ↔ ${esc(id)} · 点击选中，按 Delete 删除</title>
      <line class="ed-link ${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />
      ${doorMarks}
      <line class="ed-link-hit" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />
    </g>`);
  }
  const nodes = tiles.map(t => tileNodeSvg(t)).join('');
  return `<svg id="ed-map-svg" class="${state.selectedTileIds.length > 1 ? 'multi' : ''}${state.linkFrom ? ' linking' : ''}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-w="${W}" data-h="${H}" xmlns="http://www.w3.org/2000/svg">
    ${grid.join('')}${links.join('')}${nodes}${insertButtons()}</svg>`;
}

// ---------------------------------------------------------------- 多选
/** 当前高亮的格子：多选优先，否则退回属性面板正在编辑的那一格 */
export function selectionIds(): string[] {
  return state.selectedTileIds.length ? state.selectedTileIds
    : (state.selectedTileId ? [state.selectedTileId] : []);
}
export function setSelection(ids: string[]): void {
  state.selectedTileIds = ids.filter((id, i) => ids.indexOf(id) === i);
  state.selectedTileId = ids[0] || '';
}

/** 屏幕坐标 → SVG 逻辑坐标（含缩放与容器滚动，用实测宽高比避免取整误差） */
export function clientToSvg(clientX: number, clientY: number): { x: number; y: number } {
  const svg = document.getElementById('ed-map-svg');
  if (!svg) return { x: 0, y: 0 };
  const r = svg.getBoundingClientRect();
  const W = Number(svg.dataset.w) || r.width, H = Number(svg.dataset.h) || r.height;
  return { x: (clientX - r.left) * W / r.width, y: (clientY - r.top) * H / r.height };
}

/** 框选结束：矩形与节点相交即选中，只改选中态不重绘整页 */
export function selectInRect(x0: number, y0: number, x1: number, y1: number): void {
  const l = Math.min(x0, x1), r = Math.max(x0, x1), t = Math.min(y0, y1), b = Math.max(y0, y1);
  const ids = map().tiles
    .filter(tile => px(tile) < r && px(tile) + NW > l && py(tile) < b && py(tile) + NH > t)
    .map(tile => tile.id);
  setSelection(ids);
  notifyPropsOnly();
}


/** 箱子在数据里借用 empty 地块，画布上直接标出其等级，便于检查随机组。 */
function prototypeName(t:MapTileDef){
  if(t.kind==='empty'&&t.lootRolls?.length&&t.lootMax>0)
    return chestTiers[t.chestTier??defaultTier(t.ring)]?.name||'宝箱';
  return KIND_LABEL[t.kind]||t.kind;
}

/** 单个格子的 SVG；内部名称 / 备注改动后只替换这一个节点，避免整页重绘吞掉输入焦点 */
export function tileNodeSvg(t: MapTileDef): string {
  const sel = selectionIds().includes(t.id);
  const isFrom = t.id === state.linkFrom;
  const label = prototypeName(t);
  const sub = t.eventPoolId || t.refId || (t.lootRolls?.length ? `道具库 ×${t.lootRolls.length}` : '');
  const name = (t.name || '').trim();
  const note = (t.note || '').trim();
  // 主标签：有内部名称就显示名称，否则退回类型；备注用原生 tooltip + 角标 ✎ 提示
  const main = name || label;
  const group=t.shuffleGroup && `${t.shuffleGroup} ${t.spawnChance??100}%`;
  const foot = group ? `${label} · ${group}` : name ? [label, sub].filter(Boolean).join(' · ') : sub;
  const tip = (name || note || group)
    ? `<title>${esc([name && `名称：${name}`, `类型：${label}`,group&&'随机组 '+group,sub,...(t.enemyVariants||[]), note && `备注：${note}`, `id：${t.id}`].filter(Boolean).join('\n'))}</title>`
    : '';
  return `<g class="ed-node ${sel ? 'sel' : ''}" data-tile="${esc(t.id)}" transform="translate(${px(t)},${py(t)})">${tip}
    <rect width="${NW}" height="${NH}" rx="8" fill="${KIND_COLOR[t.kind] || '#2c4350'}"
      stroke="${isFrom ? '#f0b560' : sel ? '#fff' : '#3d5a6d'}" />
    <text x="8" y="21">${esc(clip(t.id + (t.pocket ? ' ·侧' : ''), 10))}</text>
    <text ${name ? '' : 'class="sub"'} x="8" y="38">${esc(clip(main, 10))}</text>
    <text class="sub" x="8" y="52" style="fill:#c4d6e0">${esc(clip(foot, 13))}</text>
    <text x="${NW - 8}" y="21" text-anchor="end" style="fill:#b7cbd6">${t.moveCost}</text>
    ${note ? `<text x="${NW - 8}" y="${NH - 6}" text-anchor="end" style="fill:#f0d6a6;font-size:10px">✎</text>` : ''}
    <g class="ed-node-add" data-ed-act="start-link" data-from="${esc(t.id)}" transform="translate(${NW - 2},-2)">
      <title>从 ${esc(t.id)} 拉一条连线：再点另一个格子</title>
      <circle r="9" /><text y="4.5">+</text>
    </g>
  </g>`;
}

/** 名称 / 备注失焦后的局部刷新：节点文字、tooltip、属性面板标题 */
export function refreshTileVisual(): void {
  const t = selected();
  if (!t) return;
  const g = document.querySelector(`#ed-map-svg .ed-node[data-tile="${t.id}"]`);
  if (g) g.outerHTML = tileNodeSvg(t);
  const h = document.querySelector('.ed-props h3');
  if (h) h.innerHTML = `格子 ${esc(t.id)} <span class="ed-hint">${t.name ? esc(clip(t.name.trim(), 12)) + ' · ' : ''}${esc(prototypeName(t))}</span>`;
}

// ---------------------------------------------------------------- 画布相机
// SVG 用固定 viewBox 表示地图逻辑坐标，靠 CSS width/height 缩放；容器负责滚动 / 平移。
// 默认「适应」= 场景高度铺满画布，宽度超出则横向平移，节点保持可读大小。
let canvasScale = 0;
let autoFit = true;
let allView = false;
let scroll = { left: 0, top: 0 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export function getCanvasZoom(): number { return canvasScale || 1; }
/** 容器被原生滚动（滚动条 / 平移）时同步记住位置，重绘后不跳回起点 */
export function onCanvasScroll(left: number, top: number): void { scroll = { left, top }; }

/** 每次重绘或窗口尺寸变化后调用；fit=true 强制回到「适应」 */
export function applyCanvasZoom(fit = false): void {
  const box = document.getElementById('ed-canvas-box');
  const svg = document.getElementById('ed-map-svg');
  if (!box || !svg) return;
  const W = Number(svg.dataset.w), H = Number(svg.dataset.h);
  if (!W || !H) return;
  if (fit) { autoFit = true; allView = false; scroll = { left: 0, top: 0 }; }
  if (fit || autoFit || !canvasScale) canvasScale = clamp((box.clientHeight - 2) / H, 0.4, 2.2);
  svg.style.width = `${Math.round(W * canvasScale)}px`;
  svg.style.height = `${Math.round(H * canvasScale)}px`;
  // 全图模式把地图垂直居中，避免缩成贴在顶部的一条
  svg.style.marginTop = allView ? `${Math.round(Math.max(0, box.clientHeight - H * canvasScale) / 2)}px` : '0px';
  box.scrollLeft = scroll.left;
  box.scrollTop = scroll.top;
  const label = document.getElementById('ed-zoom-label');
  if (label) label.textContent = `${Math.round(canvasScale * 100)}%`;
}

/** 缩放并尽量保持光标下的位置不动 */
export function zoomCanvas(factor: number, clientX?: number, clientY?: number): void {
  const box = document.getElementById('ed-canvas-box');
  const svg = document.getElementById('ed-map-svg');
  if (!box || !svg) return;
  applyCanvasZoom();
  const old = canvasScale;
  const next = clamp(old * factor, 0.3, 3);
  if (Math.abs(next - old) < 0.001) return;
  autoFit = false;
  allView = false;
  const rect = box.getBoundingClientRect();
  const vx = clientX == null ? rect.width / 2 : clientX - rect.left;
  const vy = clientY == null ? rect.height / 2 : clientY - rect.top;
  const ratio = next / old;
  canvasScale = next;
  applyCanvasZoom();
  box.scrollLeft = (vx + box.scrollLeft) * ratio - vx;
  box.scrollTop = (vy + box.scrollTop) * ratio - vy;
  scroll = { left: box.scrollLeft, top: box.scrollTop };
}

/** 缩到整张地图一次看全（宽高都不裁） */
export function fitCanvasAll(): void {
  const box = document.getElementById('ed-canvas-box');
  const svg = document.getElementById('ed-map-svg');
  if (!box || !svg) return;
  const W = Number(svg.dataset.w), H = Number(svg.dataset.h);
  if (!W || !H) return;
  autoFit = false;
  allView = true;
  scroll = { left: 0, top: 0 };
  canvasScale = clamp(Math.min((box.clientWidth - 2) / W, (box.clientHeight - 2) / H), 0.3, 3);
  applyCanvasZoom();
}

/** 多选时给的横幅：说明右侧属性面板只编辑主选中格，拖动可整组移动 */
function selectionBanner(): string {
  const ids = state.selectedTileIds;
  if (ids.length < 2) return '';
  return `<div class="ed-sel-banner">已选 <b>${ids.length}</b> 个格子 · 拖任一格整体移动<br />
    <span class="ed-hint">右侧编辑的是 ${esc(ids[0])}；点空白处取消框选</span></div>`;
}

/** 选中连线时的属性面板：说明这条连线、门与删除方式 */
function renderLinkProps(): string {
  const [aId, bId] = linkEnds(state.selectedLink);
  const a = tile(aId), b = tile(bId);
  if (!a || !b) return '<h3>连线属性</h3><div class="none">这条连线已不存在。</div>';
  const door = doorOnLink(a, b);
  const cost = (door?.cost || []).map(c => `${esc(c.id)} ×${c.count}`).join('、') || '无消耗';
  return `<h3>连线 ${esc(aId)} ↔ ${esc(bId)}</h3>
    <div class="ed-hint" style="line-height:1.6;margin-bottom:10px">在画布上点连线可选中它；按 <b>Delete</b> 或点下面的按钮删除。删除时挂在这条连线上的门也会一起清掉。</div>
    <div class="ed-door" style="margin-bottom:10px">
      <div class="ed-door-head"><b>${door ? DOOR_KIND_LABEL[door.kind] || door.kind : '这条连线没有门'}</b></div>
      ${door ? `<div class="ed-hint">开启消耗：${cost}</div>
        <div class="ed-hint" style="margin-top:4px">门挂在 ${esc((a.doors || []).some(d => d.to === bId) ? aId : bId)} 上，点那个格子可在右侧编辑门与材料。</div>
        ${door.message ? `<div class="ed-hint" style="margin-top:6px;color:var(--ed-warn)">通行提示：${esc(clip(door.message.replace(/\s+/g, ' '), 80))}</div>` : '<div class="ed-hint" style="margin-top:4px">这扇门没配通行提示。</div>'}` : ''}
    </div>
    <button class="ed-btn danger" data-ed-act="del-link">删除这条连线</button>`;
}

export function renderProps(): string {
  if (state.selectedLink) return renderLinkProps();
  const t = selected();
  const m = map();
  const banner = selectionBanner();
  if (!t) return `${banner}<h3>格子属性</h3><div class="none">在左侧画布点一个格子。<br /><br />地图名称与落点：<div style="margin-top:10px">
    <label class="ed-f"><span>分阶修行</span>${inputHtml('map.useStock',m.useStock,'bool')}</label>
    <div class="ed-f"><span>装备升阶</span><button class="ed-btn" data-ed-act="toggle-forge">${m.forgeCosts?'移除升阶价目':'启用升阶与分阶修行'}</button>
      ${m.forgeCosts?[0,1,2].map(i=>`<div style="margin-top:5px">${i+1}→${i+2} 阶　材料 ${inputHtml('map.forgeCosts.'+i+'.cost',m.forgeCosts[i]?.cost,'number','style="width:48px"')}　
        同阶用料 ${inputHtml('map.forgeCosts.'+i+'.count',m.forgeCosts[i]?.count,'number','style="width:48px"')}</div>`).join(''):''}
      <div class="ed-hint">成品在「道具」表的升阶成品列中指定。只可升到同栏、同派的下一阶。</div>
    </div>
    <label class="ed-f"><span>稀有属性每级回合加伤上限</span>${inputHtml('map.rareAttackLimit',m.rareAttackLimit,'number','min="1" placeholder="留空不限制"')}</label>
    <label class="ed-f"><span>地图名称</span>${inputHtml('map.name', m.name, 'text')}</label>
    <label class="ed-f"><span>起点</span>${selectHtml('map.startTileId', m.startTileId, m.tiles.map(x => x.id))}</label>
    ${[0, 1, 2].map(r => `<label class="ed-f"><span>圈层 ${r} 落点</span>${selectHtml(`map.spawnByRing.${r}`, m.spawnByRing?.[r] || '', m.tiles.map(x => x.id), 'optional')}</label>`).join('')}
    </div></div>`;
  const refs = refOptions(state.config, t.kind);
  const pools = poolOptions(state.config);
  const poolNames = poolLabels(state.config);
  const rollRows = (t.lootRolls || []).map((r, i) => `<div class="ed-loot-roll">
      <div class="ed-loot-roll-head"><b>第 ${i + 1} 条 · ${esc(poolNames[r.poolId] || r.poolId || '未选库')}</b>
        <button class="ed-x" data-ed-act="del-loot-roll" data-i="${i}" title="删除这条搜集配置">✕</button></div>
      <label class="ed-f"><span>道具库</span>${selectHtml(`tile.lootRolls.${i}.poolId`, r.poolId || '', pools)}</label>
      <label class="ed-f"><span>概率 %</span>${inputHtml(`tile.lootRolls.${i}.chance`, r.chance ?? 100, 'number', 'style="width:70px"')}</label>
      <label class="ed-f"><span>是否刷新</span>${inputHtml(`tile.lootRolls.${i}.refresh`, r.refresh !== false, 'bool')}</label>
      <label class="ed-f" title="回访时从本区入场的随机箱或到过的固定格中轮换一个。放在搜集列表最后，固定一份修行用料，100% 刷新，上限 1。为前面的库设上限并留出一份总额度。"><span>回访特产 · 每区一处</span>${inputHtml(`tile.lootRolls.${i}.rotating`, r.rotating, 'bool')}</label>
      <label class="ed-f"><span>本库上限</span>${inputHtml(`tile.lootRolls.${i}.max`, r.max, 'number', 'style="width:70px" placeholder="留空 = 用剩余额度"')}</label>
    </div>`).join('');
  const rewards=(t.rewardRolls||[]).map((r,i)=>`<div class="ed-loot-roll">
    <div class="ed-loot-roll-head"><b>胜利抽取 ${i+1}</b><button class="ed-x" data-ed-act="del-reward" data-i="${i}">✕</button></div>
    <label class="ed-f"><span>奖池</span>${selectHtml(`tile.rewardRolls.${i}.poolId`,r.poolId,pools,'text',poolNames)}</label>
    <label class="ed-f"><span>概率 %</span>${inputHtml(`tile.rewardRolls.${i}.chance`,r.chance,'number')}</label></div>`).join('');
  const notes=(m.landmarks||[]).map((h,i)=>h.from!==t.id?'':`<div class="ed-loot-roll">
    <div class="ed-loot-roll-head"><b>远眺</b><button class="ed-x" data-ed-act="del-lead" data-i="${i}">✕</button></div>
    <label class="ed-f"><span>目标</span>${selectHtml(`map.landmarks.${i}.to`,h.to,m.tiles.filter(x=>x!==t).map(x=>x.id),'text',Object.fromEntries(m.tiles.map(x=>[x.id,x.id+' '+(x.label||'')])) )}</label>
    <label class="ed-f"><span>障碍</span>${selectHtml(`map.landmarks.${i}.kind`,h.kind,['gap','door'],'text',{gap:'隔断',door:'上锁'})}</label>
    ${textareaHtml(`map.landmarks.${i}.hint`,h.hint,'placeholder="绕行提示"')}
    <label class="ed-f"><span>末段回收路线</span>${inputHtml(`map.landmarks.${i}.returnPath`,h.returnPath,'idlist','placeholder="从沿路地名到目标的格子 ID，逗号分隔"')}</label>
  </div>`).join('');
  const encounters=state.config.eventPools||[];
  const chips = (t.links || []).map(id => `<span class="ed-chip" data-ed-act="unlink" data-id="${esc(id)}" title="点一下断开连线">${esc(id)} ✕</span>`).join('');
  const materialIds = state.config.items.filter(i => i.kind === 'material').map(i => i.id);
  const firstMaterial = materialIds[0] || '';
  const guards=m.tiles.filter(x=>x.ring===t.ring&&x.kind==='enemy'&&state.config.enemies.some(e=>e.id===x.refId&&e.elite));
  const guardLabels={'':'无 · 普通材料门',...Object.fromEntries(guards.map(g=>[g.id,
    [g.label||g.id,state.config.enemies.find(e=>e.id===g.refId)?.name].join(' · ')]))};
  const doorRows = (t.doors || []).map((d, i) => `<div class="ed-door">
      <div class="ed-door-head"><b>门 ${i + 1} · ${DOOR_KIND_LABEL[d.kind] || d.kind}</b>
        <button class="ed-x" data-ed-act="del-door" data-i="${i}" title="删除这扇门">✕</button></div>
      <label class="ed-f"><span>连向</span>${selectHtml(`tile.doors.${i}.to`, d.to, t.links || [])}</label>
      <label class="ed-f"><span>类型</span>${selectHtml(`tile.doors.${i}.kind`, d.kind, ['normal', 'secret'], 'text', DOOR_KIND_LABEL)}</label>
      ${d.kind === 'secret' ? `<label class="ed-f" title="本格道具全部搜完后，再逐次搜集累计进度，达标才发现这扇暗门；发现跨局保留，通行仍需材料"><span>靠搜集发现</span>${inputHtml(`tile.doors.${i}.discoverBySearch`, d.discoverBySearch, 'bool')}</label>` : ''}
      ${d.kind === 'secret' && d.discoverBySearch ? `<label class="ed-f" title="发现这扇暗门所需的搜集进度（道具搜完后逐次累计；缺省 8）"><span>发现所需进度</span>${inputHtml(`tile.doors.${i}.searchNeed`, d.searchNeed ?? 8, 'number', 'style="width:64px"')}</label>` : ''}
      ${d.kind==='normal'||d.keyGuard?`<label class="ed-f" title="同区三步内可达的固定精英。配置一把对应钥匙，在精英的胜利奖池里设为必掉。">
        <span>持钥精英</span>${selectHtml(`tile.doors.${i}.keyGuard`,d.keyGuard,['',...guards.map(g=>g.id)],'optional',guardLabels)}</label>`:''}
      <div class="ed-hint" style="margin:4px 0">${d.keyGuard?'钥匙库 · 一门一钥，开门后保留':'开启消耗（材料道具 × 数量）'}</div>
      ${(d.cost || []).map((c, j) => `<div class="ed-loot-row">
        ${selectHtml(`tile.doors.${i}.cost.${j}.id`, c.id, materialIds)}
        ${inputHtml(`tile.doors.${i}.cost.${j}.count`, c.count, 'number', 'style="width:56px"')}
        <button class="ed-x" data-ed-act="del-door-cost" data-i="${i}" data-j="${j}">✕</button>
      </div>`).join('')}
      <button class="ed-btn" style="margin-top:4px;padding:3px 8px" data-ed-act="add-door-cost" data-i="${i}">＋ 材料</button>
      <div class="ed-note-row" style="margin:8px 0 0"><span>通行提示 · 玩家尝试走过这扇门时弹出（可换行，留空不弹）</span>
        ${textareaHtml(`tile.doors.${i}.message`, d.message, 'placeholder="例如：石门上刻着一行被雾磨淡的字…"')}
      </div>
    </div>`).join('');
  return `${banner}<h3>格子 ${esc(t.id)} <span class="ed-hint">${t.name ? esc(clip(t.name.trim(), 12)) + ' · ' : ''}${esc(prototypeName(t))}</span></h3>
    <label class="ed-f"><span>内部名称</span>${inputHtml('tile.name', t.name, 'optional', 'placeholder="只给编排者看"')}</label>
    <div class="ed-note-row"><span>备注 · 记录这个格子的用途（不会显示给玩家）</span>
      ${textareaHtml('tile.note', t.note, 'placeholder="例如：外圈第一个资源点，用来教会玩家搜集…"')}
    </div>
    <label class="ed-f"><span>公开地名</span>${inputHtml('tile.label',t.label,'optional')}</label>
    <label class="ed-f" title="仅本趟亲临过的目标显示。建议九字内。"><span>选路短签</span>${inputHtml('tile.waymark',t.waymark,'optional')}</label>
    <div class="ed-note-row"><span>路条 · 玩家到达时显示</span>${textareaHtml('tile.sign',t.sign)}</div>
    <div class="ed-hint">可见地标 <button class="ed-btn" data-ed-act="add-lead" ${m.tiles.length<2?'disabled':''}>＋ 目标</button></div>
    ${notes}
    <label class="ed-f"><span>列 col</span>${inputHtml('tile.col', t.col, 'number')}</label>
    <label class="ed-f"><span>行 row</span>${inputHtml('tile.row', t.row, 'number')}</label>
    <label class="ed-f"><span>圈层 ring</span>${inputHtml('tile.ring', t.ring, 'number')}</label>
    <label class="ed-f"><span>类型 kind</span>${selectHtml('tile.kind', t.kind, TILE_KINDS, 'text', KIND_LABEL)}</label>
    <label class="ed-f"><span>随机组</span>${inputHtml('tile.shuffleGroup',t.shuffleGroup,'text','placeholder="留空固定"')}</label>
    ${t.shuffleGroup?`<label class="ed-f"><span>内容出现率 %</span>${inputHtml('tile.spawnChance',t.spawnChance??100,'number','min="0" max="100"')}</label>
      <div class="ed-hint">画布显示配置原型。出发时同区同组交换内容，同区同级的随机箱还会互换掉落库。道路、地名、门和消耗留在原地。角色到达才揭晓。</div>`:''}
    ${t.kind==='enemy'?`<label class="ed-f"><span>备选敌人</span>${inputHtml('tile.enemyVariants',t.enemyVariants,'idlist','placeholder="同区敌人 ID，逗号分隔"')}</label>
      <div class="ed-hint">备选与下方引用的敌人等概率出现，沿用本份战胜奖励。</div>`:''}
    <label class="ed-f"><span>地块样式</span>${assetSelectHtml('tile.art', t.art, 'tiles', '（按地图与格子编号选桃源格）')}</label>
    <div class="ed-art-preview-row">${assetPreviewHtml(tilePath(state.config,m.id,t.id,t.art),'ed-art-preview tile')}</div>
    <div class="ed-hint">格面 640×396 · 中心 (320, 176)。未探索时只露中性纹样。</div>
    <label class="ed-f"><span>移动消耗</span>${inputHtml('tile.moveCost', t.moveCost, 'number')}</label>
    <label class="ed-f" title="仅编辑器标记：把只有一个相邻格的端点画成紫色虚线，不影响通行（所有连线都双向可走）"><span>支线端点</span>${inputHtml('tile.pocket', t.pocket, 'bool')}</label>
    ${refs.length ? `<label class="ed-f"><span>引用 refId</span>${selectHtml('tile.refId', t.refId || '', [''].concat(refs), 'optional')}</label>` : ''}
    ${t.kind==='event'?`<label class="ed-f"><span>随机事件池</span>
      ${selectHtml('tile.eventPoolId',t.eventPoolId,['',...encounters.map(x=>x.id)],'optional',Object.fromEntries(encounters.map(x=>[x.id,x.name+' · '+x.id])))}</label>`:''}
    ${['enemy','ghost','gate'].includes(t.kind)?`<label class="ed-f"><span>固定奖励</span>${inputHtml('tile.rewards',t.rewards,'idlist')}</label>
      <div class="ed-hint">获胜后每条独立抽取一次 <button class="ed-btn" data-ed-act="add-reward">＋ 奖池</button></div>
      ${rewards}`:''}
    <div style="margin-top:10px;color:var(--ed-dim);font-size:11px">搜集配置 · 当地原款最高 ${chestCap(state.config.rings[t.ring],t.ring)} 阶</div>
    <label class="ed-f"><span>宝箱等级</span>${selectHtml('tile.chestTier',t.chestTier??defaultTier(t.ring),Object.keys(chestTiers),'text',
      Object.fromEntries(Object.entries(chestTiers).map(([id,d])=>[id,d.name+' · '+d.dice+' 骰'])))}</label>
    <label class="ed-f"><span>每箱最多抽取次数</span>${inputHtml('tile.lootMax', t.lootMax ?? 0, 'number', 'style="width:70px"')}</label>
    <div class="ed-hint" style="margin:2px 0 6px;line-height:1.5">进图按顺序判定各库是否出现和抽取次数。「本库上限」留空会占满剩余额度。<br>投完骰子后才在地区上限内抽物品，全箱共用最终品质。低级箱就地翻找，中高级箱播放特写。</div>
    <div style="color:var(--ed-dim);font-size:11px">道具库引用（按顺序）<button class="ed-btn" style="margin-left:6px;padding:3px 8px" data-ed-act="add-loot-roll">＋ 库</button></div>
    ${rollRows || '<div class="ed-hint">此配置未提供宝箱</div>'}
    <div class="ed-hint" style="margin:6px 0;line-height:1.5">关掉「是否刷新」后，实际开过箱才会永久耗用该库。可在全局页配置命中品质和地区上限。</div>
    <div style="margin-top:12px;color:var(--ed-dim);font-size:11px">连线（点 chip 断开，或点画布上的连线后按 Delete）</div>
    <div class="ed-chips">${chips || '<span class="ed-hint">无 · 点格子右上角 ＋ 再点目标格来连线</span>'}</div>
    <div style="margin-top:12px;color:var(--ed-dim);font-size:11px">
      门（位于本格、连向某个相邻格）<button class="ed-btn" style="margin-left:6px;padding:3px 8px" data-ed-act="add-door" ${t.links.length ? '' : 'disabled'}>＋ 门</button>
    </div>
    <div class="ed-hint" style="margin:4px 0;line-height:1.5">未开启的门挡住整条连接；普通门两侧都看得见，暗门只有本格被探索过之后才显现。<br>投过移动骰后选被门挡住的方向，就会弹出门上配的「通行提示」。</div>
    <div class="ed-doors">${doorRows || '<span class="ed-hint">无</span>'}</div>`;
}

/** 拖拽一组格子：预览位移，松手时整组按同一网格步长吸附回 col / row */
export function previewDrag(ids: string[], dx: number, dy: number): void {
  for (const id of ids) {
    const g = document.querySelector(`#ed-map-svg .ed-node[data-tile="${id}"]`);
    const t = tile(id);
    if (g && t) g.setAttribute('transform', `translate(${px(t) + dx},${py(t) + dy})`);
  }
}
export function finishDrag(ids: string[], dx: number, dy: number): void {
  const dl = Math.round(dx / CW), dc = Math.round(dy / CH);
  if (!dl && !dc) { touch(); return; }   // 预览动过，重绘回原位
  const b = state.config.layout.board;
  let maxCol = -1, maxRow = -1;
  for (const id of ids) {
    const t = tile(id);
    if (!t) continue;
    t.col = Math.max(0, t.col + dl);
    t.row = Math.max(0, t.row + dc);
    maxCol = Math.max(maxCol, t.col);
    maxRow = Math.max(maxRow, t.row);
  }
  // 拖到最靠下的一行下面：追加新行（不是插入，其他格子不顺移），并扩张画布计数
  if (maxRow >= b.rowCount) b.rowCount = maxRow + 1;
  if (maxCol >= b.cols) b.cols = maxCol + 1;
  touch();
}

/** 画布 / 工具条 / 属性面板的点击 */
export function handleMapClick(act: string, ds: DOMStringMap): boolean {
  const m = map();
  if (act === 'new-map') {
    const id = newId('map', state.config.maps.map(x => x.id));
    state.config.maps.push({ id, name: `新地图 ${id}`, startTileId: 'a0', spawnByRing: { 0: 'a0', 1: 'a0', 2: 'a0' }, tiles: [
      { id: 'a0', col: 0, row: 1, ring: 0, kind: 'start', links: [], moveCost: 1, lootRolls: [], lootMax: 0 },
    ] });
    state.mapId = id; state.selectedTileId = 'a0';
  } else if(act==='toggle-forge'){
    if(m.forgeCosts)delete m.forgeCosts;
    else {
      m.useStock=true;
      const sample=state.config.maps.find(o=>o.forgeCosts?.length===3)?.forgeCosts;
      m.forgeCosts=[0,1,2].map(i=>({...sample?.[i]||{cost:1,count:1}}));
    }
  } else if (act === 'use-map') {
    state.config.meta.activeMapId = m.id;
  } else if (act === 'del-map') {
    if (state.config.maps.length <= 1) return true;
    state.config.maps = state.config.maps.filter(x => x.id !== m.id);
    state.mapId = state.config.maps[0].id;
    if (state.config.meta.activeMapId === m.id) state.config.meta.activeMapId = state.mapId;
    state.selectedTileId = '';
  } else if (act === 'insert-row' || act === 'insert-col') {
    const axis = act === 'insert-row' ? 'row' : 'col';
    const el = document.getElementById(`ed-insert-${axis}-at`) as HTMLSelectElement | null;
    insertGridLine(axis, Number(ds.at ?? el?.value ?? 0));
  } else if (act === 'add-tile') {
    const from = selected();
    const rows = state.config.layout.board.rowCount;
    const maxCol = Math.max(0, ...m.tiles.map(t => t.col));
    let col = from ? from.col + 1 : maxCol + 1;
    const prefer = from ? from.row : 1;
    let row = -1;
    // 找一个 (col, row) 空位，避免新格子与已有格子重叠；位置只是就近摆放，不代表推进方向
    for (let cc = col; cc < col + 5 && row < 0; cc++) {
      const used = new Set(m.tiles.filter(t => t.col === cc).map(t => t.row));
      for (let d = 0; d < rows; d++) {
        const c = (prefer + d) % rows;
        if (!used.has(c)) { col = cc; row = c; break; }
      }
    }
    if (row < 0) { col = maxCol + 2; row = 0; }
    const id = newId('t', m.tiles.map(t => t.id));
    const ring = from ? from.ring : (m.tiles.find(t => t.col === col)?.ring ?? 0);
    const t: any = { id, col, row, ring, kind: 'empty', links: from ? [from.id] : [], moveCost: 1, lootRolls: [], lootMax: 0 };
    if (from) from.links.push(id);
    m.tiles.push(t);
    setSelection([id]);
  } else if (act === 'del-tile') {
    const t = selected();
    if (!t) return true;
    m.tiles = m.tiles.filter(x => x.id !== t.id);
    if(m.landmarks)m.landmarks=m.landmarks.filter(h=>h.from!==t.id&&h.to!==t.id);
    for(const h of m.landmarks||[])if(h.returnPath?.includes(t.id))delete h.returnPath;
    for (const x of m.tiles) {
      x.links = x.links.filter(id => id !== t.id);
      x.doors = (x.doors || []).filter(d => d.to !== t.id);
    }
    for (const r of Object.keys(m.spawnByRing)) if (m.spawnByRing[r] === t.id) m.spawnByRing[r] = m.tiles[0]?.id || '';
    setSelection([]); state.linkFrom = ''; state.selectedLink = '';
  } else if (act === 'start-link') {
    // 纯 UI 状态：等「点第二个格子」，局部刷新即可
    state.linkFrom = ds.from || '';
    state.selectedLink = '';
    notifyPropsOnly();
    return true;
  } else if (act === 'select-link') {
    selectLink(ds.link || '');
    return true;
  } else if (act === 'del-link') {
    deleteLink(state.selectedLink);
    state.selectedLink = '';
  } else if (act === 'unlink') {
    const t = selected(); const id = ds.id!;
    if (!t) return true;
    t.links = t.links.filter(x => x !== id);
    const o = tile(id); if (o) o.links = o.links.filter(x => x !== t.id);
    removeDoorsForLink(m.tiles, t.id, id);
    state.selectedLink = '';
  } else if (act === 'add-door') {
    const t = selected();
    if (!t) return true;
    t.doors = t.doors || [];
    const to = t.links.find(id => !t.doors!.some(d => d.to === id));
    if (!to) return true;
    const mat = state.config.items.find(i => i.kind === 'material');
    t.doors.push({ to, kind: 'normal', cost: mat ? [{ id: mat.id, count: 1 }] : [], message: '' });
  } else if (act === 'del-door') {
    selected()?.doors?.splice(Number(ds.i), 1);
  } else if (act === 'add-door-cost') {
    const d = selected()?.doors?.[Number(ds.i)];
    if (!d) return true;
    d.cost = d.cost || [];
    const mat = state.config.items.find(i => i.kind === 'material');
    d.cost.push({ id: mat?.id || '', count: 1 });
  } else if (act === 'del-door-cost') {
    const d = selected()?.doors?.[Number(ds.i)];
    if (!d) return true;
    d.cost.splice(Number(ds.j), 1);
  } else if (act==='add-reward') {
    const t=selected();if(!t)return true;
    (t.rewardRolls||=[]).push({poolId:state.config.lootPools[0]?.id||'',chance:100,refresh:true,max:1});
  } else if (act==='del-reward') {
    selected()?.rewardRolls?.splice(Number(ds.i),1);
  } else if (act==='add-lead') {
    const t=selected();if(!t)return true;
    const other=m.tiles.find(x=>Math.abs(t.col-x.col)+Math.abs(t.row-x.row)===1&&!t.links.includes(x.id))||m.tiles.find(x=>x!==t);
    if(other)(m.landmarks||=[]).push({from:t.id,to:other.id,kind:'gap',hint:'沿别的路绕过去看看。'});
  } else if (act==='del-lead') {
    m.landmarks?.splice(Number(ds.i),1);
  } else if (act === 'add-loot-roll') {
    const t = selected();
    if (!t) return true;
    if (!Array.isArray(t.lootRolls)) t.lootRolls = [];
    t.lootRolls.push({ poolId: state.config.lootPools[0]?.id || '', chance: 100, refresh: true });
    if (!(t.lootMax > 0)) t.lootMax = 1;
  } else if (act === 'del-loot-roll') {
    const t = selected();
    if (!t) return true;
    t.lootRolls?.splice(Number(ds.i), 1);
  } else return false;
  touch();
  return true;
}

/** 点画布节点：连线起点已定则完成连线，否则单选 / Shift 加减多选 */
export function handleNodeClick(id: string, additive = false): void {
  if (state.linkFrom) {
    if (id === state.linkFrom) { state.linkFrom = ''; notifyPropsOnly(); return; }
    const a = tile(state.linkFrom), b = tile(id);
    if (a && b && !a.links.includes(b.id)) { a.links.push(b.id); b.links.push(a.id); }
    state.linkFrom = '';
    setSelection([id]);
    touch();
    return;
  }
  state.selectedLink = '';
  if (additive) {
    const ids = selectionIds();
    setSelection(ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]);
  } else {
    setSelection([id]);
  }
  notifyPropsOnly();
}

/** 选中一条连线（与格子选中互斥） */
export function selectLink(key: string): void {
  state.selectedLink = key;
  state.linkFrom = '';
  setSelection([]);
  notifyPropsOnly();
}
/** Delete 键删掉当前选中的连线，返回是否处理了 */
export function deleteSelectedLink(): boolean {
  if (!state.selectedLink) return false;
  deleteLink(state.selectedLink);
  state.selectedLink = '';
  touch();
  return true;
}
/** Esc：退出连线起点 / 取消连线选中，保留格子选中 */
export function cancelLink(): void {
  if (!state.linkFrom && !state.selectedLink) return;
  state.linkFrom = ''; state.selectedLink = '';
  notifyPropsOnly();
}
/** 点画布空白：清掉框选、连线选中、连线起点 */
export function clearCanvasSelection(): void {
  setSelection([]);
  state.linkFrom = ''; state.selectedLink = '';
  notifyPropsOnly();
}

/** 全局搜索跳转地图格子：把该节点滚到画布视野中间 */
export function focusTile(id: string): void {
  const box = document.getElementById('ed-canvas-box');
  if (!box) return;
  const node = [...document.querySelectorAll<SVGGElement>('.ed-node')].find(n => n.dataset.tile === id);
  if (!node) return;
  const r = node.getBoundingClientRect(), b = box.getBoundingClientRect();
  box.scrollLeft += r.left - b.left - b.width / 2 + r.width / 2;
  box.scrollTop += r.top - b.top - b.height / 2 + r.height / 2;
  onCanvasScroll(box.scrollLeft, box.scrollTop);
}

export function notifyPropsOnly(): void {
  const p = document.getElementById('ed-props');
  const svg = document.getElementById('ed-map-svg');
  if (p) p.innerHTML = renderProps();
  const tip = document.getElementById('ed-link-tip');
  if (tip) tip.textContent = linkTipText();
  if (svg) {
    const ids = new Set(selectionIds());
    svg.classList.toggle('multi', ids.size > 1);
    svg.classList.toggle('linking', !!state.linkFrom);
    svg.querySelectorAll('.ed-node').forEach(n => n.classList.toggle('sel', ids.has((n as HTMLElement).dataset.tile || '')));
    svg.querySelectorAll('.ed-link-group').forEach(g =>
      g.classList.toggle('sel', (g as HTMLElement).dataset.link === state.selectedLink));
  }
}
