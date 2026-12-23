import {
  BARE_DICE, DICE_MAP, ENEMIES, ENEMY_MAP, FACE_LABEL, GHOST_MAP, ITEM_MAP, RINGS,
  diceByIds, fleeCostOf,
} from './config';
import { combatDicePool } from './board';
import { G, activeTechniques, playerPower } from './state';
import { advanceSignature, foePool, prepareSignature, signatureTurn } from './signature';
import { styleRanks, trainingBonus, combatRetries, worn } from './progression';
import {
  addSource, applyStyles, castHero, chargeCounter, enemyPips, icons, isLimitedStyle, nextDice,
  tickPoison, totalOf, type EffectCue,
} from './schools';
import { enemyPractice } from './discovery';
import { resolveTechniques, type TechniqueResult } from './technique';
import type { BoardTile, CombatBreakdown, CombatRoll, CombatState, DiceDef, DiceFace, FaceResult, Impact, TurnReport } from './types';

/** 敌人的骰子池：配置里的骰子库 id；缺省退回一枚徒手攻击骰 */
function enemyDiceOf(ids?: string[], extra: DiceDef[] = []): DiceDef[] {
  const out = [...diceByIds(ids), ...extra].filter(d=>d.type==='attack'||d.type==='defense');
  return out.length ? out : [BARE_DICE.attack];
}

/** 心魔的骰子 = 携带构筑上所有装备的骰子（道具定义里可带多枚） */
function gearDiceIds(gear?: string[]): string[] {
  return (gear || []).flatMap(id => ITEM_MAP[id]?.diceIds || []);
}

