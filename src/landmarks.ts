import { activeMap, ENEMY_MAP, ITEM_MAP, RINGS } from './config';
import { curTile, doorForLink, linkBlocked, linkVisible, tileKnown } from './board';
import { prepareSignature, signatureRange } from './signature';
import { roadRuleHint } from './enemyRules';
import { unopened } from './loot';
import { G, hasDoorCost, lockFor } from './state';
import type { BoardTile } from './types';
import type { Landmark } from './data/types';

export interface Lead extends Landmark {
  origin:BoardTile;
  target:BoardTile;
  state:'见过'|'可开门'|'路已通'|'已抵达'|'已收回';
}
/** 从已到达的位置远眺。目标必须在视野记录内，不能令它变为探索过的格子。 */
export function leads():Lead[] {
  const r=G.run;
  if(!r.active)return [];
  const out:Lead[]=[];
  for(const h of activeMap().landmarks||[]){
    const origin=r.board.find(t=>t.defId===h.from);
    const target=r.board.find(t=>t.defId===h.to);
    if(!origin?.visited||!target||!tileKnown(target))continue;
    const d=doorForLink(origin.id,target.id);
    const state=target.visited ? (target.recovered?'已收回':'已抵达') :
      d?.opened?'路已通':h.kind==='door'&&d&&hasDoorCost(d.cost)?'可开门':'见过';
    out.push({...h,origin,target,state});
  }
  return out;
}
/** 回收提示只能沿玩家已知、当前可走或可开门的边。配置本身不授予视野。 */
export function returnStep(list=leads()) {
  const now=curTile(),r=G.run;
  for(const h of list){
    if(h.origin===now||!h.returnPath?.length)continue;
    if(h.kind==='door'?h.state!=='可开门':h.state!=='见过')continue;
    const start=h.returnPath.indexOf(now.defId);
    if(start<0||start===h.returnPath.length-1)continue;
    const path=h.returnPath.slice(start).map(id=>r.board.find(t=>t.defId===id));
    const next=path[1];
    const usable=(a:BoardTile,b:BoardTile)=>{
      if(!a||!b||!a.links.includes(b.id)||!linkVisible(a.id,b.id)||b.ring>r.maxRing)return false;
      const d=doorForLink(a.id,b.id);
      return !d||d.opened||hasDoorCost(d.cost);
    };
    if(!usable(now,next))continue;
    const known=path.slice(1).every((b,i)=>usable(path[i],b));
    const dest=h.kind==='gap'?'对岸':'门后';
    const stop=next.visited?next.label:'';
    const opening=linkBlocked(now.id,next.id);
    const action=opening?'开门去':'去';
    if(h.kind==='gap')return {next,note:`绕到另一侧了，可以${action}${dest}。`};
    const door=doorForLink(h.origin.id,h.target.id);
    const keys=(door?.cost||[]).map(c=>ITEM_MAP[c.id]).filter(Boolean);
    const names=keys.map(k=>k.name).join('、');
    const lead=stop?`${opening?'先开门，':''}经${stop}`:'沿路返回';
    const steps=known?`共 ${path.length-1} 步到${dest}`:`可回${dest}`;
    const convert=now.kind==='extract'&&keys.length&&keys.every(k=>!lockFor(k.id)&&k.kind==='material');
    const warning=convert?`下趟要开门，记得把${names}留在行囊里。`:'';
    return {next,note:`${lead}，${steps}。${warning}`};
  }
}
/** 跨区撤离点只提示已知、已开放且可从营地直达的下一地。 */
export function crossingHint(t:BoardTile){
  if(t.kind!=='extract')return '';
  const r=G.run;
  const next=t.links.map(i=>r.board[i]).find(p=>p&&p.ring>t.ring &&
    p.ring<=r.maxRing&&p.ring<=G.save.unlockedRing&&linkVisible(t.id,p.id)&&
    !linkBlocked(t.id,p.id)&&activeMap().spawnByRing?.[p.ring]===p.defId);
  if(!next)return '';
  const area=RINGS[next.ring]?.name.split(' · ').pop();
  const where=next.visited?next.waymark||next.label||area:area;
  return `前往${where}可继续。现在撤离，下趟也能从${area}出发。`;
}
/** 只有本趟已经交手又撤退，才重提对方的强招。 */
export function warnedEnemy(t:BoardTile){
  const r=G.run;
  if(!t?.visited||!t.fled||t.cleared||t.ring>r.maxRing||!['enemy','gate'].includes(t.kind)||
     !curTile().links.includes(t.id)||!linkVisible(r.cur,t.id)||linkBlocked(r.cur,t.id))return;
  const foe=ENEMY_MAP[t.refId];
  if(foe&&(foe.signature||roadRuleHint(foe.id)))return foe;
}
export function nearbyWarning(){
  const t=curTile();
  if(!t?.visited)return;
  const near=t.links.map(i=>G.run.board[i]).filter(x=>warnedEnemy(x));
  const next=near.find(x=>x.kind==='gate')||near[0];
  if(next)return {next,foe:warnedEnemy(next)};
}
export function roadHint(){
  const t=curTile();
  const list=leads();
  if(!t.visited)return '';
  const arrived=list.find(h=>h.target===t&&!t.recovered&&(unopened(t)||t.loot.some(i=>i.rollKey)));
  if(arrived&&unopened(t))return arrived.kind==='door'?'门后有只箱子。':'绕到对岸，发现一只箱子。';
  const back=returnStep(list);
  if(back)return back.note;
  const h=list.find(h=>h.origin===t);
  if(h){
    if(h.state==='可开门')return '钥匙已拿到，可以开门了。';
    if(h.state==='路已通')return '门已开，这次可以直接走。';
    if(h.state==='见过')return h.hint;
  }
  // 在尚能换装备或撤离的位置预告。不会揭开未发现的暗门或远处敌人。
  const warning=nearbyWarning();
  if(warning){
    const {next,foe}=warning;
    const rule=roadRuleHint(foe.id);
    if(rule)return `${foe.name} · ${rule}`;
    const a=foe.signature;
    if(next.kind==='gate')return `${foe.name}第 ${a.at} 回合用「${a.name}」。可先换装${t.kind==='extract'?'或撤离':''}。`;
    const time=a.at===1?'起手':`第 ${a.at} 回合`;
    const range=signatureRange({signature:prepareSignature(a)});
    const prep=next.fled?'可试绕行。':t.sign||'可先换装。';
    return `${next.label||foe.name}${time}「${a.name}」未封攻 ${range}。${prep}`;
  }
  return crossingHint(t) || t.sign || '';
}
