import { lootLights } from '../art/lootLight';
import type { ChestRoll } from '../chestRoll';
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

/** 面板独占点击。只有「直接收下」和「重骰」提交，点背景、切后台都不替玩家决定。 */
export function chooseDice(session:ChestRoll,face:(d:RollDieView)=>string,
  resolve:(selection?:Set<number>)=>void){
  const panel=document.createElement('div');
  panel.className='reroll-panel sign';
  panel.setAttribute('role','dialog');panel.setAttribute('aria-label','选择要重骰的骰子');
  panel.style.setProperty('--slots',String(session.views.length));
  panel.innerHTML=`<div class="reroll-heading"><strong>${chestTiers[session.tier].name}</strong>
      <span>${hitLabel(session)}</span></div>
    <div class="quality-scale" aria-label="命中数与品质">${scale(session)}</div>
    <div class="reroll-help">点骰子切换保留或重骰 <b>还可重骰 ${session.remaining} 次</b></div>
    <div class="reroll-dice">${session.views.map((d,i)=>`<button type="button" data-die-index="${i}" title="${esc(d.name)}">${face(d)}<small></small></button>`).join('')}</div>
    <div class="reroll-actions"><button type="button" data-choice="accept">直接收下</button><button type="button" data-choice="reroll"></button></div>`;
  const selected=new Set<number>();
  const dice=Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-die-index]'));
  const reroll=panel.querySelector<HTMLButtonElement>('[data-choice="reroll"]')!;
  let submitted=false;
  function setChoice(i:number,redo:boolean){
    const button=dice[i],d=session.views[i];
    if(redo)selected.add(i);else selected.delete(i);
    const label=redo?'重骰':'保留';
    button.setAttribute('aria-pressed',String(redo));
    button.setAttribute('aria-label',`第 ${i+1} 颗，${d.hit?'命中':'未中'}，${label}`);
    button.querySelector('small')!.textContent=label;
    reroll.textContent='重骰 '+selected.size+' 颗';
    reroll.disabled=!selected.size;
  }
  dice.forEach((_,i)=>setChoice(i,!session.views[i].hit));
  panel.onclick=e=>{
    e.stopPropagation();
    const button=(e.target as Element).closest('button');
    if(submitted||!button||button.disabled)return;
    const {dieIndex,choice}=button.dataset;
    if(dieIndex!==undefined){
      const index=Number(dieIndex);
      setChoice(index,!selected.has(index));
      return;
    }
    if(choice==='reroll'&&!session.reroll(selected))return;
    submitted=true;
    panel.remove();
    resolve(choice==='reroll'?selected:undefined);
  };
  return panel;
}
