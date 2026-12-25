import { inventoryTitle, keyring, carryGrid, stackCard, equipmentSlots, closeButton } from './inventory';
import { heldWeapon, weaponNames, weaponOf } from '../art/held';
import { carriedHaul } from '../haul';
import { stackCount, stackIds, stackKey, stackLimit } from '../stacks';
import { foodRestore, materialReturn } from './loot';
import { compareGear, departurePlan, vaultExchange } from '../equipment';
import { gearText } from '../gearText';
import { pieceDie } from '../schools';
import { diceTitle, type DieRole } from '../data/gearDice';
import { gradeName, stockSummary, styleName } from '../progression';
import { diceByIds, DUEL, DICE_TYPE_LABEL, EVENT_MAP, ITEM_MAP, STYLE_MAP, SLOT_LABEL, itemSize } from '../config';
import { G, bagCells, bagCols, bagRows, bagSpot, bagUsedCells, floorPlan, defOf, equippedInstances, trainedBag } from '../state';
import { combatDicePool, curTile } from '../board';
import { bagMeter, emblem, esc, itemIcon, itemSummary, rarityName } from './shared';
import { buildSummary, compareBuild, skillMarkup } from './buildAdvice';
import { faceStrips } from './dice';
import type { BoardLootItem, EquipSlot, ItemDef, ItemInstance, StyleId } from '../types';
import type { UIActions } from '../ui';

