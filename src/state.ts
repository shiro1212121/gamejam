import { canOffer, foundGold, spiritDie } from './spirits';
import { keyLocks } from './data/keyLocks';
import { readStory } from './data/story';
import { planFloorPickups } from './packing';
import { setStack, stackCount, stackIds, stackKey, stackLimit } from './stacks';
import { BAG, BASE, INITIAL_STASH, EQUIP_SLOTS, ITEM_MAP, UPGRADE_DEFS, itemSize, levelGain } from './config';
import type { DoorCost, EquipSlot, ItemDef, ItemInstance, RunState, SaveData, DiceDef } from './types';
import { GUIDE_IDS, STYLE_IDS } from './types';
import { SAVE_KEY } from './data/keys';
import { CONFIG_SOURCE, activeMap } from './data/load';

let uidCounter = 0;
export function newUid(): string {
  uidCounter += 1;
  return `i${Date.now().toString(36)}${uidCounter.toString(36)}`;
}
export function makeItem(defId: string): ItemInstance {
  return { uid: newUid(), defId };
}
export function defOf(inst: ItemInstance): ItemDef {
  return ITEM_MAP[inst.defId];
}

function defaultSave(): SaveData {
  return {
    version: 19, spiritSeen:false, dummyDefeated:false,
    keyring: {},
    story: readStory(),
    exploredTiles: {},
    observedTiles: {},
    searchFinds: {},
    exhaustedLoot: {},
    openedDoors: {},
    discoveredDoors: {},
    materials: 12,
    stock: {},
    encounters: {},
    upgrades: { bag: 0, health: 0, recovery: 0, rare: 0, technique: 0, search: 0, mana: 0, cooking: 0 },
    unlockedTechniques: [],
    techniques: [],
    stash: INITIAL_STASH.slice(BASE.vaultSlots).map(makeItem),
    vault: INITIAL_STASH.slice(0,BASE.vaultSlots).map(makeItem),
    worn: [],
    unlockedRing: 0,
    introSeen: false,
    guides: [],
    runs: 0,
    wins: 0,
  };
}

/** 配置台切到另一套表，不能让暂时缺少定义的装备被下一次自动保存抹掉。 */
const progressKey=CONFIG_SOURCE==='draft' ? SAVE_KEY+':draft:'+activeMap().id : SAVE_KEY;
let trialKey='';
export function temporaryProgress(){return !!trialKey;}
function incompatible(data:SaveData) {
  const missing=(ids:unknown,defs:object)=>Array.isArray(ids)&&ids.some(id=>typeof id==='string'&&id&&!Object.hasOwn(defs,id));
  return [data.stash,data.vault,data.worn].some(arr=>Array.isArray(arr)&&missing(arr.map(i=>i?.defId),ITEM_MAP))
    ||data.version>=19&&Array.isArray(data.unlockedTechniques)&&data.unlockedTechniques.some(id=>!spiritDie(id));
}

function readProgress():SaveData | null {
  const raw=localStorage.getItem(progressKey) ?? (progressKey!==SAVE_KEY ? localStorage.getItem(SAVE_KEY) : null);
  if(!raw)return null;
  const saved=JSON.parse(raw) as SaveData;
  if(!saved||!incompatible(saved))return saved;
  trialKey=`${SAVE_KEY}:trial:${CONFIG_SOURCE}:${activeMap().id}`;
  try {
    const cached=sessionStorage.getItem(trialKey);
    if(cached)return JSON.parse(cached) as SaveData;
  } catch { /* 即使禁用了会话存储，也只试玩内存副本。 */ }
  return saved;
}

/** v15 及以前的强身练剑折入两项。撤销件数升级，按旧版 10/17/24/31 的实付价退款。 */
function migrateEquipment(data:SaveData):SaveData {
  if(!data || !data.upgrades)return data;
  // 旧档只存了出门清单，没有真正穿在身上的物品。不要把试穿预览当成穿戴记录。
  if(data.version===16)return {...data,version:17,worn:[],upgrades:{...data.upgrades,cooking:0}};
  if(!(data.version<=15))return data;
  const old=data.upgrades as SaveData['upgrades'] & {vault?:number};
  const levels=old.vault ?? 0;
  if(!Number.isSafeInteger(levels)||levels<0||levels>4)return data;
  const refund=levels*10+7*levels*(levels-1)/2;
  return {...data,version:17,worn:[],materials:(data.materials??12)+refund,upgrades:{
    bag:old.bag,health:old.rare,recovery:0,rare:old.rare,technique:old.technique,search:0,mana:0,cooking:0,
  }};
}

