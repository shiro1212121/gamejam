import { BAG, BASE, DICE_COLOR_MAP, ITEM_MAP, STYLES, STYLE_MAP, UPGRADE_DEFS, activeMap } from './config';
import { G, activeTechniques, defOf, equippedInstances, startingHp, startingMana } from './state';
import type { ItemDef, StyleDef, StyleRank } from './types';

export const gradeName = (grade:number) => ['','一阶','二阶','三阶','四阶'][grade] || '';
export function styleName(d:ItemDef) {
  const s = STYLE_MAP[d.styleId];
  return s ? (DICE_COLOR_MAP[s.colorId]?.name || '') + '·' + s.name : '';
}
export const worn = () => equippedInstances().map(defOf).filter(Boolean);
/** 一件即可发动。关联心法加档，独立的心法触发仍按骰面条件判断。 */
export function styleLimit(def:StyleDef, pieces:number, trained:boolean) {
  if (pieces<=0) return 0;
  const extra=trained ? (def.trainingSteps ?? 4) : 0;
  return def.caps[Math.min(4,pieces-1+extra)];
}
export const trainedLimits=(s:StyleDef)=>[1,2,3,4].map(n=>styleLimit(s,n,true)).join(' / ');

export function styleRanks(gear:ItemDef[] = worn(), techniques=activeTechniques()):StyleRank[] {
  const out:StyleRank[] = [];
  for (const def of STYLES) {
    const pieces = gear.filter(item => item.styleId === def.id);
    if (!pieces.length) continue;
    const trained = techniques.some(t=>t.id===def.techniqueId);
    out.push({
      def, pieces:pieces.length, trained,
      grade:Math.max(...pieces.map(it=>it.grade || 1)),
      limit:styleLimit(def,pieces.length,trained),
    });
  }
  return out;
}
export function resourcesIn(ids:string[]):Record<string,number> {
  const stock:Record<string,number> = {};
  for (const id of ids) {
    const d=ITEM_MAP[id];
    if (d?.kind==='material' && d.refine && d.grade) stock[d.grade]=(stock[d.grade]||0)+1;
  }
  return stock;
}
export function supplyName(grade:number) {
  return ['','桃丝','云絮','月片','桃核舍利'][grade] || gradeName(grade)+'用料';
}
export function stockSummary(stock:Record<string,number> = {}) {
  return Object.entries(stock).filter(([,n])=>n>0).map(([k,n])=>`${supplyName(+k)} ×${n}`).join('、');
}

type UpgradeKey=keyof typeof G.save.upgrades;

export function combatRetries(lv=G.save.upgrades.rare) {
  return BASE.combatRerolls+Math.min(2,lv);
}

/** 总伤害只结算一次，空面、心法独立伤害和爆发不触发。 */
export function trainingBonus(weight:number,lv=G.save.upgrades.rare) {
  return {lv,atk:lv>=3&&weight>0?1:0};
}
export function trainingLabel(lv=G.save.upgrades.rare) {
  return '每场战斗重骰 '+combatRetries(lv)+' 次'+(lv>=3?' · 有攻击或暴击时总攻 +1':'');
}

export function upgradeEffect(key:UpgradeKey,lv:number) {
  switch(key){
    case 'bag': return '基础行囊 '+BAG.cols+' × '+(BAG.rows+lv);
    case 'health': return '出发气血 '+startingHp(lv);
    case 'rare': return trainingLabel(lv);
    case 'technique': return '可同时装配 '+(BASE.techniqueSlots+lv)+' 门心法';
    case 'search': return '每趟可整组重骰 '+lv+' 次，每次搜集限一次';
    case 'mana': return '满灵出发 · 灵力上限 '+startingMana(lv);
  }
}

/** 同阶库存才能支付，灵钱和所有用料校验通过后一起扣。 */
export function upgradeQuote(key:UpgradeKey) {
  const u=UPGRADE_DEFS.find(x=>x.key===key);
  if (!u) return null;
  const lv=G.save.upgrades[key]||0, cost=u.cost(lv);
  const need=activeMap().useStock ? u.needs[lv]||[] : [];
  const payment:Record<string,number>={};
  const missing:string[]=[];
  for(const {grade,count} of need){
    payment[grade]=count;
    const short=count-(G.save.stock[grade]||0);
    if(short>0)missing.push(supplyName(grade)+' ×'+short);
  }
  if(G.save.materials<cost)missing.unshift((cost-G.save.materials)+' 灵钱');
  const why=lv>=u.max?'已满级':missing.length?'还差 '+missing.join('、'):'';
  return {lv,cost,need,payment,why};
}

export function payUpgrade(key:UpgradeKey) {
  if(G.run.active)return false;
  const q=upgradeQuote(key);
  if (!q || q.why) return false;
  G.save.materials-=q.cost;
  for(const [grade,n] of Object.entries(q.payment)) G.save.stock[grade]-=n;
  G.save.upgrades[key]=q.lv+1;
  return true;
}
