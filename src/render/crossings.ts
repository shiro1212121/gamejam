import { G } from '../state';
import { doorForLink, linkVisible } from '../board';
import type { BoardTile } from '../types';
import type { Lead } from '../landmarks';
import { ink, type Ctx } from '../art/images';
import { screen, view } from './projection';
import { segment } from './primitives';

/** 短木板平贴两张地块的接缝。长边仍用底层路面，暗门露出前不画通路。 */
function seam(ctx:Ctx,a:BoardTile,b:BoardTile){
  const p=screen(a),q=screen(b),x=q.x-p.x,y=q.y-p.y,d=Math.hypot(x,y)||1;
  ctx.translate((p.x+q.x)/2,(p.y+q.y)/2);
  ctx.scale(view.scale,view.scale);
  if(Math.abs(a.col-b.col)+Math.abs(a.row-b.row)===1)ctx.transform(x/d,y/d,-x/d,y/d,0,0);
  else ctx.rotate(Math.atan2(y,x));
}

function bridge(ctx:Ctx,a:BoardTile,b:BoardTile,near:boolean) {
  ctx.save();
  seam(ctx,a,b);
  const w=near?68:52,h=near?52:40;
  ctx.lineJoin='round';
  ctx.beginPath();ctx.roundRect(-w*.5,-h*.5,w,h,7);
  ctx.lineWidth=near?4.2:3.3;ctx.strokeStyle=near?ink:'#78593e';
  ctx.fillStyle=near?'#ffda83':'#fbe1ac';
  ctx.fill();ctx.stroke();
  for(const x of [-1,1]){
    segment(ctx,x*w/6,-h/2,x*w/6,h/2,2.7,'#a66832');
    segment(ctx,x*w/6+3,-h/2+4,x*w/6+3,h/2-4,2.5,'#fff6cb');
  }
  ctx.restore();
}

function gap(ctx:Ctx,h:Lead) {
  ctx.save();
  seam(ctx,h.origin,h.target);
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(2,-59);ctx.bezierCurveTo(-9,-26,11,25,0,58);
  ctx.lineWidth=34;ctx.strokeStyle='#184f68';ctx.stroke();
  ctx.lineWidth=28;ctx.strokeStyle='#45cbce';ctx.stroke();
  for(const [x,y] of [[-6,-27],[6,13],[-5,32]]){
    segment(ctx,x,y-11,x+1,y+11,4,'#fcfbdd');
  }
  ctx.restore();
}

export function drawCrossings(ctx:Ctx,visible:BoardTile[],goals:Map<number,Lead>,choosing:boolean){
  const {board,cur}=G.run;
  for(const a of visible)for(const id of a.links) {
    if(id<=a.id||!linkVisible(a.id,id))continue;
    const b=board[id],door=doorForLink(a.id,id);
    if((door&&!door.opened)||(!a.explored&&!b.explored))continue;
    const near=a.id===cur||id===cur;
    if(choosing&&near)continue;
    if(Math.max(Math.abs(a.col-b.col),Math.abs(a.row-b.row))<=1)bridge(ctx,a,b,near);
  }
  for(const lead of goals.values()) {
    if(lead.kind!=='gap'||lead.origin.links.includes(lead.target.id)&&linkVisible(lead.origin.id,lead.target.id))continue;
    if(Math.abs(lead.origin.col-lead.target.col)+Math.abs(lead.origin.row-lead.target.row)===1)gap(ctx,lead);
  }
}
