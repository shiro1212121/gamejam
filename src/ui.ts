import { initSound, play, toggleSound, soundLabel } from './presentation/audio';
import { EVENTS, EVENT_MAP } from './config';
import { G, defOf, temporaryProgress } from './state';
import { filterStore } from './ui/wardrobe';
import { isCameraDragClick, isTraveling, renderAll, renderPaperdoll } from './render';
import { artSrc } from './art/resolve';
import { GAME_SPEC, SPEC_VERSION } from './spec';
import { $, esc } from './ui/shared';
import { initBag, inspect, closeInspect, bagIsOpen, bagContent, cancelDrag, hideTip, suppressClick } from './ui/bag';
import { baseContent, campPage, quizContent } from './ui/camp';
import { renderHUD, renderDice, renderTileCard, toggleMapAction } from './ui/hud';
import { isRolling } from './ui/dice';
import { dismissLootTips } from './ui/loot';
import { atlasPanel, bindAtlas } from './ui/atlas';
import { battlePlaying, leaveBattle, presentBattle, skipBattle, type BattlePlay } from './ui/battle';
import { combatSelection, toggleCombatDie } from './ui/combatRoll';
import { doorContent, eventContent, fleeContent, resultContent } from './ui/dialogs';
import type { BoardDoor, CombatState, DeathCause, EquipSlot, EventDef, FleeCheckState, ResultReport } from './types';

export { setSelectedRing, getSelectedRing, campPage } from './ui/camp';
export { bagIsOpen } from './ui/bag';
export { showMoveShortage } from './ui/hud';
export { showLootTips, clearLootTips } from './ui/loot';
export { isRolling, skipDiceRoll, playDiceRoll } from './ui/dice';
export { battlePlaying, skipBattle } from './ui/battle';

export interface UIActions {
  onQuizPick(step: number, affix: string): void;
  onSelectRing(ring: number): void;
  onStartRun(ring: number): void;
  onUpgrade(key: 'affix' | 'bag' | 'vault' | 'rare' | 'technique'): void;
  onStyleSelect(id:string):void;
  onRevisit(id:string):void;
  onStashClick(uid: string,confirmed?:boolean): void;
  onVaultClick(uid: string): void;
  onExchange(uid:string,oldUid:string):void;
  onForge(uid:string,fromId:string):boolean;
  onPackFirst(uid:string):void;
  /** 拖拽落点：装备槽 / 背包网格 / 地面 */
  onDropItem(uid: string, target: EquipSlot | 'bag' | 'ground'): void;
  onUnequip(slot: EquipSlot): void;
  onAffixClick(id: string): void;
  onTechniqueClick(id: string): void;
  onCombatRoll(): void;
  onCombatReroll(indices:number[]): void;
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
  onOpenBase(section?:'journal'): void;
  onReset(): void;
  onShowSpec(): void;
  onFocus(): void;
  onOpenBag(): void;
  onDiscard(uid: string): void;
  onCompact(): void;
  onRetryPickup(): void;
}

