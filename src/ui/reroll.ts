import { lootLights } from '../art/lootLight';
import { ChestRoll, type SearchRoll } from '../chestRoll';
import { BASE } from '../config';
import { chestTiers, qualityBands, qualityName } from '../data/chestRules';
import type { RollDieView } from '../types';
import { esc } from './shared';

export function hitLabel(session:ChestRoll){
  const level=session.quality,light=lootLights[level-1];
  return `命中 <b>${session.hits}/${session.views.length}</b> <span class="quality-sign" style="--rim:${light.rim};--light:${light.light}">${qualityName(level)}</span>`;
}

function scale(session:ChestRoll){
  return qualityBands(BASE.chestQualityByHits,session.views.length).map(({range,level})=>{
    return `<span class="${session.quality===level?'current':''}">${range} ${lootLights[level-1].name}</span>`;
  }).join('');
}

/** 开箱默认只重投空面。点背景、跳过动画或切后台都不会替玩家决定。 */
export function chooseDice(session:SearchRoll,face:(d:RollDieView)=>string,
  resolve:(retry:boolean)=>void,check?:{label:string;need:number}){
  const panel=document.createElement('div');
  panel.className='reroll-panel sign';
  const choose=session instanceof ChestRoll;
  const indices=new Set(session.views.flatMap((d,i)=>choose&&d.hit?[]:[i]));
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label',choose?'选择重投的搜集骰':'是否消耗一次翻找，整组重骰');
  panel.style.setProperty('--slots',String(session.views.length));
  const heading=session instanceof ChestRoll
    ?`<div class="reroll-heading"><strong>${chestTiers[session.tier].name}</strong><span>${hitLabel(session)}</span></div>
      <div class="quality-scale" aria-label="命中数与品质">${scale(session)}</div>`
    :`<div class="reroll-heading"><strong>${esc(check!.label)}</strong><span>本次 <b>+${session.total}</b> / 需 ${check!.need}</span></div>`;
  panel.innerHTML=`${heading}
    <div class="reroll-help"><span>${choose?'点选要重投的骰子':'只能重骰一次，以新结果为准'}</span><b>本趟翻找余 ${session.remaining} 次</b></div>
    <div class="reroll-dice">${session.views.map((d,i)=>{
      const attrs=`class="retry-die ${d.hit?'hit':'miss'}" title="${esc(d.name)}"`;
      const contents=face(d)+`<small>${d.hit?'命中':'未中'}</small>`;
      return choose?`<button type="button" ${attrs} data-retry-die="${i}" aria-label="第 ${i+1} 颗，${esc(d.name)}，${d.hit?'命中':'未中'}">${contents}</button>`:
        `<span ${attrs}>${contents}</span>`;
    }).join('')}</div>
    <div class="reroll-actions"><button type="button" data-choice="accept">结算</button><button type="button" data-choice="reroll">全部重骰</button></div>`;
  const update=()=>{
    if(!choose)return;
    panel.querySelectorAll<HTMLButtonElement>('[data-retry-die]').forEach(btn=>{
      const picked=indices.has(Number(btn.dataset.retryDie));
      btn.setAttribute('aria-pressed',String(picked));
      btn.querySelector('small').textContent=picked?'重投':'保留';
    });
    const submit=panel.querySelector<HTMLButtonElement>('[data-choice="reroll"]');
    submit.textContent=indices.size?'重投 '+indices.size+' 颗':'重投';
    submit.disabled=!indices.size;
  };
  update();
  let submitted=false;
  panel.onclick=e=>{
    e.stopPropagation();
    const button=(e.target as Element).closest('button');
    if(submitted||!button||button.disabled)return;
    if(choose&&button.dataset.retryDie!==undefined){
      const i=Number(button.dataset.retryDie);
      if(!indices.delete(i))indices.add(i);
      update();return;
    }
    const retry=button.dataset.choice==='reroll';
    if(retry&&!session.reroll([...indices]))return;
    submitted=true;
    panel.remove();
    resolve(retry);
  };
  return panel;
}
