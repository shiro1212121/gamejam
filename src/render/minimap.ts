import { landmarksForStory, guidedStep } from '../storyGoal';
import { unopened } from '../loot';
import { G } from '../state';
import { curTile, doorForLink, linkVisible, tileKnown } from '../board';
import { type Ctx, jade, paper, red, ink, stamp } from '../art/images';
import { DX, DY, project, projectedBounds, view } from './projection';
import { disk, label, segment } from './primitives';
import type { BoardTile, TileKind } from '../types';

const colors:Record<TileKind,string> = {
  start:'#557d6c', empty:'#729679', event:'#a167ba', enemy:'#bf5c3e', ghost:'#3c799f', gate:'#8e2a42', extract:'#128464',
};
export type MapFrame={s:number;ox:number;oy:number};
export const miniTransform:MapFrame={s:1,ox:0,oy:0};
function localFrame(w:number,h:number,known:BoardTile[]){
  const bounds=projectedBounds(known.length?known:[curTile()]);
  const bw=bounds.maxX-bounds.minX,bh=bounds.maxY-bounds.minY;
  // 小窗保留附近几条岔路的可读性。行路图单独缩放，不能改写小窗的拖动坐标。
  const s=Math.min((w-12)/Math.min(bw,DX*8),(h-10)/Math.min(bh,DY*7));
  const origin=(size:number,lo:number,hi:number,cam:number)=>{
    const gap=(size-(hi-lo)*s)/2;
    return gap>=0?gap-lo*s:Math.max(size-hi*s,Math.min(-lo*s,size/2-cam*s));
  };
  return {s,ox:origin(w,bounds.minX,bounds.maxX,view.camX),oy:origin(h,bounds.minY,bounds.maxY,view.camY)};
}

function mapTile(ctx:Ctx,t:BoardTile,x:number,y:number,r:number){
  const here=t.id===G.run.cur;
  const fill=here?red:t.visited?jade:'#fff9e7';
  const stroke=here?'#883035':t.visited?'#184c42':'#987443';
  const edge=Math.min(2.2,r*.16);
  ctx.save();ctx.translate(x,y);ctx.scale(1,.73);ctx.rotate(Math.PI/4);
  ctx.beginPath();ctx.roundRect(-r*.76,-r*.76,r*1.52,r*1.52,r*.32);
  ctx.lineWidth=edge;ctx.strokeStyle=stroke;ctx.fillStyle=fill;ctx.fill();ctx.stroke();ctx.restore();
  if(here){
    disk(ctx,x,y,r*.39,paper);
    const pin=Math.max(6,r),top=y-pin*1.65;
    ctx.fillStyle=red;ctx.strokeStyle=paper;ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x,top,pin*.71,Math.PI*.78,Math.PI*2.22);
    ctx.lineTo(x,y-pin*.36);ctx.closePath();ctx.stroke();ctx.fill();
    disk(ctx,x,top,pin*.29,paper);
  }else if(!t.visited){
    if(r>=9)label(ctx,'?',x,y,r*.98,'#825c37');
  }else if(t.kind==='extract'){
    if(r>=7)stamp(ctx,'props/gate',x,y-r*.27,r*1.84);
    else disk(ctx,x,y,r*.61,'#56d8cf',ink,1);
  }else if(!t.cleared&&['enemy','gate','ghost','event'].includes(t.kind)){
    const mark=t.kind==='event'?'奇':t.kind==='ghost'?'旅':t.kind==='gate'?'关':'守';
    if(r>=10)label(ctx,mark,x,y,r*.88,paper);
    else disk(ctx,x,y,r*.53,colors[t.kind],paper,1);
  }
  if(t.visited&&(unopened(t)||t.loot.length)){
    if(r>=7)stamp(ctx,'props/chest-closed',x+(here?r*.88:0),y-r*.15,r*1.56);
    else disk(ctx,x+r*.7,y-r*.6,Math.max(2,r*.55),'#ffc544',ink,1);
  }
}

