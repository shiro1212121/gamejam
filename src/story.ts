import { activeMap, ITEM_MAP } from './config';
import { curTile } from './board';
import { G, canFitItem, hasDoorCost, lockFor, placeInBag, saveGame } from './state';
import { plot, type TaskId, type SceneId, type Site, type LidPlace } from './data/story';
import type { BoardTile, ItemDef } from './types';

export const storyMap=()=>activeMap().mainStory;
export const task=(key:TaskId)=>storyMap()?.tasks.find(t=>t.id===key);
export const scene=(key:SceneId)=>storyMap()?.scenes.find(t=>t.id===key);
export const site=(key:Site)=>storyMap()?.sites[key];
export const here=(key:Site)=>G.run.active&&curTile().defId===site(key);
export const tileAt=(key:Site)=>G.run.board.find(t=>t.defId===site(key));
export const known=(key:Site)=>G.save.exploredTiles[activeMap().id]?.includes(site(key));
export const gate=(from:Site,to:Site)=>G.run.doors.find(d=>d.key===site(from)+'>'+site(to));
export const opened=(from:Site,to:Site)=>!!G.save.openedDoors[activeMap().id]?.includes(site(from)+'>'+site(to));
export const hasLid=()=>G.run.active&&G.run.bag.some(i=>i.defId===storyMap()?.lidItem);
export const looseLid=()=>G.run.board.find(t=>t.loot.some(i=>i.id===storyMap()?.lidItem));
export const done=(k:TaskId)=>G.save.story.done.includes(k)||
  k==='tiger'&&G.run.active&&G.run.summit&&G.save.story.done.includes('clock');
export const activeTask=():TaskId|undefined=>storyMap()?plot.find(k=>!done(k)):undefined;
export const storyRing=(id:TaskId)=>['bridge','lid','deliver','grade','crane'].includes(id)?1:
  ['clock','seat','tiger','home'].includes(id)?2:0;
export const chapter=(id:TaskId)=>id==='soy'&&!done('soy')?'桃溪 · 飞升那天的差事':storyMap().chapters[storyRing(id)];

const notices:TaskId[]=[];
export function takeRewardNotices(){return notices.splice(0);}

/** 领过的任务用稳定 id 去重。只在完成动作或旧档补发时写入，查看与回放不参与。 */
function award(k:TaskId){
  const s=G.save,reward=task(k)?.reward;
  if(!reward||s.story.rewarded.includes(k))return;
  s.materials+=reward.materials;
  if(reward.count)s.stock[reward.grade]=(s.stock[reward.grade]||0)+reward.count;
  s.story.rewarded.push(k);
  notices.push(k);
}
function complete(k:TaskId){
  const {save,run}=G;
  if(save.story.done.includes(k))return;
  save.story.done.push(k);
  award(k);
  if(run.active&&run.story)run.story.learned.push(k);
}
function queue(id:SceneId){
  const r=G.run;
  if(!r.active||!r.story||r.story.queue.includes(id))return;
  r.story.queue.push(id);
}
export function markRead(id:SceneId){
  if(!G.save.story.read.includes(id)){
    G.save.story.read.push(id);
    saveGame();
  }
}
export function recapFor(id:TaskId):SceneId[] {
  switch(id){
    case 'soy':return ['ascend','invite'];
    case 'deliver':return ['reveal'];
    case 'home':return done('seat')?['clouds','home','extra']:['clouds','home'];
    case 'ledger':case 'lion':case 'bridge':case 'lid':case 'clock':
    case 'crane':case 'seat':case 'tiger':return [id];
    default:return [];
  }
}
// 回家演出只由已交付的实物解锁。回房、读档或刷新后接着看，重播不再发放物品。
export function homePages(){
  if(!storyMap()||G.run.active)return [];
  const pages:SceneId[]=[];
  for(const key of ['soy','ledger','lion','deliver','crane','clock','home'] as TaskId[]){
    if(done(key))pages.push(...recapFor(key));
  }
  return pages.filter(id=>!G.save.story.read.includes(id));
}

