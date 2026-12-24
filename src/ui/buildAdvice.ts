import { DICE_TYPE_LABEL, ITEM_MAP, SLOT_LABEL, STYLE_MAP } from '../config';
import { gearText } from '../gearText';
import { gradeName, worn } from '../progression';
import { canOffer, spiritDie } from '../spirits';
import { activeSpirits, defOf, G, techniqueSlots } from '../state';
import { combatDicePool } from '../board';
import type { CombatState, ItemDef, StyleRank } from '../types';
import { faceStrips, flatFace, settled } from './dice';
import { esc, itemIcon } from './shared';
import './buildAdvice.css';

export function skillMarkup(d:ItemDef) {
  return esc(gearText(d)).replace(/星|火/g,name=>`<i class="skill-icon ${name==='星'?'star':'fire'}" title="${name}" aria-label="${name}">${flatFace(name==='星'?'star':'poison')}</i>`);
}
export function styleStatus({def}:StyleRank,s?:CombatState){
  const gear=s?Object.values(s.gear||{}):worn();
  const lines=gear.filter(d=>d.styleId===def.id&&gearText(d)).map(d=>SLOT_LABEL[d.slot]+' · '+skillMarkup(d));
  return lines.join('<br>')||'仅骰面生效';
}

function missingSource(d:ItemDef,gear:ItemDef[]){
  if(!gearText(d))return '';
  const pool=combatDicePool(gear);
  const has=(key:string)=>pool.some(v=>v.faces.some(f=>f.icon===key||f.extra===key));
  const weapon=gear.find(i=>i.slot==='weapon');
  const armed=id=>weapon?.styleId===id&&!!gearText(weapon);
  if(d.styleId==='combo'&&d.slot==='trinket'&&!armed('combo'))return '缺少追击来源';
  if(d.styleId==='counter'&&['shoes','trinket'].includes(d.slot)&&!armed('counter'))return '缺少反击来源';
  if(d.styleId==='avatar'&&d.slot!=='weapon'&&d.slot!=='shoes'&&!armed('avatar'))return '未携带降神武器';
  if(d.styleId==='fortune'&&d.slot!=='shoes'&&!has('star')&&!gear.some(i=>i.styleId==='avatar'&&i.slot==='shoes'))return '缺少星面';
  if(d.styleId==='crit'&&d.slot!=='armor'&&!has('crit')&&!gear.some(i=>i.styleId==='crit'&&i.slot==='armor'&&i.grade>1))return '缺少暴击面';
  if(d.styleId==='ward'&&d.slot==='weapon'&&!has('defense'))return '缺少护盾面';
  return '';
}

export function buildSummary(field:boolean) {
  const gear=worn(),arts=activeSpirits(),cap=techniqueSlots();
  const list=gear.filter(d=>gearText(d));
  if(!list.length&&!cap)return '';
  return `<details class="kit-build"><summary>装备效果${cap?` · 器灵 ${arts.length} / ${cap}`:''}</summary>
    ${list.map(d=>`<div class="kit-rank"><strong>${esc(d.name)}</strong> · ${esc(STYLE_MAP[d.styleId].name)}
      <div>${skillMarkup(d)}</div><small class="warn">${missingSource(d,gear)}</small></div>`).join('')}
    ${field?arts.map(d=>`<div class="kit-rank">${esc(d.name)} · ${DICE_TYPE_LABEL[d.type]} +1</div>`).join(''):
      cap?`<button class="text-btn" data-act="camp-tab" data-val="build">${esc(arts.map(t=>t.name).join('、')||'装配器灵')} ›</button>`:''}
  </details>`;
}
export function compareBuild(d:ItemDef,expanded:boolean) {
  const gear=worn(),old=gear.find(i=>i.slot===d.slot);
  if(old===d||!d.styleId)return [];
  const next=[...gear.filter(i=>i!==old),d];
  const lost=next.map(it=>[it,missingSource(it,next)] as const).filter(([it,msg])=>msg&&(it===d||!missingSource(it,gear)));
  const rows=lost.map(([it,msg])=>`<span class="warn">${esc(it.name)} · ${msg}</span>`);
  if(expanded&&old&&gearText(old))rows.push(`<span>卸下效果 · ${skillMarkup(old)}</span>`);
  return rows;
}

