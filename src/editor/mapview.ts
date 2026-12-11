import { state, touch, map, tile, selected, newId } from './store';
import {
  TILE_KINDS, KIND_LABEL, KIND_COLOR, refOptions, itemOptions,
} from './schema';
import { esc, inputHtml, selectHtml } from './fields';

const CW = 118, CH = 84, PX = 48, PY = 42, NW = 100, NH = 60;
const px = (t: { layer: number }) => PX + t.layer * CW;
const py = (t: { lane: number }) => PY + t.lane * CH;

export function renderMapPage(): string {
  const m = map();
  const opts = state.config.maps.map(x =>
    `<option value="${esc(x.id)}" ${x.id === m.id ? 'selected' : ''}>${esc(x.name)} (${x.tiles.length} 格)</option>`).join('');
  return `<div class="ed-h">地图</div>
    <div class="ed-sub">固定关卡编排：点格子编辑右侧属性，拖格子改层 / 车道，「连线」模式下点两个格子连或断。下方节奏视图用来读难度曲线。</div>
    <div class="ed-toolbar">
      <select id="ed-map-select" style="min-width:180px">${opts}</select>
      <button class="ed-btn" data-ed-act="new-map">＋ 新地图</button>
      <button class="ed-btn" data-ed-act="use-map">设为启用</button>
      <button class="ed-btn danger" data-ed-act="del-map">删除地图</button>
      <span style="width:12px"></span>
      <button class="ed-btn primary" data-ed-act="add-tile">＋ 格子</button>
      <button class="ed-btn ${state.linkMode ? 'active' : ''}" data-ed-act="link-mode">${state.linkMode ? (state.linkFrom ? `连线：已选 ${state.linkFrom}…` : '连线：点第一个格子') : '连线模式'}</button>
      <button class="ed-btn danger" data-ed-act="del-tile" ${state.selectedTileId ? '' : 'disabled'}>删除格子</button>
      <span class="spacer"></span>
      <span class="ed-hint">启用地图：<b style="color:var(--ed-accent)">${esc(state.config.meta.activeMapId)}</b></span>
    </div>
    <div class="ed-map-layout">
      <div class="ed-canvas-box" id="ed-canvas-box">${renderMapSvg()}</div>
      <div class="ed-props" id="ed-props">${renderProps()}</div>
    </div>
    <div class="ed-card" style="margin-top:14px">
      <h3>按层节奏视图 <span class="ed-hint">· 一眼看出每层的遭遇密度、掉落量与累计威胁</span></h3>
      ${renderPace()}
    </div>`;
}

export function renderMapSvg(): string {
  const m = map();
  const tiles = m.tiles;
  const maxL = Math.max(0, ...tiles.map(t => t.layer));
  const maxC = Math.max(0, ...tiles.map(t => t.lane), state.config.layout.board.laneCount - 1);
  const W = PX * 2 + (maxL + 1) * CW, H = PY * 2 + (maxC + 1) * CH;
  const grid: string[] = [];
  for (let l = 0; l <= maxL + 1; l++) {
    grid.push(`<line class="ed-grid" x1="${PX + l * CW - CW / 2}" y1="0" x2="${PX + l * CW - CW / 2}" y2="${H}" />`);
    if (l <= maxL) grid.push(`<text class="ed-axis" x="${PX + l * CW + 40}" y="22" text-anchor="middle">L${l}</text>`);
  }
  for (let c = 0; c <= maxC; c++) grid.push(`<text class="ed-axis" x="18" y="${PY + c * CH + 34}" text-anchor="middle">${c}</text>`);
  const byId = new Map(tiles.map(t => [t.id, t]));
  const links: string[] = [];
  for (const t of tiles) for (const id of t.links || []) {
    if (t.id > id || !byId.has(id)) continue;
    const o = byId.get(id)!;
    const pocket = t.pocket || o.pocket;
    links.push(`<line class="ed-link ${pocket ? 'pocket' : ''}" x1="${px(t) + NW / 2}" y1="${py(t) + NH / 2}" x2="${px(o) + NW / 2}" y2="${py(o) + NH / 2}" />`);
  }
  const nodes = tiles.map(t => {
    const sel = t.id === state.selectedTileId;
    const isFrom = t.id === state.linkFrom;
    const label = KIND_LABEL[t.kind] || t.kind;
    const sub = t.refId || (t.loot?.length ? `掉落 ${t.loot.length}` : '');
    return `<g class="ed-node ${sel ? 'sel' : ''}" data-tile="${esc(t.id)}" transform="translate(${px(t)},${py(t)})">
      <rect width="${NW}" height="${NH}" rx="8" fill="${KIND_COLOR[t.kind] || '#2c4350'}"
        stroke="${isFrom ? '#f0b560' : sel ? '#fff' : '#3d5a6d'}" />
      <text x="8" y="21">${esc(t.id)}${t.pocket ? ' ·侧' : ''}</text>
      <text class="sub" x="8" y="38">${esc(label)}</text>
      <text class="sub" x="8" y="52" style="fill:#c4d6e0">${esc(sub)}</text>
      <text x="${NW - 8}" y="21" text-anchor="end" style="fill:#b7cbd6">${t.moveCost}</text>
    </g>`;
  }).join('');
  return `<svg id="ed-map-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    ${grid.join('')}${links.join('')}${nodes}</svg>`;
}