type Signal='ready'|'start'|'arrive'|'door'|'pass'|'event'|'chest'|'wear'|'art'|'settle';
/** 永久地形与关主进度可以先取得。未开启的剧情不会提前弹出，也不会要求旧档再找一次钥匙。 */
function reconcile(signal:Signal){
  const r=G.run,s=G.save;
  const visiting=r.active&&signal!=='settle';
  const unlock=(k:TaskId,page?:SceneId)=>{
    if(done(k))return;
    complete(k);
    if(visiting&&page)queue(page);
  };
  if(opened('ferry','fork'))complete('ferry');
  if(s.techniques.length)complete('art');
  if(Object.keys(s.encounters).length)complete('event');
  if(!done('soy'))return;
  if(s.story.readLock||opened('fork','store')||visiting&&here('fork')&&settled(curTile()))complete('seal');
  if(!done('seal'))return;
  if(opened('fork','store')&&known('store')&&(!visiting||!here('store')||settled(curTile())))unlock('ledger','ledger');
  if(!done('ledger'))return;
  if(s.unlockedRing>=1)unlock('lion','lion');
  if(!done('lion'))return;
  if(visiting&&here('bridge')&&settled(curTile()))unlock('bridge','bridge');
  if(!done('deliver'))return;
  if(s.unlockedRing>=2)unlock('crane','crane');
  if(!done('crane'))return;
  if(opened('bell','pool'))unlock('clock','clock');
}
function settled(t:BoardTile){
  return t?.visited&&(t.cleared||t.kind==='empty'||t.kind==='extract'||t.kind==='start');
}

/** 剧情物件在随机遭遇结束后出现。箱子和地点各自结算，不借用掉落或开箱状态。 */
export function noticeLock(key:string){
  if(!storyMap()||key!==site('fork')+'>'+site('store')||G.save.story.readLock)return;
  G.save.story.readLock=true;
  saveGame();
}

export function storySignal(signal:Signal,item?:ItemDef){
  const map=storyMap();
  if(!map)return;
  const {run:r,save:s}=G;
  const before=s.story.done.length,paid=s.story.rewarded.length;
  if(signal==='ready'){
    notices.length=0;
    s.story.done.forEach(award);
  }
  if(signal==='start'){
    r.story={queue:[],learned:[]};
    // 落地前刷新会中断演出，下次出发补上未读的差事。买过酱油后不再提醒。
    if(!s.story.paid&&!done('soy')&&!s.story.read.includes('errand'))queue('errand');
    const worn=Object.values(r.equipped).filter(Boolean).map(i=>ITEM_MAP[i.defId]);
    if(worn.length||r.bag.some(i=>ITEM_MAP[i.defId]?.kind==='equipment'))complete('pack');
    if(worn.length)complete('wear');
    if(worn.some(d=>d.grade>=2))complete('grade');
  }
  if(signal==='wear'&&item?.kind==='equipment'){
    complete('wear');
    if(item.grade>=2)complete('grade');
  }
  if(signal==='chest'||signal==='event'||signal==='pass')complete(signal);
  reconcile(signal);
  if(r.active&&r.story&&(signal==='arrive'||signal==='door')&&settled(curTile())){
    if(here('shop')&&!done('soy')&&!r.story.soy){
      r.story.soy=true;
      r.story.refill=s.story.paid;
      s.story.paid=true;
      queue('buy');
    }
    if(lidOffer())queue('lid');
    if(seatOffer())queue('seat');
    if(done('tiger')&&!done('home')&&!r.story.tigerSeen){
      r.story.tigerSeen=true;queue('tiger');
    }
  }
  if(s.story.rewarded.length!==paid||s.story.done.length!==before||signal==='arrive'&&r.story?.soy&&here('shop'))saveGame();
}
export function seatOffer(){
  return storyMap()&&here('court')&&settled(curTile())&&opened('room','court')&&done('crane')&&!done('seat');
}
export function lidOffer():LidPlace|undefined {
  const {run:r,save:s}=G;
  if(!storyMap()||!r.active||!done('lion')||done('deliver')||hasLid()||looseLid()||!settled(curTile()))return;
  const spot=here('shoal')&&opened('shoal','bridge')?'shoal':
    here('depot')&&opened('kite','depot')?'depot':undefined;
  if(spot&&(!s.story.lidAt||s.story.lidAt===spot))return spot;
}
export function roomForLid(){return !!lidOffer()&&canFitItem(storyMap().lidItem);}
export function takeLid(){
  const place=lidOffer();
  if(!place||!roomForLid()||!placeInBag(storyMap().lidItem))return false;
  G.save.story.lidAt=place;
  complete('bridge');
  complete('lid');
  saveGame();
  return true;
}
export function setTable(){
  if(!seatOffer())return false;
  complete('seat');saveGame();
  return true;
}