function spiritRow(id:string,uid?:string,where?:string){
  const die=spiritDie(id),d=ITEM_MAP[id];
  if(!die||!d)return '';
  const equipped=G.save.techniques.includes(id),offering=!!uid;
  const known=G.save.unlockedTechniques.includes(id);
  const label=offering?(known?'已唤醒':'献祭'):equipped?'卸下':'装配';
  return `<article class="spirit-entry${!offering&&equipped?' selected':''}">
    <div class="spirit-origin">${itemIcon(d)}<div><b>${esc(offering?d.name:die.name)}</b>
    <small>${where?where+' · ':''}${gradeName(d.grade)} · ${esc(STYLE_MAP[d.styleId].name)} · ${DICE_TYPE_LABEL[die.type]} +1</small></div></div>
    <div class="spirit-strip">${faceStrips(die.faces,die.color)}</div>
    <button type="button" class="btn tiny ${offering?'offer':equipped?'':'primary'}" data-act="${offering?'offer-open':'technique'}"
      data-val="${esc(offering?uid:id)}" data-source="${esc(id)}" ${offering&&known?'disabled':''}>${label}</button></article>`;
}

export function techniquePanel(){
  const save=G.save,slots=techniqueSlots(),active=activeSpirits();
  const sources=[['储物箱',save.stash],['随身行囊',save.vault],['已穿戴',save.worn]] as const;
  const offers=sources.flatMap(([where,items])=>items.filter(it=>canOffer(defOf(it)))
    .map(it=>spiritRow(defOf(it).baseId,it.uid,where)));
  return `<div class="spirit-room">
    <header class="spirit-top"><b>出战器灵　${active.length} / ${slots}</b><span>每个器灵多投一颗对应的骰子</span></header>
    <div class="spirit-slots">${Array.from({length:slots},(_,i)=>{
      const die=active[i];
      return die?`<button class="spirit-on" data-act="technique" data-val="${esc(die.spirit)}" title="卸下${esc(die.name)}">
        ${settled(die.faces.find(f=>f.icon)||die.faces[0],false,die.color)}<b>${esc(ITEM_MAP[die.spirit].name)}</b><small>卸下</small></button>`:
        '<div class="spirit-empty"><b>＋</b>空槽</div>';
    }).join('')}</div>
    ${save.unlockedTechniques.length?`<h3>已唤醒</h3><div class="spirit-list">${save.unlockedTechniques.map(id=>spiritRow(id)).join('')}</div>`:''}
    <h3>献祭金装</h3>
    <p class="spirit-note">消耗一件金装，永久保留其中一颗骰子。同款只能献祭一次。</p>
    <div class="spirit-list">${offers.join('')||'<p class="spirit-none">带回金色武器、衣服、头冠或鞋子，即可唤醒器灵。</p>'}</div>
    <dialog id="offer-confirm" aria-labelledby="offer-title"><h3 id="offer-title">确认献祭</h3>
      <p></p><form method="dialog"><button class="btn" autofocus>保留装备</button>
      <button type="button" data-act="offer-confirm" class="btn danger">确认献祭</button></form></dialog>
  </div>`;
}
export function offerDialog(uid:string,source:string){
  const dialog=document.querySelector<HTMLDialogElement>('#offer-confirm');
  const item=ITEM_MAP[source],die=spiritDie(source);
  if(!dialog||!die||!item)return;
  const button=dialog.querySelector<HTMLButtonElement>('[data-act="offer-confirm"]');
  button.dataset.val=uid;button.dataset.source=source;
  const wearing=G.save.worn.some(it=>it.uid===uid);
  dialog.querySelector('p').textContent=`${wearing?'正在穿戴。':''}献祭后「${item.name}」会消失，永久唤醒「${die.name}」，可在出战时额外投 1 颗${DICE_TYPE_LABEL[die.type]}。`;
  dialog.showModal();
}
