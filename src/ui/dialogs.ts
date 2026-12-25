import { storyResult } from './story';
import { bypassWarning } from '../story';
import { BASE, DICE_MAP, EVENT_MAP, ITEM_MAP, LOOT_POOL_MAP, RINGS, SLOT_LABEL, STYLE_MAP, TECHNIQUE_MAP } from '../config';
import { checkChance, costProblem, eventPlaceLabel, followsChoice, nextChapter, recap } from '../encounters';
import { trailReceipt } from '../trails';
import { chestRetries } from '../chestRoll';
import { qualityName } from '../data/chestRules';
import { gradeName, stockSummary } from '../progression';
import { curTile, doorCostLabel, locationLabel } from '../board';
import { enemyRuleById } from '../enemyRules';
import { G, lockFor, hasDoorCost } from '../state';
import { actionPrice, artImg, emblem, esc, itemSummary } from './shared';
import { actionDie, resourceFace, settled } from './dice';
import type { BoardDoor, DeathCause, EventDef, EventOption, FleeCheckState, ResultReport } from '../types';

export function doorContent(d:BoardDoor){
  const r=G.run,other=r.board[d.hostId===r.cur?d.toId:d.hostId];
  const ok=hasDoorCost(d.cost),secret=d.kind==='secret',key=d.cost.some(c=>lockFor(c.id));
  return `<div class="dialog-head">${artImg('props/gate')}<div><small>通往${esc(locationLabel(other))}</small>
      <h2>${secret?'发现暗门':'前方有门'}</h2></div></div>
    <p class="quote">${esc(ok&&key?'钥匙已收入钥匙库。':d.message)}</p>
    <p>${key?(ok?'已持有':'缺少钥匙'):'开启条件'} <b>${esc(key?ITEM_MAP[d.cost[0].id].name:doorCostLabel(d.cost))}</b></p>
    <small>开启后永久通行。${r.pendingMp?'本次移动力保留，开门后再选方向。':''}</small>
    <div class="row end"><button class="btn" data-act="close">先离开</button>
    <button class="btn primary" data-act="door-open" data-val="${esc(d.key)}" ${ok?'':'disabled'}>${ok?'开门':key?'未获钥匙':'材料不足'}</button></div>`;
}
function restoreText(label:string,value:number,room:number){
  if(room<=0)return label+'已满';
  return label+' +'+Math.min(value,room)+(value>room?'（回满）':'');
}
function choiceInfo(o:EventOption,ev:EventDef) {
  const r=G.run,terms:string[]=[];
  const why=costProblem(o,ev);
  if(o.fromChoice!=null)terms.push('上回解锁');
  if(o.wearStyle&&!why)terms.push(STYLE_MAP[o.wearStyle].name+' · 已穿戴');
  if(o.hpCost)terms.push('气血 −'+o.hpCost);
  if(o.manaCost)terms.push('灵力 −'+o.manaCost);
  if(o.check){
    const p=checkChance(o.check);
    const odds=p>0&&p<.01?'<1%':p<1&&p>.99?'>99%':Math.round(p*100)+'%';
    const die=DICE_MAP[o.check.loanDieId];
    if(die)terms.push('借 '+die.name+' 一枚');
    terms.push(`${o.check.type==='move'?'移动':'搜集'} ≥ ${o.check.need}（首投 ${odds}）`);
    if(o.check.type==='search'&&chestRetries())terms.push('可整组重骰一次');
  }
  if(o.effect==='heal')terms.push(restoreText('气血',o.value,r.maxHp-r.hp+(o.hpCost||0)));
  const mana=o.effect==='mana'?o.value:0;
  if(mana)terms.push(restoreText('灵力',mana,r.maxMana-r.mana+(o.manaCost||0)));
  if(o.effect==='damage')terms.push('气血 −'+o.value);
  if(o.effect==='loot'||o.effect==='material')terms.push('材料 ×'+o.value);
  if(o.poolId)terms.push('抽取 '+LOOT_POOL_MAP[o.poolId]?.name);
  for(const id of new Set(o.items||[])) {
    const n=o.items.filter(x=>x===id).length;
    const d=ITEM_MAP[id];
    if(d)terms.push((d.exclusiveEventId?'专属 · '+gradeName(d.grade)+' ':'')+d.name+(n>1?' ×'+n:''));
  }
  if(why)terms.push(why);
  return terms.join('　');
}
export function eventContent(ev:EventDef){
  const prev=recap(ev);
  let visible=0;
  return `<div class="dialog-head">${emblem('flower')}<div><small>${esc(ev.series||'桃源奇遇')}${G.save.encounters[ev.id]?.count?' · 重逢':''}</small><h2>${esc(ev.title)}</h2></div></div>
    <div class="quote">${prev?`<small class="recap">上回　${esc(prev)}</small>`:''}${esc(ev.text)}</div>
    <div class="event-costs">气血 ${G.run.hp}/${G.run.maxHp}　灵力 ${G.run.mana}/${G.run.maxMana}</div>
    <div class="ev-choices">${ev.options.map((o,i)=>{
      if(!followsChoice(ev,o))return '';
      const prize=o.items?.find(id=>ITEM_MAP[id]?.exclusiveEventId);
      return `<button class="opt${o.wearStyle||o.fromChoice!=null?' guest-option':''}" data-act="event" data-val="${i}" ${costProblem(o,ev)?'disabled':''}
          ${prize?`data-info="${esc(prize)}"`:''}>
        <small>${String(++visible).padStart(2,'0')}</small><b>${esc(o.label)}<small>${esc(choiceInfo(o,ev))}</small></b><span>›</span></button>`;
    }).join('')}</div>`;
}
export function fleeContent(s:FleeCheckState,name:string){
  const rule=!s.success&&enemyRuleById(curTile()?.refId);
  const title=s.resolved?(s.success?'绕行成功':'绕行失败'):`绕开${esc(name)}`;
  return `<div class="dialog-head">${actionDie('move')}<div>${s.resolved?`<small>${esc(name)}</small>`:''}<h2>${title}</h2></div></div>
    <div class="quote"><b>需要 ${s.need} 移动力</b>${s.resolved?` · 实得 <b>${s.total}</b><div class="escape-dice">${s.roll.map(d=>settled(resourceFace(d),false,d.color)).join('')}</div>`:` · 限投一次 · ${actionPrice(BASE.manaCostMove)}`}</div>
    ${rule?`<p><b>${esc(rule.name)}</b> · ${esc(rule.detail)}</p>`:''}
    ${!s.resolved&&bypassWarning()?`<p class="quest-clue">${esc(bypassWarning())}</p>`:''}
    <div class="row end">${s.resolved?(s.success?'<button class="btn primary" data-act="flee-continue">继续前进</button>':'<button class="btn danger" data-act="flee-fight">被迫迎战</button>'):
      `<button class="btn" data-act="flee-fight">直接迎战</button>
       <button class="btn primary" data-act="flee-roll">投骰绕行</button>`}</div>`;
}
function tripStories(ids:string[]=[]){
  const read=ids.map(id=>EVENT_MAP[id]).filter(Boolean);
  if(!read.length)return '';
  const fresh=read.filter(e=>G.save.encounters[e.id]?.count===1);
  const places=[...new Set(read.map(e=>nextChapter(e.id)).filter(Boolean).map(e=>e.sideStory?'外传《'+e.series+'》 · '+eventPlaceLabel(e.id):eventPlaceLabel(e.id)))];
  return `<div class="result-stories"><div class="row">
    <b>此行见闻 · ${read.length} 段${fresh.length?' · 初遇 '+fresh.length:''}</b>
    <button class="text-btn" data-act="open-journal">回家看见闻 ›</button>
    </div><div>${read.map(e=>'《'+esc(e.title)+'》').join('　')}</div>
    ${places.length?`<small>续集在 ${esc(places.join('、'))}</small>`:''}</div>`;
}
function outfitChanges(s:ResultReport){
  const rows=s.collection||[];
  if(!rows.length)return '';
  const lines=rows.map(row=>{
    const label=esc(STYLE_MAP[row.styleId]?.name);
    const slots=row.slots.map(({itemId,before,beforeQuality})=>{
      const d=ITEM_MAP[itemId];
      if(beforeQuality)return SLOT_LABEL[d.slot]+' 同阶新获 · '+qualityName(beforeQuality)+' → '+qualityName(d.lootLevel);
      return `${SLOT_LABEL[d.slot]} ${before?gradeName(before)+'→':'新得'}${gradeName(d.grade)}`;
    });
    return `<div><button class="text-btn" data-act="style-stock" data-val="${esc(row.styleId)}">${label} · ${row.held===4?'四栏齐全':row.held+'/4'} ›</button>
      <small>${slots.join('　')}</small></div>`;
  });
  return `<div class="outfit-progress">${lines.slice(0,2).join('')}${lines.length>2?`<details><summary>另有 ${lines.length-2} 支提升</summary>${lines.slice(2).join('')}</details>`:''}</div>`;
}
export function resultContent(outcome:'success'|'dead',s:ResultReport,cause?:DeathCause) {
  const ok=outcome==='success';
  const deposit=s.deposit&&[s.deposit.materials?'灵钱 +'+s.deposit.materials:'',stockSummary(s.deposit.stock)].filter(Boolean).join(' · ');
  const why=ok?s.brought?'行囊与穿戴已保留。':'平安回到桃源小筑。':
    cause==='starve'?'灵力耗尽后，继续行动会损失气血。':cause==='event'?'奇遇中耗尽了最后一点气血。':'斗法中气血耗尽，回家休整吧。';
  return `<div class="result-scroll${ok?'':' loss'}">
    <div class="result-head">${artImg(ok?'props/bag':'cast/girl')}<div><small>第 ${G.save.runs} 次出发 · 走过 ${G.run.step} 步</small>
      <h1>${ok?(s.summit?'闯关归来':'撤离成功'):cause==='starve'?'灵力燃尽':'此行折返'}</h1><p>${why}</p></div></div>
    ${storyResult()}
    <div class="receipt">
      <div><small>${ok?'保留穿戴':'穿戴损失'}</small><strong>${s.wornIds.length} 件</strong></div>
      <div><small>${ok?'随身行囊':'行囊损失'}</small><strong>${(ok?s.brought:s.lost)-s.wornIds.length} 件</strong></div>
    </div>
    ${ok?outfitChanges(s):''}
    ${tripStories(s.eventIds)}
    ${trailReceipt(s.firstSteps).map(line=>`<p class="gain">足迹　${esc(line)}</p>`).join('')}
    ${s.recovered?.length?`<p class="gain">沿途搜齐　${esc(s.recovered.join('、'))}</p>`:''}
    ${deposit?`<p class="gain">回家存入材料可得　${esc(deposit)}</p>`:''}
    ${(ok?s.brought:s.lost)||!s.eventIds?.length?`<h3>${ok?'此行带回':'此行丢失'}</h3><div class="item-summary">${itemSummary(ok?s.gainedIds:s.lostIds)}</div>`:''}
    ${s.bossRing?`<p class="quote">解锁了 ${esc(RINGS[s.bossRing]?.name)}，下次可以从这里出发。</p>`:''}
    </div>
    <div class="row end"><button class="btn primary" data-act="open-base">回到房间 ›</button></div>`;
}
