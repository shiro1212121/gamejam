// 在工程根目录运行 node tools/weapon-preview.mjs <输出目录>，输出可离线播放的单文件。
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const out=process.argv[2]||'美术资源/人物/小剑仙-四流派动作';
const files=JSON.parse(readFileSync('src/art/taoyuan.json','utf8')).files;
const paths=['scenes/court','cast/tiger','cast/t1','cast/t2','cast/t3','cast/t4',
  'dice/jade-atk','dice/jade-def','dice/red-def','dice/red-atk'].map(k=>files[k].path);
for(const k of ['sword','mirror','talisman','token']){
  for(const suffix of ['.png','-actions.png'])paths.push('art/character/taoyuan-weapons/'+k+suffix);
}
const images=Object.fromEntries(paths.map(p=>[p,'data:image/png;base64,'+readFileSync(join('public',p)).toString('base64')]));
const result=await build({
  entryPoints:['tools/weapon-preview.ts'],bundle:true,write:false,format:'iife',minify:true,
  plugins:[{name:'local-art',setup(b){
    b.onLoad({filter:/src[\\/]config\.ts$/},()=>({contents:`
      export const CONFIG={layout:{board:{heroArt:'art/character/player.png',sceneArt:'art/sky.webp'}}};
      export const assetUrl=path=>window.artData[path];`}));
  }}],
});
const html=`<!doctype html><html lang="zh-CN"><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>小剑仙 · 四流派动作</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100svh;background:#142b30;color:#fffbef;display:grid;place-items:center;font:16px "Microsoft YaHei",sans-serif}
main{width:min(1280px,96vw,calc((100svh - 172px)*16/9));min-width:min(96vw,340px)}
nav,footer{display:flex;justify-content:center;align-items:center;gap:10px;margin:16px 0}
button,select{border:1px solid #ffe8ad55;background:#233f44;color:#fffbef;font:inherit;border-radius:28px;cursor:pointer;padding:8px 18px}
button[aria-pressed=true],button:hover{background:#ffdda0;color:#182933}
section{position:relative;overflow:hidden;aspect-ratio:16/9;border-radius:16px;box-shadow:0 10px 30px #00151f55}
canvas{width:1280px;height:720px;position:absolute;transform-origin:0 0;cursor:pointer}
input{min-width:48px;flex:1;accent-color:#ffcd73}
@media(max-width:520px){button,select{padding:7px 10px;font-size:14px}nav,footer{gap:6px}}
</style><main>
<nav><button>仙剑</button><button>八卦镜</button><button>符箓</button><button>令牌</button></nav>
<section><canvas id="showcase" width="1280" height="720"></canvas></section>
<footer><button id="toggle">载入中</button><input id="time" aria-label="进度" type="range" min="0" step="1" value="0">
<select id="rate" aria-label="播放速度"><option value="0.25">¼ 速</option><option value="0.5">半速</option><option value="1" selected>原速</option><option value="1.5">1.5 倍</option></select></footer></main>
<script>new ResizeObserver(([e])=>{document.querySelector("canvas").style.transform="scale("+e.contentRect.width/1280+")"}).observe(document.querySelector("section"));
window.artData=${JSON.stringify(images)};</script>
<script>${result.outputFiles[0].text}</script></html>`;
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'四流派动作.html'),html);
console.log('四流派动作.html',Math.round(html.length/1024)+' KiB');
