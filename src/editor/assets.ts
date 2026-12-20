import { itemSign, itemSigns } from '../art/itemSigns';
import { builtIn, visitArtRefs } from '../art/refs';
import { castSheets } from '../art/cast';
import { state, touch, notify } from './store';
import { esc } from './fields';
import { FACE_LABEL } from './schema';

export type AssetCategory = 'icons' | 'dice' | 'tiles' | 'scenes' | 'heroes';
export interface AssetFile {
  path: string;
  name: string;
  category: AssetCategory;
  size: number;
  mtime: number;
}

export const ASSET_CATS: { key: AssetCategory; label: string; hint: string }[] = [
  { key: 'icons', label: '道具图标', hint: '道具 / 敌人 / 心魔的图标，建议透明底正方形' },
  { key: 'dice', label: '骰面', hint: '骰子各面的美术图，按语义图标类型映射（攻击 / 防御 / 移动 / 搜集 / 治疗 / 暴击 / 能量）' },
  { key: 'tiles', label: '地块样式', hint: '桃源格 640×396，格面中心 (320,176)，步距 302×170' },
  { key: 'scenes', label: '背景底图', hint: '棋盘场景底图，按画布铺满裁切' },
  { key: 'heroes', label: '角色小人', hint: '角色透明立绘。桃源增补图集含四个姿势，仅用于敌人和旅人' },
];
const CAT_LABEL: Record<AssetCategory, string> = {
  icons: '道具图标', dice: '骰面', tiles: '地块样式', scenes: '背景底图', heroes: '角色小人',
};
const FACE_KINDS_NO_BLANK = ['attack', 'defense', 'move', 'search', 'heal', 'crit', 'energy'];
const IMG_RE = /\.(png|webp|jpe?g|gif)$/i;
const MAX_FILE_BYTES = 30 * 1024 * 1024;

let files: AssetFile[] = [];
let loaded = false;
let apiError = '';
let tab: 'all' | AssetCategory = 'all';
let importCat: AssetCategory = 'icons';
let uploading = false;
let toastFn: (msg: string) => void = () => {};

export function setAssetToast(fn: (msg: string) => void): void { toastFn = fn; }
export function assetCount(): number { return files.length; }
export function fileName(path: string): string {
  const i = path.lastIndexOf('/');
  return i >= 0 ? path.slice(i + 1) : path;
}
export function assetPreviewUrl(path: string, mtime?: number): string {
  return `../${path}${mtime ? `?v=${Math.round(mtime)}` : ''}`;
}
/** 某分类下可选的资源路径（给各处下拉框用） */
export function assetOptions(cat: AssetCategory): string[] {
  return files.filter(f => f.category === cat).map(f => f.path);
}

// ---------------------------------------------------------------- 配置里的资源引用
export function assetUsage(path: string): number {
  const c = state.config;
  let n = 0;
  visitArtRefs(c,(obj,key)=>{if(obj[key]===path)n++;});
  return n;
}

/** 重命名资源后，把配置里所有引用旧路径的地方改成新路径；返回改动数量 */
export function replaceAssetRefs(oldPath: string, newPath: string): number {
  const c = state.config;
  let n = 0;
  const swap = (obj: any, key: string) => {
    if (obj && obj[key] === oldPath) { obj[key] = newPath; n++; }
  };
  visitArtRefs(c,swap);
  return n;
}

// ---------------------------------------------------------------- 下拉 / 预览控件
/** 通用资源下拉：data-bind 绑定配置路径，data-kind=optional（选「无」写回 undefined） */
export function assetSelectHtml(path: string, value: any, cat: AssetCategory, emptyLabel = '（无 · 用默认）'): string {
  const opts = assetOptions(cat).filter(p=>{
    if(path.startsWith('global.assets.diceFaces.') && builtIn.has(p))return false;
    if(cat==='heroes' && !path.startsWith('global.assets.portraits.') && castSheets[p])return false;
    return true;
  });
  const cur = typeof value === 'string' ? value : '';
  const values = ['', ...opts];
  if (cur && !values.includes(cur)) values.push(cur);
  const html = values.map(p => {
    const label = p === '' ? emptyLabel
      : fileName(p) + (opts.includes(p) ? '' : '（缺失）');
    return `<option value="${esc(p)}" ${p === cur ? 'selected' : ''}>${esc(label)}</option>`;
  }).join('');
  return `<select data-bind="${esc(path)}" data-kind="optional">${html}</select>`;
}

