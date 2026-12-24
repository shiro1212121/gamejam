import { BASE, ENEMY_MAP, TECHNIQUE_MAP } from './config';
import type { BoardTile } from './types';

/** 怪物仍凭自己的骰面发动招式。永久器灵只能从金装中唤醒。 */
export function enemyPractice(tile:BoardTile) {
  if((tile.kind!=='enemy'&&tile.kind!=='gate')||tile.ring<BASE.techniqueStartRing)return;
  const def=ENEMY_MAP[tile.refId];
  const art=def?.techniqueId&&TECHNIQUE_MAP[def.techniqueId];
  if(art)return {art};
}
