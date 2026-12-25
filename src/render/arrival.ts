import { heldWeapon } from '../art/held';
import { ink, paper, picture, type Ctx } from '../art/images';
import { drawActor, gameShadow } from './actor';
import { disk, segment } from './primitives';
import { view } from './projection';

export const ARRIVAL_MS = 1750, LAND_MS = 765;
export const arrivalArt = ['art/opening/kick.webp', 'art/opening/flight.webp'] as const;
const [kick, flight] = arrivalArt;
const step = (t:number, start:number, end:number) => Math.max(0, Math.min(1, (t-start)/(end-start)));
const arc = (u:number) => 4*u*(1-u);

export function warmArrival() {
  picture(kick);
  picture(flight);
}

// 与片头使用同一张飞行 / 晕眩图集。演出坐标以地图角色身高为单位，地面为 y=0。
function pose(ctx:Ctx, img:HTMLImageElement, dizzy:boolean, x:number, y:number, h:number, angle:number) {
  const [l,t,w,b] = dizzy ? [35,602,1180,652] : [132,0,1000,600];
  ctx.save();
  ctx.translate(x,y); ctx.rotate(angle);
  ctx.drawImage(img,l,t,w,b,-h*w/b/2,-h/2,h*w/b,h);
  ctx.restore();
}

function burst(ctx:Ctx, x:number, y:number, r:number, points:number, angle=0) {
  ctx.beginPath();
  for(let i=0;i<points*2;i++){
    const a=angle+Math.PI*i/points, d=r*(i%2 ? .46 : 1);
    ctx.lineTo(x+d*Math.cos(a),y+d*Math.sin(a));
  }
  ctx.closePath();
  ctx.fillStyle='#ffcf40'; ctx.fill();
  ctx.strokeStyle=ink; ctx.lineWidth=.022; ctx.stroke();
}

// 左边的破格特写只保留出脚的一拍，脚尖与飞出去的少女对齐。
function kickPanel(ctx:Ctx, t:number, size:number) {
  const aunt=picture(kick);
  if(!aunt || t>415)return;
  ctx.save();
  ctx.scale(size,size); ctx.translate(-2.15*step(t,195,415)**2,-.74);
  ctx.beginPath();
  ctx.moveTo(-.15,-1.04); ctx.lineTo(1.56,-1.26); ctx.lineTo(1.05,.95); ctx.lineTo(-.15,1.19);
  ctx.closePath();
  ctx.strokeStyle=paper; ctx.lineWidth=.13; ctx.stroke();
  ctx.strokeStyle=ink; ctx.lineWidth=.064; ctx.stroke();
  ctx.fillStyle='#ef5c3e'; ctx.fill();
  ctx.save(); ctx.clip();
  for(let i=-9;i<=9;i++) segment(ctx,1.65,0,0,i*.18,i%3 ? .018 : .05,'#ffb543');
  ctx.restore();
  ctx.drawImage(aunt,-.19,-.92,1.76,1.96);
  const flash=1-step(t,105,260);
  if(flash){
    burst(ctx,1.54,-.09,.38*flash,11,.3);
    disk(ctx,1.54,-.09,.145*flash,paper);
  }
  ctx.restore();
}

function landing(ctx:Ctx, x:number, ms:number) {
  const p=step(ms,0,490);
  if(p>=1)return;
  ctx.save(); ctx.translate(x,0);
  ctx.globalAlpha*=1-p*p;
  const flash=1-step(ms,45,170);
  if(flash)burst(ctx,0,-.16,.86*flash,13,-.3);
  const r=.34+.98*(1-(1-p)**3);
  ctx.beginPath(); ctx.ellipse(0,0,r,r*.18,0,0,Math.PI*2);
  ctx.lineWidth=.06*(1-p); ctx.strokeStyle=paper; ctx.stroke();
  for(let i=0;i<10;i++){
    const a=.42+p*(.36+i%5*.13);
    disk(ctx,i%2 ? a : -a,-.04-arc(p)*(.14+i%4*.083),
      (.06+i%3*.043)*(1-p*p),'#fff2d3','#d99b6d',.014);
  }
  ctx.translate(.76,-.91-.37*p); ctx.rotate(-.23);
  ctx.scale(.011*(1-.28*p),.011*(1-.28*p));
  ctx.font='bold 42px STXingkai, "Microsoft YaHei", sans-serif';
  ctx.lineWidth=10; ctx.strokeStyle=paper; ctx.strokeText('咚！',0,0);
  ctx.lineWidth=5; ctx.strokeStyle=ink; ctx.strokeText('咚！',0,0);
  ctx.fillStyle='#f95b34'; ctx.fillText('咚！',0,0);
  ctx.restore();
}

