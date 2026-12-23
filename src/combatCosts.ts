import { BASE } from './config';
import { G, manaSaveChance } from './state';

/** 撤退先付伤害，最低剩 1 点。之后如果早已空灵，行动代价仍可致死。 */
export function hpAfterRetreat(hp:number,damage:number){
  return Math.max(1,hp-damage);
}

/** 不模拟省灵抽签。只列出实际可能发生的分支，不含本轮敌我出手。 */
export function actionOutcomes(hp:number,mana:number,save:number,retreatDamage?:number) {
  const fleeing=retreatDamage!==undefined;
  const before=fleeing?hpAfterRetreat(hp,retreatDamage):hp;
  const cost=fleeing?BASE.manaCostFlee:BASE.manaCostCombat;
  const saved=cost===0&&mana>0?0:Math.max(0,Math.min(100,save));
  const hunger=mana<=0?BASE.manaStarveDamage:0;
  const paid={hp:Math.max(0,before-hunger),mana:Math.max(0,mana-cost),chance:100-saved};
  const outcomes=[paid,{hp:before,mana,chance:saved}].filter(o=>o.chance>0);
  const fatal=outcomes.reduce((n,o)=>n+(o.hp===0?o.chance:0),0);
  return {outcomes,fatal,damage:hp-before,hunger:saved===100?0:hunger};
}

export function combatCosts(damage:number){
  const {hp,mana}=G.run,save=manaSaveChance();
  return {fight:actionOutcomes(hp,mana,save),retreat:actionOutcomes(hp,mana,save,damage)};
}
