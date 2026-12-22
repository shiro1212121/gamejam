import { drawStoryMap } from './story';
import { drawArrival } from './arrival';
import { drawCrossings } from './crossings';
import { leads } from '../landmarks';
import { G, hasDoorCost } from '../state';
import { unopened } from '../loot';
import { chestTiers } from '../data/chestRules';
import { blockedOptions, curTile, doorForLink, doorVisible, entryCost, linkVisible, moveOptions, tileKnown } from '../board';
import type { BoardDoor, BoardTile, TileKind } from '../types';
import { type Ctx, cover, ink, jade, paper, picture, red, sprite, stamp } from '../art/images';
import { heldWeapon } from '../art/held';
import { art, floorArt, portrait } from '../art/resolve';
import { drawActor, gameShadow, petals } from './actor';
import { disk, label, pill, segment } from './primitives';
import { CX,CY, type Point, diamondHit, screen, view } from './projection';

export const tileNames: Record<TileKind,string> = {start:'起点',empty:'小径',enemy:'守卫',ghost:'旅人',event:'奇遇',gate:'关主',extract:'飞升门'};
export const choiceList=()=>[...moveOptions(),...blockedOptions()];
type Badge = {x:number;y:number;w:number;h:number};
const options=new Map<number,Badge>(), doorSpots=new Map<string,Badge>();
const inside=(p:Point,b:Badge)=>Math.abs(p.x-b.x)<b.w/2+4&&Math.abs(p.y-b.y)<b.h/2+4;

export function doorAt(p:Point) {
  for(const [key,b] of doorSpots)if(inside(p,b))return key;
  return null;
}
export function pickAt(p:Point):number|null {
  let best:number|null=null,score=1.04;
  const origin=screen(curTile()),doorKey=doorAt(p);
  for(const o of choiceList()){
    if('door' in o&&o.door.key===doorKey)return o.id;
    const b=options.get(o.id);
    if(b&&inside(p,b))return o.id;
    const t=G.run.board[o.id],q=screen(t);
    const r=diamondHit(p,t);
    const d=Math.hypot(p.x-origin.x-(q.x-origin.x)*.62,p.y-origin.y-(q.y-origin.y)*.62);
    const test=Math.min(r,d/Math.max(15,view.scale*39));
    if(test<score){best=o.id;score=test;}
  }
  return best;
}

function plate(ctx:Ctx,t:BoardTile) {
  const p=screen(t),s=view.scale;
  const img=t.visited ? picture(floorArt(G.run.mapId,t)) || sprite('tiles/04-cloud') : sprite('tiles/04-cloud');
  if(img) {
    ctx.drawImage(img,p.x-CX*s,p.y-CY*s,640*s,396*s);
  } else {
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(s,s);ctx.beginPath();
    ctx.moveTo(-280,0);ctx.lineTo(0,-158);ctx.lineTo(280,0);ctx.lineTo(0,158);ctx.closePath();
    ctx.fillStyle=paper;ctx.fill();ctx.lineWidth=5;ctx.strokeStyle=jade;ctx.stroke();ctx.restore();
  }
}

function road(ctx:Ctx,t:BoardTile,id:number) {
  if(id<=t.id || !linkVisible(t.id,id))return;
  const a=screen(t),b=screen(G.run.board[id]),d=doorForLink(t.id,id);
  const scale=view.scale;
  segment(ctx,a.x,a.y,b.x,b.y,scale*48,'#614c41');
  segment(ctx,a.x,a.y,b.x,b.y,scale*41,d&&!d.opened?'#bf8b63':'#eac881');
  segment(ctx,a.x,a.y,b.x,b.y,scale*27,'#fff2ce');
}

