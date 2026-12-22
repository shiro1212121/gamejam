import { weaponPath, weapons } from './weapons';
import { assetUrl } from '../config';
import { art } from './resolve';
import { catalog, catalogKeys } from './refs';
import type { ArtKey } from './refs';

const cache = new Map<string, HTMLImageElement>();
let revision = 0;
export function imageRevision() { return revision; }
export function picture(path: string) {
  if (!path) return null;
  let img = cache.get(path);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onload = img.onerror = () => { revision++; };
    img.src = assetUrl(path);
    cache.set(path, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
export function sprite(k: ArtKey) {
  return picture(art(k)) || picture(catalog[k].path);
}
export function warmArt() {
  for (const key of catalogKeys) sprite(key);
  // 先备好不同武器的小立绘，换装时无需等待第一个动作再加载。
  for(const kind of weapons)picture(weaponPath(kind));
}
export type Ctx = CanvasRenderingContext2D;
export const ink='#22253e', paper='#fffbf1', jade='#236b53', red='#ab363f', gold='#e6b957';
export function cover(ctx: Ctx, key: 'scenes/meadow' | 'scenes/court', w: number, h: number) {
  const bg = sprite(key);
  if (!bg) { ctx.fillStyle = '#cee3b8';ctx.fillRect(0,0,w,h); return; }
  const ratio = Math.max(w/bg.width, h/bg.height), sw = bg.width*ratio, sh = bg.height*ratio;
  ctx.drawImage(bg,(w-sw)*.5,(h-sh)*.5,sw,sh);
}
export function stamp(ctx: Ctx, k: ArtKey, x: number, y: number, w: number) {
  const img = sprite(k);
  if (!img) return;
  const h = w*img.height/img.width;
  ctx.drawImage(img,x-w/2,y-h/2,w,h);
}