/** 只有在实际结算时查实随身物品。地上、死亡、本趟未战胜白虎，均不认作交付。 */
export function finishStory(success:boolean){
  const r=G.run,q=r.story;
  if(!storyMap()||!q)return '';
  let line='';
  if(!done('soy')&&q.soy){
    if(success)complete('soy');
    line=success?'酱油带回来了，婶婶正等着下锅。':'壶上留了记号，下趟到对岸晒台免费补一壶。';
  }else if(!done('deliver')&&done('lid')){
    if(success&&hasLid())complete('deliver');
    line=done('deliver')?'锅盖带回来了，拿去对一对那张帖子。':
      '锅盖还没带回来。下趟去'+(G.save.story.lidAt==='shoal'?'桥下滩':'哨子库')+'补领。';
  }else if(!done('home')&&done('clock')&&r.summit){
    if(success){complete('tiger');complete('home');}
    line=success?'铁锅跟着你回家了。':'下工钟已经修好，下趟打赢白虎后记得撤离。';
  }
  reconcile('settle');
  if(!line&&!success&&!done('soy'))line=known('bank')?'记住对岸的红幌，下趟接着找酱铺。':'婶婶把空壶又塞了回来。';
  if(!line&&!success&&curTile()?.kind==='gate'){
    if(here('crane'))line='下趟可以先搜云桥上层，从纸鸢渡带回装备和用料，再来过验票楼。';
    if(here('lion'))line='去竹径搜搜看。带回装备和用料，整备后再过山门。';
    if(here('tiger'))line='观礼席也能撤离。可以先带收获回家，换好装备再战白虎。';
  }
  return line;
}

type Lock={from:Site;to:Site;label:string};
const locks:Lock[]=[
  {from:'fork',to:'store',label:'铃锁仓'},
  {from:'kite',to:'depot',label:'哨子库'},
  {from:'room',to:'court',label:'天字内院'},
];
/** 只有公开的固定精英跟随任务指路。与随机遭遇、行囊和脚下物品无关。 */
export function keyClue(){
  const id=activeTask(),r=G.run;
  if(!storyMap()||!r.active)return;
  const k=id==='ledger'?0:id==='bridge'||id==='lid'?1:done('crane')&&!done('seat')?2:-1;
  const lock=locks[k];
  if(!lock)return;
  const door=gate(lock.from,lock.to);
  if(!door||door.opened||!door.cost.length)return;
  const key=door.cost[0].id,item=ITEM_MAP[key];
  const place=lockFor(key)?.guard?.id;
  const guard=r.board.find(t=>t.defId===place);
  return {lock,item,held:hasDoorCost(door.cost),guard};
}
export function bypassWarning(){
  const door=G.run.doors.find(d=>!d.opened&&d.cost.some(c=>lockFor(c.id)?.guard?.id===curTile().defId));
  if(!door||hasDoorCost(door.cost))return '';
  return '绕开这位精英，这趟就拿不到'+ITEM_MAP[door.cost[0].id].name+'了。'+
    (door===gate('kite','depot')?'也可以去桥下捞锅盖。':'下趟仍在这里等你。');
}
