import { lootLights } from '../art/lootLight';
import { equipDice, hasRedVariant } from './gearDice';
import type { ChestGearQuality, DuelRules } from './types';
import type { ChestTier, ItemDef, RingDef } from '../types';

export const chestTiers={
  low:{name:'低级箱'},
  medium:{name:'中级箱'},
  high:{name:'高级箱'},
} as const;
export const defaultQuality=[1,3,3,5,5,5,5,5,5];
export const defaultTier=(ring:number):ChestTier=>ring<=0?'low':ring===1?'medium':'high';
export const chestCap=(ring:RingDef,index:number)=>ring?.chestGradeMax??(index<=0?1:index===1?2:4);
export const qualityName=(level:number)=>lootLights[level-1].name+'品';
export const qualityId=(base:string,level:number)=>level===6?'@赤_'+base:'@箱'+level+'_'+base;
export const regionalItem=(d:ItemDef,cap:number)=>!!d&&!d.exclusiveEventId&&(d.grade??1)<=cap;

/** 单件装备在同箱金装限额前的互斥概率。每件独立取 1～100 点并加命中分。 */
export function gearOdds(rule:ChestGearQuality,grade:number|undefined,hits:number){
  const line=rule.thresholds[(grade??1)-1];
  if(!line||hits<=0)return {white:100,blue:0,gold:0};
  const reach=(at:number)=>Math.max(0,101+rule.pointsPerHit*hits-at);
  const gold=Math.min(rule.maxGoldPct,reach(line.gold));
  const white=Math.max(0,100-reach(line.blue));
  return {white,blue:100-white-gold,gold};
}

/** 达到金线的候选等概率留一件，其他候选为蓝。相同原款的多份装备也逐件检查。 */
export function gearQualities(rule:ChestGearQuality,grades:(number|undefined)[],hits:number){
  const candidates:number[]=[];
  const levels:number[]=grades.map((grade,i)=>{
    const odds=gearOdds(rule,grade,hits);
    if(odds.white===100)return 1;
    const roll=1+Math.floor(Math.random()*100);
    if(roll>100-odds.gold)candidates.push(i);
    return roll>odds.white?3:1;
  });
  if(candidates.length){
    const pick=candidates.length===1?0:Math.floor(Math.random()*candidates.length);
    levels[candidates[pick]]=5;
  }
  return levels;
}

/** 旧档中的绿紫装备归蓝，旧橙红装备归金。彩蛋独占独立 ID，老红装不会伪装成彩蛋。 */
export function registerChestQualities(defs:ItemDef[],items:Record<string,ItemDef>,rules:DuelRules){
  for(const base of defs){
    if(base.exclusiveEventId||base.kind==='quest')continue;
    for(let index=1;index<=6;index++){
      const id='@箱'+index+'_'+base.id;
      const level=base.kind==='equipment'?[0,1,3,3,3,5,5][index]:index;
      const d:ItemDef={...base,id,baseId:base.id,name:qualityName(level)+'·'+base.name,lootLevel:level};
      if(d.kind==='material')d.materialValue=base.grade===4?0:(base.materialValue??1)+index-1;
      if(d.kind==='consumable')d.manaRestore=(base.manaRestore||0)+index-1;
      equipDice(rules,d,level);
      items[id]=d;
    }
    if(!hasRedVariant(base))continue;
    const id=qualityId(base.id,6);
    const red={...base,id,baseId:base.id,name:qualityName(6)+'·'+base.name};
    equipDice(rules,red,6);
    items[id]=red;
  }
}
