import { AFFIX_MAP, BOARD, ITEM_MAP, RINGS, VIEW } from './config';
import { G } from './state';
import {
  boardBounds, blockedOptions, curTile, doorCostLabel, doorForLink, doorVisible, entryCost,
  linkBlocked, linkVisible, moveOptions, ringOfLayer, tileKnown,
} from './board';
import type { BoardDoor, BoardTile, DoorKind, EquipSlot, TileKind } from './types';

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
// 已显示格子的文字亮度对齐 DOM UI（style.css --text），只有未驱散雾的格子允许压暗
const SCENE_TEXT = '#dbe7ed';
// 图标保留类别色的色相，但整体提亮到与 SCENE_TEXT 相当的亮度；类别识别仍由地块边框色承担
const NODE_ICON_COLOR: Record<TileKind, string> = {
  start: '#dbe7ed', empty: '#c9dce6', enemy: '#ffb3ad', ghost: '#d9c4ff',
  event: '#a3efe4', gate: '#ffc2a1', extract: '#bdf5b8',
};
const DOOR_COLOR: Record<DoorKind, string> = { normal: '#d9a45e', secret: '#a98bd6' };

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
  const raw = cssH / (VIEW.tiles * BOARD.colGap);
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
  const gx = BOARD.colGap * view.scale, gy = BOARD.rowGap * view.scale;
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
      // 两端都要「已探索 / 已观察」，且暗门不能还藏着，路才看得见
      if (!linkVisible(t.id, id)) continue;
      const px = sx(t.x), py = sy(t.y), qx = sx(o.x), qy = sy(o.y);
      if (Math.max(px, qx) < -80 || Math.min(px, qx) > cssW + 80) continue;
      if (Math.max(py, qy) < -80 || Math.min(py, qy) > cssH + 80) continue;
      const d = doorForLink(t.id, id);
      wctx.strokeStyle = 'rgba(15,28,38,.95)';
      wctx.lineWidth = 13 * view.scale;
      wctx.beginPath(); wctx.moveTo(px, py); wctx.lineTo(qx, qy); wctx.stroke();
      wctx.strokeStyle = d && !d.opened ? `${DOOR_COLOR[d.kind]}88` : 'rgba(120,205,200,.4)';
      wctx.lineWidth = 2.4 * view.scale;
      wctx.beginPath(); wctx.moveTo(px, py); wctx.lineTo(qx, qy); wctx.stroke();
    }
  }
}

