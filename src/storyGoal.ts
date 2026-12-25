import { curTile, linkBlocked, linkVisible, tileKnown, searchTarget } from './board';
import { ITEM_MAP } from './config';
import { G, floorPlan, hasKey, mapLocks, techniqueSlots } from './state';
import { activeTask, done, gate, hasLid, here, keyClue, known, lidOffer, looseLid, opened, seatOffer, site, storyMap, storyRing, task, tileAt } from './story';
import type { Site, TaskId } from './data/story';

// 通关后可以回灵台补席卡。只在当地显示，其他地区恢复自由探索。
export function fieldTask():TaskId|undefined{
  return activeTask()??(storyMap()&&G.run.active&&G.run.ring===2&&done('home')&&!done('seat')?'seat':undefined);
}
function bridgeFlag(path:'upper'|'lower'){
  const m=storyMap();
  return m.signs.find(s=>s.task==='lid'&&s.at===m.sites.bridge&&m.paths[path].includes(s.next))?.mark;
}
function ownsLock(from:Site,to:Site){
  const key=storyMap().sites[from]+'>'+storyMap().sites[to];
  return mapLocks.some(l=>l.door===key&&hasKey(l.id));
}
export function objective(id:TaskId){
  const q=G.run.active&&G.run.story,place=G.save.story.lidAt,clue=q&&keyClue();
  switch(id){
    case 'soy':
      if(q&&q.soy)return '把酱油带回家';
      if(G.save.story.paid)return '去晒台免费补酱油';
      return known('bank')?'绕到对岸打酱油':'去桃溪买酱油';
    case 'seal':return '寻找铜铃印记';
    case 'ledger':
      if(opened('fork','store'))return '进铃锁仓查接引簿';
      if(ownsLock('fork','store'))return '回岔口开铃锁仓';
      if(clue?.guard?.bypassed)return '下趟再找铜铃';
      return clue?.guard?'去'+clue.guard.label+'取铜铃':'找灯使取铜铃';
    case 'lion':return '过石狮口';
    case 'bridge':return '去云桥的悬桥';
    case 'lid':
    case 'deliver':
      if(hasLid())return '带锅盖撤离';
      if(q&&looseLid())return '捡回锅盖';
      if(place)return (place==='shoal'?'回桥下滩':'回哨子库')+'取锅盖';
      if(opened('kite','depot'))return '去哨子库取锅盖';
      if(ownsLock('kite','depot'))return '回风筝铺开库门';
      if(clue?.guard?.bypassed)return '去桥下捞锅盖';
      return '找回锅盖';
    case 'crane':return '过验票楼';
    case 'clock':return '敲响下工钟';
    case 'tiger':return '迎战白虎将军';
    case 'home':return '带铁锅撤离';
    default:return task(id)?.title||'';
  }
}

