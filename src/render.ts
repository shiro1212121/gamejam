import { G } from './state';
import { curTile, linkVisible } from './board';
import { VIEW } from './config';
import { imageRevision, warmArt } from './art/images';
import { view, project, screen, unproject, projectedBounds, type Point } from './render/projection';
import { choiceList, doorAt, drawMap, pickAt } from './render/map';
import { drawMini, miniTransform } from './render/minimap';
import { heldWeapon } from './art/held';
import { drawActor } from './render/actor';
import { ARRIVAL_MS, LAND_MS } from './render/arrival';
import { Playback } from './presentation/playback';
import { playLaunch } from './presentation/audio';
import type { BoardTile } from './types';

export { view };
export const sx=(x:number,y:number)=>screen({x,y}).x;
export const sy=(x:number,y:number)=>screen({x,y}).y;
let world: HTMLCanvasElement, wctx: CanvasRenderingContext2D;
let mini: HTMLCanvasElement, mctx: CanvasRenderingContext2D;
let cssW=0,cssH=0,miniW=0,miniH=0;
let yaw=0,casting=false,gathering=false,openingUntil=0,dirty=true;
let dragging=false,dragMoved=false,suppressClick=false;
let miniStartX=0,miniStartY=0,miniMoved=false;
let startX=0,startY=0,startCamX=0,startCamY=0;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
type Travel={from:BoardTile;to:BoardTile;cam:Point;t:number;duration:number;startYaw:number;endYaw:number;done:()=>void};
let travel:Travel|null=null;
let travelTimer=0;

