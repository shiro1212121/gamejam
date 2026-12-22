import { G, defOf } from '../state';
import type { ItemDef } from '../types';
import { weaponByStyle, type Weapon } from './weapons';

export const weaponNames:Record<Weapon,string>={sword:'仙剑',mirror:'八卦镜',talisman:'符箓',token:'令牌'};

/** 图标、纸偶和动作以实际武器槽为准。流派和品质变体沿用原款的武器种类。 */
export function weaponOf(item?:ItemDef):Weapon|undefined {
  if(item?.slot!=='weapon')return;
  if(item.styleId)return weaponByStyle[item.styleId];
  return (Object.keys(weaponNames) as Weapon[]).find(k=>item.icon===weaponNames[k]||item.name.includes(weaponNames[k]));
}
export function heldWeapon():Weapon|undefined {
  const item=G.run.active?G.run.equipped.weapon:G.save.worn.find(i=>defOf(i).slot==='weapon');
  return item?weaponOf(defOf(item)):undefined;
}
