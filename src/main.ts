import './style.css';
import { hpAfterRetreat } from './combatCosts';
import { storySignal, noticeLock, finishStory, setTable, takeLid, storyMap } from './story';
import { cookFood, eatFood, packFood } from './food';
import { settleInventory, carriedHaul, storeCarry } from './haul';
import { collectionGains, rememberGear } from './collection';
import { canPackMore, changeHomeGear, departurePlan, launchInventory, vaultExchange } from './equipment';
import { play } from './presentation/audio';
import {
  BASE, BOARD, ENEMY_MAP, ITEM_MAP, RINGS, SLOT_LABEL, STYLE_MAP, fleeCostOf,
} from './config';
import {
  G, createEmptyRun, hasKey, lockFor, receiveKey, reposition, addLog, bagCols, bagRows, manaSaveChance, compactBag, consumeDoorCost, defOf,
  splitBagStack, floorKey, floorPlan, placeInstanceInBag,
  dropFromBag, equipFromBag, equippedSlotOf, hasDoorCost, makeItem, markDoorDiscovered, markDoorOpened,
  markExplored, placeInBag, saveGame, techniqueSlots, unequipSlot, homeUnlocked,
} from './state';
import {
  blockedOptions, canRollMove, combatDicePool, curTile, doorByKey, doorCostLabel, entryCost, instantiateBoard, linkBlocked, locationLabel,
  moveOptions, observeAround, pendingDiscoverDoor, ringName, rollResource, searchTarget,
} from './board';
import { bookedEvent, canBook, checkDice, costProblem, encounterAt, eventPlaceLabel, rememberChoice, nextChapter } from './encounters';
import { ChestRoll, SearchRoll } from './chestRoll';
import { chestTiers } from './data/chestRules';
import { chestSummary, openTileChest, takePool, victoryDrops } from './loot';
import { leads,roadHint } from './landmarks';
import { payUpgrade, recoveryOnClaim, stockSummary } from './progression';
import { awardChallenge, startChallenge } from './dummy';
import { offerPlan, spiritDie } from './spirits';
import { startCombat, prepareCombatRoll, rerollCombat, rollTurn, tradeBridgeTicket } from './combat';
import { guardSummary } from './defense';
import {
  consumeClickSuppressed, focusPlayer, initRender, pickDoor, pickMoveByDir, pickMoveTarget,
  resizeAll, screenToWorld, startRenderLoop, view, walk, isTraveling, finishTravel, openChest, launchIntoMap,
} from './render';
import * as UI from './ui';
import { showTitle } from './ui/title';
import { warmArt } from './art/images';
import type {
  BoardLootItem, BoardTile, CombatState, DeathCause, EquipSlot, EventDef, FleeCheckState, RunState,
} from './types';

let combat: CombatState | null = null;
let currentEvent: EventDef | null = null;
let bossUnlockThisRun = 0;
let fleeCheck: FleeCheckState | null = null;

const modalOpen = () => document.getElementById('modal-root')!.innerHTML.length > 0;

// ---------------------------------------------------------------- 局内辅助
function restoreMana(n: number): number {
  const before = G.run.mana;
  G.run.mana = Math.min(G.run.maxMana, G.run.mana + n);
  return G.run.mana - before;
}

/** 放不下的战利品留在原地，随时可以免费拾回。 */
function placeOrDrop(id: string): boolean {
  if (placeInBag(id)) return true;
  const d = ITEM_MAP[id];
  const t = curTile();
  t.loot.push({ id, count: 1, rollKey: '' });
  addLog(`${d ? d.name : '战利品'} 放不下，留在了这一格，回来还能捡。`, 'bad');
  return false;
}

/** 开箱只结算新抽到的物品。整理后免费拾取时按脚下实物的网格方案入包。 */
function collectReadyLoot(t:BoardTile,drawn?:BoardLootItem[]) {
  const retry=!drawn,input=drawn??t.loot;
  const got:string[]=[],remaining:BoardLootItem[]=retry?[]:[...t.loot];
  const newLeft:{id:string;count:number}[]=[];
  const slots=retry?new Map(floorPlan().packed.map(i=>[i.uid,i])):null;
  const hadChest=input.some(i=>i.rollKey);
  let blocked = 0;
  for (const [index,entry] of input.entries()) {
    const d = ITEM_MAP[entry.id];
    if (!d) continue;
    if (!retry) rememberGear(t.defId,entry.id,'搜集');
    let left = Math.max(1, Math.floor(entry.count));
    while (left > 0) {
      const spot=slots?.get(floorKey(index,Math.max(1,entry.count)-left));
      if((slots&&!spot)||!placeInBag(entry.id,entry.uid,spot&&{x:spot.x,y:spot.y})) { blocked+=left; break; }
      got.push(entry.id); t.found.push(entry.id); left -= 1;
    }
    if (left > 0) {
      if(!retry)newLeft.push({id:entry.id,count:left});
      remaining.push({ ...entry, count: left });
      addLog(`${d.name} ×${left} 放不下，留在了这一格。整理背包或丢几件再捡。`, 'bad');
    }
  }
  t.loot = remaining;
  if(hadChest)checkRecovered(t);
  return { got, blocked, newLeft };
}
function checkRecovered(t:BoardTile){
  if(!t.recovered&&!t.loot.some(i=>i.rollKey)&&leads().some(x=>x.target===t)){
    t.recovered=true;
    addLog(`在${t.label||'岔路尽头'}搜齐了箱中物品。记得撤离带回。`,'key');
  }
}

/** 只接受当前格仍存在的同一条实物记录。先试放，成功后才从地上减一。 */
function pickGround(entry:BoardLootItem,spot?:{x:number;y:number}){
  if(!G.run.active||!UI.bagIsOpen()||!entry||isTraveling()||UI.isRolling())return;
  const t=curTile(),index=t.loot.indexOf(entry),d=ITEM_MAP[entry.id];
  if(index<0||!d||entry.count<1||lockFor(entry.id))return;
  const inst=entry.uid?{uid:entry.uid,defId:entry.id}:makeItem(entry.id);
  if(!placeInstanceInBag(inst,spot)){UI.toast('行囊放不下 · 先整理或腾出空间');return;}
  if(--entry.count===0)t.loot.splice(index,1);
  t.found.push(entry.id);
  if(entry.rollKey)checkRecovered(t);
  addLog('捡起了'+d.name+'。','good');
  play('select');UI.refresh();UI.toast('捡起了'+d.name);
}

