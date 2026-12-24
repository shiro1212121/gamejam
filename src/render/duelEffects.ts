import { strawman } from '../art/strawman';
import { G } from '../state';
import type { Ctx } from '../art/images';
import type { HitKind } from '../types';
import { disk, segment } from './primitives';

const pi=Math.PI,clamp=(x:number)=>Math.max(0,Math.min(1,x));
const honey='#ffbd39',ivory='#fff8b3',copper='#af5619';
export const hitName:Record<HitKind,string>={normal:'普攻',combo:'追击',crit:'暴击',counter:'反击',ward:'盾牌猛击',seal:'封印',poison:'灼烧',divine:'神符'};
export const hitTint:Record<HitKind,string>={normal:'#226e56',combo:'#a34726',crit:'#b22633',ward:'#236a80',counter:'#275794',seal:'#5d3b79',poison:'#cd4023',divine:'#945421'};

let doll:{face:string;image:HTMLImageElement}|undefined;
export function dummyActor(c:Ctx,x:number,y:number,h:number,p:number,hurt:number,lost:boolean){
  const face=lost?'lost':'angry';
  if(doll?.face!==face){
    const image=new Image();
    const svg=strawman('practice',G.save.upgrades,face).replace('<svg ','<svg width="804" height="930" ');
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    doll={face,image};
  }
  const img=doll.image;
  if(!img.complete||!img.naturalWidth)return;
  c.save();
  c.translate(x,y);
  c.rotate(lost?.19:hurt*.145-p*.21);
  c.scale(-1,1);
  c.drawImage(img,-h*.47,-h*.98,h*.94,h*1.087);
  c.restore();
}
function halo(c:Ctx,x:number,y:number,r:number,tint:string){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,ivory);g.addColorStop(.48,tint+'a8');g.addColorStop(1,tint+'00');
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function line(c:Ctx,d:string,fill:string,stroke=copper,width=2.3){
  const p=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
}
function star(c:Ctx,x:number,y:number,r:number){
  c.save();c.translate(x,y);c.scale(r/10,r/10);
  line(c,'M0 -11 3 -4 11 -3 5 2 7 10 0 6 -7 10 -5 2 -11 -3 -3 -4Z',honey,ivory,1.4);c.restore();
}

/** 四尊传统神仙的金色剪影。各自的冠饰、面形和兵器单独绘制，兵器绕手腕挥出。 */
export function apparition(c:Ctx,x:number,y:number,h:number,grade:number,alpha:number,drive:number,aimX:number,now:number){
  if(alpha<=0)return;
  const f=h*.0083,reach=aimX-x;
  const center=x+Math.max(0,reach-64*f)*drive;
  const hover=Math.sin(now*3.8)*h*.012;
  c.save();
  c.globalAlpha*=alpha*(.82+.16*drive);
  c.translate(center,y-h*.83+hover-drive*h*.04);
  c.scale(f,f);
  c.lineCap='round';c.lineJoin='round';
  halo(c,0,0,104,'#ffc229');
  c.save();c.rotate(now*.16);
  for(const r of [66,71]){
    c.strokeStyle=ivory;c.lineWidth=r===71?1:2.4;c.beginPath();c.arc(0,0,r,0,2*pi);c.stroke();
  }
  for(let i=0;i<8;i++){c.rotate(pi/4);star(c,0,-69,5.5);}
  c.restore();
  // 衣摆和云脚
  line(c,'M-28 -2Q-32 16-54 35L-37 33Q-47 52-60 55Q-9 66 24 55L40 59Q34 36 24 15L16 -2Z',honey);
  line(c,'M-28 10Q-54 20-79 9Q-72 34-50 31L-66 43Q-44 46-25 31ZM-11 8L10 44 23 6',ivory);
  line(c,'M-62 68Q-66 57-48 58Q-42 39-21 56Q1 37 18 55Q34 43 44 61Q66 58 63 68Q-7 76-62 68Z',ivory,honey,2);
  if(grade===2){
    for(const s of [-1,1])disk(c,s*29,-37,14,copper,honey,3);
    line(c,'M-2 10Q-85-25-78 21Q-66 -5 -32 37Q-6 58 28 29','','#ed8230',7);
  }
  if(grade===4){
    line(c,'M-22 -42Q-25-78-80-76Q-39-74-29-43M-9-45Q-24-91-84-94Q-46-85-16-40Z',honey,ivory,4);
  }
  line(c,'M-33 -20Q-33-49 1-49Q32-49 34-17Q40 13 3 15Q-27 15-33-20Z',honey);
  if(grade===1){
    line(c,'M-31 -28Q-30-64 5-58Q32-56 32-28ZM-34 -28Q0 -36 36-28L35-19Q0-25-34-19Z',ivory);
    line(c,'M-25-6Q-7 2 1 -5Q20 3 31 -5Q26 24 0 37Q-3 19-15 17Q-21 15-25-6Z',ivory);
    line(c,'M-18-12Q-14-17-8-13M11-13Q17-17 21-12','',copper,3.5);
  }else{
    if(grade===2)line(c,'M-34-17Q-38-49-6-49Q29-54 34-23L24-28 16-19 4-27 -3-21 -13-29Z',copper,honey);
    if(grade===3){
      line(c,'M-46 -42 -24 -36 -20 -56 -8 -48 0 -68 12 -48 20 -55 26 -38 46 -44 26 -23Q0 -32-28 -22Z',ivory);
      line(c,'M1-25Q-12-17 1-10Q13-18 1-25Z',ivory);
      disk(c,1,-17,3,copper);
    }
    if(grade===4){
      for(const sign of [-1,1])disk(c,34*sign,-11,9,honey,copper,2);
      line(c,'M-27-13Q-21-31 2-19Q20-30 27-15L21 -5Q34 11 5 13Q-23 12-19-4Z',ivory);
      line(c,'M-33-27Q-3-35 0-24Q4-36 33-28','',ivory,6);
    }
    line(c,'M-17-12 -5-7M21-13 12-7M-2 4Q6 6 12 1','',copper,3.5);
  }
  c.save();c.translate(25+13*drive,27-5*drive);
  line(c,'M-32 11 -7-12 11-8 5 9 -21 23Z',ivory);
  c.rotate(-.34+drive*(grade===1?1.12:1.78));
  segment(c,0,-65,0,59,9,copper);segment(c,0,-66,0,59,5,honey);
  if(grade===1)line(c,'M-2-57C-34-72 9-91 7-68Q8-59-2-63','','#fffbd0',6);
  if(grade===2)line(c,'M0-96 11-66 0-54 -11-66Z',ivory);
  if(grade===3)line(c,'M0-102 9-76 20-84 15-60 0-52 -14-58 -19-80 -7-76Z',ivory);
  if(grade===4){
    for(const k of [-1,1])segment(c,0,54*k,0,75*k,12,ivory);
  }
  disk(c,0,0,8,ivory,copper,2);c.restore();
  c.restore();
}

