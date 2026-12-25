import { assetUrl } from '../config';
import { catalog, roomArt, titleArt } from '../art/refs';
import { art, artSrc } from '../art/resolve';
import { coverGirl, fittings, knocker, lantern, memento, plaque } from '../art/title';
import { G } from '../state';
import { done, storyMap } from '../story';
import { play, prepareKnock, soundEnabled, toggleSound } from '../presentation/audio';
import { $, esc } from './shared';
import { bedAction, bedContent, hasManualSave } from './bed';
import { prepareOpening } from './opening';
import { soundIcon } from './room';
import '../styles/title.css';

function keepsakes(){
  if(!G.save.introSeen||!storyMap())return '';
  return (done('soy')?memento('jug'):'')+(done('clock')?memento('bell'):'')+(done('home')?memento('bowl'):'');
}

// 固定错开的风向、大小和相位，不影响游戏随机序列。
const petals=[4,12,19,25,30,36,44,49,55,61,68,76,83,89,94,102].map((x,i)=>
  `<i style="--x:${x}%;--t:${8+i*7%5}s;--lag:-${(i*3.7+1.3)%9}s;--size:${1+i*5%7*.35}"></i>`).join('');

const scroll=`<svg aria-hidden="true" viewBox="0 0 36 36" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
  <path d="M8 6H30L27 25Q26 30 22 30H6Q2 30 3 25L4 22H8Z" fill="#ffc95b"/>
  <path d="M8 23 10 8Q10 5 14 5H29Q26 5 25 10L23 26 21 23Z" fill="#fff9df"/>
  <path d="M14 12H21M13 17H19M26 5Q33 4 32 11H26M8 23H19L20 27Q20 30 23 30"/>
</svg>`;

export function showTitle(enter:(loaded:boolean,opening?:HTMLVideoElement)=>void){
  const host=$('modal-root'), returning=G.save.introSeen;
  const label=returning?'继续游戏':'开始游戏';
  const canLoad=returning||hasManualSave();
  const knock=prepareKnock(assetUrl(titleArt.knock));
  const screen=document.createElement('section');
  screen.className='cover';
  screen.setAttribute('aria-labelledby','cover-title');
  host.dataset.page='title';
  // 打包后样式表在 assets/ 下，CSS 变量里的相对 URL 会按样式表地址解析。
  const background=(path:string)=>`url("${new URL(assetUrl(path),document.baseURI).href}")`;
  // 原图和门扇共用同一张底图和同一组坐标，改变窗口比例时不会错位。
  for(const format of ['wide','square','portrait'] as const){
    screen.style.setProperty('--porch-'+format,background(titleArt[format]));
  }
  function vista(home:boolean){
    screen.style.setProperty('--beyond',background(home?roomArt.wide:titleArt.horizon));
    // 看向书桌，避免透过门洞又看到房间里的同一扇门。
    screen.style.setProperty('--vista',home?'100%':'68%');
  }
  vista(returning);
  screen.innerHTML=`
    ${fittings}
    <div class="cover-scene">
      <button class="cover-door" tabindex="-1" aria-label="推门${label}" data-cover="enter">
        <span class="cover-view"></span>
        <span class="cover-leaf left">${knocker}</span><span class="cover-leaf right">${knocker}</span>
        <span class="cover-light"></span><span class="cover-sparks"></span>
      </button>
      ${lantern}
      <div class="cover-souvenirs">${keepsakes()}</div>
      <div class="cover-actor">${coverGirl(esc(artSrc('cast/girl')),art('cast/girl')===catalog['cast/girl'].path)}</div>
    </div>
    <h1 id="cover-title" class="cover-heading" aria-label="${esc(document.title)}">
      <img class="cover-logo" draggable="false" fetchpriority="high" width="1983" height="793" alt="搜神榜" src="${esc(assetUrl(titleArt.logo))}">
      <img class="cover-subtitle" draggable="false" fetchpriority="high" width="2172" height="724" alt="桃源记" src="${esc(assetUrl(titleArt.subtitle))}">
    </h1>
    <nav class="cover-options" aria-label="游戏菜单">
      <button class="cover-start" data-cover="enter">${plaque}${knocker}<span>${label}</span></button>
      ${canLoad?`<button class="cover-load" data-cover="load" aria-haspopup="dialog">${scroll}读取存档</button>`:''}
    </nav>
    <div class="cover-petals" aria-hidden="true">${petals}</div>
    <button class="cover-sound" data-cover="sound"></button>
    <dialog class="cover-slots ornament" aria-labelledby="cover-load-name">
      <header><h2 id="cover-load-name">读取存档</h2><button class="btn" data-cover="back" autofocus>返回</button></header>
      <div class="cover-slot-list"></div>
    </dialog>
    <div class="cover-flash"></div>`;
  host.replaceChildren(screen);
  const dialog=screen.querySelector('dialog')!;
  const sound=screen.querySelector<HTMLButtonElement>('.cover-sound')!;
  const primary=screen.querySelector<HTMLButtonElement>('.cover-start')!;
  function syncSound(){
    sound.innerHTML=soundIcon();
    sound.title=soundEnabled()?'关闭声音':'开启声音';
    sound.setAttribute('aria-label',sound.title);
  }
  syncSound();

  function launch(loaded=false){
    if(screen.inert)return;
    dialog.close();
    screen.inert=true;
    if(loaded)screen.querySelector('.cover-souvenirs')!.innerHTML=keepsakes();
    const opening=G.save.introSeen?undefined:prepareOpening();
    if(loaded)vista(true);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    knock();
    screen.classList.add('departing');
    if(!reduced)window.setTimeout(()=>{if(screen.isConnected)play('gate');},190);
    window.setTimeout(()=>{
      if(!screen.isConnected)return;
      screen.remove();
      delete host.dataset.page;
      enter(loaded,opening);
      if(!opening&&!reduced){
        host.classList.add('through-gate');
        window.setTimeout(()=>host.classList.remove('through-gate'),450);
      }
    },reduced?80:1180);
  }
  screen.onclick=e=>{
    e.stopPropagation();
    const target=e.target as Element;
    const button=target.closest('button');
    if(screen.inert||button?.disabled)return;
    if(target===dialog){
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
      return;
    }
    if(dialog.open){
      if(button?.dataset.cover==='back')dialog.close();
      else if(button?.dataset.act==='bed-slot'&&bedAction(button))launch(true);
      return;
    }
    switch(button?.dataset.cover){
      case 'enter':launch();break;
      case 'load':
        screen.querySelector('.cover-slot-list')!.innerHTML=bedContent(true);
        dialog.showModal();
        play('select');
        break;
      case 'sound':toggleSound();syncSound();break;
    }
  };
  // 初次进入无需抢占焦点或画出焦点框，键盘仍可直接回车。对话框交给浏览器管理焦点。
  const keys=(e:KeyboardEvent)=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||!['Enter',' '].includes(e.key))return;
    if(e.repeat||screen.inert){e.preventDefault();return;}
    if(!dialog.open&&!(e.target instanceof Element&&e.target.closest('button'))){
      e.preventDefault();
      primary.click();
    }
  };
  screen.tabIndex=-1;
  screen.focus({preventScroll:true});
  screen.onkeydown=keys;
}