export function startCombat(tile: BoardTile): CombatState {
  const ring = tile.ring;
  const mul = RINGS[ring]?.mul ?? 1;
  let name = '', icon = '', hp = 20, retreatDamage = 1;
  let signature:CombatState['signature'];
  let isBoss = false, isGhost = false, ghostGear: string[] | undefined;
  let rewardIds: string[] = [];
  let tier = tile.tier || 1 + ring;
  let enemyDice: DiceDef[] = [BARE_DICE.attack];

  // 敌人 / 心魔 / Boss / 奖励一律由格子上的显式引用决定，不再现场抽
  if (tile.kind === 'gate') {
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

  const arts=activeTechniques(),gear=worn();
  const practice=enemyPractice(tile);
  const enemyTechnique=practice?.art;
  const state:CombatState={
    enemyTechnique,techniqueChance:practice?.chance,
    // 带重投护盾的怪物也有一次主动重投机会，只重投空骰。
    enemyRerollsLeft:enemyTechnique?.combatRerolls||(enemyTechnique?.rerollShield?1:0),
    foeId: tile.refId || '', enemyName: name, enemyIcon: icon,
    enemyHp: hp, enemyMaxHp: hp, retreatDamage,
    enemyDice, signature, enemyLastRoll: [], enemyShield: 0,
    playerShield: 0, energy: 0, turn: 1,
    dice: combatDicePool(gear), lastRoll: [], lines: [],
    styles: styleRanks(gear,arts),
    limitedWard:isLimitedStyle('ward',gear),limitedCounter:isLimitedStyle('counter',gear),
    techniqueNames: arts.map(t=>t.name),
    rerollsLeft: arts.reduce((n,t)=>n+(t.combatRerolls||0),combatRetries()),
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

/** 一轮只投一次双方的基础骰。神临在确认出手时才减少持续回合。 */
export function prepareCombatRoll(s:CombatState) {
  if(s.over||s.pending)return;
  const hero=nextDice(s).map(throwDie);
  if(s.divineTurns)for(const d of hero)d.divine=true;
  const foe=foePool(s).map(throwDie);
  const blanks=foe.filter(d=>!d.face.icon&&!d.face.extra);
  const foeRerolled=s.enemyRerollsLeft>0&&blanks.length>0;
  if(foeRerolled){
    for(const blank of blanks)Object.assign(blank,throwDie(blank.die));
    s.enemyRerollsLeft--;
  }
  s.pending={hero,foe,foeRerolled,rerolls:0,changed:[]};
}

/** 同批可选多枚。先检查整批，非法下标、重复下标和空选择都不扣次数。 */
export function rerollCombat(s:CombatState,indices:readonly number[]) {
  const roll=s.pending;
  if(!roll||s.over||!(s.rerollsLeft>0)||!indices.length||new Set(indices).size!==indices.length)return false;
  if(indices.some(i=>!Number.isInteger(i)||!roll.hero[i]))return false;
  for(const i of indices){
    const old=roll.hero[i];
    roll.hero[i]={...old,...throwDie(old.die)};
  }
  roll.changed=[...indices];
  roll.rerolls++;
  s.rerollsLeft--;
  return true;
}

/** 同一击的起盾、格挡、穿透和余盾分开记录。出手前已倒下时不消耗对手的盾。 */
function resolveImpact(raw:number,guard:number,hpBefore:number,acted=true): Impact {
  const absorbed=acted?Math.min(guard,raw):0;
  const loss=acted?Math.min(hpBefore,Math.max(0,raw-absorbed)):0;
  return {raw,guard,absorbed,remaining:guard-absorbed,loss,hpBefore,hpAfter:hpBefore-loss,acted};
}

/** 选骰与实际出手共用。预览传战斗状态副本、不传骰子生成器，确定的升级仍参与计数。 */
function rollStats(s:CombatState,pending:CombatRoll,throwBonus?:typeof throwDie){
  const {rerolls,foeRerolled}=pending;
  const effects:EffectCue[]=[];
  const breakdown:CombatBreakdown={
    attack:[],guard:[],converted:0,counterLimit:0,
    comboChases:0,critChases:0,critUpgraded:false,techniqueStar:false,
  };
  const hero=castHero(s,pending.hero,throwBonus,effects,breakdown);
  const foe=pending.foe.map(d=>({...d}));
  let swords=0,crits=0,chase=0,shieldIcons=0,heal=0,energyGain=0;
  for(const {face,bonus} of hero)for(const icon of icons(face)){
    switch(icon) {
      case 'attack':if(bonus)chase++;else swords++;break;
      case 'crit':crits++;break;
      case 'defense':shieldIcons++;break;
      case 'heal':heal++;break;
      case 'energy':energyGain++;break;
    }
  }
  const training=trainingBonus(swords+chase+2*crits);
  const burst=s.energy+energyGain>=5?4:0;
  addSource(breakdown.attack,'剑',swords);
  addSource(breakdown.attack,'暴击',2*crits);
  addSource(breakdown.attack,'追投',chase);
  addSource(breakdown.attack,'练剑',training.atk);
  addSource(breakdown.attack,'爆发',burst);
  addSource(breakdown.guard,'骰面',shieldIcons);
  const arts=activeTechniques();
  // 神临的额外星仅供心法读取，不进入实骰、运势、攒星或追投。
  const forArt:{face:DiceFace}[]=breakdown.techniqueStar?[...hero,{face:{icon:'star'}}]:hero;
  const tech:TechniqueResult={damage:0,shield:0,fired:[]};
  for(const art of arts){
    const one=resolveTechniques([art],forArt);
    tech.damage+=one.damage;
    tech.shield+=one.shield;
    tech.fired.push(...one.fired);
    addSource(breakdown.attack,art.name,one.damage);
    addSource(breakdown.guard,art.name,one.shield);
  }
  applyStyles(s,hero,foe,breakdown,shieldIcons+Math.min(1,tech.shield),effects);
  // 按主动重投的批次发放，不能因多选、自动追投或重复预览而多领。
  let extraShield=0;
  for(const t of arts){
    const amount=rerolls*(t.rerollShield||0);
    if(amount){
      extraShield+=amount;
      addSource(breakdown.guard,t.name+'·重投',amount);
      effects.push({name:t.name,detail:`重投 ${rerolls} 次 · 盾 +${amount}`});
    }
  }
  let incoming=0,enemyShield=0;
  for(const die of foe) {
    if(die.sealed)continue;
    const pips=enemyPips(die);
    incoming+=pips.damage;
    enemyShield+=pips.guard;
  }
  // 玩家封印先结算。怪物只用尚未封掉的骰面，和玩家共用同一份心法公式。
  const art=s.enemyTechnique;
  let enemyTechnique:TurnReport['enemyTechnique'];
  if(art){
    const live=foe.filter(d=>!d.sealed);
    const fired=live.length?resolveTechniques([art],live):undefined;
    const shield=foeRerolled?(art.rerollShield||0):0;
    incoming+=fired?.damage||0;
    enemyShield+=(fired?.shield||0)+shield;
    const detail=[foeRerolled?'空面重投':'',shield?'护盾 +'+shield:'',fired?.fired[0]?.detail].filter(Boolean).join('、');
    if(detail)enemyTechnique={name:art.name,detail};
  }
  return {hero,foe,effects,breakdown,power:totalOf(breakdown.attack),incoming,enemyShield,enemyTechnique,
    playerShield:totalOf(breakdown.guard),extraShield,poison:s.poison||0,
    tech,training,shieldIcons,heal,energyGain,burst};
}

export function previewCombatRoll(s:CombatState) {
  const roll=s.pending;
  if(!roll)return;
  return rollStats({...s},roll);
}

export function rollTurn(s:CombatState):TurnReport|undefined {
  if(s.over||!s.pending)return;
  const roll=s.pending;
  s.pending=undefined;
  const r=G.run;
  const before={hero:r.hp,foe:s.enemyHp,energy:s.energy};
  const signature=signatureTurn(s)===s.turn ? s.signature.name : undefined;
  const stored=s.charge||0;
  const {hero,foe,effects,breakdown,power,incoming,enemyShield,enemyTechnique,playerShield,
    extraShield,tech,training,shieldIcons,heal,energyGain,burst}=rollStats(s,roll,throwDie);
  s.lastRoll=hero;
  s.enemyLastRoll=foe;
  s.playerShield=playerShield;
  s.enemyShield=enemyShield;
  s.energy+=energyGain-(burst?5:0);
  r.hp=Math.min(r.maxHp,r.hp+heal);
  const restored=r.hp-before.hero;
  const strike=resolveImpact(power,s.enemyShield,s.enemyHp);
  s.enemyHp=strike.hpAfter;
  const venom=tickPoison(s,effects);
  const counter=resolveImpact(incoming,s.playerShield,r.hp,s.enemyHp>0);
  r.hp=counter.hpAfter;
  const spent=stored-(s.charge||0);
  chargeCounter(s,counter,effects,breakdown.counterLimit);
  (s.guardLog ||= []).push({
    turn:s.turn,signature,hero:counter,foe:strike,
    icons:shieldIcons,technique:tech.shield+extraShield,
    venom:venom?.loss||0,spent,charge:s.charge||0,
  });
  s.report={
    effects,breakdown,venom,signature,enemyTechnique,rerolls:roll.rerolls,
    turn:s.turn,hero,foe,before,after:{hero:r.hp,foe:s.enemyHp,energy:s.energy},
    heal:restored,energyGain,burst,triggered:tech.fired.map(({name,detail})=>({name,detail})),strike,counter,
  };
  const guardText=(x:Impact)=>`起盾 ${x.guard}，挡下 ${x.absorbed}，余盾 ${x.remaining}`;
  const faces=(roll:FaceResult[])=>roll.map(x=>`${x.sealed?'[封]':x.bonus?'[追]':x.divine?'[神]':''}${x.diceName}·${faceName(x.face)}`).join(' / ');
  s.lines.push(`第 ${s.turn} 回合${roll.rerolls?' · 重投 '+roll.rerolls+' 次':''}　我方：${faces(hero)}`,`敌方${signature?' · '+signature:''}：${faces(foe)}`);
  if(enemyTechnique)s.lines.push('敌方心法 · '+enemyTechnique.name+'　'+enemyTechnique.detail);
  if(training.atk)s.lines.push('练剑 · 本轮总攻 +1');
  if(restored||energyGain||burst)s.lines.push(`回复 ${restored}，能量 +${energyGain}${burst?'，爆发 +'+burst:''}`);
  for(const {name,detail} of tech.fired)s.lines.push(`心法 · ${name}　${detail}`);
  for(const {name,detail,note} of effects)s.lines.push([name,detail,note].filter(Boolean).join(' · '));
  const sources=(rows:CombatBreakdown['attack'])=>rows.map(r=>r.name+' '+r.value).join(' ＋ ')||'0';
  s.lines.push(`我方攻 ${power}（${sources(breakdown.attack)}）　盾 ${playerShield}（${sources(breakdown.guard)}）`);
  s.lines.push(`我攻 ${power}　敌方${guardText(strike)}，失血 ${strike.loss}`);
  if(venom)s.lines.push(`另结蚀伤 ${venom.loss}，敌方余下 ${venom.hpAfter} 气血。`);
  if(counter.acted) {
    s.lines.push(`敌攻 ${incoming}　我方${guardText(counter)}，失血 ${counter.loss}`);
    s.playerShield=0;s.enemyShield=0;
  }else s.lines.push('敌方已倒下，未反击。');
  s.over=r.hp<=0||s.enemyHp<=0;
  s.victory=s.enemyHp<=0;
  advanceSignature(s);
  if(!s.over)s.turn++;
  return s.report;
}

export function combatPowerHint(): string {
  return `当前强度 ${playerPower()} · 战斗骰 ${combatDicePool().length} 枚 · 心法 ${activeTechniques().length} 门`;
}
