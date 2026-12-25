import {
  BARE_DICE, DICE_MAP, DUEL, ENEMIES, ENEMY_MAP, FACE_LABEL, GHOST_MAP, ITEM_MAP, RINGS,
  diceByIds, fleeCostOf,
} from './config';
import { combatDicePool } from './board';
import { G, activeSpirits, playerPower } from './state';
import { advanceSignature, foePool, prepareSignature, signatureTurn } from './signature';
import { canTradeTicket, ENEMY_RULES, finishEnemyTurn, rollCallIndices } from './enemyRules';
import { styleRanks, combatRetries, worn } from './progression';
import { chance, chargeReturn, crownReward, deity, grantRerolls, icons, lockTargets, nextDice, opening, trait, value } from './schools';
import { enemyPractice } from './discovery';
import { assess, receive } from './duelResolution';
import type { BoardTile, CombatState, DiceDef, DiceFace, FaceResult, TurnReport } from './types';

/** 敌人的骰子池：配置里的骰子库 id；缺省退回一枚徒手攻击骰 */
function enemyDiceOf(ids?: string[], extra: DiceDef[] = []): DiceDef[] {
  const out = [...diceByIds(ids), ...extra].filter(d=>d.type==='attack'||d.type==='defense');
  return out.length ? out : [BARE_DICE.attack];
}

/** 心魔的骰子 = 携带构筑上所有装备的骰子（道具定义里可带多枚） */
function gearDiceIds(gear?: string[]): string[] {
  return (gear || []).flatMap(id => ITEM_MAP[id]?.diceIds || []);
}

export function startCombat(tile: BoardTile,dummy=false): CombatState {
  const ring = tile.ring;
  const mul = RINGS[ring]?.mul ?? 1;
  let name = '', icon = '', hp = 20, retreatDamage = 1;
  let signature:CombatState['signature'];
  let isBoss = false, isGhost = false, ghostGear: string[] | undefined;
  let rewardIds: string[] = [];
  let tier = tile.tier || 1 + ring;
  let enemyDice: DiceDef[] = [BARE_DICE.attack];

  // 敌人 / 心魔 / Boss / 奖励一律由格子上的显式引用决定，不再现场抽
  if(dummy){
    name='暴怒的练功桩';icon='桩';hp=DUEL.dummy.hp;isBoss=true;
    enemyDice=enemyDiceOf(DUEL.dummy.diceIds);
  } else if (tile.kind === 'gate') {
    const boss = ENEMY_MAP[tile.refId || `boss${ring}`] || ENEMY_MAP.boss0;
    name = boss.name; icon = boss.icon; hp = boss.hp; retreatDamage = boss.retreatDamage ?? 1;
    tier = boss.tier;
    isBoss = true;
    rewardIds = tile.rewards || boss.rewards || [];
    enemyDice = enemyDiceOf(boss.diceIds);
    signature = prepareSignature(boss.signature);
  } else if (tile.kind === 'ghost') {
    const g = GHOST_MAP[tile.refId || ''] || Object.values(GHOST_MAP)[0];
    const power = playerPower();
    ghostGear = g.gear;
    name = g.name; icon = g.icon;
    // 强度匹配 + 硬上限，防止心魔随玩家 maxHp 等比膨胀（保留原有防线）
    hp = Math.min(g.hpCap, Math.round(g.hpBase + power * g.hpPerPower));
    // 旅人的强度只决定追加几颗骰子，所有攻击面都可以被封印。
    const count=Math.min(g.diceCap,Math.max(0,Math.round(g.diceBase+power*g.dicePerPower)));
    const extra=DICE_MAP[g.powerDieId||'']||BARE_DICE.attack;
    retreatDamage=Math.max(1,Math.round(count*.6));
    tier = g.tier;
    isGhost = true;
    rewardIds = tile.rewards || g.rewards || [];
    enemyDice = enemyDiceOf([...gearDiceIds(g.gear), ...(g.diceIds || [])],Array(count).fill(extra));
  } else {
    const e = ENEMY_MAP[tile.refId || ''] || ENEMIES.find(x => !x.boss) || ENEMIES[0];
    name = (e.elite?'精英·':'')+e.name; icon = e.icon;
    hp = Math.round(e.hp * mul);
    retreatDamage = e.retreatDamage ?? 1;
    tier = e.tier;
    rewardIds = tile.rewards || e.rewards || [];
    enemyDice = enemyDiceOf(e.diceIds);
    signature = prepareSignature(e.signature);
  }
  rewardIds = [...rewardIds];

  // 把实际遭遇的敌人等级写回格子：撤退后的「绕开所需移动力」跟着这个敌人走
  tile.tier = tier;

  const gear=worn();
  const practice=dummy?undefined:enemyPractice(tile);
  const enemyTechnique=practice?.art;
  const state:CombatState={
    enemyTechnique,dummy,gear:Object.fromEntries(gear.map(d=>[d.slot,d])),
    // 带重投护盾的怪物也有一次主动重投机会，只重投空骰。
    enemyRerollsLeft:enemyTechnique?.combatRerolls||(enemyTechnique?.rerollShield?1:0),
    foeId: tile.refId || '', enemyName: name, enemyIcon: icon,
    enemyHp: hp, enemyMaxHp: hp, retreatDamage,
    enemyDice, signature, enemyLastRoll: [], enemyShield: 0,
    playerShield: 0, energy: 0, turn: 1,
    dice: combatDicePool(gear), lastRoll: [], lines: [],
    styles: styleRanks(gear),
    techniqueNames: activeSpirits().map(d=>d.name),
    rerollsLeft: combatRetries(),
    over: false, victory: false,
    isBoss, bossRing: ring, isGhost,
    tier, fleeCost: fleeCostOf(tier),
    ghostGear, rewardIds,
  };
  prepareCombatRoll(state);
  return state;
}

