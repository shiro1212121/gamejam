import { BARE_DICE, BASE } from './config';
import { dicePool, equippedDice, resourceBase, rollIconDice } from './board';
import { chestTiers } from './data/chestRules';
import { G } from './state';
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
  return G.run.active ? G.run.searchRetries||0 : 0;
}

/** 宝箱、暗门和奇遇共用本趟翻找次数。每次判定锁定整组骰（含借骰），最多重投一次。 */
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
    if(!remaining)return false;
    this.run.searchRetries=remaining-1;
    this.used++;
    this.views=rollIconDice(this.dice,'search').views;
    return true;
  }
}

/** 宝箱只按最终命中数定品质，不加暗门和奇遇的基础眼力。 */
export class ChestRoll extends SearchRoll {
  constructor(readonly tier:ChestTier){super(chestDice(tier));}
  get total(){return this.hits;}
  get quality(){return BASE.chestQualityByHits[this.hits];}
}
