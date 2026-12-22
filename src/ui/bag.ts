import { inventoryTitle, keyring, carryGrid, stackCard, equipmentSlots, closeButton } from './inventory';
import { heldWeapon, weaponNames, weaponOf } from '../art/held';
import { carriedHaul } from '../haul';
import { forgeQuote } from '../forge';
import { compareGear, vaultExchange } from '../equipment';
import { gradeName, stockSummary, styleName, styleRanks } from '../progression';
import { diceByIds, DICE_TYPE_LABEL, EVENT_MAP, ITEM_MAP, STYLE_MAP, SLOT_LABEL, itemSize } from '../config';
import { G, bagCols, bagRows, bagSpot, floorPlan, defOf, equippedInstances, techniqueSlots, vaultSlots } from '../state';
import { combatDicePool, curTile } from '../board';
import { bagMeter, emblem, esc, itemIcon, itemSummary, rarityName, wornStyle } from './shared';
import { techniquePanel } from './camp';
import { faceStrips } from './dice';
import type { BoardLootItem, EquipSlot, ItemDef, ItemInstance } from '../types';
import type { UIActions } from '../ui';

let A:UIActions;
let tipEl:HTMLDivElement|null=null;
export function initBag(actions:UIActions){
  A=actions;
  document.addEventListener('mouseover',onHover);
  document.addEventListener('mouseout',onOut);
  document.addEventListener('pointerdown',onPointerDown);
  window.addEventListener('blur',cancelDrag);
  window.addEventListener('resize',cancelDrag);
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
  const kind=d.slot?weaponNames[weaponOf(d)]||SLOT_LABEL[d.slot]: d.kind==='quest'?'主线物品':d.kind==='material'?'材料':'丹药';
  const size=d.kind==='consumable'?'即时使用':`占 ${w}×${h} 格`;
  const applied=inst&&equippedInstances().includes(inst);
  const footer=!expanded&&G.run.active&&inst&&d.slot?(applied?'点击可卸下，或拖回行囊':`点开试穿或拖入「${SLOT_LABEL[d.slot]}」栏`):'';
  const kept=G.run.active&&inst&&G.run.broughtUids.includes(inst.uid);
  const style=STYLE_MAP[d.styleId];
  const details=d.kind==='quest'?'放在行囊里撤离，带回家交给婶婶。':d.kind==='material'?`撤离后折算 ${d.materialValue||1} 材料${d.refine?'，另存 1 份'+gradeName(d.grade)+'修行用料':''}`:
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
  if(G.save.vault.includes(it))return `<button class="btn" data-act="vault" data-val="${uid}">放回仓库</button>`;
  if(!G.save.stash.includes(it))return '';
  const exchange=vaultExchange(it.uid);
  const into=G.save.vault.length<vaultSlots()?`<button class="btn primary" data-act="stash" data-val="${uid}">装入背包</button>`:
    `<button class="btn" data-act="stash" data-val="${uid}">折算材料…</button>`;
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

type Source='bag'|'equip'|'ground'|'vault'|'stash';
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
  if(from==='vault'||from==='stash'){
    if(target!==(from==='vault'?'stash':'vault'))return;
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
  }else if(dest?.target==='vault')blocked=G.save.vault.length>=vaultSlots();
  else if(next?.classList.contains('eslot'))blocked=def.slot!==dest.target;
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
  if(st.from==='stash')return A.onStashClick(st.uid,false,true);
  if(st.from==='vault')return A.onVaultClick(st.uid);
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
function floorPanel(){
  const t=curTile(),count=t.loot.reduce((n,e)=>n+e.count,0);
  if(!count)return '<div class="empty-floor" data-drop="ground">放在脚下</div>';
  const stuck=floorPlan().left.length;
  const compacted=stuck?floorPlan(false).left.length:0;
  const tip=compacted<stuck?'整理行囊后可多放 '+(stuck-compacted)+' 件':
    stuck?'有 '+stuck+' 件暂时放不下':'拖入行囊，或点一下捡起';
  return `<section class="kit-panel floor-panel" data-drop="ground" aria-label="脚下物品">
    <header class="kit-head"><h2>${emblem('leaf')}地面</h2><small>${count} 件</small>${closeButton()}</header>
    <div class="kit-scroll"><div class="kit-catalog">${t.loot.map((e,i)=>stackCard(ITEM_MAP[e.id],e.count,'ground',String(i))).join('')}</div></div>
    <footer class="kit-foot">
      <small class="${stuck?'warn':''}">${tip}</small><button class="btn primary tiny" data-act="retry-pickup">全部捡起</button>
    </footer>
  </section>`;
}
export function bagContent(){
  const r=G.run,solo=!curTile().loot.length;
  const pool=combatDicePool(),attack=pool.filter(d=>d.type==='attack').length;
  const styles=styleRanks(),weapon=weaponNames[heldWeapon()];
  return `<div id="bag-modal" class="kit-screen kit-field ${solo?'kit-solo':'kit-pair'}" role="dialog" aria-modal="true" aria-labelledby="camp-heading" tabindex="-1">
    <section class="kit-panel pack-panel" data-drop="bag">
      ${inventoryTitle(false,solo)}
      <div class="kit-scroll">
        <div class="kit-hero">
          <canvas id="paperdoll" width="128" height="146" aria-label="${weapon||'小剑仙'}"></canvas>
          <div><strong>小剑仙${weapon?' · '+weapon:''}</strong>
            <div class="bag-dice"><b>战斗骰 ${pool.length} 枚</b>
              <span>攻击 ${attack}</span><span>防御 ${pool.length-attack}</span></div>
          </div>
        </div>
        ${equipmentSlots(equippedInstances(),true)}
        <div class="kit-section load-line"><h3>行囊</h3>${bagMeter()}
          <button class="btn tiny" data-act="compact">整理行囊</button></div>
        ${carryGrid(r.bag,bagCols(),bagRows(),true)}
        ${haulCard()}
        <details class="kit-build"><summary>装备流派 · 心法 ${r.techniques.length} / ${techniqueSlots()}</summary>
          ${styles.length?`<div class="worn-styles">${styles.map(a=>`<span>${wornStyle(a)}</span>`).join('')}</div>`:''}
          ${techniquePanel()}
        </details>
      </div>
    </section>${floorPanel()}
  </div>`;
}