export function directions(id:TaskId){
  const r=G.run,q=r.active&&r.story,guard=q&&keyClue()?.guard;
  if(id==='soy'){
    if(q&&q.soy)return '石堤小渡就在晒台旁。走到任一撤离点，带着酱油回家。';
    if(G.save.story.paid)return '掌柜还认得你的壶。去对岸晒台免费补一壶，记得从渡口撤离。';
    if(!known('bank'))return '婶婶把你一脚踢出家门。「快去桃溪打壶酱油！蛋都下锅了！」';
    return opened('ferry','fork')?'从铃锁岔口过吊桥，石堤小渡旁就是酱铺。':'在浅竹滩看对岸的红幌。沿金色路标绕过去，酱铺收婶婶给的铜钱。';
  }
  if(id==='crane')return '从云桥亭进验票楼，击败验票仙鹤。想先整备，可以搜上层，从纸鸢渡带回装备和用料。';
  if(id==='ledger'){
    if(opened('fork','store'))return '仓门开了。从铃锁岔口进去，找找沾了油的接引簿。';
    if(ownsLock('fork','store'))return '半只铜铃已存进钥匙库。回铃锁岔口，点锁开门。下趟再来，铜铃也在。';
    if(q&&keyClue()?.guard?.bypassed)return '挂铃的守卫已经走远了。可以再搜一搜，带着收获从渡口回家。下趟再来听铃声。';
    return '沿渡头茶摊往山门走，在'+(guard?.label||'山道')+'打败摇铃灯使。半只铜铃会直接放进钥匙库。';
  }
  if(id==='lid'||id==='deliver'){
    const loose=q&&looseLid();
    if(hasLid())return '锅盖已经在行囊里。可以去纸鸢渡、伞下渡或其他撤离点。';
    if(loose)return '锅盖还在'+loose.label+'。回去腾出一格，打开行囊捡起。';
    if(G.save.story.lidAt)return '上趟没带回锅盖。去'+(G.save.story.lidAt==='shoal'?'桥下滩':'哨子库')+'补领，不用再找钥匙。';
    if(opened('kite','depot'))return '库门已经打开。回风筝铺旁的哨子库取锅盖，或从悬桥去桥下滩捞。';
    if(ownsLock('kite','depot'))return '下班哨已经收好。回风筝铺开哨子库，或从悬桥去桥下滩捞锅盖。';
    if(q&&keyClue()?.guard?.bypassed)return '这趟绕过了巡哨人。从悬桥经茶社、桥墩和修伞铺下桥，在滩边搜出绳梯，放下来捞锅盖。';
    return '从悬桥经茶社、桥墩和修伞铺下桥，搜出绳梯放下来。也可以去'+(guard?.label||'云廊上层')+'打败巡哨灯官，带下班哨回风筝铺开库门。两边只取一次。';
  }
  if(id==='home')return (task(id)?.goal||'')+'白虎和归家的奖励会一起发放。';
  return task(id)?.goal||'';
}

// 顺路目标只在有相关物件、已接触玩法，或能在房间动手时才出现。
export function sideTasks():TaskId[]{
  const s=G.save,keys:TaskId[]=[];
  if(s.worn.length||[s.stash,s.vault].some(list=>list.some(i=>ITEM_MAP[i.defId]?.kind==='equipment')))keys.push('pack');
  if(techniqueSlots())keys.push('art');
  if(known('ferry'))keys.push('ferry');
  if(done('lion'))keys.push('grade');
  if(done('crane'))keys.push('seat');
  return keys.filter(k=>!done(k));
}