function stars(ctx:Ctx, x:number, y:number, ms:number) {
  const size=step(ms,95,185)*(1-step(ms,565,665));
  if(!size)return;
  ctx.beginPath(); ctx.ellipse(x,y,.41,.083,-.09,0,Math.PI*2);
  ctx.strokeStyle=paper; ctx.lineWidth=size*.016; ctx.stroke();
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+ms*.012;
    burst(ctx,x+.41*Math.cos(a),y+.083*Math.sin(a)-.037*Math.cos(a),
      size*(.084+.015*Math.sin(a)),5,a);
  }
}

/** 只在首次开场后覆盖绘制，落点来自实时投影，不移动棋子，也不改变镜头。 */
export function drawArrival(ctx:Ctx, elapsedMs:number, footX:number, footY:number, height:number) {
  const img=picture(flight), ms=elapsedMs-LAND_MS;
  const endX=footX/height, hitX=endX-.21;
  const size=Math.min(1,endX/3.75,footY/height/2.2);
  const u=step(elapsedMs,100,LAND_MS);
  const x=2.2*size*(1-u)+hitX*u;
  const rise=Math.max(0,Math.min(.90,footY/height-1.57));
  const lift=(1-u)*.52*size+arc(u)*rise;
  const bounce=step(ms,58,315), hop=step(ms,670,920);
  const slide=hitX+.21*(1-(1-bounce)**2);
  // 收暗繁花背景，让片头的白描边在飞越树冠时仍然清晰。
  ctx.save();
  ctx.globalAlpha*=.22*(1-step(ms,0,560));
  ctx.fillStyle=ink; ctx.fillRect(0,0,view.w,view.h);
  ctx.restore();
  ctx.save();
  ctx.translate(0,footY); ctx.scale(height,height);
  ctx.lineJoin='round';
  if(ms<0){
    kickPanel(ctx,elapsedMs,size);
    const angle=-.32+.65*u, h=1.08*size*(1-u)+.74*u;
    const y=-lift-h/2;
    if(img)gameShadow(ctx,x,0,.78-.2*lift,.19-.08*lift);
    ctx.save(); ctx.translate(x,y); ctx.rotate(angle); ctx.scale(h,h);
    ctx.globalAlpha*=step(u,0,.13)*(1-step(u,.81,1));
    for(let i=0;i<8;i++){
      const d=.8+(u*5+i*.37)%1;
      segment(ctx,-.29,i*.085-.26,-d,i*.085-.26,i%3 ? .022 : .052,i%3 ? paper:'#ffc041');
    }
    ctx.restore();
    if(img)pose(ctx,img,false,x,y,h,angle);
  }else if(ms<670){
    landing(ctx,hitX,ms);
    const heightOffGround=.19*arc(bounce)+.046*arc(step(ms,315,451));
    if(img)gameShadow(ctx,slide,0,.88,.24-heightOffGround*.35);
    const h=.74-.14*(1-step(ms,45,110));
    // 起身前先伏低一拍，头部向上带出下一张站立动作。
    const tilt=-.12*arc(bounce)-.33*step(ms,585,670)**2;
    if(img)pose(ctx,img,true,slide,-h/2-heightOffGround,h,tilt);
    stars(ctx,slide+.15,-(img ? h : 1)-.16-heightOffGround,ms);
  }
  ctx.restore();
  if(!img || ms>=670){
    drawActor(ctx,{scene:'map',key:'cast/girl',weapon:heldWeapon(),x:ms<0 ? x*height : footX,y:footY,
      height,lift:height*(lift+.13*arc(hop)),lean:ms<0 ? .72 : .31*(1-hop)*Math.cos(hop*5)});
  }
  if(elapsedMs<105){
    ctx.save(); ctx.globalAlpha*=1-step(elapsedMs,0,105);
    ctx.fillStyle='#fff7df'; ctx.fillRect(0,0,view.w,view.h); ctx.restore();
  }
}
