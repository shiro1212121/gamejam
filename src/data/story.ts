import type { GameConfig, MapDef } from './types';
import { openRoads } from './routes';

// 稳定标识用于存档。改标题、对白、地名都不影响已取得的进度。
export const taskKeys=['soy','chest','pass','wear','event','ferry','seal','pack','ledger','art','lion','bridge',
  'lid','deliver','grade','crane','clock','seat','tiger','home'] as const;
export type TaskId=typeof taskKeys[number];
export const plot:TaskId[]=['soy','seal','ledger','lion','bridge','lid','deliver','crane','clock','tiger','home'];
export const sceneKeys=['errand','buy','ascend','invite','ledger','lion','bridge','lid','reveal','crane','clock',
  'seat','tiger','clouds','home','extra'] as const;
export type SceneId=typeof sceneKeys[number];
const sites=['bank','shop','ferry','fork','store','tea','alley','lantern','lion','kite','depot','bridge',
  'shoal','pier','creek','crane','pool','bell','room','court','stand','tiger','home'] as const;
const paths=['errand','bamboo','upper','lower','clock','kitchen'] as const;
export const routeNames:Record<typeof paths[number],string>={
  errand:'隔水买酱油',bamboo:'铜铃所在区域',upper:'上层取哨',lower:'下桥捞盖',clock:'修倒悬钟',kitchen:'后殿找木牌'
};
export type Site=typeof sites[number];
export type LidPlace='shoal'|'depot';
export interface TaskReward {
  materials:number;
  /** 0 表示只发材料。 */
  grade:number;
  count:number;
}
export interface StoryMap {
  chapters:string[];
  lidItem:string;
  errandRivals?:{from:string;to:string}[];
  signs:{task:TaskId;at:string;next:string;mark:string}[];
  sites:Record<Site,string>;
  paths:Record<typeof paths[number],string[]>;
  tasks:{id:TaskId;title:string;goal:string;record:string;reward:TaskReward}[];
  scenes:{id:SceneId;title:string;art:string;line:string;reply:string;next:string}[];
}
export interface StorySave {
  done:TaskId[];
  rewarded:TaskId[];
  paid:boolean;
  readLock:boolean;
  lidAt?:LidPlace;
  read:SceneId[];
}
export interface StoryRun {
  soy?:boolean;
  refill?:boolean;
  tigerSeen?:boolean;
  // 手动档和自动档都不包含这部分。击败白虎和带走锅必须在同一趟。
  queue:SceneId[];
  learned:TaskId[];
}
export function readStory(value?:StorySave):StorySave {
  const done=Array.isArray(value?.done)?value.done:[];
  return {
    done:taskKeys.filter(k=>done.includes(k==='tiger'?'home':k)),
    rewarded:taskKeys.filter(k=>done.includes(k==='tiger'?'home':k)&&Array.isArray(value?.rewarded)&&value.rewarded.includes(k)),
    paid:value?.paid===true,
    readLock:value?.readLock===true,
    lidAt:value?.lidAt==='depot'||value?.lidAt==='shoal'?value.lidAt:undefined,
    read:sceneKeys.filter(k=>Array.isArray(value?.read)&&value.read.includes(k)),
  };
}
export function validStory(value:StorySave) {
  const filtered=readStory(value);
  return !!value && typeof value.paid==='boolean'&&typeof value.readLock==='boolean' && filtered.lidAt===value.lidAt &&
    Array.isArray(value.done)&&value.done.length===filtered.done.length&&filtered.done.every(id=>value.done.includes(id))&&
    Array.isArray(value.rewarded)&&filtered.rewarded.length===value.rewarded.length&&filtered.rewarded.every(k=>value.rewarded.includes(k))&&
    Array.isArray(value.read)&&value.read.length===filtered.read.length;
}