export function drawMini(ctx:Ctx,w:number,h:number,atlas?:MapFrame) {
  ctx.clearRect(0,0,w,h);
  const r=G.run;
  if(!r.active || !r.board.length)return;
  const known=r.board.filter(tileKnown);
  const {s,ox,oy}=atlas||Object.assign(miniTransform,localFrame(w,h,known));
  const at=(id:number)=>{const p=project(r.board[id]);return {x:p.x*s+ox,y:p.y*s+oy};};
  const radius=atlas?Math.max(2.5,Math.min(31,s*104)):Math.max(1.35,Math.min(5.5,s*85));
  const outline=Math.min(1.5,radius*.55);
  for(const t of known)for(const id of t.links) {
    if(id<t.id||(!t.explored&&!r.board[id].explored)||!linkVisible(t.id,id))continue;
    const a=at(t.id),b=at(id),d=doorForLink(t.id,id);
    const locked=d&&!d.opened;
    const line=atlas?Math.max(2,Math.min(radius*.44,7)):Math.max(.8,radius*.62);
    if(atlas)segment(ctx,a.x,a.y,b.x,b.y,line+3,'#fff9e4');
    segment(ctx,a.x,a.y,b.x,b.y,line,locked?'#bb7333':'#589176');
    if(locked){
      const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
      if(atlas&&radius>=12){
        const size=Math.min(8,radius*.51);
        ctx.save();ctx.translate(x,y);ctx.strokeStyle=ink;ctx.lineWidth=1.7;
        ctx.beginPath();ctx.arc(0,-size*.42,size*.53,Math.PI,Math.PI*2);ctx.stroke();
        ctx.beginPath();ctx.roundRect(-size,-size*.43,size*2,size*1.35,2);
        ctx.fillStyle='#ffc65a';ctx.fill();ctx.stroke();disk(ctx,0,size*.2,1.45,ink);ctx.restore();
      }else disk(ctx,x,y,atlas?radius*.51:Math.min(2.4,radius),'#fab85b',ink,outline);
    }
  }
  ctx.save();ctx.setLineDash([3,3]);ctx.strokeStyle='#467863';ctx.lineWidth=1;
  const sw=view.w/view.scale*s,sh=view.h/view.scale*s;
  const x0=Math.max(3,view.camX*s+ox-sw/2),y0=Math.max(3,view.camY*s+oy-sh/2);
  const x1=Math.min(w-3,view.camX*s+ox+sw/2),y1=Math.min(h-3,view.camY*s+oy+sh/2);
  if(x1>x0&&y1>y0&&(!atlas||x1-x0<w-8||y1-y0<h-8))ctx.strokeRect(x0,y0,x1-x0,y1-y0);
  ctx.restore();
  if(atlas){
    for(const t of known){const {x,y}=at(t.id);mapTile(ctx,t,x,y,radius);}
    for(const [id,mark] of landmarksForStory()){
      if(id===r.cur)continue;
      const {x,y}=at(id),size=Math.max(6,Math.min(14,radius*.87));
      disk(ctx,x,y-size, size,'#a63530',paper,1.4);
      if(size>=8)label(ctx,mark,x,y-size,size*1.45,paper);
    }
    const next=guidedStep();
    if(next!=null&&next>=0){
      const {x,y}=at(next);
      disk(ctx,x+radius*.8,y-radius*.7,Math.max(3,radius*.4),'#ffd44d',ink,1.5);
    }
    return;
  }
  for(const t of known) {
    const {x,y}=at(t.id);
    if(!t.visited){
      disk(ctx,x,y,radius,paper,'#486659',outline);
      continue;
    }
    const live=!t.cleared||t.kind==='extract';
    disk(ctx,x,y,radius,live?colors[t.kind]:jade,paper,outline);
    if(unopened(t)||t.loot.length)disk(ctx,x+radius*.68,y-radius*.68,Math.max(1.35,radius*.52),'#f7b627',ink,outline);
    if(t.kind==='extract') {
      ctx.save();ctx.strokeStyle='#144f49';ctx.lineWidth=1.4;ctx.strokeRect(x-radius-1,y-radius-1,radius*2+2,radius*2+2);ctx.restore();
    }
  }
  const {x,y}=at(r.cur);disk(ctx,x,y,radius+1.5,red,paper);disk(ctx,x,y,Math.min(1.8,radius*.78),paper);
}
