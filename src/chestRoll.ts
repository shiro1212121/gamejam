import { BASE } from './config';
import { dicePool, equippedDice, resourceBase, rollIconDice } from './board';
import { G } from './state';
import type { ChestTier, DiceDef, RollDieView } from './types';

/** 箱型只决定当地掉落池、演出，不再增减骰数。 */
export function chestDice(_tier:ChestTier,gear=equippedDice()):DiceDef[]{
  return dicePool('search',gear);
}

export function chestRetries():number {
  return G.run.active ? G.run.searchRetries||0 : 0;
}

/** 宝箱、暗门和奇遇共用翻找次数，每次只能整组重投一次。 */
export class SearchRoll {
  private readonly run=G.run;
  views:RollDieView[];
  used=0;
  constructor(private readonly dice=dicePool('search')){
    this.views=rollIconDice(this.dice,'search').views;
  }
  get hits(){return this.views.filter(d=>d.hit).length;}
  get total(){return resourceBase('search')+this.hits;}
  get remaining(){return this.used||this.run!==G.run ? 0 : chestRetries();}

  reroll(){
    const remaining=this.remaining;
    // 旧调用传来选中下标时拒绝整次请求，避免误扣翻找。
    if(!remaining||!this.dice.length||arguments.length)return false;
    this.views=rollIconDice(this.dice,'search').views;
    this.run.searchRetries=remaining-1;
    this.used++;
    return true;
  }
}

/** 宝箱只统计实际命中。装备在揭晓原款后逐件定品，补给仍按原表。 */
export class ChestRoll extends SearchRoll {
  constructor(readonly tier:ChestTier){super(chestDice(tier));}
  get total(){return this.hits;}
  get supplyQuality(){return BASE.chestQualityByHits[Math.min(this.hits,BASE.chestQualityByHits.length-1)];}
}
