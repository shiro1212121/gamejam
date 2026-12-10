import { AFFIX_MAP, BOARD, ITEM_MAP, RINGS, VIEW } from './config';
import { G } from './state';
import { boardBounds, curTile, entryCost, moveOptions, ringOfLayer } from './board';
import type { BoardTile, EquipSlot, TileKind } from './types';

/** 相机：只拍到角色格与相邻一格；移动跟随，待机可拖动 */
export const view = {
  scale: 1, camX: 0, camY: 0, w: 0, h: 0,
  free: false, ready: false,
};

let world: HTMLCanvasElement, wctx: CanvasRenderingContext2D;
let mini: HTMLCanvasElement, mctx: CanvasRenderingContext2D;
let cssW = 0, cssH = 0, miniW = 0, miniH = 0;

const anim = { x: 0, y: 0, ready: false };
let lastOffscreen = false;

const NODE_ICON: Record<TileKind, string> = {
  start: '起', empty: '·', enemy: '✕', ghost: '◈', event: '?', gate: '⬡', extract: '▲',
};
const NODE_COLOR: Record<TileKind, string> = {
  start: '#7f9aab', empty: '#54707f', enemy: '#ff7a72', ghost: '#b79bff',
  event: '#57d9c8', gate: '#ff9b6b', extract: '#8fe08a',
};
const NODE_LABEL: Record<TileKind, string> = {
  start: '起点', empty: '空地', enemy: '敌人', ghost: '对手', event: '事件', gate: 'Boss 门', extract: '撤离点',
};

function fit(c: HTMLCanvasElement, ctx: CanvasRenderingContext2D, w: number, h: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.max(1, Math.round(w * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

export function initRender(): void {
  world = document.getElementById('world') as HTMLCanvasElement;
  mini = document.getElementById('minimap') as HTMLCanvasElement;
  wctx = world.getContext('2d')!;
  mctx = mini.getContext('2d')!;
  window.addEventListener('resize', resizeAll);
  bindCamera();
  resizeAll();
}

export function resizeAll(): void {
  const stage = document.getElementById('stage')!;
  cssW = stage.clientWidth; cssH = stage.clientHeight;
  fit(world, wctx, cssW, cssH);
  miniW = mini.clientWidth || 272;
  miniH = Math.max(84, miniW * 0.34);
  fit(mini, mctx, miniW, miniH);
  computeView();
  renderWorld(); renderMinimap(); renderPaperdoll();
}

function computeView(): void {
  view.w = cssW; view.h = cssH;
  const raw = cssH / (VIEW.tiles * BOARD.layerGap);
  view.scale = Math.max(VIEW.minScale, Math.min(VIEW.maxScale, raw));
  if (!view.ready && G.run.active && G.run.board.length) {
    const t = curTile();
    view.camX = t.x; view.camY = t.y;
    view.ready = true;
  }
}

export function sx(wx: number): number { return (wx - view.camX) * view.scale + cssW / 2; }
export function sy(wy: number): number { return (wy - view.camY) * view.scale + cssH / 2; }

export function screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
  const r = world.getBoundingClientRect();
  return {
    x: (clientX - r.left - cssW / 2) / view.scale + view.camX,
    y: (clientY - r.top - cssH / 2) / view.scale + view.camY,
  };
}

function clampCamera(): void {
  if (!G.run.board.length) return;
  const b = boardBounds();
  const mx = cssW / 2 / view.scale;
  const my = cssH / 2 / view.scale;
  view.camX = Math.max(b.minX + mx * 0.15, Math.min(b.maxX - mx * 0.15, view.camX));
  view.camY = Math.max(b.minY + my * 0.15, Math.min(b.maxY - my * 0.15, view.camY));
}

// ---------------------------------------------------------------- 相机拖动 / 小地图导航
let dragging = false, dragMoved = false, suppressClick = false;
let startX = 0, startY = 0, startCamX = 0, startCamY = 0;
let miniTransform = { s: 1, ox: 0, oy: 0 };

/** main.ts 的 click 里先调它：拖动过就不算点击 */
export function consumeClickSuppressed(): boolean {
  const v = suppressClick;
  suppressClick = false;
  return v;
}

export function isCameraFree(): boolean { return view.free; }

/** 自身（角色中心）是否落在摄像机视野之外 —— 决定「回到自身」按钮出不出现 */
export function isPlayerOffscreen(): boolean {
  if (!G.run.active || !G.run.board.length) return false;
  const t = curTile();
  const px = sx(t.x), py = sy(t.y);
  return px < 0 || px > cssW || py < 0 || py > cssH;
}

export function focusPlayer(): void {
  view.free = false;
  anim.ready = false;
  if (G.run.active && G.run.board.length) {
    const t = curTile();
    view.camX = t.x; view.camY = t.y;
    anim.x = t.x; anim.y = t.y; anim.ready = true;
    view.ready = true;
  }
  computeView();
}

function bindCamera(): void {
  world.addEventListener('pointerdown', e => {
    if (!G.run.active) return;
    dragging = true; dragMoved = false; suppressClick = false;
    startX = e.clientX; startY = e.clientY;
    startCamX = view.camX; startCamY = view.camY;
    world.setPointerCapture(e.pointerId);
  });
  world.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (Math.hypot(dx, dy) > 5) dragMoved = true;
    if (!dragMoved) return;
    view.free = true;
    view.camX = startCamX - dx / view.scale;
    view.camY = startCamY - dy / view.scale;
    clampCamera();
  });
  const end = () => {
    if (dragMoved) suppressClick = true;
    dragging = false;
  };
  world.addEventListener('pointerup', end);
  world.addEventListener('pointercancel', end);

  // 小地图：拖动 / 点击直接把相机挪过去
  const moveMiniCam = (e: PointerEvent) => {
    const r = mini.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    view.camX = (px - miniTransform.ox) / miniTransform.s;
    view.camY = (py - miniTransform.oy) / miniTransform.s;
    view.free = true;
    clampCamera();
  };
  mini.addEventListener('pointerdown', e => {
    if (!G.run.active) return;
    moveMiniCam(e);
    mini.setPointerCapture(e.pointerId);
  });
  mini.addEventListener('pointermove', e => {
    if (e.buttons & 1) moveMiniCam(e);
  });
}