/** 保留实付的槽位数。v16/17 退还旧首槽的费用，v18 已处理过退款。 */
export function migrateTraining(previous:SaveData):SaveData {
  const s=migrateLegacyTraining(previous);
  if(!s?.upgrades||s.version!==18)return s;
  // 玩家保留旧槽位。已领悟的敌方招式不能充当已献祭的装备。
  return {...s,version:19,techniques:[],unlockedTechniques:[],dummyDefeated:false,
    spiritSeen:s.upgrades.technique>0||[s.vault,s.worn,s.stash].some(list=>Array.isArray(list)&&list.some(i=>canOffer(ITEM_MAP[i?.defId])))};
}
function migrateLegacyTraining(previous:SaveData):SaveData {
  let data=migrateEquipment(previous);
  // 自动存档和床边存档都可能早于新手引导。保留已读项，不推测玩家是否搜过箱子。
  if(data?.upgrades){
    const seen=data.guides;
    data={...data,guides:GUIDE_IDS.filter(id=>Array.isArray(seen)&&seen.includes(id))};
  }
  // 调息沿用 v18 格式。手动档先做严格校验，须在校验前补全旧档缺失的这一项。
  if(data?.upgrades && !Object.hasOwn(data.upgrades,'recovery')){
    data={...data,upgrades:{...data.upgrades,recovery:0}};
  }
  if(!data?.upgrades||data.version!==17||!Array.isArray(data.techniques))return data;
  const paid=previous.version>=16&&data.upgrades.technique>0;
  const unlockedTechniques=[...new Set(data.techniques)];
  const upgrades={...data.upgrades};
  if(unlockedTechniques.length)upgrades.technique=Math.max(1,upgrades.technique);
  return {...data,version:18,unlockedTechniques,upgrades,
    materials:paid?data.materials+12:data.materials,
    stock:paid?{...data.stock,1:(data.stock?.[1]||0)+1}:data.stock};
}

