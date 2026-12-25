import { storyArt } from './story';

// 同一副门环用于实景的两扇门和开始按钮。活动铜圈和固定底座分开。
export const fittings=`<svg class="cover-defs" aria-hidden="true" width="0" height="0">
  <defs>
    <linearGradient id="gate-gold" x2="0" y2="1">
      <stop stop-color="#ffed9d"/><stop offset=".36" stop-color="#ffc952"/>
      <stop offset=".8" stop-color="#f8b243"/><stop offset="1" stop-color="#e48227"/>
    </linearGradient>
    <linearGradient id="gate-jade" x2=".12" y2="1">
      <stop stop-color="#196652"/><stop offset=".56" stop-color="#145844"/><stop offset="1" stop-color="#21705a"/>
    </linearGradient>
    <path id="gate-plaque" d="M87 9H513Q547 9 555 43C602 46 602 104 555 107Q547 141 513 141H87Q53 141 45 107C-2 104-2 46 45 43Q53 9 87 9Z"/>
    <g id="gate-plate" fill="url(#gate-gold)" stroke="currentColor" stroke-linejoin="round">
      <path stroke-width="5" d="M23 59C3 54 2 24 24 22C27-1 59-1 62 22C84 24 83 54 63 59Z"/>
      <path stroke="#fff2aa" stroke-width="3" fill="none" d="M15 38Q17 29 28 27Q30 13 42 12"/>
      <path stroke-width="4" d="M26 48C24 26 60 26 60 48L53 56H33Z"/>
    </g>
    <g id="gate-ring" fill="none">
      <circle cx="43" cy="70" r="28.5" stroke="currentColor" stroke-width="20"/>
      <circle cx="43" cy="70" r="28.5" stroke="url(#gate-gold)" stroke-width="11.5"/>
      <path d="M18 73Q15 60 29 48M68 73Q59 101 30 93" stroke="#fff3aa" stroke-width="3.6" stroke-linecap="round"/>
    </g>
    <path id="gate-pin" stroke="currentColor" stroke-width="4" fill="url(#gate-gold)" d="M29 48Q30 39 43 39T57 48L54 61Q43 68 32 61Z"/>
  </defs>
</svg>`;

export const knocker=`<svg class="cover-knocker" aria-hidden="true" viewBox="0 0 86 112">
  <use href="#gate-plate"/><use href="#gate-ring" class="cover-ring"/><use href="#gate-pin"/>
</svg>`;

export const plaque=`<svg aria-hidden="true" class="cover-plaque" viewBox="0 0 600 150" fill="url(#gate-jade)">
  <use href="#gate-plaque" stroke="#191e36" stroke-width="18"/>
  <use href="#gate-plaque" stroke="#fff0b4" stroke-width="7"/>
  <use href="#gate-plaque" stroke="#ffc95f" stroke-width="4"/>
</svg>`;

export const lantern=`<svg class="cover-lantern" viewBox="0 0 104 200" aria-hidden="true"
    stroke="#672434" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
  <path d="M52 5v54M52 136v33" fill="none"/>
  <g fill="url(#gate-gold)">
    <circle cx="52" cy="10" r="6"/><circle cx="52" cy="25" r="4"/>
    <path d="M29 67 32 50Q52 46 72 50L75 67Z" fill="#dc4132"/>
    <rect x="33" y="118" width="38" height="19" rx="4" fill="#e85033"/>
    <path d="M52 60C-10 59-8 126 52 127C112 126 114 59 52 60Z"/>
    <path fill="#ffeda0" stroke="#e87e2a" stroke-width="3" d="M52 61C25 66 25 120 52 126C79 120 79 66 52 61Z"/>
    <path fill="#fff8c4" stroke="none" d="M51 78Q61 92 61 99A9 9 0 0 1 43 99Q43 93 51 78"/>
    <path fill="#da2830" d="M46 156H58L65 191Q52 197 39 191Z"/>
    <path stroke="#ff6840" d="M50 159 47 187"/>
    <circle cx="52" cy="150" r="6"/>
  </g>
</svg>`;

// 使用游戏原始 1024 × 1536 纸偶，在发簪处转动马尾。自定义立绘不套用原图的眼睛、发丝坐标。
export function coverGirl(src:string,original:boolean){
  if(!original)
    return `<img class="cover-girl" alt="小剑仙" src="${src}" draggable="false">`;
  // 发带、马尾和衣袖之间共用一条裁切线。发根在头发的深色区域稍微搭接，摆动时不露底。
  const edge='L363 390 369 418 389 460 406 509 405 540 372 568 327 631 330 684 321 726 302 749 264 769H0';
  return `<svg class="cover-girl" viewBox="0 0 1024 1536" role="img" aria-label="小剑仙">
    <defs>
      <image id="cover-player" width="1024" height="1536" href="${src}"/>
      <clipPath id="cover-ponytail">
        <path d="M0 196L235 170 310 145 416 151 441 176Q378 263 366 370${edge}Z"/>
      </clipPath>
      <clipPath id="cover-figure">
        <path d="M0 0V216L202 195 257 166 386 153 413 157 425 168 453 171C410 218 372 286 361 368${edge}V1536H1024V0Z"/>
      </clipPath>
    </defs>
    <g class="cover-shake">
      <path fill="#212334" d="M279 140L418 146 452 165 459 227 398 352 363 399Q344 363 321 398L242 212Z"/>
      <g class="cover-hair"><use href="#cover-player" clip-path="url(#cover-ponytail)"/></g>
      <use href="#cover-player" clip-path="url(#cover-figure)"/>
      <g class="cover-blink" fill="#fef1e4">
        <path d="M555 369 604 371 603 424H555ZM654 373 692 369 686 423H652Z"/>
        <path d="M560 396Q581 405 600 395M659 396Q671 402 685 394" fill="none" stroke="#212337" stroke-width="9" stroke-linecap="round"/>
      </g>
    </g>
    <g class="cover-stray">
      <path d="M-59 13Q-3-49 57-14Q23 44-59 13Z" fill="#ff8ea6" stroke="#ee5579" stroke-width="5"/>
      <path d="M-49 10Q-3-38 49-13Q-8-8-49 10Z" fill="#ffc3cc"/>
    </g>
  </svg>`;
}

export function memento(prop:'jug'|'bell'|'bowl'){
  return `<div class="cover-keepsake cover-${prop}" aria-hidden="true">${storyArt(prop)}</div>`;
}