// ---------------------------------------------------------------- 角色
function equippedColors(): Record<EquipSlot, string | null> {
  const out: Record<EquipSlot, string | null> = { weapon: null, armor: null, head: null, trinket: null };
  if (!G.run.active) return out;
  for (const s of Object.keys(out) as EquipSlot[]) {
    const uid = G.run.equipped[s];
    const inst = uid ? G.run.bag.find(i => i.uid === uid) : null;
    if (inst) out[s] = ITEM_MAP[inst.defId]?.color || '#9fb0c0';
  }
  return out;
}

function affixColors(): string[] {
  return G.run.active
    ? G.run.affixes.map(id => AFFIX_MAP[id]?.color).filter(Boolean) as string[]
    : G.save.affixes.map(id => AFFIX_MAP[id]?.color).filter(Boolean) as string[];
}

/** 装备 / 词条分层绘制角色 */
export function drawCharacter(
  ctx: CanvasRenderingContext2D, px: number, py: number, size: number,
  colors: Record<EquipSlot, string | null>, auras: string[], ghost = false,
): void {
  const r = size / 2;
  ctx.save();
  ctx.translate(px, py);
  if (ghost) ctx.globalAlpha = 0.8;

  if (auras.length) {
    for (let i = 0; i < auras.length; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.16 + i * 0.1), 0, Math.PI * 2);
      ctx.strokeStyle = auras[i];
      ctx.lineWidth = 2;
      ctx.shadowColor = auras[i];
      ctx.shadowBlur = 12;
      ctx.globalAlpha = (ghost ? 0.5 : 0.7) / (1 + i * 0.5);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = ghost ? 0.8 : 1;
  }

  if (colors.armor) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.fillStyle = colors.armor;
    ctx.globalAlpha = ghost ? 0.5 : 0.9;
    ctx.fill();
    ctx.globalAlpha = ghost ? 0.8 : 1;
  }

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.fillStyle = ghost ? '#8aa6bd' : '#ddcbaa';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#0a141c';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -r * 0.5, r * 0.33, 0, Math.PI * 2);
  ctx.fillStyle = colors.head || (ghost ? '#6f8ba3' : '#e9dcc0');
  ctx.fill();
  ctx.strokeStyle = '#0a141c';
  ctx.stroke();

  if (colors.weapon) {
    ctx.save();
    ctx.rotate(-0.5);
    ctx.fillStyle = colors.weapon;
    ctx.fillRect(r * 0.55, -r * 0.16, r * 0.9, r * 0.3);
    ctx.strokeStyle = '#0a141c';
    ctx.strokeRect(r * 0.55, -r * 0.16, r * 0.9, r * 0.3);
    ctx.restore();
  }

  if (colors.trinket) {
    ctx.fillStyle = colors.trinket;
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * 2 * i) / 3 - 0.6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 世界
function drawBackdrop(): void {
  const ring = RINGS[G.run.active ? G.run.ring : 0];
  wctx.fillStyle = '#04070a';
  wctx.fillRect(0, 0, cssW, cssH);

  const g = wctx.createRadialGradient(cssW / 2, cssH / 2, 20, cssW / 2, cssH / 2, Math.max(cssW, cssH) * 0.75);
  g.addColorStop(0, `${ring.glow}14`);
  g.addColorStop(1, 'rgba(2,5,8,0)');
  wctx.fillStyle = g;
  wctx.fillRect(0, 0, cssW, cssH);

  // 淡淡的世界网格，强化「一格一格的大地块」
  if (!G.run.active) return;
  wctx.strokeStyle = 'rgba(120,170,190,.045)';
  wctx.lineWidth = 1;
  const gx = BOARD.layerGap * view.scale, gy = BOARD.laneGap * view.scale;
  const ox = sx(BOARD.originX) % gx, oy = sy(BOARD.originY) % gy;
  for (let x = ox - gx; x < cssW + gx; x += gx) {
    wctx.beginPath(); wctx.moveTo(x, 0); wctx.lineTo(x, cssH); wctx.stroke();
  }
  for (let y = oy - gy; y < cssH + gy; y += gy) {
    wctx.beginPath(); wctx.moveTo(0, y); wctx.lineTo(cssW, y); wctx.stroke();
  }
}