function loadSave(): SaveData {
  try {
    const parsed=migrateTraining(readProgress()) as (SaveData & {quizDone?:boolean}) | null;
    if (!parsed) return defaultSave();
    // 在家按实物逐件保存，进图前重新合堆和摆放。
    const cleanItems = (arr: unknown): ItemInstance[] =>
      Array.isArray(arr)
        ? arr.filter(i => i && ITEM_MAP[(i as ItemInstance).defId])
          .map(i => ({ uid: (i as ItemInstance).uid, defId: (i as ItemInstance).defId })) as ItemInstance[]
        : [];
    const base = defaultSave();
    // 见闻只记录实际选择过的集数。保留暂时没启用的地图内容。
    const encounters = Object.fromEntries(Object.entries(parsed.encounters || {}).filter(([id,e]) =>
      id && e && Number.isSafeInteger(e.count) && e.count > 0 && Number.isSafeInteger(e.choice) && e.choice >= 0));
    const stock = Object.fromEntries(Object.entries(parsed.stock || {}).filter(([grade,n]) =>
      /^[1-4]$/.test(grade) && Number.isSafeInteger(n) && n >= 0));
    const knownArts=Array.isArray(parsed.unlockedTechniques)?[...new Set(parsed.unlockedTechniques
      .filter(id=>typeof id==='string'&&!!spiritDie(id)))]:[];
    const save:SaveData={
      ...base,
      spiritSeen:parsed.spiritSeen===true,dummyDefeated:parsed.dummyDefeated===true,
      keyring:Object.fromEntries(Object.entries(parsed.keyring||{}).filter(([,v])=>Array.isArray(v))
        .map(([id,v])=>[id,[...new Set(v.filter(k=>typeof k==='string'&&k))]])),
      introSeen: parsed.introSeen ?? (parsed.quizDone===true || parsed.runs>0),
      guides: parsed.guides??[],
      materials: parsed.materials ?? base.materials,
      unlockedRing: parsed.unlockedRing ?? 0,
      runs: parsed.runs ?? 0, wins: parsed.wins ?? 0,
      story: readStory(parsed.story),
      stock, encounters,
      // 旧存档只记得经过了哪里，不能据此推测已搜出哪些装备。
      searchFinds: Object.fromEntries(Object.entries(parsed.searchFinds || {})
        .filter(([,ids])=>Array.isArray(ids))
        .map(([key,ids])=>[key,[...new Set(ids.filter(id=>typeof id==='string' && id))]])),
      focus: STYLE_IDS.includes(parsed.focus) ? parsed.focus : undefined,
      revisit: typeof parsed.revisit === 'string' ? parsed.revisit : undefined,
      // 已献祭原款与器灵槽分开保存。
      unlockedTechniques:knownArts,
      techniques:Array.isArray(parsed.techniques)?[...new Set(parsed.techniques.filter(id=>knownArts.includes(id)))]:[],
      // v5 新增：跨局已探索记录。旧存档没有这个字段，或字段被写坏，都要回到空对象
      exploredTiles: (() => {
        const src = parsed.exploredTiles;
        if (!src || typeof src !== 'object' || Array.isArray(src)) return {} as Record<string, string[]>;
        const out: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(src)) {
          if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string') as string[];
        }
        return out;
      })(),
      // v10 新增：跨局已观察记录。旧存档没有这个字段，或字段被写坏，都要回到空对象
      observedTiles: (() => {
        const src = parsed.observedTiles;
        if (!src || typeof src !== 'object' || Array.isArray(src)) return {} as Record<string, string[]>;
        const out: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(src)) {
          if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string') as string[];
        }
        return out;
      })(),
      // v7 新增：不刷新库的跨局耗尽记录（地图 id → "格子id#配置序号"）
      exhaustedLoot: (() => {
        const src = parsed.exhaustedLoot;
        if (!src || typeof src !== 'object' || Array.isArray(src)) return {} as Record<string, string[]>;
        const out: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(src)) {
          if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string') as string[];
        }
        return out;
      })(),
      // v8 新增：已开启门的跨局记录（地图 id → 门的稳定 key）。旧存档没有则回到空对象
      openedDoors: (() => {
        const src = parsed.openedDoors;
        if (!src || typeof src !== 'object' || Array.isArray(src)) return {} as Record<string, string[]>;
        const out: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(src)) {
          if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string') as string[];
        }
        return out;
      })(),
      // v9 新增：已通过搜集发现的暗门（地图 id → 门的稳定 key）。旧存档没有则回到空对象
      discoveredDoors: (() => {
        const src = parsed.discoveredDoors;
        if (!src || typeof src !== 'object' || Array.isArray(src)) return {} as Record<string, string[]>;
        const out: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(src)) {
          if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string') as string[];
        }
        return out;
      })(),
      upgrades: Object.fromEntries(UPGRADE_DEFS.map(u=>{
        const n=parsed.upgrades?.[u.key];
        return [u.key,Number.isSafeInteger(n)?Math.max(0,Math.min(u.max,n)):0];
      })) as SaveData['upgrades'],
      stash: cleanItems(parsed.stash),
      vault: cleanItems(parsed.vault),
      worn: [],
    };
    if(knownArts.length)save.upgrades.technique=Math.max(1,save.upgrades.technique);
    save.techniques=save.techniques.slice(0,techniqueSlots(save));
    const known=new Set([...save.vault,...save.stash].map(i=>i.uid));
    for(const it of cleanItems(parsed.worn)){
      if(known.has(it.uid))continue;
      known.add(it.uid);
      const d=defOf(it);
      if(d.kind==='equipment'&&EQUIP_SLOTS.includes(d.slot)&&!save.worn.some(x=>defOf(x).slot===d.slot))save.worn.push(it);
      else save.vault.push(it);
    }
    save.spiritSeen=foundGold(save);
    restoreKeyring(save);
    return save;
  } catch {
    return defaultSave();
  }
}

// 结算和装包都先更新内存。存储写入失败时只重试存盘，不能再执行一次交易。
let pendingSave=false;
let saveNotice:((pending:boolean)=>void)|undefined;
export function watchSaveStatus(notify:(pending:boolean)=>void){
  saveNotice=notify;
  notify(pendingSave);
}

export function saveGame(data:SaveData=G.save):boolean {
  try {
    // 途中自动保存足迹、主线和钥匙时，不能把刷新当成死亡，也不能提前带回新战利品。
    const prior=data===G.save&&G.run.active&&G.run.hp>0&&G.run.departure;
    const json=JSON.stringify(prior?{...data,worn:prior.worn,vault:prior.vault.concat(data.vault)}:data);
    if(trialKey)sessionStorage.setItem(trialKey,json);
    else localStorage.setItem(progressKey,json);
  } catch {
    // 读手动档会先试写候选数据，失败时保留当前进度，由床边面板单独提示。
    if(data===G.save){
      pendingSave=true;
      saveNotice?.(true);
    }
    return false;
  }
  if(pendingSave){
    pendingSave=false;
    saveNotice?.(false);
  }
  return true;
}

