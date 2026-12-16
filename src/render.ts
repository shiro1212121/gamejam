import { AFFIX_MAP, BOARD, ITEM_MAP, RINGS, VIEW } from './config';
import { G } from './state';
import {
  boardBounds, blockedOptions, curTile, doorCostLabel, doorForLink, doorVisible, entryCost,
  linkBlocked, linkVisible, moveOptions, ringOfLayer, tileKnown,
} from './board';
import type { BoardDoor, BoardTile, DoorKind, EquipSlot, TileKind } from './types';

/**
 * 相机：只拍到角色格与相邻一格；移动跟随，待机可拖动。
 * 世界坐标仍是棋盘网格（col/row 换算出的逻辑坐标），
 * camX/camY 存储的是**等距投影后**的屏幕坐标，渲染与命中都走投影。
 */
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
// 连线描边：对应内线颜色加深 60%（蓝 / 灰 / 门色）
const LINK_EDGE_BLUE = 'rgb(48,76,102)';
const LINK_EDGE_GRAY = 'rgb(60,64,69)';
const DOOR_EDGE: Record<DoorKind, string> = { normal: '#574226', secret: '#443856' };

// ---------------------------------------------------------------- 等距美术
/** 地块美术是 2:1 菱形台面的立体小景：方形图片、台面中心在 (0.5, 0.55)，
 *  导出时已把台面宽度统一成图片宽度的 88%（各图台面大小一致，不出现高低不齐） */
const ART_W = BOARD.colGap * 1.06;
const PLATE_HALF_W = (ART_W * 0.88) / 2;
const PLATE_HALF_H = PLATE_HALF_W / 2;
/** 相邻列 / 行在屏幕上的等距步长（2:1 投影）：比台面窄，留出可看见连线的缝隙 */
const ISO_X = ART_W * 0.72;
const ISO_Y = ISO_X / 2;

/** 没配 art 时按类型兜底，保证任何地图都能显示 */
const FALLBACK_ART: Record<TileKind, string> = {
  start: 'art/tiles/taoyuan.png',
  empty: 'art/tiles/xianshi.png',
  enemy: 'art/tiles/leijie.png',
  ghost: 'art/tiles/longgong.png',
  event: 'art/tiles/cangjing.png',
  gate: 'art/tiles/xiaoleiyin.png',
  extract: 'art/tiles/kunlun.png',
};

const tileImages = new Map<string, HTMLImageElement>();
let heroImg: HTMLImageElement | null = null;
let sceneImg: HTMLImageElement | null = null;
let sceneTried = false;

function artUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

function tileArtPath(t: BoardTile): string {
  return t.art || FALLBACK_ART[t.kind];
}

function tileImage(t: BoardTile): HTMLImageElement | null {
  const img = tileImages.get(tileArtPath(t));
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

function heroReady(): boolean {
  return !!heroImg && heroImg.complete && heroImg.naturalWidth > 0;
}

/** 进图 / 打开新地图时按需加载地块图；图片是 public 静态资源，不参与打包散列 */
function ensureArt(): void {
  if (!G.run.active) return;
  for (const t of G.run.board) {
    const path = tileArtPath(t);
    if (tileImages.has(path)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = artUrl(path);
    tileImages.set(path, img);
  }
  if (BOARD.heroArt && !heroImg) {
    heroImg = new Image();
    heroImg.decoding = 'async';
    heroImg.src = artUrl(BOARD.heroArt);
  }
}

/** 场景底图（layout.board.sceneArt），一进游戏就开始加载，局外 / 局内都用 */
function ensureScene(): void {
  if (sceneTried || !BOARD.sceneArt) return;
  sceneTried = true;
  const img = new Image();
  img.decoding = 'async';
  img.src = artUrl(BOARD.sceneArt);
  sceneImg = img;
}

// ---------------------------------------------------------------- 投影
/** 世界坐标 → 等距投影坐标（只用于显示，逻辑判定仍用世界坐标） */
function projX(wx: number, wy: number): number {
  const u = (wx - BOARD.originX) / BOARD.colGap;
  const v = (wy - BOARD.originY) / BOARD.rowGap;
  return (u - v) * ISO_X;
}
function projY(wx: number, wy: number): number {
  const u = (wx - BOARD.originX) / BOARD.colGap;
  const v = (wy - BOARD.originY) / BOARD.rowGap;
  return (u + v) * ISO_Y;
}

export function sx(wx: number, wy: number): number {
  return (projX(wx, wy) - view.camX) * view.scale + cssW / 2;
}
export function sy(wx: number, wy: number): number {
  return (projY(wx, wy) - view.camY) * view.scale + cssH / 2;
}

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
    view.camX = projX(t.x, t.y); view.camY = projY(t.x, t.y);
    view.ready = true;
  }
}

