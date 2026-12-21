import { carriedHaul } from '../haul';
import { forgeQuote } from '../forge';
import { compareGear, vaultExchange } from '../equipment';
import { gradeName, stockSummary, styleName, styleRanks } from '../progression';
import { diceByIds, DICE_TYPE_LABEL, EQUIP_SLOTS, EVENT_MAP, ITEM_MAP, STYLE_MAP, SLOT_LABEL, itemSize } from '../config';
import { G, bagCols, bagRows, floorPlan, defOf, equippedInstances, techniqueSlots, vaultSlots } from '../state';
import { combatDicePool, curTile } from '../board';
import { bagMeter, chestTone, esc, itemIcon, itemSummary, rarityName, safeColor, wornStyle } from './shared';
import { techniquePanel } from './camp';
import { faceStrips } from './dice';
import type { EquipSlot, ItemDef, ItemInstance } from '../types';
import type { UIActions } from '../ui';

let A:UIActions;
let tipEl:HTMLDivElement|null=null;
export function initBag(actions:UIActions){
  A=actions;
  document.addEventListener('mouseover',onHover);
  document.addEventListener('mouseout',onOut);
  document.addEventListener('pointerdown',onPointerDown);
  window.addEventListener('blur',cancelDrag);
  window.addEventListener('resize',hideTip);
  document.addEventListener('scroll',hideTip,true);
}
export function bagIsOpen(){ return !!document.getElementById('bag-modal'); }
export function suppressClick(e:MouseEvent){return e.detail>0&&Date.now()<suppressClickUntil;}
function findItem(uid:string) {
  return G.run.active ? G.run.bag.find(i=>i.uid===uid)||equippedInstances().find(i=>i.uid===uid)
    : G.save.stash.find(i=>i.uid===uid)||G.save.vault.find(i=>i.uid===uid);
}
function comparison(d:ItemDef) {
  if(!d.slot)return '';
  const {from,styles,faces,battle}=compareGear(d);
  const swap=from&&from.id!==d.id;
  const rows=styles.map(({prior,next})=>{
    const def=(prior||next).def;
    const bonus=def.bonusDice&&prior&&next&&prior.grade!==next.grade?
      ` · ${def.id==='avatar'?'神临':'追加'}骰${gradeName(prior.grade)}→${gradeName(next.grade)}`:'';
    const a=prior?String(prior.limit):'无';
    const b=next?String(next.limit):'停用';
    return `<span class="${(prior?.limit||0)>(next?.limit||0)?'warn':'gain'}">${esc(def.name)} · ${esc(def.unit)}上限　${a===b?b:a+' → '+b}${bonus}</span>`;
  });
  if(battle.prior!==battle.next){
    rows.unshift(`<span class="${battle.next>battle.prior?'gain':'warn'}">战斗骰　${battle.prior} → ${battle.next} 枚</span>`);
  }else if(battle.replaced)rows.unshift(`<span>替换${battle.replaced} · 战斗骰仍为 ${battle.next} 枚</span>`);
  for(const row of faces)rows.push(`<span>${row.label}有效面　${row.prior} → ${row.next}</span>`);
  if(from&&(from.qualityManaSave||0)!==(d.qualityManaSave||0))
    rows.push(`<span>省灵力概率　${from.qualityManaSave||0}% → ${d.qualityManaSave||0}%</span>`);
  if((d.chestRerolls||0)!==(from?.chestRerolls||0))
    rows.push(`<span>这件装备每箱重骰　${from?.chestRerolls||0} → ${d.chestRerolls||0} 次</span>`);
  if(d.slot==='backpack'&&swap)rows.push(`<span>穿戴后　${from.bagCols}×${from.bagRows} → ${d.bagCols}×${d.bagRows}</span>`);
  if(!rows.length&&!swap)return '';
  return `<div class="compare-lines"><small>${G.run.active?'实穿':'试穿 · 实际带入的每栏首件'}${swap?' · 换下'+esc(from.name):from?' · 同款':' · 空栏'}</small>
    ${rows.join('')}</div>`;
}
function diceDetail(d:ItemDef) {
  const dice=diceByIds(d.diceIds);
  return [...new Set(dice.map(die=>die.type))].map(type=>{
    const group=dice.filter(die=>die.type===type);
    const same=group.every(die=>die===group[0]);
    const rows=same?group.slice(0,1):group;
    return `<div class="tip-die${type==='move'?' move-faces':''}"><div><b>${DICE_TYPE_LABEL[type]} ×${group.length}</b>
      ${same?`<small>${esc(group[0].name)}</small>`:''}</div>
      <div class="die-lines">${rows.map(die=>`<span title="${esc(die.name)}">${faceStrips(die.faces)}</span>`).join('')}</div>
    </div>`;
  }).join('');
}
function tooltipBody(d:ItemDef,inst?:ItemInstance,expanded=false) {
  const {w,h}=itemSize(d);
  const kind=d.slot?SLOT_LABEL[d.slot]:d.kind==='material'?'材料':'丹药';
  const size=d.kind==='consumable'?'即时使用':`占 ${w}×${h} 格`;
  const applied=inst&&equippedInstances().includes(inst);
  const footer=!expanded&&G.run.active&&inst&&d.slot?(applied?'点击可卸下，或拖回行囊':`点开试穿或拖入「${kind}」栏`):'';
  const kept=G.run.active&&inst&&G.run.broughtUids.includes(inst.uid);
  const style=STYLE_MAP[d.styleId];
  const details=d.kind==='material'?`撤离后折算 ${d.materialValue||1} 材料${d.refine?'，另存 1 份'+gradeName(d.grade)+'修行用料':''}`:
    d.kind==='consumable'?`回复 ${d.manaRestore||0} 灵力`:
    d.slot==='backpack'?`基础行囊替换为 ${d.bagCols}×${d.bagRows} 格`:'';
  return `<div data-rarity="${d.rarity}"><h3>${itemIcon(d)}${esc(d.name)}</h3>
    ${diceDetail(d)}
    ${details?`<p><b>${details}</b></p>`:''}
    ${d.chestRerolls?`<p><b>穿戴后每箱可自选重骰 ${d.chestRerolls} 次。</b></p>`:''}
    ${d.qualityManaSave?`<p>行动有 <b>${d.qualityManaSave}%</b> 概率不耗灵力。</p>`:''}
    ${style?`<p><b>${esc(styleName(d))}</b>　${esc(style.desc)}</p>`:''}
    ${comparison(d)}
    <small>${d.grade?gradeName(d.grade):rarityName(d)} · ${kind} · ${size}${kept?' · 已保留':''}</small>
    ${d.exclusiveEventId?`<small class="exclusive">仅出自《${esc(EVENT_MAP[d.exclusiveEventId]?.title)}》</small>`:''}
    ${d.desc?`<small class="flavor">${esc(d.desc)}</small>`:''}
    ${footer?`<small>${footer}</small>`:''}</div>`;
}
function inspectActions(it:ItemInstance) {
  const d=defOf(it),uid=esc(it.uid);
  if(G.run.active) {
    if(!G.run.bag.includes(it))return '';
    const putDown=`<button class="btn" data-act="put-down" data-val="${uid}">放在脚下</button>`;
    if(!d.slot)return putDown;
    const caution=d.slot==='backpack'&&(d.bagCols<bagCols()||d.bagRows<bagRows())?
      '<p class="warn">行囊会缩小，越界的物品将留在脚下。</p>':'';
    return `${caution}${putDown}<button class="btn primary" data-act="wear" data-val="${uid}">穿到${SLOT_LABEL[d.slot]}栏</button>`;
  }
  if(G.save.vault.includes(it))return `<button class="btn" data-act="vault" data-val="${uid}">放回储物箱</button>`;
  if(!G.save.stash.includes(it))return '';
  const exchange=vaultExchange(it.uid);
  const into=G.save.vault.length<vaultSlots()?`<button class="btn" data-act="stash" data-val="${uid}">装入随身背包</button>`:'';
  if(!exchange)return into;
  const {out,plan}=exchange;
  const stays=plan.left.length?`<p class="warn">替换后留在家中 · ${esc(plan.left.map(i=>ITEM_MAP[i.defId]?.name).join('、'))}</p>`:'';
  return `${stays}<button class="btn primary" data-act="exchange" data-val="${uid}" data-before="${esc(out.uid)}">换下${esc(defOf(out).name)}，放回储物箱</button>${into}`;
}

