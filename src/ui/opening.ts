import { assetUrl } from '../config';
import { soundEnabled, toggleSound } from '../presentation/audio';

/** 独立模态层让重播保留房间的键盘焦点。 */
export function playOpening(done:()=>void){
  const dialog=document.createElement('dialog');
  dialog.className='opening';
  dialog.setAttribute('aria-label','开场动画');
  dialog.innerHTML=`
    <video playsinline disablepictureinpicture aria-label="吾乃绝世剑仙"></video>
    <button class="opening-play btn" hidden>播放开场</button>
    <div class="opening-actions">
      <button class="opening-sound"></button>
      <button class="opening-skip" aria-keyshortcuts="Escape Space Enter" title="跳过开场 · Esc">跳过
        <svg viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="m2 3 5 5-5 5m7-10 5 5-5 5"/></svg>
      </button>
    </div>`;
  const video=dialog.querySelector('video')!;
  const play=dialog.querySelector<HTMLButtonElement>('.opening-play')!;
  const sound=dialog.querySelector<HTMLButtonElement>('.opening-sound')!;
  const skip=dialog.querySelector<HTMLButtonElement>('.opening-skip')!;
  document.body.append(dialog);
  dialog.showModal();
  dialog.focus();

  let timeout=0;
  function finish(){
    if(!dialog.open)return;
    window.clearTimeout(timeout);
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
    sound.textContent=value?'开启声音':'关闭声音';
  }
  sound.onclick=()=>{
    const enable=video.muted;
    if(enable!==soundEnabled())toggleSound();
    mute(!enable);
  };
  play.onclick=()=>{
    play.hidden=true;
    skip.focus();
    watchProgress();
    video.play().catch(finish);
  };
  skip.onclick=finish;
  dialog.oncancel=finish;
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape'||(e.target!==sound&&e.target!==play&&[' ','Enter'].includes(e.key))){
      e.preventDefault();
      if(!e.repeat)finish();
    }
  };
  video.onended=video.onerror=finish;
  video.ontimeupdate=watchProgress;
  watchProgress();
  video.src=assetUrl('art/opening/intro.mp4');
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
