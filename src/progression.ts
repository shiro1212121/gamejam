import { DICE_COLOR_MAP, ITEMS, ITEM_MAP, STYLES, STYLE_MAP, UPGRADE_DEFS, activeMap } from './config';
import { G, activeTechniques, defOf, equippedInstances, upgradeCapReached } from './state';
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
  const set=ITEMS.filter(i=>i.refine && i.grade===grade);
  return set.length===1?set[0].name:gradeName(grade)+'用料';
}
export function stockSummary(stock:Record<string,number> = {}) {
  return Object.entries(stock).filter(([,n])=>n>0).map(([k,n])=>`${supplyName(+k)} ×${n}`).join('、');
}

type UpgradeKey=keyof typeof G.save.upgrades;

/** 修行只放大对应攻击图标。锋锐、心法、流派和爆发都不占这部分上限。 */
export function trainingBonus(weight:number,lv=G.save.upgrades.rare) {
  const limit=activeMap().rareAttackLimit;
  const max=limit==null?undefined:lv*limit;
  const raw=weight*lv;
  return {lv,raw,max,atk:max==null?raw:Math.min(max,raw)};
}

export function trainingLabel(lv=G.save.upgrades.rare) {
  const {max}=trainingBonus(0,lv);
  return `气血 +${lv*2} · 攻击加成 +${lv}${max!=null?'，每轮最多 +'+max:''}`;
}

/** 预览与实际付款使用同一张价单，先扣符合要求的最低阶。 */
export function upgradeQuote(key:UpgradeKey) {
  const u=UPGRADE_DEFS.find(x=>x.key===key);
  if (!u) return null;
  const lv=G.save.upgrades[key]||0, cost=u.cost(lv);
  const need=activeMap().useStock ? u.needs?.[lv] : undefined;
  const payment:Record<string,number> = {};
  let remaining=need?.count || 0;
  if (need) {
    for (let grade=need.grade;grade<=4&&remaining;grade++) {
      const take=Math.min(remaining,G.save.stock[grade]||0);
      if (take) payment[grade]=take;
      remaining-=take;
    }
  }
  const why=lv>=u.max?'已满级':upgradeCapReached(key)?'超出上限':
    remaining?`缺 ${gradeName(need.grade)}或以上 ×${remaining}`:
    G.save.materials<cost?`还差 ${cost-G.save.materials} 材料`:'';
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