export function closeInspect() {
  const dialog=document.querySelector<HTMLDialogElement>('#item-detail[open]');
  if(!dialog)return false;
  dialog.close();dialog.remove();
  return true;
}
type ForgePlan=NonNullable<ReturnType<typeof forgeQuote>>;
function forgePanel(q:ForgePlan){
  const {item,from,to,missing,money,cost,name,stock,count}=q;
  const owns=G.save.vault.concat(G.save.stash).some(i=>i.defId===to.id);
  const spot=G.save.vault.includes(item)?'随身背包':'储物箱';
  const before=gradeName(from.grade)+' · '+esc(from.name),after=gradeName(to.grade)+' · '+esc(to.name);
  const price=(label:string,total:number,pay:number)=>`<span>${label}　${total} − ${pay}　${total>=pay?'余 '+(total-pay):'差 '+(pay-total)}</span>`;
  return `<button class="text-btn back-inspect" data-act="inspect" data-val="${esc(item.uid)}" autofocus>返回</button>
    <h3>${itemIcon(to)}升阶 · ${esc(STYLE_MAP[to.styleId].name)}${SLOT_LABEL[to.slot]}</h3>
    <section class="forge-card"><b>原件　${before}</b>${diceDetail(from)}</section>
    <section class="forge-card fresh"><b>成品　${after}</b>${diceDetail(to)}</section>
    <p>${spot}里的这一件原位升阶，保留流派、部位${from.baseId?'和开箱品质':''}。${owns?'已有同款成品。':''}</p>
    <div class="forge-price">${price('通用材料',money,cost)}${price(esc(name),stock,count)}</div>
    ${missing.length?`<p class="warn">还差 ${esc(missing.join('、'))}。这里只用原阶用料。</p>`:''}
    <div class="row"><button class="btn" data-act="back-inspect">取消</button>
      <button class="btn primary" data-act="forge" data-before="${esc(from.id)}" data-val="${esc(item.uid)}" ${missing.length?'disabled':''}>确认升到${gradeName(to.grade)}</button>
    </div>`;
}
function forgeLink(q?:ForgePlan) {
  if(!q)return '';
  return `<button class="forge-link" data-act="forge-preview" data-val="${esc(q.item.uid)}">
    <span>预览升阶 · ${gradeName(q.to.grade)} ${esc(q.to.name)}</span>
    <small>${q.cost} 材料 · ${esc(q.name)} ×${q.count}　›</small></button>`;
}
export function inspect(uid:string,view:'item'|'forge'|'done'='item') {
  const it=findItem(uid);
  if(!it)return;
  closeInspect();
  const el=document.createElement('dialog');
  el.id='item-detail';el.className='ornament sheet';
  const plan=forgeQuote(uid),preview=plan&&view==='forge';
  el.setAttribute('aria-label',preview?'升阶预览':'物品详情');
  el.innerHTML=preview?forgePanel(plan):`<button data-act="back-inspect" class="text-btn back-inspect" autofocus>返回</button>
    ${view==='done'?' <p class="gain" role="status">升阶完成 · 已留在原位</p>':''}
    ${tooltipBody(defOf(it),it,true)}
    ${forgeLink(plan)}
    ${!G.run.active&&defOf(it).slot?'<p class="dim">按这次能带入的每栏第一件试算。进入地图后仍需手动穿戴。</p>':''}
    <div class="row">${inspectActions(it)}</div>`;
  el.addEventListener('close',()=>el.remove(),{once:true});
  document.getElementById('modal-root')?.append(el);
  el.showModal();
}
function onHover(e:MouseEvent){
  if(dragState?.active)return;
  const el=(e.target as Element)?.closest<HTMLElement>('[data-item],[data-info]');
  if(!el||el.contains(e.relatedTarget as Node|null))return;
  const inst=el.dataset.item?findItem(el.dataset.item):undefined;
  const d=inst?defOf(inst):ITEM_MAP[el.dataset.info||''];
  if(!d)return;
  if(!tipEl){tipEl=document.createElement('div');tipEl.className='tooltip sign';document.body.appendChild(tipEl);}
  tipEl.innerHTML=tooltipBody(d,inst);
  tipEl.style.display='block';
  const {offsetWidth:w,offsetHeight:h}=tipEl;
  tipEl.style.left=Math.max(6,e.clientX+w+18>window.innerWidth?e.clientX-w-12:e.clientX+12)+'px';
  tipEl.style.top=Math.max(6,Math.min(e.clientY+12,window.innerHeight-h-8))+'px';
}
function onOut(e:MouseEvent){
  const el=(e.target as Element)?.closest<HTMLElement>('[data-item],[data-info]');
  if(el&&!el.contains(e.relatedTarget as Node|null))hideTip();
}
export function hideTip(){if(tipEl)tipEl.style.display='none';}