export function renderProps(): string {
  const t = selected();
  const m = map();
  if (!t) return `<h3>格子属性</h3><div class="none">在左侧画布点一个格子。<br /><br />地图名称与落点：<div style="margin-top:10px">
    <label class="ed-f"><span>地图名称</span>${inputHtml('map.name', m.name, 'text')}</label>
    <label class="ed-f"><span>起点</span>${selectHtml('map.startTileId', m.startTileId, m.tiles.map(x => x.id))}</label>
    ${[0, 1, 2].map(r => `<label class="ed-f"><span>圈层 ${r} 落点</span>${selectHtml(`map.spawnByRing.${r}`, m.spawnByRing?.[r] || '', m.tiles.map(x => x.id), 'optional')}</label>`).join('')}
    </div></div>`;
  const refs = refOptions(state.config, t.kind);
  const lootRows = (t.loot || []).map((l, i) => `<div class="ed-loot-row">
      ${selectHtml(`tile.loot.${i}.id`, l.id, itemOptions(state.config))}
      ${inputHtml(`tile.loot.${i}.need`, l.need, 'number', 'style="width:56px"')}
      <button class="ed-x" data-ed-act="del-loot" data-i="${i}">✕</button></div>`).join('');
  const chips = (t.links || []).map(id => `<span class="ed-chip" data-ed-act="unlink" data-id="${esc(id)}" title="点一下断开连线">${esc(id)} ✕</span>`).join('');
  return `<h3>格子 ${esc(t.id)} <span class="ed-hint">${KIND_LABEL[t.kind]}</span></h3>
    <label class="ed-f"><span>层 layer</span>${inputHtml('tile.layer', t.layer, 'number')}</label>
    <label class="ed-f"><span>车道 lane</span>${inputHtml('tile.lane', t.lane, 'number')}</label>
    <label class="ed-f"><span>圈层 ring</span>${inputHtml('tile.ring', t.ring, 'number')}</label>
    <label class="ed-f"><span>类型 kind</span>${selectHtml('tile.kind', t.kind, TILE_KINDS, 'text', KIND_LABEL)}</label>
    <label class="ed-f"><span>移动消耗</span>${inputHtml('tile.moveCost', t.moveCost, 'number')}</label>
    <label class="ed-f"><span>侧枝死路</span>${inputHtml('tile.pocket', t.pocket, 'bool')}</label>
    ${refs.length ? `<label class="ed-f"><span>引用 refId</span>${selectHtml('tile.refId', t.refId || '', [''].concat(refs), 'optional')}</label>` : ''}
    <label class="ed-f"><span>战斗奖励</span>${inputHtml('tile.rewards', t.rewards, 'idlist')}</label>
    <div style="margin-top:10px;color:var(--ed-dim);font-size:11px">固定掉落（need = 需要的累计搜集进度）</div>
    ${lootRows || '<div class="ed-hint">无</div>'}
    <button class="ed-btn" style="margin-top:6px;padding:3px 8px" data-ed-act="add-loot">＋ 掉落</button>
    <div style="margin-top:12px;color:var(--ed-dim);font-size:11px">连线（点 chip 断开）</div>
    <div class="ed-chips">${chips || '<span class="ed-hint">无 · 用上方「连线模式」连接</span>'}</div>`;
}