// 只给原版桃源布局补任务和渡口。改过拓扑、随机组、坐标或关键门的草稿维持原样。
export function migrateStoryMap(c:GameConfig,source:GameConfig){
  const m=c.maps?.find(x=>x.id==='taoyuan'),base=source.maps.find(x=>x.id==='taoyuan');
  if(!base?.mainStory||!m||m.mainStory!==undefined||m.startTileId!==base.startTileId)return;
  const story=base.mainStory, landing=story.sites.creek;
  const same=(a:string[],b:string[])=>a?.length===b.length&&a.every(s=>b.includes(s));
  const legacy=!m.tiles?.some(t=>t.shuffleGroup!=null||t.spawnChance!=null||t.enemyVariants!=null);
  if(m.tiles?.length!==base.tiles.length-1||m.tiles.some(t=>{
    const ref=base.tiles.find(p=>p.id===t.id);
    if(!ref||ref.kind!==t.kind||ref.ring!==t.ring||ref.col!==t.col||ref.row!==t.row||
      !same(t.links,ref.links.filter(s=>s!==landing))||
      !same(t.doors?.map(d=>d.to)||[],ref.doors?.map(d=>d.to)||[]))return true;
    const group=ref.shuffleGroup==='点卯'?(ref.id==='c16'?'月台':'后殿'):
      ref.shuffleGroup==='巡哨'?(['b4','b6'].includes(ref.id)?'索桥':'风口'):ref.shuffleGroup;
    return !legacy&&group!==t.shuffleGroup;
  }))return;
  // 仅检查门的去向无法识别策划改过的开门条件。
  for(const t of m.tiles)for(const d of t.doors||[]){
    const ref=base.tiles.find(p=>p.id===t.id).doors?.find(x=>x.to===d.to);
    if(!ref||ref.kind!==d.kind||!!ref.discoverBySearch!==!!d.discoverBySearch||
      (ref.searchNeed??1)!==(d.searchNeed??1)||(ref.cost?.length||0)!==(d.cost?.length||0)||
      d.cost?.some((x,i)=>x.id!==ref.cost[i].id||x.count!==ref.cost[i].count))return;
  }
  if(c.items.some(i=>i.id===story.lidItem&&i.kind!=='quest'))return;
  if(!c.items.some(i=>i.id===story.lidItem))c.items.push(structuredClone(source.items.find(i=>i.id===story.lidItem)!));
  const port=structuredClone(base.tiles.find(t=>t.id===landing)!);
  m.tiles.push(port);
  const oldDoors=['锁上只挂了半只铜铃。还缺另一半。','门上刻着一行小字，听见下班哨才开门。','门上有一道凹槽，正好能放一块点名木牌。'];
  for(const t of m.tiles){
    if(port.links.includes(t.id))t.links.push(landing);
    const ref=base.tiles.find(x=>x.id===t.id)!;
    if(!legacy && ['点卯','巡哨'].includes(ref.shuffleGroup))t.shuffleGroup=ref.shuffleGroup;
    if(ref.note&&!t.note)t.note=ref.note;
    if(['对岸晒台','小渡 · 撤离','云廊 · 去鼓亭'].includes(t.waymark))t.waymark=ref.waymark;
    for(const d of t.doors||[])if(oldDoors.includes(d.message))d.message=ref.doors.find(x=>x.to===d.to).message;
  }
  for(const h of m.landmarks||[]){
    const ref=base.landmarks?.find(p=>p.from===h.from&&p.to===h.to);
    if(ref&&['隔着水，得绕到对岸。','门锁着。去附近找找钥匙。'].includes(h.hint))h.hint=ref.hint;
  }
  m.mainStory=structuredClone(story);
  // 旧草稿可能自建了敌人表，缺少原版候选时沿用原来的对手。
  const available=new Set(c.enemies.filter(e=>!e.boss&&e.ring===0).map(e=>e.id));
  m.mainStory.errandRivals=m.mainStory.errandRivals?.filter(r=>available.has(r.from)&&available.has(r.to));
}

