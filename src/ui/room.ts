import { roomMission } from './story';
import { assetUrl } from '../config';
import { complete, strawman } from '../art/strawman';
import { practiceLevels } from '../progression';
import { roomArt } from '../art/refs';
import { G, homeUnlocked, temporaryProgress } from '../state';
import { CONFIG_SOURCE } from '../data/load';
import { soundEnabled } from '../presentation/audio';
import { travelerImage, emblem, esc } from './shared';

const symbols = {
  meals:'<path d="M3 12h18q-1 8-9 8t-9-8Z" fill="#ffaf69"/><path d="M8 22h8M7 8c2-3-2-3 0-6m5 6c2-3-2-3 0-6m5 6c2-3-2-3 0-6"/>',
  build:'<path d="M5 4h14v16H5z" fill="#ffe2a1"/><path d="M6 2H3v20h3zM21 2h-3v20h3z" fill="#76c8ab"/><path d="m12 8 3 4-3 4-3-4Z"/>',
  travel:'<path d="M4 12h15m-6-6 6 6-6 6"/><path d="M20 3h2v18h-2"/>',
  bed:'<path d="M19.5 15A9 9 0 0 1 9 4.5a8.7 8.7 0 1 0 10.5 10.5Z" fill="#ffd274"/><path d="M17 2v7m-3.5-3.5h7"/>',
  desk:'<path fill="#ffe39b" d="M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1Z"/><path d="M12 6v14M5.5 9H9m6 0h3.5"/>',
  gear:'<path d="M2 12V9q0-5 5-5h10q5 0 5 5v3Z" fill="#ec8157"/><path d="M3 12v8h18v-8" fill="#ffbb63"/><rect x="9.5" y="10" width="5" height="5" rx="1" fill="#ffe595"/>',
  practice:'<path d="m7 14 11-11 3-.2-.3 3.3-11 11Z" fill="#a8e4ce"/><path d="m4 12 8 8M8 16l-5 5"/>',
  opening:'<path d="M5 8H1V4M2 8a10 10 0 0 1 18 0 9.5 9.5 0 0 1-16 10"/><path d="m10 8 6 4-6 4Z" fill="currentColor"/>',
  sound:'<path d="M2 9h4l6-5v16l-6-5H2Z" fill="#ffd274"/><path d="M16 8q4 4 0 8M19 5q7 7 0 14"/>',
  muted:'<path d="M2 9h4l6-5v16l-6-5H2Z" fill="#ffd274"/><path d="m16 9 6 6m0-6-6 6"/>',
};
function glyph(key:keyof typeof symbols) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbols[key]}</svg>`;
}
const objects={
  travel:['出发','房门 · 选择出发地点'],
  bed:['存读档','床 · 保存或载入存档'],
  gear:['储物箱','储物箱 · 存放或取出背包道具'],
  practice:['修行','训练稻草人 · 强化角色'],
  desk:['任务','书桌 · 查看当前和已完成任务'],
  meals:['备餐','备餐 · 小灶制作与携带食物'],
  build:['器灵','器灵 · 献祭金装与装配器灵骰'],
} as const;
type Place=keyof typeof objects;
function hotspot(id:Place){
  const [name,label]=objects[id];
  const added=id==='meals'||id==='build';
  if(added&&!homeUnlocked(id))return '';
  const levels=id==='practice'?practiceLevels():null;
  const figure=levels&&Object.values(levels).some(Boolean)?
    `<span class="room-figure" aria-hidden="true">${strawman('room',levels,G.save.dummyDefeated?'lost':'calm')}</span>`:'';
  const title=levels&&complete(levels)?'镇宅小天将 · 修行':label;
  return `<button class="room-spot spot-${id}" data-act="camp-tab" data-val="${id}" aria-label="${title}" aria-haspopup="dialog">
    ${added?`<img class="room-furniture" draggable="false" alt="" src="${esc(assetUrl(roomArt[id]))}">`:''}
    ${figure}<span class="spot-tag">${glyph(id)}${name}</span>
  </button>`;
}

export function soundIcon(){
  return glyph(soundEnabled()?'sound':'muted');
}

export function roomContent(covered:boolean) {
  const sound=soundEnabled()?'关闭音效':'开启音效';
  const name=temporaryProgress()?'临时小筑':CONFIG_SOURCE==='draft'?'试玩小筑':'桃源小筑';
  return `<section class="home" aria-label="小剑仙的房间" ${covered?'inert':''}>
    <div class="room-world">
      <picture>
        <source media="(min-aspect-ratio:4/5) and (max-aspect-ratio:5/4)" srcset="${esc(assetUrl(roomArt.square))}">
        <source media="(max-aspect-ratio:1/1)" srcset="${esc(assetUrl(roomArt.portrait))}">
        <img fetchpriority="high" draggable="false" src="${esc(assetUrl(roomArt.wide))}" alt="">
      </picture>
      <div class="room-hero">${travelerImage('',undefined,'小剑仙')}</div>
      ${(Object.keys(objects) as Place[]).map(hotspot).join('')}
    </div>
    <header class="home-bar">
      <h1>${emblem('flower')}${name}</h1>
      <div class="room-funds" aria-label="灵钱 ${G.save.materials}">${emblem('coin')}<span>灵钱</span><b>${G.save.materials}</b></div>
      <button data-act="opening" aria-label="重看开场" title="重看开场">${glyph('opening')}</button>
      <button data-act="sound" aria-label="${sound}" title="${sound}">${soundIcon()}</button>
    </header>
    ${roomMission()}
  </section>`;
}
