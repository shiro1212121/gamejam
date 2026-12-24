import { foundGold } from './spirits';
import { BASE, DUEL, ITEM_MAP, STYLES, STYLE_MAP, UPGRADE_DEFS, activeMap, levelGain } from './config';
import { G, defOf, equippedInstances } from './state';
import type { ItemDef, SaveData, StyleDef, StyleRank, UpgradeKey } from './types';

export const gradeName = (grade:number) => ['','一阶','二阶','三阶','四阶'][grade] || '';
export function styleName(d:ItemDef) {
  const s = STYLE_MAP[d.styleId];
  return s?.name||'';
}
export const worn = () => equippedInstances().map(defOf).filter(Boolean);
/** 穿戴件数只用于归类，不发放套装加成。具体技能由每个槽位独立读取。 */
export function styleRanks(gear:ItemDef[]=worn()):StyleRank[]{
  return STYLES.flatMap(def=>{
    const pieces=gear.filter(d=>d.styleId===def.id);
    return pieces.length?[{def,pieces:pieces.length,grade:Math.max(...pieces.map(d=>d.grade||1)),trained:false,limit:0}]:[];
  });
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

export function combatRetries(lv=G.save.upgrades.rare) {
  return Math.min(DUEL.rerollCap,BASE.combatRerolls+Math.min(2,lv));
}

/** 总伤害只结算一次，空面、灼烧、封印和蓄能爆发不触发。 */
export function trainingBonus(weight:number,lv=G.save.upgrades.rare) {
  return {lv,atk:lv>=3&&weight>0?1:0};
}
export function trainingLabel(lv=G.save.upgrades.rare) {
  return '每场战斗重骰 '+combatRetries(lv)+' 次'+(lv>=3?' · 有攻击或暴击时总攻 +1':'');
}

export function victoryRecovery(level=G.save.upgrades.recovery??0){
  return levelGain('recovery',level);
}

export function recoveryOnClaim(){
  return Math.min(victoryRecovery(),Math.max(0,G.run.maxHp-G.run.hp));
}

/** 第一次获得金装解锁修行方向。旧档保留已经开启的槽位。 */
export function practiceLevels() {
  const lv=G.save.upgrades;
  return foundGold(G.save) ? lv : {...lv,technique:0};
}

export function practicePaths() {
  return UPGRADE_DEFS.filter(u=>u.key!=='technique'||foundGold(G.save));
}

type Budget = Pick<SaveData,'upgrades'|'stock'|'materials'>;

/** 按尚未购买的各级配方求和，修行花掉的材料不会再被预留一次。 */
export function remainingStockNeed(grade:number,levels=G.save.upgrades) {
  if(!activeMap().useStock)return 0;
  return UPGRADE_DEFS.reduce((total,u)=>total+u.needs.slice(levels[u.key]).flat()
    .reduce((n,it)=>n+(it.grade===grade?it.count:0),0),0);
}

export function cookingThreshold(budget:Budget=G.save) {
  const held=budget.stock[1]||0,reserve=remainingStockNeed(1,budget.upgrades);
  const surplus=activeMap().useStock?BASE.cookingSurplus:0;
  return {held,reserve,surplus,short:Math.max(0,reserve+surplus-held)};
}

/** lv 是购买前的等级。远期预览和练后余量都只报价，不改存档。 */
export function upgradeQuote(key:UpgradeKey,budget:Budget=G.save,lv=budget.upgrades[key]||0) {
  const u=UPGRADE_DEFS.find(x=>x.key===key);
  if (!u) return null;
  const cost=u.cost(lv), need=activeMap().useStock ? u.needs[lv]||[] : [];
  const payment:Record<string,number>={};
  const missing:{grade:number,count:number}[]=[];
  if(budget.materials<cost)missing.push({grade:0,count:cost-budget.materials});
  for(const {grade,count} of need){
    payment[grade]=count;
    const short=count-(budget.stock[grade]||0);
    if(short>0)missing.push({grade,count:short});
  }
  const needsSoy=key==='cooking'&&activeMap().mainStory&&!G.save.story.done.includes('soy');
  const reserve=key==='cooking'?cookingThreshold(budget):null;
  const why=lv>=u.max?'已满级':key==='technique'&&!foundGold(G.save)?'先获得一件金色装备':
    needsSoy?'先带回酱油':reserve?.short?'还差 '+reserve.short+' 桃丝':
    missing.length?'还差 '+missing.map(m=>m.grade?supplyName(m.grade)+' ×'+m.count:m.count+' 灵钱').join('、'):'';
  return {lv,cost,need,payment,why,missing,needsSoy,reserve};
}

function applyUpgrade(budget:Budget,key:UpgradeKey,q:ReturnType<typeof upgradeQuote>){
  budget.materials-=q.cost;
  for(const [grade,n] of Object.entries(q.payment)) budget.stock[grade]-=n;
  budget.upgrades[key]=q.lv+1;
}

/** 只提示本来能练、这笔花销之后会缺料的功课，优先显示缺料种类多和品阶高的。 */
export function upgradeConflict(key:UpgradeKey) {
  const q=upgradeQuote(key);
  if(!q||q.why)return;
  const {materials,stock,upgrades}=G.save;
  const after={materials,stock:{...stock},upgrades:{...upgrades}};
  applyUpgrade(after,key,q);
  return practicePaths().filter(u=>u.key!==key&&!upgradeQuote(u.key).why).map(u=>{
    const other=upgradeQuote(u.key,after);
    const score=other.missing.reduce((n,m)=>n+200+m.grade*10+m.count,0)+(other.reserve?.short||0);
    return {u,other,score};
  }).filter(c=>c.score).sort((a,b)=>b.score-a.score)[0];
}

/** 只接受当前可练的下一重，灵钱和同阶库存校验通过后一起扣。 */
export function payUpgrade(key:UpgradeKey,rank?:number) {
  if(G.run.active)return false;
  const q=upgradeQuote(key);
  if(!q || q.why || (rank!==undefined&&rank!==q.lv+1))return false;
  applyUpgrade(G.save,key,q);
  return true;
}
