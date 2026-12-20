import type { ItemDef } from '../types';

/** 发光、获得提示和编辑器使用同一份色序。内芯留白，边缘用更深一档的颜色。 */
export const lootLights=[
  {name:'白',light:'#ffffff',rim:'#adc6df'},
  {name:'绿',light:'#5eff97',rim:'#0baf64'},
  {name:'蓝',light:'#53c5ff',rim:'#196aff'},
  {name:'紫',light:'#d693ff',rim:'#9233fa'},
  {name:'橙',light:'#ffb034',rim:'#fa640e'},
  {name:'红',light:'#ff5356',rim:'#d41237'},
] as const;

const legacy={common:1,rare:2,epic:3};
export function lootLevel(item:ItemDef){
  const rank=item.lootLevel??item.grade??legacy[item.rarity];
  return lootLights[rank-1]?rank:1;
}