let A: UIActions;
let toastTimer=0;
export function initUI(actions:UIActions) {
  A=actions;
  // 先处理已有的纸签，再由原按钮响应点击。领取奖励或跳过开箱的同一次点击不会关闭新纸签。
  document.addEventListener('click',e=>{
    if(!suppressClick(e)&&!isCameraDragClick(e))dismissLootTips();
  },true);
  document.addEventListener('click',onClick);
  document.addEventListener('change',e=>{
    const select=e.target as HTMLSelectElement;
    if(!select.dataset?.filter||G.run.active||$('modal-root').dataset.page!=='base')return;
    filterStore(select.dataset.filter,select.value);
    showBase(true);
  });
  initBag(actions);
  initSound();
  // 外部样式表位于 assets/，背景路径要和页面里的图片使用同一个基准。
  for(const scene of ['meadow','court'] as const){
    const src=artSrc(`scenes/${scene}`);
    const href=document.baseURI?new URL(src,document.baseURI).href:src;
    document.documentElement.style.setProperty('--'+scene,`url("${href}")`);
  }
}
function onClick(e:MouseEvent) {
  if(suppressClick(e))return;
  const el=(e.target as Element).closest<HTMLElement>('[data-act]');
  if(!el||el.hasAttribute('disabled'))return;
  const act=el.dataset.act!,val=el.dataset.val||'';
  if(act==='combat-skip'){skipBattle();return;}
  if(battlePlaying()||isRolling()||isTraveling())return;
  if($('modal-root').childElementCount&&!$('modal-root').contains(el))return;
  hideTip();
  switch(act) {
    case 'sound':toggleSound();el.textContent=soundLabel();break;
    case 'camp-tab': if(val==='gear')filterStore('clear');campPage(val); showBase(true); break;
    case 'inspect': inspect(val);break;
    case 'back-inspect': closeInspect();break;
    case 'forge-preview': inspect(val,'forge');break;
    case 'forge':
      if(closeInspect())inspect(val,A.onForge(val,el.dataset.before||'')?'done':'forge');
      break;
    case 'filter': filterStore(val);showBase(true);break;
    case 'exchange': closeInspect();A.onExchange(val,el.dataset.before||'');break;
    case 'wear': {
      const it=G.run.bag.find(i=>i.uid===val);
      const slot=it&&defOf(it)?.slot;
      if(slot&&closeInspect())A.onDropItem(val,slot);
      break;
    }
    case 'reset-request':
      panel('reset',`<h2>${temporaryProgress()?'重置临时档？':'重置本机存档？'}</h2><p class="quote">${temporaryProgress()?'只清空本标签页的临时进度，原存档和配置草稿保留。':'仓库、养成和探索进度将一同清空。这个操作无法撤销。'}</p>
        <div class="row end"><button class="btn primary" data-act="close">取消</button><button class="btn danger" data-act="reset">确认重置</button></div>`);
      break;
    case 'quiz': A.onQuizPick(Number(el.dataset.step), val); break;
    case 'ring': A.onSelectRing(Number(val)); break;
    case 'start': A.onStartRun(Number(val)); break;
    case 'upgrade': A.onUpgrade(val as 'affix' | 'bag' | 'vault' | 'rare' | 'technique'); break;
    case 'stash': closeInspect();A.onStashClick(val); break;
    case 'style': A.onStyleSelect(val); break;
    case 'style-stock':
      if(!G.run.active){
        filterStore('clear');filterStore('style',val);
        campPage('gear');showBase(true);
      }
      break;
    case 'revisit': A.onRevisit(val); break;
    case 'recycle': A.onStashClick(val,true); break;
    case 'pack-first': A.onPackFirst(val); break;
    case 'vault': A.onVaultClick(val); break;
    case 'unequip': A.onUnequip(val as EquipSlot); break;
    case 'affix': A.onAffixClick(val); break;
    case 'technique': A.onTechniqueClick(val); break;
    case 'combat-die': toggleCombatDie(el); break;
    case 'combat-reroll': A.onCombatReroll(combatSelection()); break;
    case 'combat-roll': A.onCombatRoll(); break;
    case 'combat-flee': A.onCombatFlee(); break;
    case 'combat-close': A.onCombatClose(); break;
    case 'flee-roll': A.onFleeRoll(); break;
    case 'flee-fight': A.onFleeFight(); break;
    case 'flee-continue': A.onFleeContinue(); break;
    case 'event': A.onEventPick(Number(val)); break;
    case 'move-roll': A.onMoveRoll(); break;
    case 'search-roll': A.onSearchRoll(); break;
    case 'switch-action':
      toggleMapAction();
      if(e.detail)el.blur();
      break;
    case 'pick-move': A.onPickMove(Number(val)); break;
    // 门提示弹窗里的「开门」：先关弹窗，否则 openDoor() 的 canAct() 会被 modalOpen() 拦下
    case 'door-open': closeModal(); A.onOpenDoor(val); break;
    case 'extract': A.onExtract(); break;
    case 'open-base': A.onOpenBase(); break;
    case 'open-journal': A.onOpenBase('journal'); break;
    case 'reset': A.onReset(); break;
    case 'spec': A.onShowSpec(); break;
    case 'focus': A.onFocus(); break;
    case 'open-bag': A.onOpenBag(); break;
    case 'put-down': if(closeInspect())A.onDiscard(val); break;
    case 'discard': A.onDiscard(val); break;
    case 'compact': A.onCompact(); break;
    case 'retry-pickup': A.onRetryPickup(); break;
    case 'open-map': if(!isCameraDragClick(e))toggleMap(); break;
    case 'close': dismiss();break;
  }
}

