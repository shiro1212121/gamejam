import {
  AFFIX_MAP, BASE, DICE_MAP, DICE_TYPE_LABEL, EQUIP_SLOTS, EVENTS, EVENT_MAP,
  DICE_FACE_ART, FACE_ICON, FACE_LABEL, ITEM_MAP, QUIZ, RINGS, SLOT_LABEL, TECHNIQUES, TECHNIQUE_MAP,
  UPGRADE_DEFS, assetUrl, faceKindOfGlyph, itemSize,
} from './config';
import { conditionLabel, effectLabel } from './technique';
import { GAME_SPEC, SPEC_VERSION } from './spec';
import {
  G, activeTechniques, affixSlots, availableAffixes, bagCells, bagCols, bagRows, bagUsedCells,
  canFitItem, defOf, equippedInstances, hasDoorCost, playerPower, rareShare, techniqueSlots, upgradeCapReached, vaultSlots,
} from './state';
import {
  adjacentDoors, combatDicePool, curTile, dicePool, doorCostLabel, entryCost,
  pendingDiscoverDoor, ringName,
} from './board';
import { isPlayerOffscreen, renderAll, renderPaperdoll } from './render';
import type {
  BoardDoor, CombatState, DeathCause, EquipSlot, EventDef, FleeCheckState,
  ItemInstance, ItemDef, RollDieView, TileKind,
} from './types';

export interface UIActions {
  onQuizPick(step: number, affix: string): void;
  onSelectRing(ring: number): void;
  onStartRun(ring: number): void;
  onUpgrade(key: 'affix' | 'bag' | 'vault' | 'rare' | 'technique'): void;
  onStashClick(uid: string): void;
  onVaultClick(uid: string): void;
  /** 拖拽落点：装备槽 / 背包网格 / 地面 */
  onDropItem(uid: string, target: EquipSlot | 'bag' | 'ground'): void;
  onUnequip(slot: EquipSlot): void;
  onAffixClick(id: string): void;
  onTechniqueClick(id: string): void;
  onCombatRoll(): void;
  onCombatFlee(): void;
  onCombatClose(): void;
  onFleeRoll(): void;
  onFleeFight(): void;
  onFleeContinue(): void;
  onEventPick(index: number): void;
  onMoveRoll(): void;
  onSearchRoll(): void;
  onPickMove(id: number): void;
  onOpenDoor(key: string): void;
  onExtract(): void;
  onOpenBase(): void;
  onReset(): void;
  onShowSpec(): void;
  onFocus(): void;
  onOpenBag(): void;
  onDiscard(uid: string): void;
  onCompact(): void;
  onRetryPickup(): void;
}

let A: UIActions;
let selectedRing = 0;
let toastTimer = 0;
let tipEl: HTMLDivElement | null = null;

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** 图标字段：art/... 渲染成图片，其余按原来的字形符号输出 */
function iconHtml(icon: string): string {
  if (icon && icon.startsWith('art/')) {
    return `<img class="art-icon" src="${esc(assetUrl(icon))}" alt="" draggable="false">`;
  }
  return esc(icon || '');
}

export function setSelectedRing(r: number): void { selectedRing = r; }
export function getSelectedRing(): number { return selectedRing; }

export function initUI(actions: UIActions): void {
  A = actions;
  document.addEventListener('click', onClick);
  document.addEventListener('mouseover', onHover);
  document.addEventListener('mouseout', onOut);
  document.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && logOpen) setLogOpen(false);
  });
  $('legend').innerHTML = `
    <span><i style="background:#8fe08a"></i>撤离点</span>
    <span><i style="background:#ff7a72"></i>敌人</span>
    <span><i style="background:#b79bff"></i>异步对手</span>
    <span><i style="background:#57d9c8"></i>事件</span>
    <span><i style="background:#ff9b6b"></i>Boss 门</span>
    <span><i style="background:#d9a45e"></i>普通门</span>
    <span><i style="background:#a98bd6"></i>暗门</span>
    <span><i style="background:#f0b560"></i>待搜物品</span>`;
  const orb = $('orb-dice');
  if (orb) orb.innerHTML = diceSVG('➜');
}

// ---------------------------------------------------------------- 事件委托
function onClick(e: MouseEvent): void {
  if (Date.now() < suppressClickUntil) return;   // 拖拽结束后的 click 不算点击
  const t = e.target as HTMLElement;
  const el = t.closest('[data-act]') as HTMLElement | null;
  if (!el) return;
  const act = el.dataset.act!;
  const val = el.dataset.val || '';
  // 掷骰动画期间吞掉一切界面点击，避免流程串台（调试窗口不受限）
  if (isRolling() && act !== 'close' && act !== 'toggle-log' && act !== 'close-log') return;
  switch (act) {
    case 'quiz': A.onQuizPick(Number(el.dataset.step), val); break;
    case 'ring': A.onSelectRing(Number(val)); break;
    case 'start': A.onStartRun(Number(val)); break;
    case 'upgrade': A.onUpgrade(val as 'affix' | 'bag' | 'vault' | 'rare' | 'technique'); break;
    case 'stash': A.onStashClick(val); break;
    case 'vault': A.onVaultClick(val); break;
    case 'unequip': A.onUnequip(val as EquipSlot); break;
    case 'affix': A.onAffixClick(val); break;
    case 'technique': A.onTechniqueClick(val); break;
    case 'combat-roll': A.onCombatRoll(); break;
    case 'combat-flee': A.onCombatFlee(); break;
    case 'combat-close': A.onCombatClose(); break;
    case 'flee-roll': A.onFleeRoll(); break;
    case 'flee-fight': A.onFleeFight(); break;
    case 'flee-continue': A.onFleeContinue(); break;
    case 'event': A.onEventPick(Number(val)); break;
    case 'move-roll': A.onMoveRoll(); break;
    case 'search-roll': A.onSearchRoll(); break;
    case 'pick-move': A.onPickMove(Number(val)); break;
    case 'open-door': A.onOpenDoor(val); break;
    // 门提示弹窗里的「开门」：先关弹窗，否则 openDoor() 的 canAct() 会被 modalOpen() 拦下
    case 'door-open': closeModal(); A.onOpenDoor(val); break;
    case 'extract': A.onExtract(); break;
    case 'open-base': A.onOpenBase(); break;
    case 'reset': A.onReset(); break;
    case 'spec': A.onShowSpec(); break;
    case 'focus': A.onFocus(); break;
    case 'open-bag': A.onOpenBag(); break;
    case 'discard': A.onDiscard(val); break;
    case 'compact': A.onCompact(); break;
    case 'retry-pickup': A.onRetryPickup(); break;
    case 'toggle-log': toggleLog(); break;
    case 'close-log': closeLog(); break;
    case 'close':
      closeModal();
      // 局外从规格等弹窗关闭时回到营地：顶栏的「局外」按钮已移除，不能卡在空舞台
      if (G.save.quizDone && !G.run.active) showBase();
      break;
  }
}

function findItem(uid: string): ItemInstance | null {
  return G.run.bag.find(i => i.uid === uid)
    || equippedInstances().find(i => i.uid === uid)
    || G.save.stash.find(i => i.uid === uid)
    || G.save.vault.find(i => i.uid === uid) || null;
}

/** 一件装备可提供多枚骰子；这里列出它们各自的类型 */
function diceSummary(d: ItemDef): string {
  const names = (d.diceIds || []).map(id => DICE_MAP[id]).filter(Boolean);
  return names.length ? names.map(x => `${DICE_TYPE_LABEL[x.type]}(${x.name})`).join(' + ') : '无骰';
}