interface GrantResult {
  /** 所有到手的东西（含食物），用于 tips */
  gained: string[];
  /** 实际装进背包的件数 */
  gear: number;
  /** 装不下、留在原地的物品 */
  left: string[];
}

/** 一次性发放战利品。装不下的留在原地，待界面切换完成后统一提示。 */
function grantLoot(ids: string[]): GrantResult {
  const gained: string[] = [], left: string[] = [];
  let gear = 0;
  for (const id of ids) {
    const d = ITEM_MAP[id];
    if (!d) continue;
    if(lockFor(id)){
      if(receiveKey(id))gained.push(id);
      continue;
    }
    if (placeOrDrop(id)) { gear += 1; gained.push(id); }
    else left.push(id);
  }
  return { gained, gear, left };
}

function showGrant(loot:GrantResult){
  if(loot.left.length)openReplaceBag(loot.left.length);
  if(loot.gained.length)UI.showAfterStory(loot.gained);
}

/** 装不下时自动打开背包，提示替换 / 整理 */
function openReplaceBag(count: number): void {
  UI.showBag();
  UI.toast(`背包放不下 ${count} 件 · 整理或丢弃后再捡`);
}

/**
 * 消耗灵力。灵力已经为 0 时，这次行动改为掉血 —— 直到死亡。
 * 装备的省灵力概率相加，一次行动只判定一次。
 */
function spendMana(cost: number): { starved: boolean; dead: boolean } {
  const r = G.run;
  if (!r.active) return { starved: false, dead: false };
  if (cost===0 && r.mana>0) return { starved:false,dead:false };
  const saveChance=manaSaveChance();
  if (saveChance>0 && Math.random()*100 < saveChance) {
    addLog('这一手省下了灵力。', 'good');
    return { starved: false, dead: false };
  }
  const wasEmpty = r.mana <= 0;
  if (r.mana >= cost) r.mana -= cost;
  else r.mana = 0;

  if (wasEmpty) {
    r.hp = Math.max(0, r.hp - BASE.manaStarveDamage);
    addLog(`灵力枯竭，硬撑着行动，失去 ${BASE.manaStarveDamage} 点生命。`, 'bad');
    UI.toast(`灵力耗尽 · -${BASE.manaStarveDamage} HP`);
    if (r.hp <= 0) return { starved: true, dead: true };
    return { starved: true, dead: false };
  }
  if (r.mana === 0) addLog('灵力见底了。下一次行动就要开始掉血。', 'bad');
  return { starved: false, dead: false };
}

function checkStarveDeath(res: { dead: boolean }): boolean {
  if (!res.dead) return false;
  finishRun('dead', 'starve');
  return true;
}

function canAct(): boolean {
  return G.run.active && !modalOpen() && !combat && !currentEvent && !fleeCheck && !UI.isRolling() && !isTraveling();
}

// ---------------------------------------------------------------- 移动
/**
 * 严格两步，不再有一步到位：
 *   ① 点「移动」按钮 → 播放掷骰动画 → 定格后得到「已投出 N 点移动力」
 *   ② 玩家再选一个方向（直接点地块 / 数字键 / 方向键）才真正移动
 * 单路也不自动走 —— 「再决定往哪个地块移动」这一步必须存在。
 */
function doMoveRoll(): void {
  if (!canAct()) return;
  if (!canRollMove()) { UI.toast('移动力足够，点相连的地块继续走'); return; }
  const r = G.run;

  const { views, total, icons } = rollResource('move');
  const note = `= ${icons} 个 ➜ 图标 + ${BASE.moveRollBase}`;

  UI.playDiceRoll({
    type: 'move', views, total, label: icons?'移动力':'基础移动力',
    supplement: r.pendingMp>0 && r.lastMoveRollStep===r.step && r.lastRoll?.type==='move',
    onDone: () => {
      if (!r.active || G.run!==r) return;
      UI.clearToast();
      r.pendingMp += total;
      r.lastMoveRollStep = r.step;
      r.lastRoll = { type: 'move', dice: views, total, note };
      addLog(`移动力 +${total}，现有 ${r.pendingMp} 点。`);
      if (checkStarveDeath(spendMana(BASE.manaCostMove))) { UI.refresh(); return; }
      // 被门挡住的方向仍然可以选（选中会弹门提示），所以只有「连被挡方向都没有」才算无路可走
      if (moveOptions().length === 0 && blockedOptions().length === 0) {
        addLog('前面没有路了。', 'bad');
      } else if (blockedOptions().length) {
        addLog('前面有门挡着：选那个方向能看到门上的提示，也可以点门标记开门。');
      }
      UI.refresh();
    },
  });
  UI.refresh();   // 锁按钮 + 大圆按钮开始摇动
}

function stepTo(id: number): void {
  const r = G.run;
  if (!canAct() || r.pendingMp<=0) return;
  const from = curTile();
  if (!from.links.includes(id)) return;
  if (linkBlocked(from.id, id)) {
    // 「尝试通过」= 投过移动骰后选了这个被门挡住的方向：
    // 门上配了提示就弹窗（文案由配置决定），没配就只给一条短提示。
    const b = blockedOptions().find(o => o.id === id);
    if (b?.door.message) {
      noticeLock(b.door.key);
      UI.showDoorMessage(b.door);
      addLog(`被${b.door.kind === 'secret' ? '暗门' : '门'}挡住了去路。`, 'bad');
    } else {
      UI.toast(`这扇门还没开 · 需要 ${doorCostLabel(b?.door.cost || [])}`);
      addLog('前面的门还没开，先开门再走。', 'bad');
    }
    return;
  }
  const to = r.board[id];
  const cost = entryCost(to);

  if (to.ring > r.maxRing) {
    UI.toast(`${RINGS[to.ring].name} 尚未开启 · 先击败本区的关主`);
    addLog(`关主挡住了去往${ringName(to.ring)}的路。`, 'bad');
    UI.refresh();
    return;
  }

  if (r.pendingMp < cost) {
    UI.showMoveShortage(cost - r.pendingMp);
    return;
  }

  r.pendingMp -= cost;
  // 脚落地才一起更新位置、足迹、视野和操作栏，赶路途中不提前亮出搜集或撤离按钮。
  walk(from,to,()=>{
    if(!r.active||G.run!==r)return;
    r.prev=from.id;r.cur=id;r.step++;r.ring=to.ring;
    if(!to.explored)(r.firstSteps||=[]).push(to.defId);
    to.explored=true;to.visited=true;
    markExplored(r.mapId,to.defId);
    observeAround(to);
    addLog(to.label?`抵达${to.label}。${to.sign||''}`:
      `移动到（列 ${to.col} · 行 ${to.row}，${ringName(to.ring).split(' · ')[0]}），看清了附近的路。`);
    focusPlayer();play('step');onEnter();
  });
  UI.refresh();
}