export function fit(c:HTMLCanvasElement,ctx:CanvasRenderingContext2D,w:number,h:number,minRatio=1) {
  const d=Math.min(Math.max(window.devicePixelRatio||1,minRatio),2);
  c.width=Math.max(1,Math.round(w*d));c.height=Math.max(1,Math.round(h*d));
  ctx.setTransform(d,0,0,d,0,0);
  ctx.imageSmoothingQuality='high';
}
export function initRender() {
  world=document.getElementById('world') as HTMLCanvasElement;
  mini=document.getElementById('minimap') as HTMLCanvasElement;
  wctx=world.getContext('2d')!;mctx=mini.getContext('2d')!;
  warmArt();bindCamera();resizeAll();
  window.addEventListener('resize',resizeAll);
  if(typeof ResizeObserver!=='undefined'){
    const ob=new ResizeObserver(()=>{if(mini.clientWidth!==miniW||mini.clientHeight!==miniH)resizeAll();});
    ob.observe(mini);
  }
}
function computeView(){
  view.w=cssW; view.h=cssH;
  // 在安全区留出两格跨线和上下操作区。小窗略收镜头。
  const ideal=Math.min(cssW/2200,cssH/1210)*(2.6/Math.max(1,VIEW.tiles));
  view.scale=Math.max(Math.min(VIEW.minScale,.32),Math.min(VIEW.maxScale,ideal));
}
export function resizeAll(){
  const stage=document.getElementById('stage')!;
  cssW=stage.clientWidth;cssH=stage.clientHeight;
  miniW=mini.clientWidth;miniH=mini.clientHeight;
  fit(world,wctx,cssW,cssH);fit(mini,mctx,miniW||164,miniH||70);
  computeView();renderAll();
}
function localPoint(x:number,y:number) {
  const b=world.getBoundingClientRect();return {x:x-b.left,y:y-b.top};
}
export function screenToWorld(clientX:number,clientY:number) {
  const p=localPoint(clientX,clientY);return unproject(p.x,p.y);
}
function clampCamera(){
  if(!G.run.board.length)return;
  const b=projectedBounds(G.run.board);
  view.camX=Math.max(b.minX,Math.min(b.maxX,view.camX));
  view.camY=Math.max(b.minY,Math.min(b.maxY,view.camY));
}
export function consumeClickSuppressed(){const x=suppressClick;suppressClick=false;return x;}
export function isCameraDragClick(e:MouseEvent){
  return (e.target===world&&suppressClick)||(e.target===mini&&miniMoved);
}
export function isCameraFree(){return view.free;}
export function isPlayerOffscreen(){
  if(!G.run.active||!G.run.board.length)return false;
  const p=screen(curTile());
  return p.x<0||p.x>cssW||p.y<0||p.y>cssH;
}
// 仅在跟随模式下让朝正下方的捷径避开操作区。手动拖图仍按原坐标定位。
let actionBounds:DOMRect|undefined;
function followPoint(tile:BoardTile){
  const p=project(tile),bar=actionBounds;
  if(!bar?.width||bar.right<cssW/2-50)return p;
  const down=tile.links.find(id=>{
    const t=G.run.board[id];
    return t.row>tile.row && t.col-tile.col===t.row-tile.row && linkVisible(tile.id,id);
  });
  if(down==null)return p;
  const bottom=cssH/2+(project(G.run.board[down]).y-p.y)*view.scale+26;
  if(bottom<=bar.top)return p;
  if(bar.right<=cssW/2+8){
    // 矮横屏的移动按钮靠左，给路签留出按钮右侧的空隙。
    p.x-=(bar.right+50-cssW/2)/view.scale;
  }else p.y+=(bottom-bar.top)/view.scale;
  return p;
}
export function focusPlayer(){
  view.free=false;
  if(G.run.active&&G.run.board.length){
    const p=followPoint(curTile());view.camX=p.x;view.camY=p.y;view.ready=true;
    if(!G.run.step)yaw=0;
  }
  dirty=true;
}
export function focusTile(t:BoardTile){
  if(t.id===G.run.cur){focusPlayer();return;}
  const p=project(t);
  view.free=true;view.camX=p.x;view.camY=p.y;dirty=true;
}
function bindCamera(): void {
  world.addEventListener('pointerdown', e => {
    if (!G.run.active || isTraveling()) return;
    dragging = true; dragMoved = false; suppressClick = false;
    startX = e.clientX; startY = e.clientY;
    startCamX = view.camX; startCamY = view.camY;
    world.setPointerCapture(e.pointerId);
  });
  world.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (Math.hypot(dx, dy) > 5) dragMoved = true;
    if (!dragMoved) return;
    view.free = true;
    view.camX = startCamX - dx / view.scale;
    view.camY = startCamY - dy / view.scale;
    clampCamera();dirty=true;
  });
  const end = () => {
    if (dragMoved) suppressClick = true;
    dragging = false;
  };
  world.addEventListener('pointerup', end);
  world.addEventListener('pointercancel', end);

  // 轻点打开地图。拖动才移镜头，使用按下时的比例，防止视野跟随时跳动。
  let dragFrame=miniTransform;
  const moveMiniCam = (e: PointerEvent) => {
    const r = mini.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    view.camX = (px - dragFrame.ox) / dragFrame.s;
    view.camY = (py - dragFrame.oy) / dragFrame.s;
    view.free = true;
    clampCamera();dirty=true;
  };
  mini.addEventListener('pointerdown', e => {
    if (!G.run.active || isTraveling()) return;
    miniStartX=e.clientX;miniStartY=e.clientY;miniMoved=false;
    dragFrame={...miniTransform};
    mini.setPointerCapture(e.pointerId);
  });
  mini.addEventListener('pointermove', e => {
    if (!(e.buttons & 1)||!mini.hasPointerCapture(e.pointerId))return;
    if(Math.hypot(e.clientX-miniStartX,e.clientY-miniStartY)>5)miniMoved=true;
    if(miniMoved)moveMiniCam(e);
  });
}


