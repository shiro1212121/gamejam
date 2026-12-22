import { G } from '../state';
import { ink, paper, type Ctx } from '../art/images';
import { curTile } from '../board';
import { guidedStep, landmarksForStory, type LandmarkIcon } from '../storyGoal';
import { screen, view } from './projection';
import { disk, label, segment } from './primitives';

function flag(ctx:Ctx,x:number,y:number,s:number,glyph:LandmarkIcon,wave:number){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.fillStyle='#432f4966';ctx.beginPath();ctx.ellipse(0,0,11,3,0,0,Math.PI*2);ctx.fill();
  segment(ctx,0,0,0,-50,5.4,ink);segment(ctx,0,0,0,-50,2.2,'#e8ac52');
  disk(ctx,0,-52,4.2,'#ffd670',ink,1.9);
  ctx.translate(0,-46);ctx.rotate(wave*.05);
  ctx.beginPath();ctx.moveTo(-1,0);ctx.quadraticCurveTo(12,-5,32,0);
  ctx.lineTo(32,36);ctx.lineTo(16,31);ctx.lineTo(0,36);ctx.closePath();
  ctx.lineWidth=2.1;ctx.strokeStyle=ink;ctx.fillStyle=glyph==='渡'?'#187363':'#c64139';ctx.fill();ctx.stroke();
  segment(ctx,4,3,4,30,1.4,'#ffd469');
  segment(ctx,28,3,28,30,1.4,'#ffd469');
  label(ctx,glyph,16,15,20,'#fff5bd');
  ctx.restore();
}
function star(ctx:Ctx,x:number,y:number,r:number){
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
  ctx.fillStyle='#ffd44d';ctx.strokeStyle=ink;ctx.lineWidth=2.2;
  ctx.beginPath();ctx.roundRect(-r*.77,-r*.77,1.54*r,1.54*r,r*.33);ctx.fill();ctx.stroke();
  ctx.rotate(-Math.PI/4);
  disk(ctx,0,0,r*.36,paper,'#c27522',1.6);
  ctx.restore();
}
/** 地标与随机内容分层。远眺只画主线物件，不调用任何敌人、事件或箱子图标。 */
export function drawStoryMap(ctx:Ctx,time:number,reduced:boolean,choosing:boolean){
  const r=G.run;
  if(!r.story)return;
  const s=view.scale,wave=reduced?0:Math.sin(time*3.2);
  for(const [id,icon] of landmarksForStory()){
    const tile=r.board[id],point=screen(tile),here=id===r.cur;
    const k=Math.min(1.35,Math.max(.72,2*s));
    const offset=here?-1:1;
    if(here&&icon!=='盖')continue;
    const dx=offset*(here?132:98)*s;
    const y=point.y-(choosing&&curTile().links.includes(id)?61:18)*s;
    const short=view.h<420&&point.x>view.w-170;
    flag(ctx,point.x+dx,short?Math.max(84+52*k,y):y,k,icon,wave);
  }
  const next=guidedStep();
  if(next==null||next<0)return;
  const a=screen(curTile()),b=screen(r.board[next]);
  const size=Math.min(17,Math.max(10,28*s)),above=b.y<a.y;
  const x=choosing?b.x: a.x+(b.x-a.x)*.76;
  const y=choosing?b.y+(above?-1:1)*(Math.max(29,70*s)/2+size*1.3):a.y+(b.y-a.y)*.76;
  star(ctx,x,y+wave*1.6,size);
}
