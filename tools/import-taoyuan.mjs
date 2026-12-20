/** Run manually from the project root. Import only the approved slices, never sample dependencies. */
import { readFileSync, mkdirSync, existsSync, copyFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { createHash } from 'node:crypto';

const source = resolve(process.argv[2] || 'art-handoff/art-handoff');
const spec = JSON.parse(readFileSync(resolve(source, 'assets.json'), 'utf8'));
const folders = { scenes:'scenes/taoyuan', cast:'character/taoyuan', tiles:'tiles/taoyuan',
  dice:'dice/taoyuan', props:'icons/taoyuan/props', hud:'icons/taoyuan/hud' };
const digest = data => createHash('sha256').update(data).digest('hex');
if (spec.images.length !== 32 || spec.count !== spec.images.length) throw Error('Expected the 32-piece Taoyuan handoff');
const files = {};
const jobs = [];
for (const entry of spec.images) {
  const { path, sha256, width, height, anchorUV, anchorBySceneUV } = entry;
  const [, group, name] = /^assets\/(\w+)\/([a-z0-9-]+\.png)$/.exec(path) || [];
  if (!folders[group]) throw Error('Unknown art folder: ' + path);
  const src = resolve(source, path);
  const data = readFileSync(src);
  if (digest(data) !== sha256 || data.readUInt32BE(16) !== width || data.readUInt32BE(20) !== height) throw Error('Invalid PNG: ' + path);
  const key = group + '/' + basename(name, '.png');
  const url = 'art/' + folders[group] + '/' + name;
  const dest = resolve('public', url);
  if (files[key] || (existsSync(dest) && digest(readFileSync(dest)) !== sha256)) throw Error('Conflicting destination: ' + url);
  files[key] = { path: url, width, height, anchorUV, anchorBySceneUV };
  jobs.push([src, dest]);
}
for (const [src, dest] of jobs) {
  mkdirSync(dirname(dest), { recursive:true });
  if (!existsSync(dest)) copyFileSync(src, dest);
}
mkdirSync('src/art', { recursive:true });
writeFileSync('src/art/taoyuan.json', JSON.stringify({ tilePlacement:spec.tilePlacement, files }, null, 2) + '\n');
console.log('Taoyuan: validated and imported ' + jobs.length + ' PNGs.');
