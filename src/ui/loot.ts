import { lootLevel, lootLights } from '../art/lootLight';
import { DICE_TYPE_LABEL, ITEM_MAP, STYLE_MAP, diceByIds } from '../config';
import { lockFor, trainedBag } from '../state';
import { gradeName, supplyName } from '../progression';
import type { ItemDef } from '../types';
import { $, esc, itemIcon } from './shared';

export interface SearchFinds {
  got:string[];
  newLeft:{id:string;count:number}[];
}
export function foodRestore(d:ItemDef){
  return [d.hpRestore&&`气血 +${d.hpRestore}`,d.manaRestore&&`灵力 +${d.manaRestore}`].filter(Boolean).join(' · ');
}
export function materialReturn(d:ItemDef,n=1){
  return [d.grade!==4&&`灵钱 +${(d.materialValue??1)*n}`,d.refine&&`${supplyName(d.grade)} +${n}`].filter(Boolean).join(' · ');
}
export function rewardRows({got,newLeft}:SearchFinds){
  const rows=new Map<string,{id:string;level:number;picked:number;left:number}>();
  function add(id:string,picked:number,left:number){
    const d=ITEM_MAP[id];
    if(!d)return;
    const row=rows.get(id)??{id,level:lootLevel(d),picked:0,left:0};
    row.picked+=picked;row.left+=left;
    rows.set(id,row);
  }
  for(const id of got)add(id,1,0);
  for(const row of newLeft)add(row.id,0,row.count);
  return [...rows.values()].sort((a,b)=>b.level-a.level);
}
// 计时从纸签出现开始，退场动画单独播放。连续获得时依次显示，互不截断。
const holdMs={min:800,single:2140,multiple:2650};
type Rewards=ReturnType<typeof rewardRows>;
const waiting:Rewards[]=[];
let active:{node:Element;earliest:number;timer:number;requested:boolean}|undefined;

export function clearLootTips(){
  if(active)window.clearTimeout(active.timer);
  active=undefined;
  waiting.length=0;
  $('loot-tips').replaceChildren();
}
function depart(){
  if(!active)return;
  const current=active;
  current.requested=true;
  const finish=()=>{
    if(active!==current)return;
    current.node.remove();
    active=undefined;
    const next=waiting.shift();
    if(next)showRewards(next);
    else $('loot-tips').dispatchEvent(new Event('loot-end'));
  };
  current.node.classList.add('departing');
  const motion=current.node.getAnimations()[0];
  if(motion)motion.finished.then(finish,finish);
  else finish();
}
export function dismissLootTips(){
  if(!active||active.requested)return;
  active.requested=true;
  window.clearTimeout(active.timer);
  const delay=active.earliest-performance.now();
  if(delay>0)active.timer=window.setTimeout(depart,Math.ceil(delay));
  else depart();
}
export function showLootTips(ids:string[]){
  showRewards(rewardRows({got:ids,newLeft:[]}));
}
export function showRewards(rows:Rewards){
  if(!rows.length)return;
  if(active){waiting.push(rows);return;}
  const host=$('loot-tips');
  const body=rows.slice(0,3).map(({id,level,picked,left})=>{
    const d=ITEM_MAP[id],light=lootLights[level-1];
    const dice=diceByIds(d.diceIds);
    const summary=[...new Set(dice.map(k=>k.type))].map(type=>
      DICE_TYPE_LABEL[type]+'×'+dice.filter(k=>k.type===type).length).join(' ');
    const detail=left?(picked?'另有 '+left+' 件留在脚下':'行囊放不下 · 留在脚下'):
      lockFor(id)?'已入钥匙库':d.kind==='consumable'?'已装包 · '+foodRestore(d):
      d.kind==='material'?'存入后 '+materialReturn(d,picked):d.styleId?STYLE_MAP[d.styleId]?.name:
      d.slot==='backpack'?`穿戴后 ${d.bagCols*trainedBag(d).rows} 格`:d.slot?'':d.afterUnlock?'可开门':'已放入行囊';
    const amount=picked||left;
    const info=[!left&&summary,gradeName(d.grade),detail].filter(Boolean).join(' · ');
    return `<div class="loot-tip" data-level="${level}" style="--aura:${light.light};--edge:${light.rim}">
      <i class="reward-seal">${picked?'获得':'发现'}</i>
      <span class="reward-icon" role="img" aria-label="${level} 级 · ${light.name}色光球">${itemIcon(d)}</span>
      <span><b>${esc(d.name)}${amount>1?' ×'+amount:''}</b><small>${esc(info)}</small></span>
    </div>`;
  }).join('');
  const more=rows.length>3?`<small>另有 ${rows.length-3} 种</small>`:'';
  host.innerHTML=`<div class="loot-receipt sign">${body}${more}</div>`;
  active={
    node:host.firstElementChild!,earliest:performance.now()+holdMs.min,requested:false,
    timer:window.setTimeout(depart,rows.length>1?holdMs.multiple:holdMs.single),
  };
}