let releaseAtlas:(()=>void)|undefined;
function content(id:string,html:string,resetScroll=false){
  releaseAtlas?.();releaseAtlas=undefined;
  const host=$('modal-root');
  const scroll='.camp-scroll, .sheet, .grid-scroll';
  if(resetScroll||host.dataset.page!==id&&['event','door','flee','bag','result','atlas'].includes(id)){
    $('stage-toast').classList.remove('show');
  }
  const old=resetScroll||host.dataset.page!==id?[]:[...host.querySelectorAll(scroll)].map(x=>[x.scrollTop,x.scrollLeft]);
  cancelDrag();
  leaveBattle();
  host.dataset.page=id;
  host.innerHTML=html;
  host.querySelectorAll(scroll).forEach((el,i)=>{
    if(old[i]){el.scrollTop=old[i][0];el.scrollLeft=old[i][1];}
  });
}
function panel(id:string,html:string,cls=''){
  content(id,`<div class="veil"><div role="dialog" aria-modal="true" class="sheet ornament ${cls}">${html}</div></div>`);
}
export function closeModal(){
  content('','');
  if(G.run.active)renderAll();
}
export function dismiss(){
  if(closeInspect())return;
  if(!['bag','door','spec','reset','recycle','atlas'].includes($('modal-root').dataset.page||''))return;
  closeModal();
  if(!G.run.active&&G.save.quizDone)showBase();
}
export function showRecycle(uid:string,name:string,gain:number){
  panel('recycle',`<h2>折算「${esc(name)}」？</h2>
    <p class="quote">保险库已满。折算可得 ${gain} 材料，装备会永久消失。也可以取消，先从保险库移出一件。</p>
    <div class="row end"><button class="btn primary" data-act="close">保留装备</button>
    <button class="btn danger" data-act="recycle" data-val="${esc(uid)}">确认折算 +${gain}</button></div>`);
}
export function showQuiz(step:number){content('quiz',quizContent(step));}
export function showBase(resetScroll=false){content('base',baseContent(),resetScroll);}
export function showBag(){
  if(!G.run.active)return;
  if(G.run.unreadBag?.length){
    G.run.unreadBag=undefined;
    renderHUD();
  }
  panel('bag',bagContent(),'wide');
  renderPaperdoll();
}
export function showDoorMessage(d:BoardDoor){panel('door',doorContent(d));}
export function showEvent(ev:EventDef){play('story');panel('event',eventContent(ev),'event-sheet');}
export function showFleeCheck(s:FleeCheckState,name:string){panel('flee',fleeContent(s,name));}
export function showCombat(s:CombatState,play:BattlePlay='deal'){
  cancelDrag();
  if(!s.report)$('stage-toast').classList.remove('show');
  $('modal-root').dataset.page='battle';
  presentBattle(s,play);
}
export function showResult(outcome:'success'|'dead',s:ResultReport,cause?:DeathCause){
  window.clearTimeout(toastTimer);
  $('stage-toast').classList.remove('show');
  play(outcome==='success'?'won':'lost');
  panel('result',resultContent(outcome,s,cause),'result-sheet');
}
export function showSpec(){
  panel('spec',`<header class="row"><h2>桃源行记</h2><small>v${esc(SPEC_VERSION)}</small><button class="text-btn" data-act="close">返回</button></header>
    <div class="guide">${esc(GAME_SPEC)}</div><div class="row end"><button class="btn primary" data-act="close">回营地</button></div>`,'guide-sheet');
}
export function eventById(id:string){return EVENT_MAP[id]||EVENTS[0];}

export function clearToast(){
  window.clearTimeout(toastTimer);
  $('stage-toast').classList.remove('show');
}

export function toast(text: string): void {
  const el = $('stage-toast');
  el.textContent = text;
  el.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), Math.min(5300,Math.max(1900,text.length*105)));
}


export function toggleMap(){
  const host=$('modal-root');
  if(host.dataset.page==='atlas'){closeModal();return;}
  if(host.childElementCount||!G.run.active||isRolling()||isTraveling())return;
  content('atlas',atlasPanel());
  releaseAtlas=bindAtlas(closeModal);
}

export function refresh(): void {
  renderHUD(); renderDice(); renderTileCard();
  if (bagIsOpen()) showBag();   // 弹窗打开时，交互后重绘里面三块
  renderAll();
}