let dragState: {
  pointerId: number;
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
  if (dragState || !e.isPrimary || e.button !== 0 || !bagIsOpen()) return;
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
    pointerId:e.pointerId,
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
  if (!st || e.pointerId!==st.pointerId) return;
  if (!st.active) {
    if (Math.hypot(e.clientX - st.startX, e.clientY - st.startY) < 6) return;
    st.active = true;
    hideTip();
    const inst = findItem(st.uid);
    const d = inst ? defOf(inst) : null;
    const g = document.createElement('div');
    g.className = 'drag-ghost';
    g.innerHTML = d ? `<span class="dg-ic">${itemIcon(d)}</span><span>${esc(d.name)}</span>` : '';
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
  if (!st || e.pointerId!==st.pointerId) return;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointercancel', onPointerUp);
  st.ghost?.remove();
  st.hoverEl?.classList.remove('drop-hover');
  document.body.classList.remove('item-dragging');
  dragState = null;
  if (!st.active||e.type==='pointercancel'||!bagIsOpen()) return;
  suppressClickUntil = Date.now() + 35;
  if (e.clientX<0||e.clientY<0||e.clientX>=innerWidth||e.clientY>=innerHeight) return;
  const { target } = dragTargetAt(e.clientX, e.clientY);
  if (st.from === 'bag') {
    if (target === 'bag') return;               // 放回背包网格：不变
    A.onDropItem(st.uid, target);
  } else {
    if (target!=='ground'&&target!=='bag') return;
    A.onDropItem(st.uid, target === 'bag' ? 'bag' : 'ground');
  }
}

export function cancelDrag(){
  hideTip();
  if(dragState)onPointerUp({type:'pointercancel',pointerId:dragState.pointerId} as PointerEvent);
}

function gridItem(inst:ItemInstance) {
  const d=defOf(inst);
  if(!d)return '';
  const {w,h}=itemSize(d);
  const shape=h===1?(w===1?'single':'wide'):w===1?'tall':'square';
  return `<div class="bag-item" data-shape="${shape}" data-act="inspect" data-val="${esc(inst.uid)}" data-item="${esc(inst.uid)}" data-rarity="${d.rarity}" aria-label="${esc(d.name)}" style="${chestTone(d)}grid-area:${(inst.y??0)+1} / ${(inst.x??0)+1} / span ${h} / span ${w}">
    ${itemIcon(d)}${w>1||h>1?`<b>${esc(d.name)}</b>`:''}
    ${shape==='square'?`<span class="bi-size">${w}×${h}</span>`:''}
    ${d.styleId?`<span class="bi-style" style="--dot:${safeColor(d.color)}">${esc(STYLE_MAP[d.styleId].name[0])}${d.grade}</span>`:''}
    <button class="bi-del" data-act="discard" data-val="${esc(inst.uid)}" title="放在脚下" aria-label="放下${esc(d.name)}">×</button></div>`;
}
function slots() {
  return EQUIP_SLOTS.map(s=>{
    const inst=G.run.equipped[s];
    const d=inst?defOf(inst):null;
    return `<button class="eslot ${d?'filled':''}" data-slot="${s}"
      ${d?`data-rarity="${d.rarity}" style="${chestTone(d)}" data-act="unequip" data-val="${s}" data-item="${esc(inst!.uid)}"`:`aria-label="${SLOT_LABEL[s]}空位"`}>
      <small>${SLOT_LABEL[s]}${d?.grade?`<span>${gradeName(d.grade)}</span>`:''}</small>${d?itemIcon(d):'<i>＋</i>'}
      ${d?`<b>${esc(d.name)}</b>`:''}</button>`;
  }).join('');
}
function haulCard(){
  const {fresh,gear,materials,stock}=carriedHaul();
  if(!fresh.length)return '';
  const extras=stockSummary(stock);
  return `<details class="bag-haul">
    <summary>撤离可带回 ${fresh.length} 件 · 装备 ${gear.length} 件 · 材料 +${materials}</summary>
    ${extras?`<p>另存修行用料　${esc(extras)}</p>`:''}
    <div>${itemSummary(fresh)}</div>
    <small>只列本趟新获，包含已穿上的装备。带入的行装另计，脚下物品需先捡起。</small>
  </details>`;
}
export function bagContent() {
  const r=G.run,t=curTile();
  const cols=bagCols(),rows=bagRows(),styles=styleRanks();
  const pool=combatDicePool(),attack=pool.filter(d=>d.type==='attack').length;
  const ready=t.loot.flatMap(i=>Array<string>(Math.max(1,i.count)).fill(i.id));
  const stuck=ready.length?floorPlan().left:[];
  const after=stuck.length?floorPlan(false).left.length:0;
  const compacted=after<stuck.length;
  const space=compacted?'整理后再捡取。':`还有 ${stuck.length} 件装不下。`;
  return `<div id="bag-modal">
    <header class="row"><h2>随身行囊</h2><div id="bag-cap">已用空间${bagMeter()}</div><button class="text-btn" data-act="close">收起 <kbd>Esc</kbd></button></header>
    <div class="bag-layout">
      <section>
        <div id="equip-slots" class="eslots">${slots()}</div>
        <div class="bag-dice"><b>战斗骰 ${pool.length} 枚</b>
          <span>攻击 ${attack}</span><span>防御 ${pool.length-attack}</span></div>
        <div class="bag-board">
          <div class="grid-scroll"><div class="bag-grid-v2" style="--cols:${cols};--rows:${rows}">${r.bag.map(gridItem).join('')}</div></div>
          <div class="bag-tools">
            <button class="btn tiny" data-act="compact">${compacted?`整理 · 腾位 ${stuck.length-after} 件`:"整理行囊"}</button>
            <button class="btn tiny primary" data-act="retry-pickup" ${ready.length?'':'disabled'}>捡起脚下${ready.length?' · '+ready.length:''}</button>
            ${ready.length?'<small>整理和拾取不耗灵力</small>':''}
          </div>
        </div>
        ${ready.length?`<div class="bag-notice">${stuck.length?`<b>${space}</b>`:''}<div>${itemSummary(ready)}</div></div>`:''}
        ${haulCard()}
      </section>
      <section class="bag-build">
        <div class="row"><canvas id="paperdoll" width="128" height="146"></canvas><h3>装备流派</h3></div>
        ${styles.length?`<div class="worn-styles">${styles.map(a=>`<span>${wornStyle(a)}</span>`).join('')}</div>`:'<p class="dim">尚未穿戴流派装备。</p>'}
        <h3>心法 · ${r.techniques.length} / ${techniqueSlots()}</h3>${techniquePanel()}
      </section>
    </div>
  </div>`;
}
