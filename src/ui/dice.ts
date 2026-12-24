import { tossSound, cancelToss } from '../presentation/audio';
import { DUEL, DICE_COLOR_MAP, DICE_FACE_ART, FACE_LABEL, faceKindOfGlyph } from '../config';
import { dieInk, moveShape, moveTrail } from '../art/dieFace';
import { primaryDie } from '../board';
import { castPose } from '../render';
import type { SearchFinds } from './loot';
import { treasureRoll } from './treasure';
import { chooseDice } from './reroll';
import type { ChestRoll, SearchRoll } from '../chestRoll';
import { artImg, esc, safeColor, userImage, $ } from './shared';
import type { ArtKey } from '../art/refs';
import type { DiceFace, FaceKind, FaceResult, RollDieView } from '../types';

type Kind=FaceKind|'blank';
const enemyKeys:Partial<Record<Kind,ArtKey>>={attack:'dice/red-atk',defense:'dice/red-def',blank:'dice/red-blank'};
// 与交接包中平面面纹共用轮廓。只有立方体静止后才能使用「整枚骰子」的 PNG。
const sword='<path d="M0-72 14-45 10 15H-10L-14-45Z M-25 18H25Q35 24 25 30H-25Q-35 24-25 18 M-6 32H6V49C19 61-4 74-10 59Q-12 53-6 49Z"/>';
const designs:Record<Kind,string>={
  attack:`<g transform="rotate(42)">${sword}</g>`,
  defense:'<path d="M0-52Q17-43 46-39Q48 27 0 55Q-48 27-46-39Q-17-43 0-52Z" stroke="currentColor" fill="none" stroke-width="10"/><path d="M0-35Q11-29 29-27Q27 13 0 34Q-27 13-29-27Q-11-29 0-35Z"/>',
  move:`<path d="${moveShape}"/><path stroke="currentColor" stroke-width="7" d="${moveTrail}"/>`,
  search:'<g fill="none" stroke="currentColor"><circle cx="-10" cy="-10" r="36" stroke-width="13"/><path stroke-width="18" d="M17 17 45 45"/></g><path d="M-11-31Q-8-14 10-11Q-8-6-11 10Q-15-6-31-11Q-15-14-11-31Z"/>',
  blank:'<path d="M0-41Q7-8 34 0Q6 10 0 41Q-7 10-34 0Q-7-8 0-41Z"/>',
  heal:'<path d="M-18-53H18V-18H53V18H18V53H-18V18H-53V-18H-18Z"/>',
  energy:'<path d="M-7-52H32L9-11H42L-23 54-7 10H-38Z"/>',
  critUp:'<path d="M-57 8 0-50 57 8 45 20 0-25-45 20ZM-48 39 0-7 48 39 36 52 0 17-36 52Z"/>',
  poison:'<path fill-rule="evenodd" d="M9-71C18-34 54-29 49 12A50 50 0 1 1-48-3Q-44-21-35-28Q-38-10-23-8C-25-40 3-40 9-71ZM-19 26Q-22 48 0 48Q22 47 17 26Q14 15-3 0Q-4 11-19 26Z"/>',
  divine:'<g transform="rotate(14)"><path fill="none" stroke="currentColor" stroke-width="9" d="M-35-58H35V61H-35ZM-23-36H23M0-46V-22L19-8-16 14H15L-9 44M-23-16 0-2M2 20 20 39"/><circle r="7" cx="-1" cy="-12"/></g>',
  seal:'<path fill="none" stroke="currentColor" stroke-width="12" d="M-41-42H41V42H-41Z M-24-25 24 25 M-24 25 24-25"/>',
  star:'<path d="M0-66 16-21 64-19 26 10 39 56 0 30-39 56-26 10-64-19-16-21Z"/>',
  crit:`<g transform="rotate(36)">${sword}</g><g transform="rotate(-36)">${sword}</g>`,
};
export function flatFace(kind:Kind) {
  const art=kind!=='blank'&&DICE_FACE_ART[kind];
  if(art)return userImage(art);
  return `<svg class="face-design" viewBox="-90 -90 180 180" fill="currentColor" stroke-linecap="round" aria-hidden="true">${designs[kind]}</svg>`;
}
function tint(color:string,enemy:boolean){
  if(enemy)return '';
  const c=safeColor(color,DUEL.colors.white);
  return `--surface:${c};--shine:color-mix(in srgb,${c} 61%,white);--mark:${dieInk(c)};`;
}
function glyphs(face:DiceFace) {
  const icon=flatFace(face.icon||'blank');
  if(face.extra)return `<span class="face-pair">${icon}${flatFace(face.extra)}</span>`;
  if(!face.icon)return '<span class="blank-glyph">空</span>';
  if(face.value>1||face.icon==='critUp')return `${icon}<span class="face-value">${face.icon==='critUp'?'+':'×'}${face.value||1}</span>`;
  return icon;
}
export function settled(face:DiceFace,enemy=false,color?:string) {
  const kind=face.icon||'blank',key=enemy&&enemyKeys[kind];
  const name=FACE_LABEL[kind]+(face.extra?' + '+FACE_LABEL[face.extra]:'')+(face.value>1?' ×'+face.value:'');
  const col=face.color&&DICE_COLOR_MAP[face.color];
  const content=key&&!face.extra&&!(kind!=='blank'&&DICE_FACE_ART[kind])?artImg(key):`<i class="drawn-face">${glyphs(face)}</i>`;
  const tip=esc((col?col.name+' · ':'')+name);
  return `<span class="settled ${enemy?'verm':'quality-die'}${kind==='blank'?' empty-face':''}" style="${tint(color,enemy)}" aria-label="${tip}" title="${tip}">${content}${col?`<i class="die-tint" style="--tint:${safeColor(col.hex)}"></i>`:''}</span>`;
}
export function actionDie(icon:'attack'|'move'|'search'){
  return settled({icon},false,primaryDie(icon).color);
}
export function dieFromGlyph(icon:string){return settled({icon:faceKindOfGlyph(icon)});}
export function resourceFace(v:RollDieView):DiceFace {return {icon:faceKindOfGlyph(v.icon),color:v.faceColorId};}
export function faceStrips(dice:DiceFace[],color?:string) {return dice.map(f=>settled(f,false,color)).join('');}