const arrival=new Playback();
let arrivalMs:number|undefined;
/** 角色已经在起点。飞入只接管绘制与输入，不产生第二次落格或出发。 */
export function launchIntoMap(done:()=>void){
  if(reduced())return;
  const hud=document.getElementById('hud')!;
  hud.inert=true;
  let landed=false;
  playLaunch('kick');
  arrival.run(ARRIVAL_MS,t=>{
    if(!landed&&t>=LAND_MS){landed=true;playLaunch('land');}
    arrivalMs=t;
    renderWorld();
  },()=>{
    arrivalMs=undefined;
    hud.inert=false;
    done();
  });
}
export function isTraveling(){return !!travel||arrival.playing;}
export function finishTravel(){
  if(arrival.playing){arrival.skip();return;}
  const old=travel;
  if(!old)return;
  travel=null;window.clearTimeout(travelTimer);
  yaw=old.endYaw;old.done();
}
/** 先播放移动，再由唯一的落脚回调提交位置和本趟视野。 */
export function walk(from:BoardTile,to:BoardTile,done:()=>void){
  const endYaw=project(to).x<project(from).x?Math.PI:0;
  view.free=false;
  travel={from,to,cam:{x:view.camX,y:view.camY},t:performance.now(),duration:yaw!==endYaw?460:330,startYaw:yaw,endYaw,done};
  if(reduced()){finishTravel();return;}
  travelTimer=window.setTimeout(finishTravel,travel.duration+120);
}
export function castPose(value:boolean){casting=value;dirty=true;}
export function gatherPoseActive(value:boolean){gathering=value;dirty=true;}
export function openChest(){openingUntil=performance.now()+620;dirty=true;}
const mix=(a:number,b:number,k:number)=>a+(b-a)*k;
const smooth=(x:number)=>x*x*(3-2*x);
export function renderWorld(){
  const r=G.run,now=performance.now();
  if(!wctx)return;
  let pos:Point=r.active&&r.board.length?curTile():{x:0,y:0},angle=yaw,lift=0,running=false;
  if(travel){
    const f=Math.min(1,(now-travel.t)/travel.duration);
    const turn=travel.startYaw!==travel.endYaw ? .38 : 0;
    const u=Math.max(0,(f-turn)/(1-turn)),k=smooth(u);
    angle=turn?mix(travel.startYaw,travel.endYaw,smooth(Math.min(1,f/turn))):travel.endYaw;
    pos={x:mix(travel.from.x,travel.to.x,k),y:mix(travel.from.y,travel.to.y,k)};
    lift=4*u*(1-u)*103; running=u>0;
    const goal=followPoint(travel.to);
    view.camX=mix(travel.cam.x,goal.x,k);view.camY=mix(travel.cam.y,goal.y,k);
  }else if(r.active&&!view.free&&r.board.length)focusPlayer();
  drawMap(wctx,{pos,yaw:angle,lift,running,casting,gathering,opening:now<openingUntil,arrivalMs},now*.001,reduced());
  document.getElementById('btn-focus')?.classList.toggle('show',isPlayerOffscreen());
}
export function renderMinimap(){if(mctx&&miniW&&miniH)drawMini(mctx,miniW,miniH);}
export function renderPaperdoll(){
  const c=document.getElementById('paperdoll') as HTMLCanvasElement;
  if(!c)return;
  const ctx=c.getContext('2d')!,w=c.clientWidth||96,h=c.clientHeight||96;
  fit(c,ctx,w,h);
  drawActor(ctx,{key:'cast/girl',weapon:heldWeapon(),scene:'map',x:w/2,y:h*.96,height:h*.94});
}
export function renderAll(){
  // 只在界面刷新或窗口改变时读布局，动画逐帧复用。
  actionBounds=document.getElementById('map-actions')?.getBoundingClientRect();
  renderWorld();renderMinimap();renderPaperdoll();dirty=false;
}
export function startRenderLoop(){
  let prev=0,rev=-1;
  const tick=(now:number)=>{
    if(arrival.playing){requestAnimationFrame(tick);return;}
    if(travel && now>=travel.t+travel.duration)finishTravel();
    const loaded=imageRevision()!==rev;
    if(loaded || dirty || travel || (G.run.active&&!gathering&&now-prev>(reduced()?300:48)&&!document.getElementById('modal-root')?.childElementCount)){
      rev=imageRevision();prev=now;
      if(loaded)renderPaperdoll();
      if(G.run.active){renderWorld();if(dirty||travel||loaded)renderMinimap();}
      dirty=false;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
export function pickDoor(x:number,y:number){return doorAt(localPoint(x,y));}
export function pickMoveTarget(x:number,y:number){
  if(!G.run.active||!G.run.pendingMp)return null;
  return pickAt(localPoint(x,y));
}
export function pickMoveByDir(dx:number,dy:number){
  const start=screen(curTile());let best:number|null=null,angle=Infinity;
  for(const o of choiceList()){
    const q=screen(G.run.board[o.id]),a=Math.atan2(q.y-start.y,q.x-start.x)-Math.atan2(dy,dx);
    const d=Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));
    if(d<angle){angle=d;best=o.id;}
  }
  return best;
}