function onEnter(): void {
  const t = curTile();
  const hint=roadHint();
  if(hint&&hint!==t.sign)addLog(hint,'key');
  UI.refresh();

  if (t.cleared) {
    storySignal('arrive');
    UI.refresh();
    if (t.kind === 'extract') UI.toast('撤离点就在脚下');
    return;
  }

  switch (t.kind) {
    case 'enemy':
    case 'ghost':
    case 'gate':
      // 首次遇见必定触发战斗；撤退过之后再遇见，可以投移动骰试着绕开（Boss 门除外）
      if (t.fled && t.kind !== 'gate' && !t.bypassed) { openFleeCheck(t); break; }
      combat = startCombat(t);
      addLog(`遭遇 ${combat.enemyName}。`, combat.isBoss ? 'key' : 'bad');
      UI.showCombat(combat);
      break;
    case 'event':
      currentEvent = encounterAt(t) || null;
      if(currentEvent)UI.showEvent(currentEvent);
      else { t.cleared=true; addLog('这里的故事今天已经听过了。'); }
      break;
    case 'extract':
      addLog('你站在撤离点上。可以走了，也可以再往深处走。', 'key');
      if(!hint)UI.toast('撤离点 · 点下方撤离，或按 E');
      break;
    default:
      break;
  }
  storySignal('arrive');
  UI.refresh();
}

// ---------------------------------------------------------------- 绕开判定
function fleeLabel(): string {
  const t = curTile();
  return t.kind === 'ghost' ? '那位旅人' : ENEMY_MAP[t.refId]?.name || '这里的敌人';
}

function openFleeCheck(t: BoardTile): void {
  fleeCheck = { need: fleeCostOf(t.tier), roll: [], total: 0, success: false, resolved: false };
  addLog(`又走到了${fleeLabel()}面前。可以投移动骰绕开（需 ${fleeCheck.need} 点）。`, 'key');
  UI.showFleeCheck(fleeCheck, fleeLabel());
}

function doFleeRoll(): void {
  const check=fleeCheck;
  if (!check || check.resolved || UI.isRolling()) return;
  const { views, total, icons } = rollResource('move');
  UI.playDiceRoll({type:'flee',views,total,label:'绕行移动力',onDone:()=>{
    if(fleeCheck!==check || !G.run.active)return;
    check.roll=views;
    check.total=total;
    check.resolved=true;
    check.success=total>=check.need;
    addLog(`投移动骰绕开：${icons} 个移动面 → ${total} 点 / 需 ${check.need} 点，${check.success?'成功':'失败'}。`,
      check.success?'good':'bad');
    if (checkStarveDeath(spendMana(BASE.manaCostMove))) { UI.refresh(); return; }
    UI.showFleeCheck(check,fleeLabel());
    UI.refresh();
  }});
  UI.refresh();
}

function doFleeFight(): void {
  if (!fleeCheck || fleeCheck.success || UI.isRolling())return;
  fleeCheck = null;
  UI.closeModal();
  combat = startCombat(curTile());
  addLog(`绕不开，只能迎战 ${combat.enemyName}。`, 'bad');
  UI.showCombat(combat);
  UI.refresh();
}

function doFleeContinue(): void {
  if (!fleeCheck?.resolved || !fleeCheck.success || UI.isRolling())return;
  const t = curTile();
  t.cleared = true;
  t.bypassed = true;
  fleeCheck = null;
  UI.closeModal();
  storySignal('pass');
  storySignal('arrive');
  addLog('你顺着小路绕了过去。它还在那里，但不再拦你。', 'good');
  UI.refresh();
}

// ---------------------------------------------------------------- 搜集
function doSearch(): void {
  if (!canAct()) return;
  const r=G.run,t=curTile(),target=searchTarget(t);
  if (!target) {
    if (t.loot.length) { UI.showBag(); return; }
    UI.toast(t.found.length ? '这一格已经搜空了' : '这一格没有可以搜的东西');
    return;
  }
  UI.clearToast();
  focusPlayer();
  if(target==='door'){
    // 暗门在本格搜空之后独立判定，仍然使用原有的眼力、基础值和累计进度。
    const d=pendingDiscoverDoor(t.id)!;
    const session=new SearchRoll();
    UI.playDiceRoll({type:'search',views:session.views,total:session.total,label:'探查进度',
      check:{session,need:d.searchNeed-d.discoverProgress},onDone:()=>{
      if (!r.active||G.run!==r) return;
      const {views,total,hits,used}=session;
      r.lastRoll={type:'search',dice:views,total,found:[],rerolls:used,
        note:`= ${hits} 个 ⌕ 图标 + ${BASE.searchRollBase}`};
      d.discoverProgress+=total;
      if(d.discoverProgress>=d.searchNeed){
        d.discovered=true;
        markDoorDiscovered(r.mapId,d.key);
        const other=r.board[d.toId],where=locationLabel(other);
        addLog(`搜寻 +${total}，发现通往${where}的暗门。${doorCostLabel(d.cost)}。`,'key');
        UI.toast('发现暗门 · '+(d.cost.length?'需要 '+doorCostLabel(d.cost):'可直接开启'));
      }else{
        addLog(`搜寻 +${total} · 进度 ${d.discoverProgress}/${d.searchNeed}。`);
        UI.toast(`探查进度 ${d.discoverProgress}/${d.searchNeed}`);
      }
      checkStarveDeath(spendMana(BASE.manaCostSearch));
      UI.refresh();
    }});
  }else{
    const session=new ChestRoll(t.chest!.tier),wasRecovered=t.recovered;
    let loot:ReturnType<typeof collectReadyLoot>|undefined;
    let summary='';
    UI.playDiceRoll({
      type:'search',views:session.views,total:session.hits,label:'命中',chest:session,
      collect:()=>{
        if(!r.active||G.run!==r)return {got:[],newLeft:[]};
        if(!loot){
          const items=openTileChest(t,session);
          summary=chestSummary(items);
          loot=collectReadyLoot(t,items);
        }
        return loot;
      },
      onDone:()=>{
        if(!r.active||G.run!==r||!loot)return;
        const {got,blocked}=loot;
        const note=`${chestTiers[session.tier].name} · 命中 ${session.hits}/${session.views.length} · ${summary}`+
          (session.used?' · 重骰 '+session.used+' 次':'');
        r.lastRoll={type:'search',dice:session.views,total:session.hits,chestSummary:summary,
          rerolls:session.used,note,found:got};
        storySignal('chest');
        openChest();
        addLog(note+(got.length?'，拿到 '+got.map(id=>ITEM_MAP[id].name).join('、'):'，行囊放不下，物品留在脚下')+'。',got.length?'good':'key');
        const landmark=t.recovered&&!wasRecovered?'搜齐'+(t.label||'宝箱'):'';
        if(landmark)UI.toast(landmark);
        if(!checkStarveDeath(spendMana(BASE.manaCostSearch))&&blocked)openReplaceBag(blocked);
        UI.refresh();
      },
    });
  }
  UI.refresh();
}

