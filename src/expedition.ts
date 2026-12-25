import type { MapDef, MapTileDef } from './data/types';
import type { BoardTile } from './types';
import { openRoads, shuffleGroups } from './data/routes';
import { reinforce } from './data/encounterSpacing';
import { matchSites, patrolMap, placements } from './data/patrol';
import { localFind, makeChest } from './loot';
import { RINGS } from './config';

type Contents=Pick<BoardTile,'kind'|'refId'|'rewards'|'rewardRolls'|'eventPoolId'|'chest'|'patrolSource'>;
const battle=(x:Contents)=>x.kind==='enemy'||x.kind==='ghost';
const populated=(x:Contents)=>!!x.chest||x.kind!=='empty';

function shuffle<T>(items:T[]){
  const a=items.slice();
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}

/** 先确定本趟会出现什么。宝箱只带库和等级，永久耗用键仍跟随配置原型。 */
function enemyId(d:MapTileDef){
  const choices=d.kind==='enemy'&&d.enemyVariants?.length?[d.refId,...d.enemyVariants]:undefined;
  return choices?choices[Math.floor(Math.random()*choices.length)]:d.refId;
}
function contents(d:MapTileDef,mapId:string,local:boolean):Contents{
  return {
    kind:d.kind,refId:enemyId(d),
    eventPoolId:d.eventPoolId,rewards:d.rewards?.slice(),rewardRolls:d.rewardRolls,
    chest:makeChest(d,mapId,local),
  };
}

type Deal=Map<string,Contents>;
type Sites={groups:MapTileDef[][];open:Set<string>;goals:Set<string>;occupied:Set<string>};

/** 各地区的同等级箱子也交换候选库，避免玩家只凭「第一个低级箱」猜出内容。 */
function varyChests(groups:MapTileDef[][],cards:Deal){
  const pools=new Map<string,Contents[]>();
  for(const t of groups.flat()){
    const card=cards.get(t.id)!;
    if(!card.chest||card.kind!=='empty')continue;
    const key=t.ring+'#'+card.chest.tier;
    if(!pools.has(key))pools.set(key,[]);
    pools.get(key)!.push(card);
  }
  for(const list of pools.values()){
    const boxes=shuffle(list.map(c=>c.chest));
    list.forEach((c,i)=>c.chest=boxes[i]);
  }
}

function place(deck:Deal,sitesByArea:Sites){
  const {groups,goals,open}=sitesByArea;
  const occupied=new Set(sitesByArea.occupied);
  const result=new Map(deck);
  for(const group of groups){
    const sites=shuffle(group);
    const cards=shuffle(group.map(t=>result.get(t.id)!));
    const others=cards.filter(x=>!battle(x));
    // 先选开局即可抵达的战斗格。路口允许时，两个敌人之间至少留一格。
    for(const fight of cards.filter(battle)){
      let i=sites.findIndex(t=>open.has(t.id)&&!t.links.some(id=>occupied.has(id)));
      if(i<0)i=sites.findIndex(t=>open.has(t.id));
      if(i<0)throw Error('随机组缺少不经过门的战斗位置：'+group[0].shuffleGroup);
      const [site]=sites.splice(i,1);
      result.set(site.id,fight);occupied.add(site.id);
    }
    // 绕水或开门后的落点优先分到有内容的一份，绝不增加额外掉落。
    sites.sort((a,b)=>Number(goals.has(b.id))-Number(goals.has(a.id)));
    for(const t of sites){
      const i=goals.has(t.id)?others.findIndex(populated):0;
      result.set(t.id,others.splice(Math.max(0,i),1)[0]);
    }
  }
  return result;
}

/** 统计沿连线连续三次被打断、连续三处空地，以及相邻战斗。环路和岔路也要检查。 */
function interruptions(tiles:MapTileDef[],deal:Deal){
  let penalty=0;
  const forced=(x:Contents)=>battle(x)||x.kind==='event';
  for(const t of tiles){
    const c=deal.get(t.id)!;
    if(!forced(c)&&populated(c))continue;
    let count=0;
    for(const id of t.links){
      const other=deal.get(id)!;
      if(battle(c)&&battle(other))penalty+=4;
      if(forced(c)?forced(other):!populated(other))count++;
    }
    if(count>=2)penalty+=(forced(c)?3:1)*(count-1);
  }
  return penalty;
}

/** 只调整小怪的位置。精英巡逻点、旅人出勤和各类掉落不会因疏密评分而重抽。 */
function layout(map:MapDef,requests:ReturnType<typeof placements>,movable:MapTileDef[],fixed:Deal){
  const patrols=requests.filter(q=>q.source.patrolRoutes);
  const guards=new Set(map.tiles.flatMap(t=>(t.doors||[]).map(d=>d.keyGuard).filter(Boolean)));
  const anchors=[...fixed].filter(([,x])=>battle(x)||x.kind==='gate').map(([id])=>id);
  let best:{patrols:ReturnType<typeof matchSites>;extra:MapTileDef[];occupied:Set<string>},low=Infinity;
  for(let attempt=0;attempt<6;attempt++){
    const plan=matchSites(patrols,shuffle);
    if(!plan)throw Error('巡逻路线冲突');
    if(!attempt)for(const [id,q] of plan){
      if(guards.has(q.source.id))patrols.find(p=>p.source===q.source)!.sites=[id];
    }
    const occupied=new Set([...anchors,...plan.keys()]);
    const extra=reinforce(map,occupied,shuffle(movable));
    if(!extra)continue;
    let score=extra.length;
    for(const t of map.tiles)if(occupied.has(t.id)){
      const adjacent=t.links.filter(id=>occupied.has(id)).length;
      score+=adjacent+Math.max(0,adjacent-1)*8;
    }
    if(score<low){low=score;best={patrols:plan,extra,occupied};}
  }
  if(!best)throw Error('巡逻间距无法满足');
  return best;
}

