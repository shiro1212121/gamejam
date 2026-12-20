import type { ItemDef } from '../types';

/** 编辑器候选、配置检查和实际付款都走这一条规则。 */
export function validForgePair(from:ItemDef,to?:ItemDef):boolean {
  return !!(from?.kind==='equipment'&&to?.kind==='equipment'
    &&from.styleId&&from.styleId===to.styleId&&from.slot&&from.slot!=='backpack'&&from.slot===to.slot
    &&!from.exclusiveEventId&&!to.exclusiveEventId&&from.id!==to.id
    &&Number.isInteger(from.grade)&&from.grade>=1&&to.grade===from.grade+1&&to.grade<=4);
}
