import { done, homePages, lidOffer, markRead, recapFor, scene, seatOffer, storyMap, storySignal } from './story';
import { fieldTask } from './storyGoal';
import { taskKeys, type SceneId, type TaskId } from './data/story';
import { missionDetails, showTaskNews, storySheet } from './ui/story';
import { showLootTips, clearLootTips } from './ui/loot';
import { initSound, play, toggleSound, soundEnabled } from './presentation/audio';
import { GUIDE_IDS, type UpgradeKey } from './types';
import { EVENTS, EVENT_MAP } from './config';
import { G, defOf, saveGame, watchSaveStatus } from './state';
import { filterStore } from './ui/wardrobe';
import { isCameraDragClick, isTraveling, renderAll, renderPaperdoll } from './render';
import { warmArrival } from './render/arrival';
import { artSrc } from './art/resolve';
import { bedAction } from './ui/bed';
import { soundIcon, roomContent } from './ui/room';
import { $, esc } from './ui/shared';
import { initBag, inspect, showKeys, closeInspect, bagIsOpen, bagContent, cancelDrag, hideTip, suppressClick } from './ui/bag';
import { baseContent, campPage, campSection, parentCampPage, setSelectedRing } from './ui/camp';
import { offerDialog } from './ui/buildAdvice';
import { bindPractice } from './ui/practice';
import { playOpening } from './ui/opening';
import { renderHUD, renderDice, renderTileCard, toggleMapAction } from './ui/hud';
import { moveGuide, searchGuide, gearGuide } from './ui/fieldGuide';
import { curTile, searchTarget } from './board';
import { isRolling } from './ui/dice';
import { dismissLootTips } from './ui/loot';
import { atlasPanel, bindAtlas } from './ui/atlas';
import { battlePlaying, leaveBattle, presentBattle, skipBattle, toggleBrief, type BattlePlay } from './ui/battle';
import { combatSelection, toggleCombatDie } from './ui/combatRoll';
import { doorContent, eventContent, fleeContent, resultContent } from './ui/dialogs';
import type { BoardLootItem, BoardDoor, CombatState, DeathCause, EquipSlot, EventDef, FleeCheckState, ResultReport } from './types';

export { setSelectedRing, getSelectedRing, campPage, campSection } from './ui/camp';
export { bagIsOpen } from './ui/bag';
export { showMoveShortage } from './ui/hud';
export { showLootTips, clearLootTips } from './ui/loot';
export { isRolling, skipDiceRoll, playDiceRoll } from './ui/dice';
export { battlePlaying, skipBattle } from './ui/battle';