export function emptyEquipped(): Record<EquipSlot, ItemInstance | null> {
  return { weapon: null, armor: null, shoes: null, trinket: null, backpack: null };
}

export function createEmptyRun(): RunState {
  return {
    active: false, mapId: '', doors: [], board: [], cur: 0, prev: 0,
    hp: 0, maxHp: 0, mana: BASE.manaMax, maxMana: BASE.manaMax,
    ring: 0, maxRing: 0,
    bag: [], broughtUids: [], equipped: emptyEquipped(),
    techniques: [], log: [], step: 0, pendingMp: 0, lastRoll: null,
  };
}

export const G: { save: SaveData; run: RunState } = {
  save: loadSave(),
  run: createEmptyRun(),
};

// ---------------------------------------------------------------- 派生数值
export function homeUnlocked(page:'meals'|'build') {
  return page==='meals'?G.save.upgrades.cooking>0:G.save.upgrades.technique>0;
}
/** 未解锁时配置中的额外槽位也不生效。 */
export function techniqueSlots(s:SaveData=G.save):number {
  return s.upgrades.technique>0?(BASE.techniqueSlots||0)+s.upgrades.technique:0;
}

export function equippedTechniqueIds():string[] {
  const s=G.save;
  return s.techniques.filter(id=>s.unlockedTechniques.includes(id)).slice(0,techniqueSlots());
}

/** 背包决定底板，行囊修行始终在当前底板上增加整行。 */
export function trainedBag(pack?:ItemDef,level=G.save.upgrades.bag){
  const base=pack?.bagCols&&pack.bagRows ? {cols:pack.bagCols,rows:pack.bagRows} : BAG;
  return {cols:base.cols,rows:base.rows+level};
}
export function bagSize(worn=equippedInstances()) {
  const item=worn.find(it=>defOf(it).slot==='backpack');
  return trainedBag(item&&defOf(item));
}
export function bagCols(): number {return bagSize().cols;}
export function bagRows(): number {return bagSize().rows;}
export function bagCells(): number { return bagCols() * bagRows(); }
/** 兼容旧调用：现在表示「背包总格数」而非「物品件数上限」 */
export function bagSlots(): number { return bagCells(); }

/** 出发时锁定本趟器灵。阵亡不影响家里的器灵图册。 */
export function activeSpirits():DiceDef[]{
  const list=G.run.active?G.run.techniques:equippedTechniqueIds();
  return [...new Set(list||[])].filter(id=>G.save.unlockedTechniques.includes(id))
    .slice(0,techniqueSlots()).map(spiritDie).filter(Boolean);
}

export function startingHp(lv=G.save.upgrades.health){return BASE.maxHp+levelGain('health',lv);}
export function startingMana(lv=G.save.upgrades.mana){return BASE.manaMax+levelGain('mana',lv);}
export function manaSaveChance(){
  return equippedInstances().reduce((n,it)=>n+(defOf(it).qualityManaSave||0),0);
}

/** 当前穿在身上的装备（不含背包里的） */
export function equippedInstances(): ItemInstance[] {
  if (!G.run.active) return G.save.worn;
  return EQUIP_SLOTS.map(s => G.run.equipped[s]).filter((x): x is ItemInstance => !!x);
}
export function equippedSlotOf(uid: string): EquipSlot | null {
  if (!G.run.active) return null;
  for (const s of EQUIP_SLOTS) if (G.run.equipped[s]?.uid === uid) return s;
  return null;
}

/** 用于强度匹配：装备与基础强度 */
export function playerPower(): number {
  let p = BASE.basePower;
  const pool = G.run.active ? G.run.bag.concat(equippedInstances()) : G.save.stash.concat(G.save.vault,G.save.worn);
  for (const inst of pool) {
    const d = defOf(inst);
    if (d && d.kind === 'equipment') p += d.power || 0;
  }
  return p;
}

export function equipList(): { slot: EquipSlot; inst: ItemInstance | null }[] {
  if (!G.run.active) return [];
  return EQUIP_SLOTS.map(slot => ({ slot, inst: G.run.equipped[slot] || null }));
}

// ---------------------------------------------------------------- 网格背包
/** 已占用格标记（rows × cols） */
function occupancy(bag: ItemInstance[], cols: number, rows: number): boolean[][] {
  const occ = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  for (const inst of bag) {
    const d = defOf(inst);
    if (!d) continue;
    const { w, h } = itemSize(d);
    const x = inst.x ?? 0, y = inst.y ?? 0;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const yy = y + j, xx = x + i;
        if (yy >= 0 && yy < rows && xx >= 0 && xx < cols) occ[yy][xx] = true;
      }
    }
  }
  return occ;
}

