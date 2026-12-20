import type { Weapon, WeaponPose } from '../art/weapons';
import type { Ctx } from '../art/images';
import { segment } from './primitives';
import type { Beat } from './battle';

const pi=Math.PI;
const unit=(x:number)=>Math.max(0,Math.min(1,x));
function ease(x:number) { const t=unit(x);return t*t*(3-2*t); }
interface Motion {action:WeaponPose;x:number;lift:number;lean:number}
export const fireAt=(kind:Weapon)=>kind==='sword' ? .245 : kind==='token' ? .22 : .185;
export interface Aim {x:number;y:number;at:number;finish:number}

/** 用真实盾面或身体作落点。远程人物只迈半步，近战剑尖随接触点停住。 */
export function weaponMotion(kind:Weapon,b:Beat,home:number,H:number,aim:Aim,
  guarding:boolean,hurt:boolean,impact:number):Motion {
  const {phase,p}=b;
  const pose:Motion={action:'idle',x:home,lift:0,lean:0};
  if(phase==='throw'||phase==='follow'||phase==='reroll'){
    if(p<.84)pose.action='toss';
    pose.lean=-.08*Math.sin(pi*unit(p/.19))+.075*Math.sin(pi*unit((p-.16)/.43));
  }else if(phase==='strike'){
    const sword=kind==='sword', raise=kind==='token';
    const fire=fireAt(kind);
    const drive=ease((p-.135)/(aim.at-.135))*(1-ease((p-.63)/.37));
    pose.action=p<fire?'wind':p<.74?'attack':p<.94?(sword?'step':'guard'):'idle';
    const reach=sword?aim.x-home-H*.524:kind==='mirror'?H*.146:H*.098;
    pose.x+=reach*drive;
    if(sword){
      pose.lift=H*(.104*Math.sin(pi*unit((p-.14)/(aim.at-.14)))+.06*Math.sin(pi*unit((p-.66)/.34)));
    }else if(raise){
      pose.lift=H*.06*Math.sin(pi*unit(p/.32));
    }
    pose.lean=-.042*Math.sin(pi*unit(p/fire))+.034*Math.sin(pi*unit((p-fire)/.34));
  }else if(hurt){
    pose.action='hit';pose.lean=-impact*.061;pose.lift=H*.066*impact;
    pose.x-=H*.05*impact;
  }else if(guarding){
    pose.action='guard';
    pose.lean=phase==='brace'?.035*Math.sin(pi*p):-impact*.033;
  }
  // 竖屏左边距至少留出发梢、飘带和受击后仰的位置。
  pose.x=Math.max(pose.x,H*.58);
  return pose;
}

const gold='#ffcc50', ivory='#fffdeb';
function star(c:Ctx,x:number,y:number,r:number,color=ivory){
  c.save();c.translate(x,y);c.scale(r,r);
  c.fillStyle=color;c.beginPath();c.moveTo(0,-1.35);
  c.quadraticCurveTo(.1,-.13,1,0);c.quadraticCurveTo(.1,.13,0,1.35);
  c.quadraticCurveTo(-.1,.13,-1,0);c.quadraticCurveTo(-.1,-.13,0,-1.35);
  c.fill();c.restore();
}
function halo(c:Ctx,x:number,y:number,r:number,tint:string){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,ivory);g.addColorStop(.33,tint+'c0');g.addColorStop(1,tint+'00');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function dial(c:Ctx,x:number,y:number,r:number,angle:number){
  c.save();c.translate(x,y);c.rotate(angle);
  for(const k of [1,.92,.64]){
    c.beginPath();
    for(let i=0;i<8;i++)c.lineTo(r*k*Math.cos((i+.5)*pi/4),r*k*Math.sin((i+.5)*pi/4));
    c.closePath();c.lineWidth=r*(k===1?.056:.02);c.strokeStyle=k===1?'#24688c':ivory;c.stroke();
  }
  for(let i=0;i<8;i++){
    c.rotate(pi/4);
    for(let j=0;j<3;j++){
      const y=r*(.66+j*.069);
      if([7,3,5,1,0,4,2,6][i]&(1<<j))segment(c,-r*.17,y,r*.17,y,r*.036,gold);
      else for(const sign of [-1,1])segment(c,sign*r*.17,y,sign*r*.035,y,r*.036,gold);
    }
  }
  c.restore();
}
function paperCharm(c:Ctx,x:number,y:number,h:number,a:number){
  c.save();c.translate(x,y);c.rotate(a);c.scale(h,h);
  c.fillStyle='#ffdd62';c.strokeStyle='#602838';c.lineWidth=.049;
  c.beginPath();c.rect(-.216,-.5,.432,1);c.fill();c.stroke();
  c.strokeStyle='#c83223';c.lineWidth=.056;c.lineCap='round';c.lineJoin='round';
  c.beginPath();c.moveTo(-.13,-.27);c.lineTo(0,-.4);c.lineTo(.13,-.27);
  c.moveTo(-.11,-.17);c.lineTo(.11,-.17);c.lineTo(-.1,.03);
  c.lineTo(.09,.03);c.lineTo(0,.23);c.moveTo(0,.33);c.lineTo(0,.36);c.stroke();
  c.restore();
}
function decree(c:Ctx,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.rotate(-.09);
  c.fillStyle='#562374';c.strokeStyle=gold;c.lineWidth=r*.085;
  c.beginPath();c.roundRect(-r,-r,2*r,2*r,.25*r);c.fill();c.stroke();
  c.lineWidth=r*.027;c.strokeRect(-r*.84,-r*.84,r*1.68,r*1.68);
  c.fillStyle=ivory;c.font='bold '+r*1.48+'px KaiTi, serif';c.textAlign='center';
  c.textBaseline='middle';c.fillText('令',0,r*.06);c.restore();
}