/** 背包弹窗里「捡起留在原地的东西」：不额外花灵力，只收取已发现的东西 */
function retryPickup(): void {
  if (!G.run.active) return;
  const t = curTile();
  const wasRecovered=t.recovered;
  const { got } = collectReadyLoot(t);
  if (got.length) {
    UI.showLootTips(got);
    addLog(`捡起了 ${got.map(id => ITEM_MAP[id].name).join('、')}。`, 'good');
    UI.clearToast();
    if(t.recovered&&!wasRecovered)UI.toast('搜齐'+(t.label||'宝箱'));
  } else {
    UI.toast('还是放不下 · 先丢几件或整理背包');
  }
  UI.refresh();
}

// ---------------------------------------------------------------- 开门
/** 消耗背包里指定的材料打开一扇门；未开启的门在 moveOptions() 里挡住整条连接 */
function openDoor(key: string): void {
  if (!G.run.active || !canAct()) return;
  const d = doorByKey(key);
  if (!d || d.opened || d.discoverBySearch&&!d.discovered) return;
  if (d.hostId !== G.run.cur && d.toId !== G.run.cur) { UI.toast('要站在门的这一侧才能开'); return; }
  noticeLock(d.key);
  const label = d.kind === 'secret' ? '暗门' : '门';
  if (!hasDoorCost(d.cost)) {
    addLog(`这扇${label}需要 ${doorCostLabel(d.cost)}，材料还不够。`, 'bad');
    if(d.message)UI.showDoorMessage(d);else UI.toast(`材料不够 · 需要 ${doorCostLabel(d.cost)}`);
    return;
  }
  consumeDoorCost(d.cost);
  d.opened = true;
  play('gate');
  markDoorOpened(G.run.mapId, key);
  storySignal('door');
  const other = G.run.board[d.hostId === G.run.cur ? d.toId : d.hostId];
  const where=locationLabel(other);
  addLog(`${d.cost.length?'用 '+doorCostLabel(d.cost)+' ':''}打开了${label}，前往${where}的路以后也能走。`, 'good');
  if(G.run.pendingMp)UI.clearToast();
  else UI.toast(`${label}已永久开启`);
  UI.refresh();
}

// ---------------------------------------------------------------- 结算
function finishRun(outcome: 'success' | 'dead', cause?: DeathCause): void {
  if (!G.run.active) return;
  const r = G.run;
  const haul=carriedHaul();
  const {ids,gear,worn}=haul;
  const collection=outcome==='success'?collectionGains(gear.map(defOf)):[];
  let brought = 0, lost = 0;
  if (outcome === 'success') {
    G.save.wins += 1;
    brought = ids.length;
    addLog('撤离成功。背包里的东西都带出来了。', 'good');
  } else {
    lost = ids.length;
    addLog(cause === 'starve' ? '灵力燃尽，你在桃源中倒下了。' : '你在桃源中倒下了。', 'bad');
  }
  const storyLine=finishStory(outcome==='success');
  settleInventory(outcome==='success',haul);
  saveGame();
  r.pendingMp = 0;
  r.outcome = outcome;
  r.deathCause = cause;
  combat = null;
  fleeCheck = null;
  currentEvent = null;
  const recovered=r.board.filter(t=>t.recovered).map(t=>t.label||t.defId);
  r.summary = { storyLine, brought, lost, recovered, collection, firstSteps:r.firstSteps, eventIds:[...new Set(r.eventIds||[])], summit:!!r.summit, bossRing: bossUnlockThisRun,
    gainedIds:outcome==='success'?ids:[],lostIds:outcome==='dead'?ids:[],wornIds:worn.map(i=>i.defId),
    deposit:outcome==='success'?{materials:haul.materials,stock:haul.stock}:undefined };
  UI.showResult(outcome,r.summary,cause);
  UI.refresh();
}

/** 普通选项与投骰选项共用提交入口。跳过动画、双击或换局不会重复发奖。 */
function resolveEventChoice(ev:EventDef,index:number,score?:number) {
  const o=ev.options[index], r=G.run;
  if(!r.active || currentEvent!==ev || !o || costProblem(o,ev))return;
  currentEvent=null;
  curTile().cleared=true;
  r.hp-=o.hpCost||0;
  r.mana-=o.manaCost||0;
  const success=!o.check||score>=o.check.need;
  const result:string[]=[];
  const ids:string[]=[];
  if(o.check)result.push(`${o.check.type==='move'?'脚力':'眼力'} ${score}/${o.check.need} · ${success?'通过':'没通过'}`);
  if(o.hpCost)result.push('气血 −'+o.hpCost);
  if(o.manaCost)result.push('灵力 −'+o.manaCost);
  if(success) {
    switch(o.effect) {
      case 'heal': {
        const n=Math.min(o.value,r.maxHp-r.hp);
        r.hp+=n;result.push('气血 +'+n);break;
      }
      case 'mana': result.push('灵力 +'+restoreMana(o.value));break;
      case 'damage': {
        const n=Math.min(o.value,r.hp);
        r.hp-=n;result.push('气血 −'+n);break;
      }
      case 'loot':case 'material':
        for(let i=0;i<o.value;i++)ids.push(o.effect==='loot'?'dust':'crystal');
        break;
    }
    if(o.items)ids.push(...o.items);
    if(o.poolId)ids.push(...takePool(o.poolId));
  }
  rememberChoice(ev,index,score);
  storySignal('event');
  UI.closeModal();
  const loot=grantLoot(ids);
  if(loot.gained.length)result.push(loot.gained.map(id=>ITEM_MAP[id].name).join('、'));
  if(loot.left.length)result.push(`${loot.left.length} 件留在脚下`);
  const reply=(success?o.reply:o.check?.miss)||'';
  const next=nextChapter(ev.id);
  const place=next&&eventPlaceLabel(next.id);
  const lead=place?(next.sideStory?'外传《'+next.series+'》下趟再来 · ':'下一集在')+place:'';
  addLog(`《${ev.title}》${o.label}。${reply} ${result.join(' · ')} ${lead}`,success?'good':'bad');
  UI.toast([reply,score!==undefined?result[0]:'',lead].filter(Boolean).join(' · ')||result.join(' · ')||'什么也没发生。');
  if(r.hp<=0){finishRun('dead','event');return;}
  storySignal('arrive');
  showGrant(loot);
  UI.refresh();
}

