import { GUIDE_IDS, type CombatState, type GuideId, type ItemInstance } from '../types';
import { BASE, SLOT_LABEL } from '../config';
import { defOf, G, saveGame } from '../state';
import { actionDie } from './dice';
import { $, actionPrice, esc, itemIcon } from './shared';
import { toggleCombatDie } from './combatRoll';

type Guide = {
  id:GuideId; title:string; icon:string; text:string; note:string;
  button:string; target?:HTMLElement; act?:()=>void; after?:()=>void;
};
const labels={move:'移动',search:'搜集',battle:'斗法',gear:'装备'};

/** 独立于剧情、骰盘和物品详情的顶层。关闭只记当前一项，演示操作必须由本人确认。 */
function present(g:Guide){
  const r=G.run;
  if(!r.active||r.hp<=0||G.save.guides.includes(g.id)||document.querySelector('dialog[open]'))return;
  const dialog=document.createElement('dialog');
  dialog.id='field-guide';
  dialog.className='ornament';
  dialog.dataset.guide=g.id;
  dialog.setAttribute('aria-labelledby','field-guide-title');
  dialog.setAttribute('aria-describedby','field-guide-text');
  dialog.innerHTML=`<div class="guide-head">
      <span class="guide-icon" aria-hidden="true">${g.icon}</span>
      <div><small>新手引导 · ${labels[g.id]}</small><h2 id="field-guide-title">${g.title}</h2></div>
      <button type="button" class="guide-close" aria-label="关闭本条引导">×</button>
    </div>
    <div id="field-guide-text"><p>${g.text}</p><p class="guide-note">${g.note}</p></div>
    <div class="guide-actions"><button type="button" class="guide-skip">跳过全部引导</button>
      <button type="button" class="btn primary guide-do" autofocus>${g.button}</button></div>`;
  const close=(action:'do'|'close'|'skip')=>{
    if(!dialog.open)return;
    dialog.close();
    dialog.remove();
    g.target?.classList.remove('guide-target');
    if(r!==G.run||!r.active)return;
    if(action==='skip')G.save.guides=[...GUIDE_IDS];
    else G.save.guides.push(g.id);
    saveGame();
    if(action==='do')g.act?.();
    g.after?.();
  };
  dialog.oncancel=e=>{e.preventDefault();close('close');};
  dialog.querySelector<HTMLButtonElement>('.guide-close')!.onclick=()=>close('close');
  dialog.querySelector<HTMLButtonElement>('.guide-do')!.onclick=()=>close('do');
  dialog.querySelector<HTMLButtonElement>('.guide-skip')!.onclick=()=>close('skip');
  g.target?.classList.add('guide-target');
  $('app').append(dialog);
  dialog.showModal();
}

export function moveGuide(roll:()=>void){
  present({id:'move',title:'先投骰，再选路',icon:actionDie('move'),target:$('btn-move'),
    text:'点<b>移动</b>投骰，拿到移动力。再点一个<b>相连的地块</b>走过去，一次走一格。',
    note:'没用完的移动力可以接着走。点数不够时，再点「补投」。',
    button:'投移动骰 · '+actionPrice(BASE.manaCostMove),act:roll});
}

export function searchGuide(door:boolean,roll:()=>void){
  present({id:'search',title:door?'搜出隐藏的路':'投骰搜宝箱',icon:actionDie('search'),target:$('btn-search'),
    text:door?'点<b>搜集</b>探查暗门。每次投骰都会累积进度，进度满了就能看见门。':
      '点<b>搜集</b>打开脚下的宝箱。命中的<b>搜集图标</b>决定品质。穿戴头冠可以换上更好的搜集骰。',
    note:door?'发现暗门后，点地图上的门查看开启条件。':'放不下的东西会留在脚下。打开行囊，腾出空格就能免费捡起。',
    button:door?'探查暗门 · '+actionPrice(BASE.manaCostSearch):'搜集 · '+actionPrice(BASE.manaCostSearch),act:roll});
}

export function gearGuide(it:ItemInstance,inspectItem:(uid:string)=>void,after:()=>void){
  const d=defOf(it);
  const slot=esc(SLOT_LABEL[d.slot]);
  present({id:'gear',title:'看看新装备',icon:itemIcon(d),target:$('btn-bag'),
    text:`<b>${esc(d.name)}</b>已放进行囊。点开这件装备，再点<b>「穿到${slot}栏」</b>。`,
    note:G.run.equipped[d.slot]?'这个部位已有装备。先看穿戴对比，再决定要不要换。':
      d.slot==='backpack'?'背包穿上后才会改变行囊容量。也可以把它拖到背包栏。':'穿上装备才能用它的骰子。点「穿戴对比」看骰面和装备效果。',
    button:'查看这件装备',act:()=>{if(G.run.bag.includes(it))inspectItem(it.uid);},after});
}

/** 首轮落骰后才引导。选中空面与手点同一颗骰的效果一致，不替玩家重投或结算。 */
export function battleGuide(s:CombatState){
  if(s.turn!==1||!s.pending||G.save.guides.includes('battle'))return;
  const blanks=s.pending.hero.flatMap((d,i)=>!d.face.icon&&!d.face.extra?[i]:[]);
  const select=s.rerollsLeft>0&&blanks.length>0;
  const attack=document.querySelector<HTMLButtonElement>('#battle [data-act="combat-roll"]');
  present({id:'battle',title:'看攻防，再出手',icon:actionDie('attack'),target:attack,
    text:'剑能打掉对手的气血，盾能挡住反击。点<b>战斗</b>结算这一回合，你先出手，打倒对手就不用挨打。',
    note:s.rerollsLeft?`${select?'这手有 '+blanks.length+' 个空面，可以先选中。':'点自己的骰子就能选中。'}多颗一起「重投」只用 1 次，本场还剩 ${s.rerollsLeft} 次。`:
      '本场没有剩余重投次数。留意双方的攻防预估和剩余气血。',
    button:select?'选中空面':'查看骰面',act:()=>{
      if(select)for(const i of blanks){
        const die=document.querySelector<HTMLButtonElement>(`#battle .pick-die[data-side="hero"][data-die="${i}"]`);
        if(die&&die.getAttribute('aria-pressed')==='false')toggleCombatDie(die);
      }
      const retry=document.querySelector<HTMLButtonElement>('#battle [data-act="combat-reroll"]:enabled');
      (retry||attack)?.focus({preventScroll:true});
    }});
}