/** 真实投中索引放到第一个面，旋转中的每一个侧面也显示真实图案和品质。 */
export function cube(faces:DiceFace[],resultIndex:number,index:number,enemy=false,color?:string) {
  const result=faces[resultIndex]||{icon:null};
  const ordered=[...faces]; [ordered[0],ordered[resultIndex]]=[result,ordered[0]];
  const panes=Array.from({length:6},(_,i)=>`<i class="d3-face face-${i}${ordered[i]?.icon?'':' empty-face'}">${glyphs(ordered[i]||{icon:null})}</i>`).join('');
  const delay=Math.min(index,6)*37;
  return `<span class="roll-die ${enemy?'verm':'quality-die'}" data-face="${esc(result.icon||'blank')}" data-index="${resultIndex}" style="${tint(color,enemy)}--delay:${delay}ms;--turn:${index%2?-1:1}"><i class="dice-ground"></i><i class="d3-toss"><i class="d3-cube">${panes}</i></i>${settled(result,enemy,color)}</span>`;
}
function wrapResult(r:FaceResult,child:string) {
  const name=r.sealed?'封':r.bonus==='crit'?'暴':r.bonus?'追':r.die.special==='riposte'?'反':r.die.spirit?'灵':'';
  const cls=r.sealed?'sealed':r.divine?'divine':'pursuit';
  if(!name&&!r.fire&&!r.divine)return child;
  return `<span class="die-result ${cls}">${child}${name?`<b>${name}</b>`:''}${r.fire?`<i class="flame-count" aria-label="${r.fire} 层火">${flatFace('poison')}${r.fire}</i>`:''}</span>`;
}
export const markedFace=(r:FaceResult,enemy=false)=>wrapResult(r,settled(r.face,enemy,r.die.color));
export function resourceCube(d:RollDieView,i:number){
  return cube(d.faces.map((glyph,j)=>({icon:faceKindOfGlyph(glyph),color:d.faceColors?.[j]})),d.faceIndex,i,false,d.color);
}
export const shortMotion=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;

export interface DiceRollAnim {
  type:'move'|'search'|'flee';
  views:RollDieView[];total:number;label:string;onDone:()=>void;
  supplement?:boolean;
  check?:{session:SearchRoll;need:number};
  chest?:ChestRoll;
  collect?:()=>SearchFinds;
}
let active:(()=>void)|null=null;
export function isRolling(){return !!active;}
export function skipDiceRoll(){active?.();}
export function playDiceRoll(o:DiceRollAnim){
  if(active)return;
  const host=$('roll-layer');
  if(!host){o.collect?.();o.onDone();return;}
  host.classList.add('active');
  host.onclick=skipDiceRoll;
  const done=()=>{
    active=null;
    host.classList.remove('active','gathering','revealing','leaving','local-gather','choosing');
    host.onclick=null;host.replaceChildren();
    o.onDone();
  };
  if(o.chest&&o.collect){
    active=treasureRoll(host,o.chest,shortMotion(),o.collect,done,{
      cube:resourceCube,face:d=>settled(resourceFace(d),false,d.color),
    });
    return;
  }
  const face=(d:RollDieView)=>settled(resourceFace(d),false,d.color);
  const toss=()=>{
    host.classList.remove('choosing');
    const session=o.check?.session,views=session?.views??o.views,total=session?.total??o.total;
    const label=o.type==='move'?'投移动骰':o.type==='flee'?'投骰绕行':session?.used?'整组重骰':'投搜集骰';
    const displayCount=Math.max(1,views.length),d=Math.min(displayCount-1,6)*37;
    host.innerHTML=`<div class="roll-stage${o.type==='search'?'':' move-faces'}${o.supplement?' supplement':''}" style="--count:${displayCount};--wait:${590+d}ms">
      ${o.supplement?'':`<div class="roll-name">${label}</div>`}
      <div class="roll-dice">${views.map(o.supplement?face:resourceCube).join('')}</div>
      <div id="roll-total" class="roll-total">${esc(o.label)} <b>+${total}</b></div>
      ${o.supplement?'':'<small>点击跳过</small>'}
    </div>`;
    tossSound();
    if(o.type!=='flee')castPose(true);
    const timer=window.setTimeout(skipDiceRoll,o.supplement||shortMotion()?190:895+d);
    active=()=>{
      cancelToss(true);
      window.clearTimeout(timer);castPose(false);
      if(!o.check||!session?.remaining){done();return;}
      active=()=>{}; // 跳过动画不能替玩家确认搜集结果
      host.classList.add('choosing');
      const panel=chooseDice(session,face,retry=>retry?toss():done(),{label:o.label,need:o.check.need});
      host.replaceChildren(panel);
      panel.tabIndex=-1;
      panel.focus({preventScroll:true});
    };
  };
  toss();
}
