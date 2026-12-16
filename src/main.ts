import './style.css';
import {
  BASE, BOARD, INITIAL_STASH, ITEM_MAP, QUIZ, RINGS, SLOT_LABEL, TECHNIQUE_MAP, UPGRADE_DEFS, fleeCostOf,
} from './config';
import {
  G, addLog, affixSlots, availableAffixes, bagCols, bagRows, bonuses, compactBag, consumeDoorCost, createEmptyRun, defOf,
  dropFromBag, equipFromBag, equippedInstances, equippedSlotOf, hasDoorCost, makeItem, markDoorDiscovered, markDoorOpened,
  markExplored, placeInBag, resetSave, saveGame, techniqueSlots, unequipSlot, upgradeCapReached, vaultSlots,
} from './state';
import {
  blockedOptions, curTile, doorByKey, doorCostLabel, entryCost, instantiateBoard, linkBlocked,
  moveOptions, observeAround, pendingDiscoverDoor, ringName, rollResource,
} from './board';
import { startCombat, rollTurn } from './combat';
import {
  consumeClickSuppressed, focusPlayer, initRender, pickDoor, pickMoveByDir, pickMoveTarget,
  resizeAll, screenToWorld, startRenderLoop, view,
} from './render';
import * as UI from './ui';
import type {
  BoardDoor, BoardLootItem, BoardTile, CombatState, DeathCause, EquipSlot, EventDef, FleeCheckState, RunState,
} from './types';

let quizAnswers: string[] = [];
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

/**
 * 把一件物品自动放进网格背包；放不下就留在当前格（need = 当前搜集进度，
 * 下次回来一搜即可再捡）。返回是否放进去。
 */
function placeOrDrop(id: string): boolean {
  if (placeInBag(id)) return true;
  const d = ITEM_MAP[id];
  const t = curTile();
  t.loot.push({ id, count: 1, need: t.searchProgress, rollKey: '' });
  t.loot.sort((a, b) => a.need - b.need);
  addLog(`${d ? d.name : '战利品'} 放不下，留在了这一格，回来还能捡。`, 'bad');
  return false;
}

/**
 * 逐件领取「本格累计搜集进度已达标」的道具。
 * 一个条目可能带 count 件，放不下的件数留在原地，下次搜索 / 整理背包后还能捡。
 */
function collectReadyLoot(t: BoardTile): { got: string[]; restored: string[]; blocked: number } {
  const got: string[] = [], restored: string[] = [], remaining: BoardLootItem[] = [];
  let blocked = 0;
  for (const entry of t.loot) {
    if (entry.need > t.searchProgress) { remaining.push(entry); continue; }
    const d = ITEM_MAP[entry.id];
    if (!d) continue;
    let left = Math.max(1, Math.floor(entry.count));
    while (left > 0) {
      if (d.kind === 'consumable') {
        restored.push(`${d.name} +${restoreMana(d.manaRestore || 0)}`);
        got.push(entry.id); t.found.push(entry.id); left -= 1;
        continue;
      }
      if (!placeInBag(entry.id)) { blocked += left; break; }
      got.push(entry.id); t.found.push(entry.id); left -= 1;
    }
    if (left > 0) {
      remaining.push({ ...entry, count: left });
      addLog(`${d.name} ×${left} 放不下，留在了这一格。整理背包或丢几件再捡。`, 'bad');
    }
  }
  t.loot = remaining.sort((a, b) => a.need - b.need);
  return { got, restored, blocked };
}

interface GrantResult {
  /** 所有到手的东西（含灵力丹），用于 tips */
  gained: string[];
  /** 实际装进背包的件数 */
  gear: number;
  /** 装不下、留在原地的物品 */
  left: string[];
  pills: number;
  restored: number;
}

