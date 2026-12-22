import { ink, gold, paper, picture, sprite, type Ctx } from '../art/images';
import type { ArtKey } from '../art/refs';
import { weaponCuts, weaponPath, type Weapon, type WeaponPose } from '../art/weapons';
import { castFrame } from '../art/cast';
import { anchor } from '../art/resolve';

export function gameShadow(ctx: Ctx,x: number,y: number,w: number,opacity=.23) {
  ctx.save();
  ctx.fillStyle = 'rgba(59,36,52,' + opacity + ')';
  ctx.beginPath(); ctx.ellipse(x,y,w/2,w*.088,0,0,Math.PI*2); ctx.fill();
  ctx.restore();
}

export interface Pose {
  key: ArtKey;
  weapon?: Weapon; action?: WeaponPose;
  x: number; y: number; height: number;
  scene: 'map' | 'battle';
  /** 0 面朝原向，π 为背面镜像。翻转时绕脚底而非包围框中心。 */
  breath?: number;
  squash?: number; white?: boolean;
  yaw?: number; lift?: number; lean?: number; opacity?: number; path?: string;
}

/** 竖轴透视投影。用切片的局部深度缩放，纸芯只出现在翻转时。 */
function turningPaper(ctx: Ctx, img: HTMLImageElement, width: number, height: number, ax: number, yaw: number,
  source=[0,0,img.width,img.height],glyph?:number[]) {
  const [l,t,r,b]=source,sw=r-l,sh=b-t;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const side = Math.abs(s);
  if (side < .018) {
    ctx.scale(c < 0 ? -1 : 1, 1);
    ctx.drawImage(img,l,t,sw,sh,-ax*width,-height,width,height);
    // 行走和站定时保留令牌上的正字。
    if(glyph&&c<0){
      const [x,y,w,h]=glyph, scale=height/sh;
      ctx.scale(-1,1);
      ctx.drawImage(img,x,y,w,h,ax*width-(x+w-l)*scale,(y-b)*scale,w*scale,h*scale);
    }
    return;
  }
  const thickness = Math.max(2,height*.024) * side;
  const scaleAt = (x:number) => 1/(1+x*s/(4.35*height));
  const bands = Math.min(80,Math.max(14,Math.round(Math.abs(width*c)*.65)));
  if (Math.abs(c) < .06) {
    const grad = ctx.createLinearGradient(-thickness,0,thickness,0);
    grad.addColorStop(0,ink); grad.addColorStop(.25,'#ae6d28');grad.addColorStop(.48,'#fffbba');grad.addColorStop(.78,gold);grad.addColorStop(1,ink);
    ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(-thickness*.88,-height,thickness*1.76,height,thickness);ctx.fill();
    return;
  }
  ctx.scale(Math.sign(c),1);
  const start=-ax*width;
  // 背光边仅沿轮廓显露，空隙沿用原 PNG 的 alpha。
  const rim = Math.abs(c)<.52;
  if (rim) {
    ctx.save();ctx.shadowColor='#d2842a';ctx.shadowBlur=0;ctx.shadowOffsetX=thickness;
    ctx.drawImage(img,l,t,sw,sh,start*Math.abs(c),-height,Math.abs(c)*width,height);
    ctx.restore();
  }
  for (let i=0;i<bands;i++) {
    const x=start+width*i/bands, next=start+width*(i+1)/bands;
    const left=x*scaleAt(x)*Math.abs(c), right=next*scaleAt(next)*Math.abs(c);
    const h=height*scaleAt((x+next)/2);
    ctx.drawImage(img,l+sw*i/bands,t,sw/bands,sh,left,-(height+h)/2,right-left+.55,h);
  }
}

const inscription:Partial<Record<WeaponPose,number[]>>={
  idle:[746,503,92,117], toss:[158,309,35,40], step:[906,204,36,40],
};
function weaponFrame(kind:Weapon, action:WeaponPose) {
  // 换装时一起请求待机和动作。直接采样原图，避免小屏下从中间画布缩放的锯齿。
  const idle=picture(weaponPath(kind)), sheet=picture(weaponPath(kind,true));
  if(!sheet)action='idle';
  else if(!idle&&action==='idle')action='guard';
  const img=action==='idle'?idle:sheet;
  if(!img)return;
  return {img,cut:weaponCuts[kind][action],glyph:kind==='token'?inscription[action]:undefined};
}

export function drawActor(ctx: Ctx, p: Pose) {
  const {x,y,height,key}=p;
  const extra = p.path && picture(p.path);
  const hero=p.weapon&&weaponFrame(p.weapon,p.action||'idle');
  const img = hero?.img || extra || sprite(key);
  ctx.save();
  ctx.globalAlpha*=p.opacity ?? 1;
  gameShadow(ctx,x,y,height*(key.startsWith('cast/t') ? .62 : .38),p.lift ? .17 : .25);
  ctx.translate(x,y-(p.lift||0));
  ctx.rotate(p.lean||0);
  if(p.squash)ctx.scale(1+p.squash,1-p.squash*.83);
  if(p.white)ctx.filter='brightness(0) invert(1)';
  if(p.breath)ctx.scale(1+p.breath*.009,1+p.breath*.016);
  const frame=p.path&&castFrame(p.path,key);
  if(hero){
    const [l,t,r,b,foot,base]=hero.cut, scale=height/base;
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality='high';
    // 飞符的离手段由轨迹层单独绘制，原画只保留伸出的指尖和左手两张符。
    if(hero.cut===weaponCuts.talisman.attack){
      ctx.beginPath();ctx.rect((l-foot)*scale,-(b-t)*scale,(424-l)*scale,(b-t)*scale);ctx.clip();
    }
    turningPaper(ctx,hero.img,(r-l)*scale,(b-t)*scale,(foot-l)/(r-l),p.yaw||0,hero.cut,hero.glyph);
  }else if(extra&&frame){
    const scale=height/frame.base;
    ctx.drawImage(extra,frame.x,frame.y,frame.w,frame.h,-frame.foot*scale,-frame.h*scale,frame.w*scale,frame.h*scale);
  }else if (img) {
    const ax = extra ? .5 : anchor(key,p.scene)[0];
    turningPaper(ctx,img,height*img.width/img.height,height,ax,p.yaw||0);
  } else {
    ctx.fillStyle=paper;ctx.strokeStyle=ink;ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,-height*.36,height*.21,height*.35,0,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  ctx.restore();
}

/** 花瓣只随显示时钟运动，不消耗玩法随机数。 */
export function petals(ctx: Ctx, w: number, h: number, seconds: number, count=9, burst=0) {
  ctx.save();
  for (let i=0;i<count;i++) {
    const u=(i*.618033989+seconds*(.014+i%4*.005)+Math.sin(seconds*.68+i)*.023)%1;
    const v=(i*.393+seconds*(.038+i%6*.006)+burst)%1;
    const a=seconds*(1.3+i%3*.5)+i*3.1;
    const r=(3+i%4)*Math.min(1.25,w/1200);
    ctx.save();ctx.translate(u*w,v*h);ctx.rotate(a);ctx.scale(.4+.6*Math.abs(Math.cos(a)),1);
    ctx.beginPath();ctx.moveTo(0,-r);ctx.bezierCurveTo(-r*1.3,0,-r*.4,r*1.6,0,r*.86);
    ctx.bezierCurveTo(r*.6,r*1.5,r*1.2,0,0,-r);
    ctx.fillStyle=i%2?'#ffbec5':'#ffdfdd';ctx.fill();ctx.restore();
  }
  ctx.restore();
}
