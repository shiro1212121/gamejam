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

/** 宝箱、暗门和奇遇共用本趟翻找次数。最多重投一次，宝箱可指定下标，暗门和奇遇整组重投。 */
export class SearchRoll {
  private readonly run=G.run;
  views:RollDieView[];
  used=0;
  changed:number[]=[];
  constructor(private readonly dice=dicePool('search')){
    this.views=rollIconDice(this.dice,'search').views;
  }
  get hits(){return this.views.filter(d=>d.hit).length;}
  get total(){return resourceBase('search')+this.hits;}
  get remaining(){return this.used||this.run!==G.run ? 0 : chestRetries();}

  reroll(indices:readonly number[]=this.views.map((_,i)=>i)){
    const remaining=this.remaining;
    if(!remaining||!indices.length||new Set(indices).size!==indices.length||
       indices.some(i=>!Number.isInteger(i)||!this.dice[i]))return false;
    if(!(this instanceof ChestRoll)&&indices.length!==this.views.length)return false;
    const fresh=rollIconDice(indices.map(i=>this.dice[i]),'search').views;
    this.run.searchRetries=remaining-1;
    this.used++;
    this.changed=[...indices];
    this.views=this.views.slice();
    indices.forEach((i,k)=>this.views[i]=fresh[k]);
    return true;
  }
}

/** 宝箱只按最终命中数定品质，不加暗门和奇遇的基础眼力。 */
export class ChestRoll extends SearchRoll {
  constructor(readonly tier:ChestTier){super(chestDice(tier));}
  get total(){return this.hits;}
  get quality(){return BASE.chestQualityByHits[Math.min(this.hits,BASE.chestQualityByHits.length-1)];}
}
