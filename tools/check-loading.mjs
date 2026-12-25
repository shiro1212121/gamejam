/** 模拟首屏图像解码，不联网，也不读写浏览器存档。 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ configFile:false, appType:'custom', logLevel:'error',
  server:{ middlewareMode:true, hmr:false, ws:false, watch:null }, optimizeDeps:{ noDiscovery:true } });
const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
try {
  const { G, makeItem } = await load('state');
  const { titleArt, roomArt, catalog } = await load('art/refs');
  const { loadStartupArt } = await load('art/startup');
  const { picture } = await load('art/images');
  const { weaponPath } = await load('art/weapons');
  const hero = catalog['cast/girl'].path;
  const requests = new Map(), progress = [], warnings = [];
  let ratio = 16 / 9, retries = 0, release;
  const hold = new Promise(resolve => { release = resolve; });
  globalThis.matchMedia = query => ({
    matches: [...query.matchAll(/(max|min)-aspect-ratio:(\d+)\/(\d+)/g)]
      .every(([,dir,x,y]) => dir === 'max' ? ratio <= x/y : ratio >= x/y)
  });
  globalThis.window = { setTimeout, clearTimeout };
  globalThis.Image = class {
    set src(url) {
      this.path = url.replace(/^\.?\//, '');
      this.attempt = (requests.get(this.path) || 0) + 1;
      requests.set(this.path, this.attempt);
    }
    async decode() {
      if (this.path === hero) await hold;
      if (this.path === titleArt.logo && this.attempt === 1) throw Error('模拟连接中断');
      if (this.path === titleArt.subtitle && !retries) throw Error('模拟图片损坏');
      this.complete = true;
      this.naturalWidth = 1;
    }
    removeAttribute() { this.complete = false; }
  };
  const record = (n, total) => progress.push(n / total);
  const first = loadStartupArt(record, async count => {
    assert.equal(count, 1);
    assert.ok(!progress.includes(1));
    assert.equal(requests.get(titleArt.subtitle), 2);
    retries++;
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(progress.at(-1) > 0 && progress.at(-1) < 1);
  assert.equal(picture(hero), null);
  // 等主角期间旋转屏幕，必须等竖版门楼也可用才进入游戏。
  ratio = 9 / 16;
  release();
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try { await first; } finally { console.warn = warn; }
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0][1], titleArt.subtitle);
  assert.equal(retries, 1);
  assert.equal(requests.get(titleArt.logo), 2);
  assert.equal(requests.get(titleArt.subtitle), 3);
  assert.equal(requests.get(titleArt.wide), 1);
  assert.equal(requests.get(titleArt.portrait), 1);
  assert.equal(progress.filter(n => n === 1).length, 1);
  assert.ok(picture(hero)?.complete);
  assert.equal(requests.get(hero), 1);
  assert.ok(requests.has('art/opening/flight.webp') && requests.has('art/opening/kick.webp'));
  assert.ok(requests.has(catalog['scenes/meadow'].path));
  assert.ok(!requests.has(catalog['scenes/court'].path) && !requests.has(roomArt.wide));
  assert.ok(!G.save.introSeen && G.save.runs === 0);
  // 回家前必须准备好已解锁的家具和当前武器，其他武器不占用启动带宽。
  G.save.introSeen = true;
  G.save.upgrades.cooking = G.save.upgrades.technique = 1;
  G.save.worn = [makeItem('ty_ward_weapon1')];
  ratio = 1;
  progress.length = 0;
  await loadStartupArt(record, () => assert.fail('已有存档不应加载失败'));
  assert.equal(progress.at(-1), 1);
  for (const path of [roomArt.wide, roomArt.square, roomArt.meals, roomArt.build, titleArt.square, weaponPath('mirror')]) {
    assert.equal(requests.get(path), 1, path);
  }
  assert.ok(!requests.has(roomArt.portrait) && !requests.has(weaponPath('sword')));
  for (const path of requests.keys()) assert.ok(existsSync('public/' + path), '缺少随包文件 ' + path);
  console.log('加载页通过 · 等待解码、失败重试、共用缓存、旋转屏幕与旧档房间');
} finally {
  await vite.close();
}