/** 朱漆双扇门和铜锁。暗门显形后用紫色门扇，凑齐开门物品时锁身变青。 */
function lockedGate(ctx:Ctx,x:number,y:number,size:number,secret:boolean,ready:boolean) {
  ctx.save();ctx.translate(x,y);ctx.scale(size/36,size/36);
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.beginPath();ctx.roundRect(-13,-8,26,23,2);
  ctx.fillStyle=secret?'#794a79':'#ba4034';ctx.fill();
  ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.stroke();
  segment(ctx,0,-5,0,14,1.7,ink);
  for(const side of [-1,1])segment(ctx,side*10,-5,side*10,13,2.2,secret?'#ce98ce':'#ff9261');
  pill(ctx,0,15,30,4,'#ffdf94',ink,1.6);
  // 飞檐沿用撤离门的黛瓦和金边，锁孔在最小地图比例下仍清晰。
  ctx.beginPath();ctx.moveTo(-17,-11);
  ctx.quadraticCurveTo(-10,-9,-2,-16);ctx.lineTo(2,-16);
  ctx.quadraticCurveTo(10,-9,17,-11);ctx.quadraticCurveTo(16,-5,12,-5);
  ctx.lineTo(-12,-5);ctx.quadraticCurveTo(-16,-5,-17,-11);ctx.closePath();
  ctx.fillStyle='#32636a';ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.stroke();
  segment(ctx,-12,-7.3,12,-7.3,1.6,'#ffe396');
  ctx.beginPath();ctx.arc(0,2,4.3,Math.PI,2*Math.PI);
  ctx.strokeStyle=ink;ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle='#fff0bc';ctx.lineWidth=2;ctx.stroke();
  ctx.beginPath();ctx.roundRect(-7.5,1,15,10,2);
  ctx.fillStyle=ready?'#87f4c8':'#ffce4b';ctx.fill();
  ctx.strokeStyle=ink;ctx.lineWidth=1.8;ctx.stroke();
  disk(ctx,0,5,1.8,ink);
  segment(ctx,0,5,0,8.2,2.1,ink);
  ctx.restore();
}

function drawDoor(ctx:Ctx,d:BoardDoor) {
  if(d.opened || !doorVisible(d) || !linkVisible(d.hostId,d.toId))return;
  const adjacent=G.run.cur===d.hostId || G.run.cur===d.toId;
  const a=screen(G.run.board[d.hostId]),b=screen(G.run.board[d.toId]);
  const size=Math.min(50,94*view.scale)*(adjacent?1:.82);
  const midX=(a.x+b.x)/2,midY=(a.y+b.y)/2;
  let x=midX,y=midY;
  if(adjacent){
    // 朝上走的门沿菱形接缝向外让开角色和宝箱。纵向捷径让开角色的头部。
    const from=d.hostId===G.run.cur?a:b;
    if(y<from.y){
      if(Math.abs(x-from.x)<1)y-=size*.68;
      else{
        const shift=size*(x>from.x ? .8 : .6);
        x+=Math.sign(x-from.x)*shift;
        y+=shift*.56;
      }
    }
    // 门身和原来接缝的中心都响应点击。
    doorSpots.set(d.key,{x,y,w:Math.max(size,Math.abs(x-midX)*2),h:Math.max(size,Math.abs(y-midY)*2)});
  }
  lockedGate(ctx,x,y,size,d.kind==='secret',adjacent&&hasDoorCost(d.cost));
}

function moveLabel(ctx:Ctx,x:number,y:number,w:number,h:number,text:string,color:string) {
  stamp(ctx,'dice/jade-move',x-w/2+h*.52,y,h*.97);
  label(ctx,text,x+h*.4,y,h*.43,color,w-h*1.22);
}