/** 一次性发放战利品：弹 tips + 自动装入网格背包 + 装不下留原地 */
function grantLoot(ids: string[]): GrantResult {
  const gained: string[] = [], left: string[] = [];
  let gear = 0, pills = 0, restored = 0;
  for (const id of ids) {
    const d = ITEM_MAP[id];
    if (!d) continue;
    if (d.kind === 'consumable') {
      restored += restoreMana(d.manaRestore || 0);
      pills += 1;
      gained.push(id);
      continue;
    }
    if (placeOrDrop(id)) { gear += 1; gained.push(id); }
    else left.push(id);
  }
  if (gained.length) UI.showLootTips(gained);
  return { gained, gear, left, pills, restored };
}

/** 装不下时自动打开背包，提示替换 / 整理 */
function openReplaceBag(count: number): void {
  UI.showBag();
  UI.toast(`背包放不下 ${count} 件 · 整理或丢弃后再捡`);
}

/**
 * 消耗灵力。灵力已经为 0 时，这次行动改为掉血 —— 直到死亡。
 * 拾荒词条有概率让这一手不消耗灵力。
 */
function spendMana(cost: number): { starved: boolean; dead: boolean } {
  const r = G.run;
  if (!r.active) return { starved: false, dead: false };
  if (bonuses().manaSave && Math.random() < 0.25) {
    addLog('拾荒：这一手没耗灵力。', 'good');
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
  return G.run.active && !modalOpen() && !combat && !UI.isRolling();
}

// ---------------------------------------------------------------- 移动
/**
 * 严格两步，不再有一步到位：
 *   ① 点左下角大圆形「移动」按钮 → 播放掷骰动画 → 定格后得到「已投出 N 点移动力」
 *   ② 玩家再选一个方向（直接点地块 / 数字键 / 方向键；可走方向的连线会变蓝流动）才真正移动
 * 单路也不自动走 —— 「再决定往哪个地块移动」这一步必须存在。
 */
function doMoveRoll(): void {
  if (!canAct()) return;
  const r = G.run;

  const { views, total, icons } = rollResource('move');
  const bonus = bonuses().move;
  const note = `= ${icons} 个 ➜ 图标 + ${BASE.moveRollBase}${bonus ? ` + ${bonus} 词条` : ''}`;

  UI.playDiceRoll({
    type: 'move', views, total, label: '移动力',
    onDone: () => {
      if (!r.active) return;
      r.pendingMp = total;
      r.lastRoll = { type: 'move', dice: views, total, note };
      addLog(`投移动骰：${icons} 个 ➜ → 移动力 ${total}。点相连的地块移动。`);
      if (checkStarveDeath(spendMana(BASE.manaCostMove))) { UI.refresh(); return; }
      // 被门挡住的方向仍然可以选（选中会弹门提示），所以只有「连被挡方向都没有」才算无路可走
      if (moveOptions().length === 0 && blockedOptions().length === 0) {
        r.pendingMp = 0;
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
  if (!r.active) return;
  const from = curTile();
  if (!from.links.includes(id)) return;
  if (linkBlocked(from.id, id)) {
    // 「尝试通过」= 投过移动骰后选了这个被门挡住的方向：
    // 门上配了提示就弹窗（文案由配置决定），没配就只给一条短提示。
    const b = blockedOptions().find(o => o.id === id);
    if (b?.door.message) {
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
    r.pendingMp = 0;
    UI.toast(`${RINGS[to.ring].name} 尚未开启 · 先击败本圈的 Boss 门 ⬡`);
    addLog(`雾墙挡住了去往${ringName(to.ring)}的路。`, 'bad');
    UI.refresh();
    return;
  }

  if (r.pendingMp < cost) {
    // 移动力不够：把这部分移动力留在这一格里，下回合接着推进
    const spent = r.pendingMp;
    if (!to.explored) to.moveProgress += spent;
    r.pendingMp = 0;
    addLog(`${to.explored ? '路' : '雾太厚'}：需要 ${cost} 点，只投出 ${spent} 点，还差 ${cost - spent}。`, 'bad');
    UI.toast(`移动力不足 · 还差 ${cost - spent} 点`);
    UI.refresh();
    return;
  }

  r.pendingMp = 0;
  r.prev = r.cur;
  r.cur = id;
  r.step += 1;
  r.ring = to.ring;
  to.explored = true;
  to.moveProgress = 0;
  markExplored(r.mapId, to.defId);   // 已探索跨局持久化：小地图靠它
  observeAround(to);                 // 已观察跨局持久化：相连 + 十字距离一格
  addLog(`移动到（列 ${to.col} · 行 ${to.row}，${ringName(to.ring).split(' · ')[0]}），看清了相连的路和十字方向一格。`);
  onEnter();
}

function onEnter(): void {
  const t = curTile();
  UI.refresh();

  if (t.cleared) {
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
      currentEvent = UI.eventById(t.refId || '');
      UI.showEvent(currentEvent);
      break;
    case 'extract':
      addLog('你站在撤离点上。可以走了，也可以再往深处走。', 'key');
      UI.toast('撤离点 · 点击右上「撤离」');
      break;
    default:
      break;
  }
  UI.refresh();
}

// ---------------------------------------------------------------- 绕开判定
function fleeLabel(): string {
  const t = curTile();
  return t.kind === 'ghost' ? '那位旅人' : '这里的敌人';
}

function openFleeCheck(t: BoardTile): void {
  fleeCheck = { need: fleeCostOf(t.tier), roll: [], total: 0, success: false, resolved: false };
  addLog(`又走到了${fleeLabel()}面前。可以投移动骰绕开（需 ${fleeCheck.need} 点）。`, 'key');
  UI.showFleeCheck(fleeCheck, fleeLabel());
}

function doFleeRoll(): void {
  if (!fleeCheck || fleeCheck.resolved) return;
  const { views, total, icons } = rollResource('move');
  fleeCheck.roll = views;
  fleeCheck.total = total;
  fleeCheck.resolved = true;
  fleeCheck.success = total >= fleeCheck.need;
  addLog(`投移动骰绕开：${icons} 个 ➜ → ${total} 点 / 需 ${fleeCheck.need} 点，${fleeCheck.success ? '成功' : '失败'}。`,
    fleeCheck.success ? 'good' : 'bad');
  // 死亡时 finishRun 已经打开结算弹窗，不要再关掉它
  if (checkStarveDeath(spendMana(BASE.manaCostMove))) { UI.refresh(); return; }
  UI.showFleeCheck(fleeCheck, fleeLabel());
  UI.refresh();
}

function doFleeFight(): void {
  fleeCheck = null;
  UI.closeModal();
  combat = startCombat(curTile());
  addLog(`绕不开，只能迎战 ${combat.enemyName}。`, 'bad');
  UI.showCombat(combat);
  UI.refresh();
}

function doFleeContinue(): void {
  const t = curTile();
  t.cleared = true;
  t.bypassed = true;
  fleeCheck = null;
  UI.closeModal();
  addLog('你贴着雾边绕了过去。它还在那里，但不再拦你。', 'good');
  UI.toast('已绕开');
  UI.refresh();
}

// ---------------------------------------------------------------- 搜集
function doSearch(): void {
  if (!canAct()) return;
  const r = G.run;
  const t = curTile();
  // 搜集型暗门是本格「最后」才能搜出来的东西：道具清空后，再搜一次才是搜暗门。
  // 所以本次是搜道具还是搜暗门，在掷骰前就按「本格道具是否已空」定下来。
  const huntingDoor = t.loot.length === 0 && !!pendingDiscoverDoor(t.id);
  if (!t.loot.length && !huntingDoor) {
    UI.toast(t.found.length ? '这一格已经搜空了' : '这一格没有可以搜的东西');
    return;
  }

  const { views, total, icons } = rollResource('search');
  const bonus = bonuses().search;

  UI.playDiceRoll({
    type: 'search', views, total, label: huntingDoor ? '搜寻暗门' : '搜集进度',
    onDone: () => {
      if (!r.active) return;
      t.searchProgress += total;
      r.lastRoll = {
        type: 'search', dice: views, total,
        note: `= ${icons} 个 ⌕ 图标 + ${BASE.searchRollBase}${bonus ? ` + ${bonus} 词条` : ''}`,
        found: [],
      };

      let discovered: BoardDoor | undefined;
      let doorProgress: { cur: number; need: number } | undefined;
      let got: string[] = [], restored: string[] = [], blocked = 0;
      if (huntingDoor) {
        // 道具已搜完，这一搜专门用来找暗门：累计发现进度，达标才发现并跨局记住；
        // 通行仍需材料开门。道具阶段的搜集进度不计入这里——暗门是独立的一轮搜集。
        const d = pendingDiscoverDoor(t.id);
        if (d) {
          d.discoverProgress += total;
          if (d.discoverProgress >= d.searchNeed) {
            d.discovered = true;
            markDoorDiscovered(r.mapId, d.key);
            discovered = d;
          } else {
            doorProgress = { cur: d.discoverProgress, need: d.searchNeed };
          }
        }
      } else {
        // 一次把本格所有「已达标」的东西都处理一遍：放不下的件数留在原地，
        // 但不影响后面排在它之后的灵力丹 / 小件。
        const res = collectReadyLoot(t);
        got = res.got; restored = res.restored; blocked = res.blocked;
      }

      if (discovered) {
        const other = r.board[discovered.hostId === t.id ? discovered.toId : discovered.hostId];
        addLog(`搜集 +${total}：在（列 ${t.col} · 行 ${t.row}）的死角摸到一道暗格，通往（列 ${other.col} · 行 ${other.row}）的暗门显现了！开启仍需材料。`, 'key');
        UI.toast('发现一扇暗门 · 仍需材料开启');
      } else if (doorProgress) {
        addLog(`搜寻暗门 +${total}：进度 ${doorProgress.cur}/${doorProgress.need}，还差 ${doorProgress.need - doorProgress.cur}。`, 'key');
        UI.toast(`暗门进度 ${doorProgress.cur}/${doorProgress.need}`);
      } else if (got.length) {
        r.lastRoll.found = got;
        UI.showLootTips(got);
        addLog(`搜集 +${total}：拿到 ${got.map(id => ITEM_MAP[id].name).join('、')}。`, 'good');
        if (restored.length) addLog(`灵力恢复：${restored.join('、')}（当前 ${r.mana}/${r.maxMana}）。`, 'good');
        UI.toast(restored.length ? `灵力丹 +${restored.length} · 灵力 ${r.mana}` : `搜到 ${got.length} 件东西`);
      } else {
        const nextNeed = t.loot[0]?.need ?? t.searchProgress;
        addLog(`搜集 +${total}：进度 ${t.searchProgress}/${nextNeed}${blocked ? ' · 背包放不下' : ''}。`);
        UI.toast(blocked ? '背包放不下，东西还留在格子里' : `还不够 · ${t.searchProgress}/${nextNeed}`);
      }

      if (checkStarveDeath(spendMana(BASE.manaCostSearch))) { UI.refresh(); return; }
      if (blocked) openReplaceBag(blocked);
      UI.refresh();
    },
  });
  UI.refresh();
}

/** 背包弹窗里「捡起留在原地的东西」：不额外花灵力，重试当前格已达标的东西 */
function retryPickup(): void {
  if (!G.run.active) return;
  const t = curTile();
  const { got } = collectReadyLoot(t);
  if (got.length) {
    UI.showLootTips(got);
    addLog(`捡起了 ${got.map(id => ITEM_MAP[id].name).join('、')}。`, 'good');
    UI.toast(`捡起 ${got.length} 件`);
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
  if (!d || d.opened) return;
  if (d.hostId !== G.run.cur && d.toId !== G.run.cur) { UI.toast('要站在门的这一侧才能开'); return; }
  const label = d.kind === 'secret' ? '暗门' : '门';
  if (!hasDoorCost(d.cost)) {
    addLog(`这扇${label}需要 ${doorCostLabel(d.cost)}，材料还不够。`, 'bad');
    UI.toast(`材料不够 · 需要 ${doorCostLabel(d.cost)}`);
    return;
  }
  consumeDoorCost(d.cost);
  d.opened = true;
  markDoorOpened(G.run.mapId, key);
  const other = G.run.board[d.hostId === G.run.cur ? d.toId : d.hostId];
  addLog(`用 ${doorCostLabel(d.cost)} 打开了${label}，通往（列 ${other.col} · 行 ${other.row}）的路通了，以后再来也一直开着。`, 'good');
  UI.toast(`${label}已永久开启`);
  UI.refresh();
}

// ---------------------------------------------------------------- 结算
function finishRun(outcome: 'success' | 'dead', cause?: DeathCause): void {
  if (!G.run.active) return;
  const r = G.run;
  // 背包里的 + 穿在装备栏里的（装备栏不占背包格但同样按撤离 / 死亡结算）
  const bag = r.bag.slice().concat(equippedInstances());
  let matGain = 0;
  const gear = [];
  for (const inst of bag) {
    // 出发时从保险库带进来的东西不重复结算：成功还给保险库，失败也不额外损失
    if (r.broughtUids.includes(inst.uid)) continue;
    const d = defOf(inst);
    if (d.kind === 'material') matGain += d.materialValue || 1;
    else if (d.kind === 'equipment') gear.push(inst);
  }

  let brought = 0, lost = 0;
  if (outcome === 'success') {
    G.save.stash.push(...gear.map(i => makeItem(i.defId)));
    G.save.materials += matGain;
    G.save.wins += 1;
    brought = bag.length;
    addLog('撤离成功。背包里的东西都带出来了。', 'good');
  } else {
    lost = bag.length;
    matGain = 0;
    addLog(cause === 'starve' ? '灵力燃尽，你倒在了雾里。' : '你倒在了雾里。', 'bad');
  }
  saveGame();
  r.active = false;
  r.pendingMp = 0;
  r.outcome = outcome;
  r.deathCause = cause;
  combat = null;
  fleeCheck = null;
  UI.showResult(outcome, { brought, lost, materials: matGain, bossRing: bossUnlockThisRun }, cause);
  UI.refresh();
}

// ---------------------------------------------------------------- UI 回调
const actions: UI.UIActions = {
  onQuizPick(step, affix) {
    quizAnswers[step] = affix;
    if (step + 1 < QUIZ.length) { UI.showQuiz(step + 1); return; }
    G.save.initialAffixes = [...quizAnswers];
    G.save.affixes = [...quizAnswers];
    G.save.quizDone = true;
    G.save.stash = INITIAL_STASH.map(makeItem);
    saveGame();
    UI.showBase();
    UI.refresh();
  },

  onSelectRing(ring) {
    UI.setSelectedRing(ring);
    UI.showBase();
  },

  onStartRun(ring) {
    if (!G.save.quizDone) { UI.showQuiz(0); return; }
    UI.closeModal();
    bossUnlockThisRun = 0;
    combat = null; currentEvent = null; fleeCheck = null;
    const run: RunState = instantiateBoard(ring);
    G.run = run;
    // 保险库 / 初始装备按尺寸自动摆进默认 3×3 网格，放不下的不带入
    run.bag = [];
    const starters = G.save.vault.length
      ? G.save.vault.slice(0, vaultSlots()).map(i => i.defId)
      : INITIAL_STASH;
    let skipped = 0;
    for (const id of starters) if (!placeInBag(id)) skipped += 1;
    run.broughtUids = run.bag.map(i => i.uid);
    G.save.runs += 1;
    saveGame();
    focusPlayer();
    resizeAll();
    UI.refresh();
    UI.toast(`已进入 ${RINGS[ring].name} · 只看得见相连与十字一格`);
    if (skipped) UI.toast(`${skipped} 件带入物品放不下，留在了仓库`);
  },

  onUpgrade(key) {
    const u = UPGRADE_DEFS.find(x => x.key === key)!;
    const lv = G.save.upgrades[key];
    if (lv >= u.max || upgradeCapReached(key) || G.save.materials < u.cost(lv)) return;
    G.save.materials -= u.cost(lv);
    G.save.upgrades[key] += 1;
    saveGame();
    UI.showBase(); UI.refresh();
    UI.toast('局外养成已升级');
  },

  onStashClick(uid) {
    const idx = G.save.stash.findIndex(i => i.uid === uid);
    if (idx < 0) return;
    const inst = G.save.stash[idx];
    const d = defOf(inst);
    if (G.save.vault.length < vaultSlots()) {
      G.save.stash.splice(idx, 1);
      G.save.vault.push(inst);
      UI.toast(`${d.name} 已入库 · 下局带入`);
    } else {
      const gain = d.kind === 'material' ? d.materialValue || 1 : Math.max(2, (d.power || 2) * 2);
      G.save.materials += gain;
      G.save.stash.splice(idx, 1);
      UI.toast(`保险库已满，${d.name} 折算为 ${gain} 材料`);
    }
    saveGame(); UI.showBase(); UI.refresh();
  },

  onVaultClick(uid) {
    const idx = G.save.vault.findIndex(i => i.uid === uid);
    if (idx < 0) return;
    const inst = G.save.vault[idx];
    G.save.vault.splice(idx, 1);
    G.save.stash.push(inst);
    saveGame(); UI.showBase(); UI.refresh();
    UI.toast('已从保险库取出');
  },

  onDropItem(uid, target) {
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
        const res = unequipSlot(eqSlot);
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
    if (typeof target === 'string' && target !== 'bag') {
      if (d.slot !== target) {
        UI.toast(`${d.name} 不能放进${SLOT_LABEL[target]}栏`);
        return;
      }
      const res = equipFromBag(uid, target);
      if (!res.ok) return;
      if (target === 'backpack') {
        addLog(`装备 ${d.name}，背包变为 ${bagCols()}×${bagRows()}${res.dropped.length ? `，${res.dropped.length} 件放不下的道具丢在了脚下` : ''}。`, 'good');
        UI.toast(`背包变为 ${bagCols()}×${bagRows()}`);
      } else {
        addLog(`装备 ${d.name}（${(d.diceIds || []).length} 枚骰子），形象变了。${res.dropped.length ? '换下的装备放不下，丢在了脚下。' : ''}`, 'good');
      }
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

  onAffixClick(id) {
    const list = G.run.active ? G.run.affixes : G.save.affixes;
    if (!availableAffixes().includes(id)) return;
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else {
      if (list.length >= affixSlots()) { UI.toast(`词条容量已满（${affixSlots()}）`); return; }
      list.push(id);
    }
    if (G.run.active) {
      const b = bonuses();
      const newMax = BASE.maxHp + b.hp;
      G.run.maxHp = newMax;
      G.run.hp = Math.min(G.run.hp, newMax);
      UI.refresh();
    } else {
      saveGame(); UI.showBase(); UI.refresh();
    }
  },

  onTechniqueClick(id) {
    if (G.run.active) { UI.toast('心法要在营地里装配，进图后不可更换'); return; }
    const list = G.save.techniques;
    if (!TECHNIQUE_MAP[id]) return;
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else {
      if (list.length >= techniqueSlots()) { UI.toast(`心法容量已满（${techniqueSlots()}）· 到局外养成升级心法容量`); return; }
      list.push(id);
    }
    saveGame(); UI.showBase(); UI.refresh();
  },

  onMoveRoll() { doMoveRoll(); },
  onSearchRoll() { doSearch(); },
  onPickMove(id) { if (G.run.pendingMp > 0) stepTo(id); },
  onOpenDoor(key) { openDoor(key); },

  onCombatRoll() {
    if (!combat || combat.over) return;
    // 灵力枯竭致死：finishRun 会打开结算弹窗，这里不能直接关弹窗
    if (checkStarveDeath(spendMana(BASE.manaCostCombat))) { UI.refresh(); return; }
    rollTurn(combat);
    UI.showCombat(combat);
    UI.refresh();
  },

  onCombatFlee() {
    if (!combat || combat.over) return;
    const dmg = Math.max(1, Math.round(combat.enemyAttack * 0.6));
    G.run.hp = Math.max(1, G.run.hp - dmg);
    const t = curTile();
    // 退回上一格，敌人留在原地：下次再往前走可以投移动骰绕开
    t.fled = true;
    G.run.cur = G.run.prev;
    G.run.ring = curTile().ring;
    combat = null;
    UI.closeModal();
    addLog(`你退回了上一格，掉了 ${dmg} 点生命。下次再遇见，投移动骰凑够 ${fleeCostOf(t.tier)} 点可绕开。`, 'bad');
    if (checkStarveDeath(spendMana(BASE.manaCostFlee))) { UI.refresh(); return; }
    UI.refresh();
  },

  onCombatClose() {
    if (!combat) return;
    const s = combat;
    combat = null;
    UI.closeModal();
    if (!s.victory) { finishRun('dead', 'combat'); return; }

    const t = curTile();
    t.cleared = true;
    t.fled = false;
    const loot = grantLoot(s.rewardIds);
    G.run.hp = Math.min(G.run.maxHp, G.run.hp + 4); // 战斗胜利后缓一口气
    addLog(`击败 ${s.enemyName}，获得 ${loot.gear} 件战利品${loot.left.length ? `（背包放不下，${loot.left.length} 件留在原地）` : ''}${loot.pills ? `、灵力 +${loot.restored}` : ''}，回复 4 点生命。`, 'good');
    if (s.isGhost) addLog('异步对手的构筑被你拆掉了。', 'key');
    if (s.isBoss) {
      const unlock = Math.min(2, s.bossRing + 1);
      if (s.bossRing < 2 && unlock > G.save.unlockedRing) {
        G.save.unlockedRing = unlock;
        bossUnlockThisRun = unlock;
        addLog(`门开了：本局可深入${ringName(unlock)}，下局可直接传送。`, 'key');
        UI.toast(`已开启 ${ringName(unlock)}`);
      }
      G.run.maxRing = Math.max(G.run.maxRing, unlock);
    }
    saveGame();
    if (loot.left.length) openReplaceBag(loot.left.length);
    UI.refresh();
  },

  onFleeRoll() { doFleeRoll(); },
  onFleeFight() { doFleeFight(); },
  onFleeContinue() { doFleeContinue(); },

  onEventPick(index) {
    const ev = currentEvent;
    if (!ev) return;
    const o = ev.options[index];
    if (!o) return;
    const r = G.run;
    let leftCount = 0;
    switch (o.effect) {
      case 'heal': r.hp = Math.min(r.maxHp, r.hp + o.value); addLog(`回复 ${o.value} 点生命。`, 'good'); break;
      case 'mana': {
        const gain = restoreMana(o.value);
        addLog(`灵力恢复 ${gain}（${r.mana}/${r.maxMana}）。`, 'good');
        break;
      }
      case 'loot': {
        const l = grantLoot(Array.from({ length: o.value }, () => 'dust'));
        leftCount = l.left.length;
        addLog(`从事件里拿到 ${l.gear} 件东西。`, 'good'); break;
      }
      case 'material': {
        const l = grantLoot(Array.from({ length: o.value }, () => 'crystal'));
        leftCount = l.left.length;
        addLog(`刮下 ${l.gear} 枚提纯晶核。`, 'good'); break;
      }
      case 'damage': r.hp = Math.max(0, r.hp - o.value); addLog(`失去 ${o.value} 点生命。`, 'bad'); break;
      default: addLog('什么也没发生。'); break;
    }
    curTile().cleared = true;
    currentEvent = null;
    UI.closeModal();
    if (leftCount) openReplaceBag(leftCount);
    UI.refresh();
    if (r.hp <= 0) finishRun('dead', 'event');
  },

  onExtract() {
    if (!canAct()) return;
    const t = curTile();
    if (t.kind !== 'extract' || t.cleared) return;
    t.cleared = true;
    finishRun('success');
  },

  onOpenBase() {
    if (G.run.active) { UI.toast('先撤离，才能回营地'); return; }
    UI.showBase();
    UI.refresh();
  },

  onOpenBag() {
    if (UI.isRolling()) return;
    if (!G.run.active) { UI.toast('先在「局外 · 营地」配置，进图后打开背包'); return; }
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
    compactBag();
    addLog('把背包按大小重排了一遍。', 'good');
    UI.toast('已整理背包');
    UI.refresh();
  },

  onRetryPickup() { retryPickup(); },

  onReset() {
    resetSave();
    quizAnswers = [];
    G.run = createEmptyRun();
    G.save.stash = [];
    bossUnlockThisRun = 0;
    combat = null; fleeCheck = null;
    saveGame();
    UI.setSelectedRing(0);
    focusPlayer();
    UI.showQuiz(0);
    UI.refresh();
  },

  onShowSpec() { UI.showSpec(); },
  onFocus() { focusPlayer(); UI.refresh(); UI.toast('镜头回到角色'); },
};

// ---------------------------------------------------------------- 输入
function bindInput(): void {
  window.addEventListener('keydown', e => {
    // L：调试日志窗口（不是玩家界面，营地 / 局内都能开）
    if ((e.key === 'l' || e.key === 'L') && !modalOpen()) { e.preventDefault(); UI.toggleLog(); return; }
    if (modalOpen()) {
      // 顶栏入口已去掉：局外（营地 / 结算 / 规格）不允许 Esc 关掉弹窗，否则没有入口重新打开
      if (e.key === 'Escape' && G.save.quizDone && G.run.active) UI.closeModal();
      return;
    }
    if (!G.run.active || UI.isRolling()) return;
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
        UI.toast('先点左下角圆形「移动」投移动骰，再选方向');
      }
      return;
    }
    if (/^[1-9]$/.test(e.key) && G.run.pendingMp > 0) {
      const o: { id: number } | undefined = [...moveOptions(), ...blockedOptions()][Number(e.key) - 1];
      if (o) stepTo(o.id);
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); doMoveRoll(); return; }
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); doSearch(); return; }
    if (e.key === 'b' || e.key === 'B' || e.key === 'i' || e.key === 'I') { e.preventDefault(); actions.onOpenBag(); return; }
    if (e.key === 'e' || e.key === 'E') { e.preventDefault(); actions.onExtract(); }
  });

  const world = document.getElementById('world')!;
  world.addEventListener('click', e => {
    if (consumeClickSuppressed()) return;   // 刚刚是在拖动画面
    if (!G.run.active || modalOpen() || combat || UI.isRolling()) return;
    if (G.run.pendingMp > 0) {
      const id = pickMoveTarget(e.clientX, e.clientY);
      if (id != null) stepTo(id);
      return;
    }
    const doorKey = pickDoor(e.clientX, e.clientY);
    if (doorKey) { openDoor(doorKey); return; }
    // 没投骰时点相邻格只给提示：移动必须「先投骰 → 再选方向」两步
    const w = screenToWorld(e.clientX, e.clientY);
    const near = moveOptions().some(o => {
      const t = G.run.board[o.id];
      return Math.hypot(w.x - t.x, w.y - t.y) < BOARD.tileSize * 0.6;
    });
    if (near) UI.toast('先点左下角圆形「移动」投移动骰，再选方向');
  });
}

// ---------------------------------------------------------------- 启动
function boot(): void {
  initRender();
  UI.initUI(actions);
  bindInput();
  UI.setSelectedRing(0);
  focusPlayer();
  UI.refresh();
  startRenderLoop();
  if (!G.save.quizDone) UI.showQuiz(0);
  else UI.showBase();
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
}

boot();