/** 校验固定剧情与随机牌组之间的边界，防止编辑地图后主线卡死。 */
export function checkStory(c:GameConfig,m:MapDef,fail:(message:string)=>void){
  const story=m.mainStory;
  if(!story)return;
  const text=(v:unknown)=>typeof v==='string'&&!!v.trim();
  const {tasks,scenes,chapters,lidItem,sites:p,paths:walks}=story;
  if(!Array.isArray(chapters)||chapters.length!==3||!chapters.every(text))fail('主线需要三章标题');
  if(!Array.isArray(tasks)||tasks.length!==taskKeys.length||taskKeys.some(k=>!tasks.some(t=>t?.id===k&&[t.title,t.goal,t.record].every(text))))fail('主线缺少任务或目标文案');
  if(Array.isArray(tasks))for(const q of tasks){
    const r=q?.reward;
    if(!r||![r.materials,r.grade,r.count].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=999)||
      !(r.materials||r.count)||!!r.grade!==!!r.count||r.grade>3||
      r.grade&&!c.items.some(i=>i.grade===r.grade&&i.refine))fail('任务奖励无效 '+q?.id);
  }
  if(!Array.isArray(scenes)||scenes.length!==sceneKeys.length||sceneKeys.some(k=>!scenes.some(t=>t?.id===k&&[t.title,t.art,t.line,t.reply,t.next].every(text))))fail('主线缺少剧情画面或对白');
  const lid=c.items.find(d=>d.id===lidItem);
  if(lid?.kind!=='quest'||lid.slot||lid.w!==1||lid.h!==1)fail('锅盖须为一格任务物品');
  const rivals=story.errandRivals;
  if(rivals!=null){
    const enemies=new Set(c.enemies.filter(e=>!e.boss&&e.ring===0).map(e=>e.id));
    if(!Array.isArray(rivals)||rivals.some(r=>!enemies.has(r?.from)||!enemies.has(r?.to))||
      new Set(rivals.map(r=>r.from)).size!==rivals.length)fail('买酱油路线只可替换桃溪普通敌人，同一原对手只能配置一次');
  }
  const at=(id:string)=>m.tiles.find(t=>t.id===id);
  if(sites.some(key=>!at(p?.[key]))||new Set(Object.values(p)).size!==sites.length){fail('主线地标缺失或重名');return;}
  if(!Array.isArray(story.signs))fail('主线路标必须是列表');
  else story.signs.forEach((d,i)=>{
    if(!d||!taskKeys.includes(d.task)||!text(d.mark)||d.mark.length!==1||!at(d.next)||!at(d.at)?.links.includes(d.next))
      fail('主线路标 '+(i+1)+' 须指向相邻地块，旗字填一个字');
    else if(story.signs.slice(0,i).some(prev=>prev?.task===d.task&&prev.at===d.at&&prev.next===d.next))
      fail('主线路标 '+(i+1)+' 与同任务的另一面旗重叠');
  });
  const open=openRoads(m);
  const anchors:Record<typeof paths[number],string[]>={
    errand:[m.startTileId,p.bank,p.fork,p.shop,p.ferry],bamboo:[p.tea,p.alley,p.lantern],
    upper:[p.bridge,p.pier],lower:[p.bridge,p.shoal,p.creek],clock:[p.pool,p.bell],kitchen:[p.room]
  };
  const walkable=(a:string,b:string)=>at(a)?.links.includes(b)&&at(b)?.links.includes(a)&&
    !at(a).doors?.some(d=>d.to===b)&&!at(b).doors?.some(d=>d.to===a);
  for(const key of paths){
    const path=walks?.[key],via=anchors[key],name=routeNames[key];
    if(!Array.isArray(path)||!path.length||new Set(path).size!==path.length||path.some((id,i)=>!open.has(id)||
      key!=='bamboo'&&i>0&&!walkable(path[i-1],id))){
      fail(name+' 需要无门可达的地块，路线应依次相连且不能重复');
      continue;
    }
    if(via.some((id,i)=>!path.includes(id)||key!=='bamboo'&&
      (i===0?path[0]!==id:path.indexOf(id)<=path.indexOf(via[i-1]))))
      fail(name+' 缺少地标或顺序不符，请核对 '+via.join(key==='bamboo'?'、':' → '));
  }
  for(const id of [p.lion,p.crane,p.tiger])if(at(id).kind!=='gate')fail('主线关主缺失 '+id);
  for(const id of [p.ferry,p.pier,p.creek,p.stand,p.home])if(at(id).kind!=='extract')fail('主线渡口缺失 '+id);
  if(!at(p.tiger).links.includes(p.home)||!at(p.shop).links.includes(p.ferry))fail('晒台、白虎座要紧邻归途');
  for(const [from,to] of [[p.shoal,p.bridge],[p.bell,p.pool],[p.ferry,p.fork]]){
    const d=at(from).doors?.find(d=>d.to===to);
    if(!open.has(from)||d?.kind!=='secret'||d.cost?.length||!!d.discoverBySearch!==(from!==p.ferry))fail('主线捷径不可用 '+from);
  }
  for(const [from,to,zone] of [[p.fork,p.store,'bamboo'],[p.kite,p.depot,'upper'],[p.room,p.court,'kitchen']] as const){
    const d=at(from).doors?.find(d=>d.to===to),key=d?.cost?.[0]?.id;
    if(!key||d.kind!=='normal'||d.cost.length!==1){fail('主线门缺少钥匙 '+from);continue;}
    if(!walks?.[zone]?.includes(d.keyGuard))fail('主线钥匙必须由指定区域内的固定精英保管 '+from);
  }
}

export function checkQuestItems(c:GameConfig,fail:(message:string)=>void){
  const ids=new Set(c.items.filter(d=>d.kind==='quest').map(d=>d.id));
  if(!ids.size)return;
  const forbidden=(list?:string[])=>list?.some(id=>ids.has(id));
  if(forbidden(c.balance.initialStash)||c.lootPools.some(p=>p.entries?.some(e=>ids.has(e.itemId)))||
    c.events.some(e=>e.options.some(o=>forbidden(o.items)))||c.enemies.some(e=>forbidden(e.rewards))||
    c.ghosts.some(g=>forbidden(g.gear)||forbidden(g.rewards))||c.maps.some(m=>m.tiles.some(t=>forbidden(t.rewards))))
    fail('任务物品不能进入普通掉落、事件或初始背包');
}