let A:UIActions;
let tipEl:HTMLDivElement|null=null;
export function initBag(actions:UIActions){
  A=actions;
  document.addEventListener('mouseover',onHover);
  document.addEventListener('mouseout',onOut);
  document.addEventListener('pointerdown',onPointerDown);
  document.addEventListener('click',e=>{
    const btn=(e.target as Element).closest<HTMLButtonElement>('#bag-modal [data-eat-ground]');
    if(!btn||btn.disabled||suppressClick(e)||!G.run.active)return;
    const entry=curTile().loot[Number(btn.dataset.eatGround)];
    if(entry&&entry.id===btn.dataset.food)A.onEat(entry.id,entry);
  });
  window.addEventListener('blur',cancelDrag);
  window.addEventListener('resize',cancelDrag);
  document.addEventListener('scroll',hideTip,true);
}
export function bagIsOpen(){ return !!document.getElementById('bag-modal'); }
export function suppressClick(e:MouseEvent){return e.detail>0&&Date.now()<suppressClickUntil;}
function findItem(uid:string) {
  return G.run.active ? G.run.bag.find(i=>i.uid===uid)||equippedInstances().find(i=>i.uid===uid)
    : G.save.worn.find(i=>i.uid===uid)||G.save.stash.find(i=>i.uid===uid)||departurePlan().groups.find(g=>g.item.uid===uid)?.item;
}
function comparison(d:ItemDef,expanded:boolean) {
  if(!d.slot)return '';
  const {from,faces,battle}=compareGear(d);
  const swap=from&&from.id!==d.id;
  const rows:string[]=[];
  if(battle.prior!==battle.next){
    rows.unshift(`<span class="${battle.next>battle.prior?'gain':'warn'}">战斗骰　${battle.prior} → ${battle.next} 枚</span>`);
  }else if(battle.replaced)rows.unshift(`<span>替换${battle.replaced} · 战斗骰仍为 ${battle.next} 枚</span>`);
  for(const row of faces)rows.push(`<span>${row.label}有效面　${row.prior} → ${row.next}</span>`);
  if((from?.qualityManaSave||0)!==(d.qualityManaSave||0))
    rows.push(`<span>该栏省灵概率　${from?.qualityManaSave||0}% → ${d.qualityManaSave||0}%</span>`);
  if(d.slot==='backpack'&&(!from||swap)){
    const before=trainedBag(from),after=trainedBag(d);
    rows.push(`<span>穿戴后　${before.cols}×${before.rows} → ${after.cols}×${after.rows}</span>`);
  }
  rows.push(...compareBuild(d,expanded));
  if(!rows.length&&!swap)return '';
  return `<div class="compare-lines"><small>穿戴对比${swap?' · 换下'+esc(from.name):from?' · 同款':' · 空栏'}</small>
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
      <div class="die-lines">${rows.map(die=>`<span title="${esc(die.name)}">${faceStrips(die.faces,die.color)}</span>`).join('')}</div>
    </div>`;
  }).join('');
}
// 追加骰按提供技能的部位取品质，换衣、换鞋也可能改变攻防骰面。
const effectRoles:Partial<Record<EquipSlot,Partial<Record<StyleId,DieRole>>>>={
  weapon:{combo:'chase',crit:'damage',counter:'riposte',avatar:'divineAttack'},
  armor:{combo:'attack',crit:'forcedCrit',avatar:'divineDefense'},
  shoes:{combo:'attack',ward:'defense'},
};
/** 特殊骰不属于常规骰池，单列实际六面，不能把它算进穿戴时的骰数。 */
function effectDice(d:ItemDef) {
  if(!d.styleId||!d.diceIds?.length)return '';
  const dice=diceByIds(d.diceIds);
  const has=(icon:string)=>dice.some(die=>die.faces.some(f=>f.icon===icon||f.extra===icon));
  const note=has('crit')?`每个暴击图标造成 ${DUEL.critHit} 点伤害。`:
    has('seal')?`封印令敌骰本轮失效，关主每轮最多封 ${DUEL.seal.bossMax} 颗。`:
    has('poison')?'敌骰用于攻防时，按火层造成伤害，再减一层。护盾可挡。':
    has('star')?'星可留到下回合，战斗结束清空。':'';
  const role=gearText(d)?effectRoles[d.slot]?.[d.styleId]:undefined;
  const die=role&&pieceDie(d,role);
  if(!note&&!die)return '';
  const label=!die?'骰面说明':role==='divineAttack'?'降神后本武器的骰面':role==='divineDefense'?'降神后这件衣服的骰面':
    (role==='attack'||role==='defense'?'追加':'')+diceTitle[role]+'骰面';
  return `<details class="special-dice"><summary>${label}</summary>
    ${note?`<p>${note}</p>`:''}
    ${die?`<div class="tip-die"><div class="die-lines"><span>${faceStrips(die.faces,die.color)}</span></div></div>`:''}
  </details>`;
}
function portions(it:ItemInstance){
  const counts=new Map<string,number>();
  for(const id of stackIds(it))counts.set(id,(counts.get(id)||0)+1);
  return [...counts].map(([id,n])=>({d:ITEM_MAP[id],n}));
}
function tooltipBody(d:ItemDef,inst?:ItemInstance,expanded=false) {
  const {w,h}=itemSize(d);
  const kind=d.slot?weaponNames[weaponOf(d)]||SLOT_LABEL[d.slot]: d.kind==='quest'?'主线物品':d.kind==='material'?'材料':'食物';
  const limit=stackLimit(d.id),parts=inst?portions(inst):[{d,n:1}];
  const size=`占 ${w}×${h} 格`+(limit>1?(inst?` · 本格 ${stackCount(inst)}/${limit}`:` · 每格至多 ${limit} 件`):'');
  const applied=inst&&equippedInstances().includes(inst);
  const footer=!expanded&&G.run.active&&inst&&d.slot?(applied?'点击可卸下，或拖回行囊':`点开试穿或拖入「${SLOT_LABEL[d.slot]}」栏`):'';
  const style=STYLE_MAP[d.styleId];
  const mixed=parts.length>1;
  const name=mixed?ITEM_MAP[stackKey(d.id)].name:d.name;
  const details=expanded&&mixed&&!G.run.active?'':d.kind==='quest'?'放在行囊里撤离，带回家交给婶婶。':d.kind==='material'?
    '存入储物箱后 '+parts.map(({d,n})=>(mixed?`${esc(d.name)} ×${n}　`:'')+materialReturn(d,n)).join('<br>'):
    d.kind==='consumable'?(expanded?'战斗外可食用，回复不超过上限。':parts.map(({d,n})=>(mixed?`${esc(d.name)} ×${n}　`:'每份 ')+foodRestore(d)).join('<br>')):
    d.slot==='backpack'?`基础 ${d.bagCols}×${d.bagRows} · 修行 +${G.save.upgrades.bag} 行 · 共 ${d.bagCols*trainedBag(d).rows} 格`:'';
  return `<div data-rarity="${d.rarity}"><h3>${itemIcon(d)}${esc(name)}</h3>
    ${diceDetail(d)}
    ${gearText(d)?`<p class="gear-skill"><b>${esc(style?.name)}</b>　${skillMarkup(d)}</p>`:''}
    ${expanded?effectDice(d):''}
    ${details?`<p><b>${details}</b></p>`:''}
    ${d.chestRerolls?`<p><b>${G.run.active&&G.run.searchGearBonuses?.includes(stackKey(d.id))?'本趟已获得同款翻找次数。':`本趟首次穿戴同款，翻找 +${d.chestRerolls} 次。`}</b></p>`:''}
    ${d.qualityManaSave?`<p>行动有 <b>${d.qualityManaSave}%</b> 概率不耗灵力。</p>`:''}
    ${style&&!gearText(d)?`<p><b>${esc(styleName(d))}</b> · ${rarityName(d)}</p>`:''}
    ${comparison(d,expanded)}
    <small>${d.grade?gradeName(d.grade):rarityName(d)} · ${kind} · ${applied?'已穿戴':size}</small>
    ${d.exclusiveEventId?`<small class="exclusive">仅出自《${esc(EVENT_MAP[d.exclusiveEventId]?.title)}》</small>`:''}
    ${d.desc?`<small class="flavor">${esc(d.desc)}</small>`:''}
    ${footer?`<small>${footer}</small>`:''}</div>`;
}
function inspectActions(it:ItemInstance) {
  const d=defOf(it),uid=esc(it.uid);
  if(G.run.active) {
    if(!G.run.bag.includes(it))return '';
    const putDown=`<button class="btn" data-act="put-down" data-val="${uid}">${stackCount(it)>1?'整叠放下':'放在脚下'}</button>`;
    if(!d.slot)return putDown;
    const caution=d.slot==='backpack'&&(d.bagCols<bagCols()||trainedBag(d).rows<bagRows())?
      '<p class="warn">行囊会缩小，越界的物品将留在脚下。</p>':'';
    return `${caution}${putDown}<button class="btn primary" data-act="wear" data-val="${uid}">穿到${SLOT_LABEL[d.slot]}栏</button>`;
  }
  if(G.save.worn.includes(it))return `<button class="btn" data-act="home-store" data-val="${uid}">存入仓库</button>
    <button class="btn primary" data-act="home-remove" data-val="${uid}">卸至行囊</button>`;
  const wear=d.slot?`<button class="btn primary" data-act="home-wear" data-val="${uid}">穿戴</button>`:'';
  if(G.save.vault.some(i=>i.uid===it.uid)){
    const n=stackCount(it);
    return `${n>1&&portions(it).length===1?`<button class="btn" data-act="vault" data-val="${uid}" data-count="1">存入 1 件</button>`:''}
      <button class="btn ${wear?'':'primary'}" data-act="vault" data-val="${uid}">${n>1?'存入整叠 ×'+n:'存入仓库'}</button>${wear}`;
  }
  if(!G.save.stash.includes(it))return '';
  const exchange=vaultExchange(it.uid);
  const into=`${d.kind==='equipment'?`<button class="btn" data-act="recycle-preview" data-val="${uid}">回收…</button>`:''}
    <button class="btn ${wear?'':'primary'}" data-act="stash" data-val="${uid}">${d.kind==='consumable'?'取出 1 份':'装入背包'}</button>${wear}`;
  if(!exchange)return into;
  const {out,plan}=exchange;
  const stays=plan.left.length?`<p class="warn">替换后留在家中 · ${esc(plan.left.map(i=>ITEM_MAP[i.defId]?.name).join('、'))}</p>`:'';
  return `${stays}<button class="btn primary" data-act="exchange" data-val="${uid}" data-before="${esc(out.uid)}">换下${esc(defOf(out).name)}，放回仓库</button>${into}`;
}

