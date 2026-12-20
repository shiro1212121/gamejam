import { defineConfig } from 'vite';
import { builtIn } from './src/art/refs';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const entry = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// ------------------------------------------------------------------ 资源库 API
// 编辑器「资源」页需要读写工程目录里的 public/art/**：浏览器本身做不到，
// 所以只在 Vite dev server 上挂一组 /__assets/* 中间件（构建产物里没有这个服务）。
const ART_EXTS = new Set(['.png', '.webp', '.jpg', '.jpeg', '.gif']);
const ASSET_CATEGORY_DIRS: Record<string, string> = {
  icons: 'art/icons',
  dice: 'art/dice',
  tiles: 'art/tiles',
  scenes: 'art/scenes',
  heroes: 'art/character',
};
const MAX_UPLOAD_FILE = 30 * 1024 * 1024;
const MAX_UPLOAD_TOTAL = 200 * 1024 * 1024;
let publicDir = path.resolve(process.cwd(), 'public');

function categoryOf(rel: string): string {
  if (rel.startsWith('art/icons/')) return 'icons';
  if (rel.startsWith('art/dice/')) return 'dice';
  if (rel.startsWith('art/tiles/')) return 'tiles';
  if (rel.startsWith('art/character/')) return 'heroes';
  if (rel.startsWith('art/scenes/')) return 'scenes';
  // 根目录的 art/sky.webp 等老资源按背景底图归类
  return 'scenes';
}

function safeArtPath(rel: string): string | null {
  const norm = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm.startsWith('art/')) return null;
  // 游戏还通过图集与默认值引用这些路径。资源库只操作用户新导入的图片。
  if (builtIn.has(norm.toLowerCase().replace(/\/{2,}/g, '/'))) return null;
  if (norm.split('/').some(seg => seg === '..' || seg === '.')) return null;
  const abs = path.resolve(publicDir, norm);
  const root = path.resolve(publicDir, 'art') + path.sep;
  return abs.startsWith(root) ? abs : null;
}

function sanitizeName(input: string): { base: string; ext: string } {
  const raw = String(input || '').replace(/\\/g, '/').split('/').pop() || '';
  const rawExt = path.extname(raw);
  const ext = rawExt.toLowerCase();
  const base = path.basename(raw, rawExt)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    || `asset-${Date.now().toString(36)}`;
  return { base, ext: ART_EXTS.has(ext) ? ext : '' };
}

function uniqueTarget(dir: string, base: string, ext: string): string {
  let name = `${base}${ext}`;
  let i = 2;
  while (fs.existsSync(path.join(dir, name))) name = `${base}-${i++}${ext}`;
  return name;
}

function walkArt(dir: string, out: string[]): void {
  let entries: fs.Dirent[];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const ent of entries) {
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) { walkArt(abs, out); continue; }
    if (!ent.isFile()) continue;
    if (!ART_EXTS.has(path.extname(ent.name).toLowerCase())) continue;
    out.push(abs);
  }
}

