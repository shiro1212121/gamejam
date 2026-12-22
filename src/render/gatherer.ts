import { picture, type Ctx } from '../art/images';
import { catalog } from '../art/refs';
import type { Weapon } from '../art/weapons';
import { brush, shape } from '../art/ink';

const ink='#22253e',paper='#fffdf6',cream='#fff0dc',shade='#efd2ac',jade='#75aa9c',gold='#ffc76d';
const mix=(a:number,b:number,k:number)=>a+(b-a)*k;
export function ease(a:number,b:number,t:number){
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
}

/** 动作关键帧以髋为根。两腿分别记录大腿和小腿相对于竖直方向的角度。 */
type Pose={
  x:number;y:number;lean:number;look:number;
  thigh:number;knee:number;farThigh:number;farKnee:number;
  reach:number;dig:number;lift:number;sway:number;
};
const rest:Pose={x:-87,y:-83,lean:.02,look:0,thigh:.06,knee:0,farThigh:-.08,farKnee:.05,reach:0,dig:0,lift:0,sway:0};
const bend:Pose={...rest,x:-74,y:-75,lean:.38,look:-.04,thigh:-.32,knee:.58,farThigh:-.55,farKnee:.26,reach:1,sway:.26};
const leap:Pose={...rest,x:-44,y:-132,lean:.93,look:.1,thigh:.56,knee:1.52,farThigh:.04,farKnee:.89,reach:1,dig:.54,sway:.6};
const rim:Pose={...rest,x:1,y:-139,lean:1.78,look:.14,thigh:1.47,knee:2.28,farThigh:1.01,farKnee:1.63,reach:1,dig:1,sway:.24};
const out:Pose={...rest,x:-20,y:-146,lean:1.44,look:.04,thigh:1.26,knee:1.91,farThigh:.79,farKnee:1.19,reach:1,dig:.89,sway:.46};
const land:Pose={...bend,x:-65,y:-75,lean:.2,look:-.08,reach:.82,dig:.07};
const victory:Pose={...rest,x:-59,y:-82,lean:-.08,look:-.38,lift:1,thigh:.19,knee:.22,farThigh:-.2,farKnee:-.14};
function tween(a:Pose,b:Pose,k:number):Pose{
  const v={...a};
  for(const key of Object.keys(v) as (keyof Pose)[])v[key]=mix(a[key],b[key],k);
  return v;
}
function rummage(ms:number):Pose{
  const t=(ms-540)*.017;
  return {...rim,x:18+Math.sin(t)*3,y:-111+Math.sin(2*t)*3,lean:2.27+.08*Math.cos(t),
    thigh:1.56+.16*Math.sin(t),knee:1.99+.44*Math.sin(t-.64),
    farThigh:2.14-.19*Math.sin(t),farKnee:2.84-.49*Math.sin(t-1.1),sway:.17*Math.sin(t)};
}

/** sinceResult 小于零时仍在掷骰。只有本次确有收获才转入举手姿势。 */
export function gatherPose(ms:number,sinceResult:number,won:boolean):Pose{
  if(ms<245)return tween(rest,bend,ease(0,245,ms));
  if(ms<405)return tween(bend,leap,ease(245,405,ms));
  if(ms<535)return tween(leap,rim,ease(405,535,ms));
  if(ms<660)return tween(rim,rummage(ms),ease(535,660,ms));
  if(sinceResult<0)return rummage(ms);
  if(sinceResult<147)return tween(rummage(ms),out,ease(0,147,sinceResult));
  if(sinceResult<320)return tween(out,land,ease(147,320,sinceResult));
  const pose=tween(land,won?victory:rest,ease(320,won?530:462,sinceResult));
  if(won){
    const t=Math.max(0,sinceResult-485);
    pose.sway=.25*Math.sin(t*.022)*Math.exp(-t*.006);
    pose.look+=.018*Math.sin(t*.01);
  }
  return pose;
}