function drawLinks(): void {
  const r = G.run;
  for (const t of r.board) {
    for (const id of t.links) {
      if (id <= t.id) continue;
      const o = r.board[id];
      // 只有两端都驱散过雾，路才看得见
      if (!t.revealed || !o.revealed) continue;
      const px = sx(t.x), py = sy(t.y), qx = sx(o.x), qy = sy(o.y);
      if (Math.max(px, qx) < -80 || Math.min(px, qx) > cssW + 80) continue;
      if (Math.max(py, qy) < -80 || Math.min(py, qy) > cssH + 80) continue;
      wctx.strokeStyle = 'rgba(15,28,38,.95)';
      wctx.lineWidth = 13 * view.scale;
      wctx.beginPath(); wctx.moveTo(px, py); wctx.lineTo(qx, qy); wctx.stroke();
      wctx.strokeStyle = 'rgba(120,205,200,.4)';
      wctx.lineWidth = 2.4 * view.scale;
      wctx.beginPath(); wctx.moveTo(px, py); wctx.lineTo(qx, qy); wctx.stroke();
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawTile(t: BoardTile, isCur: boolean): void {
  const px = sx(t.x), py = sy(t.y);
  const S = BOARD.tileSize;
  wctx.save();
  wctx.translate(px, py);
  wctx.scale(view.scale, view.scale);

  // 离相机太远的「记忆」格子压暗
  const d = Math.max(Math.abs(t.x - view.camX) / BOARD.layerGap, Math.abs(t.y - view.camY) / BOARD.laneGap);
  if (d > 1.8) wctx.globalAlpha = 0.58;

  if (!t.revealed) {
    // 完全没驱散的雾：连「这里有个格子」都只是轮廓，不显示移动力、不显示内容
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 1100 + t.id * 0.7);
    roundRect(wctx, -S / 2, -S / 2, S, S, 14);
    wctx.fillStyle = 'rgba(9,17,24,.93)';
    wctx.fill();
    wctx.strokeStyle = `rgba(115,158,185,${0.26 + pulse * 0.16})`;
    wctx.lineWidth = 1.8;
    wctx.setLineDash([5, 7]);
    wctx.stroke();
    wctx.setLineDash([]);
    wctx.strokeStyle = `rgba(125,170,195,${0.07 + pulse * 0.07})`;
    wctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      wctx.beginPath();
      wctx.ellipse(0, -26 + i * 26, S * 0.3 - i * 12, 12, 0, 0, Math.PI * 2);
      wctx.stroke();
    }
    wctx.fillStyle = `rgba(135,178,202,${0.28 + pulse * 0.2})`;
    wctx.font = '600 46px "Segoe UI", sans-serif';
    wctx.textAlign = 'center'; wctx.textBaseline = 'middle';
    wctx.fillText('◌', 0, 0);
    wctx.restore();
    return;
  }

  // revealed = 知道这里有个格子、也知道进去要花几点移动力
  // visited  = 真正进去过，才知道里面是敌人 / 事件 / 战利品 / 撤离点
  const known = t.visited;
  const from = G.run.active && G.run.board.length ? curTile() : null;
  const isNeighbor = !!from && !isCur && from.links.includes(t.id);
  const ring = RINGS[t.ring];

  roundRect(wctx, -S / 2, -S / 2, S, S, 14);
  wctx.fillStyle = known ? (t.cleared ? '#101c25' : ring.color) : '#0c171d';
  wctx.fill();
  wctx.strokeStyle = known
    ? (t.cleared ? 'rgba(120,160,180,.32)' : NODE_COLOR[t.kind] + 'cc')
    : 'rgba(125,165,190,.34)';
  wctx.lineWidth = known && (t.kind === 'extract' || t.kind === 'gate') ? 2.6 : 1.8;
  wctx.stroke();

  // 内描边：让地块有厚度
  roundRect(wctx, -S / 2 + 5, -S / 2 + 5, S - 10, S - 10, 10);
  wctx.strokeStyle = 'rgba(255,255,255,.035)';
  wctx.lineWidth = 1;
  wctx.stroke();

  wctx.textAlign = 'center'; wctx.textBaseline = 'middle';

  if (known) {
    // 进去过：显示全部内容
    wctx.fillStyle = NODE_COLOR[t.kind];
    wctx.globalAlpha *= t.cleared ? 0.45 : 1;
    wctx.font = `bold ${t.kind === 'gate' ? 64 : 58}px "Segoe UI", sans-serif`;
    wctx.fillText(NODE_ICON[t.kind], 0, -18);
    wctx.globalAlpha /= t.cleared ? 0.45 : 1;

    wctx.fillStyle = 'rgba(190,215,228,.55)';
    wctx.font = '600 15px "Segoe UI", sans-serif';
    wctx.fillText(NODE_LABEL[t.kind], 0, 46);

    if (t.loot.length) {
      for (let i = 0; i < t.loot.length; i++) {
        wctx.beginPath();
        wctx.arc((i - (t.loot.length - 1) / 2) * 16, 74, 4.6, 0, Math.PI * 2);
        wctx.fillStyle = 'rgba(240,181,96,.9)';
        wctx.fill();
      }
    }

    if (t.loot.length && t.searchProgress > 0) {
      const next = t.loot[0].need;
      const pct = Math.min(1, t.searchProgress / next);
      wctx.beginPath();
      wctx.arc(0, 0, S * 0.58, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      wctx.strokeStyle = '#f0b560';
      wctx.lineWidth = 3;
      wctx.stroke();
    }

    if (t.bypassed) {
      wctx.fillStyle = 'rgba(143,224,138,.7)';
      wctx.font = '600 13px "Segoe UI", sans-serif';
      wctx.fillText('已绕开', 0, -S / 2 + 20);
    }
  } else {
    // 雾散了但没进去：只画「未知」，绝不泄露类型 / 战利品 / 事件
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 900 + t.id * 0.6);
    wctx.strokeStyle = `rgba(125,170,195,${0.07 + pulse * 0.06})`;
    wctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      wctx.beginPath();
      wctx.ellipse(0, -26 + i * 26, S * 0.3 - i * 12, 12, 0, 0, Math.PI * 2);
      wctx.stroke();
    }
    wctx.fillStyle = `rgba(150,185,205,${0.34 + pulse * 0.16})`;
    wctx.font = 'bold 64px "Segoe UI", sans-serif';
    wctx.fillText('?', 0, -14);
    wctx.font = '600 14px "Segoe UI", sans-serif';
    wctx.fillStyle = 'rgba(150,185,205,.4)';
    wctx.fillText('未 知', 0, 46);
  }

  // 移动前就能看到：每个可走的相邻格要花几点移动力（回头走已探索格也要 1 点）
  if (isNeighbor) {
    const cost = entryCost(t);
    const bw = 68, bh = 25;
    roundRect(wctx, -bw / 2, -S / 2 - bh / 2, bw, bh, 11);
    wctx.fillStyle = 'rgba(6,13,18,.96)';
    wctx.fill();
    wctx.strokeStyle = t.moveProgress > 0 ? 'rgba(87,217,200,.8)' : 'rgba(120,160,185,.55)';
    wctx.lineWidth = 1.4;
    wctx.stroke();
    wctx.fillStyle = t.moveProgress > 0 ? '#57d9c8' : '#9fb6c6';
    wctx.font = 'bold 15px "Segoe UI", sans-serif';
    wctx.fillText(`移 ${cost}`, 0, -S / 2 + 1);
  }

  if (isCur) {
    const pulse = 0.55 + 0.25 * Math.sin(performance.now() / 420);
    roundRect(wctx, -S / 2 - 6, -S / 2 - 6, S + 12, S + 12, 17);
    wctx.strokeStyle = `rgba(87,217,200,${pulse})`;
    wctx.lineWidth = 2;
    wctx.stroke();
  }
  wctx.restore();
}