export function showKeys(){
  closeInspect();
  const el=document.createElement('dialog');
  el.id='item-detail';el.className='ornament sheet keyring';
  el.setAttribute('aria-label','钥匙库');
  el.innerHTML=keyring();
  el.addEventListener('close',()=>el.remove(),{once:true});
  document.getElementById('modal-root')?.append(el);
  el.showModal();
}
export function closeInspect() {
  const dialog=document.querySelector<HTMLDialogElement>('#item-detail[open]');
  if(!dialog)return false;
  dialog.close();dialog.remove();
  return true;
}
function vitals(){
  const r=G.run;
  return `气血 ${r.hp}/${r.maxHp}　灵力 ${r.mana}/${r.maxMana}`;
}
function canEat(d:ItemDef) {
  const r=G.run;
  return r.hp>0&&((d.hpRestore&&r.hp<r.maxHp)||(d.manaRestore&&r.mana<r.maxMana));
}
function stackControls(it:ItemInstance) {
  const n=stackCount(it),parts=portions(it);
  if(!G.run.active){
    if(parts.length<2)return '';
    const group=departurePlan().groups.find(g=>g.item.uid===it.uid);
    if(!group)return '';
    const ids=stackIds(group.item);
    return `<div class="stack-meals">
      ${parts.map(({d,n})=>{
        const uid=group.uids[ids.indexOf(d.id)];
        const value=d.kind==='material'?'存入一件可得 '+materialReturn(d):'每份 '+foodRestore(d);
        return `<div><span>${esc(d.name)} ×${n}<small>${value}</small></span>
          <button class="btn tiny" data-act="vault" data-val="${esc(uid)}" data-count="1">存入 1 件</button></div>`;
      }).join('')}
    </div>`;
  }
  if(!G.run.bag.includes(it))return '';
  const meals=defOf(it).kind==='consumable'?`<div class="stack-meals">
    <strong>${vitals()}</strong>
    ${parts.map(({d,n})=>`<div><span>${esc(d.name)} ×${n}<small>每份 ${foodRestore(d)}</small></span>
      <button class="btn primary tiny" data-eat-id="${esc(d.id)}" ${canEat(d)?'':'disabled'}>${canEat(d)?'吃 1 份':'已满'}</button></div>`).join('')}
  </div>`:'';
  if(n===1)return meals;
  const full=bagUsedCells()>=bagCells();
  return `${meals}<div class="stack-controls">
    <label>数量 <select aria-label="拆出或放下数量">${Array.from({length:n-1},(_,i)=>`<option>${i+1}</option>`).join('')}</select></label>
    <button class="btn tiny" data-stack="split" ${full?'disabled':''}>拆分</button>
    <button class="btn tiny" data-stack="drop">放在脚下</button>
  </div>
  <small>${full?'拆分需要空格。':''}${parts.length>1?'拆出或放下时先取低品质。':''}将同款拖到一起可合并。</small>`;
}