function faceName(f: DiceFace): string {
  return icons(f).map(i=>FACE_LABEL[i||'blank']).join('+');
}

function throwDie(die: DiceDef): FaceResult {
  const index=Math.floor(Math.random()*die.faces.length);
  return {face:die.faces[index],diceName:die.name,index,die};
}

/** 双方一次投出本轮实骰。进入降神、开局技能与翻暴在玩家挑选前生效。 */
export function prepareCombatRoll(s:CombatState) {
  if(s.over||s.pending)return;
  const pool=foePool(s);
  opening(s,pool.length);
  const hero=nextDice(s).map(throwDie);
  for(const i of rollCallIndices(s))hero[i].called=true;
  if(s.divine)for(const d of hero)d.divine=true;
  const foe=pool.map(throwDie);
  const blanks=foe.filter(d=>!d.face.icon&&!d.face.extra);
  const foeRerolled=s.enemyRerollsLeft>0&&blanks.length>0;
  if(foeRerolled){
    for(const blank of blanks)Object.assign(blank,throwDie(blank.die));
    s.enemyRerollsLeft--;
  }
  lockTargets(s,hero,foe);
  s.pending={hero,foe,foeRerolled,rerolls:0,changed:[]};
}

/** 同批可选多枚。先检查整批，非法下标、重复下标和空选择都不扣次数。 */
export function rerollCombat(s:CombatState,indices:readonly number[]) {
  const roll=s.pending;
  if(!roll||s.over||!(s.rerollsLeft>0)||!indices.length||new Set(indices).size!==indices.length)return false;
  if(indices.some(i=>!Number.isInteger(i)||!roll.hero[i]))return false;
  for(const i of indices){
    const old=roll.hero[i];
    roll.hero[i]={...old,upgraded:false,...throwDie(old.die)};
  }
  roll.changed=[...indices];
  roll.rerolls++;
  s.rerollsLeft--;
  const shoes=s.gear?.shoes;
  s.refund=shoes?.styleId==='fortune'&&(s.shoeUses||0)<trait(shoes,'uses')&&chance(trait(shoes,'refundPct'));
  if(s.refund){s.shoeUses=(s.shoeUses||0)+1;grantRerolls(s,1);}
  return true;
}

/** 看完实骰后可兑换一次。超过持有上限时保留整张票，不做部分兑换。 */
export function tradeBridgeTicket(s:CombatState){
  if(!canTradeTicket(s))return false;
  grantRerolls(s,ENEMY_RULES.crane.rerolls);
  s.bridgeTicket=false;
  s.pending.ticketTraded=true;
  return true;
}

export function previewCombatRoll(s:CombatState){
  if(s.pending)return assess(s,s.pending);
}