// ---------------------------------------------------------------- UI 回调
const actions: UI.UIActions = {
  onSelectRing(ring) {
    if(G.run.active||!RINGS[ring]||ring>G.save.unlockedRing)return;
    UI.campPage('travel');
    UI.setSelectedRing(ring);
    UI.showBase(true);
  },

  onStartRun(ring,fromOpening) {
    if(G.run.active||!RINGS[ring]||ring>G.save.unlockedRing)return;
    UI.clearLootTips();
    UI.closeModal();
    bossUnlockThisRun = 0;
    combat = null; currentEvent = null; fleeCheck = null;
    const run: RunState = instantiateBoard(ring);
    G.run = run;
    const plan=launchInventory(run);
    storySignal('start');
    G.save.runs += 1;
    saveGame();
    focusPlayer();
    if(fromOpening)launchIntoMap(UI.refresh);
    resizeAll();
    UI.refresh();
    UI.clearToast();
    // 新档先把带宽留给片头，落地后再预取其他武器和战斗动作。
    if(fromOpening)warmArt();
    if(plan.left.length)UI.toast('留在家中 · '+plan.left.slice(0,3).map(i=>ITEM_MAP[i.defId]?.name).join('、')+(plan.left.length>3?'等':''));
  },

  onStyleSelect(id) {
    if(G.run.active || (id&&!STYLE_MAP[id]))return;
    const style=STYLE_MAP[id];
    G.save.focus=style?.id;
    saveGame(); UI.showBase(true);
    UI.toast(style?'本次留意 · '+style.name:'随缘搜集');
  },

  onRevisit(id) {
    if(G.run.active || (id&&id!==G.save.revisit&&!canBook(id)))return;
    G.save.revisit=G.save.revisit===id?undefined:id||undefined;
    saveGame(); UI.showBase();
    const ev=bookedEvent();
    UI.toast(ev?`已约定 · ${ev.series||ev.title} · ${eventPlaceLabel(ev.id)}`:'已取消约定');
  },

  onUpgrade(key,rank) {
    if(!payUpgrade(key,rank))return false;
    play('craft');
    saveGame();
    UI.refresh();
    return true;
  },

  onCook(id,count){
    const why=cookFood(id,count);
    if(why){UI.toast(why);return;}
    play('craft');saveGame();UI.showBase();
    UI.toast(ITEM_MAP[id].name+' ×'+count+' 已装进行囊');
  },
  onPackFood(id,count){
    const why=packFood(id,count);
    if(why){UI.toast(why);return;}
    play('select');saveGame();UI.showBase();
    UI.toast(ITEM_MAP[id].name+' · 下趟带 '+count+' 份');
  },
  onEat(id,source){
    if(!UI.bagIsOpen()||combat||fleeCheck||currentEvent||isTraveling()||UI.isRolling())return;
    const effect=eatFood(id,source);
    if(!effect)return;
    if(!effect.hp&&!effect.mana){UI.toast('当前无需回复，留着下次吃');return;}
    if(typeof source==='string')saveGame();
    else if(source.rollKey)checkRecovered(curTile());
    const gain=[effect.hp&&'气血 +'+effect.hp,effect.mana&&'灵力 +'+effect.mana].filter(Boolean).join(' · ');
    addLog('吃了'+ITEM_MAP[id].name+' · '+gain,'good');
    play('select');UI.refresh();UI.toast(gain);
  },
  onStack(uid,action,count){
    if(!G.run.active||!UI.bagIsOpen()||combat||fleeCheck||currentEvent||isTraveling()||UI.isRolling())return;
    if(!Number.isSafeInteger(count)||count<1)return;
    if(action==='split'){
      if(!splitBagStack(uid,count)){UI.toast('拆分需要一个空格，并至少留一件');return;}
    }else if(action!=='drop'||!dropFromBag(uid,count))return;
    UI.refresh();UI.toast((action==='drop'?'放在脚下 ':'已拆出 ')+count+' 件');
  },

  onStore(mode,uid,count){
    if(mode!=='stack'&&UI.campSection()!=='gear')return;
    const receipt=storeCarry(mode,uid,count);
    if(!receipt)return;
    const {goods,stock,materials}=receipt;
    const message=[goods?'存入 '+goods+' 件':'',stockSummary(stock),materials?'灵钱 +'+materials:''].filter(Boolean);
    saveGame();UI.showBase();UI.refresh();play('select');
    UI.toast(message.join(' · ')||'已存入');
  },
  onHomeGear(uid,action){
    const why=changeHomeGear(uid,action);
    if(why){UI.toast(why);return;}
    saveGame();UI.showBase();UI.refresh();play('select');
    UI.toast(action==='store'?'已存入储物箱':action==='remove'?'已卸至行囊':'已穿戴');
  },
  onStashClick(uid,confirmed=false) {
    if(G.run.active)return;
    const idx = G.save.stash.findIndex(i => i.uid === uid);
    if (idx < 0) return;
    const inst = G.save.stash[idx];
    const d = defOf(inst);
    if(d.kind!=='equipment'&&(confirmed||d.kind!=='consumable'))return;
    if(confirmed){
      const gain=Math.max(2,(d.power||2)*2);
      G.save.materials+=gain;
      G.save.stash.splice(idx,1);
      UI.toast(d.name+' 已回收 · 灵钱 +'+gain);
    }else{
      if(!canPackMore([inst])){
        UI.toast('行囊放不下 · 先存回一件或替换装备');return;
      }
      G.save.stash.splice(idx,1);
      G.save.vault.push(inst);
      UI.toast(d.name+' 已装入行囊 · 下趟带入');
    }
    saveGame(); UI.showBase(); UI.refresh();
  },

  onExchange(uid,oldUid) {
    const change=vaultExchange(uid,oldUid);
    if(!change)return;
    G.save.vault=change.vault;
    G.save.stash=change.stash;
    saveGame();UI.showBase();UI.refresh();
    play('select');
    const line=change.plan.packed.some(it=>it.uid===uid)?'下局带入':'本次留在家中';
    UI.toast(`${defOf(change.out).name} 已放回储物箱 · ${defOf(change.incoming).name}${line}`);
  },

  onPackFirst(uid) {
    if(G.run.active)return;
    const v=G.save.vault,idx=v.findIndex(i=>i.uid===uid);
    if(idx<=0)return;
    const [it]=v.splice(idx,1);
    v.unshift(it);
    saveGame();UI.showBase();
    const plan=departurePlan();
    UI.toast(plan.packed.some(t=>t.uid===uid)?'优先带入 · '+defOf(it).name:'这件比行囊还大');
  },

  onDropItem(uid, target, spot) {
    if (!G.run.active) return;
    const eqSlot = equippedSlotOf(uid);
    if (eqSlot) {
      if (target === 'ground') {
        const cur = G.run.equipped[eqSlot];
        const name = cur ? defOf(cur).name : '装备';
        const res = unequipSlot(eqSlot, true);
        if (res.ok) {
          addLog(`${name} 丢在了脚下。`);
          UI.toast(`已丢下 ${name}`);
          if (eqSlot === 'backpack') UI.toast(`背包变为 ${bagCols()}×${bagRows()}`);
        }
      } else if (target === 'bag') {
        const inst = G.run.equipped[eqSlot];
        const name = inst ? defOf(inst).name : '装备';
        const res = unequipSlot(eqSlot,false,spot);
        if (res.ok) {
          addLog(`卸下 ${name}${res.dropped.length ? '（背包放不下，丢在了脚下）' : '，放回背包'}。`);
          if (eqSlot === 'backpack') UI.toast(`背包变为 ${bagCols()}×${bagRows()}`);
        }
      }
      UI.refresh();
      return;
    }
    const inst = G.run.bag.find(i => i.uid === uid);
    if (!inst) return;
    const d = defOf(inst);
    if (target === 'ground') {
      const out = dropFromBag(uid);
      if (out) {
        addLog(`${d.name} 丢在了脚下，回来还能捡。`, 'bad');
        UI.toast(`已丢下 ${d.name}`);
      }
      UI.refresh();
      return;
    }
    if(target==='bag'&&spot){
      if(reposition(uid,spot))UI.refresh();else UI.toast('这处放不下');
      return;
    }
    if (typeof target === 'string' && target !== 'bag') {
      if (d.slot !== target) {
        UI.toast(`${d.name} 不能放进${SLOT_LABEL[target]}栏`);
        return;
      }
      const before=combatDicePool().length;
      const res = equipFromBag(uid, target);
      if (!res.ok) return;
      play('select');
      storySignal('wear',d);
      const after=combatDicePool().length;
      if (target === 'backpack') {
        addLog(`装备 ${d.name}，背包变为 ${bagCols()}×${bagRows()}${res.dropped.length ? `，${res.dropped.length} 件放不下的道具丢在了脚下` : ''}。`, 'good');
        UI.toast(`背包变为 ${bagCols()}×${bagRows()}`);
      } else {
        addLog(`装备 ${d.name}，战斗骰共 ${after} 枚。${res.dropped.length ? '换下的装备放不下，丢在了脚下。' : ''}`, 'good');
      }
      if(after>before)UI.toast(`战斗骰 +${after-before}　${before} → ${after} 枚`);
    }
    UI.refresh();
  },

  onUnequip(slot) {
    if (!G.run.active) return;
    const inst = G.run.equipped[slot];
    if (!inst) return;
    const name = defOf(inst).name;
    const res = unequipSlot(slot);
    if (res.ok) {
      addLog(`卸下 ${name}${res.dropped.length ? '，背包放不下的东西丢在了脚下' : ''}。`);
      if (slot === 'backpack') UI.toast(`背包变为 ${bagCols()}×${bagRows()}`);
    }
    UI.refresh();
  },

  onChallenge(){
    if(combat||UI.campSection()!=='practice')return false;
    const duel=startChallenge();
    if(!duel)return false;
    combat=duel;
    UI.showCombat(duel);
    return true;
  },
  onOffer(uid,source){
    if(G.run.active||!homeUnlocked('build'))return;
    const next=offerPlan(G.save,uid,source);
    if(!next){UI.toast('这件装备已移动或已唤醒');return;}
    if(!saveGame(next)){UI.toast('保存失败，金装已保留');return;}
    G.save=next;
    play('craft');UI.showBase();UI.refresh();UI.toast('已唤醒 '+spiritDie(source).name);
  },
  onTechniqueClick(id) {
    if (G.run.active) { UI.toast('器灵在家园中装配'); return; }
    if(!homeUnlocked('build'))return;
    const list = G.save.techniques;
    if (!spiritDie(id)||!G.save.unlockedTechniques.includes(id)) return;
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else {
      if(techniqueSlots()===1)list.length=0;
      else if(list.length>=techniqueSlots()){UI.toast('先卸下一颗，或去修行扩充器灵槽');return;}
      list.push(id);
      storySignal('art');
    }
    saveGame(); UI.showBase(); UI.refresh();
  },

  onMoveRoll() { doMoveRoll(); },
  onSearchRoll() { doSearch(); },
  onPickMove(id) { if (G.run.pendingMp > 0) stepTo(id); },
  onOpenDoor(key) { openDoor(key); },

  onCombatReroll(indices) {
    if (!combat || UI.battlePlaying() || !rerollCombat(combat,indices)) return;
    UI.showCombat(combat,'reroll');
  },
  onTradeTicket() {
    if (!combat || UI.battlePlaying() || !tradeBridgeTicket(combat)) return;
    UI.showCombat(combat,'ticket');
  },

  onCombatRoll() {
    if (!combat?.pending || combat.over || UI.battlePlaying()) return;
    // 灵力枯竭致死：finishRun 会打开结算弹窗，这里不能直接关弹窗
    if (!combat.dummy&&checkStarveDeath(spendMana(BASE.manaCostCombat))) { UI.refresh(); return; }
    rollTurn(combat);
    if(combat.dummy&&combat.over)awardChallenge(combat);
    // 战败动画和结算页都在下一次点击之前。判负时立即落盘，防止刷新取回带入物。
    if(combat.over&&!combat.victory)saveGame();
    prepareCombatRoll(combat);
    UI.showCombat(combat,'resolve');
    UI.refresh();
  },

  onCombatFlee() {
    if (!combat || combat.over || UI.battlePlaying()) return;
    if(combat.dummy){
      combat=null;G.run=createEmptyRun();UI.closeModal();UI.showBase();return;
    }
    const dmg = combat.retreatDamage;
    const hpBefore=G.run.hp;
    G.run.hp = hpAfterRetreat(G.run.hp,dmg);
    const t = curTile();
    // 退回上一格，敌人留在原地：下次再往前走可以投移动骰绕开
    t.fled = true;
    G.run.cur = G.run.prev;
    G.run.ring = curTile().ring;
    combat = null;
    UI.closeModal();
    addLog(`你退回了上一格，掉了 ${hpBefore-G.run.hp} 点气血。`+(t.kind==='gate'?'关主不可绕行。':`下次再遇见，投移动骰凑够 ${fleeCostOf(t.tier)} 点可绕开。`), 'bad');
    focusPlayer();
    if (checkStarveDeath(spendMana(BASE.manaCostFlee))) { UI.refresh(); return; }
    UI.refresh();
  },

  onCombatClose() {
    if (!combat?.over || UI.battlePlaying()) return;
    const s = combat;
    combat = null;
    UI.closeModal();
    if(s.dummy){
      G.run=createEmptyRun();
      UI.showBase();
      if(s.victory&&s.rewardIds.length)UI.toast(ITEM_MAP[s.rewardIds[0]].name+' 已放入随身行囊');
      return;
    }
    if (!s.victory) { finishRun('dead', 'combat'); return; }

    const t = curTile();
    t.cleared = true;
    t.fled = false;
    if(searchTarget(t)==='loot')addLog('战斗结束，原地还有宝箱可以搜集。','key');
    const drops=victoryDrops(s.rewardIds,t.rewardRolls);
    for(const id of drops)rememberGear(t.defId,id,'战胜');
    const loot = grantLoot(drops);
    for(const id of loot.gained) {
      const door=G.run.doors.find(d=>!d.opened&&d.cost.some(c=>c.id===id));
      if(!door)continue;
      const destination=G.run.board[door.hostId];
      const hint=hasKey(id)?`${ITEM_MAP[id].name}已存入钥匙库 · ${destination.label}可开锁`:destination.visited?`带着${ITEM_MAP[id].name}回${destination.label||'门前'}开门。`:
        `拿到${ITEM_MAP[id].name}，路上留意锁着的门。`;
      addLog(hint,'key'); UI.toast(hint);
    }
    const recovered=recoveryOnClaim();
    G.run.hp += recovered;
    const guard=guardSummary(s.guardLog);
    addLog(`击败 ${s.enemyName}${guard?'，'+guard:''}。获得 ${loot.gear} 件战利品${loot.left.length ? `（背包放不下，${loot.left.length} 件留在原地）` : ''}。${recovered?'调息恢复 '+recovered+' 点气血。':''}`, 'good');
    if (s.isGhost) addLog(`与${s.enemyName}的切磋获胜了。`, 'key');
    if (s.isBoss) {
      const last=RINGS.length-1;
      const unlock = Math.min(last, s.bossRing + 1);
      if (s.bossRing===last) {
        G.run.summit=true;
        addLog('最后的关主已倒下，走到撤离点带回行装。','key');
        UI.toast('最后一关已过 · 记得撤离');
      }
      if (s.bossRing < last && unlock > G.save.unlockedRing) {
        G.save.unlockedRing = unlock;
        bossUnlockThisRun = unlock;
        addLog(`门开了：本局可深入${ringName(unlock)}，下局可直接传送。`, 'key');
        UI.toast(`已开启 ${ringName(unlock)}`);
      }
      G.run.maxRing = Math.max(G.run.maxRing, unlock);
    }
    if(!s.isBoss)storySignal('pass');
    storySignal('arrive');
    saveGame();
    showGrant(loot);
    UI.refresh();
  },

  onFleeRoll() { doFleeRoll(); },
  onFleeFight() { doFleeFight(); },
  onFleeContinue() { doFleeContinue(); },

  onEventPick(index) {
    if(UI.isRolling())return;
    const ev=currentEvent, o=ev?.options[index];
    if(!o||!G.run.active)return;
    const why=costProblem(o,ev);
    if(why){UI.toast(why);return;}
    const check=o.check;
    if(!check){resolveEventChoice(ev,index);return;}
    const dice=checkDice(check),session=check.type==='search'?new SearchRoll(dice):undefined;
    const {total,views}=session??rollResource('move',dice);
    UI.playDiceRoll({type:check.type,views,total,label:(check.type==='move'?'脚力':'眼力')+(check.loanDieId?' · 借骰一枚':''),
      check:session?{session,need:check.need}:undefined,
      onDone:()=>resolveEventChoice(ev,index,session?.total??total)});
  },

  onStoryChoice(choice) {
    if(!G.run.active||!storyMap()||combat||fleeCheck||currentEvent||UI.isRolling()||isTraveling())return false;
    if(choice==='lid')return takeLid();
    if(choice==='seat')return setTable();
    return false;
  },

  onExtract() {
    if (!canAct()) return;
    const t = curTile();
    if (t.kind !== 'extract' || t.cleared) return;
    t.cleared = true;
    finishRun('success');
  },

  onOpenBase(section) {
    if (G.run.active) { UI.toast('先撤离，才能回房间'); return; }
    UI.campPage(section==='journal'?'journal':'room');
    UI.showBase();
    UI.refresh();
  },

  onOpenBag() {
    if (UI.isRolling() || isTraveling() || modalOpen()) return;
    if (!G.run.active) { UI.toast('可在房间的储物箱整理背包'); return; }
    if (combat || fleeCheck || currentEvent) { UI.toast('先处理眼前的战斗 / 事件'); return; }
    UI.showBag();
  },

  onDiscard(uid) {
    if (!G.run.active) return;
    const inst = G.run.bag.find(i => i.uid === uid);
    if (!inst) return;
    const d = defOf(inst);
    const out = dropFromBag(uid);
    if (!out) return;
    addLog(`把 ${d.name} 丢在了脚下，空出了格子。`, 'bad');
    UI.toast(`已丢下 ${d.name} · 回来还能捡`);
    UI.refresh();
  },

  onCompact() {
    if (!G.run.active) return;
    const plan=compactBag();
    const notice=plan.packed.length?`为脚下 ${plan.packed.length} 件留了位置 · 可捡起`:
      plan.left.length?'已整理 · 仍需腾出更多空间':'已整理行囊';
    addLog(notice,'good');UI.toast(notice);
    UI.refresh();
  },

  onPickGround:pickGround,
  onRetryPickup() { retryPickup(); },

  onFocus() { focusPlayer(); UI.refresh(); UI.toast('镜头回到角色'); },
};