/** 行优先找第一个能放下 w×h 的空位 */
function findSpot(w: number, h: number, occ: boolean[][], cols: number, rows: number): { x: number; y: number } | null {
  for (let y = 0; y + h <= rows; y++) {
    for (let x = 0; x + w <= cols; x++) {
      let ok = true;
      for (let j = 0; j < h && ok; j++) {
        for (let i = 0; i < w; i++) {
          if (occ[y + j][x + i]) { ok = false; break; }
        }
      }
      if (ok) return { x, y };
    }
  }
  return null;
}

/** 已占用格数（用于 HUD） */
export function bagUsedCells(bag: ItemInstance[] = G.run.bag): number {
  let n = 0;
  for (const inst of bag) {
    const d = defOf(inst);
    if (d) { const s = itemSize(d); n += s.w * s.h; }
  }
  return n;
}

type BagPoint={x:number;y:number};

function stackAt({x,y}:BagPoint,except?:string){
  return G.run.bag.find(i=>i.uid!==except&&i.x===x&&i.y===y);
}

/** 拖动预览和松手入包共用落点。包内移动只认指定位置，外部拾取允许自动收纳。 */
export function bagSpot(defId:string,prefer?:BagPoint,movingUid?:string,count=1):BagPoint|null{
  const d=ITEM_MAP[defId];
  if(!d)return null;
  const {w,h}=itemSize(d),cols=bagCols(),rows=bagRows();
  if(!w||!h||w>cols||h>rows)return null;
  const bag=G.run.bag;
  const limit=stackLimit(defId);
  if(count>limit)return null;
  if(limit>1){
    const key=stackKey(defId);
    const fits=(it:ItemInstance)=>stackKey(it.defId)===key&&stackCount(it)+count<=limit;
    const target=prefer&&stackAt(prefer,movingUid);
    if(target&&fits(target))return prefer;
    if(!movingUid){
      const open=bag.find(fits);
      if(open)return {x:open.x!,y:open.y!};
    }
  }
  const occ=occupancy(movingUid?bag.filter(i=>i.uid!==movingUid):bag,cols,rows);
  if(prefer){
    const {x,y}=prefer;
    if(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x+w<=cols&&y+h<=rows){
      let empty=true;
      for(let j=y;j<y+h&&empty;j++)for(let i=x;i<x+w;i++)if(occ[j][i]){empty=false;break;}
      if(empty)return {x,y};
    }
  }
  return movingUid?null:findSpot(w,h,occ,cols,rows);
}
export function canFitItem(defId:string){return !!bagSpot(defId);}

/** 自动摆放：成功返回带 x/y 的实例，装不下返回 null */
export function placeInBag(defId: string, uid?: string, prefer?:BagPoint): ItemInstance | null {
  const inst=storeInBag({uid:uid||newUid(),defId},prefer);
  if(!inst)return null;
  if(!G.save.spiritSeen&&canOffer(ITEM_MAP[defId])){
    G.save.spiritSeen=true;
    saveGame();
  }
  if(!uid){
    const unread=G.run.unreadBag??=[];
    if(!unread.includes(inst.uid))unread.push(inst.uid);
  }
  return inst;
}

export const floorKey=(index:number,unit:number)=>index+'#'+unit;
/** 这里只生成用于试排的副本，脚下掉落原有 uid 由实际领取时保留。 */
export function floorPlan(locked=true){
  const t=G.run.board[G.run.cur];
  const wanted=(t?.loot||[]).flatMap((it,index)=>{
    return Array.from({length:Math.max(1,it.count)},(_,i)=>({defId:it.id,uid:floorKey(index,i)}));
  });
  return planFloorPickups(G.run.bag,wanted,bagCols(),bagRows(),locked);
}

export function compactBag(){
  const plan=floorPlan(false);
  G.run.bag=plan.carry;
  return plan;
}

/** 把一件物品丢在当前脚下地块（进入该格的待搜集列表，之后还能再捡回来） */
export function dropInstanceAtFeet(inst: ItemInstance): boolean {
  if (!G.run.active) return false;
  const t = G.run.board[G.run.cur];
  if (!t) return false;
  if(stackLimit(inst.defId)>1){
    // 地面同一行只记同品质。捡回时重新按原款合堆。
    for(const id of stackIds(inst)){
      const row=t.loot.find(e=>e.id===id&&!e.uid&&!e.rollKey);
      if(row)row.count++;
      else t.loot.push({id,count:1,rollKey:''});
    }
  }else t.loot.push({ id: inst.defId, uid:inst.uid, count: 1, rollKey: '' });
  return true;
}