export function assetPreviewHtml(path: any, cls = 'ed-art-preview'): string {
  if (typeof path !== 'string' || !path) return '';
  const f = files.find(x => x.path === path);
  return `<img class="${cls}" src="${esc(assetPreviewUrl(path, f?.mtime))}" alt="" loading="lazy">`;
}

/** 道具 / 敌人 / 心魔的图标单元格：预览 + 文本（字形或路径）+ 资源库下拉 */
export function iconCellHtml(path: string, value: any): string {
  const cur = String(value ?? '');
  const isArt = cur.startsWith('art/');
  const item = path.startsWith('cfg.items.');
  const symbol = item ? itemSign(cur,true) : '';
  const opts = assetOptions('icons');
  const list = [...opts];
  if (isArt && cur && !list.includes(cur)) list.unshift(cur);
  const options = [
    `<option value="">${isArt||symbol ? '默认图标' : `字形：${esc(cur || '空')}`}</option>`,
    ...(item?itemSigns.map(({key,title})=>`<option value="${key}" ${cur===key?'selected':''}>桃源 · ${esc(title)}</option>`):[]),
    ...list.map(p => `<option value="${esc(p)}" ${p === cur ? 'selected' : ''}>${esc(fileName(p))}${opts.includes(p) ? '' : '（缺失）'}</option>`),
  ].join('');
  const prev = isArt
    ? assetPreviewHtml(cur, 'ed-art-mini')
    : symbol || `<span class="ed-glyph-mini">${esc(cur || '·')}</span>`;
  return `<div class="ed-icon-cell">
    <span class="ed-icon-prev">${prev}</span>
    <input type="text" data-bind="${path}" data-kind="text" value="${esc(cur)}" style="width:74px" title="可直接填字符，或 art/ 开头的资源路径">
    <select data-bind="${path}" data-kind="text">${options}</select>
  </div>`;
}