export function inspect(uid:string) {
  const it=findItem(uid);
  if(!it)return;
  closeInspect();
  const el=document.createElement('dialog');
  el.id='item-detail';el.className='ornament sheet';
  el.setAttribute('aria-label','物品详情');
  el.innerHTML=`<button data-act="back-inspect" class="text-btn back-inspect" autofocus>返回</button>
    ${tooltipBody(defOf(it),it,true)}
    ${stackControls(it)}
    <div class="row">${inspectActions(it)}</div>`;
  el.addEventListener('click',e=>{
    const btn=(e.target as Element).closest<HTMLButtonElement>('[data-eat-id],[data-stack]');
    if(!btn||btn.disabled||!G.run.active||!G.run.bag.includes(it))return;
    const {eatId,stack}=btn.dataset;
    const count=Number(el.querySelector<HTMLSelectElement>('.stack-controls select')?.value);
    if(!closeInspect())return;
    if(eatId){
      A.onEat(eatId,uid);
      const left=findItem(uid);
      if(bagIsOpen()&&left&&portions(left).some(({d})=>canEat(d)))inspect(uid);
    }else if(stack==='split'||stack==='drop')A.onStack(uid,stack,count);
  });
  el.addEventListener('close',()=>el.remove(),{once:true});
  document.getElementById('modal-root')?.append(el);
  el.showModal();
}
function onHover(e:MouseEvent){
  if(dragState?.active||!matchMedia('(any-hover: hover)').matches)return;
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

type Source='bag'|'equip'|'ground'|'vault'|'stash'|'worn';
type Drop=EquipSlot|'bag'|'ground'|'vault'|'stash';
type Point={x:number;y:number};
let dragState:{
  pointerId:number; from:Source; uid:string; entry?:BoardLootItem; def:ItemDef;
  node:HTMLElement; start:Point; scroll?:{host:HTMLElement;top:number;moved:boolean}; active:boolean; ghost?:HTMLDivElement; hover?:HTMLElement; aim?:HTMLElement;
}|null=null;
let suppressClickUntil=0;

function hit(x:number,y:number){
  const el=document.elementFromPoint(x,y);
  const screen=el?.closest('.kit-screen');
  if(!screen||!dragState||el.closest('button:not([data-source],.eslot),select,summary'))return;
  const {from,def}=dragState;
  let box=el.closest<HTMLElement>('[data-drop]');
  let target=box?.dataset.drop as Drop;
  let spot:Point|undefined;
  if(from==='vault'||from==='stash'||from==='worn'){
    const slot=el.closest<HTMLElement>('.eslot');
    if(slot){
      if(from==='worn'||!def.slot)return;
      target=slot.dataset.slot as EquipSlot;box=slot;
    }else if(from==='worn'){
      if(target!=='stash'&&!el.closest('.bag-grid-v2'))return;
    }else if(target!==(from==='vault'?'stash':'vault'))return;
  }else{
    // 只有明确的地面落点接受放下。松在关闭、钥匙库等控件上不改变行装。
    const slot=el.closest<HTMLElement>('.eslot');
    if(slot&&from==='bag'){
      target=slot.dataset.slot as EquipSlot;box=slot;
    }else if(el===screen&&from!=='ground'){
      box=screen.querySelector('[data-drop="ground"]');target='ground';
    }else if(target==='bag'){
      const grid=el.closest<HTMLElement>('.bag-grid-v2');
      if(grid){
        const r=grid.getBoundingClientRect(),cols=bagCols(),rows=bagRows(),{w,h}=itemSize(def);
        const cx=(x-r.left)*cols/r.width,cy=(y-r.top)*rows/r.height;
        spot={x:Math.min(cols-w,Math.max(0,Math.round(cx-w/2))),y:Math.min(rows-h,Math.max(0,Math.round(cy-h/2)))};
        box=grid;
      }else if(from==='bag'||el.closest('button,summary'))return;
    }else if(target!=='ground'||from==='ground')return;
  }
  return box?{box,target,spot}:undefined;
}
function onPointerDown(e:PointerEvent){
  if(dragState||!e.isPrimary||e.button!==0)return;
  suppressClickUntil=0;
  const node=(e.target as Element).closest<HTMLElement>('.kit-screen [data-source]');
  if(!node)return;
  const from=node.dataset.source as Source,uid=node.dataset.item;
  const entry=from==='ground'?curTile().loot[Number(node.dataset.val)]:undefined;
  const it=uid&&findItem(uid);
  const def=it?defOf(it):entry&&entry.id===node.dataset.info?ITEM_MAP[entry.id]:undefined;
  if(!def)return;
  dragState={pointerId:e.pointerId,uid,entry,def,node,from,start:{x:e.clientX,y:e.clientY},active:false};
  const host=e.pointerType==='touch'&&node.closest<HTMLElement>('.kit-catalog')?.closest<HTMLElement>('.kit-scroll');
  if(host&&host.scrollHeight>host.clientHeight)dragState.scroll={host,top:host.scrollTop,moved:false};
  window.addEventListener('pointermove',onPointerMove,{passive:false});
  window.addEventListener('pointerup',onPointerUp);
  window.addEventListener('pointercancel',onPointerUp);
}
function previewDrop(st:NonNullable<typeof dragState>,dest:ReturnType<typeof hit>){
  const next=dest?.box;
  if(next!==st.hover){
    st.hover?.classList.remove('drop-hover','drop-blocked');
    st.hover=next;
    next?.classList.add('drop-hover');
    st.aim?.remove();st.aim=undefined;
  }
  const {from,def}=st;
  const {w,h}=itemSize(def);
  let blocked=false;
  if(dest?.spot&&w&&h&&!(from==='equip'&&def.slot==='backpack')){
    const fit=bagSpot(def.id,dest.spot,from==='bag'?st.uid:undefined);
    blocked=!fit;
    if(w<=bagCols()&&h<=bagRows()){
      if(!st.aim){
        st.aim=document.createElement('i');
        st.aim.className='kit-aim';st.aim.setAttribute('aria-hidden','true');
        next.appendChild(st.aim);
      }
      const {x,y}=fit||dest.spot;
      st.aim.style.gridArea=`${y+1}/${x+1}/span ${h}/span ${w}`;
    }
  }else if(next?.classList.contains('eslot'))blocked=def.slot!==dest.target;
  next?.classList.toggle('drop-blocked',blocked);
  st.ghost.classList.toggle('drop-blocked',blocked);
}
function onPointerMove(e:PointerEvent){
  const st=dragState;
  if(!st||st.pointerId!==e.pointerId)return;
  if(!st.active){
    const dx=e.clientX-st.start.x,dy=e.clientY-st.start.y;
    if(Math.hypot(dx,dy)<7)return;
    // 手指留在长列表内上下滑动时滚动。跨栏后再拖出按下的那一件。
    if(st.scroll&&Math.abs(dy)>Math.abs(dx)&&st.scroll.host.contains(document.elementFromPoint(e.clientX,e.clientY))){
      st.scroll.moved=true;st.scroll.host.scrollTop=st.scroll.top-dy;
      if(e.cancelable)e.preventDefault();
      return;
    }
    st.active=true;hideTip();
    const g=document.createElement('div');
    g.className='drag-ghost';
    g.innerHTML=`<span class="dg-ic">${itemIcon(st.def)}</span><span>${esc(st.def.name)}</span>`;
    document.body.appendChild(g);st.ghost=g;
    st.node.classList.add('drag-origin');
    document.body.classList.add('item-dragging');
  }
  st.ghost.style.left=e.clientX+'px';
  st.ghost.style.top=e.clientY+'px';
  previewDrop(st,hit(e.clientX,e.clientY));
  if(e.cancelable)e.preventDefault();
}
function onPointerUp(e:PointerEvent){
  const st=dragState;
  if(!st||st.pointerId!==e.pointerId)return;
  const dest=st.active&&e.type==='pointerup'&&st.node.isConnected?hit(e.clientX,e.clientY):undefined;
  window.removeEventListener('pointermove',onPointerMove);
  window.removeEventListener('pointerup',onPointerUp);
  window.removeEventListener('pointercancel',onPointerUp);
  st.node.classList.remove('drag-origin');
  st.ghost?.remove();st.aim?.remove();st.hover?.classList.remove('drop-hover','drop-blocked');
  document.body.classList.remove('item-dragging');dragState=null;
  // 连续触摸拖放后，有些浏览器会省掉紧接着的合成 click。只提交同一张卡上的轻触。
  if(!st.active&&st.scroll?.moved){suppressClickUntil=Date.now()+450;return;}
  const tap=!st.active&&e.type==='pointerup'&&e.pointerType==='touch'&&st.node.isConnected&&
    st.node.contains(document.elementFromPoint(e.clientX,e.clientY));
  if(!st.active&&!tap)return;
  suppressClickUntil=Date.now()+450;
  if(tap){st.node.click();return;}
  if(!dest)return;
  if(st.from==='worn')return A.onHomeGear(st.uid,dest.target==='stash'?'store':'remove');
  if(st.from==='stash'||st.from==='vault'){
    if(dest.box.classList.contains('eslot')){
      if(st.def.slot===dest.target)A.onHomeGear(st.uid,'wear');
      return;
    }
    if(st.from==='stash')return A.onStashClick(st.uid);
    return A.onStore('stack',st.uid);
  }
  if(!bagIsOpen())return;
  if(st.from==='ground')return A.onPickGround(st.entry,dest.spot);
  if(dest.target==='stash'||dest.target==='vault')return;
  A.onDropItem(st.uid,dest.target,dest.spot);
}

export function cancelDrag(){
  hideTip();
  if(dragState)onPointerUp({type:'pointercancel',pointerId:dragState.pointerId} as PointerEvent);
}

function haulCard(){
  const {ids,gear,food,materials,stock}=carriedHaul();
  if(!ids.length)return '';
  const extras=stockSummary(stock);
  return `<details class="bag-haul">
    <summary>随身 ${ids.length} 件 · 倒下会丢失</summary>
    <p>装备 ${gear.length} 件 · 食物 ${food.length} 份</p>
    ${extras||materials?`<p>回家存入材料可得　${[materials?'灵钱 +'+materials:'',esc(extras)].filter(Boolean).join(' · ')}</p>`:''}
    <div>${itemSummary(ids)}</div>
  </details>`;
}
function groundCard(e:BoardLootItem,i:number){
  const d=ITEM_MAP[e.id],card=stackCard(d,e.count,'ground',String(i));
  if(d.kind!=='consumable')return card;
  const action=canEat(d)?'吃 1 份':'已满';
  return `<div class="ground-ration">${card}
    <button data-eat-ground="${i}" data-food="${esc(d.id)}" ${canEat(d)?'':'disabled'}
      aria-label="${action} · ${esc(d.name)} · ${foodRestore(d)}">
      ${action}<small>${foodRestore(d)}</small>
    </button>
  </div>`;
}
function floorPanel(){
  const t=curTile(),count=t.loot.reduce((n,e)=>n+e.count,0);
  if(!count)return '<div class="empty-floor" data-drop="ground">放在脚下</div>';
  const stuck=floorPlan().left.length;
  const compacted=stuck?floorPlan(false).left.length:0;
  const tip=compacted<stuck?'整理行囊后可多放 '+(stuck-compacted)+' 件':
    stuck?'有 '+stuck+' 件暂时放不下':'拖入行囊，或点一下捡起';
  return `<section class="kit-panel floor-panel" data-drop="ground" aria-label="脚下物品">
    <header class="kit-head"><h2>${emblem('leaf')}地面</h2><small>${count} 件</small>${closeButton()}</header>
    <div class="kit-scroll"><div class="kit-catalog">${t.loot.map(groundCard).join('')}</div></div>
    <footer class="kit-foot">
      <small class="${stuck?'warn':''}">${tip}</small><button class="btn primary tiny" data-act="retry-pickup">全部捡起</button>
    </footer>
  </section>`;
}
export function bagContent(){
  const r=G.run,solo=!curTile().loot.length;
  const pool=combatDicePool(),attack=pool.filter(d=>d.type==='attack').length;
  const weapon=weaponNames[heldWeapon()];
  return `<div id="bag-modal" class="kit-screen kit-field ${solo?'kit-solo':'kit-pair'}" role="dialog" aria-modal="true" aria-labelledby="camp-heading" tabindex="-1">
    <section class="kit-panel pack-panel" data-drop="bag">
      ${inventoryTitle(false,solo)}
      <div class="kit-scroll">
        <div class="kit-hero">
          <canvas id="paperdoll" width="128" height="146" aria-label="${weapon||'小剑仙'}"></canvas>
          <div><strong>小剑仙${weapon?' · '+weapon:''}</strong>
            <div class="kit-vitals">${vitals()}</div>
            <div class="bag-dice"><b>战斗骰 ${pool.length} 枚</b>
              <span>攻击 ${attack}</span><span>防御 ${pool.length-attack}</span></div>
          </div>
        </div>
        ${equipmentSlots(equippedInstances(),true)}
        <div class="kit-section load-line"><h3>行囊</h3>${bagMeter()}
          <button class="btn tiny" data-act="compact">整理行囊</button></div>
        ${carryGrid(r.bag,bagCols(),bagRows(),true)}
        ${haulCard()}
        ${buildSummary(true)}
      </div>
    </section>${floorPanel()}
  </div>`;
}
