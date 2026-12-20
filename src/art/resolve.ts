import { CONFIG, assetUrl } from '../config';
import { artPath, catalog, tilePath } from './refs';
import type { ArtKey } from './refs';
import type { BoardTile } from '../types';

export const art = (k: ArtKey) => artPath(CONFIG, k);
export const artSrc = (k: ArtKey) => assetUrl(art(k));
export const floorArt = (map: string, t: BoardTile) => tilePath(CONFIG, map, t.defId, t.art);
export function portrait(id: string) { return CONFIG.assets?.portraits?.[id] || ''; }
export function anchor(k: ArtKey, scene: 'map' | 'battle') {
  const pose = catalog[k] as {anchorUV?:number[]; anchorBySceneUV?:Record<string, number[]>};
  return pose.anchorBySceneUV?.[scene] ?? pose.anchorUV ?? [.5,1];
}
