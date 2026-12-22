import { ITEM_MAP, MEALS } from './config';
import { G, homeUnlocked, makeItem, takeBagUnit } from './state';
import { canPackMore, departurePlan } from './equipment';
import { supplyName } from './progression';
import type { BoardLootItem } from './types';

/** 食物从制作到撤离一直是实物，出发时不再扣用料。返回无法操作的原因。 */
export function cookFood(id:string,count:number):string {
  const {save,run}=G;
  const meal=MEALS.find(d=>d.id===id);
  if(run.active||!meal||!homeUnlocked('meals'))return '请先在修行中学会备餐';
  if(!Number.isSafeInteger(count)||count<1)return '请填写正整数份数';
  const have=save.stock[meal.grade]||0;
  if(have<count)return supplyName(meal.grade)+'不足';
  const plan=departurePlan();
  if(count>plan.cols*plan.rows*10)return '行囊放不下，请先腾出空格';
  const food=Array.from({length:count},()=>makeItem(id));
  if(!canPackMore(food))return '行囊放不下，请先腾出空格';
  save.stock[meal.grade]=have-count;
  save.vault.push(...food);
  return '';
}

export function packFood(id:string,count:number):string {
  const {save,run}=G;
  if(!homeUnlocked('meals'))return '请先在修行中学会备餐';
  if(run.active||ITEM_MAP[id]?.kind!=='consumable'||!Number.isSafeInteger(count)||count<0)return '请检查食物和份数';
  const n=count-save.vault.filter(i=>i.defId===id).length;
  if(!n)return '';
  // 保留未调整物品的排布顺序；同款但不同品质的食物可以分别指定携带数量。
  const src=n>0?'stash':'vault',dest=n>0?'vault':'stash';
  const moving=save[src].filter(i=>i.defId===id).slice(0,Math.abs(n));
  if(moving.length!==Math.abs(n))return '库存不足';
  const next=save[dest].concat(moving);
  if(n>0&&!canPackMore(moving))return '行囊放不下，请先留出空格';
  const moved=new Set(moving.map(i=>i.uid));
  save[dest]=next;
  save[src]=save[src].filter(i=>!moved.has(i.uid));
  return '';
}

/** 使用时按具体品质取走一份。满状态不浪费，地面记录必须仍在脚下。 */
export function eatFood(id:string,source:string|BoardLootItem) {
  const r=G.run,d=ITEM_MAP[id];
  if(!r.active||r.hp<=0||d?.kind!=='consumable')return;
  const hp=Math.min(r.maxHp-r.hp,d.hpRestore||0),mana=Math.min(r.maxMana-r.mana,d.manaRestore||0);
  if(!hp&&!mana)return {hp:0,mana:0};
  if(typeof source==='string'){
    if(!takeBagUnit(source,id))return;
  }else{
    const t=r.board[r.cur],idx=t.loot.indexOf(source);
    if(idx<0||source.id!==id||source.count<1)return;
    if(--source.count===0)t.loot.splice(idx,1);
    t.found.push(id);
  }
  r.hp+=hp;
  r.mana+=mana;
  return {hp,mana};
}

