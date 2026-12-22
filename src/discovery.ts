import { BASE, ENEMY_MAP, TECHNIQUE_MAP } from './config';
import { G, saveGame } from './state';
import type { BoardTile, CombatState } from './types';

/** 以实际所在圈层与本格抽到的敌人为准。旅人、剧情和提前放进桃溪的怪物不传功。 */
export function enemyPractice(tile:BoardTile) {
  if((tile.kind!=='enemy'&&tile.kind!=='gate')||tile.ring<BASE.techniqueStartRing)return;
  const def=ENEMY_MAP[tile.refId];
  const art=def?.techniqueId&&TECHNIQUE_MAP[def.techniqueId];
  if(!art||!(def.techniqueChance>0))return;
  return {art,chance:def.techniqueChance};
}

/** 胜负确定时单独抽一次，和关闭弹窗、物品掉落、背包格数、撤离均无关。 */
export function learnAfterVictory(s:CombatState,random=Math.random) {
  const {run,save}=G;
  const tile=run.board[run.cur];
  if(!s.over||!s.victory||s.enemyHp>0||s.isGhost||s.techniqueChecked||!s.enemyTechnique||
    !run.active||run.hp<=0||!tile||tile.cleared||tile.bypassed||tile.refId!==s.foeId)return false;
  const practice=enemyPractice(tile);
  if(!practice||practice.art.id!==s.enemyTechnique.id)return false;
  s.techniqueChecked=true;
  const id=practice.art.id;
  if(save.unlockedTechniques.includes(id)||random()*100>=s.techniqueChance)return false;
  save.unlockedTechniques.push(id);
  save.upgrades.technique=Math.max(1,save.upgrades.technique);
  s.learnedTechnique=id;
  (run.newTechniques??=[]).push(id);
  saveGame();
  return true;
}