function marker(ctx:Ctx,t:BoardTile,selected:boolean,time:number,opening:boolean) {
  const p=screen(t),s=view.scale,here=t.id===G.run.cur;
  if(!t.visited) {
    if(!selected) {
      const from=curTile(),size=Math.min(52,Math.max(32,96*s));
      const costly=from.links.includes(t.id)&&linkVisible(from.id,t.id)&&entryCost(t)>1;
      const door=costly?doorForLink(from.id,t.id):undefined;
      const showCost=costly&&(!door||door.opened);
      label(ctx,'?',p.x,p.y-(showCost?8:0),size,'#78522f');
      if(showCost){
        const h=Math.max(24,size*.58);
        moveLabel(ctx,p.x,p.y+size*.5,3*h,h,`需 ${entryCost(t)} 点`,'#75532a');
      }
    }
    return;
  }
  const obj=t.kind==='extract'||(t.kind==='enemy'||t.kind==='gate'||t.kind==='ghost'||t.kind==='event')&&!t.cleared;
  const dx=here ? (t.kind==='extract'?95:82)*s : 0;
  const chest=unopened(t);
  if(!here && !obj && !chest && !t.loot.length && !selected) {
    if(t.kind==='start'||t.bypassed)label(ctx,t.bypassed?'已绕开':'起点',p.x,p.y,Math.max(13,25*s),'#685435');
  }
  if(t.kind==='extract') {
    stamp(ctx,'props/gate',p.x+dx,p.y-62*s,202*s);
  } else if(!here&&obj && t.kind==='event') {
    disk(ctx,p.x,p.y-22*s,40*s,paper,ink);
    label(ctx,'奇',p.x,p.y-22*s,Math.max(16,45*s),'#9d414a');
  } else if(!here&&obj) {
    const path=portrait(t.refId||'');
    if(path && path!==art('cast/tiger'))drawActor(ctx,{key:'cast/tiger',scene:'map',height:163*s,x:p.x,y:p.y+12*s,path});
    else if(path)drawActor(ctx,{key:'cast/tiger',scene:'map',height:163*s,x:p.x,y:p.y+12*s});
    else stamp(ctx,'hud/alert',p.x,p.y-25*s,91*s);
    if(!selected){
      const k=t.fled && t.kind!=='gate'?'可绕开':tileNames[t.kind];
      pill(ctx,p.x,p.y+43*s,58,22,red,ink,1.2);label(ctx,k,p.x,p.y+43*s,12,paper);
    }
  }
  if((chest||t.loot.length||opening)&&(!obj||here&&t.kind!=='extract')) {
    const xx=p.x+dx,yy=p.y+26*s;
    const opened=opening||!chest;
    const size=(here?188:164)*s;
    gameShadow(ctx,xx,yy,size*.95,.2);
    stamp(ctx,opened?'props/chest-open':'props/chest-closed',xx,yy-.48*size,size);
    if(chest&&!selected&&!opening&&s>=.24){
      const h=Math.max(20,Math.min(30,61*s)),x=here?xx:xx+size*.12,y=yy-size*(here ? .91 : .96);
      pill(ctx,x,y,h*2.03,h,chest.tier==='high'?'#ad3835':chest.tier==='medium'?'#ffcf72':'#fff7e5',ink,1.5);
      stamp(ctx,'dice/jade-search',x-h*.46,y,h*.94);
      label(ctx,'×'+chestTiers[chest.tier].dice,x+h*.4,y,h*.63,chest.tier==='high'?paper:ink);
    }
    if(opening) {
      const a=1-(time%1);
      for(let i=0;i<6;i++)disk(ctx,xx+Math.cos(i*1.05)*(50+a*69)*s,yy-(78+Math.sin(i*1.05)*97)*s,2.6,'#ffe895');
    }
  }
}

function arrow(ctx:Ctx,t:BoardTile,blocked:boolean,clock:number) {
  const here=screen(curTile()),dest=screen(t),s=view.scale;
  const cost=entryCost(t),locked=t.ring>G.run.maxRing;
  const mp=G.run.pendingMp,missing=cost-mp;
  const unit=Math.min(40,Math.max(29,70*s)),unavailable=blocked||locked;
  const h=unit*(unavailable?1:1.46),w=unit*(unavailable?2.55:3.6);
  let {x,y}=dest;
  // 横跨两列的捷径在窄屏会超出画面。只收回选路签，门和箭头仍然钉在原路上。
  if(!view.free&&Math.abs(y-here.y)<1){
    const margin=w/2+6;
    x=Math.max(margin,Math.min(view.w-margin,x));
    if(x!==dest.x&&Math.abs(x-(here.x+dest.x)/2)<w/2+22){
      const occupiedBelow=G.run.board.some(other=>{
        if(!tileKnown(other))return false;
        const p=screen(other);
        return p.y>here.y&&p.y-here.y<3*h&&Math.abs(p.x-x)<w;
      });
      y+=(occupiedBelow?-1:1)*(h/2+22);
    }
  }
  if(!blocked){
    const u=.5+.02*Math.sin(clock*5);
    ctx.save();ctx.translate(here.x+(dest.x-here.x)*u,here.y+(dest.y-here.y)*u);
    ctx.rotate(Math.atan2(dest.y-here.y,dest.x-here.x));
    stamp(ctx,'hud/arrow',0,0,Math.max(24,Math.min(46,76*s)));
    ctx.restore();
  }
  pill(ctx,x,y,w,h,!unavailable&&missing>0?'#ffe5b9':paper,ink,1.8);
  if(unavailable)moveLabel(ctx,x,y,w,h,blocked?'已上锁':'未开放','#994637');
  else{
    const tx=x+unit*.39;
    stamp(ctx,'dice/jade-move',x-w/2+unit*.6,y,unit*.91);
    label(ctx,`需 ${cost} · 已有 ${mp}`,tx,y-unit*.29,unit*.4,ink,unit*2.26);
    label(ctx,missing>0?`还差 ${missing} 点`:`走后余 ${-missing} 点`,tx,y+unit*.25,unit*.43,missing>0?'#9a4622':jade,unit*2.17);
  }
  options.set(t.id,{x,y,w,h});
}

