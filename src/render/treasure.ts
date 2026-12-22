import { brush, shape } from '../art/ink';
import { lacquerChest } from '../art/chest';
import { lootLights } from '../art/lootLight';
import { picture, sprite, type Ctx } from '../art/images';
import { gameShadow } from './actor';
import { heldWeapon } from '../art/held';
import { ease, gatherer, gatherPose, heldLight } from './gatherer';
import { CX, CY, type Point, view } from './projection';

const turn=Math.PI*2;
const star='M0 -1Q.07 -.09 .72 0Q.07 .09 0 1Q-.07 .09 -.72 0Q-.07 -.09 0 -1Z';
function glint(c:Ctx,x:number,y:number,r:number,color:string){
  c.save();c.translate(x,y);c.scale(r,r);c.fillStyle=color;c.fill(shape(star));c.restore();
}
function glow(c:Ctx,x:number,y:number,r:number,color:string){
  const f=c.createRadialGradient(x,y,0,x,y,r);
  f.addColorStop(0,color);f.addColorStop(1,color+'00');
  c.fillStyle=f;c.fillRect(x-r,y-r,2*r,2*r);
}

/** 蹬腿时扬起的尘团和几道短线。光色在掷骰完成前始终中性。 */
function rustle(c:Ctx,ms:number){
  const {dot,line,at}=brush(c);
  for(let i=0;i<5;i++){
    const u=((ms+i*107)%535)/535;
    const side=i%2?1:-1;
    c.save();c.globalAlpha*=Math.sin(u*Math.PI)*.89;
    at(68+side*(60+u*50),-94-u*(38+i*9),side*u*.7,()=>{
      const r=(4+i)*Math.sin(u*Math.PI);
      dot(0,0,r,'#fff5d5');dot(r,-2,r*.7,'#fff5d5');dot(r*2.4,-5,r*.28,'#ffedae');
    });
    c.restore();
  }
  at(-85,-158+Math.sin(ms*.026)*6,Math.sin(ms*.021)*.12,()=>{
    line('M-9 -8Q-16 -20 -7 -35M-16 -16Q-19 -23 -16 -29','#73522e',6);
    line('M-9 -8Q-16 -20 -7 -35M-16 -16Q-19 -23 -16 -29','#ffed9a',3.4);
  });
  glint(c,135,-125+Math.sin(ms*.014)*9,9,'#fff8b3');
}

function lightOrb(c:Ctx,at:Point,level:number,t:number){
  const {light,rim}=lootLights[level-1];
  const {dot}=brush(c);
  const k=ease(0,125,t);
  if(k<=0)return;
  const burst=1-ease(95,510,t);
  const pulse=Math.sin(t*.011);
  c.save();c.translate(at.x,at.y);
  c.scale(k,k);
  const radius=22+burst*2+pulse*.9;
  c.save();c.globalAlpha*=.76;
  glow(c,0,0,88+13*pulse,rim);
  glow(c,0,0,55,light);
  c.restore();
  for(let i=0;i<12;i++){
    const a=turn*i/12+.00024*t;
    c.save();c.rotate(a);
    const d=38+burst*(i%2?40:23)+Math.sin(t*.008+i)*5;
    c.globalAlpha*=.27+.25*burst;
    c.beginPath();c.moveTo(-3,-20);c.lineTo(0,-d);c.lineTo(3,-20);c.closePath();
    c.fillStyle=light;c.fill();c.restore();
  }
  // 白色内芯、彩色外壳与同色光晕。用独立的轮廓保持白阶在浅色场景里可见。
  const sphere=c.createRadialGradient(-3,-4,0,0,0,radius);
  sphere.addColorStop(0,'#ffffff');sphere.addColorStop(.38,'#fffefa');
  sphere.addColorStop(.7,light);sphere.addColorStop(1,rim);
  dot(0,0,radius+2.5,rim);
  dot(0,0,radius,sphere,'#fffef4',2.1);
  dot(-8,-11,4,'#ffffff');dot(-13,-5,1.8,'#ffffff');
  for(let i=0;i<10;i++){
    const age=((t+i*113)%780)/780;
    const a=i*2.4+t*.0008;
    const r=30+age*(27+i%3*10);
    const s=(5+i%4*1.8)*Math.sin(age*Math.PI);
    const x=r*Math.cos(a),y=r*Math.sin(a)*.74-8;
    glint(c,x,y,s+1.9,rim);glint(c,x,y,s,i%2?light:'#fff');
  }
  glint(c,16,-17,9+pulse*3,'#fff');
  c.restore();
}

export type TreasureFrame={
  ms:number;sinceResult:number;level:number;exit:number;
  floor:string;origin:Point;local:boolean;
};

/** 从当前地块推近，保持人物、箱子和阴影共用一个落脚平面。 */
export function drawTreasure(c:Ctx,w:number,h:number,frame:TreasureFrame){
  const {ms,sinceResult,level,exit,origin}=frame;
  const focus=frame.local?0:ease(0,225,ms)*(1-exit);
  const lift=level?ease(260,490,sinceResult):0;
  const zoom=Math.min(w/398,h/704,1.8);
  const scale=zoom*focus+view.scale*(1-focus);
  const pose=gatherPose(ms,sinceResult,level>0);
  c.clearRect(0,0,w,h);
  c.save();
  c.translate(origin.x+(w*.5-origin.x)*focus,origin.y+(h*(.53-.087*lift)-origin.y)*focus);
  c.scale(scale,scale);c.globalAlpha=1-exit;
  const floor=picture(frame.floor)||sprite('tiles/04-cloud');
  if(floor&&!frame.local)c.drawImage(floor,-CX,-CY-22,640,396);
  const searching=sinceResult<0&&ms>=620;
  const open=ease(178,422,ms);
  const shake=searching?Math.sin(ms*.035)*1.6:0;
  const box=81+shake;
  gameShadow(c,box,-4,182,.24);
  gameShadow(c,pose.x,0,85,pose.y < -100?.13:.24);
  const actor=()=>{
    c.save();
    // 箱内向下的部分一直遮到箱底，避免发尾从脚架间穿出。
    c.clip(shape('M-400 -450H400V-45H0V45H-400Z'));
    gatherer(c,pose,heldWeapon());
    c.restore();
  };
  lacquerChest(c,box,-5,189,open,actor);
  if(searching)rustle(c,ms-620);
  if(level && sinceResult>340)lightOrb(c,heldLight(pose),level,sinceResult-340);
  c.restore();
}
