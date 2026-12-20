import { BASE, DICE_MAP, STYLE_MAP, EVENTS, EVENT_MAP, EVENT_POOL_MAP, ITEMS, RINGS, activeMap } from './config';
import { dicePool } from './board';
import { G, bonuses, defOf, equippedInstances, saveGame } from './state';
import type { BoardTile, EventDef, EventOption } from './types';

export function eligible(ev:EventDef): boolean {
  let it=ev;
  const seen=new Set<string>();
  while(it?.after) {
    if(seen.has(it.after)||!G.save.encounters[it.after]?.count)return false;
    seen.add(it.after);
    it=EVENT_MAP[it.after];
  }
  return !!it;
}
export function eventPlaces(eventId:string) {
  return activeMap().tiles.filter(t=>t.kind==='event' && (t.eventPoolId
    ? EVENT_POOL_MAP[t.eventPoolId]?.events.includes(eventId) : t.refId===eventId));
}
export function eventPrize(id:string){return ITEMS.find(i=>i.exclusiveEventId===id);}
/** 按本图的实际奇遇点统计。共享同一篇的多个地点，在同一区内只计一次。 */
export function localStories(){
  const groups=RINGS.map(()=>new Set<EventDef>());
  for(const ev of EVENTS) {
    if(ev.series)continue;
    for(const tile of eventPlaces(ev.id))groups[tile.ring]?.add(ev);
  }
  return groups.map((group,ring)=>{
    const unread=[...group].filter(e=>!G.save.encounters[e.id]?.count);
    return {ring,total:group.size,read:group.size-unread.length,
      exclusive:unread.filter(e=>eventPrize(e.id)).length,
      special:unread.filter(e=>e.options.some(o=>o.wearStyle)).length};
  }).filter(q=>q.total>0);
}
export function canRevisit(id:string) {
  return !!(G.save.encounters[id]?.count && eligible(EVENT_MAP[id]) && eventPrize(id) && eventPlaces(id).length);
}
/** 配置按 1 编号，存档 choice 保留原始下标，展示时的序号会随分支变化。 */
export function followsChoice(ev:EventDef,o:EventOption) {
  if(o.fromChoice==null)return true;
  const prev=ev?.after&&G.save.encounters[ev.after];
  return !!prev?.count && prev.choice===o.fromChoice-1;
}
export function affectsSequel(id:string) {
  return EVENTS.some(e=>e.after===id&&e.options.some(o=>o.fromChoice!=null));
}
/** 可约下一集，或回去改选会影响续集的前情。 */
export function canBook(id:string) {
  const ev=EVENT_MAP[id];
  if(!ev||!eligible(ev)||!eventPlaces(id).length)return false;
  return G.save.encounters[id]?.count ? !!eventPrize(id)||affectsSequel(id)||ev.options.some(o=>o.wearStyle) : !!ev.series;
}
export function bookedEvent() {
  return canBook(G.save.revisit)?EVENT_MAP[G.save.revisit]:undefined;
}
export function eventPlaceLabel(id:string) {
  const places=eventPlaces(id);
  if(!places.length)return '本图未收录';
  const areas=[...new Set(places.map(t=>RINGS[t.ring]?.name.split(' · ').pop()).filter(Boolean))];
  if(places.some(t=>t.shuffleGroup))return areas.join('、');
  const where=places.length===1?(places[0].label||places[0].id):'任一奇遇点';
  return [...areas,where].join(' · ');
}
export function recap(ev:EventDef){
  const prev=ev.after&&G.save.encounters[ev.after];
  return prev?ev.recaps?.[prev.choice] || '': '';
}
export function nextChapter(id:string) {
  return EVENTS.find(e=>e.after===id&&!G.save.encounters[e.id]?.count && eligible(e));
}
function randomEvent(list:EventDef[]){
  return list[Math.floor(Math.random()*list.length)];
}
/** 校验已选择的前集，优先约定重访、续集、开篇、当地短篇。 */
export function encounterAt(t:BoardTile):EventDef|undefined {
  if(!t.eventPoolId){
    const direct=EVENT_MAP[t.refId] || (!t.refId?EVENTS[0]:undefined);
    return eligible(direct)?direct:undefined;
  }
  const pool=EVENT_POOL_MAP[t.eventPoolId];
  const candidates=(pool?.events || []).map(id=>EVENT_MAP[id])
    .filter(ev=>ev && eligible(ev) && !G.run.eventIds?.includes(ev.id));
  if(!candidates.length)return;
  const scheduled=candidates.find(e=>e.id===G.save.revisit&&canBook(e.id));
  if(scheduled)return scheduled;
  const visits=(ev:EventDef)=>G.save.encounters[ev.id]?.count||0;
  const stories=candidates.filter(e=>e.series&&!visits(e));
  const sequels=stories.filter(e=>e.after);
  if(sequels.length||stories.length)return randomEvent(sequels.length?sequels:stories);
  const local=candidates.filter(e=>!e.series);
  const remaining=local.length?local:candidates;
  const min=Math.min(...remaining.map(visits));
  return randomEvent(remaining.filter(e=>visits(e)===min));
}
export function rememberChoice(ev:EventDef,choice:number,score?:number) {
  (G.run.eventIds ||= []).push(ev.id);
  const old=G.save.encounters[ev.id];
  const need=ev.options[choice]?.check?.need;
  const check=need!==undefined&&Number.isFinite(score)?{score,need}:undefined;
  G.save.encounters[ev.id]={count:(old?.count||0)+1,choice,...(check?{check}:{})};
  if(G.save.revisit===ev.id) delete G.save.revisit;
  saveGame();
}
/** 借骰只参与这一轮检定。预览与实际投掷共用同一组骰子。 */
type ResourceTarget=Omit<NonNullable<EventOption['check']>,'miss'>;
export function checkDice(check:ResourceTarget){
  const dice=dicePool(check.type);
  const loan=DICE_MAP[check.loanDieId];
  if(loan?.type===check.type)dice.push({...loan,name:'借用 · '+loan.name});
  return dice;
}
export function costProblem(o:EventOption,ev?:EventDef) {
  if(!followsChoice(ev,o))return '上回没有这样选';
  if(o.wearStyle&&!equippedInstances().some(i=>defOf(i)?.styleId===o.wearStyle))
    return '需穿一件'+(STYLE_MAP[o.wearStyle]?.name||'对应流派')+'装备';
  if(o.hpCost && G.run.hp<=o.hpCost)return '气血须留一点';
  if(o.manaCost && G.run.mana<o.manaCost)return '灵力不足';
  return '';
}
/** 按每一枚在用资源骰的命中面数，合并投出 0 至 n 枚图标的概率。 */
export function checkChance(check:ResourceTarget) {
  const {type,need}=check;
  const base=(type==='move'?BASE.moveRollBase:BASE.searchRollBase)+bonuses()[type];
  let chance=[1];
  for(const die of checkDice(check)){
    const p=die.faces.filter(face=>face.icon===type).length/die.faces.length;
    const next=Array(chance.length+1).fill(0);
    chance.forEach((q,i)=>{next[i]+=q*(1-p);next[i+1]+=q*p;});
    chance=next;
  }
  return Math.min(1,chance.slice(Math.max(0,need-base)).reduce((s,n)=>s+n,0));
}
