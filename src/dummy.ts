import { DUEL, ITEM_MAP, UPGRADE_DEFS } from './config';
import { qualityId } from './data/chestRules';
import { createEmptyRun, G, makeItem, saveGame, startingHp, startingMana } from './state';
import { startCombat } from './combat';
import type { BoardTile, CombatState, SaveData } from './types';

export function challengeReady(s:SaveData=G.save){
  if(s.dummyDefeated||!UPGRADE_DEFS.every(u=>s.upgrades[u.key]===u.max))return false;
  return ['weapon','armor','shoes','trinket'].every(slot=>s.worn.some(it=>{
    const d=ITEM_MAP[it.defId];
    return d?.slot===slot&&d.grade===4&&d.lootLevel===5&&!!d.styleId;
  }));
}
export function countTaps(){
  let count=0,at=-Infinity;
  return (time:number)=>{
    count=time-at<=DUEL.dummy.intervalMs?count+1:1;
    at=time;
    if(count<DUEL.dummy.taps)return false;
    count=0;
    return true;
  };
}
/** 家中切磋没有地图出发记录、战利品格和撤离结算。 */
export function startChallenge(){
  if(G.run.active||!challengeReady())return;
  const hp=startingHp(),mana=startingMana();
  G.run={...createEmptyRun(),hp,maxHp:hp,mana,maxMana:mana};
  return startCombat({refId:'dummy',kind:'enemy',ring:2,tier:6} as BoardTile,true);
}
/** 结算和唯一击败标记一起落盘。只从开战时实际穿戴的武器、衣服中二选一。 */
export function awardChallenge(s:CombatState,random=Math.random) {
  if(!s?.dummy||!s.over||!s.victory||G.run.active||!challengeReady()||s.enemyHp>0)return;
  const item=s.gear[random()<.5?'weapon':'armor'];
  const red=item&&ITEM_MAP[qualityId(item.baseId,6)];
  if(!red||red.lootLevel!==6)return;
  G.save.vault.push(makeItem(red.id));
  G.save.dummyDefeated=true;
  s.rewardIds=[red.id];
  saveGame();
  return red;
}
