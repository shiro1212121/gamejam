import { activeMap, CONFIG } from '../config';
import { G, homeUnlocked } from '../state';
import { arrivalArt } from '../render/arrival';
import { hasManualSave } from '../ui/bed';
import { heldWeapon } from './held';
import { readyPicture } from './images';
import { roomArt, tileKeys, tilePath, titleArt } from './refs';
import { art } from './resolve';
import { weaponPath } from './weapons';

const matches = (query: string) => matchMedia(query).matches;

// 和标题页的 --porch、房间的 <picture> 一一对应。横竖屏切换后再确认一次。
function startupArt(canLoad: boolean) {
  const porch = matches('(max-aspect-ratio:3/4)') ? titleArt.portrait
    : matches('(max-aspect-ratio:13/10)') ? titleArt.square : titleArt.wide;
  const title = new Set([porch, titleArt.logo, titleArt.subtitle, art('cast/girl')]);
  const paths = new Set<string>(title);
  if (canLoad) {
    paths.add(roomArt.wide); // 推门时看向书桌
    if (matches('(min-aspect-ratio:4/5) and (max-aspect-ratio:5/4)')) paths.add(roomArt.square);
    else if (matches('(max-aspect-ratio:1/1)')) paths.add(roomArt.portrait);
    if (homeUnlocked('meals')) paths.add(roomArt.meals);
    if (homeUnlocked('build')) paths.add(roomArt.build);
  }
  if (!G.save.introSeen) {
    // 即使推门后立即跳过片头，落地演出、地块和界面也要能一起出现。
    paths.add(titleArt.horizon);
    for (const path of arrivalArt) paths.add(path);
    for (const key of ['scenes/meadow', ...tileKeys, 'props/bag', 'hud/heart', 'hud/spirit',
      'props/chest-closed', 'hud/arrow', 'hud/alert', 'cast/g1', 'cast/g2'] as const) paths.add(art(key));
    const map = activeMap();
    for (const tile of map.tiles) {
      if (tile.kind === 'start') paths.add(tilePath(CONFIG, map.id, tile.id, tile.art));
    }
  }
  const weapon = heldWeapon();
  if (weapon) paths.add(weaponPath(weapon));
  return { title, paths };
}

export async function loadStartupArt(
  progress: (done: number, total: number) => void,
  askRetry: (count: number) => Promise<void>,
) {
  const loaded = new Set<string>();
  const canLoad = G.save.introSeen || hasManualSave();
  while (true) {
    const { title, paths } = startupArt(canLoad);
    const pending = [...paths].filter(path => !loaded.has(path));
    if (!pending.length) {
      progress(paths.size, paths.size);
      return;
    }
    let done = paths.size - pending.length;
    progress(done, paths.size);
    await Promise.all(pending.map(async path => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await readyPicture(path, title.has(path));
        } catch (error) {
          if (attempt) {
            console.warn('资源未能加载', path, error);
            return;
          }
          await new Promise(resolve => window.setTimeout(resolve, 450));
          continue;
        }
        loaded.add(path);
        // 最后一项完成后再核对当前屏幕方向，避免旋转手机时提前报 100%。
        if (++done < paths.size) progress(done, paths.size);
        return;
      }
    }));
    const current = startupArt(canLoad).paths;
    const missing = pending.filter(path => !loaded.has(path) && current.has(path));
    if (missing.length) await askRetry(missing.length);
  }
}