// ---------------------------------------------------------------- 输入
function bindInput(): void {
  window.addEventListener('keydown', e => {
    // 新手引导使用原生对话框。让回车、空格、Esc 仅操作当前引导。
    if(document.getElementById('field-guide')||document.querySelector('#offer-confirm[open],#modal-root[data-page="title"]'))return;
    if(e.target instanceof HTMLInputElement && e.key!=='Escape')return;
    if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
    if(e.repeat&&[' ','Enter','f','b','F','B'].includes(e.key)){e.preventDefault();return;}
    if(UI.isRolling()){
      if(e.target instanceof Element && e.target.closest('.reroll-panel button'))return;
      if([' ','Enter'].includes(e.key)){e.preventDefault(); UI.skipDiceRoll();}
      return;
    }
    if(isTraveling())return;
    if((e.key==='m'||e.key==='M')&&G.run.active){
      e.preventDefault();
      if(!e.repeat)UI.toggleMap();
      return;
    }
    if (modalOpen()) {
      if(e.key==='Escape'){e.preventDefault(); UI.dismiss();}
      else if(UI.battlePlaying()&&[' ','Enter'].includes(e.key)){e.preventDefault();UI.skipBattle();}
      else if(['b','B','i','I'].includes(e.key)&&!e.repeat){
        if(UI.bagIsOpen()||!G.run.active&&['gear','pack'].includes(UI.campSection())){e.preventDefault();UI.dismiss();}
        else if(!G.run.active&&['room','travel'].includes(UI.campSection())&&document.querySelector('#modal-root[data-page="base"]')){
          e.preventDefault();UI.campPage('pack');UI.showBase(true);
        }
      }
      return;
    }
    if (!G.run.active) return;
    const dirs: Record<string, [number, number]> = {
      ArrowUp: [0, -1], w: [0, -1], W: [0, -1],
      ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
      ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0],
      ArrowRight: [1, 0], d: [1, 0], D: [1, 0],
    };
    const d = dirs[e.key];
    if (d) {
      e.preventDefault();
      if (G.run.pendingMp > 0) {
        const id = pickMoveByDir(d[0], d[1]);
        if (id != null) stepTo(id);
      } else {
        UI.toast('先投移动骰，再选方向');
      }
      return;
    }
    if (/^[1-9]$/.test(e.key) && G.run.pendingMp > 0) {
      const o: { id: number } | undefined = [...moveOptions(), ...blockedOptions()][Number(e.key) - 1];
      if (o) stepTo(o.id);
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      // Tab 聚焦操作区后交给原生按钮激活，避免把切换或搜集误当成投移动骰。
      if (e.target instanceof HTMLElement && e.target.matches('#map-actions button:focus-visible,#btn-map:focus-visible,#mission:focus-visible')) return;
      e.preventDefault(); doMoveRoll(); return;
    }
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); doSearch(); return; }
    if (e.key === 'b' || e.key === 'B' || e.key === 'i' || e.key === 'I') { e.preventDefault(); actions.onOpenBag(); return; }
    if (e.key === 'e' || e.key === 'E') { e.preventDefault(); actions.onExtract(); }
  });

  const world = document.getElementById('world')!;
  world.addEventListener('click', e => {
    if (consumeClickSuppressed()) return;   // 刚刚是在拖动画面
    if (!canAct()) return;
    const doorKey = pickDoor(e.clientX, e.clientY);
    // 没有通行提示的门也能直接点门标开启，避免有余点时无法开门。
    if (doorKey && (!G.run.pendingMp || !doorByKey(doorKey)?.message)) { openDoor(doorKey); return; }
    if (G.run.pendingMp > 0) {
      const id = pickMoveTarget(e.clientX, e.clientY);
      if (id != null) stepTo(id);
      return;
    }
    // 没投骰时点相邻格只给提示：移动必须「先投骰 → 再选方向」两步
    const w = screenToWorld(e.clientX, e.clientY);
    const near = moveOptions().some(o => {
      const t = G.run.board[o.id];
      return Math.hypot(w.x - t.x, w.y - t.y) < BOARD.tileSize * 0.6;
    });
    if (near) UI.toast('先投移动骰，再选方向');
  });
}

