import type { MapDef, MapTileDef } from './data/types';
import type { BoardTile } from './types';
import { openRoads, shuffleGroups } from './data/routes';
import { localFind, makeChest } from './loot';
import { RINGS } from './config';

type Contents=Pick<BoardTile,'kind'|'refId'|'rewards'|'rewardRolls'|'eventPoolId'|'chest'>;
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
function contents(d:MapTileDef,mapId:string,local:boolean):Contents{
  const choices=d.kind==='enemy'&&d.enemyVariants?.length?[d.refId,...d.enemyVariants]:undefined;
  return {
    kind:d.kind,refId:choices?choices[Math.floor(Math.random()*choices.length)]:d.refId,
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

/** 只在出发时抽取内容。调整疏密时仅换位置，不能重掷出现率、敌人和掉落库。 */
export function dealContents(map:MapDef){
  const groups=shuffleGroups(map);
  const present=new Set(map.tiles.filter(t=>!t.shuffleGroup||t.spawnChance==null||Math.random()*100<t.spawnChance).map(t=>t.id));
  const local=new Set(RINGS.map((_,i)=>localFind(i,present)?.tile.id));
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
