import sheet from './taoyuan.json';
import { weapons, weaponPath } from './weapons';
import { castSheets } from './cast';
import type { GameConfig } from '../data/types';

export type ArtKey = keyof typeof sheet.files;
// 交接包可重复导入。常驻地图、营地和撤离界面共用朱漆箱的两张静帧。
function chestFrame(state:'open'|'closed'){
  return {path:'art/icons/taoyuan/props/lacquer-'+state+'.png',width:672,height:672,anchorUV:[.5,661/672]};
}
export const catalog = {...sheet.files,
  'props/chest-closed':chestFrame('closed'),'props/chest-open':chestFrame('open')};
export const catalogKeys = Object.keys(catalog) as ArtKey[];
export const roomArt = {
  wide:'art/scenes/taoyuan/room-b-paper.webp',
  square:'art/scenes/taoyuan/room-b-paper-square.webp',
  portrait:'art/scenes/taoyuan/room-b-paper-mobile.webp',
  meals:'art/scenes/taoyuan/hearth.svg',
  build:'art/scenes/taoyuan/scroll-stand.svg',
};
export const titleArt = {
  wide:'art/title/porch.webp',
  square:'art/title/porch-square.webp',
  portrait:'art/title/porch-mobile.webp',
  logo:'art/title/logo.webp',
  subtitle:'art/title/taoyuan.webp',
  horizon:'art/title/horizon.webp',
  knock:'art/title/gate.wav',
};
export const builtIn = new Set([...catalogKeys.flatMap(k => [sheet.files[k].path,catalog[k].path]), ...Object.keys(castSheets),
  ...Object.values(roomArt), ...Object.values(titleArt),
  ...weapons.flatMap(kind=>[weaponPath(kind),weaponPath(kind,true)])]);
export const tileKeys: ArtKey[] = ['tiles/01-blossom','tiles/02-dew','tiles/03-grass','tiles/04-cloud'];
const oldTiles = /^(?:art\/tiles\/(?:cangjing|guanghan|guanxing|huangquan|kunlun|leijie|longgong|taoyuan|xianshi|xiaoleiyin)\.png)$/;
export function chooseTile(map: string, id: string): ArtKey {
  let h = 13;
  for (const ch of map + '/' + id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return tileKeys[(h >>> 0) % tileKeys.length];
}

export function artPath(config: GameConfig, key: ArtKey): string {
  const old = config.layout.board;
  const scene = key === 'scenes/meadow' && old.sceneArt !== 'art/sky.webp' ? old.sceneArt : '';
  const actor = key === 'cast/girl' && old.heroArt !== 'art/character/player.png' ? old.heroArt : '';
  return config.assets?.overrides?.[key] || scene || actor || catalog[key].path;
}

export function tilePath(c: GameConfig, map: string, id: string, override?: string): string {
  if (override && !oldTiles.test(override)) return override;
  return artPath(c, chooseTile(map, id));
}

/** 资源库的使用统计和改名共用同一遍历。随包目录是编译期默认值，不能被编辑器改名删除。 */
export function visitArtRefs(c: GameConfig, visit: (obj: Record<string, any>, k: string) => void) {
  for (const row of [...c.items, ...c.ghosts, ...c.enemies]) visit(row, 'icon');
  for (const map of c.maps) for (const t of map.tiles) visit(t, 'art');
  for (const k of ['heroArt','sceneArt']) visit(c.layout.board, k);
  for (const map of [c.assets?.diceFaces, c.assets?.overrides, c.assets?.portraits]) {
    if (map) for (const k of Object.keys(map)) visit(map, k);
  }
}
