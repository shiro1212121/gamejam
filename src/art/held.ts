import { G, defOf } from '../state';
import { art } from './resolve';
import { catalog } from './refs';
import { weaponByStyle, type Weapon } from './weapons';

/** 只看手中武器。保留编辑器自定义主角及无流派旧装备的原纸偶。 */
export function heldWeapon():Weapon | undefined {
  const item=G.run.active && G.run.equipped.weapon;
  if(!item || art('cast/girl')!==catalog['cast/girl'].path)return;
  const style=defOf(item)?.styleId;
  return style ? weaponByStyle[style] : undefined;
}
