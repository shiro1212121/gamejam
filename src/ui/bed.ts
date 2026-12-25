import { readStory, validStory } from '../data/story';
import { EQUIP_SLOTS, ITEM_MAP, UPGRADE_DEFS } from '../config';
import { spiritDie } from '../spirits';
import { SAVE_KEY } from '../data/keys';
import { activeMap, CONFIG_SOURCE } from '../data/load';
import { createEmptyRun, G, migrateTraining, restoreKeyring, saveGame, techniqueSlots, temporaryProgress } from '../state';
import { STYLE_IDS, type SaveData } from '../types';
import '../styles/bed.css';

const slots = [1, 2, 3];
const storage = () => temporaryProgress() ? sessionStorage : localStorage;
const key = (n:number) => `${SAVE_KEY}:manual:${CONFIG_SOURCE}:${activeMap().id}:${n}`;
const count = (v:number) => Number.isSafeInteger(v) && v>=0;
const record = (v:unknown) => !!v && typeof v==='object' && !Array.isArray(v);

// 手动读档会替换自动档。缺失的装备或器灵不能像旧版迁移那样直接过滤。
function usable(s:SaveData) {
  if(!s || s.version!==G.save.version || !validStory(s.story) || s.introSeen!==true ||
    (s.dummyDefeated!=null&&typeof s.dummyDefeated!=='boolean')||(s.spiritSeen!=null&&typeof s.spiritSeen!=='boolean')||
    ![s.runs,s.wins,s.materials,s.unlockedRing].every(count) || s.wins>s.runs ||
    !record(s.upgrades) || UPGRADE_DEFS.some(u=>!count(s.upgrades[u.key])||s.upgrades[u.key]>u.max) ||
    !record(s.stock) || !Object.entries(s.stock).every(([grade,n])=>/^[1-4]$/.test(grade)&&count(n)) ||
    (s.focus!==undefined && !STYLE_IDS.includes(s.focus)) ||
    (s.revisit!==undefined && typeof s.revisit!=='string')) return false;
  if(!Array.isArray(s.unlockedTechniques)||!s.unlockedTechniques.every(id=>typeof id==='string'&&!!spiritDie(id))||
    new Set(s.unlockedTechniques).size!==s.unlockedTechniques.length||(s.unlockedTechniques.length>0&&s.upgrades.technique<1)||
    !Array.isArray(s.techniques)||new Set(s.techniques).size!==s.techniques.length||s.techniques.length>techniqueSlots(s)||
    !s.techniques.every(id=>s.unlockedTechniques.includes(id))||
    !Array.isArray(s.stash) || !Array.isArray(s.vault) || !Array.isArray(s.worn)) return false;
  const items = [...s.stash,...s.vault,...s.worn];
  if(items.some(i=>!i || i.stack!=null || typeof i.uid!=='string' || !i.uid || typeof i.defId!=='string' ||
    !Object.hasOwn(ITEM_MAP,i.defId)) || new Set(items.map(i=>i.uid)).size!==items.length) return false;
  const worn=s.worn.map(i=>ITEM_MAP[i.defId]);
  if(worn.some(d=>d.kind!=='equipment'||!EQUIP_SLOTS.includes(d.slot))||
    new Set(worn.map(d=>d.slot)).size!==worn.length)return false;
  const maps = [s.exploredTiles,s.observedTiles,s.searchFinds,s.exhaustedLoot,s.openedDoors,s.discoveredDoors,s.keyring];
  return maps.every(m=>record(m) && Object.values(m).every(ids=>Array.isArray(ids)&&ids.every(id=>typeof id==='string'))) &&
    record(s.encounters) && Object.values(s.encounters).every(e=>e && count(e.count) && e.count>0 && count(e.choice) &&
      (!e.check || (Number.isFinite(e.check.score)&&Number.isFinite(e.check.need))));
}