export function screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
  const r = world.getBoundingClientRect();
  const px = (clientX - r.left - cssW / 2) / view.scale + view.camX;
  const py = (clientY - r.top - cssH / 2) / view.scale + view.camY;
  const u = px / (2 * ISO_X) + py / (2 * ISO_Y);
  const v = py / (2 * ISO_Y) - px / (2 * ISO_X);
  return { x: BOARD.originX + u * BOARD.colGap, y: BOARD.originY + v * BOARD.rowGap };
}

/** 画布上整个棋盘的投影包围盒（含地块美术余量） */
function projectedBounds(): { minX: number; maxX: number; minY: number; maxY: number } {
  if (!G.run.board.length) return { minX: -600, maxX: 600, minY: -300, maxY: 300 };
  const b = boardBounds();
  const xs = [
    projX(b.minX, b.minY), projX(b.minX, b.maxY), projX(b.maxX, b.minY), projX(b.maxX, b.maxY),
  ];
  const ys = [
    projY(b.minX, b.minY), projY(b.minX, b.maxY), projY(b.maxX, b.minY), projY(b.maxX, b.maxY),
  ];
  const pad = ART_W * 0.55;
  return {
    minX: Math.min(...xs) - pad, maxX: Math.max(...xs) + pad,
    minY: Math.min(...ys) - pad, maxY: Math.max(...ys) + pad,
  };
}

function clampCamera(): void {
  if (!G.run.board.length) return;
  const b = projectedBounds();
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
  const px = sx(t.x, t.y), py = sy(t.x, t.y);
  return px < 0 || px > cssW || py < 0 || py > cssH;
}

