import { fieldMission } from './story';
import { carriedHaul } from '../haul';
import { BASE, ITEM_MAP, itemSize } from '../config';
import { canRollMove, curTile, ringName, searchTarget } from '../board';
import { roadHint } from '../landmarks';
import { gradeName, stockSummary } from '../progression';
import { G } from '../state';
import { qualityName } from '../data/chestRules';
import { chestRetries } from '../chestRoll';
import { isPlayerOffscreen, isTraveling } from '../render';
import { $, actionPrice, artImg, bagMeter, esc, itemIcon } from './shared';
import { isRolling, resourceFace, settled } from './dice';
import type { BoardLootItem, BoardTile } from '../types';

function vital(kind:'hp'|'mana',v:number,max:number){
  const el=$('vital-'+kind);
  el.innerHTML=artImg(kind==='hp'?'hud/heart':'hud/spirit')+`<b id="${kind}-num">${v}/${max}</b>`;
  el.classList.toggle('low',v/max<(kind==='hp'?.35:.25));
  el.setAttribute('aria-label',`${kind==='hp'?'气血':'灵力'} ${v}，上限 ${max}`);
}
// 只记住本次停留的选择。离开地块、搜空或结束这一局，下一处重新默认搜集。
let movingFrom:BoardTile | undefined;
export function toggleMapAction(){
  if(!G.run.active || !canRollMove() || isRolling() || isTraveling())return;
  const t=curTile();
  if(!searchTarget(t))return;
  movingFrom=movingFrom===t?undefined:t;
  renderHUD();
}

function renderMapActions(t:BoardTile, mp:number, busy:boolean){
  const move=$('btn-move') as HTMLButtonElement;
  const search=$('btn-search') as HTMLButtonElement;
  const toggle=$('btn-action-switch') as HTMLButtonElement;
  const canSearch=!!searchTarget(t);
  const canRoll=canRollMove();
  if(movingFrom!==t || !canSearch || !canRoll)movingFrom=undefined;
  const searching=canSearch && !movingFrom;
  move.hidden=searching;
  search.hidden=!searching;
  toggle.hidden=!canSearch||!canRoll;
  move.disabled=busy||move.hidden||!canRoll;
  search.disabled=busy||search.hidden;
  toggle.disabled=busy||toggle.hidden;
  // 余额独立于操作，切换搜集、移动和补投时保持位置不变。
  const count=$('mp-value');
  if(count.textContent!==String(mp)){
    clearShortage();
    count.textContent=String(mp);
  }else if(busy)clearShortage();
  const action=mp>0&&canRoll?'补投':'移动';
  const moveLabel=canRoll?`<b>${action} <kbd>空格</kbd></b><small>${actionPrice(BASE.manaCostMove)}</small>`:'<b>移动</b>';
  move.innerHTML=searching?'':`${artImg('dice/jade-move')}<span>${moveLabel}</span>`;
  const retries=searching?chestRetries():0;
  const retryTag=retries?`<span class="retry-count">翻找 ${retries} 次</span>`:'';
  search.innerHTML=searching?`${artImg('dice/jade-search')}<span><b>搜集 <kbd>F</kbd></b><small>${actionPrice(BASE.manaCostSearch)}${retryTag}</small></span>`:'';
  $('switch-label').textContent=searching?'切换为'+action:'切换为搜集';
  return searching;
}

let shortageTimer=0;
function clearShortage(){
  if(!shortageTimer)return;
  window.clearTimeout(shortageTimer);
  shortageTimer=0;
  $('mp-value').classList.remove('mp-short');
  $('mp-gap').textContent='';
}
export function showMoveShortage(missing:number){
  clearShortage();
  const count=$('mp-value');
  $('mp-gap').textContent=`还差 ${missing} 点`;
  void count.offsetWidth; // 连续点同一个方向时也重放提示
  count.classList.add('mp-short');
  shortageTimer=window.setTimeout(clearShortage,1100);
}