function searchLine(from:Site,to:Site,action:string){
  const t=curTile(),d=gate(from,to);
  if(d?.opened)return '';
  if(d?.discovered)return '点小门，'+action;
  if(searchTarget(t)==='loot')return '先搜箱子，再搜一搜脚下';
  if(t.loot.length)return floorPlan(false).left.length?'去邻格腾出位置，再回来捡':'捡清脚下的物品，再搜机关';
  return d?.discoverProgress?'再搜一次，找出机关':'搜一搜脚下的机关';
}
export function fieldNote(id:TaskId){
  const r=G.run,t=curTile(),clue=keyClue();
  if(lidOffer())return '点这里，收好锅盖';
  if(seatOffer())return '点这里，替它加双筷子';
  if(r.mana<=0)return '灵力已空，行动会掉血';
  if(id==='home')return t.kind==='extract'?'趁热，点撤离回家':'白虎座后面就是归乡门';
  if(here('ferry')&&!done('ferry'))return '点小门放吊桥，下趟能抄近路';
  if(here('shoal')&&id==='lid')return searchLine('shoal','bridge','放下绳梯');
  if(here('bell')&&id==='clock')return searchLine('bell','pool','放下悬梯');
  if(clue?.held&&(clue.lock.from!=='room'||id==='seat'||here('room'))){
    if(here(clue.lock.from))return '点门锁，打开'+clue.lock.label;
    if(here('pier')&&clue.lock.from==='kite'&&!opened('pier','kite'))return '先解风筝线，抄近路去开库门';
    if(t.kind==='extract')return clue.item.name+'已入库，下趟也能开门';
    return '带'+clue.item.name+'回'+tileAt(clue.lock.from).label;
  }
  if(clue?.guard?.bypassed&&clue.lock.from!=='room')
    return clue.lock.from==='kite'?'从悬桥经茶社下桥':'这趟可以先搜集或撤离';
  if(id==='seat')return clue?.guard?.bypassed?'这趟已绕过，下趟再找木牌':
    opened('room','court')?'去天字内院摆上碗筷':'去'+(clue?.guard?.label||'后廊')+'取点名木牌';
  if(clue?.guard?.fled)return '守卫在'+clue.guard.label+'，绕过就拿不到'+clue.item.name;
  if(here('stand'))return id==='clock'?'锅还没下工，先修钟再接它':'可先撤离，下趟再战';
  if((id==='lion'||id==='crane'||id==='tiger')&&t.kind==='extract'&&t.links.includes(tileAt(id)?.id))
    return '下一步是关主，可以先带收获回家';
  if(id==='crane'&&r.ring===1&&!r.equipped.armor){
    if(r.bag.some(i=>ITEM_MAP[i.defId]?.slot==='armor'))return '先穿上行囊里的衣服';
    if(!r.step||here('bridge'))return '缺防具？可先搜上层，从纸鸢渡撤';
  }
  if(id==='soy'){
    if(r.story?.soy)return t.kind==='extract'?'壶满了，点撤离回家':'去石堤小渡，或其他撤离点';
    if(!r.step)return !r.pendingMp?'先投移动骰':'点金色路标旁的地块';
    if(here('bank'))return '看对岸的红幌，沿金色路标绕行';
    if(here('fork'))return '买酱油不用钥匙，先绕路';
  }
  if(!done('chest')&&searchTarget(t)==='loot')return '试试搜集，命中越多越容易出好装备';
  if(!done('wear')&&r.bag.some(i=>ITEM_MAP[i.defId]?.slot))return '点行囊里的装备，穿上试试';
  if(id==='ledger'&&!opened('fork','store')){
    if(here('fork'))return '过石磨铺，前往渡头茶摊';
    return '打败'+(clue?.guard?.label||'山道')+'的摇铃灯使';
  }
  if(id==='lid'&&here('bridge')){
    const up=bridgeFlag('upper'),down=bridgeFlag('lower');
    if(opened('kite','depot'))return '可回哨子库领，也可下桥捞';
    return up&&down?'沿「'+up+'」找巡哨人，沿「'+down+'」下桥':'去云廊找巡哨人，或经茶社下桥';
  }
  if(id==='lid'&&storyMap().paths.upper.includes(t.defId))return opened('kite','depot')?'上层的哨子库已开启':'巡哨灯官在'+(clue?.guard?.label||'云廊上层');
  if(id==='lid'&&storyMap().paths.lower.includes(t.defId))return '过修伞铺，到滩边搜绳梯';
  if(id==='seal')return '桃溪的岔路上有把锁';
  if(id==='lion'&&here('store'))return '经两溪口、木鱼滩去石狮口';
  if(id==='clock'&&here('pool'))return '对岸钟倒挂着，近处没有路';
  if(id==='tiger'&&here('room')&&!done('seat'))return opened('room','court')?'内院已开，可以进去加双筷子':'顺路去'+(clue?.guard?.label||'后廊')+'取点名木牌';
  if(r.ring!==storyRing(id))return '目标在'+storyMap().chapters[storyRing(id)].split(' · ')[0];
  return '';
}