let lastShift=0,lastTime=0;
export type MapMotion = {pos:Point;yaw:number; lift:number; running:boolean; casting:boolean; gathering:boolean; opening:boolean; arrivalMs?:number};
export function drawMap(ctx:Ctx,m:MapMotion,clock:number,reduced:boolean) {
  const r=G.run,s=view.scale;
  cover(ctx,'scenes/meadow',view.w,view.h);
  if(!r.active||!r.board.length)return;
  if(!reduced)petals(ctx,view.w,view.h,clock,11);
  const targets=new Map(leads().map(x=>[x.target.id,x]));
  const all=r.board.filter(tileKnown).sort((a,b)=>a.col+a.row-b.col-b.row);
  const choosing=r.pendingMp>0&&!m.running;
  const candidates=choosing?choiceList():[];
  const visible=all.filter(t=>{const p=screen(t);return p.x>-340*s&&p.y>-250*s&&p.x<view.w+340*s&&p.y<view.h+350*s;});
  options.clear();doorSpots.clear();
  for(const t of all)for(const id of t.links)road(ctx,t,id);
  for(const t of visible)plate(ctx,t);
  drawCrossings(ctx,visible,targets,choosing);
  if(choosing)for(const o of candidates) {
    const a=screen(curTile()),b=screen(r.board[o.id]),locked='door' in o||r.board[o.id].ring>r.maxRing;
    if(locked)ctx.setLineDash([5,6]);
    segment(ctx,a.x,a.y,b.x,b.y,Math.min(11,s*20),paper);
    segment(ctx,a.x,a.y,b.x,b.y,Math.min(5,s*10),locked?'#a34b42':jade);
    ctx.setLineDash([]);
  }
  const player=screen(m.pos),cur=curTile();
  const shift=unopened(cur)||cur.loot.length||cur.kind==='extract'||m.opening||choosing?-75:0;
  const k=reduced||!r.step&&!choosing?1:Math.min(1,(clock-lastTime)*18);
  lastShift+=(shift-lastShift)*k; lastTime=clock;
  const offset=lastShift*s;
  // 以脚底为支点，投骰、翻箱和移动时交回各自的动作。时钟不参与玩法抽样。
  const idle=!reduced&&!m.casting&&!m.running&&!m.opening&&!m.gathering;
  const phase=clock*2*Math.PI/3.15;
  const drawHero=()=>drawActor(ctx,{scene:'map',x:player.x+offset,y:player.y+34*s,height:s*238,
    breath:idle?Math.sin(phase):0,lean:idle?.014*Math.sin(phase-.85):0,
    weapon:heldWeapon(),action:m.running?'step':m.casting?'toss':'idle',
    lift:m.lift*s,yaw:m.yaw,key:m.running?'cast/g2':m.casting?'cast/g1':'cast/girl'});
  // 翻找特写会重画人物和脚边的箱子。原地图保留其余地块，拖远镜头时也只有一个角色。
  let drawn=m.gathering||m.arrivalMs!=null;
  for(const t of visible) {
    if(m.gathering&&t.id===r.cur)continue;
    if(!drawn&&player.y<screen(t).y){drawHero();drawn=true;}
    marker(ctx,t,candidates.some(o=>o.id===t.id),clock,m.opening&&t.id===r.cur);
  }
  if(!drawn)drawHero();
  for(const d of r.doors)drawDoor(ctx,d);
  for(const o of candidates)arrow(ctx,r.board[o.id],'door'in o,reduced?0:clock);
  if(m.arrivalMs!=null)drawArrival(ctx,m.arrivalMs,player.x+offset,player.y+34*s,s*238);
  else if(!m.running&&!m.gathering)drawStoryMap(ctx,clock,reduced,choosing);
}
