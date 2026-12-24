import { lootLights } from '../art/lootLight';
import { equipDice, styledGear } from './gearDice';
import type { DuelRules } from './types';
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

/** 只列当前箱子能达到的档位，相邻同色合并。重骰提示和行记读取相同配置。 */
export function qualityBands(table:number[],dice=table.length-1){
  const bands:{min:number;max:number;level:number}[]=[];
  for(let i=0;i<=dice;i++){
    const level=table[Math.min(i,table.length-1)];
    const prev=bands.at(-1);
    if(prev?.level===level)prev.max=i;
    else bands.push({min:i,max:i,level});
  }
  return bands.map(({min,max,level})=>({range:min===max?String(min):min+'–'+max,level}));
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
    if(!styledGear(base)||base.grade!==4||!['weapon','armor'].includes(base.slot))continue;
    const id=qualityId(base.id,6);
    const red={...base,id,baseId:base.id,name:qualityName(6)+'·'+base.name};
    equipDice(rules,red,6);
    items[id]=red;
  }
}
