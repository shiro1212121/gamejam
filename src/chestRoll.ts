import { BARE_DICE, BASE } from './config';
import { equippedDice, rollIconDice } from './board';
import { chestTiers } from './data/chestRules';
import { activeAffixes, activeTechniques, defOf, equippedInstances } from './state';
import type { ChestTier, DiceDef, RollDieView } from './types';

/** 箱子固定骰位。装备替换基础骰，不增加骰数，优先用搜集面较多的装备骰。 */
export function chestDice(tier:ChestTier,gear=equippedDice()):DiceDef[]{
  const n=chestTiers[tier].dice;
  const faces=(d:DiceDef)=>d.faces.filter(f=>f.icon==='search').length;
  const dice=gear.filter(d=>d.type==='search').sort((a,b)=>faces(b)-faces(a)).slice(0,n);
  while(dice.length<n)dice.push(BARE_DICE.search);
  return dice;
}

export function chestRetries():number {
  const effects=[...activeAffixes().map(a=>a.stats),...activeTechniques(),...equippedInstances().map(defOf)];
  return effects.reduce((n,d)=>n+(d?.chestRerolls||0),0);
}

/** 一次搜集只认最终向上的搜集面。重投覆盖指定骰位，没选中的骰子连面索引也保持原样。 */
export class ChestRoll {
  private readonly dice:DiceDef[];
  readonly views:RollDieView[];
  remaining=chestRetries();
  used=0;
  constructor(readonly tier:ChestTier){
    this.dice=chestDice(tier);
    this.views=rollIconDice(this.dice,'search').views;
  }
  get hits(){return this.views.filter(d=>d.hit).length;}
  get quality(){return BASE.chestQualityByHits[this.hits];}

  reroll(indices:ReadonlySet<number>){
    if(!this.remaining||!indices.size)return false;
    for(const i of indices)if(!Number.isInteger(i)||!this.dice[i])return false;
    for(const i of indices)this.views[i]=rollIconDice([this.dice[i]],'search').views[0];
    this.remaining--;
    this.used++;
    return true;
  }
}
