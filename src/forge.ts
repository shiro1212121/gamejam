import { activeMap, ITEM_MAP } from './config';
import { validForgePair } from './data/forgeRule';
import { G, defOf } from './state';
import { supplyName } from './progression';

export function forgeQuote(uid:string) {
  if(G.run.active||!uid)return;
  const map=activeMap();
  if(!map.useStock||!map.forgeCosts)return;
  const matches=G.save.vault.concat(G.save.stash).filter(it=>it.uid===uid);
  if(matches.length!==1)return;
  const item=matches[0],from=defOf(item),to=ITEM_MAP[from?.upgradeTo];
  if(!validForgePair(from,to))return;
  const grade=from.grade,price=map.forgeCosts[grade-1];
  if(!price||!Number.isSafeInteger(price.cost)||price.cost<=0||!Number.isSafeInteger(price.count)||price.count<=0)return;
  const stock=G.save.stock[grade]||0,money=G.save.materials,name=supplyName(grade);
  const missing=[];
  if(stock<price.count)missing.push(name+' ×'+(price.count-stock));
  if(money<price.cost)missing.push('材料 ×'+(price.cost-money));
  return {from,to,item,grade,stock,name,money,...price,missing};
}

/** 原物原位升一阶。复核旧定义，避免重复提交时再升下一阶。 */
export function forge(uid:string,expected:string) {
  const q=forgeQuote(uid);
  if(!q||q.from.id!==expected||q.missing.length)return;
  G.save.materials-=q.cost;
  G.save.stock[q.grade]-=q.count;
  q.item.defId=q.to.id;
  return q.to;
}