function rightPalm(p:Pose){
  const x=mix(mix(mix(29,39,p.reach),17,p.dig),46,p.lift);
  const y=mix(mix(mix(2,-63,p.reach),-123,p.dig),-132,p.lift);
  return {x,y};
}

/** 光球跟随托掌在世界空间中的位置，不跟随屏幕或宝箱。 */
export function heldLight(p:Pose){
  const {x,y}=rightPalm(p),cos=Math.cos(p.lean),sin=Math.sin(p.lean);
  return {x:p.x+cos*x-sin*y+5,y:p.y+sin*x+cos*y-26};
}

// 交接包 g1 的发带、发髻、脸和后发。沿耳侧到衣领的轮廓裁切，保留原画纸边。
const head='M0 0H293V180L267 201L247 210L220 209L205 211L201 218L177 205L155 224H117L103 277L101 321H0Z';
function drawHead(c:Ctx,p:Pose){
  const g=picture(catalog['cast/g1'].path);
  if(!g)return;
  c.save();c.translate(0,-60);c.rotate(p.look);c.scale(.365,.365);c.translate(-190,-211);
  c.clip(shape(head));c.drawImage(g,0,0);c.restore();
}

function figure(c:Ctx,p:Pose,rimOnly:boolean,weapon?:Weapon){
  const b=brush(c,ink,2.45),{at}=b;
  // 先描一遍整体白边，再画关节，接缝处不会出现白色裂缝。
  const path=rimOnly?(d:string)=>b.path(d,paper,paper,7.5):b.path;
  const line=rimOnly?()=>{}:b.line;
  const dot=rimOnly?()=>{}:b.dot;
  function leg(x:number,hip:number,knee:number){
    at(x,0,hip,()=>{
      path('M-7 -4H7L5 33Q0 40 -5 33Z','#413853');
      at(0,31,knee-hip,()=>{
        path('M-6 -3H6L5 32L-4 33Z',cream);
        at(0,31,0,()=>{
          path('M-7 18Q-5 11 -9 -4Q-3 -6 4 -2L8 -4Q3 8 10 12Q18 9 17 17Q16 22 -5 21Z',ink);
          line('M-6 0Q3 0 0 4 M4 -1Q1 17 12 17Q14 17 15 15',gold,2.05);
        });
      });
    });
  }
  leg(7,p.farThigh,p.farKnee);
  leg(-6,p.thigh,p.knee);

  // 大袖有独立下垂的袖口。手腕按目标朝向转动，托球时掌心保持朝上。
  function sleeve(sx:number,sy:number,hx:number,hy:number,far:boolean){
    const rot=Math.atan2(hy-sy,hx-sx),len=Math.hypot(hx-sx,hy-sy);
    at(sx,sy,rot,()=>{
      c.save();c.scale((len-3)/68,far?1:-1);
      path('M-8 2Q-3 -13 18 -11L65 -10Q59 3 69 13Q57 14 53 9Q55 20 62 27Q36 27 22 16L27 23Q-4 19 -8 2Z',cream);
      path('M65 -10Q69 -3 69 13Q58 7 65 -10Z',shade,ink,1.85);
      line('M20 -10L35 -5M53 9Q42 6 40 -1',ink,1.7);
      line('M19 11Q39 20 52 21','#f5dbb9',3);
      c.restore();
      const hand=far?mix(.16,-p.lean,p.lift):rot;
      at(len-3,0,hand-rot,()=>{
        path('M-2 -4L5 -8Q9 -10 8 -6L6 -4L15 -5Q19 -5 17 -2Q21 -1 18 2Q12 7 6 5L-2 4Z',cream,ink,2.1);
        line('M10 0L16 -1',ink,1.1);
      });
    });
  }
  at(0,0,p.lean,()=>{
    const hand=rightPalm(p);
    sleeve(13,-46,hand.x,hand.y,true);
    at(-5,-25,p.sway*.38-.7*p.dig,()=>{
      path('M-13 2C-21 42 -44 48 -34 84Q-17 60 3 61L28 77L16 6Z',jade);
    });
    path('M-15 -27L-29 31Q-2 39 27 32L14 -28Z','#493f62');
    line('M-3 8L-6 29M9 11L11 28');
    path('M-19 -23Q-28 -49 -8 -59L4 -64L21 -51L17 -22Z',cream);
    path('M-9 -55L2 -64L13 -56L7 -43Z','#9e3331');
    line('M11 -55Q3 -36 -14 -28');
    path('M-19 -36H19V-25H11L19 20L9 25L3 -18L1 11L-9 7L-7 -25H-19Z',jade);
    dot(5,-30,5,gold,ink,2.2);dot(5,-30,1.6,ink);
    if(!rimOnly)drawHead(c,p);
    // 发鬓盖住交领。
    path('M-13 -67Q-14 -54 -4 -43Q-8 -55 -7 -67Z',ink,ink,1);
    const nx=mix(mix(mix(-8,42,p.reach),-25,p.dig),-65,p.lift);
    const ny=mix(mix(mix(4,-26,p.reach),-111,p.dig),-17,p.lift);
    sleeve(-15,-44,nx,ny,false);
    // 翻箱时收起武器，系在衣带上，随躯干轻摆。
    at(-16,-15,p.sway-.08,()=>{
      if(weapon==='mirror'){
        at(-8,11,.18,()=>{
          path('M0 -18L13 -13L18 0L13 13L0 18L-13 13L-18 0L-13 -13Z',gold);
          dot(0,0,14.4,'#264e5b',ink,1.5);
          for(let i=0;i<8;i++)at(0,0,i*Math.PI/4,()=>line('M-2.6 -12H2.6',gold,1.65));
          dot(0,0,9.5,cream,ink,1.25);
          if(!rimOnly)path('M0 -9A9 9 0 0 1 0 9C-6 9 -6 0 0 0S6 -9 0 -9Z',ink,ink,.6);
          dot(0,-4.6,1.4,ink);dot(0,4.6,1.4,cream);
        });
        return;
      }
      if(weapon==='talisman'){
        path('M-6 -3L7 2L-11 36L-26 28Z','#f69659');
        path('M-9 -4L8 -3L5 36L-13 35Z','#ffe499');
        line('M-6 2L4 3M-8 7L5 8M-1 4L-3 18L3 16L-6 28M-8 13L1 25M-8 30L1 31','#a6272f',2.2);
        return;
      }
      if(weapon==='token'){
        at(-5,12,.23,()=>{
          path('M-1 12L-4 25L4 25L1 12Z','#b23332',ink,1.7);
          path('M0 -17L12 -9L10 11L0 16L-10 11L-12 -9Z',gold);
          path('M0 -12L8 -6L6 8L0 11L-6 8L-8 -6Z','#b43830',ink,1.3);
          line('M-5 -3L0 -8L5 -3M-1 -3L1 -2M-4 1H4L0 6','#ffedb5',1.9);
        });
        return;
      }
      path('M-3 -3L1 1L-39 46Q-46 50 -45 41Z',ink);
      path('M-39 36L-34 40L-40 46Q-45 47 -44 41Z',gold,ink,1.5);
      path('M-5 5L6 -7L10 -3L0 9Z',gold,ink,2);
      path('M-7 4Q-2 3 0 9Q6 16 0 18Q-5 18 -6 13Q-12 14 -13 8Q-13 4 -7 4Z',gold,ink,1.9);
      at(7,-2,-p.lean*.66+p.sway,()=>{
        line('M0 0V17','#a43136',2.6);
        path('M0 17L-5 32Q0 35 5 32Z','#ae3336',ink,1.8);
        dot(0,14,2.8,gold,ink,1.6);
      });
    });
  });
}
export function gatherer(c:Ctx,p:Pose,weapon?:Weapon){
  c.save();c.translate(p.x,p.y);
  figure(c,p,true,weapon);figure(c,p,false,weapon);
  c.restore();
}