// 只在已走过的路上反查方向。首趟允许指向路线上的下一块相邻问号，绝不读它的随机内容。
function knownStep(targets:string[]){
  const r=G.run,seen=new Set([r.cur]),q=[{id:r.cur,first:-1}];
  for(const a of q){
    const t=r.board[a.id];
    if(targets.includes(t.defId))return a.first;
    for(const id of t.links){
      const next=r.board[id];
      if(seen.has(id)||!linkVisible(a.id,id)||linkBlocked(a.id,id)||next.ring>r.maxRing)continue;
      if(!next.explored&&!(a.id===r.cur&&targets.includes(next.defId)))continue;
      seen.add(id);q.push({id,first:a.first<0?id:a.first});
    }
  }
}
export function guidedStep(){
  const r=G.run,id=fieldTask();
  if(!id||!r.active||!r.story)return;
  const t=curTile(),map=storyMap(),p=map.sites;
  if(id==='soy'){
    if(r.story.soy)return t.kind==='extract'?undefined:knownStep([p.ferry]);
    if(here('shop'))return;
    if(opened('ferry','fork')||known('shop')){
      const back=knownStep([p.shop]);
      if(back!=null)return back;
    }
    const path=map.paths.errand,i=path.indexOf(t.defId);
    if(i<0||i>=path.indexOf(p.shop))return knownStep(path.slice(0,-1));
    return knownStep([path[i+1]]);
  }
  if(id==='home')return t.kind==='extract'?undefined:knownStep([p.home]);
  if(id==='seat'&&opened('room','court'))return knownStep([p.court]);
  if((id==='lid'||id==='deliver')&&looseLid())return knownStep([looseLid().defId]);
  if(id==='seal')return knownStep([p.fork]);
  if(id==='ledger'&&opened('fork','store'))return knownStep([p.store]);
  if((id==='lid'||id==='deliver')&&!hasLid()&&opened('kite','depot')&&G.save.story.lidAt!=='shoal'&&here('kite'))return knownStep([p.depot]);
  const clue=keyClue();
  if(clue?.held&&(id==='ledger'||id==='lid'||id==='seat'))return knownStep([site(clue.lock.from)]);
  if(clue?.guard&&!clue.guard.bypassed&&(id==='ledger'||id==='seat')){
    const sign=map.signs.find(s=>s.task===id&&s.at===t.defId);
    return knownStep([clue.guard.defId])??(sign?knownStep([sign.next]):undefined);
  }
  if(id==='deliver'&&hasLid())return t.kind==='extract'?undefined:knownStep([p.creek,p.pier]);
}

export type LandmarkIcon=string;
export function landmarksForStory():Map<number,LandmarkIcon> {
  const marks=new Map<number,LandmarkIcon>(),r=G.run,id=fieldTask();
  if(!r.active||!id)return marks;
  const clue=keyClue();
  const mark=(key:Site,icon:LandmarkIcon,from?:Site)=>{
    const t=tileAt(key);
    if(t&&tileKnown(t)&&(t.explored||from&&known(from)))marks.set(t.id,icon);
  };
  if(id==='soy'){
    if(!r.story?.soy)mark('shop','酱','bank');
    else mark('ferry','渡','shop');
  }
  if(id==='seal'||id==='ledger'&&!clue?.guard?.bypassed){mark('fork','铃');mark('store','簿','fork');}
  if(id==='lid'||id==='deliver'||id==='bridge'){
    const ground=looseLid();
    if(ground)marks.set(ground.id,'盖');
    else if(!hasLid()){
      if(G.save.story.lidAt!=='depot')mark('shoal','盖','bridge');
      if(G.save.story.lidAt!=='shoal'&&!here('bridge')&&!clue?.guard?.bypassed)mark('depot','库','kite');
    }else{mark('creek','渡');mark('pier','渡');}
  }
  if(clue?.guard&&!clue.held&&!clue.guard.bypassed&&tileKnown(clue.guard)&&clue.guard.ring===r.ring)
    marks.set(clue.guard.id,clue.lock.from==='fork'?'铃':clue.lock.from==='kite'?'哨':'牌');
  if(id==='clock')mark('bell','钟','pool');
  if(done('crane')&&!done('seat'))mark('court','席','room');
  if(id==='home')mark('home','渡','tiger');
  for(const sign of storyMap().signs){
    if(sign.at!==curTile().defId)continue;
    if(sign.task!==id&&!(sign.task==='seat'&&done('crane')&&!done('seat')))continue;
    if((id==='lid'&&clue?.held)||(id==='deliver'&&!hasLid()))continue;
    if(sign.task==='seat'&&(opened('room','court')||clue?.held||clue?.guard?.bypassed))continue;
    const tile=r.board.find(t=>t.defId===sign.next);
    if(!tile||!linkVisible(r.cur,tile.id)||linkBlocked(r.cur,tile.id))continue;
    if(id==='lid'&&storyMap().paths.upper.includes(sign.next)&&(clue?.guard?.bypassed||opened('kite','depot')))continue;
    if(id==='ledger'&&(clue?.held||clue?.guard?.bypassed||tile.visited||opened('fork','store')))continue;
    marks.set(tile.id,sign.mark);
  }
  return marks;
}