function storeInBag(inst:ItemInstance,prefer?:BagPoint){
  const spot=bagSpot(inst.defId,prefer,undefined,stackCount(inst));
  if(!spot)return null;
  const target=stackAt(spot);
  if(target){
    (target.stack??=[]).push(...stackIds(inst));
    return target;
  }
  Object.assign(inst,spot);
  G.run.bag.push(inst);
  return inst;
}

export function placeInstanceInBag(inst:ItemInstance,prefer?:BagPoint){
  return !!storeInBag(inst,prefer);
}

/** 包内精确移动到空位，或拖到同款上补满。放不下的余件仍在原格。 */
export function reposition(uid:string,prefer:BagPoint){
  const it=G.run.bag.find(i=>i.uid===uid);
  if(!it||!bagSpot(it.defId,prefer,uid))return false;
  const target=stackAt(prefer,uid);
  if(target){
    const ids=stackIds(it),space=stackLimit(target.defId)-stackCount(target);
    (target.stack??=[]).push(...ids.splice(0,space));
    if(ids.length)setStack(it,ids);
    else discardFromBag(uid);
    return true;
  }
  it.x=prefer.x;it.y=prefer.y;
  return true;
}

/** 途中已支付的门费、吃下的食物也从出发记录扣除，避免重新打开游戏退还。 */
function spendDepartureItem(id:string){
  const bag=G.run.departure?.vault;
  if(!bag)return;
  const index=bag.findIndex(it=>it.defId===id);
  if(index!==-1)bag.splice(index,1);
}

/** 同一堆可含不同品质，消耗时按玩家点选的版本核对并仅取一份。 */
export function takeBagUnit(uid:string,defId:string){
  const it=G.run.bag.find(i=>i.uid===uid);
  if(!it||!G.run.active)return false;
  const ids=stackIds(it),index=ids.indexOf(defId);
  if(index<0)return false;
  ids.splice(index,1);
  if(ids.length)setStack(it,ids);
  else discardFromBag(uid);
  spendDepartureItem(defId);
  return true;
}

/** 拆分和部分放下都先取品质较低的实物。 */
function divideStack(it:ItemInstance,count:number){
  if(!Number.isSafeInteger(count)||count<1||count>=stackCount(it))return;
  const ids=stackIds(it).sort((a,b)=>(ITEM_MAP[a].lootLevel||1)-(ITEM_MAP[b].lootLevel||1));
  const part=makeItem(ids[0]);
  setStack(part,ids.splice(0,count));
  return {part,remaining:ids};
}

export function splitBagStack(uid:string,count:number){
  const it=G.run.bag.find(i=>i.uid===uid);
  if(!it||!G.run.active)return false;
  const piece=divideStack(it,count);
  if(!piece)return false;
  const cols=bagCols(),rows=bagRows();
  const spot=findSpot(1,1,occupancy(G.run.bag,cols,rows),cols,rows);
  if(!spot)return false;
  setStack(it,piece.remaining);
  G.run.bag.push({...piece.part,...spot});
  return true;
}

/** 背包缩小时把超出边界的道具丢在当前脚下；返回被丢出的物品列表 */
export function dropOverflowToFeet(): ItemInstance[] {
  const cols = bagCols(), rows = bagRows();
  const dropped: ItemInstance[] = [];
  const keep: ItemInstance[] = [];
  for (const inst of G.run.bag) {
    const d = defOf(inst);
    const s = d ? itemSize(d) : { w: 1, h: 1 };
    const x = inst.x ?? 0, y = inst.y ?? 0;
    if (!d || x < 0 || y < 0 || x + s.w > cols || y + s.h > rows) {
      if (dropInstanceAtFeet(inst)) dropped.push(inst);
      else keep.push(inst);
    } else keep.push(inst);
  }
  G.run.bag = keep;
  return dropped;
}