function drawMoveArrows(): void {
  const r = G.run;
  if (r.pendingMp <= 0) return;
  const from = curTile();
  const opts = moveOptions();
  const reach = BOARD.tileSize * 0.82;
  opts.forEach((o, i) => {
    const to = r.board[o.id];
    const px = sx(from.x + Math.cos(o.angle) * reach);
    const py = sy(from.y + Math.sin(o.angle) * reach);
    const ok = r.pendingMp >= o.cost;
    const color = ok ? '#57d9c8' : '#ff7a72';

    wctx.save();
    wctx.strokeStyle = color;
    wctx.globalAlpha = ok ? 0.9 : 0.5;
    wctx.lineWidth = 3;
    wctx.beginPath();
    wctx.moveTo(sx(from.x) + Math.cos(o.angle) * 56, sy(from.y) + Math.sin(o.angle) * 56);
    wctx.lineTo(px, py);
    wctx.stroke();

    wctx.beginPath();
    wctx.arc(px, py, 22, 0, Math.PI * 2);
    wctx.fillStyle = 'rgba(6,14,19,.94)';
    wctx.fill();
    wctx.stroke();
    wctx.fillStyle = color;
    wctx.font = 'bold 18px "Segoe UI", sans-serif';
    wctx.textAlign = 'center'; wctx.textBaseline = 'middle';
    wctx.fillText(String(o.cost), px, py + 1);

    wctx.globalAlpha = 0.85;
    wctx.font = '12px "Segoe UI", sans-serif';
    wctx.fillStyle = '#7d97a6';
    wctx.fillText(`${i + 1}`, px + 20, py - 20);

    wctx.globalAlpha = 0.35;
    wctx.strokeStyle = color;
    wctx.lineWidth = 2;
    roundRect(wctx, sx(to.x) - BOARD.tileSize * view.scale / 2 - 4,
      sy(to.y) - BOARD.tileSize * view.scale / 2 - 4,
      BOARD.tileSize * view.scale + 8, BOARD.tileSize * view.scale + 8, 14);
    wctx.stroke();
    wctx.restore();
  });
}

