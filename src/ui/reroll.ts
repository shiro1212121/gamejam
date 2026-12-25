import { curTile } from '../board';
import { ChestRoll, type SearchRoll } from '../chestRoll';
import { BASE, RINGS } from '../config';
import { chestCap, chestTiers, gearOdds, qualityName } from '../data/chestRules';
import { gradeName } from '../progression';
import type { RollDieView } from '../types';
import { esc } from './shared';

export function hitLabel(session:ChestRoll){
  return `命中 <b>${session.hits}/${session.views.length}</b>`;
}

/** 展示当前命中数下的单件概率。只读地区上限，不预抽或泄露箱内物品。 */
function scale(session:ChestRoll){
  const ring=curTile().ring,cap=chestCap(RINGS[ring],ring);
  const odds=Array.from({length:cap},(_,i)=>gearOdds(BASE.chestGearQuality,i+1,session.hits));
  return `<div class="quality-scale">
    <div>装备逐件判定 <small>若有补给 · ${qualityName(session.supplyQuality)}</small></div>
    <table aria-label="本次各阶装备初判概率">
      <thead><tr><th>单件</th>${odds.map((_,i)=>`<th>${gradeName(i+1)}</th>`).join('')}</tr></thead>
      <tbody>${(['blue','gold'] as const).map((k,i)=>`<tr class="odds-${k}"><th>${i?'金装':'蓝装'}</th>
        ${odds.map(p=>`<td>${p[k]}%</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
    <small>每箱最多一件金装。多件出金时随机留一件，其余转蓝。</small>
  </div>`;
}

/** 翻找只在结算与整组重骰之间选择。跳过演出不代替玩家决定。 */
export function chooseDice(session:SearchRoll,face:(d:RollDieView)=>string,
  resolve:(retry:boolean)=>void,check?:{label:string;need:number}){
  const panel=document.createElement('div');
  panel.className='reroll-panel sign';
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label','选择结算或整组重骰');
  panel.style.setProperty('--slots',String(session.views.length));
  const heading=session instanceof ChestRoll
    ?`<div class="reroll-heading"><strong>${chestTiers[session.tier].name}</strong><span>${hitLabel(session)}</span></div>
      ${scale(session)}`
    :`<div class="reroll-heading"><strong>${esc(check!.label)}</strong><span>本次 <b>+${session.total}</b> / 需 ${check!.need}</span></div>`;
  panel.innerHTML=`${heading}
    <div class="reroll-help"><span>全部重骰，以新结果为准</span><b>翻找余 ${session.remaining} 次</b></div>
    <div class="reroll-dice">${session.views.map(d=>
      `<span class="retry-die ${d.hit?'hit':'miss'}" title="${esc(d.name)}">${face(d)}<small>${d.hit?'命中':'未中'}</small></span>`
    ).join('')}</div>
    <div class="reroll-actions"><button type="button" data-choice="accept">结算</button><button type="button" data-choice="reroll">全部重骰</button></div>`;
  let submitted=false;
  panel.onclick=e=>{
    e.stopPropagation();
    const button=(e.target as Element).closest<HTMLButtonElement>('button[data-choice]');
    if(submitted||!button||button.disabled)return;
    const retry=button.dataset.choice==='reroll';
    if(retry&&!session.reroll())return;
    submitted=true;
    panel.remove();
    resolve(retry);
  };
  return panel;
}