/** 同一个地块可有一次抵达交互和一次搜集。战后箱跟随巡逻队，散箱优先回原小区。 */
function dealPatrols(map:MapDef,present:Set<string>,local:Set<string>,groups:MapTileDef[][]){
  const result:Deal=new Map();
  const movable=map.tiles.filter(t=>t.shuffleGroup||t.patrolRoutes);
  const landings=new Set(map.landmarks?.map(h=>h.to));
  for(const t of map.tiles){
    result.set(t.id,t.shuffleGroup||t.patrolRoutes?{kind:'empty'}:contents(t,map.id,local.has(t.id)));
  }
  const requests=placements(map,present,groups);
  const {patrols,extra,occupied}=layout(map,requests,movable,result);
  for(const [id,{source}] of patrols)
    result.set(id,{...contents(source,map.id,false),patrolSource:source.id});
  // 补位队只守箱，不复制主路的装备保底和任何钥匙。先用当地已生成的散箱。
  for(const t of extra){
    const reserve=map.encounterSpacing.reserves[t.ring];
    const source=map.tiles.find(d=>d.id===reserve.source)!;
    result.set(t.id,{kind:'enemy',refId:enemyId(source)});
  }
  // 先分配原小区，满员才在同区借一个空位。剧情地标仍绑定地形。
  const events=requests.filter(q=>!q.source.patrolRoutes);
  const vacant=shuffle(movable.filter(t=>!occupied.has(t.id)));
  for(const {source,sites} of events){
    let i=vacant.findIndex(t=>sites.includes(t.id));
    if(i<0)i=vacant.findIndex(t=>t.ring===source.ring);
    if(i<0)throw Error('奇遇没有落点 '+source.id);
    result.set(vacant.splice(i,1)[0].id,contents(source,map.id,false));
  }
  const free=shuffle(movable.filter(t=>!result.get(t.id)!.chest));
  for(const source of shuffle(movable.filter(t=>t.kind==='empty'&&t.lootMax&&present.has(t.id)))){
    const chest=makeChest(source,map.id,local.has(source.id));
    if(!chest)continue;
    // 优先保证锁仓与隔岸目标有可回收物。局部已满才借用同圈层的空位。
    const score=(t:MapTileDef)=>Number(landings.has(t.id))*2+
      Number(t.shuffleGroup===source.shuffleGroup)*4+Number(result.get(t.id)!.kind==='empty');
    let best=-1;
    free.forEach((t,i)=>{if(t.ring===source.ring&&(best<0||score(t)>score(free[best])))best=i;});
    if(best<0)throw Error('独立搜集点不足 '+source.id);
    result.get(free.splice(best,1)[0].id)!.chest=chest;
  }
  for(const t of extra){
    const card=result.get(t.id)!;
    if(card.chest)continue;
    const {poolId}=map.encounterSpacing.reserves[t.ring];
    card.chest=makeChest({...t,lootMax:1,lootRolls:[{poolId,refresh:true,chance:100,max:1}]},map.id);
  }
  return result;
}

/** 只在出发时抽取内容。调整疏密时仅换位置，不能重掷出现率、敌人和掉落库。 */
export function dealContents(map:MapDef){
  const groups=shuffleGroups(map);
  const present=new Set(map.tiles.filter(t=>!t.shuffleGroup||t.spawnChance==null||Math.random()*100<t.spawnChance).map(t=>t.id));
  const local=new Set(RINGS.map((_,i)=>localFind(i,present)?.tile.id));
  if(patrolMap(map))return dealPatrols(map,present,local,groups);
  const deck:Deal=new Map(map.tiles.map(t=>[t.id,present.has(t.id)?contents(t,map.id,local.has(t.id)):{kind:'empty'}]));
  if(!groups.length)return deck;
  varyChests(groups,deck);
  const sites:Sites={groups,open:openRoads(map),goals:new Set(map.landmarks?.map(h=>h.to)),
    occupied:new Set(map.tiles.filter(t=>t.kind==='gate'||!t.shuffleGroup&&battle(t)).map(t=>t.id))};
  const movable=groups.flat();
  let best:Deal,score=Infinity;
  // 有些自定义地图无法完全错开。尝试有限次，保留最宽松的一份。
  for(let i=0;i<32&&score>0;i++){
    const plan=place(deck,sites);
    const cost=interruptions(movable,plan);
    if(cost<score){score=cost;best=plan;}
  }
  return best;
}
