// 此入口不要静态导入游戏或它的样式。即使主包还在路上，HTML 内的加载页也能先绘制。
const loading = document.getElementById('loading')!;
const app = document.getElementById('app')!;
const label = document.getElementById('load-label')!;
const track = document.getElementById('load-track')!;
const bar = document.getElementById('load-bar')!;
const value = document.getElementById('load-value')!;
const retry = document.getElementById('load-retry')!;
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

function progress(done: number, total: number) {
  const pct = Math.floor(100 * done / total);
  track.setAttribute('aria-valuenow', String(pct));
  value.textContent = pct + '%';
  bar.style.width = pct + '%';
}

function problem(message: string) {
  loading.dataset.error = '';
  label.textContent = '桃源路起雾了';
  value.textContent = message;
}

// 只重试缺失的图片，已成功解码的内容和玩家的存档都留在原处。
function askRetry(count: number) {
  problem(count + ' 项资源加载失败，请检查网络');
  return new Promise<void>(resolve => {
    retry.onclick = e => {
      e.preventDefault();
      retry.onclick = null;
      delete loading.dataset.error;
      label.textContent = '正在前往桃源';
      resolve();
    };
  });
}

async function start() {
  const { boot, loadStartupArt } = await import('./main');
  loading.dataset.started = '';
  if (import.meta.env.DEV && location.href === 'about:srcdoc') {
    // 试武场和引导检查有自己的启动流程与隔离存档。
    loading.remove();
    app.inert = false;
    boot();
    return;
  }
  await loadStartupArt(progress, askRetry);
  boot();
  // 让本次解码的底图、SVG 里的角色和按钮一起完成首帧布局，再撤去遮罩。
  await frame();
  await frame();
  loading.dataset.ready = '';
  app.inert = false;
  document.querySelector<HTMLElement>('.cover')?.focus({preventScroll:true});
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) loading.remove();
  else window.setTimeout(() => loading.remove(), 330);
}

start().catch(error => {
  console.error('游戏启动失败', error);
  loading.dataset.started = '';
  problem('游戏启动失败，请检查网络');
});
