import { assetUrl } from '../config';
import { activateSound, soundEnabled, toggleSound } from '../presentation/audio';
import { titleArt } from '../art/refs';

/** 推门时提前缓冲，复用同一元素，等穿过门槛再开始播放。 */
export function prepareOpening(){
  const video=document.createElement('video');
  video.playsInline=true;
  video.disablePictureInPicture=true;
  video.setAttribute('aria-label','吾乃绝世剑仙');
  video.preload='auto';
  video.poster=assetUrl(titleArt.horizon);
  video.src=assetUrl('art/opening/intro.mp4');
  return video;
}

/** 独立模态层让重播保留房间的键盘焦点。 */
export function playOpening(done:()=>void,prepared?:HTMLVideoElement){
  const dialog=document.createElement('dialog');
  dialog.className=prepared?'opening through-gate':'opening';
  dialog.setAttribute('aria-label','开场动画');
  dialog.setAttribute('aria-description','点击画面或按 Tab 显示控制按钮，按 Esc 跳过。');
  dialog.innerHTML=`
    <button class="opening-play" hidden aria-label="播放开场">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3 21 12 6 21Z" fill="currentColor"/></svg>
    </button>
    <div class="opening-actions" inert>
      <button class="opening-skip" aria-label="跳过开场" aria-keyshortcuts="Escape Space Enter">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5 12 12 3 19ZM12 5 21 12 12 19Z" fill="currentColor"/></svg>
      </button>
      <button class="opening-sound">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 9H6L12 4V20L6 15H2Z" fill="currentColor"/>
          <path class="waves" d="M16 8Q20 12 16 16M19 5Q26 12 19 19"/>
          <path class="silent" d="M16 9 22 15M22 9 16 15"/>
        </svg>
      </button>
    </div>`;
  const video=prepared??prepareOpening();
  dialog.prepend(video);
  const actions=dialog.querySelector<HTMLElement>('.opening-actions')!;
  const play=dialog.querySelector<HTMLButtonElement>('.opening-play')!;
  const sound=dialog.querySelector<HTMLButtonElement>('.opening-sound')!;
  const skip=dialog.querySelector<HTMLButtonElement>('.opening-skip')!;
  document.body.append(dialog);
  dialog.showModal();
  dialog.focus();

  let timeout=0,hideTimer=0;
  function showControls(){
    actions.inert=false;
    window.clearTimeout(hideTimer);
    hideTimer=window.setTimeout(()=>{
      if(actions.contains(document.activeElement))dialog.focus();
      actions.inert=true;
    },3000);
  }
  function finish(){
    if(!dialog.open)return;
    window.clearTimeout(timeout);
    window.clearTimeout(hideTimer);
    dialog.close();
    video.pause();
    video.removeAttribute('src');
    video.load();
    dialog.remove();
    done();
  }
  // 加载或解码中途停滞也能自动进入游戏。
  function watchProgress(){
    window.clearTimeout(timeout);
    if(dialog.open&&play.hidden)timeout=window.setTimeout(finish,8000);
  }
  function mute(value:boolean){
    video.muted=value;
    sound.classList.toggle('muted',value);
    sound.setAttribute('aria-label',value?'开启声音':'关闭声音');
  }
  dialog.onclick=e=>{
    e.stopPropagation();
    const button=(e.target as Element).closest('button');
    if(button===skip){finish();return;}
    if(button===play){
      play.hidden=true;
      dialog.focus();
      watchProgress();
      video.play().catch(finish);
      return;
    }
    if(button===sound){
      const enable=video.muted;
      if(enable!==soundEnabled())toggleSound();
      mute(!enable);
    }
    showControls();
  };
  dialog.oncancel=finish;
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Tab')showControls();
    if(e.key==='Escape'||(e.target!==sound&&e.target!==play&&[' ','Enter'].includes(e.key))){
      e.preventDefault();
      if(!e.repeat)finish();
    }
  };
  // 允许有声自动播放时，即使全程没点过画面，也能听到紧接片尾的踢出和落地声。
  video.onplaying=()=>{if(!video.muted)activateSound();};
  video.onended=finish;
  video.onerror=finish;
  video.ontimeupdate=watchProgress;
  watchProgress();
  if(video.error){finish();return;}
  mute(!soundEnabled());
  function blocked(error:DOMException){
    if(!dialog.open)return;
    if(error.name!=='NotAllowedError'){finish();return;}
    // 首次访问时浏览器可能只允许静音自动播放，不覆盖玩家的音效偏好。
    if(!video.muted){
      mute(true);
      video.play().catch(blocked);
      return;
    }
    // 低电量模式等情形也可能禁止静音自动播放。
    window.clearTimeout(timeout);
    mute(!soundEnabled());
    play.hidden=false;
    play.focus();
  }
  video.play().catch(blocked);
}