export interface UIActions {
  onSelectRing(ring: number): void;
  onStartRun(ring: number, fromOpening?: boolean): void;
  onUpgrade(key: UpgradeKey, rank:number): boolean;
  onStyleSelect(id:string):void;
  onRevisit(id:string):void;
  onStashClick(uid: string,confirmed?:boolean): void;
  onStore(mode:'all'|'materials'|'stack',uid?:string,count?:number):void;
  onHomeGear(uid:string,action:'wear'|'remove'|'store'):void;
  onPickGround(entry:BoardLootItem,spot?:{x:number;y:number}):void;
  onExchange(uid:string,oldUid:string):void;
  onCook(id:string,count:number):void;
  onPackFood(id:string,count:number):void;
  onEat(defId:string,source:string|BoardLootItem):void;
  onStack(uid:string,action:'split'|'drop',count:number):void;
  onPackFirst(uid:string):void;
  /** 拖拽落点：装备槽 / 背包网格 / 地面 */
  onDropItem(uid: string, target: EquipSlot | 'bag' | 'ground',spot?:{x:number;y:number}): void;
  onUnequip(slot: EquipSlot): void;
  onChallenge():boolean;
  onOffer(uid:string,source:string):void;
  onTechniqueClick(id: string): void;
  onCombatRoll(): void;
  onCombatReroll(indices:number[]): void;
  onTradeTicket(): void;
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
  onStoryChoice(choice:'lid'|'seat'): boolean;
  onExtract(): void;
  onOpenBase(section?:'journal'): void;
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
  $('loot-tips').addEventListener('loot-end',scheduleGuide);
  const retry=document.createElement('button');
  retry.id='retry-save';
  retry.type='button';
  retry.textContent='进度未保存，请勿刷新 · 点击重试';
  retry.onclick=e=>{
    e.stopPropagation();
    if(saveGame())toast('进度已保存');
    else toast('仍无法保存，请检查浏览器存储空间');
  };
  document.body.append(retry);
  watchSaveStatus(pending=>{retry.hidden=!pending;});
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
  if((e.target as Element).matches('.room-shade,.kit-screen')){dismiss();return;}
  const el=(e.target as Element).closest<HTMLElement>('[data-act]');
  if(!el||el.hasAttribute('disabled'))return;
  const act=el.dataset.act!,val=el.dataset.val||'';
  if(act==='combat-skip'){skipBattle();return;}
  if(battlePlaying()||isRolling()||isTraveling())return;
  if($('modal-root').childElementCount&&!$('modal-root').contains(el))return;
  hideTip();
  switch(act) {
    case 'mission':openMission();break;
    case 'mission-map':closeModal();toggleMap();break;
    case 'retell':{
      const key=val as TaskId;
      if(!G.run.active&&storyMap()&&taskKeys.includes(key)&&done(key)){
        const pages=recapFor(key);
        if(key==='soy')pages.unshift('errand','buy');
        openScenes(pages,'review');
      }
      break;
    }
    case 'scene-next':nextScene();break;
    case 'scene-bag':nextScene(true);break;
    case 'scene-take':
      if(reading?.mode==='field'&&reading.pages[0]===val&&(val==='lid'||val==='seat')){
        if(A.onStoryChoice(val)){
          play('select');
          nextScene();
          toast(val==='lid'?'锅盖已收好 · 带回家':'替铁锅留了座');
        }else if(val==='lid')nextScene(true);
      }
      break;
    case 'sound':toggleSound(); syncRoomSound(); break;
    case 'opening':playOpening(syncRoomSound);break;
    case 'camp-tab':
      if(el.classList.contains('room-spot')){
        lastSpot=val;
        play(val==='travel'?'gate':val==='gear'?'step':'select');
      }
      if(val==='gear')filterStore('clear');
      campPage(val);
      showBase(true);
      break;
    case 'bed-slot':
      if(bedAction(el)){
        storySignal('ready');
        setSelectedRing(0);
        campPage('room');
        showBase(true);
        refresh();
        toast('存档已载入');
      }
      break;
    case 'keyring': showKeys();break;
    case 'inspect': inspect(val);break;
    case 'store-all': A.onStore('all');break;
    case 'store-materials': A.onStore('materials');break;
    case 'pickup-one': {
      const entry=G.run.board[G.run.cur]?.loot[Number(val)];
      if(entry&&entry.id===el.dataset.info)A.onPickGround(entry);
      break;
    }
    case 'back-inspect': closeInspect();break;
    case 'cook':
    case 'pack-food': {
      const n=el.closest('[data-food-row]')?.querySelector('input')?.valueAsNumber;
      if(act==='cook')A.onCook(val,n);
      else A.onPackFood(val,n);
      break;
    }
    case 'recycle-preview': {
      const it=G.save.stash.find(i=>i.uid===val);
      if(!G.run.active&&it&&defOf(it).kind==='equipment'){
        closeInspect();
        const d=defOf(it);
        showRecycle(val,d.name,Math.max(2,(d.power||2)*2));
      }
      break;
    }
    case 'filter': filterStore(val);showBase(true);break;
    case 'exchange': closeInspect();A.onExchange(val,el.dataset.before||'');break;
    case 'wear': {
      const it=G.run.bag.find(i=>i.uid===val);
      const slot=it&&defOf(it)?.slot;
      if(slot&&closeInspect())A.onDropItem(val,slot);
      break;
    }
    case 'ring': A.onSelectRing(Number(val)); break;
    case 'start': laterLoot=[]; A.onStartRun(Number(val)); break;
    case 'practice-select':
      practice?.select(val as UpgradeKey,Number(el.dataset.rank),el.id==='pr-train');
      break;
    case 'upgrade': practice?.train(val as UpgradeKey,Number(el.dataset.rank)); break;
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
    case 'vault': closeInspect();A.onStore('stack',val,el.dataset.count?Number(el.dataset.count):undefined);break;
    case 'home-wear': closeInspect();A.onHomeGear(val,'wear');break;
    case 'home-remove': closeInspect();A.onHomeGear(val,'remove');break;
    case 'home-store': closeInspect();A.onHomeGear(val,'store');break;
    case 'unequip': A.onUnequip(val as EquipSlot); break;
    case 'offer-open':offerDialog(val,el.dataset.source);break;
    case 'offer-confirm':{
      const dialog=el.closest('dialog');
      if(dialog?.open){dialog.close();A.onOffer(val,el.dataset.source);}
      break;
    }
    case 'technique': A.onTechniqueClick(val); break;
    case 'combat-die': toggleCombatDie(el); break;
    case 'combat-reroll': A.onCombatReroll(combatSelection()); break;
    case 'combat-ticket': A.onTradeTicket(); break;
    case 'combat-roll': A.onCombatRoll(); break;
    case 'combat-brief': toggleBrief(el); break;
    case 'combat-info': {
      const details=document.querySelector<HTMLDetailsElement>('#battle .battle-log');
      if(details){
        details.open=!details.open;
        if(details.open)details.querySelector('section').scrollTop=0;
      }
      break;
    }
    case 'combat-flee': {
      const dialog=document.querySelector<HTMLDialogElement>('#flee-warning');
      if(dialog)dialog.showModal();
      else A.onCombatFlee();
      break;
    }
    case 'combat-flee-confirm': {
      const dialog=document.querySelector<HTMLDialogElement>('#flee-warning');
      if(dialog?.open){dialog.close();A.onCombatFlee();}
      break;
    }
    case 'combat-close': A.onCombatClose(); break;
    case 'flee-roll': A.onFleeRoll(); break;
    case 'flee-fight': A.onFleeFight(); break;
    case 'flee-continue': A.onFleeContinue(); break;
    case 'event': A.onEventPick(Number(val)); break;
    case 'move-roll': A.onMoveRoll(); break;
    case 'search-roll': A.onSearchRoll(); break;
    case 'switch-action':
      toggleMapAction();
      scheduleGuide();
      if(e.detail)el.blur();
      break;
    case 'pick-move': A.onPickMove(Number(val)); break;
    // 门提示弹窗里的「开门」：先关弹窗，否则 openDoor() 的 canAct() 会被 modalOpen() 拦下
    case 'door-open': closeModal(); A.onOpenDoor(val); break;
    case 'extract': A.onExtract(); break;
    case 'open-base': A.onOpenBase(); break;
    case 'open-journal': A.onOpenBase('journal'); break;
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

let practice:ReturnType<typeof bindPractice>|undefined;
let releaseAtlas:(()=>void)|undefined;
function content(id:string,html:string,resetScroll=false){
  releaseAtlas?.();releaseAtlas=undefined;
  practice?.dispose();practice=undefined;
  const host=$('modal-root');
  const scroll='.camp-scroll, .sheet, .kit-scroll, .grid-scroll';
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
function panel(id:string,html:string,cls='',behind=''){
  content(id,behind+`<div class="veil"><div role="dialog" aria-modal="true" class="sheet ornament ${cls}">${html}</div></div>`);
}
export function closeModal(){
  content('','');
  if(G.run.active)renderAll();
}
export function dismiss(){
  if($('modal-root').dataset.page==='story'){nextScene();return;}
  if(closeInspect())return;
  if($('modal-root').dataset.page==='base'&&campSection()!=='room'){
    hideTip();campPage(parentCampPage());showBase(true);return;
  }
  if(!['bag','door','recycle','atlas','mission'].includes($('modal-root').dataset.page||''))return;
  closeModal();
  if(!G.run.active)showBase();
  else {tryStory();showTaskNews();scheduleGuide();}
}
// 演出只在地图空闲或回到房间后进场。书桌重看不执行任何任务操作。
type Reading={mode:'field'|'home'|'review';pages:SceneId[]};
let reading:Reading|undefined;
let laterLoot:string[]=[];
export function showAfterStory(ids:string[]){
  if(G.run.story?.queue.length&&!bagIsOpen())laterLoot.push(...ids);
  else showLootTips(ids);
}
function openScenes(pages:SceneId[],mode:Reading['mode']){
  if(!pages.length)return;
  reading={mode,pages};
  const id=pages[0];
  clearToast();
  play(id==='home'||id==='clock'?'gate':'story');
  panel('story',storySheet(id,mode,pages.length===1),'story-sheet',mode==='field'?'':roomContent(true));
  const sheet=$('modal-root').querySelector<HTMLElement>('.story-sheet');
  sheet.tabIndex=-1;
  sheet.setAttribute('aria-label',scene(id).title);
  sheet.focus({preventScroll:true});
}
function nextScene(bag=false){
  if(!reading)return;
  const {pages,mode}=reading;
  reading=undefined;
  const [id,...rest]=pages;
  if(mode!=='review')markRead(id);
  if(rest.length){openScenes(rest,mode);return;}
  if(mode!=='field'){showBase(true);return;}
  closeModal();
  if(bag)showBag();
  refresh();
}
function tryStory(){
  if($('modal-root').childElementCount||!G.run.active||!G.run.story||isRolling()||isTraveling())return;
  const pages=G.run.story.queue.splice(0);
  if(pages.length)openScenes(pages,'field');
  else if(laterLoot.length)showLootTips(laterLoot.splice(0));
}
// 同一次落脚会先刷新地图，再进入剧情、奇遇或战斗。等同步派发完成后再决定是否有空展示。
function scheduleGuide(){
  const r=G.run;
  if(!r.active||G.save.guides.length===GUIDE_IDS.length)return;
  queueMicrotask(()=>{
    if(r!==G.run||!r.active||r.hp<=0||isRolling()||isTraveling()||document.querySelector('dialog[open]'))return;
    const bag=bagIsOpen();
    if(!bag&&$('modal-root').childElementCount)return;
    const seen=G.save.guides;
    // 只引导实际入包的装备，等获得纸签退场。背包已打开时也能从脚下捡到第一件。
    if($('loot-tips').childElementCount)return;
    const gear=!seen.includes('gear')&&r.bag.find(i=>!r.broughtUids.includes(i.uid)&&defOf(i)?.kind==='equipment');
    if(gear){
      gearGuide(gear,uid=>{if(!bagIsOpen())showBag();inspect(uid);},scheduleGuide);
      return;
    }
    if(bag)return;
    const target=searchTarget(curTile());
    if(!seen.includes('search')&&target&&!$('btn-search').hidden){
      searchGuide(target==='door',A.onSearchRoll);
    }else if(!seen.includes('move')&&!r.pendingMp&&!$('btn-move').hidden){
      moveGuide(A.onMoveRoll);
    }
  });
}
function openMission(){
  if(!G.run.active)return;
  if(lidOffer())openScenes(['lid'],'field');
  else if(seatOffer())openScenes(['seat'],'field');
  else if(fieldTask())panel('mission',missionDetails(),'mission-sheet');
}

export function showRecycle(uid:string,name:string,gain:number){
  panel('recycle',`<h2>回收「${esc(name)}」？</h2>
    <p class="quote">回收可得 ${gain} 灵钱。这件装备将永久消失。</p>
    <div class="row end"><button class="btn primary" data-act="close">保留装备</button>
    <button class="btn danger" data-act="recycle" data-val="${esc(uid)}">确认回收 +${gain}</button></div>`);
}
export function startStory(prepared?:HTMLVideoElement){
  warmArrival();
  playOpening(()=>{
    G.save.introSeen=true;
    if(!G.save.runs){A.onStartRun(0,true);return;}
    saveGame();
    showBase();
  },prepared);
}
let lastSpot='travel';
function syncRoomSound(){
  const btn=$('modal-root').querySelector<HTMLElement>('[data-act="sound"]');
  if(!btn)return;
  btn.innerHTML=soundIcon();
  btn.title=soundEnabled()?'关闭音效':'开启音效';
  btn.setAttribute('aria-label',btn.title);
}
export function showBase(resetScroll=false){
  const host=$('modal-root');
  const wasPanel=!!host.querySelector('#camp');
  const training=campSection()==='practice';
  const spot=training&&!wasPanel?host.querySelector('.spot-practice'):null;
  const origin=(spot?.querySelector('.room-figure')||spot)?.getBoundingClientRect();
  content('base',baseContent(),resetScroll);
  if(training)practice=bindPractice(A.onUpgrade,origin,A.onChallenge);
  if(campSection()!=='room'){
    $('camp').focus({preventScroll:true});
  }else{
    if(wasPanel)host.querySelector<HTMLElement>('.spot-'+lastSpot)?.focus({preventScroll:true});
    openScenes(homePages(),'home');
  }
  showTaskNews();
}
export function showBag(){
  if(!G.run.active)return;
  if(G.run.unreadBag?.length){
    G.run.unreadBag=undefined;
    renderHUD();
  }
  const opening=!bagIsOpen();
  content('bag',bagContent());
  if(opening)$('bag-modal').focus({preventScroll:true});
  renderPaperdoll();
  scheduleGuide();
}
export function showDoorMessage(d:BoardDoor){panel('door',doorContent(d));}
export function showEvent(ev:EventDef){play('story');panel('event',eventContent(ev),'event-sheet');}
export function showFleeCheck(s:FleeCheckState,name:string){panel('flee',fleeContent(s,name));}
export function showCombat(s:CombatState,play:BattlePlay|'ticket'='deal'){
  practice?.dispose();practice=undefined;
  cancelDrag();
  if(!s.report)$('stage-toast').classList.remove('show');
  $('modal-root').dataset.page='battle';
  if(play==='ticket'){
    // 换票只改来袭和剩余次数。保留本轮勾选，不播放掷骰动画。
    const selected=combatSelection();
    presentBattle(s);
    for(const i of selected){
      const die=document.querySelector<HTMLElement>('#battle .pick-die[data-val="'+i+'"]');
      if(die)toggleCombatDie(die,true);
    }
  }else presentBattle(s,play);
}
export function showResult(outcome:'success'|'dead',s:ResultReport,cause?:DeathCause){
  window.clearTimeout(toastTimer);
  $('stage-toast').classList.remove('show');
  clearLootTips();laterLoot=[];
  play(outcome==='success'?'won':'lost');
  panel('result',resultContent(outcome,s,cause),'result-sheet');
  showTaskNews();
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
  tryStory();
  showTaskNews();
  scheduleGuide();
}