/** 光效只追随出手帧绘制，不读取随机数、不计算伤害。命中闪光和飘字仍由斗法场景统一绘制。 */
export function weaponEffect(c:Ctx,kind:Weapon,m:Motion,ground:number,H:number,aim:Aim,p:number) {
  if(p>.74)return;
  const x=m.x,y=ground-m.lift,tx=aim.x,ty=aim.y;
  const fire=fireAt(kind);
  const u=unit((p-fire)/(aim.at-fire));
  const fade=1-ease((p-aim.finish-.045)/.265);
  const sx=x+H*(kind==='mirror'?.354:kind==='talisman'?.398:kind==='sword'?.524:.36);
  const sy=y-H*(kind==='mirror'?.58:kind==='talisman'?.61:kind==='sword'?.466:.62);
  c.save();
  if(m.action==='wind'){
    const [dx,dy,tint]={
      sword:[.32,.346,'#9affea'],mirror:[.224,.65,'#95e8ff'],
      talisman:[-.267,.66,'#ff9f39'],token:[.25,.965,'#f9b64b'],
    }[kind] as [number,number,string];
    const t=p/fire, cx=x+dx*H,cy=y-dy*H;
    halo(c,cx,cy,H*(.055+.12*t),tint);
    for(let i=0;i<5;i++){
      const a=i*2*pi/5+t, r=H*(.18-.1*t);
      star(c,cx+Math.cos(a)*r,cy+Math.sin(a)*r,H*.028);
    }
  }else if(m.action==='attack'){
    c.globalAlpha=fade;
    if(kind==='sword'){
      const length=H*(.27+.84*Math.sin(pi*unit((p-fire)/.47)));
      for(let i=-1;i<=1;i++){
        const lineY=sy+i*.063*H;
        const g=c.createLinearGradient(sx-length,0,sx,0);
        g.addColorStop(0,'#66ffe000');g.addColorStop(.75,'#84ffda');g.addColorStop(1,ivory);
        c.beginPath();c.moveTo(sx-length,lineY+i*H*.04);
        c.lineTo(sx-H*.11,lineY-H*.012);c.lineTo(sx,lineY-i*H*.063);
        c.lineTo(sx-H*.11,lineY+H*.012);c.closePath();c.fillStyle=g;c.fill();
      }
      halo(c,sx,sy,H*.146,'#ffd43e');star(c,sx,sy,H*.092);
    }else if(kind==='mirror'){
      const end=sx+(tx-sx)*u,ey=sy+(ty-sy)*u;
      const band=c.createLinearGradient(sx,sy,end,ey);
      band.addColorStop(0,'#80f8ff00');band.addColorStop(1,'#46c6ffe0');
      c.fillStyle=band;c.beginPath();c.moveTo(sx,sy-.027*H);c.lineTo(end,ey-.147*H);
      c.lineTo(end,ey+.147*H);c.lineTo(sx,sy+.027*H);c.fill();
      segment(c,sx,sy,end,ey,H*.022,ivory);
      dial(c,sx,sy,H*.211,p*3);dial(c,end,ey,H*(.08+.124*u),-p*4);
    }else if(kind==='talisman'){
      const ex=sx+(tx-sx)*u,ey=sy+(ty-sy)*u-Math.sin(pi*u)*H*.19;
      c.beginPath();c.moveTo(sx,sy);
      c.quadraticCurveTo((sx+ex)/2,Math.min(sy,ey)-H*.17*u,ex,ey);
      c.lineWidth=H*.026;c.strokeStyle='#e64c26';c.stroke();
      c.lineWidth=H*.012;c.strokeStyle='#ffefa1';c.stroke();
      paperCharm(c,ex,ey,H*.207,-pi*.51+u*1.73);
      for(let i=0;i<5;i++)star(c,ex-H*(.04+.04*i),ey+H*Math.sin(i*18+p*28)*.083,H*.023,gold);
    }else{
      // 令牌先引星光上升，金印再垂直落向本次攻击的实际落点。
      const ey=ty-H*.59*(1-u*u);
      halo(c,sx,sy,H*.109,'#ecacff');
      for(let i=-1;i<=1;i++){
        const xx=tx+i*.089*H;
        segment(c,xx,ty-H*(.64-.12*Math.abs(i)),xx,ey,H*.013,i?gold:ivory);
        star(c,xx,ty-H*(.64-.12*Math.abs(i)),H*.052);
      }
      halo(c,tx,ey,H*.221,'#ffcb43');decree(c,tx,ey,H*(.094+.027*u));
    }
  }
  c.restore();
}
