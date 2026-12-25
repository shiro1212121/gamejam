import { weaponPath, weapons } from './weapons';
import { assetUrl } from '../config';
import { art } from './resolve';
import { catalog, catalogKeys } from './refs';
import type { ArtKey } from './refs';

const cache = new Map<string, HTMLImageElement>();
let revision = 0;
export function imageRevision() { return revision; }
function requestPicture(path: string, priority: 'auto' | 'high' | 'low' = 'auto') {
  let img = cache.get(path);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.fetchPriority = priority;
    img.onload = img.onerror = () => { revision++; };
    img.src = assetUrl(path);
    cache.set(path, img);
  }
  return img;
}
/** 进入首屏前等待图像解码。超时或损坏的对象不能留在画布缓存里。 */
export async function readyPicture(path: string, high: boolean) {
  const img = requestPicture(path, high ? 'high' : 'auto');
  let timer: number;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('加载超时')), 15000);
    });
    await Promise.race([img.decode(), timeout]);
    if (!img.naturalWidth) throw new Error('图片不可用');
  } catch (error) {
    if (cache.get(path) === img) cache.delete(path);
    img.removeAttribute('src');
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}
export function picture(path: string) {
  if (!path) return null;
  const img = requestPicture(path);
  return img.complete && img.naturalWidth > 0 ? img : null;
}
export function sprite(k: ArtKey) {
  return picture(art(k)) || picture(catalog[k].path);
}
export function warmArt() {
  for (const key of catalogKeys) requestPicture(art(key), 'low');
  for (const kind of weapons) requestPicture(weaponPath(kind), 'low');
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