function onHover(e: MouseEvent): void {
  const t = e.target as HTMLElement;
  const el = t.closest('[data-item]') as HTMLElement | null;
  if (!el) return;
  const inst = findItem(el.dataset.item!);
  if (!inst) return;
  const d = defOf(inst);
  const sz = itemSize(d);
  const kindTxt = d.kind === 'material' ? '养成材料' : d.kind === 'consumable' ? '消耗品' : SLOT_LABEL[d.slot!] || '装备';
  const sizeTxt = d.kind === 'consumable' ? '不占背包' : `占 ${sz.w}×${sz.h} 格`;
  const packTxt = d.slot === 'backpack' && d.bagCols && d.bagRows ? ` · 装备后背包 ${d.bagCols}×${d.bagRows}` : '';
  const footTxt = d.kind === 'equipment'
    ? (d.slot === 'backpack' ? '拖入上方「背包」栏生效 · 拖出背包丢在原地' : '拖入上方对应装备栏生效 · 拖出背包丢在原地')
    : '搜到即生效';
  showTip(
    `<b>${esc(d.name)}</b> <span class="rar">[${d.rarity === 'epic' ? '史诗' : d.rarity === 'rare' ? '稀有' : '普通'} · ${kindTxt} · ${sizeTxt}${packTxt}]</span><br>${esc(d.desc)}${d.kind === 'material' ? `<br>养成价值 <b>${d.materialValue}</b>` : d.kind === 'consumable' ? `<br>回复 <b>${d.manaRestore}</b> 灵力 · 不占背包` : `<br><span style="color:#8fb3c4">提供 ${d.slot === 'backpack' ? '更大的背包空间' : diceSummary(d)}</span>`}<br>${footTxt}`,
    e.clientX, e.clientY,
  );
}
function onOut(e: MouseEvent): void {
  const t = e.target as HTMLElement;
  if (t.closest('[data-item]')) hideTip();
}
function showTip(html: string, x: number, y: number): void {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tooltip'; document.body.appendChild(tipEl); }
  tipEl.innerHTML = html;
  tipEl.style.display = 'block';
  tipEl.style.left = `${Math.min(x + 14, window.innerWidth - 280)}px`;
  tipEl.style.top = `${Math.min(y + 14, window.innerHeight - 130)}px`;
}
function hideTip(): void { if (tipEl) tipEl.style.display = 'none'; }

// ---------------------------------------------------------------- 背包道具拖拽
/** 拖拽状态：从背包拖到装备栏 / 拖出背包丢到地上；装备栏拖回背包 / 拖出丢到地上 */
let dragState: {
  uid: string;
  from: 'bag' | 'equip';
  slot?: EquipSlot;
  startX: number;
  startY: number;
  active: boolean;
  ghost: HTMLDivElement | null;
  hoverEl: HTMLElement | null;
} | null = null;
let suppressClickUntil = 0;

function dragTargetAt(x: number, y: number): { target: EquipSlot | 'bag' | 'ground'; el: HTMLElement | null } {
  const under = document.elementFromPoint(x, y) as HTMLElement | null;
  if (under) {
    const slotEl = under.closest('.eslot[data-slot]') as HTMLElement | null;
    if (slotEl) return { target: slotEl.dataset.slot as EquipSlot, el: slotEl };
    const grid = under.closest('.bag-grid-v2') as HTMLElement | null;
    if (grid) return { target: 'bag', el: grid };
  }
  return { target: 'ground', el: null };
}

function setDropHover(el: HTMLElement | null): void {
  if (!dragState) return;
  if (dragState.hoverEl === el) return;
  dragState.hoverEl?.classList.remove('drop-hover');
  dragState.hoverEl = el;
  el?.classList.add('drop-hover');
}

function onPointerDown(e: PointerEvent): void {
  if (e.button !== 0 || !bagIsOpen()) return;
  const t = e.target as HTMLElement;
  if (t.closest('.bi-del')) return;
  const el = t.closest('[data-item]') as HTMLElement | null;
  if (!el) return;
  const uid = el.dataset.item;
  if (!uid) return;
  const grid = el.closest('.bag-grid-v2');
  const eslot = el.closest('.eslot') as HTMLElement | null;
  if (!grid && !eslot?.classList.contains('filled')) return;
  if (!findItem(uid)) return;
  dragState = {
    uid,
    from: grid ? 'bag' : 'equip',
    slot: eslot?.dataset.slot as EquipSlot | undefined,
    startX: e.clientX,
    startY: e.clientY,
    active: false,
    ghost: null,
    hoverEl: null,
  };
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
}

function onPointerMove(e: PointerEvent): void {
  const st = dragState;
  if (!st) return;
  if (!st.active) {
    if (Math.hypot(e.clientX - st.startX, e.clientY - st.startY) < 6) return;
    st.active = true;
    hideTip();
    const inst = findItem(st.uid);
    const d = inst ? defOf(inst) : null;
    const g = document.createElement('div');
    g.className = 'drag-ghost';
    g.innerHTML = d ? `<span class="dg-ic">${iconHtml(d.icon)}</span><span>${esc(d.name)}</span>` : '';
    document.body.appendChild(g);
    st.ghost = g;
    document.body.classList.add('item-dragging');
  }
  if (st.ghost) {
    st.ghost.style.left = `${e.clientX}px`;
    st.ghost.style.top = `${e.clientY}px`;
  }
  const { target, el } = dragTargetAt(e.clientX, e.clientY);
  if (st.from === 'equip') setDropHover(target === 'bag' ? el : null);
  else setDropHover(target === 'bag' ? null : el);
  e.preventDefault();
}

function onPointerUp(e: PointerEvent): void {
  const st = dragState;
  if (!st) return;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointercancel', onPointerUp);
  st.ghost?.remove();
  st.hoverEl?.classList.remove('drop-hover');
  document.body.classList.remove('item-dragging');
  dragState = null;
  if (!st.active) return;
  suppressClickUntil = Date.now() + 350;
  const { target } = dragTargetAt(e.clientX, e.clientY);
  if (st.from === 'bag') {
    if (target === 'bag') return;               // 放回背包网格：不变
    A.onDropItem(st.uid, target);
  } else {
    if (target === st.slot) return;             // 放回原槽位：不变
    A.onDropItem(st.uid, target === 'bag' ? 'bag' : 'ground');
  }
}

// ---------------------------------------------------------------- modal 基础
export function modal(inner: string, wide = false): void {
  hideTip();
  $('modal-root').innerHTML = `<div class="veil"><div class="card${wide ? ' wide' : ''}">${inner}</div></div>`;
}
export function closeModal(): void { $('modal-root').innerHTML = ''; hideTip(); }
export function toast(text: string): void {
  const el = $('stage-toast');
  el.textContent = text;
  el.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 1900);
}

// ---------------------------------------------------------------- 日志窗口（调试用）
let logOpen = false;

/** 行动日志只给开发调试用：默认隐藏，点顶栏「日志」按钮（或 L 键）才打开 */
export function toggleLog(): void { setLogOpen(!logOpen); }
export function closeLog(): void { setLogOpen(false); }
export function isLogOpen(): boolean { return logOpen; }

function setLogOpen(open: boolean): void {
  logOpen = open;
  const w = document.getElementById('log-window');
  if (!w) return;
  w.classList.toggle('hidden', !open);
  document.getElementById('btn-log')?.classList.toggle('on', open);   // 小地图标题栏里的静态按钮
  if (open) renderLog();   // 打开时立刻补一次最新日志
}

// ---------------------------------------------------------------- d6 六面骰
/**
 * 静态骰子：等距视角的六面骰（立方体）。
 * 正面是正对玩家的正方形，显示当前图标；顶面 / 右侧面用平行四边形做出立体感，
 * 各带一个装饰性金色符文。配色沿用深色墨绿 / 黑 + 金色描边。
 * 骰面上没有数字，只有图标（与玩法一致）。投掷动画里则是真正的 CSS 3D 立方体。
 */
let diceSeq = 0;
const ROLL_SYMBOLS = ['➜', '⚔', '⛨', '⌕', '✚', '✦', '◇', '◈', '≈', '△', '·'];