/** 节奏视图：按层统计，威胁 = 敌人 / Boss 的 hp+attack×2、心魔的 hpCap+attackCap×2 */
export function renderPace(): string {
  const m = map();
  const byLayer = new Map<number, typeof m.tiles>();
  for (const t of m.tiles) {
    if (!byLayer.has(t.layer)) byLayer.set(t.layer, []);
    byLayer.get(t.layer)!.push(t);
  }
  const layers = [...byLayer.keys()].sort((a, b) => a - b);
  const rows = layers.map(l => {
    const ts = byLayer.get(l)!;
    const enemy = ts.filter(t => t.kind === 'enemy').length;
    const ghost = ts.filter(t => t.kind === 'ghost').length;
    const event = ts.filter(t => t.kind === 'event').length;
    const gate = ts.filter(t => t.kind === 'gate').length;
    const extract = ts.filter(t => t.kind === 'extract').length;
    const loot = ts.reduce((s, t) => s + (t.loot || []).length, 0);
    let threat = 0;
    for (const t of ts) {
      if (t.kind === 'enemy' || t.kind === 'gate') {
        const e = state.config.enemies.find(x => x.id === t.refId);
        if (e) threat += e.hp + e.attack * 2;
      } else if (t.kind === 'ghost') {
        const g = state.config.ghosts.find(x => x.id === t.refId);
        if (g) threat += g.hpCap + g.attackCap * 2;
      }
    }
    return { l, ts, enemy, ghost, event, gate, extract, loot, threat };
  });
  const maxThreat = Math.max(1, ...rows.map(r => r.threat));
  let cum = 0;
  const totalThreat = rows.reduce((s, r) => s + r.threat, 0);
  const body = rows.map(r => {
    cum += r.threat;
    return `<tr>
      <td><b>L${r.l}</b></td>
      <td class="num">${r.ts[0]?.ring ?? ''}</td>
      <td class="num">${r.ts.length}</td>
      <td class="num">${r.enemy || '·'}</td>
      <td class="num">${r.ghost || '·'}</td>
      <td class="num">${r.event || '·'}</td>
      <td class="num">${r.gate ? '⬡' : '·'} ${r.extract ? '<span class="mark">▲</span>' : ''}</td>
      <td class="num">${r.loot}</td>
      <td class="num">${r.threat}</td>
      <td><div class="bar" title="累计威胁 ${cum}"><i style="width:${Math.round(cum / Math.max(1, totalThreat) * 100)}%"></i></div></td>
      <td class="num">${cum}</td>
    </tr>`;
  }).join('');
  return `<table class="ed-pace"><thead><tr>
    <th>层</th><th>圈</th><th>格</th><th>敌</th><th>心魔</th><th>事件</th><th>门/撤离</th><th>掉落</th><th>威胁</th><th>累计曲线</th><th>累计</th>
    </tr></thead><tbody>${body}</tbody></table>
    <div class="ed-hint" style="margin-top:8px">共 ${m.tiles.length} 格 · 掉落 ${m.tiles.reduce((s, t) => s + (t.loot || []).length, 0)} 件 · 总威胁 ${totalThreat}。威胁只作编排参考，不等于实际战斗难度（圈层倍率与配装会影响）。</div>`;
}

/** 拖拽：预览位移，松手时按网格吸附回 layer / lane */
export function previewDrag(id: string, dx: number, dy: number): void {
  const g = document.querySelector(`#ed-map-svg [data-tile="${id}"]`);
  const t = tile(id);
  if (g && t) g.setAttribute('transform', `translate(${px(t) + dx},${py(t) + dy})`);
}
export function finishDrag(id: string, dx: number, dy: number): void {
  const t = tile(id);
  if (!t) return;
  const lanes = state.config.layout.board.laneCount;
  t.layer = Math.max(0, t.layer + Math.round(dx / CW));
  t.lane = Math.max(0, Math.min(lanes - 1, t.lane + Math.round(dy / CH)));
  touch();
}