export function focusPlayer(): void {
  view.free = false;
  anim.ready = false;
  if (G.run.active && G.run.board.length) {
    const t = curTile();
    view.camX = projX(t.x, t.y);
    view.camY = projY(t.x, t.y);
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

  // 小地图：拖动 / 点击直接把相机挪过去（小地图坐标同样是投影坐标）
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
  const out: Record<EquipSlot, string | null> = { weapon: null, armor: null, shoes: null, trinket: null, backpack: null };
  if (!G.run.active) return out;
  for (const s of Object.keys(out) as EquipSlot[]) {
    const inst = G.run.equipped[s];
    if (inst) out[s] = ITEM_MAP[inst.defId]?.color || '#9fb0c0';
  }
  return out;
}

function affixColors(): string[] {
  return G.run.active
    ? G.run.affixes.map(id => AFFIX_MAP[id]?.color).filter(Boolean) as string[]
    : G.save.affixes.map(id => AFFIX_MAP[id]?.color).filter(Boolean) as string[];
}

/** 装备 / 词条分层绘制角色（程序化兜底：立绘未加载或没有配置时使用） */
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
  ctx.fillStyle = ghost ? '#6f8ba3' : '#e9dcc0';
  ctx.fill();
  ctx.strokeStyle = '#0a141c';
  ctx.stroke();

  if (colors.shoes) {
    ctx.fillStyle = colors.shoes;
    ctx.strokeStyle = '#0a141c';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, r * 0.66, r * 0.26, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(r * 0.32, r * 0.66, r * 0.26, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }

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

/** 世界里的玩家：立绘站在台面中心偏前，脚下有投影与词条光环 */
function drawPlayer(): void {
  if (!G.run.active || !G.run.board.length) return;
  const px = sx(anim.x, anim.y);
  const footY = sy(anim.x, anim.y) + PLATE_HALF_H * 0.25 * view.scale;
  const heroH = BOARD.colGap * 0.42 * view.scale;
  const groundR = PLATE_HALF_W * 0.34 * view.scale;

  wctx.save();
  // 词条光环：等距地面上的椭圆
  affixColors().forEach((color, i) => {
    wctx.beginPath();
    wctx.ellipse(px, footY, groundR * (1 + i * 0.12), groundR * 0.5 * (1 + i * 0.12), 0, 0, Math.PI * 2);
    wctx.strokeStyle = color;
    wctx.globalAlpha = 0.35 / (1 + i * 0.6);
    wctx.lineWidth = 2;
    wctx.stroke();
  });
  wctx.globalAlpha = 1;

  // 脚下软投影
  wctx.beginPath();
  wctx.ellipse(px, footY + 2 * view.scale, groundR * 0.62, groundR * 0.28, 0, 0, Math.PI * 2);
  wctx.fillStyle = 'rgba(0,0,0,.38)';
  wctx.fill();

  if (heroReady()) {
    const img = heroImg!;
    const w = heroH * (img.width / img.height);
    wctx.drawImage(img, px - w / 2, footY - heroH, w, heroH);
  } else {
    drawCharacter(wctx, px, footY - heroH * 0.5, BOARD.colGap * 0.24 * view.scale,
      equippedColors(), affixColors());
  }
  wctx.restore();
}

// ---------------------------------------------------------------- 世界
function drawBackdrop(): void {
  ensureScene();
  const ring = RINGS[G.run.active ? G.run.ring : 0];
  const img = sceneImg;
  if (img && img.complete && img.naturalWidth > 0) {
    // 场景底图按 cover 铺满（保持比例，居中裁切）
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const s = Math.max(cssW / iw, cssH / ih);
    const dw = iw * s, dh = ih * s;
    wctx.drawImage(img, (cssW - dw) / 2, (cssH - dh) / 2, dw, dh);
    // 压暗 + 暗角：底图很亮，必须让地块、角色和文字保持足够对比度
    wctx.fillStyle = 'rgba(4,8,12,.58)';
    wctx.fillRect(0, 0, cssW, cssH);
    const vg = wctx.createRadialGradient(
      cssW / 2, cssH / 2, Math.min(cssW, cssH) * 0.28,
      cssW / 2, cssH / 2, Math.max(cssW, cssH) * 0.72,
    );
    vg.addColorStop(0, 'rgba(3,7,10,0)');
    vg.addColorStop(1, 'rgba(2,5,8,.62)');
    wctx.fillStyle = vg;
    wctx.fillRect(0, 0, cssW, cssH);
  } else {
    wctx.fillStyle = '#04070a';
    wctx.fillRect(0, 0, cssW, cssH);
  }

  const g = wctx.createRadialGradient(cssW / 2, cssH / 2, 20, cssW / 2, cssH / 2, Math.max(cssW, cssH) * 0.75);
  g.addColorStop(0, `${ring.glow}14`);
  g.addColorStop(1, 'rgba(2,5,8,0)');
  wctx.fillStyle = g;
  wctx.fillRect(0, 0, cssW, cssH);
}

/** 格子中心沿 (dx,dy) 方向走到台面菱形边缘的距离（屏幕坐标） */
function diamondEdge(dx: number, dy: number): number {
  const hw = PLATE_HALF_W * view.scale, hh = PLATE_HALF_H * view.scale;
  return 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
}

/** 连线画在地块之上、从台面边缘到台面边缘：玩家一眼能看出哪两块地相通 */
function drawLinks(): void {
  const r = G.run;
  const cur = r.active && r.pendingMp > 0 ? r.cur : -1;
  const now = performance.now();
  for (const t of r.board) {
    for (const id of t.links) {
      if (id <= t.id) continue;
      const o = r.board[id];
      // 两端都要「已探索 / 已观察」，且暗门不能还藏着，路才看得见
      if (!linkVisible(t.id, id)) continue;
      const px = sx(t.x, t.y), py = sy(t.x, t.y), qx = sx(o.x, o.y), qy = sy(o.x, o.y);
      if (Math.max(px, qx) < -120 || Math.min(px, qx) > cssW + 120) continue;
      if (Math.max(py, qy) < -120 || Math.min(py, qy) > cssH + 120) continue;
      const dx = qx - px, dy = qy - py;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) continue;
      const ux = dx / dist, uy = dy / dist;
      const r0 = Math.min(dist / 2, diamondEdge(ux, uy) * 0.94);
      const r1 = Math.min(dist / 2, diamondEdge(ux, uy) * 0.94);
      const ax = px + ux * r0, ay = py + uy * r0;
      const bx = qx - ux * r1, by = qy - uy * r1;
      const d = doorForLink(t.id, id);
      const blocked = !!d && !d.opened;
      // 投出移动力后：与当前格相连、可走的连线变蓝（流动流光），指示当前可移动方向
      const activeLink = cur >= 0 && !blocked && (t.id === cur || id === cur);
      wctx.save();
      wctx.lineCap = 'round';
      // 描边用同色系加深 30% 的颜色，不再用黑色
      wctx.strokeStyle = activeLink ? LINK_EDGE_BLUE : blocked ? DOOR_EDGE[d.kind] : LINK_EDGE_GRAY;
      wctx.lineWidth = 5 * view.scale;
      wctx.beginPath(); wctx.moveTo(ax, ay); wctx.lineTo(bx, by); wctx.stroke();
      if (activeLink) {
        // 流动方向一律从当前格指向目标格
        const [sx0, sy0, ex0, ey0] = t.id === cur ? [ax, ay, bx, by] : [bx, by, ax, ay];
        // 静态底光：不再随时间明暗呼吸，明暗只由流光的位置决定
        wctx.save();
        wctx.shadowColor = 'rgba(74,163,255,.55)';
        wctx.shadowBlur = 10 * view.scale;
        wctx.strokeStyle = 'rgba(74,163,255,.38)';
        wctx.lineWidth = 5.5 * view.scale;
        wctx.beginPath(); wctx.moveTo(sx0, sy0); wctx.lineTo(ex0, ey0); wctx.stroke();
        wctx.restore();
        wctx.strokeStyle = 'rgba(120,190,255,.68)';
        wctx.lineWidth = 3 * view.scale;
        wctx.beginPath(); wctx.moveTo(sx0, sy0); wctx.lineTo(ex0, ey0); wctx.stroke();
        // 流动亮带：白色核心最亮，向两侧平滑减弱回深蓝；约 3.9 秒流完一轮
        const flow = wctx.createLinearGradient(sx0, sy0, ex0, ey0);
        const phase = ((now / 3900) + t.id * 0.13) % 1;
        const steps = 28;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const wave = 0.5 + 0.5 * Math.sin((u - phase) * Math.PI * 2);
          const k = Math.pow(wave, 1.8);   // 峰值收窄：只有白芯最亮，两侧渐弱
          const rC = Math.round(74 + (255 - 74) * k);
          const gC = Math.round(163 + (255 - 163) * k);
          const bC = 255;
          flow.addColorStop(u, `rgba(${rC},${gC},${bC},${0.08 + 0.84 * k})`);
        }
        wctx.save();
        wctx.strokeStyle = flow;
        wctx.lineWidth = 2.4 * view.scale;
        wctx.beginPath(); wctx.moveTo(sx0, sy0); wctx.lineTo(ex0, ey0); wctx.stroke();
        wctx.restore();
        wctx.fillStyle = 'rgba(120,190,255,.78)';
        for (const [ex, ey] of [[sx0, sy0], [ex0, ey0]]) {
          wctx.beginPath();
          wctx.arc(ex, ey, 3.4 * view.scale, 0, Math.PI * 2);
          wctx.fill();
        }
      } else {
        // 默认灰色；未开启的门保持金 / 紫色
        wctx.strokeStyle = blocked ? `${DOOR_COLOR[d.kind]}cc` : 'rgba(150,160,172,.55)';
        wctx.lineWidth = 2.2 * view.scale;
        wctx.beginPath(); wctx.moveTo(ax, ay); wctx.lineTo(bx, by); wctx.stroke();
        // 两端各点一个小圆点，明确「这条线连到这两块地」
        wctx.fillStyle = blocked ? wctx.strokeStyle : 'rgba(150,160,172,.55)';
        for (const [ex, ey] of [[ax, ay], [bx, by]]) {
          wctx.beginPath();
          wctx.arc(ex, ey, 3 * view.scale, 0, Math.PI * 2);
          wctx.fill();
        }
      }
      wctx.restore();
    }
  }
}

