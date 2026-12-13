import {
  BARE_DICE, ENEMIES, ENEMY_MAP, FACE_ICON, FACE_LABEL, GHOST_MAP, ITEM_MAP, RINGS,
  diceByIds, fleeCostOf,
} from './config';
import { combatDicePool } from './board';
import { G, activeTechniques, bonuses, playerPower } from './state';
import { resolveTechniques } from './technique';
import type { BoardTile, CombatState, DiceDef, DiceFace } from './types';

/** 敌人的骰子池：配置里的骰子库 id；缺省退回一枚徒手攻击骰 */
function enemyDiceOf(ids?: string[], extra: DiceDef[] = []): DiceDef[] {
  const out = [...diceByIds(ids), ...extra];
  return out.length ? out : [BARE_DICE.attack];
}

/** 心魔的骰子 = 携带构筑上所有装备的骰子（道具定义里可带多枚） */
function gearDiceIds(gear?: string[]): string[] {
  return (gear || []).flatMap(id => ITEM_MAP[id]?.diceIds || []);
}

export function startCombat(tile: BoardTile): CombatState {
  const ring = tile.ring;
  const mul = RINGS[ring]?.mul ?? 1;
  let name = '', icon = '', hp = 20, attack = 5;
  let isBoss = false, isGhost = false, ghostGear: string[] | undefined;
  let rewardIds: string[] = [];
  let tier = tile.tier || 1 + ring;
  let enemyDice: DiceDef[] = [BARE_DICE.attack];

  // 敌人 / 心魔 / Boss / 奖励一律由格子上的显式引用决定，不再现场抽
  if (tile.kind === 'gate') {
    const boss = ENEMY_MAP[tile.refId || `boss${ring}`] || ENEMY_MAP.boss0;
    name = boss.name; icon = boss.icon; hp = boss.hp; attack = boss.attack ?? 0;
    tier = boss.tier;
    isBoss = true;
    rewardIds = tile.rewards || boss.rewards || [];
    enemyDice = enemyDiceOf(boss.diceIds);
  } else if (tile.kind === 'ghost') {
    const g = GHOST_MAP[tile.refId || ''] || Object.values(GHOST_MAP)[0];
    const power = playerPower();
    ghostGear = g.gear;
    name = g.name; icon = g.icon;
    // 强度匹配 + 硬上限，防止心魔随玩家 maxHp 等比膨胀（保留原有防线）
    hp = Math.min(g.hpCap, Math.round(g.hpBase + power * g.hpPerPower));
    // 心魔现在也掷骰，基础攻击只作一半保底，避免「骰子 + 满额固定攻击」双重膨胀
    attack = Math.round(Math.min(g.attackCap, Math.round(g.attackBase + power * g.attackPerPower)) * 0.5);
    tier = g.tier;
    isGhost = true;
    rewardIds = tile.rewards || g.rewards || [];
    enemyDice = enemyDiceOf([...gearDiceIds(g.gear), ...(g.diceIds || [])]);
  } else {
    const e = ENEMY_MAP[tile.refId || ''] || ENEMIES.find(x => !x.boss) || ENEMIES[0];
    name = e.name; icon = e.icon;
    hp = Math.round(e.hp * mul);
    attack = Math.round((e.attack ?? 0) * mul);
    tier = e.tier;
    rewardIds = tile.rewards || e.rewards || [];
    enemyDice = enemyDiceOf(e.diceIds);
  }
  rewardIds = [...rewardIds];

  // 把实际遭遇的敌人等级写回格子：撤退后的「绕开所需移动力」跟着这个敌人走
  tile.tier = tier;

  return {
    enemyName: name, enemyIcon: icon,
    enemyHp: hp, enemyMaxHp: hp, enemyAttack: attack,
    enemyDice, enemyLastRoll: [], enemyShield: 0,
    playerShield: 0, energy: 0, turn: 1,
    dice: combatDicePool(), lastRoll: [], lines: [],
    techniqueNames: activeTechniques().map(t => t.name),
    over: false, victory: false,
    isBoss, bossRing: ring, isGhost,
    tier, fleeCost: fleeCostOf(tier),
    ghostGear, rewardIds,
  };
}

function faceGlyph(f: DiceFace): string {
  return f.icon ? FACE_ICON[f.icon] : FACE_ICON.blank;
}
function faceName(f: DiceFace): string {
  return f.icon ? FACE_LABEL[f.icon] : FACE_LABEL.blank;
}