export function renderWorld(): void {
  if (!wctx) return;
  // 「回到自身」只在自身离开摄像机视野时出现；拖动相机不经过 UI.refresh，这里逐帧同步
  const off = isPlayerOffscreen();
  if (lastOffscreen !== off) {
    lastOffscreen = off;
    const btn = document.getElementById('btn-focus');
    if (btn) btn.classList.toggle('show', off);
  }
  drawBackdrop();
  const r = G.run;
  if (!r.active || !r.board.length) return;

  // 相机跟随（自由观察时暂停跟随）
  const target = curTile();
  if (!view.free) {
    view.camX += (target.x - view.camX) * 0.14;
    view.camY += (target.y - view.camY) * 0.14;
  }
  clampCamera();

  drawLinks();
  for (const t of r.board) {
    const px = sx(t.x), py = sy(t.y);
    const half = BOARD.tileSize * view.scale;
    if (px < -half || py < -half || px > cssW + half || py > cssH + half) continue;
    drawTile(t, t.id === r.cur);
  }

  // 撤离点：即使还没驱散雾也标个轮廓（小地图里始终可见）
  for (const t of r.board) {
    if (t.kind !== 'extract') continue;
    const px = sx(t.x), py = sy(t.y);
    if (px < -60 || py < -60 || px > cssW + 60 || py > cssH + 60) continue;
    wctx.save();
    wctx.shadowColor = '#8fe08a';
    wctx.shadowBlur = 16;
    wctx.strokeStyle = 'rgba(143,224,138,.8)';
    wctx.lineWidth = 1.6;
    wctx.setLineDash([4, 6]);
    wctx.beginPath();
    wctx.arc(px, py, BOARD.tileSize * view.scale * 0.62, 0, Math.PI * 2);
    wctx.stroke();
    wctx.restore();
  }

  // 玩家（平滑跟随）
  if (!anim.ready) { anim.x = target.x; anim.y = target.y; anim.ready = true; }
  anim.x += (target.x - anim.x) * 0.2;
  anim.y += (target.y - anim.y) * 0.2;
  // 人物明显比地块小：给后续美术留出整块画布
  drawCharacter(wctx, sx(anim.x), sy(anim.y), BOARD.tileSize * 0.3 * view.scale,
    equippedColors(), affixColors());

  drawMoveArrows();

  // 边缘暗角：把视野收在角色周围
  const g = wctx.createRadialGradient(cssW / 2, cssH / 2, Math.min(cssW, cssH) * 0.3,
    cssW / 2, cssH / 2, Math.max(cssW, cssH) * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.55)');
  wctx.fillStyle = g;
  wctx.fillRect(0, 0, cssW, cssH);
}