export function renderHUD(){
  const r=G.run;
  $('hud').hidden=!r.active;
  if(!r.active){movingFrom=undefined;clearShortage();return;}
  const t=curTile(),pending=r.pendingMp>0,busy=isRolling()||isTraveling();
  vital('hp',r.hp,r.maxHp);vital('mana',r.mana,r.maxMana);
  const searching=renderMapActions(t,r.pendingMp,busy);
  const exit=$('btn-extract') as HTMLButtonElement,bag=$('btn-bag') as HTMLButtonElement;
  exit.hidden=t.kind!=='extract'||t.cleared;
  exit.disabled=busy||exit.hidden;
  bag.disabled=busy;
  const unread=r.bag.some(i=>r.unreadBag?.includes(i.uid));
  bag.classList.toggle('has-new',unread);
  bag.title=unread?'行囊有新道具 · B 或 I':'打开行囊 · B 或 I';
  bag.setAttribute('aria-label',unread?'行囊，有新道具':'行囊');
  bag.innerHTML=`${artImg('props/bag')}<span><b>行囊 <kbd>B</kbd></b>${bagMeter()}</span>`;
  $('btn-focus').classList.toggle('show',isPlayerOffscreen());
  const hint=$('stage-hint');
  hint.innerHTML=pending||busy?'':!r.mana?`<b class="hazard">灵力枯竭</b><span>行动可能掉血</span>`
    :!r.step&&!searching?'<b>先投移动骰</b><span>再选一格</span>':'';
  const note=$('road-note');
  const carried=r.bag.some(i=>ITEM_MAP[i.defId]?.slot==='weapon')&&!r.equipped.weapon;
  const tip=carried?'武器还在行囊，穿戴后生效。':'';
  const packedAtStart=!r.step&&r.broughtUids.length>0;
  const loose=packedAtStart&&r.bag.some(i=>{
    const slot=ITEM_MAP[i.defId]?.slot;
    return slot&&!r.equipped[slot];
  });
  const line=loose?'打开行囊，穿戴带入的装备。':
    packedAtStart&&r.equipped.backpack&&t.kind==='start'?'':roadHint()||tip;
  const tracked=fieldMission(busy,line);
  if(tracked)hint.innerHTML='';
  note.textContent=busy||tracked?'':line;
  note.classList.toggle('below',!!hint.innerHTML);
  $('region').textContent=ringName(r.ring);
  ($('btn-map') as HTMLButtonElement).disabled=busy;
}

function lootTag(l:BoardLootItem) {
  const d=ITEM_MAP[l.id];
  if(!d)return '';
  const size=itemSize(d);
  const restore=[d.hpRestore&&`气血 +${d.hpRestore}`,d.manaRestore&&`灵力 +${d.manaRestore}`].filter(Boolean).join(' · ');
  const amount=restore||`${size.w}×${size.h} 格`;
  const compact=d.kind==='consumable'?amount:`${size.w}×${size.h}`;
  return `<div class="loot-tag" data-info="${esc(d.id)}">${itemIcon(d)}
    <div><b>${l.rotating?'特产 · ':''}${esc(d.name)}${l.count>1?' ×'+l.count:''}</b>
      <small class="loot-full">${d.grade?gradeName(d.grade)+' · ':''}${amount}</small>
      <small class="loot-short">${compact}</small></div></div>`;
}
// 只给能执行的拾回和撤离操作留底栏。门与线索直接点地图。
export function renderTileCard(){
  const r=G.run;
  if(!r.active)return;
  const t=curTile(),pickup=t.loot.reduce((n,l)=>n+l.count,0);
  const exit=t.kind==='extract'&&!t.cleared;
  const bar=$('tile-bar'),card=$('tile-card');
  bar.hidden=!pickup&&!exit;
  bar.classList.toggle('choosing',!!r.pendingMp);
  if(bar.hidden){card.replaceChildren();return;}
  let summary='';
  if(exit){
    const haul=carriedHaul();
    const stock=stockSummary(haul.stock);
    if(haul.fresh.length)summary=`<span>可带回 ${haul.fresh.length} 件${haul.materials?' · 灵钱 +'+haul.materials:''}${stock?`<small>${esc(stock)}</small>`:''}</span>`;
  }
  card.hidden=!summary&&!pickup;
  card.innerHTML=`<div class="tile-track">${summary}
    ${pickup?`<button class="btn tiny" data-act="open-bag">整理再捡 · ${pickup}</button>`:''}
    ${t.loot.map(lootTag).join('')}
  </div>`;
  bar.classList.toggle('multi',!!pickup);
}
let last:unknown;
let timeout=0;
export function renderDice(){
  const tray=$('dice-tray'),r=G.run,roll=r.lastRoll;
  if(!r.active||!roll||roll.type!=='search'||isRolling()||isTraveling()){tray.innerHTML='';return;}
  if(last===roll)return;last=roll;
  const text=roll.quality?`命中 ${roll.total}/${roll.dice.length} · ${qualityName(roll.quality)}`:`探查 +${roll.total}`;
  tray.innerHTML=`<span>${text}</span>${roll.dice.map(d=>settled(resourceFace(d))).join('')}`;
  window.clearTimeout(timeout);timeout=window.setTimeout(()=>tray.innerHTML='',2300);
}