export function starsRise(c:Ctx,x:number,y:number,h:number,p:number,n:number){
  c.save();
  for(let i=0;i<Math.min(n+2,9);i++){
    const t=clamp((p-i*.032)/.73),a=(i*2.4)+p*2;
    c.globalAlpha=Math.sin(pi*t);
    star(c,x+Math.cos(a)*h*.37,y-h*(t*.86+.15),h*(.065+.025*(i%2)));
  }
  c.restore();
}
export function blaze(c:Ctx,x:number,y:number,h:number,p:number){
  c.save();c.globalAlpha*=Math.sin(pi*p);
  halo(c,x,y-.42*h,h*.59,'#fc5012');
  for(let i=0;i<7;i++){
    const t=(p*1.5+i*.63)%1;
    const size=(.18+.19*Math.sin(pi*t))*h;
    c.save();c.translate(x+(i-3)*h*.093,y-h*(.11+.54*t));
    c.scale(size*.009,size*.014);c.rotate(.19*Math.sin(i+10*t));
    line(c,'M0-62Q43-30 26-6Q11 18-12 8Q-34-8-20-37L-12-18Z','#ff5d1e','#ba2927',3);
    line(c,'M-1-30Q18-8 8 1Q-8 10-10-7Z','#ffe463','',0);
    c.restore();
  }
  c.restore();
}
export function bindings(c:Ctx,x:number,y:number,h:number,p:number){
  c.save();c.translate(x,y-h*.46);c.globalAlpha*=Math.sin(pi*clamp(p));
  for(const s of [-1,1]){
    c.save();c.rotate(s*.62);
    for(let i=-4;i<=4;i++){
      const d=h*.106;
      c.beginPath();c.roundRect(i*d-d*.67,-d*.33,d*1.34,d*(i%2?.55:.78),d*.3);
      c.strokeStyle='#442350';c.lineWidth=d*.34;c.stroke();
      c.strokeStyle='#e2caff';c.lineWidth=d*.17;c.stroke();
    }
    c.restore();
  }
  c.restore();
}
export function specialHit(c:Ctx,kind:HitKind,x:number,y:number,h:number,p:number){
  if(kind==='poison'||kind==='seal'){(kind==='seal'?bindings:blaze)(c,x,y,h,p);return;}
  if(kind==='normal')return;
  c.save();c.translate(x,y-h*.46);
  c.globalAlpha*=Math.sin(pi*clamp((p-.16)/.79));
  c.scale(h*.01,h*.01);
  if(kind==='ward'||kind==='counter'){
    c.rotate(2.5*p);
    for(const r of [30,41]){
      c.beginPath();
      for(let i=0;i<8;i++)c.lineTo(r*Math.cos(i*pi/4),r*Math.sin(i*pi/4));
      c.closePath();c.strokeStyle=kind==='ward'?'#75f4db':ivory;c.lineWidth=r===41?2.8:4;c.stroke();
    }
  }else{
    if(kind==='crit')halo(c,0,0,74,'#ff4123');
    c.rotate(kind==='crit'?-.7:1.18);
    line(c,'M-4-67Q12-10-3 58Q-1 0-17-57L-4-45Z',kind==='crit'?'#ff491c':'#fffaba',ivory,2.7);
  }
  c.restore();
}