/** 门画在连线的中点：普通门金色、暗门紫色；开启后统一绿 */
function doorBadgePos(d: BoardDoor): { x: number; y: number } {
  const a = G.run.board[d.hostId], b = G.run.board[d.toId];
  return { x: (sx(a.x, a.y) + sx(b.x, b.y)) / 2, y: (sy(a.x, a.y) + sy(b.x, b.y)) / 2 };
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

function diamondPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx - hw, cy);
  ctx.closePath();
}

/** 未探索 / 图片未加载时的程序化台面 */
function drawPlateBase(t: BoardTile): void {
  const ring = RINGS[t.ring];
  // 石座厚度
  diamondPath(wctx, 0, 8, PLATE_HALF_W, PLATE_HALF_H);
  wctx.fillStyle = '#0a1319';
  wctx.fill();
  wctx.strokeStyle = 'rgba(120,160,185,.22)';
  wctx.lineWidth = 1.4;
  wctx.stroke();
  diamondPath(wctx, 0, 0, PLATE_HALF_W, PLATE_HALF_H);
  wctx.fillStyle = t.cleared ? '#0f1b23' : `${ring.color}22`;
  wctx.fill();
  wctx.strokeStyle = `${NODE_COLOR[t.kind]}bb`;
  wctx.lineWidth = t.kind === 'extract' || t.kind === 'gate' ? 2.4 : 1.6;
  wctx.stroke();
}

