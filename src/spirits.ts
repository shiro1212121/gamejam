import { DICE_MAP, ITEM_MAP } from './config';
import { qualityId } from './data/chestRules';
import { styledGear } from './data/gearDice';
import type { DiceDef, ItemDef, SaveData } from './types';

export const canOffer=(d:ItemDef)=>styledGear(d)&&d.lootLevel===5&&!!d.baseId&&!!DICE_MAP[d.diceIds?.[0]];

/** 键是原款 ID。同面异名可以同装，同一原款只收一次。 */
export function spiritDie(source:string):DiceDef|undefined {
  const d=ITEM_MAP[qualityId(source,5)];
  if(!canOffer(d)||d.baseId!==source)return;
  const die=DICE_MAP[d.diceIds[0]];
  return {...die,name:ITEM_MAP[source].name+'·器灵',spirit:source};
}
export function foundGold(s:SaveData){
  return !!s.spiritSeen||s.upgrades.technique>0||[...s.stash,...s.vault,...s.worn].some(i=>canOffer(ITEM_MAP[i.defId]));
}

/** 预检与保存分开。面板二次确认时用原 uid 和原款同时核实，绝不消耗别的同名装备。 */
export function offerPlan(s:SaveData,uid:string,source:string):SaveData|undefined {
  if(s.upgrades.technique<1||!spiritDie(source)||s.unlockedTechniques.includes(source))return;
  const lists=['stash','vault','worn'] as const;
  const matches=lists.flatMap(list=>s[list].filter(i=>i.uid===uid));
  if(matches.length!==1||matches[0].stack?.length)return;
  const d=ITEM_MAP[matches[0].defId];
  if(!canOffer(d)||d.baseId!==source)return;
  const next={...s,spiritSeen:true,unlockedTechniques:[...s.unlockedTechniques,source]};
  for(const list of lists)next[list]=s[list].filter(i=>i.uid!==uid);
  return next;
}