// ---------------------------------------------------------------- 启动
export function boot(): void {
  initRender();
  UI.initUI(actions);
  bindInput();
  startRenderLoop();
  function enter(loaded=false,opening?:HTMLVideoElement){
    // 读档也从同一入口进入。先选定进度，再结算任务与展示提醒。
    storySignal('ready');
    UI.setSelectedRing(0);
    focusPlayer();
    UI.refresh();
    if (!G.save.introSeen) UI.startStory(opening);
    else { UI.showBase(); warmArt(); }
    if(loaded)UI.toast('存档已载入');
  }
  // 内部试打和教学检查会在隔离的 srcdoc 内直接操作房间。
  if(import.meta.env.DEV && location.href==='about:srcdoc')enter();
  else showTitle(enter);
}

// 调试句柄（生产构建会被剔除）
if (import.meta.env.DEV) {
  (window as any).__MISTFALL__ = G;
  (window as any).__MISTFALL_VIEW__ = view;
  (window as any).__MISTFALL_REFRESH__ = () => UI.refresh();
  (window as any).__MISTFALL_ACT__ = actions;
  (window as any).__MISTFALL_ENTER__ = () => onEnter();
  (window as any).__MISTFALL_IS_ROLLING__ = () => UI.isRolling();
  (window as any).__MISTFALL_SKIP_ROLL__ = () => UI.skipDiceRoll();
  (window as any).__MISTFALL_SKIP_WALK__ = () => finishTravel();
  (window as any).__MISTFALL_SKIP_BATTLE__ = () => UI.skipBattle();
}

export { loadStartupArt } from './art/startup';