/** 地块本体：已探索画美术，已观察未探索画雾面菱形 */
function drawTileArt(t: BoardTile): void {
  if (!tileKnown(t)) return;
  const px = sx(t.x, t.y), py = sy(t.x, t.y);
  wctx.save();
  wctx.translate(px, py);
  wctx.scale(view.scale, view.scale);

  if (t.explored) {
    const img = tileImage(t);
    if (img) {
      wctx.drawImage(img, -ART_W / 2, -ART_W * 0.55, ART_W, ART_W);
    } else {
      drawPlateBase(t);
    }
    if (t.cleared) {
      diamondPath(wctx, 0, 0, PLATE_HALF_W, PLATE_HALF_H);
      wctx.fillStyle = 'rgba(4,10,14,.42)';
      wctx.fill();
    }
  } else {
    const ring = RINGS[t.ring];
    diamondPath(wctx, 0, 9, PLATE_HALF_W, PLATE_HALF_H);
    wctx.fillStyle = '#081218';
    wctx.fill();
    diamondPath(wctx, 0, 0, PLATE_HALF_W, PLATE_HALF_H);
    wctx.fillStyle = '#0c171e';
    wctx.fill();
    wctx.strokeStyle = `rgba(125,170,195,.42)`;
    wctx.lineWidth = 1.6;
    wctx.stroke();
    // 圈层色只留一丝：未知地块不泄露任何内容
    diamondPath(wctx, 0, 0, PLATE_HALF_W - 10, PLATE_HALF_H - 5);
    wctx.strokeStyle = `${ring.color}33`;
    wctx.lineWidth = 1;
    wctx.stroke();
  }
  wctx.restore();
}