// ---------------------------------------------------------------- 小地图（全图概览）
export function renderMinimap(): void {
  if (!mctx) return;
  mctx.clearRect(0, 0, miniW, miniH);
  mctx.fillStyle = '#05090d';
  mctx.fillRect(0, 0, miniW, miniH);
  const r = G.run;
  if (!r.active || !r.board.length) {
    mctx.fillStyle = '#2d4550';
    mctx.font = '10px "Segoe UI", sans-serif';
    mctx.textAlign = 'center';
    mctx.fillText('尚未进入棋盘', miniW / 2, miniH / 2);
    return;
  }

  const b = boardBounds();
  const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
  const s = Math.min((miniW - 12) / bw, (miniH - 12) / bh);
  const ox = (miniW - bw * s) / 2 - b.minX * s;
  const oy = (miniH - bh * s) / 2 - b.minY * s;
  miniTransform = { s, ox, oy };
  const mx = (x: number) => x * s + ox;
  const my = (y: number) => y * s + oy;

  for (const t of r.board) {
    for (const id of t.links) {
      if (id <= t.id) continue;
      const o = r.board[id];
      mctx.strokeStyle = t.revealed || o.revealed ? 'rgba(120,200,200,.35)' : 'rgba(110,150,175,.13)';
      mctx.lineWidth = 1;
      mctx.beginPath();
      mctx.moveTo(mx(t.x), my(t.y));
      mctx.lineTo(mx(o.x), my(o.y));
      mctx.stroke();
    }
  }

  for (const t of r.board) {
    // 小地图也不泄露内容：只有进去过的格子才用类型色，否则一律中性灰
    const known = t.visited;
    mctx.beginPath();
    mctx.arc(mx(t.x), my(t.y), known && t.kind === 'gate' ? 3.6 : 2.6, 0, Math.PI * 2);
    if (t.kind === 'extract') mctx.fillStyle = '#8fe08a';               // 撤离点位置始终标注（既有约定）
    else if (!t.revealed) mctx.fillStyle = 'rgba(80,110,130,.5)';
    else if (known) mctx.fillStyle = NODE_COLOR[t.kind];
    else mctx.fillStyle = '#4a6877';
    mctx.fill();
  }

  // 相机视口框
  const vw = cssW / view.scale * s, vh = cssH / view.scale * s;
  mctx.strokeStyle = 'rgba(87,217,200,.7)';
  mctx.lineWidth = 1;
  mctx.setLineDash([3, 3]);
  mctx.strokeRect(mx(view.camX) - vw / 2, my(view.camY) - vh / 2, vw, vh);
  mctx.setLineDash([]);

  const cur = curTile();
  mctx.fillStyle = '#ffffff';
  mctx.shadowColor = '#57d9c8';
  mctx.shadowBlur = 7;
  mctx.beginPath();
  mctx.arc(mx(cur.x), my(cur.y), 3.4, 0, Math.PI * 2);
  mctx.fill();
  mctx.shadowBlur = 0;
}