/** 画布 / 工具条 / 属性面板的点击 */
export function handleMapClick(act: string, ds: DOMStringMap): boolean {
  const m = map();
  if (act === 'new-map') {
    const id = newId('map', state.config.maps.map(x => x.id));
    state.config.maps.push({ id, name: `新地图 ${id}`, startTileId: 'a0', spawnByRing: { 0: 'a0', 1: 'a0', 2: 'a0' }, tiles: [
      { id: 'a0', layer: 0, lane: 1, ring: 0, kind: 'start', links: [], moveCost: 1, loot: [] },
    ] });
    state.mapId = id; state.selectedTileId = 'a0';
  } else if (act === 'use-map') {
    state.config.meta.activeMapId = m.id;
  } else if (act === 'del-map') {
    if (state.config.maps.length <= 1) return true;
    state.config.maps = state.config.maps.filter(x => x.id !== m.id);
    state.mapId = state.config.maps[0].id;
    if (state.config.meta.activeMapId === m.id) state.config.meta.activeMapId = state.mapId;
    state.selectedTileId = '';
  } else if (act === 'add-tile') {
    const from = selected();
    const lanes = state.config.layout.board.laneCount;
    const maxLayer = Math.max(0, ...m.tiles.map(t => t.layer));
    let layer = from ? from.layer + 1 : maxLayer + 1;
    const prefer = from ? from.lane : 1;
    let lane = -1;
    // 找一个 (layer, lane) 空位，避免新格子与已有格子重叠
    for (let ll = layer; ll < layer + 5 && lane < 0; ll++) {
      const used = new Set(m.tiles.filter(t => t.layer === ll).map(t => t.lane));
      for (let d = 0; d < lanes; d++) {
        const c = (prefer + d) % lanes;
        if (!used.has(c)) { layer = ll; lane = c; break; }
      }
    }
    if (lane < 0) { layer = maxLayer + 2; lane = 0; }
    const id = newId('t', m.tiles.map(t => t.id));
    const ring = from ? from.ring : (m.tiles.find(t => t.layer === layer)?.ring ?? 0);
    const t: any = { id, layer, lane, ring, kind: 'empty', links: from ? [from.id] : [], moveCost: 1, loot: [] };
    if (from) from.links.push(id);
    m.tiles.push(t);
    state.selectedTileId = id;
  } else if (act === 'del-tile') {
    const t = selected();
    if (!t) return true;
    m.tiles = m.tiles.filter(x => x.id !== t.id);
    for (const x of m.tiles) x.links = x.links.filter(id => id !== t.id);
    for (const r of Object.keys(m.spawnByRing)) if (m.spawnByRing[r] === t.id) m.spawnByRing[r] = m.tiles[0]?.id || '';
    state.selectedTileId = ''; state.linkFrom = '';
  } else if (act === 'link-mode') {
    state.linkMode = !state.linkMode; state.linkFrom = '';
  } else if (act === 'unlink') {
    const t = selected(); const id = ds.id!;
    if (!t) return true;
    t.links = t.links.filter(x => x !== id);
    const o = tile(id); if (o) o.links = o.links.filter(x => x !== t.id);
  } else if (act === 'add-loot') {
    const t = selected();
    if (!t) return true;
    t.loot.push({ id: state.config.items[0]?.id || '', need: 2 });
  } else if (act === 'del-loot') {
    const t = selected();
    if (!t) return true;
    t.loot.splice(Number(ds.i), 1);
  } else return false;
  touch();
  return true;
}

/** 点画布节点：连线模式或选中 */
export function handleNodeClick(id: string): void {
  if (state.linkMode) {
    if (!state.linkFrom) { state.linkFrom = id; state.selectedTileId = id; touch(); return; }
    const a = tile(state.linkFrom), b = tile(id);
    if (a && b && a.id !== b.id) {
      if (a.links.includes(b.id)) {
        a.links = a.links.filter(x => x !== b.id);
        b.links = b.links.filter(x => x !== a.id);
      } else { a.links.push(b.id); b.links.push(a.id); }
    }
    state.linkFrom = '';
    state.selectedTileId = id;
    touch();
    return;
  }
  state.selectedTileId = id;
  notifyPropsOnly();
}
function notifyPropsOnly(): void {
  const p = document.getElementById('ed-props');
  const svg = document.getElementById('ed-map-svg');
  if (p) p.innerHTML = renderProps();
  if (svg) {
    svg.querySelectorAll('.ed-node').forEach(n => n.classList.toggle('sel', (n as HTMLElement).dataset.tile === state.selectedTileId));
  }
}