/** 地块上的文字 / 角标层：画在美术之上，保证信息不被遮挡 */
function drawTileUI(t: BoardTile, isCur: boolean): void {
  if (!tileKnown(t)) return;
  const px = sx(t.x, t.y), py = sy(t.x, t.y);
  wctx.save();
  wctx.translate(px, py);
  wctx.scale(view.scale, view.scale);
  wctx.textAlign = 'center'; wctx.textBaseline = 'middle';

  const from = G.run.active && G.run.board.length ? curTile() : null;
  const isNeighbor = !!from && !isCur && from.links.includes(t.id) && !linkBlocked(from.id, t.id);

  if (t.explored) {
    // 类别胶囊：贴在台面前沿，不遮住主体景物
    const label = `${NODE_ICON[t.kind]} ${NODE_LABEL[t.kind]}`;
    wctx.font = '600 12px "Segoe UI", sans-serif';
    const cw = Math.max(56, wctx.measureText(label).width + 18), ch = 20;
    const cy = PLATE_HALF_H + ch / 2 + 7;
    roundRect(wctx, -cw / 2, cy - ch / 2, cw, ch, 10);
    wctx.fillStyle = 'rgba(6,13,18,.9)';
    wctx.fill();
    wctx.strokeStyle = `${NODE_COLOR[t.kind]}aa`;
    wctx.lineWidth = 1.2;
    wctx.stroke();
    wctx.fillStyle = NODE_ICON_COLOR[t.kind];
    wctx.fillText(label, 0, cy + 1);

    const lootDots = Math.min(6, t.loot.reduce((s, l) => s + Math.max(1, l.count), 0));
    if (lootDots) {
      for (let i = 0; i < lootDots; i++) {
        wctx.beginPath();
        wctx.arc((i - (lootDots - 1) / 2) * 12, cy + 18, 3.4, 0, Math.PI * 2);
        wctx.fillStyle = 'rgba(240,181,96,.92)';
        wctx.fill();
      }
    }

    if (t.loot.length && t.searchProgress > 0) {
      const next = t.loot[0].need;
      const pct = Math.min(1, t.searchProgress / next);
      wctx.beginPath();
      wctx.arc(0, 0, PLATE_HALF_W * 0.84, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      wctx.strokeStyle = '#f0b560';
      wctx.lineWidth = 2.6;
      wctx.stroke();
    }

    if (t.bypassed) {
      wctx.fillStyle = SCENE_TEXT;
      wctx.font = '600 11px "Segoe UI", sans-serif';
      wctx.fillText('已绕开', 0, -PLATE_HALF_H - 8);
    }
  } else {
    // 已观察但没探索：只画「未知」，绝不泄露类型 / 战利品 / 事件
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 900 + t.id * 0.6);
    wctx.strokeStyle = `rgba(125,170,195,${0.1 + pulse * 0.08})`;
    wctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      diamondPath(wctx, 0, 0, PLATE_HALF_W * (0.5 - i * 0.12), PLATE_HALF_H * (0.5 - i * 0.12));
      wctx.stroke();
    }
    wctx.fillStyle = SCENE_TEXT;
    wctx.font = 'bold 52px "Segoe UI", sans-serif';
    wctx.fillText('?', 0, -2);
    wctx.font = '600 13px "Segoe UI", sans-serif';
    wctx.fillText('未 知', 0, 34);
  }

  // 移动前就能看到：每个可走的相邻格要花几点移动力
  if (isNeighbor) {
    const cost = entryCost(t);
    const bw = 66, bh = 24;
    const by = -PLATE_HALF_H - bh / 2 - 6;
    roundRect(wctx, -bw / 2, by - bh / 2, bw, bh, 11);
    wctx.fillStyle = 'rgba(6,13,18,.96)';
    wctx.fill();
    wctx.strokeStyle = t.moveProgress > 0 ? 'rgba(87,217,200,.8)' : 'rgba(120,160,185,.55)';
    wctx.lineWidth = 1.3;
    wctx.stroke();
    wctx.fillStyle = t.moveProgress > 0 ? '#57d9c8' : SCENE_TEXT;
    wctx.font = 'bold 14px "Segoe UI", sans-serif';
    wctx.fillText(`移 ${cost}`, 0, by + 1);
  }

  if (isCur) {
    const pulse = 0.55 + 0.25 * Math.sin(performance.now() / 420);
    diamondPath(wctx, 0, 0, PLATE_HALF_W + 7, PLATE_HALF_H + 4);
    wctx.strokeStyle = `rgba(87,217,200,${pulse})`;
    wctx.lineWidth = 2;
    wctx.stroke();
  }
  wctx.restore();
}