/** 把背包里的道具穿到装备栏（槽位必须对应）；原来的装备会放回背包，放不下则丢在原地 */
export function equipFromBag(uid: string, slot: EquipSlot): { ok: boolean; dropped: ItemInstance[] } {
  const i = G.run.bag.findIndex(x => x.uid === uid);
  if (i < 0) return { ok: false, dropped: [] };
  const inst = G.run.bag[i];
  const d = defOf(inst);
  if (!d || d.slot !== slot) return { ok: false, dropped: [] };
  G.run.bag.splice(i, 1);
  const old = G.run.equipped[slot];
  const prevPos = { x: inst.x ?? 0, y: inst.y ?? 0 };
  delete inst.x; delete inst.y;
  G.run.equipped[slot] = inst;
  applySearchGear(G.run,d);
  const dropped: ItemInstance[] = [];
  if (old) {
    delete old.x; delete old.y;
    if (!placeInstanceInBag(old, prevPos) && dropInstanceAtFeet(old)) dropped.push(old);
  }
  // 背包道具改变背包尺寸：先处理超出新边界的旧道具
  if (slot === 'backpack') dropped.push(...dropOverflowToFeet());
  return { ok: true, dropped };
}

/** 带着穿戴装备出门和局内穿戴共用同一张每趟领取记录。 */
export function applySearchGear(run:RunState,d:ItemDef){
  const bonusId=stackKey(d.id);
  if(!d.chestRerolls||run.searchGearBonuses?.includes(bonusId))return;
  (run.searchGearBonuses??=[]).push(bonusId);
  run.searchRetries=(run.searchRetries||0)+d.chestRerolls;
  addLog(`${d.name} · 本趟翻找 +${d.chestRerolls} 次`,'good');
}

/** 卸下装备栏里的道具：放回背包（toGround = 直接丢在脚下）；放不下或背包变小超出边界也丢在原地 */
export function unequipSlot(slot: EquipSlot, toGround = false, prefer?: {x:number;y:number}): { ok: boolean; dropped: ItemInstance[] } {
  const inst = G.run.equipped[slot];
  if (!inst) return { ok: false, dropped: [] };
  G.run.equipped[slot] = null;
  const dropped: ItemInstance[] = [];
  if (slot === 'backpack') dropped.push(...dropOverflowToFeet());
  if (toGround) {
    if (dropInstanceAtFeet(inst)) dropped.push(inst);
  } else if (!placeInstanceInBag(inst,prefer) && dropInstanceAtFeet(inst)) dropped.push(inst);
  return { ok: true, dropped };
}

/** 把背包里的物品丢在当前脚下（仍可从本格搜集回来） */
export function dropFromBag(uid: string,count?:number): ItemInstance | null {
  const i = G.run.bag.findIndex(x => x.uid === uid);
  if (i < 0) return null;
  const inst = G.run.bag[i];
  if(count!==undefined&&count!==stackCount(inst)){
    const piece=divideStack(inst,count);
    if(!piece||!dropInstanceAtFeet(piece.part))return null;
    setStack(inst,piece.remaining);
    return piece.part;
  }
  if (!dropInstanceAtFeet(inst)) return null;
  G.run.bag.splice(i, 1);
  return inst;
}

/** 丢弃一件物品，并清掉对应装备槽 */
export function discardFromBag(uid: string): void {
  const i = G.run.bag.findIndex(x => x.uid === uid);
  if (i < 0) return;
  G.run.bag.splice(i, 1);
}

export function addLog(text: string, cls?: string): void {
  if (!G.run.active) return;
  G.run.log.unshift({ text, cls });
  if (G.run.log.length > 60) G.run.log.length = 60;
}

// ---------------------------------------------------------------- 已探索 / 开门材料
/** 已探索是跨局的：本场或以往探索曾经到过的格子，都要记进存档 */
export function exploredIds(mapId: string): string[] {
  return G.save.exploredTiles[mapId] || [];
}
export function isExploredBefore(mapId: string, defId: string): boolean {
  return exploredIds(mapId).includes(defId);
}
/** 踏入一格就落盘一次（存档只写 localStorage，成本很低） */
export function markExplored(mapId: string, defId: string): void {
  const list = G.save.exploredTiles[mapId] || (G.save.exploredTiles[mapId] = []);
  if (!list.includes(defId)) { list.push(defId); saveGame(); }
}

/** 已观察也是跨局的：看到过（哪怕还没踏进去）的格子记进存档，下局继续显示为「? 未知」 */
export function observedIds(mapId: string): string[] {
  return G.save.observedTiles[mapId] || [];
}
export function markObserved(mapId: string, defId: string): void {
  const list = G.save.observedTiles[mapId] || (G.save.observedTiles[mapId] = []);
  if (!list.includes(defId)) { list.push(defId); saveGame(); }
}

/** 某张地图上「已经刷出过、之后跨局都不再刷」的搜集配置 key */
export function exhaustedLootKeys(mapId: string): string[] {
  return G.save.exhaustedLoot[mapId] || [];
}
/** refresh=false 的库一旦刷出过就永久耗尽，立刻落盘 */
export function markLootExhausted(mapId: string, key: string): void {
  if (!key) return;
  const list = G.save.exhaustedLoot[mapId] || (G.save.exhaustedLoot[mapId] = []);
  if (!list.includes(key)) { list.push(key); saveGame(); }
}