/** 纸娃娃现在在「背包」弹窗里，弹窗会重建 DOM，所以每次动态查找 canvas */
export function renderPaperdoll(): void {
  const c = document.getElementById('paperdoll') as HTMLCanvasElement | null;
  if (!c) return;
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const px = Math.round(96 * dpr);
  if (c.width !== px || c.height !== px) { c.width = px; c.height = px; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, 96, 96);
  drawCharacter(ctx, 48, 48, 62, equippedColors(), affixColors());
}

export function renderAll(): void {
  computeView();
  renderWorld();
  renderMinimap();
  renderPaperdoll();
}

/** 每帧重画世界：相机跟随与雾的呼吸感 */
export function startRenderLoop(): void {
  const step = () => {
    if (G.run.active) { renderWorld(); renderMinimap(); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- 命中测试
/** 点击位置落在哪个可移动的相邻格上（箭头或格子本身） */
export function pickMoveTarget(clientX: number, clientY: number): number | null {
  if (!G.run.active || G.run.pendingMp <= 0) return null;
  const p = screenToWorld(clientX, clientY);
  const from = curTile();
  const opts = moveOptions();
  let best: number | null = null;
  let bestD = BOARD.tileSize * 0.62;
  for (const o of opts) {
    const to = G.run.board[o.id];
    const arrowX = from.x + Math.cos(o.angle) * BOARD.tileSize * 0.82;
    const arrowY = from.y + Math.sin(o.angle) * BOARD.tileSize * 0.82;
    const d = Math.min(
      Math.hypot(p.x - to.x, p.y - to.y),
      Math.hypot(p.x - arrowX, p.y - arrowY),
    );
    if (d < bestD) { bestD = d; best = o.id; }
  }
  return best;
}

/** 按方向键选路：找角度最接近的相邻格 */
export function pickMoveByDir(dx: number, dy: number): number | null {
  const opts = moveOptions();
  if (!opts.length) return null;
  const want = Math.atan2(dy, dx);
  let best = opts[0].id, bestD = Infinity;
  for (const o of opts) {
    let d = Math.abs(o.angle - want);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d < bestD) { bestD = d; best = o.id; }
  }
  return best;
}

export { ringOfLayer };