/** 画面坐标里两个格子中心之间，取 t（0..1）处的点 */
function lerpScreen(a: { x: number; y: number }, b: { x: number; y: number }, t: number): { x: number; y: number } {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function drawBlockedArrows(): void {
  const r = G.run;
  if (r.pendingMp <= 0) return;
  const from = curTile();
  const p0 = { x: sx(from.x, from.y), y: sy(from.x, from.y) };

  // 可走方向由 drawLinks() 的蓝色流动连线指示；这里只画被门挡住的方向。
  // 被门挡住的方向也画出来（琥珀 / 紫虚线 + 门字），玩家点它才算「尝试通过」，
  // 会弹出门配置里的提示；不给这个标记，玩家根本不知道自己被什么挡了。
  blockedOptions().forEach((o, i) => {
    const color = o.door.kind === 'secret' ? '#a98bd6' : '#d9a45e';
    const to = r.board[o.id];
    const p1 = { x: sx(to.x, to.y), y: sy(to.x, to.y) };
    const tail = lerpScreen(p0, p1, 0.2);
    const head = lerpScreen(p0, p1, 0.78);
    wctx.save();
    wctx.strokeStyle = color;
    wctx.lineWidth = 2;
    wctx.setLineDash([5, 5]);
    wctx.globalAlpha = 0.85;
    wctx.beginPath();
    wctx.moveTo(tail.x, tail.y);
    wctx.lineTo(head.x, head.y);
    wctx.stroke();
    wctx.setLineDash([]);
    wctx.beginPath();
    wctx.arc(head.x, head.y, 21, 0, Math.PI * 2);
    wctx.fillStyle = 'rgba(6,14,19,.94)';
    wctx.fill();
    wctx.stroke();
    wctx.fillStyle = color;
    wctx.font = 'bold 15px "Segoe UI", sans-serif';
    wctx.textAlign = 'center'; wctx.textBaseline = 'middle';
    wctx.fillText('门', head.x, head.y + 1);
    wctx.font = '12px "Segoe UI", sans-serif';
    wctx.fillStyle = SCENE_TEXT;
    wctx.fillText(String(moveOptions().length + i + 1), head.x + 20, head.y - 20);
    // 目标格也框一圈：正南方向的圆标记可能被骰子托盘盖住，框还能露出来
    wctx.globalAlpha = 0.6;
    wctx.setLineDash([6, 6]);
    wctx.lineWidth = 2;
    diamondPath(wctx, p1.x, p1.y, PLATE_HALF_W * view.scale + 4, PLATE_HALF_H * view.scale + 4);
    wctx.stroke();
    wctx.restore();
  });
}

/** 把世界坐标平滑插值到的位置换算成「深度」，用于把角色插进正确的绘制顺序 */
function animDepth(): number {
  const col = Math.round((anim.x - BOARD.originX) / BOARD.colGap);
  const row = Math.round((anim.y - BOARD.originY) / BOARD.rowGap);
  return col + row;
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
  ensureArt();

  // 相机跟随（自由观察时暂停跟随）
  const target = curTile();
  if (!view.free) {
    view.camX += (projX(target.x, target.y) - view.camX) * 0.14;
    view.camY += (projY(target.x, target.y) - view.camY) * 0.14;
  }
  clampCamera();

  // 角色平滑跟随
  if (!anim.ready) { anim.x = target.x; anim.y = target.y; anim.ready = true; }
  anim.x += (target.x - anim.x) * 0.2;
  anim.y += (target.y - anim.y) * 0.2;
  const pDepth = animDepth();

  // 画家算法：col+row 越大越靠近镜头，后画；角色插到它所在深度
  const sorted = [...r.board].sort((a, b) => (a.col + a.row) - (b.col + b.row) || a.id - b.id);
  let playerDrawn = false;
  for (const t of sorted) {
    const px = sx(t.x, t.y), py = sy(t.x, t.y);
    const pad = ART_W * view.scale;
    if (px < -pad || py < -pad || px > cssW + pad || py > cssH + pad) continue;
    if (!playerDrawn && t.col + t.row > pDepth) { drawPlayer(); playerDrawn = true; }
    drawTileArt(t);
  }
  if (!playerDrawn) drawPlayer();

  // 连线压在地块之上（从台面边缘连到台面边缘），保证玩家看得出哪两块地相通
  drawLinks();

  // 门画在连线中点，压在地块之上便于点击；未探索的撤离点不再单独标轮廓（不泄露位置）
  drawDoors();

  // 文字 / 角标层最后画，避免被近处地块的景物盖住
  for (const t of sorted) {
    const px = sx(t.x, t.y), py = sy(t.x, t.y);
    const pad = ART_W * view.scale;
    if (px < -pad || py < -pad || px > cssW + pad || py > cssH + pad) continue;
    drawTileUI(t, t.id === r.cur);
  }

  drawBlockedArrows();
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

  // 小地图用同一套等距投影：图上的方位与画布一致
  const b = projectedBounds();
  const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
  const s = Math.min((miniW - 12) / bw, (miniH - 12) / bh);
  const ox = (miniW - bw * s) / 2 - b.minX * s;
  const oy = (miniH - bh * s) / 2 - b.minY * s;
  miniTransform = { s, ox, oy };
  const mx = (wx: number, wy: number) => projX(wx, wy) * s + ox;
  const my = (wx: number, wy: number) => projY(wx, wy) * s + oy;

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
      mctx.moveTo(mx(t.x, t.y), my(t.x, t.y));
      mctx.lineTo(mx(o.x, o.y), my(o.x, o.y));
      mctx.stroke();
    }
  }

  for (const t of r.board) {
    if (!t.explored) continue;
    mctx.beginPath();
    mctx.arc(mx(t.x, t.y), my(t.x, t.y), t.kind === 'gate' ? 3.6 : 2.6, 0, Math.PI * 2);
    mctx.fillStyle = NODE_COLOR[t.kind];
    mctx.fill();
  }

  // 相机视口框（camX/camY 是投影坐标，直接对齐）
  const vw = cssW / view.scale * s, vh = cssH / view.scale * s;
  mctx.strokeStyle = 'rgba(87,217,200,.7)';
  mctx.lineWidth = 1;
  mctx.setLineDash([3, 3]);
  mctx.strokeRect(view.camX * s + ox - vw / 2, view.camY * s + oy - vh / 2, vw, vh);
  mctx.setLineDash([]);

  const cur = curTile();
  mctx.fillStyle = '#ffffff';
  mctx.shadowColor = '#57d9c8';
  mctx.shadowBlur = 7;
  mctx.beginPath();
  mctx.arc(mx(cur.x, cur.y), my(cur.x, cur.y), 3.4, 0, Math.PI * 2);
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

  if (heroReady()) {
    const img = heroImg!;
    for (const [i, color] of affixColors().entries()) {
      ctx.beginPath();
      ctx.arc(48, 52, 40 + i * 4, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.28 / (1 + i * 0.6);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const h = 84, w = h * (img.width / img.height);
    ctx.drawImage(img, 48 - w / 2, 90 - h, w, h);
  } else {
    drawCharacter(ctx, 48, 48, 62, equippedColors(), affixColors());
  }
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

/** 点击位置落在哪个可移动的相邻格上（格子本身或连线方向） */
export function pickMoveTarget(clientX: number, clientY: number): number | null {
  if (!G.run.active || G.run.pendingMp <= 0) return null;
  const p = screenToWorld(clientX, clientY);
  const from = curTile();
  const opts: { id: number; angle: number }[] = [...moveOptions(), ...blockedOptions()];
  let best: number | null = null;
  let bestD = BOARD.colGap * 0.55;
  for (const o of opts) {
    const to = G.run.board[o.id];
    const arrowX = from.x + (to.x - from.x) * 0.78;
    const arrowY = from.y + (to.y - from.y) * 0.78;
    const d = Math.min(
      Math.hypot(p.x - to.x, p.y - to.y),
      Math.hypot(p.x - arrowX, p.y - arrowY),
    );
    if (d < bestD) { bestD = d; best = o.id; }
  }
  return best;
}

/** 按方向键选路：在**投影后**的屏幕上找方向最接近的相邻格（等距下 ↑ 是屏幕右上） */
export function pickMoveByDir(dx: number, dy: number): number | null {
  const opts: { id: number; angle: number }[] = [...moveOptions(), ...blockedOptions()];
  if (!opts.length) return null;
  const from = curTile();
  const want = Math.atan2(dy, dx);
  let best = opts[0].id, bestD = Infinity;
  for (const o of opts) {
    const to = G.run.board[o.id];
    const a = Math.atan2(projY(to.x, to.y) - projY(from.x, from.y), projX(to.x, to.y) - projX(from.x, from.y));
    let d = Math.abs(a - want);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d < bestD) { bestD = d; best = o.id; }
  }
  return best;
}

export { ringOfLayer };