export function diceSVG(icon: string, dim = false): string {
  const id = `d6${++diceSeq}`;
  const gold = dim ? '#8b979b' : '#f0d18a';
  const edge = dim ? '#8a7448' : '#d9b45f';
  // 等距立方体的三个可见面
  const front = '16,30 72,30 72,86 16,86';
  const top = '16,30 72,30 88,14 32,14';
  const right = '72,30 88,14 88,70 72,86';
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="fr${id}" x1="0.1" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="${dim ? '#3a4e50' : '#6b8b8c'}"/>
        <stop offset="0.45" stop-color="${dim ? '#243234' : '#3d5758'}"/>
        <stop offset="1" stop-color="#0e1b20"/>
      </linearGradient>
      <linearGradient id="tp${id}" x1="0" y1="0" x2="0.7" y2="1">
        <stop offset="0" stop-color="${dim ? '#4c6264' : '#8fb1b0'}"/>
        <stop offset="1" stop-color="${dim ? '#243234' : '#335052'}"/>
      </linearGradient>
      <linearGradient id="rt${id}" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="${dim ? '#1c2a2c' : '#2c4749'}"/>
        <stop offset="1" stop-color="#081215"/>
      </linearGradient>
      <linearGradient id="gd${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffeab0"/><stop offset="1" stop-color="${gold}"/>
      </linearGradient>
    </defs>
    <ellipse cx="52" cy="91" rx="33" ry="4.5" fill="rgba(0,0,0,.42)"/>
    <polygon points="${top}" fill="url(#tp${id})" stroke="${edge}" stroke-opacity=".72" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="${right}" fill="url(#rt${id})" stroke="${edge}" stroke-opacity=".72" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="${front}" fill="url(#fr${id})" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="20,34 68,34 68,82 20,82" fill="none" stroke="${edge}" stroke-opacity=".26" stroke-width="1"/>
    <polyline points="16,30 32,14 88,14" fill="none" stroke="rgba(255,235,180,.34)" stroke-width="1.2"/>
    <text x="52" y="22" text-anchor="middle" dominant-baseline="central" font-size="9" fill="${edge}" fill-opacity=".8">◈</text>
    <text x="80" y="50" text-anchor="middle" dominant-baseline="central" font-size="9" fill="${edge}" fill-opacity=".7">⌁</text>
    ${(() => {
      const kind = faceKindOfGlyph(icon);
      const art = kind ? DICE_FACE_ART[kind] : undefined;
      if (art) {
        return `<image href="${esc(assetUrl(art))}" x="24" y="38" width="40" height="40"
          preserveAspectRatio="xMidYMid meet" opacity="${dim ? '.55' : '1'}"/>`;
      }
      return `<text class="dice-symbol" x="44" y="58" text-anchor="middle" dominant-baseline="central"
        font-size="30" font-weight="700" fill="url(#gd${id})" stroke="rgba(0,0,0,.6)" stroke-width=".9" paint-order="stroke">${icon}</text>`;
    })()}
  </svg>`;
}

/** 3D 骰子某一面的内容：配置了骰面美术就用图片，否则用符号 */
function symbolHtml(sym: string): string {
  const kind = faceKindOfGlyph(sym);
  const art = kind ? DICE_FACE_ART[kind] : undefined;
  if (art) return `<img class="d3-art" src="${esc(assetUrl(art))}" alt="" draggable="false">`;
  return esc(sym);
}

// ---------------------------------------------------------------- 掷骰动画（CSS 3D 六面骰）
export interface DiceRollAnim {
  type: 'move' | 'search';
  views: RollDieView[];
  total: number;
  label: string;
  onDone: () => void;
}

/** 立方体 6 个面在 DOM 里的顺序，与 board.ts 里 faces[0..5] 一一对应 */
const D6_FACES = ['front', 'back', 'right', 'left', 'top', 'bottom'];
/** 翻滚动画时长（与 CSS 的 d3Roll / diceTumble 一致）/ 停稳后停留时长 */
const ROLL_ANIM_MS = 1150;
const ROLL_STAGGER_MS = 85;
const ROLL_REVEAL_HOLD_MS = 760;

let rollActive = false;
let rollTimers: number[] = [];
let rollCallback: (() => void) | null = null;
let rollSeq = 0;
let rollViews: RollDieView[] = [];
let rollLabel = '';
let rollTotal = 0;
let rollDiceCount = 0;
let rollRevealed = 0;
let rollTotalShown = false;

export function isRolling(): boolean { return rollActive; }
export function skipDiceRoll(): void {
  if (!rollActive) return;
  revealAllDice();
  endRoll();
}

function sixFaces(v?: RollDieView): string[] {
  const src = v?.faces?.length ? v.faces : ROLL_SYMBOLS;
  return Array.from({ length: 6 }, (_, i) => src[i % src.length] || '·');
}

/** 一颗真正的 3D 六面骰：6 个面用 rotate + translateZ 拼成立方体。
 *  翻滚期间正面留空、其余面显示随机符号；停稳后正面才「漏出」结果图标。 */
function d6CubeHTML(delayMs: number, rand: () => string): string {
  return `<div class="d3-scene"><div class="d3-cube" style="animation-delay:${delayMs}ms">${
    D6_FACES.map((c, i) => `<div class="d3-face ${c}"><span class="d3-sym">${i === 0 ? '' : symbolHtml(rand())}</span></div>`).join('')
  }</div></div>`;
}

/**
 * 某一颗骰子自然停稳（animationend）后调用：写回真实的 6 个面，
 * 并让正面淡入结果图标。不再由 JS 定时「切」结果，所以没有硬切感。
 */
function revealDie(i: number): void {
  if (!rollActive) return;
  const host = $('roll-layer');
  if (!host) return;
  const el = host.querySelectorAll<HTMLElement>('.roll-die')[i];
  if (!el || el.dataset.revealed === '1') return;
  el.dataset.revealed = '1';
  const v = rollViews[i];
  const faces = sixFaces(v);
  // 把投中的那一面换到正面（此时骰子正对玩家，其余 5 面不可见）
  if (v) {
    const k = Math.min(5, Math.max(0, v.faceIndex));
    const t = faces[k]; faces[k] = faces[0]; faces[0] = t;
  }
  el.querySelectorAll<HTMLElement>('.d3-sym').forEach((s, j) => {
    const sym = faces[j] || '·';
    s.innerHTML = symbolHtml(sym);
    s.parentElement?.classList.toggle('d3-blank', sym === '·');
  });
  el.classList.remove('rolling');
  el.classList.add('revealed', v && v.hit ? 'd6-hit' : 'd6-miss');
  rollRevealed += 1;
  if (rollRevealed >= rollDiceCount) onAllRevealed(host);
}

function revealAllDice(): void {
  const host = $('roll-layer');
  if (!host) return;
  host.querySelectorAll<HTMLElement>('.roll-die').forEach((_, i) => revealDie(i));
}

/** 全部骰子停稳 → 弹出总点数 → 停留一会儿再收起 */
function onAllRevealed(host: HTMLElement): void {
  if (rollTotalShown || !rollActive) return;
  rollTotalShown = true;
  const tot = document.getElementById('roll-total');
  if (tot) { tot.textContent = `${rollLabel} +${rollTotal}`; tot.classList.add('show'); }
  host.querySelector('.roll-stage')?.classList.add('settled');
  rollTimers.push(window.setTimeout(() => endRoll(), ROLL_REVEAL_HOLD_MS));
}

function endRoll(): void {
  if (!rollActive) return;
  rollActive = false;
  for (const t of rollTimers) { window.clearTimeout(t); window.clearInterval(t); }
  rollTimers = [];
  rollViews = [];
  const host = $('roll-layer');
  const seq = ++rollSeq;
  if (host) {
    host.classList.remove('active');
    host.classList.add('out');
    host.onclick = null;
    window.setTimeout(() => {
      if (seq !== rollSeq || rollActive) return;
      host.classList.remove('out');
      host.innerHTML = '';
    }, 250);
  }
  const cb = rollCallback;
  rollCallback = null;
  cb?.();
}

/**
 * 参考 Loader_104 的 3D 骰子：6 面立方体由 CSS 动画「先快后慢」连续减速到自然停稳，
 * 定格角度为正对（只露一个面）；停稳瞬间（animationend）才让正面漏出结果图标。
 * 点击可跳过，动画期间锁输入。
 */
export function playDiceRoll(o: DiceRollAnim): void {
  const host = $('roll-layer');
  if (!host) { o.onDone(); return; }
  if (rollActive) endRoll();
  rollSeq += 1;
  rollActive = true;
  rollCallback = o.onDone;
  rollViews = o.views;
  rollLabel = o.label;
  rollTotal = o.total;
  rollRevealed = 0;
  rollTotalShown = false;
  const n = Math.max(1, o.views.length);
  rollDiceCount = n;
  const rand = () => ROLL_SYMBOLS[Math.floor(Math.random() * ROLL_SYMBOLS.length)];
  host.classList.remove('out');
  host.innerHTML = `<div class="roll-stage ${o.type}">
    <div class="roll-title">${o.type === 'move' ? '投掷移动骰' : '投掷搜集骰'}</div>
    <div class="roll-dice">${Array.from({ length: n }, (_, i) => {
      const d = i * ROLL_STAGGER_MS;
      return `<div class="roll-die rolling" style="animation-delay:${d}ms">${d6CubeHTML(d, rand)}</div>`;
    }).join('')}</div>
    <div class="roll-total" id="roll-total"></div>
    <div class="roll-hint">点击任意处可跳过</div>
    <div class="roll-shock"></div>
  </div>`;
  host.classList.add('active');
  host.onclick = () => skipDiceRoll();

  // 关键：等每颗骰子自己停稳才漏出图标，不在翻滚途中被硬切
  host.querySelectorAll<HTMLElement>('.d3-cube').forEach((cube, i) => {
    cube.addEventListener('animationend', ev => {
      if (ev.target === cube && ev.animationName === 'd3Roll') revealDie(i);
    });
  });

  // 翻滚中的骰面翻变：间隔越来越长，跟随减速；正面始终留空
  let gap = 55;
  const flick = (): void => {
    host.querySelectorAll<HTMLElement>('.roll-die.rolling').forEach(el => {
      el.querySelectorAll<HTMLElement>('.d3-face:not(.front) .d3-sym').forEach(s => { s.innerHTML = symbolHtml(rand()); });
    });
    gap = Math.min(280, gap * 1.2);
    rollTimers.push(window.setTimeout(flick, gap));
  };
  rollTimers.push(window.setTimeout(flick, gap));

  // 兜底：极端情况下 animationend 未派发，也保证流程不会卡住
  rollTimers.push(window.setTimeout(() => {
    if (rollActive) revealAllDice();
  }, ROLL_ANIM_MS + (n - 1) * ROLL_STAGGER_MS + 160));
}

/** 获得道具的浮动 tips：显示「获得了 XXX」，自动装入背包后弹出 */
export function showLootTips(defIds: string[]): void {
  const host = $('loot-tips');
  if (!host || !defIds.length) return;
  for (const id of defIds) {
    const d = ITEM_MAP[id];
    if (!d) continue;
    const sz = itemSize(d);
    const el = document.createElement('div');
    el.className = 'loot-tip';
    el.dataset.rarity = d.rarity;
    const sub = d.kind === 'consumable'
      ? '已使用 · 回复灵力'
      : `占 ${sz.w}×${sz.h} 格 · 已放入背包`;
    el.innerHTML = `<span class="lt-icon">${iconHtml(d.icon)}</span><span class="lt-txt">获得了 <b>${esc(d.name)}</b><small>${sub}</small></span>`;
    host.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 320);
    }, 2300);
  }
  while (host.children.length > 5) host.firstElementChild?.remove();
}

// ---------------------------------------------------------------- HUD
/** 更新一根柱状血管：数值 + 液面高度 + 低值脉动 */
function renderVital(kind: 'hp' | 'mana', cur: number, max: number, active: boolean): void {
  const host = $(`vital-${kind}`);
  const num = $(`${kind}-num`);
  const fluid = $(`${kind}-fluid`);
  const pct = active && max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  num.textContent = active ? `${cur}/${max}` : '—';
  fluid.style.height = `${pct}%`;
  host.classList.toggle('empty', active && pct <= 0);
  host.classList.toggle('low', active && pct > 0 && pct < (kind === 'hp' ? 35 : 25));
}

export function renderHUD(): void {
  const r = G.run;
  const onExtract = r.active && curTile()?.kind === 'extract' && !curTile()?.cleared;
  // 上方状态栏已去掉：只剩左下 / 右下的柱状血管；背包格数、所在位置、材料、强度一律不显示
  renderVital('hp', r.hp, r.maxHp, r.active);
  renderVital('mana', r.mana, r.maxMana, r.active);

  const pending = r.active && r.pendingMp > 0;
  const rolling = isRolling();
  const t = r.active ? curTile() : null;
  // 有道具、或本格有「道具已搜完才显现」的暗门待发现，都能搜（装不下的道具留在原地）
  const canSearch = !!t && (t.loot.length > 0 || !!pendingDiscoverDoor(t.id));

  const btnMove = $('btn-move') as HTMLButtonElement | null;
  if (btnMove) {
    btnMove.disabled = !r.active || pending || rolling;
    btnMove.classList.toggle('rolling', rolling);
  }
  const btnSearch = $('btn-search') as HTMLButtonElement | null;
  if (btnSearch) btnSearch.disabled = !r.active || pending || rolling || !canSearch;

  const btnExtract = $('btn-extract') as HTMLButtonElement | null;
  if (btnExtract) {
    // 撤离按钮只有到达了撤离点才出现
    btnExtract.classList.toggle('hidden', !onExtract);
    btnExtract.disabled = !onExtract || rolling;
    btnExtract.classList.toggle('ready', !!onExtract);
  }

  const focusBtn = $('btn-focus') as HTMLButtonElement | null;
  if (focusBtn) focusBtn.classList.toggle('show', r.active && isPlayerOffscreen());

  const fab = $('btn-bag');
  if (fab) fab.classList.toggle('hidden', !r.active);   // 局外没有网格背包，按钮只在局内出现

  $('stage-hint').textContent = r.active
    ? (rolling
      ? '骰子还在翻滚…'
      : pending
        ? `已投出 ${r.pendingMp} 点移动力 · 点蓝色连线相连的地块移动（数字键 / 方向键也行）`
        : r.mana <= 0
          ? '灵力已耗尽 · 每动一次都会掉血，快找灵力丹或撤离'
          : '① 点左下角圆形「移动」投移动骰 → ② 点相连地块移动 · 搜集按 F · B 开背包')
    : '在营地里配置装备与词条，然后进入棋盘';

  // 骰池速览
  const poolEl = $('dice-pools');
  if (poolEl) {
    const cd = r.active ? combatDicePool() : [];
    const nAtk = cd.filter(d => d.type === 'attack').length;
    const nDef = cd.filter(d => d.type === 'defense').length;
    poolEl.innerHTML = r.active
      ? `<span class="dp" style="--c:#ff7a72">攻 ${nAtk}</span>
         <span class="dp" style="--c:#6fb7ff">防 ${nDef}</span>
         <span class="dp" style="--c:#57d9c8">移 ${dicePool('move').length}</span>
         <span class="dp" style="--c:#f0b560">搜 ${dicePool('search').length}</span>
         <span class="dim">战斗骰 ${cd.length} 枚</span>`
      : '';
  }
}

// ---------------------------------------------------------------- 骰子托盘 / 当前格子
export function renderDice(): void {
  const el = $('dice-tray');
  const r = G.run;
  // 移动骰不再弹底部托盘：掷骰动画给出点数，左上提示 + 世界里变蓝的连线指示可走方向，直接点地块移动
  if (!r.active || !r.lastRoll || r.lastRoll.type === 'move') {
    el.innerHTML = '';
    el.classList.remove('show');
    return;
  }
  const rl = r.lastRoll;
  const dice = rl.dice.map(d =>
    `<span class="dt-die ${d.hit ? 'hit' : 'miss'}" style="--dc:${d.color}">
      ${diceSVG(d.icon, !d.hit)}<small>${esc(d.name)}</small></span>`).join('');

  el.innerHTML = `<div class="dt-inner">
    <div class="dt-head">
      <span class="dt-tag sc">搜集骰</span>
      <span class="dt-total">搜集进度 <b>+${rl.total}</b></span>
      <span class="dt-note">${esc(rl.note)}</span>
    </div>
    <div class="dt-dice">${dice}</div>
    ${rl.found && rl.found.length ? `<div class="dt-found">${rl.found.map(id => {
      const d = ITEM_MAP[id];
      return `<span class="dt-found-item" data-rarity="${d.rarity}">${iconHtml(d.icon)} ${esc(d.name)}</span>`;
    }).join('')}</div>` : ''}
  </div>`;
  el.classList.add('show');
}

export function renderTileCard(): void {
  const el = $('tile-card');
  const r = G.run;
  if (!r.active) {
    el.innerHTML = `<div class="dim" style="font-size:11px;line-height:1.7">还没有进入棋盘。<br>在营地里选择起始圈层后进入。</div>`;
    return;
  }
  const t = curTile();
  const kindLabel: Record<TileKind, string> = {
    start: '起点', empty: '空地', enemy: '敌人', ghost: '异步对手',
    event: '随机事件', gate: 'Boss 门', extract: '撤离点',
  };
  const next = t.loot[0];
  const pct = next ? Math.min(100, Math.round((t.searchProgress / next.need) * 100)) : 100;
  const hiddenDoor = pendingDiscoverDoor(t.id);
  const doorPct = hiddenDoor ? Math.min(100, Math.round((hiddenDoor.discoverProgress / hiddenDoor.searchNeed) * 100)) : 0;
  const items = t.loot.length
    ? t.loot.map(l => {
      const d = ITEM_MAP[l.id];
      const sz = itemSize(d);
      const dropped = l.need <= t.searchProgress;
      return `<div class="tc-item ${dropped ? 'dropped' : ''}"><span>${iconHtml(d.icon)}</span><span class="nm">${esc(d.name)}${l.count > 1 ? ` <em>×${l.count}</em>` : ''}${d.manaRestore ? ` <em>+${d.manaRestore} 灵力</em>` : d.kind === 'consumable' ? '' : ` <i class="sz">${sz.w}×${sz.h}</i>`}</span><span class="need">${dropped ? '可捡' : l.need}</span></div>`;
    }).join('')
    : `<div class="dim" style="font-size:10.5px">${hiddenDoor ? `东西搜空了，但墙缝里似乎藏着什么——继续搜集找出来（${hiddenDoor.discoverProgress} / ${hiddenDoor.searchNeed}）。` : t.found.length ? '已经搜空了。' : '这一格没有东西。'}</div>`;

  const used = bagUsedCells(), cells = bagCells();
  const doorRows = adjacentDoors().map(d => {
    const other = G.run.board[d.hostId === G.run.cur ? d.toId : d.hostId];
    const ok = hasDoorCost(d.cost);
    const name = d.kind === 'secret' ? '暗门' : '普通门';
    return `<div class="tc-door ${d.kind}">
      <span class="tc-door-ic">${d.kind === 'secret' ? '◈' : '▣'}</span>
      <span class="tc-door-txt"><b>${name} · 列 ${other.col} / 行 ${other.row}</b>
        <small>${d.opened ? '已开启 · 连接可通行' : `消耗 ${esc(doorCostLabel(d.cost))}`}</small></span>
      ${d.opened
        ? '<span class="tc-door-ok">通</span>'
        : `<button class="tc-door-btn ${ok ? 'ready' : ''}" data-act="open-door" data-val="${esc(d.key)}" ${ok ? '' : 'disabled'}>开门</button>`}
    </div>`;
  }).join('');
  el.innerHTML = `
    <div class="tc-head">
      <b>${kindLabel[t.kind]}</b>
      <span class="dim">列 ${t.col} / 行 ${t.row} · ${ringName(t.ring).split(' · ')[0]}</span>
    </div>
    ${next ? `<div class="tc-prog"><span>搜集进度 ${t.searchProgress} / ${next.need}</span><div class="bar"><i style="width:${pct}%;background:linear-gradient(90deg,#f0b560,#ffd98a)"></i></div></div>` : hiddenDoor ? `<div class="tc-prog"><span>搜寻暗门 ${hiddenDoor.discoverProgress} / ${hiddenDoor.searchNeed}</span><div class="bar"><i style="width:${doorPct}%;background:linear-gradient(90deg,#8b7bd8,#c3b5ff)"></i></div></div>` : ''}
    ${t.fled && !t.cleared ? `<div class="tc-fled">你从这里撤退过。再往前走时，可以投移动骰试着绕开（需 ${BASE.fleeMoveBase + t.tier * BASE.fleeMovePerTier} 点）。</div>` : ''}
    ${t.bypassed ? `<div class="tc-fled ok">已经绕开了它，这条路不再拦你。</div>` : ''}
    ${used >= cells ? `<div class="tc-fled">背包 ${used}/${cells} 格已满 · 放不下的东西会留在原地，回来还能捡。</div>` : ''}
    <div class="tc-list">${items}</div>
    ${doorRows ? `<div class="tc-doors">${doorRows}</div>` : ''}
    <div class="tc-foot dim">${t.explored ? '回头进入需 1 点移动力' : `进入需 ${entryCost(t)} 点移动力`}${t.found.length ? ` · 已拿走 ${t.found.length} 件` : ''}</div>`;
}

// ---------------------------------------------------------------- 背包弹窗
/** 当前格里「进度已到、但背包放不下」的物品 —— 用来提示替换 */
function stuckLoot(): string[] {
  if (!G.run.active) return [];
  const t = curTile();
  return t.loot
    .filter(l => l.need <= t.searchProgress && ITEM_MAP[l.id]?.kind !== 'consumable' && !canFitItem(l.id))
    .flatMap(l => Array.from({ length: Math.max(1, l.count) }, () => l.id));
}

/** 当前格里所有可以立刻捡的东西（含灵力丹） */
function pickupableLoot(): string[] {
  if (!G.run.active) return [];
  const t = curTile();
  return t.loot.filter(l => l.need <= t.searchProgress)
    .flatMap(l => Array.from({ length: Math.max(1, l.count) }, () => l.id));
}

function bagItemHTML(inst: ItemInstance): string {
  const d = defOf(inst);
  if (!d) return '';
  const { w, h } = itemSize(d);
  const x = inst.x ?? 0, y = inst.y ?? 0;
  return `<div class="bag-item" data-rarity="${d.rarity}"
      data-item="${inst.uid}"
      style="left:calc(${x} * var(--cell) + 3px);top:calc(${y} * var(--cell) + 3px);
             width:calc(${w} * var(--cell) - 6px);height:calc(${h} * var(--cell) - 6px)">
    <span class="bi-icon">${iconHtml(d.icon)}</span>
    ${w > 1 || h > 1 ? `<span class="bi-name">${esc(d.name)}</span>` : ''}
    <span class="bi-size">${w}×${h}</span>
    <button class="bi-del" data-act="discard" data-val="${inst.uid}" title="丢在脚下（腾出空间）">✕</button>
  </div>`;
}

export function bagIsOpen(): boolean { return !!document.getElementById('bag-modal'); }

/** 心法装配区：局内只读，局外可点选；容量由局外养成解锁 */
function techniquePanel(): string {
  const cap = techniqueSlots();
  const list = G.run.active ? G.run.techniques : G.save.techniques;
  const detail = (t: typeof TECHNIQUES[number]) =>
    `${t.name}：${conditionLabel(t.condition)} → ${t.effects.map(effectLabel).join('；')}`;
  if (!cap) return `<div class="dim" style="font-size:11px;line-height:1.6">尚未解锁心法。在营地「局外养成」里升级<b>心法容量</b>，才会开放第一个心法槽。</div>`;
  if (G.run.active) return `<div class="row" style="flex-wrap:wrap">${list.map(id => TECHNIQUE_MAP[id]).filter(Boolean)
    .map(t => `<span class="btn tiny primary" style="border-color:${t.color}55" title="${esc(detail(t))}">● ${esc(t.name)}</span>`).join('')
    || '<span class="dim" style="font-size:11px">本局未装配心法</span>'}</div>
    <div class="dim" style="font-size:10px;margin-top:4px">心法在营地里装配，进图后不可更换。</div>`;
  return `<div class="row" style="flex-wrap:wrap">${TECHNIQUES.map(t => {
    const on = list.includes(t.id);
    return `<button class="btn tiny ${on ? 'primary' : ''}" data-act="technique" data-val="${esc(t.id)}" title="${esc(detail(t))}" style="border-color:${t.color}55">${on ? '●' : '○'} ${esc(t.name)}</button>`;
  }).join('')}</div>
  <div class="dim" style="font-size:10px;margin-top:4px">已装配 ${list.length}/${cap}。悬停可看触发条件与效果；一次攻击掷骰满足条件即释放。</div>`;
}

/** 打开背包：网格背包 + 装备 / 纸娃娃 + 词条 + 心法，几块都在这一页 */
export function showBag(): void {
  const r = G.run;
  const cols = bagCols(), rows = bagRows(), cells = bagCells();
  const used = r.active ? bagUsedCells() : 0;
  const stuck = stuckLoot();
  const pickup = pickupableLoot();

  const noticeHTML = stuck.length
    ? `<div class="bag-notice">
        <b>⚠ 背包放不下 ${stuck.length} 件东西</b>
        <div class="bn-list">${stuck.map(id => {
          const d = ITEM_MAP[id]; const sz = itemSize(d);
          return `<span data-rarity="${d.rarity}">${iconHtml(d.icon)} ${esc(d.name)} <em>${sz.w}×${sz.h}</em></span>`;
        }).join('')}</div>
        <p>它们还留在原地，回来也还能捡。现在可以：点物品右上角 ✕ 丢到脚下腾出格子、点「整理背包」把大件重排出连续空位，
        再点「捡起留在原地的东西」。或直接关掉，先往前走。</p>
      </div>`
    : '';

  const gridCells = Array.from({ length: cells }, () => `<div class="bag-cell"></div>`).join('');
  const itemsHTML = (r.active ? r.bag : []).map(bagItemHTML).join('');

  const equipHTML = EQUIP_SLOTS.map(s => {
    const inst = r.active ? r.equipped[s] : null;
    const d = inst ? defOf(inst) : null;
    const extra = d && s === 'backpack' && d.bagCols && d.bagRows ? `<em>${d.bagCols}×${d.bagRows}</em>` : '';
    return `<div class="eslot ${d ? 'filled' : ''}" data-slot="${s}" ${d ? `data-act="unequip" data-val="${s}" data-item="${inst!.uid}" title="${esc(d.name)}（点击卸下，或拖回背包 / 拖出丢在原地）"` : ''}>
      <b>${SLOT_LABEL[s]}</b>${d ? `<span class="es-main"><span class="es-ic">${iconHtml(d.icon)}</span><span class="es-nm">${esc(d.name)}</span>${extra}</span>` : '<span class="es-empty">空</span>'}
    </div>`;
  }).join('');

  const ids = availableAffixes();
  const active = r.active ? r.affixes : G.save.affixes;
  const affixHTML = ids.length
    ? ids.map(id => {
      const a = AFFIX_MAP[id];
      if (!a) return '';
      const on = active.includes(id);
      return `<div class="affix ${on ? '' : 'off'}" data-act="affix" data-val="${id}">
        <span class="dot" style="background:${a.color};color:${a.color}"></span>
        <span class="nm">${esc(a.name)}<br><span class="dim" style="font-size:9.5px">${esc(a.desc)}</span></span>
        <span class="st">${on ? '●' : '○'}</span></div>`;
    }).join('')
    : `<div class="dim" style="font-size:11px;line-height:1.6">尚未答题。进入营地完成初始答题，决定你的初始词条。</div>`;

  modal(`
    <div id="bag-modal">
      <h2>背包 · 装备 · 词条</h2>
      <div class="sub">${cols} 列 × ${rows} 行网格 · 已用 <b>${used}/${cells}</b> 格。
        把道具拖到上方对应装备栏才会生效，装备后不占背包格；把道具拖出背包或点 ✕ 会丢在当前脚下。装备背包道具可改变背包大小（默认 3×3）。</div>
      ${noticeHTML}
      <div class="bag-layout">
        <div class="bag-left">
          <div class="panel-title">装备栏 <span class="dim">拖入对应栏位生效 · 不占背包格</span></div>
          <div id="equip-slots" class="eslots">${equipHTML}</div>
          <div class="panel-title" style="margin-top:10px">网格背包 <span class="dim" id="bag-cap">${used} / ${cells} 格</span></div>
          <div class="bag-grid-v2" style="--cols:${cols};--rows:${rows};--cell:56px">
            ${gridCells}${itemsHTML}
          </div>
          <div class="bag-tools">
            <button class="btn tiny" data-act="compact">↻ 整理背包（按大小重排）</button>
            <button class="btn tiny ${pickup.length ? 'primary' : ''}" data-act="retry-pickup" ${pickup.length ? '' : 'disabled'}>
              ▼ 捡起留在原地的东西${pickup.length ? `（${pickup.length}）` : ''}
            </button>
          </div>
          ${!r.active ? `<div class="dim" style="font-size:10.5px;margin-top:8px">当前在营地。仓库与保险库在「局外 · 营地」里管理；进图后这里显示网格背包。</div>` : ''}
        </div>
        <div class="bag-right">
          <div class="panel-title">形象</div>
          <div class="doll-wrap"><canvas id="paperdoll" width="96" height="96"></canvas></div>
          <div class="panel-title" style="margin-top:12px">词条 <span class="dim">${active.length}/${affixSlots()} · 已解锁 ${ids.length} 种</span></div>
          <div id="affix-list" class="affixes">${affixHTML}</div>
          <div class="panel-title" style="margin-top:12px">心法 <span class="dim">${G.run.active ? G.run.techniques.length : G.save.techniques.length}/${techniqueSlots()}</span></div>
          <div id="technique-list">${techniquePanel()}</div>
        </div>
      </div>
      <div class="row end"><button class="btn" data-act="close">关闭 · Esc</button></div>
    </div>`, true);
  renderPaperdoll();
}

export function renderLog(): void {
  const lines = G.run.log;
  $('log').innerHTML = lines.length
    ? lines.map((l, i) => `<div class="line ${l.cls || ''}"><span class="t">${String(lines.length - i).padStart(2, '0')}</span>${esc(l.text)}</div>`).join('')
    : `<div class="dim" style="font-size:11px">还没有行动记录。</div>`;
}

export function refresh(): void {
  renderHUD(); renderDice(); renderTileCard(); renderLog();
  if (bagIsOpen()) showBag();   // 弹窗打开时，交互后重绘里面三块
  renderAll();
}

// ---------------------------------------------------------------- 初始答题
export function showQuiz(step: number): void {
  const q = QUIZ[step];
  if (!q) return;
  modal(`
    <h2>进入灰雾之前</h2>
    <div class="sub">三个问题决定你的初始词条。它们会跟着你很久，也会影响你在雾里的样子。<br>第 ${step + 1} / ${QUIZ.length} 题</div>
    <h3>${esc(q.q)}</h3>
    <div class="row">
      ${q.a.map(o => `<button class="opt" data-act="quiz" data-step="${step}" data-val="${o.affix}">
        <b>${esc(o.label)}</b><span>${esc(o.desc)}</span>
        <span class="tag">→ ${esc(AFFIX_MAP[o.affix].name)} · ${esc(AFFIX_MAP[o.affix].desc)}</span>
      </button>`).join('')}
    </div>`);
}

// ---------------------------------------------------------------- 局外营地
function itemChips(list: ItemInstance[], act: string, empty: string): string {
  if (!list.length) return `<div class="dim" style="font-size:11px">${empty}</div>`;
  return `<div class="itemlist">${list.map(i => {
    const d = defOf(i);
    const sz = itemSize(d);
    const meta = d.kind === 'material' ? `材料 +${d.materialValue}`
      : d.kind === 'consumable' ? `消耗品 · +${d.manaRestore} 灵力`
        : `${SLOT_LABEL[d.slot!] || '装备'} · ${diceSummary(d)} · ${sz.w}×${sz.h}`;
    return `<div class="itemchip" data-rarity="${d.rarity}" data-item="${i.uid}" data-act="${act}" data-val="${i.uid}">
      <span class="ic">${iconHtml(d.icon)}</span><span class="meta"><b>${esc(d.name)}</b><small>${meta}</small></span></div>`;
  }).join('')}</div>`;
}

export function showBase(): void {
  const s = G.save;
  const upg = UPGRADE_DEFS.map(u => {
    const lv = s.upgrades[u.key];
    const maxed = lv >= u.max;
    const capped = upgradeCapReached(u.key);
    const cost = u.cost(lv);
    const dis = maxed || capped || s.materials < cost;
    const why = maxed ? '已满级' : capped ? '稀有属性占比将超过 20%' : s.materials < cost ? '材料不足' : '';
    return `<div class="upgrade">
      <div class="info"><b>${esc(u.name)} <span class="dim">Lv.${lv}/${u.max}</span></b><p>${esc(u.desc)}${why ? ` · <span style="color:var(--red)">${why}</span>` : ''}</p></div>
      <button class="btn tiny" data-act="upgrade" data-val="${u.key}" ${dis ? 'disabled' : ''}>${maxed ? '—' : `${cost} 材料`}</button>
    </div>`;
  }).join('');

  const ringBtns = RINGS.map((r, i) => `<button class="btn ${selectedRing === i ? 'primary' : ''}" data-act="ring" data-val="${i}" ${i > s.unlockedRing ? 'disabled' : ''}>${esc(r.name)}${i > s.unlockedRing ? ' 🔒' : ''}</button>`).join('');

  const affixBtns = (() => {
    const ids = availableAffixes();
    if (!ids.length) return `<div class="dim" style="font-size:11px">完成答题后解锁</div>`;
    return ids.map(id => {
      const a = AFFIX_MAP[id]; const on = s.affixes.includes(id);
      return `<button class="btn tiny ${on ? 'primary' : ''}" data-act="affix" data-val="${id}" style="border-color:${a.color}55">${on ? '●' : '○'} ${esc(a.name)}</button>`;
    }).join('');
  })();

  modal(`
    <h2>局外 · 营地</h2>
    <div class="sub">在这里决定「这一局赌什么」。保险库里的物品会带入下一局；撤离失败时，只有保险库里的东西留得下来。<br>
    骰子分两类：<b>战斗骰</b>（攻击 / 防御）与<b>资源骰</b>（移动 / 搜集）。一件装备可能带不止一枚骰子，但四个装备槽仍是取舍：走得快、搜得多、打得过，只能挑。<br>
    背包默认是 <b>${bagCols()}×${bagRows()} 的网格</b>（装备背包道具可替换为更大尺寸）：衣服 2×2、剑 1×2、材料 1×1，大件要连续空位；装不下的东西留在原地，回来还能捡。
    <b>灵力</b>决定你还能行动几次，搜到灵力丹可以续命。稀有属性占总强度：<b style="color:var(--amber)">${(rareShare() * 100).toFixed(1)}%</b>（上限 20%）。</div>
    <div class="kv">
      <div><div class="k">养成材料</div><div class="v">${s.materials}</div></div>
      <div><div class="k">已撤离 / 胜场</div><div class="v">${s.runs} / ${s.wins}</div></div>
      <div><div class="k">已解锁圈层</div><div class="v">${s.unlockedRing + 1} / 3</div></div>
      <div><div class="k">词条容量</div><div class="v">${affixSlots()}</div></div>
      <div><div class="k">心法容量</div><div class="v">${techniqueSlots()}</div></div>
      <div><div class="k">背包 / 保险库</div><div class="v" style="font-size:14px">${bagCells()} 格 / ${vaultSlots()}</div></div>
      <div><div class="k">初始灵力</div><div class="v" style="font-size:14px">${BASE.manaMax}</div></div>
    </div>

    <h3>起始圈层 · 击败 Boss 后可传送深入</h3>
    <div class="row">${ringBtns}</div>

    <h3>词条配置 <span class="dim">（${s.affixes.length}/${affixSlots()}，进图前可更换）</span></h3>
    <div class="row">${affixBtns}</div>

    <h3>心法配置 <span class="dim">（${s.techniques.length}/${techniqueSlots()}，初始 0 槽，靠局外养成解锁）</span></h3>
    ${techniquePanel()}

    <h3>保险库 <span class="dim">（点击物品在仓库 / 保险库之间搬移，${G.save.vault.length}/${vaultSlots()}）</span></h3>
    <div class="row">
      <div style="flex:1 1 260px;min-width:240px">
        <div class="dim" style="font-size:10px;margin-bottom:5px">局外仓库（带出但未入库）</div>
        ${itemChips(s.stash, 'stash', '空。撤离成功会把背包物品放到这里。')}
      </div>
      <div style="flex:1 1 260px;min-width:240px">
        <div class="dim" style="font-size:10px;margin-bottom:5px">保险库（下局带入 · 失败不丢）</div>
        ${itemChips(s.vault, 'vault', '空。点击左侧物品存入。')}
      </div>
    </div>

    <h3>局外养成</h3>
    ${upg}

    <div class="row end">
      <button class="btn ghost" data-act="reset">重置存档</button>
      <button class="btn" data-act="spec">查看玩法规格</button>
      <button class="btn primary" data-act="start" data-val="${selectedRing}">进入 ${esc(RINGS[selectedRing].name)} →</button>
    </div>`, true);
}

export function showSpec(): void {
  modal(`
    <h2>玩法规格 · v${SPEC_VERSION}</h2>
    <div class="sub">这份文本是给 AI 读的设计锚点，源码里在 <code>src/spec.ts</code>。每次开新对话先让它读一遍。</div>
    <pre style="white-space:pre-wrap;font-size:11px;line-height:1.65;color:#a9bdc9;max-height:52vh;overflow:auto">${esc(GAME_SPEC)}</pre>
    <div class="row end"><button class="btn" data-act="close">关闭</button></div>`, true);
}

// ---------------------------------------------------------------- 局内弹窗
/**
 * 「尝试通过一扇门」的提示：文案整段来自门配置（DoorDef.message）。
 * 没配 message 的门不弹窗，由 main.ts 的 stepTo() 给一条简短 toast。
 */
export function showDoorMessage(d: BoardDoor): void {
  const r = G.run;
  const other = r.board[d.hostId === r.cur ? d.toId : d.hostId];
  const label = d.kind === 'secret' ? '暗门' : '门';
  const ok = hasDoorCost(d.cost);
  modal(`
    <h2>${d.kind === 'secret' ? '◈' : '▣'} ${label}挡住了去路</h2>
    <div class="sub">通往（列 ${other.col} · 行 ${other.row}）· 开启需要 ${esc(doorCostLabel(d.cost))}　|　${d.kind === 'secret' ? '只有走过这一侧才看得见' : '两侧都能看见'}</div>
    <div class="door-msg">${esc(d.message)}</div>
    <div class="row end">
      <button class="btn" data-act="close">先离开</button>
      ${ok
      ? `<button class="btn primary" data-act="door-open" data-val="${esc(d.key)}">开门</button>`
      : '<button class="btn" disabled>材料不足</button>'}
    </div>`);
}

export function showEvent(ev: EventDef): void {
  modal(`
    <h2>${esc(ev.title)}</h2>
    <div class="sub">${esc(ev.text)}</div>
    <div class="row">
      ${ev.options.map((o, i) => `<button class="opt" data-act="event" data-val="${i}"><b>${esc(o.label)}</b><span>${o.effect === 'mana' ? '灵力会回来一些。' : '后果未知，雾里没有白给的东西。'}</span></button>`).join('')}
    </div>`);
}

export function showCombat(s: CombatState): void {
  const r = G.run;
  const php = Math.round((r.hp / r.maxHp) * 100);
  const ehp = Math.round((s.enemyHp / s.enemyMaxHp) * 100);
  const dicePreview = s.dice.map(d => `<span class="dim" style="font-size:10px;border:1px solid #243846;border-radius:4px;padding:2px 6px;color:${d.color}">${esc(d.name)}</span>`).join(' ');
  const rolled = s.lastRoll.map((x, i) => {
    const icon = x.face.icon || 'blank';
    return `<div class="die ${icon}" style="animation-delay:${i * 45}ms">
      ${diceSVG(FACE_ICON[icon], icon === 'blank')}<small>${FACE_LABEL[icon]}</small></div>`;
  }).join('');
  const ghost = s.isGhost && s.ghostGear ? `<div class="sub" style="margin:0 0 10px">对手构筑：${s.ghostGear.map(id => ITEM_MAP[id]?.name || id).join(' · ')} <span class="dim">（强度匹配）</span></div>` : '';
  modal(`
    <h2>${s.isBoss ? 'Boss 门' : s.isGhost ? '异步对手' : '遭遇战斗'}</h2>
    <div class="sub">${esc(s.enemyName)} · ${s.isBoss ? '击败后可解锁下一圈层的传送' : s.isGhost ? '另一位玩家留下的构筑' : `等级 ${s.tier} · 撤退后绕开需 ${s.fleeCost} 点移动力`}　|　回合 ${s.turn}　|　灵力 ${r.mana}/${r.maxMana}</div>
    ${ghost}
    <div class="combat-head">
      <div class="fighter"><div class="nm"><b>你</b><small>${r.hp}/${r.maxHp} HP${s.playerShield ? ` · ${s.playerShield} 护盾` : ''}</small></div>
        <div class="hpbar"><i style="width:${php}%"></i></div></div>
      <span class="vs">VS</span>
      <div class="fighter"><div class="nm"><b>${iconHtml(s.enemyIcon)} ${esc(s.enemyName)}</b><small>${s.enemyHp}/${s.enemyMaxHp} HP</small></div>
        <div class="hpbar enemy"><i style="width:${ehp}%"></i></div></div>
    </div>
    <div class="dim" style="font-size:10px;margin-bottom:6px">战斗骰池（攻击 ⚔ +1 伤害 / 防御 ⛨ +1 护盾 / 空面无效）：${dicePreview}</div>
    <div class="dim" style="font-size:10px;margin-bottom:6px">敌方骰池（也掷骰决定伤害 / 护盾）：${s.enemyDice.map(d => `<span style="border:1px solid #243846;border-radius:4px;padding:2px 6px;color:${d.color}">${esc(d.name)}</span>`).join(' ')}
      　|　心法：${s.techniqueNames.length ? s.techniqueNames.map(esc).join(' · ') : '无'}</div>
    <div class="dice-row">${rolled || '<span class="dim" style="font-size:11px">投骰后这里会显示图标</span>'}</div>
    <div class="combat-log">${s.lines.slice(-14).map(l => `<div>${l}</div>`).join('') || '<div class="dim">按下「投骰」开始这一回合。护盾每回合清零，每次投骰消耗 1 点灵力。</div>'}</div>
    <div class="row end">
      ${s.over
      ? `<button class="btn ${s.victory ? 'primary' : 'danger'}" data-act="combat-close">${s.victory ? '收拾战利品' : '查看结果'}</button>`
      : `<button class="btn danger" data-act="combat-flee">撤退（掉血 · 退回上一格）</button>
         <button class="btn primary" data-act="combat-roll">投战斗骰 · 第 ${s.turn} 回合</button>`}
    </div>`, true);
}

/** 撤退后再次遇见敌人：投所有移动骰判定能否绕开 */
export function showFleeCheck(s: FleeCheckState, enemyName: string): void {
  const dice = s.roll.length
    ? `<div class="dice-row">${s.roll.map((d, i) =>
      `<div class="die ${d.hit ? 'move' : 'blank'}" style="animation-delay:${i * 45}ms">${diceSVG(d.icon, !d.hit)}<small>${esc(d.name)}</small></div>`).join('')}</div>
       <div class="flee-result ${s.success ? 'ok' : 'bad'}">投出 <b>${s.total}</b> 点移动力 / 需要 <b>${s.need}</b> 点 —— ${s.success ? '绕开了。' : '没绕过去，它堵上来了。'}</div>`
    : '';
  const buttons = s.resolved
    ? s.success
      ? `<button class="btn primary" data-act="flee-continue">继续前进</button>`
      : `<button class="btn danger" data-act="flee-fight">被迫迎战</button>`
    : `<button class="btn danger" data-act="flee-fight">直接迎战</button>
       <button class="btn primary" data-act="flee-roll">投所有移动骰（消耗 1 灵力）</button>`;
  modal(`
    <h2>绕开 ${esc(enemyName)}</h2>
    <div class="sub">上一次你从它面前退了回来。这次不必硬打——投所有移动骰，凑够 <b>${s.need}</b> 点移动力就能从旁边绕过去。敌人等级越高，越难绕开。Boss 门不能绕。</div>
    ${dice}
    <div class="row end">${buttons}</div>`, true);
}

export function showResult(outcome: 'success' | 'dead', summary: { brought: number; lost: number; materials: number; bossRing: number }, cause?: DeathCause): void {
  const ok = outcome === 'success';
  const title = ok ? '撤离成功' : cause === 'starve' ? '灵力燃尽' : '你倒在了雾里';
  const sub = ok
    ? '背包里的东西都带出来了。刚才那句「再搜一次」还好没说出口。'
    : cause === 'starve'
      ? '灵力见底之后，每走一步都在拿命换。只有保险库里的东西留了下来。'
      : '只有保险库里的东西留了下来，其余散在雾里。下一次会更谨慎吗？';
  modal(`
    <h2 style="color:${ok ? 'var(--green)' : 'var(--red)'}">${title}</h2>
    <div class="sub">${sub}</div>
    <div class="kv">
      <div><div class="k">带出物品</div><div class="v">${summary.brought}</div></div>
      <div><div class="k">损失物品</div><div class="v" style="color:var(--red)">${summary.lost}</div></div>
      <div><div class="k">获得养成材料</div><div class="v">${summary.materials}</div></div>
      <div><div class="k">Boss 解锁</div><div class="v" style="font-size:14px">${summary.bossRing > 0 ? `已解锁 ${RINGS[Math.min(2, summary.bossRing)].name}` : '无'}</div></div>
    </div>
    <div class="row end"><button class="btn primary" data-act="open-base">回到营地</button></div>`);
}

/** 事件由格子上的 refId 指定，不再从事件池里随机抽 */
export function eventById(id: string): EventDef {
  return EVENT_MAP[id] || EVENTS[0];
}

export { BASE };