/**
 * 执行一个战斗回合。双方都掷骰：
 * 玩家骰面 → 伤害 / 护盾 / 回复 / 能量；敌人骰面 → 攻击（伤害）/ 防御（护盾）。
 * 心法在「玩家这一次攻击掷骰」上判定条件，命中后按公式追加伤害 / 护盾。
 */
export function rollTurn(s: CombatState): void {
  if (s.over) return;
  const b = bonuses();
  let dmg = 0, shieldGain = 0, heal = 0, energyGain = 0;
  const roll: { face: DiceFace; diceName: string }[] = [];

  for (const die of s.dice) {
    const face = die.faces[Math.floor(Math.random() * die.faces.length)];
    roll.push({ face, diceName: die.name });
    switch (face.icon) {
      case 'attack': dmg += 1 + b.atk; break;
      case 'crit': dmg += 2 + b.atk * 2; break;
      case 'defense': shieldGain += 1 + b.shield; break;
      case 'heal': heal += 1; break;
      case 'energy': energyGain += 1; break;
      // 资源图标在战斗里不产生效果
      default: break;
    }
  }
  s.lastRoll = roll;

  s.playerShield += shieldGain;
  s.energy += energyGain;
  G.run.hp = Math.min(G.run.maxHp, G.run.hp + heal);

  if (s.energy >= 5) {
    s.energy -= 5;
    dmg += 4;
    s.lines.push('<b>能量爆发</b>：额外 4 点伤害。');
  }

  // 心法：条件只看这次玩家掷出的骰面
  const tech = resolveTechniques(activeTechniques(), roll);
  dmg += tech.damage;
  s.playerShield += tech.shield;
  for (const f of tech.fired) s.lines.push(`<b>心法 · ${f.name}</b> 触发：${f.detail}。`);

  // 敌人也掷骰：攻击 / 暴击面转成伤害，防御面转成这回合的护盾
  const enemyRoll = s.enemyDice.map(die => ({
    face: die.faces[Math.floor(Math.random() * die.faces.length)], diceName: die.name,
  }));
  s.enemyLastRoll = enemyRoll;
  let incoming = s.enemyAttack;
  s.enemyShield = 0;
  for (const r of enemyRoll) {
    if (r.face.icon === 'attack') incoming += 1;
    else if (r.face.icon === 'crit') incoming += 2;
    else if (r.face.icon === 'defense') s.enemyShield += 1;
  }
  const blocked = Math.min(s.enemyShield, dmg);
  dmg = Math.max(0, dmg - blocked);

  s.enemyHp = Math.max(0, s.enemyHp - dmg);
  const hits = roll.filter(x => x.face.icon === 'attack' || x.face.icon === 'crit').length;
  s.lines.push(`第 ${s.turn} 回合：投出 ${roll.length} 枚战斗骰，${hits} 个攻击图标 → <b>${dmg}</b> 伤害${shieldGain ? `、${shieldGain} 护盾` : ''}${blocked ? `（敌方护盾挡下 ${blocked}）` : ''}。`);
  s.lines.push(`　${roll.map(r => `${r.diceName}${faceGlyph(r.face)}`).join(' · ')}　<small style="color:#5d7686">（${roll.map(r => faceName(r.face)).join(' / ')}）</small>`);
  s.lines.push(`　${s.enemyName} 掷骰：${enemyRoll.map(r => `${r.diceName}${faceGlyph(r.face)}`).join(' · ')} → 攻击 ${incoming}${s.enemyShield ? ` / 护盾 ${s.enemyShield}` : ''}`);

  if (s.enemyHp <= 0) {
    s.over = true; s.victory = true;
    s.lines.push(`<b>${s.enemyName} 倒下了。</b>`);
    return;
  }

  const absorbed = Math.min(s.playerShield, incoming);
  s.playerShield -= absorbed;
  incoming -= absorbed;
  G.run.hp = Math.max(0, G.run.hp - incoming);
  s.lines.push(`${s.enemyName} 反击：<b>${incoming}</b> 点伤害${absorbed ? `（护盾吸收 ${absorbed}）` : ''}。`);
  s.playerShield = 0; // 护盾每回合清零
  s.enemyShield = 0;

  if (G.run.hp <= 0) {
    s.over = true; s.victory = false;
    s.lines.push('<b>你倒在了雾里。</b>');
    return;
  }
  s.turn += 1;
}

export function combatPowerHint(): string {
  return `当前强度 ${playerPower()} · 战斗骰 ${combatDicePool().length} 枚 · 心法 ${activeTechniques().length} 门`;
}