/** 某张地图上已经开启过的门 key 列表（门 key = `<host 配置id>><to 配置id>`，跨局稳定） */
export function openedDoorKeys(mapId: string): string[] {
  return G.save.openedDoors[mapId] || [];
}
/** 门一旦打开就跨局永久开启，立刻落盘 */
export function markDoorOpened(mapId: string, key: string): void {
  if (!key) return;
  const list = G.save.openedDoors[mapId] || (G.save.openedDoors[mapId] = []);
  if (!list.includes(key)) { list.push(key); saveGame(); }
}

/** 某张地图上已经通过搜集发现的暗门 key 列表 */
export function discoveredDoorKeys(mapId: string): string[] {
  return G.save.discoveredDoors[mapId] || [];
}
/** 暗门一旦被搜集发现就跨局永久记住，立刻落盘 */
export function markDoorDiscovered(mapId: string, key: string): void {
  if (!key) return;
  const list = G.save.discoveredDoors[mapId] || (G.save.discoveredDoors[mapId] = []);
  if (!list.includes(key)) { list.push(key); saveGame(); }
}

/** 旧档已经开过的门也有记录。兼容曾被装进仓库、随身背包的钥匙实例。 */
export function restoreKeyring(save:SaveData) {
  const m=activeMap(),locks=keyLocks(m);
  if(!locks.length)return;
  const keys=new Set(save.keyring[m.id]||[]);
  for(const lock of locks)if(save.openedDoors[m.id]?.includes(lock.door))keys.add(lock.id);
  for(const slot of ['stash','vault'] as const)save[slot]=save[slot].filter(item=>{
    const id=ITEM_MAP[item.defId]?.baseId||item.defId;
    if(!locks.some(l=>l.id===id))return true;
    keys.add(id);return false;
  });
  if(keys.size)save.keyring[m.id]=[...keys];
}
export const mapLocks=keyLocks(activeMap());
export const lockFor=(id:string)=>mapLocks.find(l=>l.id===id);
/** 巡逻队按原型和敌人双重匹配。无巡逻配置的地图仍按固定落点识别。 */
export function keyGuard(id:string){
  const source=lockFor(id)?.guard;
  if(!source||!G.run.active)return;
  return G.run.board.find(t=>t.kind==='enemy'&&t.refId===source.refId&&
    (source.patrolRoutes?t.patrolSource:t.defId)===source.id);
}
export function hasKey(id:string) {
  const lock=lockFor(id),m=activeMap().id;
  return !!lock&&(!!G.save.keyring[m]?.includes(id)||openedDoorKeys(m).includes(lock.door));
}
/** 只在对应精英的胜利结算时调用，立即保存，完全不占用行囊。 */
export function receiveKey(id:string){
  const {run:r,save:s}=G,lock=lockFor(id),t=r.board[r.cur];
  if(!r.active||!lock||!t?.cleared||t.bypassed||keyGuard(id)!==t||hasKey(id))return false;
  (s.keyring[r.mapId]??=[]).push(id);
  saveGame();
  return true;
}

export function hasDoorCost(cost: DoorCost[]): boolean {
  // 一扇门可配多行同款材料，先合计，不能重复使用同一堆里的份数。
  const required=new Map<string,number>();
  for(const c of cost){
    if(!Number.isSafeInteger(c.count)||c.count<1)return false;
    required.set(c.id,(required.get(c.id)||0)+c.count);
  }
  return [...required].every(([id,n])=>lockFor(id)?n===1&&hasKey(id):
    G.run.bag.reduce((sum,i)=>sum+(stackKey(i.defId)===id?stackCount(i):0),0)>=n);
}
/** 真正扣掉材料；调用前必须先 hasDoorCost() */
export function consumeDoorCost(cost: DoorCost[]): void {
  for (const c of cost) {
    if(lockFor(c.id))continue;
    let n = c.count;
    for (let i = G.run.bag.length - 1; i >= 0 && n > 0; i--) {
      const item = G.run.bag[i];
      if(stackKey(item.defId)!==c.id)continue;
      const take=Math.min(stackCount(item),n);
      for(const id of stackIds(item).slice(0,take))spendDepartureItem(id);
      if(take===stackCount(item))G.run.bag.splice(i,1);
      else setStack(item,stackIds(item).slice(take));
      n-=take;
    }
  }
}
