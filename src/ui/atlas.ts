import { curTile, ringName, tileKnown } from '../board';
import { G } from '../state';
import { fit, focusTile } from '../render';
import { project, projectedBounds, type Point } from '../render/projection';
import { drawMini, type MapFrame } from '../render/minimap';
import { soundLabel } from '../presentation/audio';
import { $, artImg, esc } from './shared';

export function atlasPanel(){
  return `<div class="veil atlas-veil"><section class="sheet ornament atlas-sheet" role="dialog" aria-modal="true" aria-labelledby="atlas-title">
    <header><h2 id="atlas-title">行路图</h2><span>${esc(ringName(G.run.ring))}</span>
      <button class="text-btn" data-act="sound">${soundLabel()}</button>
      <button class="btn" data-act="close" aria-label="关闭地图">×</button>
    </header>
    <div class="atlas-view">
      <canvas id="atlas-map" aria-label="已知地块，点选可查看对应位置，拖动或缩放查看路线"></canvas>
    </div>
    <footer>
      <div class="atlas-key"><span><i class="here"></i>自身</span><span><i></i>走过</span><span><i class="fog"></i>未到</span>
        <span>${artImg('props/chest-closed')}待拾</span><span>${artImg('props/gate')}撤离</span></div>
      <div class="atlas-zoom">
        <button class="btn" id="atlas-minus" aria-label="缩小地图">−</button>
        <button class="btn" id="atlas-plus" aria-label="放大地图">+</button>
        <button class="btn" id="atlas-fit">全图</button>
      </div>
      <button class="btn primary" id="atlas-self">回到自身</button>
    </footer>
  </section></div>`;
}

/** 大图有独立的镜头。拖动和缩放不影响场景，点已知地块才改变场景的镜头。 */
export function bindAtlas(close:()=>void){
  const canvas=$('atlas-map') as HTMLCanvasElement,ctx=canvas.getContext('2d')!;
  const sheet=canvas.closest<HTMLElement>('.atlas-sheet')!;
  const plus=$('atlas-plus') as HTMLButtonElement,minus=$('atlas-minus') as HTMLButtonElement;
  const known=G.run.board.filter(tileKnown),bounds=projectedBounds(known);
  const {minX,minY,maxX,maxY}=bounds;
  const frame:MapFrame={s:1,ox:0,oy:0};
  let w=0,h=0,base=1,zoom=1,maxZoom=1,follow=true;
  const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));

  function paint(){
    const {s}=frame;
    const limit=(offset:number,span:number,lo:number,hi:number)=>
      (hi-lo)*s<=span?span/2-(lo+hi)*s/2:clamp(offset,span-hi*s,-lo*s);
    frame.ox=limit(frame.ox,w,minX,maxX);
    frame.oy=limit(frame.oy,h,minY,maxY);
    drawMini(ctx,w,h,frame);
    plus.disabled=zoom>=maxZoom;minus.disabled=zoom<=1;
  }
  function reset(){
    w=canvas.clientWidth;h=canvas.clientHeight;
    if(!w||!h)return;
    fit(canvas,ctx,w,h,2);
    base=Math.min((w-22)/(maxX-minX),(h-24)/(maxY-minY),.52);
    maxZoom=Math.min(8,.78/base);
    zoom=1;follow=true;frame.s=base;paint();
  }
  function scale(factor:number,anchor:Point={x:w*.5,y:h*.5}){
    zoom=clamp(zoom*factor,1,maxZoom);
    const ratio=base*zoom/frame.s;
    frame.ox=anchor.x-(anchor.x-frame.ox)*ratio;
    frame.oy=anchor.y-(anchor.y-frame.oy)*ratio;
    frame.s=base*zoom;paint();
  }
  function locate(p:Point){
    let best=Infinity,target:typeof known[number]|undefined;
    for(const t of known){
      const q=project(t),d=Math.hypot(q.x*frame.s+frame.ox-p.x,q.y*frame.s+frame.oy-p.y);
      if(d<best){best=d;target=t;}
    }
    if(target&&best<=clamp(frame.s*147,14,44)){focusTile(target);close();}
  }
  plus.onclick=()=>{
    const p=project(curTile());
    scale(1.55,follow?{x:p.x*frame.s+frame.ox,y:p.y*frame.s+frame.oy}:undefined);
  };
  minus.onclick=()=>scale(1/1.55);
  $('atlas-fit').onclick=reset;
  $('atlas-self').onclick=()=>{focusTile(curTile());close();};
  sheet.parentElement!.onclick=e=>{if(e.target===e.currentTarget)close();};
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();follow=false;
    scale(Math.exp(clamp(-e.deltaY*.002,-.55,.55)),{x:e.offsetX,y:e.offsetY});
  },{passive:false});

  const points=new Map<number,Point>();
  let start:Point|undefined;
  const pos=(e:PointerEvent)=>({x:e.offsetX,y:e.offsetY});
  const length=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
  canvas.onpointerdown=e=>{
    if(e.button!==0||points.size>=2)return;
    canvas.setPointerCapture(e.pointerId);
    points.set(e.pointerId,pos(e));
    start=points.size===1?pos(e):undefined;
  };
  canvas.onpointermove=e=>{
    const old=points.get(e.pointerId);
    if(!old)return;
    const p=pos(e);
    if(start&&length(start,p)<5)return;
    start=undefined;follow=false;
    points.set(e.pointerId,p);
    const other=[...points].find(([id])=>id!==e.pointerId)?.[1];
    if(other){
      frame.ox+=(p.x-old.x)/2;frame.oy+=(p.y-old.y)/2;
      scale(length(p,other)/Math.max(1,length(old,other)),{x:(p.x+other.x)/2,y:(p.y+other.y)/2});
    }else{
      frame.ox+=p.x-old.x;frame.oy+=p.y-old.y;paint();
    }
  };
  let selection:Point|undefined;
  canvas.onpointerup=e=>{
    if(!points.delete(e.pointerId))return;
    selection=start&&length(start,pos(e))<5?pos(e):undefined;
    start=undefined;
  };
  // 等浏览器派发完点按再关弹窗，避免抬手时点中下面的地块。
  canvas.onclick=()=>{if(selection)locate(selection);selection=undefined;};
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{points.delete(e.pointerId);start=undefined;};
  reset();
  const observer=new ResizeObserver(()=>{if(w!==canvas.clientWidth||h!==canvas.clientHeight)reset();});
  observer.observe(canvas);
  $('main').inert=true;
  sheet.querySelector<HTMLButtonElement>('[data-act=close]')!.focus({preventScroll:true});
  return ()=>{observer.disconnect();$('main').inert=false;};
}