function readBody(req: any, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) { reject(new Error('请求体过大（上限 200 MB）')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res: any, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function assetApiPlugin() {
  return {
    name: 'soushenbang-asset-api',
    configResolved(cfg: any) {
      if (cfg?.publicDir) publicDir = cfg.publicDir;
    },
    configureServer(server: any) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        if (!req.url || !req.url.startsWith('/__assets/')) return next();
        const url = new URL(req.url, 'http://localhost');
        const action = url.pathname.slice('/__assets/'.length);
        try {
          if (action === 'list' && req.method === 'GET') {
            const absList: string[] = [];
            walkArt(path.join(publicDir, 'art'), absList);
            const files = absList.map(abs => {
              const rel = path.relative(publicDir, abs).replace(/\\/g, '/');
              const st = fs.statSync(abs);
              return {
                path: rel,
                name: path.basename(rel),
                category: categoryOf(rel),
                size: st.size,
                mtime: st.mtimeMs,
              };
            }).sort((a, b) => a.path.localeCompare(b.path));
            sendJson(res, 200, { files });
            return;
          }
          if (action === 'upload' && req.method === 'POST') {
            const body = JSON.parse((await readBody(req, MAX_UPLOAD_TOTAL * 1.45)).toString('utf8') || '{}');
            const cat = String(body.category || '');
            const dirRel = ASSET_CATEGORY_DIRS[cat];
            if (!dirRel) { sendJson(res, 400, { error: `未知分类：${cat}` }); return; }
            const files = Array.isArray(body.files) ? body.files : [];
            if (!files.length) { sendJson(res, 400, { error: '没有收到文件' }); return; }
            const dirAbs = path.join(publicDir, dirRel);
            fs.mkdirSync(dirAbs, { recursive: true });
            const paths: string[] = [];
            const failed: { name: string; reason: string }[] = [];
            let total = 0;
            for (const f of files) {
              const originalName = String(f?.name || 'image');
              const { base, ext } = sanitizeName(originalName);
              if (!ext) { failed.push({ name: originalName, reason: '只支持 png / webp / jpg / gif' }); continue; }
              const buf = Buffer.from(String(f?.data || ''), 'base64');
              if (!buf.length) { failed.push({ name: originalName, reason: '文件为空' }); continue; }
              if (buf.length > MAX_UPLOAD_FILE) { failed.push({ name: originalName, reason: '单个文件超过 30 MB' }); continue; }
              total += buf.length;
              if (total > MAX_UPLOAD_TOTAL) { failed.push({ name: originalName, reason: '本次导入总量超过 200 MB' }); continue; }
              const targetName = uniqueTarget(dirAbs, base, ext);
              fs.writeFileSync(path.join(dirAbs, targetName), buf);
              paths.push(`${dirRel}/${targetName}`);
            }
            sendJson(res, 200, { paths, failed });
            return;
          }
          if (action === 'rename' && req.method === 'POST') {
            const body = JSON.parse((await readBody(req, 1024 * 1024)).toString('utf8') || '{}');
            const fromAbs = safeArtPath(String(body.from || ''));
            if (!fromAbs || !fs.existsSync(fromAbs) || !fs.statSync(fromAbs).isFile()) {
              sendJson(res, 400, { error: '原文件不存在' });
              return;
            }
            const oldExt = path.extname(fromAbs).toLowerCase();
            const { base, ext } = sanitizeName(String(body.to || ''));
            const finalExt = ext || oldExt;
            if (!ART_EXTS.has(finalExt)) { sendJson(res, 400, { error: '文件扩展名不支持' }); return; }
            const toAbs = path.join(path.dirname(fromAbs), `${base}${finalExt}`);
            if (path.resolve(toAbs) === path.resolve(fromAbs)) {
              sendJson(res, 200, { path: path.relative(publicDir, fromAbs).replace(/\\/g, '/') });
              return;
            }
            if (fs.existsSync(toAbs)) { sendJson(res, 409, { error: '目标文件名已存在' }); return; }
            fs.renameSync(fromAbs, toAbs);
            sendJson(res, 200, { path: path.relative(publicDir, toAbs).replace(/\\/g, '/') });
            return;
          }
          if (action === 'delete' && req.method === 'POST') {
            const body = JSON.parse((await readBody(req, 1024 * 1024)).toString('utf8') || '{}');
            const abs = safeArtPath(String(body.path || ''));
            if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
              sendJson(res, 404, { error: '文件不存在' });
              return;
            }
            fs.unlinkSync(abs);
            sendJson(res, 200, { ok: true });
            return;
          }
          sendJson(res, 404, { error: `未知接口：${req.method} ${action}` });
        } catch (e: any) {
          sendJson(res, 500, { error: e?.message || '资源服务出错' });
        }
      });
    },
  };
}

// base: './' 让构建产物可以直接扔到任意静态托管路径（jam 提交用）
// 双入口：游戏 index.html + 可视化配置台 editor/index.html
export default defineConfig({
  base: './',
  plugins: [assetApiPlugin()],
  server: {
    host: '127.0.0.1', port: 5173,
    // public/art 由资源库接口直接写盘，不需要触发整页热重载（否则批量导入途中的编辑器页会被刷掉）
    watch: { ignored: ['**/public/art/**'] },
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: {
      input: { main: entry('./index.html'), editor: entry('./editor/index.html') },
    },
  },
});