/** 门画在连线的中点：普通门金色、暗门紫色；开启后统一绿 */
function doorBadgePos(d: BoardDoor): { x: number; y: number } {
  const a = G.run.board[d.hostId], b = G.run.board[d.toId];
  return { x: (sx(a.x) + sx(b.x)) / 2, y: (sy(a.y) + sy(b.y)) / 2 };
}
function doorBadgeWidth(d: BoardDoor): number {
  wctx.font = '600 11px "Segoe UI", sans-serif';
  return Math.max(46, wctx.measureText(d.opened ? '已开' : doorCostLabel(d.cost)).width + 34);
}
function visibleDoors(): BoardDoor[] {
  return G.run.doors.filter(d => {
    const a = G.run.board[d.hostId], b = G.run.board[d.toId];
    return !!a && !!b && doorVisible(d) && tileKnown(a) && tileKnown(b);
  });
}
function drawDoors(): void {
  for (const d of visibleDoors()) {
    const { x, y } = doorBadgePos(d);
    const w = doorBadgeWidth(d), h = 22;
    if (x + w / 2 < -20 || x - w / 2 > cssW + 20 || y < -30 || y > cssH + 30) continue;
    const color = d.opened ? '#8fe08a' : DOOR_COLOR[d.kind];
    const label = d.opened ? '已开' : doorCostLabel(d.cost);
    wctx.save();
    roundRect(wctx, x - w / 2, y - h / 2, w, h, 8);
    wctx.fillStyle = 'rgba(6,13,18,.96)';
    wctx.fill();
    wctx.strokeStyle = color;
    wctx.lineWidth = 1.6;
    wctx.stroke();
    wctx.textAlign = 'left'; wctx.textBaseline = 'middle';
    wctx.fillStyle = color;
    wctx.font = 'bold 12px "Segoe UI", sans-serif';
    wctx.fillText(d.kind === 'secret' ? '暗' : '门', x - w / 2 + 7, y + 1);
    wctx.fillStyle = SCENE_TEXT;
    wctx.font = '600 11px "Segoe UI", sans-serif';
    wctx.fillText(label, x - w / 2 + 25, y + 1);
    wctx.restore();
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawTile(t: BoardTile, isCur: boolean): void {
  // 场景只画「已探索」与「已观察」的地块；两者都不是的地块连雾块轮廓都不给
  if (!tileKnown(t)) return;
  const px = sx(t.x), py = sy(t.y);
  const S = BOARD.tileSize;
  wctx.save();
  wctx.translate(px, py);
  wctx.scale(view.scale, view.scale);

  // explored = 本场或以往进去过，才知道里面是敌人 / 事件 / 战利品 / 撤离点
  // observed = 只看得见「这里有个格子」与进去要花几点移动力
  const known = t.explored;
  const from = G.run.active && G.run.board.length ? curTile() : null;
  const isNeighbor = !!from && !isCur && from.links.includes(t.id) && !linkBlocked(from.id, t.id);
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
    // 进去过：显示全部内容。图标与标签都按 UI 亮度绘制，不再因已清除而压暗
    wctx.fillStyle = NODE_ICON_COLOR[t.kind];
    wctx.font = `bold ${t.kind === 'gate' ? 64 : 58}px "Segoe UI", sans-serif`;
    wctx.fillText(NODE_ICON[t.kind], 0, -18);

    wctx.fillStyle = SCENE_TEXT;
    wctx.font = '600 15px "Segoe UI", sans-serif';
    wctx.fillText(NODE_LABEL[t.kind], 0, 46);

    const lootDots = Math.min(6, t.loot.reduce((s, l) => s + Math.max(1, l.count), 0));
    if (lootDots) {
      for (let i = 0; i < lootDots; i++) {
        wctx.beginPath();
        wctx.arc((i - (lootDots - 1) / 2) * 16, 74, 4.6, 0, Math.PI * 2);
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
      wctx.fillStyle = SCENE_TEXT;
      wctx.font = '600 13px "Segoe UI", sans-serif';
      wctx.fillText('已绕开', 0, -S / 2 + 20);
    }
  } else {
    // 已观察但没探索：只画「未知」，绝不泄露类型 / 战利品 / 事件
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 900 + t.id * 0.6);
    wctx.strokeStyle = `rgba(125,170,195,${0.07 + pulse * 0.06})`;
    wctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      wctx.beginPath();
      wctx.ellipse(0, -26 + i * 26, S * 0.3 - i * 12, 12, 0, 0, Math.PI * 2);
      wctx.stroke();
    }
    wctx.fillStyle = SCENE_TEXT;
    wctx.font = 'bold 64px "Segoe UI", sans-serif';
    wctx.fillText('?', 0, -14);
    wctx.font = '600 14px "Segoe UI", sans-serif';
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
    wctx.fillStyle = t.moveProgress > 0 ? '#57d9c8' : SCENE_TEXT;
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

    wctx.font = '12px "Segoe UI", sans-serif';
    wctx.fillStyle = SCENE_TEXT;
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

  // 被门挡住的方向也画出来（琥珀 / 紫虚线 + 门字），玩家点它才算「尝试通过」，
  // 会弹出门配置里的提示；不给这个标记，玩家根本不知道自己被什么挡了。
  blockedOptions().forEach((o, i) => {
    const color = o.door.kind === 'secret' ? '#a98bd6' : '#d9a45e';
    const px = sx(from.x + Math.cos(o.angle) * reach);
    const py = sy(from.y + Math.sin(o.angle) * reach);
    wctx.save();
    wctx.strokeStyle = color;
    wctx.lineWidth = 2;
    wctx.setLineDash([5, 5]);
    wctx.globalAlpha = 0.85;
    wctx.beginPath();
    wctx.moveTo(sx(from.x) + Math.cos(o.angle) * 56, sy(from.y) + Math.sin(o.angle) * 56);
    wctx.lineTo(px, py);
    wctx.stroke();
    wctx.setLineDash([]);
    wctx.beginPath();
    wctx.arc(px, py, 22, 0, Math.PI * 2);
    wctx.fillStyle = 'rgba(6,14,19,.94)';
    wctx.fill();
    wctx.stroke();
    wctx.fillStyle = color;
    wctx.font = 'bold 15px "Segoe UI", sans-serif';
    wctx.textAlign = 'center'; wctx.textBaseline = 'middle';
    wctx.fillText('门', px, py + 1);
    wctx.font = '12px "Segoe UI", sans-serif';
    wctx.fillStyle = SCENE_TEXT;
    wctx.fillText(String(opts.length + i + 1), px + 20, py - 20);
    // 目标格也框一圈：正南方向的圆标记可能被骰子托盘盖住，框还能露出来
    const to = r.board[o.id];
    wctx.globalAlpha = 0.6;
    wctx.setLineDash([6, 6]);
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
  // 门画在连线中点，压在地块之上便于点击；未探索的撤离点不再单独标轮廓（不泄露位置）
  drawDoors();

  // 玩家（平滑跟随）
  if (!anim.ready) { anim.x = target.x; anim.y = target.y; anim.ready = true; }
  anim.x += (target.x - anim.x) * 0.2;
  anim.y += (target.y - anim.y) * 0.2;
  // 人物明显比地块小：给后续美术留出整块画布
  drawCharacter(wctx, sx(anim.x), sy(anim.y), BOARD.tileSize * 0.3 * view.scale,
    equippedColors(), affixColors());

  drawMoveArrows();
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

  // 小地图只展示已探索过的地块：未探索的点与通往它的连线一概不画
  for (const t of r.board) {
    if (!t.explored) continue;
    for (const id of t.links) {
      if (id <= t.id) continue;
      const o = r.board[id];
      if (!o.explored || !linkVisible(t.id, id)) continue;
      const d = doorForLink(t.id, id);
      mctx.strokeStyle = d && !d.opened ? 'rgba(217,164,94,.7)' : 'rgba(120,200,200,.35)';
      mctx.lineWidth = 1;
      mctx.beginPath();
      mctx.moveTo(mx(t.x), my(t.y));
      mctx.lineTo(mx(o.x), my(o.y));
      mctx.stroke();
    }
  }

  for (const t of r.board) {
    if (!t.explored) continue;
    mctx.beginPath();
    mctx.arc(mx(t.x), my(t.y), t.kind === 'gate' ? 3.6 : 2.6, 0, Math.PI * 2);
    mctx.fillStyle = NODE_COLOR[t.kind];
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
/** 点击位置落在哪个可见且未开启的门标记上：返回门的 key */
export function pickDoor(clientX: number, clientY: number): string | null {
  if (!G.run.active || !world) return null;
  const rect = world.getBoundingClientRect();
  const x = clientX - rect.left, y = clientY - rect.top;
  let best: string | null = null, bestD = Infinity;
  for (const d of visibleDoors()) {
    if (d.opened) continue;
    const p = doorBadgePos(d), w = doorBadgeWidth(d);
    const dist = Math.max(Math.abs(x - p.x) - w / 2, Math.abs(y - p.y) - 11);
    if (dist <= 6 && dist < bestD) { bestD = dist; best = d.key; }
  }
  return best;
}

/** 点击位置落在哪个可移动的相邻格上（箭头或格子本身） */
export function pickMoveTarget(clientX: number, clientY: number): number | null {
  if (!G.run.active || G.run.pendingMp <= 0) return null;
  const p = screenToWorld(clientX, clientY);
  const from = curTile();
  const opts: { id: number; angle: number }[] = [...moveOptions(), ...blockedOptions()];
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
  const opts: { id: number; angle: number }[] = [...moveOptions(), ...blockedOptions()];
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