// ---------------------------------------------------------------- 资源服务 API
async function api(action: string, body?: any): Promise<any> {
  const res = await fetch(`../__assets/${action}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('连不上本地资源服务：请用「启动编辑器.bat」或 npm run dev 打开编辑器（构建后的静态站没有写文件能力）');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `资源服务返回 ${res.status}`);
  return data;
}

async function fetchFiles(): Promise<void> {
  if(!import.meta.env.DEV){
    // 静态发布没有本地资源服务，只读清单和角色图集，无需再请求磁盘列表。
    files=Array.from(builtIn,path=>{
      const folder=path.split('/')[1];
      const category=ASSET_CATS.find(c=>c.key===folder)?.key||'heroes';
      return {path,name:fileName(path),category,size:0,mtime:0};
    });
    loaded=true;
    return;
  }
  try {
    const data = await api('list');
    files = Array.isArray(data?.files) ? data.files : [];
    loaded = true;
    apiError = '';
  } catch (e: any) {
    files = [];
    loaded = true;
    apiError = e?.message || '连不上资源服务';
  }
}

/** 重新拉取资源列表；rerender=true 时刷新界面 */
export async function refreshAssets(rerender = true): Promise<void> {
  await fetchFiles();
  if (rerender) notify();
}
export function initAssets(): void {
  if (!loaded) void refreshAssets(true);
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || '');
      const i = s.indexOf(',');
      resolve(i >= 0 ? s.slice(i + 1) : s);
    };
    r.onerror = () => reject(r.error || new Error('读取文件失败'));
    r.readAsDataURL(file);
  });
}

async function uploadFiles(list: File[], cat: AssetCategory): Promise<void> {
  const ok: File[] = [];
  const skipped: string[] = [];
  for (const f of list) {
    if (!IMG_RE.test(f.name)) { skipped.push(`${f.name}（格式不支持）`); continue; }
    if (f.size > MAX_FILE_BYTES) { skipped.push(`${f.name}（超过 30MB）`); continue; }
    ok.push(f);
  }
  if (!ok.length) {
    toastFn(`没有可导入的图片${skipped.length ? '：' + skipped.slice(0, 3).join('、') : ''}`);
    return;
  }
  uploading = true;
  notify();
  try {
    const payload = await Promise.all(ok.map(async f => ({ name: f.name, data: await readBase64(f) })));
    const res = await api('upload', { category: cat, files: payload });
    const paths: string[] = res?.paths || [];
    const failed: { name: string; reason: string }[] = res?.failed || [];
    if (tab !== 'all' && tab !== cat) tab = cat;
    await fetchFiles();
    uploading = false;
    const extra = [
      failed.length ? `${failed.length} 个失败（${failed[0].reason}）` : '',
      skipped.length ? `跳过 ${skipped.length} 个` : '',
    ].filter(Boolean).join('，');
    toastFn(`已导入 ${paths.length} 个资源到「${CAT_LABEL[cat]}」${extra ? ' · ' + extra : ''}`);
  } catch (e: any) {
    uploading = false;
    toastFn('导入失败：' + (e?.message || '未知错误'));
  }
  notify();
}

async function renameAsset(path: string): Promise<void> {
  if(builtIn.has(path)){toastFn('内置美术不可改名，可在全局页选择替换图');return;}
  const cur = fileName(path);
  const input = prompt('重命名文件（只改文件名，不换目录；可省略扩展名）', cur);
  if (input === null) return;
  const to = input.trim();
  if (!to || to === cur) return;
  try {
    const res = await api('rename', { from: path, to });
    const newPath: string = res?.path;
    if (!newPath) throw new Error('资源服务没有返回新路径');
    await fetchFiles();
    const refs = newPath !== path ? replaceAssetRefs(path, newPath) : 0;
    toastFn(`已重命名为 ${fileName(newPath)}${refs ? `，同步更新 ${refs} 处引用` : ''}`);
    if (refs) touch(); else notify();
  } catch (e: any) {
    toastFn('重命名失败：' + (e?.message || '未知错误'));
  }
}

async function deleteAsset(path: string): Promise<void> {
  if(builtIn.has(path)){toastFn('内置美术不可删除，可在全局页选择替换图');return;}
  const refs = assetUsage(path);
  const tip = refs
    ? `\n\n注意：配置里还有 ${refs} 处引用它，删除后那些位置会退回默认样式 / 空白，需要手动改选。`
    : '';
  if (!confirm(`删除资源 ${path}？文件会从工程 public/ 目录里删掉。${tip}`)) return;
  try {
    await api('delete', { path });
    await fetchFiles();
    toastFn(`已删除 ${fileName(path)}${refs ? `（仍有 ${refs} 处引用待修改）` : ''}`);
    notify();
  } catch (e: any) {
    toastFn('删除失败：' + (e?.message || '未知错误'));
  }
}

// ---------------------------------------------------------------- 页面渲染
function fmtSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function diceFaceMapCard(): string {
  const df = state.config.assets?.diceFaces || {};
  const rows = FACE_KINDS_NO_BLANK.map(k => {
    const val = (df as Record<string, string | undefined>)[k];
    return `<div class="ed-face-map-row">
      <span class="ed-face-map-name">${esc(FACE_LABEL[k] || k)}</span>
      ${assetSelectHtml(`global.assets.diceFaces.${k}`, val, 'dice', '（默认符号）')}
      <span class="ed-face-map-prev">${assetPreviewHtml(val, 'ed-art-mini')}</span>
    </div>`;
  }).join('');
  return `<div class="ed-card"><h3>骰面美术映射</h3>
    <div class="ed-hint" style="margin-bottom:8px">此处只映射骰面的平面图案。桃源七张定面整骰在全局页管理，不能贴在立方体的每一面。</div>
    <div class="ed-face-map">${rows}</div></div>`;
}

function assetCard(f: AssetFile): string {
  const refs = assetUsage(f.path);
  const match = `${f.name} ${f.path} ${CAT_LABEL[f.category]}`.toLowerCase();
  return `<div class="ed-asset-card" data-asset-path="${esc(f.path)}" data-match="${esc(match)}">
    <div class="ed-asset-thumb">
      <img src="${esc(assetPreviewUrl(f.path, f.mtime))}" alt="" loading="lazy" draggable="false">
      <span class="ed-asset-cat">${esc(CAT_LABEL[f.category])}</span>
    </div>
    <div class="ed-asset-info">
      <b title="${esc(f.path)}">${esc(f.name)}</b>
      <small>${esc(f.path.replace(/^art\//, ''))} · <span class="ed-asset-dims">—</span>${f.size?' · '+fmtSize(f.size):''}</small>
      <small class="${refs ? 'used' : ''}">${refs ? `配置中 ${refs} 处引用` : builtIn.has(f.path)?'内置分件 · 无需单独配置':'配置中无直接引用'}</small>
    </div>
    <div class="ed-asset-ops">
      ${builtIn.has(f.path)?'<small>内置保护 · 全局页可替换</small>':`<button class="ed-btn mini" data-ed-act="asset-rename" data-path="${esc(f.path)}">重命名</button>
      <button class="ed-btn mini danger" data-ed-act="asset-delete" data-path="${esc(f.path)}">删除</button>`}
    </div>
  </div>`;
}

export function renderAssets(): string {
  const cats = ['all', ...ASSET_CATS.map(c => c.key)] as ('all' | AssetCategory)[];
  const countOf = (k: 'all' | AssetCategory) => k === 'all' ? files.length : files.filter(f => f.category === k).length;
  const tabsHtml = cats.map(k => {
    const label = k === 'all' ? '全部' : CAT_LABEL[k];
    return `<button class="ed-asset-tab ${tab === k ? 'on' : ''}" data-ed-act="asset-tab" data-tab="${k}">${esc(label)}<span>${countOf(k)}</span></button>`;
  }).join('');
  const shown = files.filter(f => tab === 'all' || f.category === tab);
  const catOptions = ASSET_CATS.map(c => `<option value="${c.key}" ${importCat === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('');
  const importHint = ASSET_CATS.find(c => c.key === importCat)?.hint || '';
  const cards = shown.map(assetCard).join('');

  return `<div class="ed-h">资源</div>
    ${!import.meta.env.DEV?'<div class="ed-sub">随包内置图仅供查看，可在全局页选择。需要导入本地图片时请使用开发服务器。</div>':`<div class="ed-sub">从本地批量导入美术资源并统一管理。文件直接写入工程 <code>public/art/</code> 对应目录，配置里按路径引用；重命名会自动同步配置里的引用。</div>
    ${apiError ? `<div class="ed-asset-error">⚠ ${esc(apiError)} <button class="ed-btn mini" data-ed-act="asset-refresh">重试</button></div>` : ''}
    <div class="ed-card">
      <h3>批量导入</h3>
      <div class="ed-import-row">
        <label class="ed-f" style="margin:0"><span>导入到</span>
          <select id="ed-asset-cat">${catOptions}</select>
        </label>
        <span class="ed-hint">${esc(importHint)}</span>
        <button class="ed-btn primary" data-ed-act="asset-pick-files" ${uploading ? 'disabled' : ''}>${uploading ? '导入中…' : '选择本地图片（可多选）'}</button>
        <input type="file" id="ed-asset-files" accept="image/png,image/webp,image/jpeg,image/gif,.png,.webp,.jpg,.jpeg,.gif" multiple hidden>
      </div>
      <div class="ed-asset-drop" id="ed-asset-drop">
        把图片拖到这里也可以批量导入 · 支持 png / webp / jpg / gif，单个文件 ≤ 30 MB
      </div>
      <div class="ed-hint" style="margin-top:6px">文件名会自动转成小写英文 / 数字 / 下划线，重名自动加 -2、-3；原始中文文件名如需保留含义，导入后可在卡片上重命名。</div>
    </div>`}
    ${tab === 'all' || tab === 'dice' ? diceFaceMapCard() : ''}
    <div class="ed-card">
      <div class="ed-asset-bar">
        <div class="ed-asset-tabs">${tabsHtml}</div>
        <input type="search" id="ed-asset-search" placeholder="按文件名 / 路径搜索" style="width:240px">
        <span class="ed-hint">显示 <b id="ed-asset-count">0</b> 个</span>
        <button class="ed-btn" data-ed-act="asset-refresh">刷新列表</button>
      </div>
      ${cards ? `<div class="ed-asset-grid">${cards}</div>` : `<div class="ed-asset-empty">${loaded ? '这个分类还没有资源，从上面的「批量导入」放几张进来。' : '正在读取资源列表…'}</div>`}
    </div>`;
}

export function bindAssetsPage(): void {
  const main = document.getElementById('ed-main');
  if (!main) return;
  const search = main.querySelector<HTMLInputElement>('#ed-asset-search');
  const countEl = main.querySelector<HTMLElement>('#ed-asset-count');
  const applyFilter = () => {
    const q = (search?.value || '').trim().toLowerCase();
    let shown = 0;
    main.querySelectorAll<HTMLElement>('.ed-asset-card').forEach(card => {
      const hit = !q || (card.dataset.match || '').includes(q);
      card.style.display = hit ? '' : 'none';
      if (hit) shown++;
    });
    if (countEl) countEl.textContent = String(shown);
  };
  search?.addEventListener('input', applyFilter);
  applyFilter();
  const cat = main.querySelector<HTMLSelectElement>('#ed-asset-cat');
  cat?.addEventListener('change', () => { importCat = cat.value as AssetCategory; });
  const fileInput = main.querySelector<HTMLInputElement>('#ed-asset-files');
  fileInput?.addEventListener('change', () => {
    const list = fileInput.files;
    if (list?.length) void uploadFiles(Array.from(list), importCat);
    fileInput.value = '';
  });
  const drop = main.querySelector<HTMLElement>('#ed-asset-drop');
  if (drop) {
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    drop.addEventListener('dragenter', e => { stop(e); drop.classList.add('over'); });
    drop.addEventListener('dragover', e => { stop(e); drop.classList.add('over'); });
    drop.addEventListener('dragleave', e => { stop(e); drop.classList.remove('over'); });
    drop.addEventListener('drop', e => {
      stop(e);
      drop.classList.remove('over');
      const list = (e as DragEvent).dataTransfer?.files;
      if (list?.length) void uploadFiles(Array.from(list), importCat);
    });
  }
  main.querySelectorAll<HTMLImageElement>('.ed-asset-thumb img').forEach(img => {
    const fill = () => {
      const card = img.closest('.ed-asset-card');
      const dims = card?.querySelector('.ed-asset-dims');
      if (dims && img.naturalWidth) dims.textContent = `${img.naturalWidth}×${img.naturalHeight}`;
    };
    if (img.complete && img.naturalWidth) fill();
    else img.addEventListener('load', fill);
  });
}

export function handleAssetsClick(act: string, ds: DOMStringMap): boolean {
  if (act === 'asset-tab') {
    tab = (ds.tab || 'all') as 'all' | AssetCategory;
    notify();
    return true;
  }
  if (act === 'asset-refresh') {
    void refreshAssets(true);
    return true;
  }
  if (act === 'asset-pick-files') {
    const input = document.getElementById('ed-asset-files') as HTMLInputElement | null;
    input?.click();
    return true;
  }
  if (act === 'asset-rename') {
    if (ds.path) void renameAsset(ds.path);
    return true;
  }
  if (act === 'asset-delete') {
    if (ds.path) void deleteAsset(ds.path);
    return true;
  }
  return false;
}