type Slot = { revision:string; data?:SaveData; label:string };
function readSlot(n:number):Slot {
  let raw:string|null;
  try { raw=storage().getItem(key(n)); }
  catch { return {revision:'blocked',label:'无法访问浏览器存储'}; }
  if(raw===null)return {revision:'empty',label:'空存档'};
  try {
    const saved=JSON.parse(raw),savedAt=saved.savedAt;
    let data=saved.data;
    if(data?.version===13){data.story=readStory();data.version=14;}
    if(data?.version===14&&data.story){data.story.rewarded=[];data.keyring={};data.version=15;}
    if(data?.version===15){
      const u=data.upgrades;
      if(!record(u)||![u.bag,u.vault,u.rare,u.technique,data.materials].every(count)||u.vault>4)
        return {revision:'invalid',label:'旧存档的修行进度异常'};
    }
    if(data?.version>=15&&data.version<=19)data=migrateTraining(data);
    const date=new Date(savedAt);
    if(count(savedAt) && Number.isFinite(date.getTime()) && usable(data)){
      data.story=readStory(data.story);
      restoreKeyring(data);
      const two=(v:number)=>String(v).padStart(2,'0');
      const label=`${date.getFullYear()}年${date.getMonth()+1}月${date.getDate()}日 ${two(date.getHours())}:${two(date.getMinutes())}`;
      return {revision:String(savedAt),data,label};
    }
  } catch { /* 无法解析时保留原记录，只有确认覆盖才重新写入。 */ }
  return {revision:'invalid',label:'存档损坏或与当前配置不符'};
}

function summary(data:SaveData) {
  if(![data.runs,data.wins,data.materials].every(count))return '进度异常';
  return `出发 ${data.runs} 次 · 撤离 ${data.wins} 次 · 灵钱 ${data.materials}`;
}

export function hasManualSave(){return slots.some(n=>!!readSlot(n).data);}

function slotRow(n:number,confirm='',loadOnly=false) {
  const {revision,label,data}=readSlot(n);
  const name='存档'+'一二三'[n-1];
  const button=(action:string,title:string,style='',disabled=false)=>
    `<button class="btn ${style}" data-act="bed-slot" data-val="${action}" ${disabled?'disabled':''}>${title}</button>`;
  const load=confirm==='load';
  return `<section class="bed-slot" data-slot="${n}" data-revision="${revision}" aria-label="${name}">
    <div class="bed-info"><b>${name}</b><span>${label}</span>${data?`<small>${summary(data)}</small>`:''}
      ${confirm?`<p class="warn" role="alert">${load?'载入后会替换当前进度和自动存档。':'原存档将被覆盖，无法撤销。'}</p>`:''}</div>
    <div class="bed-actions">${confirm
      ?button('cancel','取消')+button('confirm-'+confirm,load?'确认载入':'确认覆盖','danger')
      :(loadOnly?'':button('save','保存',data?'':'primary',revision==='blocked'))+button('load','载入',data?'primary':'',!data)}
    </div></section>`;
}

export function bedContent(loadOnly=false) {
  const note=temporaryProgress()?'临时存档仅在此标签页保留。':
    CONFIG_SOURCE==='draft'?'手动存档仅用于当前草稿。':
    loadOnly?'这里显示在小筑床边保存的进度。':'自动保存不会覆盖手动存档。';
  return `<div class="bed-content" data-load-only="${loadOnly}">
    <p class="dim">${note}</p><div class="bed-slots">${slots.map(n=>slotRow(n,'',loadOnly)).join('')}</div>
    <p class="bed-status" role="status"></p></div>`;
}

/** 仅在成功载入后通知调用方。切换面板时，未确认的操作随原节点销毁。 */
export function bedAction(el:HTMLElement):boolean {
  const row=el.closest<HTMLElement>('.bed-slot'), host=row?.closest<HTMLElement>('.bed-content');
  const n=Number(row?.dataset.slot), action=el.dataset.val;
  if(G.run.active || !host || !slots.includes(n))return false;
  const loadOnly=host.dataset.loadOnly==='true';
  if(loadOnly&&!['load','cancel','confirm-load'].includes(action))return false;
  function update(message='',confirm='') {
    host.querySelector('.bed-slots').innerHTML=slots.map(i=>slotRow(i,n===i?confirm:'',loadOnly)).join('');
    host.querySelector('.bed-status').textContent=message;
    host.querySelector<HTMLElement>(`[data-slot="${n}"] button:enabled`)?.focus();
    return false;
  }
  if(action==='cancel')return update();
  const {revision,data}=readSlot(n);
  if(revision!==row.dataset.revision)return update('存档已变化，请重新选择。');
  if(action==='load' && data)return update('','load');
  if(action==='save' && revision!=='empty')return update('','save');
  if(action==='save' || action==='confirm-save') {
    if(!usable(G.save))return update('当前进度不完整，未写入存档。');
    try { storage().setItem(key(n),JSON.stringify({savedAt:Date.now(),data:G.save})); }
    catch { return update('保存失败，请检查浏览器的存储权限和剩余空间。'); }
    return update('已保存到存档'+'一二三'[n-1]+'。');
  }
  if(action!=='confirm-load' || !data)return update('暂时无法载入这份存档。');
  if(!saveGame(data))return update('自动存档写入失败，当前进度未更改。');
  G.save=data;
  G.run=createEmptyRun();
  return true;
}