export function rollTurn(s:CombatState):TurnReport|undefined {
  if(s.over||!s.pending)return;
  const roll=s.pending,r=G.run;
  const before={hero:r.hp,foe:s.enemyHp,energy:s.energy};
  const signature=signatureTurn(s)===s.turn?s.signature.name:undefined;
  const stats=assess(s,roll,throwDie);
  const {hero,foe,breakdown,effects,strike,enemyTechnique,playerShield,energyGain,burst,gainedStars,hits}=stats;
  const starsBefore=s.stars||0,name=deity(s);
  s.pending=undefined;
  s.lastRoll=hero;
  s.enemyLastRoll=foe;
  s.energy+=energyGain-(burst?5:0);
  r.hp=Math.min(r.maxHp,r.hp+stats.heal);
  const restored=r.hp-before.hero;
  s.enemyHp=strike.hpAfter;
  s.stars=starsBefore+gainedStars;
  s.fires=stats.fire.fires;
  s.sealedTotal=(s.sealedTotal||0)+stats.sealed;
  const counter=receive(stats.incoming,playerShield,r.hp,s.enemyHp>0,s.stars,s.divine);
  r.hp=counter.hpAfter;
  s.stars-=counter.starsLost||0;
  const exited=s.divine&&!s.stars?name:undefined;
  if(exited){
    s.divine=false;
    s.divineRefundTurns=0;
    effects.push({name:'退神',detail:exited+'归位'});
  }
  s.lastDamage=strike.loss;
  s.carry=exited?value(s,'armor','avatar','exitShield'):Math.min(counter.remaining,value(s,'armor','ward','carryCap'));
  if(!exited&&s.carry&&s.enemyHp>0&&r.hp>0)
    effects.push({name:'留盾',detail:`余盾 ${counter.remaining} 点，保留 ${s.carry} 点至下轮`});
  const need=value(s,'armor','seal','need');
  s.returnGuard=need&&stats.sealedAttacks>=need?value(s,'armor','seal','shield'):0;
  s.playerShield=s.carry;
  s.enemyShield=0;
  const spent=s.counterDice||0;
  chargeReturn(s,counter.absorbed+counter.loss+(counter.starsLost||0));
  const burn=hits.filter(h=>h.kind==='poison').reduce((n,h)=>n+h.impact.loss+h.impact.absorbed,0);
  const gain=crownReward(s,hero,stats.sealed,burn);
  if(gain)effects.push({name:'重投',detail:'次数 +'+gain});
  (s.guardLog||=[]).push({turn:s.turn,signature,hero:counter,foe:strike,sources:breakdown.guard,
    spent,charge:s.counterDice});
  s.report={effects,breakdown,signature,enemyTechnique,rerolls:roll.rerolls,
    turn:s.turn,hero,foe,before,after:{hero:r.hp,foe:s.enemyHp,energy:s.energy},
    heal:restored,energyGain,burst,triggered:[],strike,counter,hits,starsBefore,starsAfter:s.stars,
    gainedStars,entered:s.opening?.divine,exited,deity:name,deityGrade:name?s.gear.weapon.grade:undefined,
    startFire:!!s.opening?.fire,rerollGain:gain};
  s.over=r.hp<=0||s.enemyHp<=0;
  s.victory=s.enemyHp<=0;
  finishEnemyTurn(s,s.report);
  const faces=(dice:FaceResult[])=>dice.map(x=>(x.called?'[点]':x.sealed?'[封]':x.bonus?'[追]':'')+x.diceName+'·'+faceName(x.face)).join(' / ');
  s.lines.push(`第 ${s.turn} 回合　我方：${faces(hero)}`,`敌方：${faces(foe)}`);
  for(const e of effects)s.lines.push(e.name+' · '+e.detail);
  s.lines.push(`我攻 ${strike.raw}，敌挡 ${strike.absorbed}，失血 ${strike.loss}`,
    counter.acted?`敌攻 ${counter.raw}，我挡 ${counter.absorbed}，失血 ${counter.loss}`:'敌方已倒下，未反击。');
  advanceSignature(s);
  if(!s.over)s.turn++;
  return s.report;
}
export function combatPowerHint():string{
  return `当前强度 ${playerPower()} · 战斗骰 ${combatDicePool().length} 枚 · 器灵 ${activeSpirits().length} 颗`;
}
