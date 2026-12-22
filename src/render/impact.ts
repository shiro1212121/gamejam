import { ink, type Ctx } from '../art/images';
import type { Contact } from './clash';

const unit=(n:number)=>Math.max(0,Math.min(1,n));
const ease=(t:number)=>1-(1-unit(t))**3;

/** 顿帧时保持压缩。解冻后先快后慢地退开，再弹回站位。镜头用平方衰减，独立于纸偶时钟。 */
export function reaction(c:Contact|undefined,dir:number,size:number){
  if(!c)return {dx:0,dy:0,shove:0,lift:0,squash:0,white:false};
  const {power,age,hold,kind,nextIn}=c;
  const metal=kind==='block'||kind==='break';
  const t=Math.max(0,age-hold);
  // 紧接着还有一击时先回到刃尖，避免下一击突然把纸偶拉回原位。
  const force=power*(metal?.31:1)*(1-ease((t/nextIn-.52)/.48));
  const spring=Math.cos(t*.032)*Math.exp(-t/83)*(1-unit(t/395));
  const retreat=ease(t/150)*(1-ease((t-120)/290));
  const trauma=power*(1-unit(age/(150+125*power)));
  const shake=Math.min(11,size*.045)*trauma**2;
  return {
    dx:dir*shake*Math.cos(age*.107),
    dy:shake*.66*Math.sin(.7+age*.15),
    shove:force*.204*retreat,
    lift:force*.088*Math.sin(Math.PI*unit(t/242)),
    squash:force*.31*spring,
    white:!metal&&age<Math.min(hold,96),
  };
}

/** 压暗擂台衬出白色剪影，击倒时让漫画速度线收向命中点。 */
export function impactField(ctx:Ctx,c:Contact,w:number,h:number,x:number,y:number){
  if(c.kind==='block'||c.kind==='break')return;
  const t=unit((c.age-c.hold)/220);
  if(t>=1)return;
  const finish=c.kind==='finish';
  ctx.save();
  ctx.globalAlpha=(finish?.36:.14)*(1-ease(t));
  ctx.fillStyle=ink;ctx.fillRect(-12,-12,w+24,h+24);
  if(finish){
    ctx.globalAlpha=.62*(1-t);
    ctx.fillStyle='#fff6bd';
    for(let i=0;i<52;i++){
      const side=i%2,along=i%4<2;
      const u=i*.618034%1;
      const a=along?w*u:side?w+12:-12,b=along?side?h+12:-12:h*u;
      const k=(.17+.06*(i%5))*(1-t);
      const width=h*(i%3?.004:.011);
      ctx.beginPath();
      ctx.moveTo(a,b);ctx.lineTo(a+(x-a)*k,b+(y-b)*k);
      ctx.lineTo(a+(along?width:0),b+(along?0:width));ctx.fill();
    }
  }
  ctx.restore();
}

// 同一接触点每帧重建相同的纸片轨迹，不抽取玩法随机数。
function fragments(ctx:Ctx,c:Contact,t:number,metal:boolean){
  const colors=metal?['#36c5cf','#f6fff1','#a0ffed']:['#ff5925','#fffac0','#ffce34'];
  const n=c.kind==='block'?14:Math.round(20+20*c.power);
  for(let i=0;i<n;i++){
    const seed=(i*.618034+c.point*.23)%1;
    const u=t/(.58+.42*((i*17)%23)/22);
    if(u>=1)continue;
    const a=i*2.4+c.point*.5;
    const dx=Math.cos(a),dy=Math.sin(a);
    const d=(.08+ease(u)*(.22+seed*.58))*(metal?.88:1);
    const x=d*(dx+.24),y=d*dy+.26*u*u;
    const l=(1-u)*(.055+seed*.12),w=l*(metal?.26:.126);
    ctx.globalAlpha=1-u*u;
    ctx.beginPath();
    ctx.moveTo(x+dx*l,y+dy*l);
    ctx.lineTo(x-dy*w,y+dx*w);
    ctx.lineTo(x-dx*l*.48,y-dy*l*.48);
    ctx.lineTo(x+dy*w,y-dx*w);
    ctx.closePath();
    ctx.fillStyle=colors[i%3];ctx.fill();
  }
}

/** 撞击星芒钉在刃尖，冲击圈、飞屑随解冻展开，不跟随被击退的角色。 */
export function impactBurst(ctx:Ctx,c:Contact,x:number,y:number,H:number,dir:number){
  const t=unit((c.age-c.hold)/338);
  if(t>=1)return;
  const metal=c.kind==='block'||c.kind==='break';
  const rim=metal?'#118791':'#c93622', core=metal?'#80ffe9':'#ffbf22';
  const size=H*(.44+.49*c.power);
  ctx.save();ctx.translate(x,y);ctx.scale(size*dir,size);
  if(t>0){
    for(let i=0;i<2;i++){
      const u=unit(t*1.38-i*.15);
      if(!u||u===1)continue;
      const r=.115+.496*ease(u);
      ctx.globalAlpha=.95*(1-u);
      ctx.beginPath();ctx.ellipse(0,0,r*.86,r,-.32,0,Math.PI*2);
      ctx.lineWidth=(1-u)*.032;ctx.strokeStyle=i?core:'#ffffe7';ctx.stroke();
    }
    fragments(ctx,c,t,metal);
  }
  const star=1-ease(t*1.64);
  if(star>0){
    ctx.globalAlpha=1;
    ctx.scale(star,star);
    if(c.kind==='break'){
      // 裂口贴住原来的弧形盾面，上下两片在碎屑之前脱开。
      for(const sign of [-1,1]){
        ctx.beginPath();ctx.moveTo(0,0);
        ctx.lineTo(.083,.23*sign);ctx.lineTo(.02,.25*sign);ctx.lineTo(.19,.54*sign);
        ctx.strokeStyle=rim;ctx.lineWidth=.042;ctx.stroke();
        ctx.strokeStyle='#f1fff7';ctx.lineWidth=.022;ctx.stroke();
      }
    }
    ctx.rotate(.16+c.point*.45);
    ctx.lineJoin='round';
    ctx.beginPath();
    for(let i=0;i<20;i++){
      const a=Math.PI*i/10,r=i%2?.065:i%4?.186:i%6?.27:.394;
      ctx.lineTo(r*Math.cos(a),r*Math.sin(a));
    }
    ctx.closePath();
    ctx.lineWidth=.045;ctx.strokeStyle=rim;ctx.stroke();
    ctx.lineWidth=.026;ctx.strokeStyle=core;ctx.stroke();
    ctx.fillStyle='#ffffe3';ctx.fill();
  }
  ctx.restore();
}

/** 数字跟结算累计，入场弹一下，再向上飘出，留出上方血条。 */
export function impactText(ctx:Ctx,c:Contact,x:number,y:number,dir:number,size:number,total:number){
  const metal=c.kind==='block'||c.kind==='break';
  const label=metal?(c.kind==='break'?'破盾':'格挡')+' '+total:'−'+total;
  const t=Math.min(Number.isFinite(c.nextIn)?.65:1,unit((c.age-c.hold)/375));
  if(t>=1)return;
  const font=size*(metal?1.15:c.kind==='finish'?2.25:1.92);
  const scale=1+.22*(1-ease(t*3.4));
  ctx.save();
  ctx.translate(x+dir*size*.44*ease(t),y-size*1.6*ease(t));
  ctx.rotate(-dir*.104);ctx.scale(scale,scale);
  ctx.globalAlpha=unit((1-t)*4);
  ctx.font='900 '+font+'px "Arial Black","Microsoft YaHei",sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  ctx.strokeStyle=ink;ctx.lineWidth=font*.26;ctx.strokeText(label,0,font*.052);
  ctx.strokeStyle='#fffbe3';ctx.lineWidth=font*.165;ctx.strokeText(label,0,0);
  ctx.fillStyle=metal?'#096459':'#c92f1b';ctx.fillText(label,0,0);
  ctx.restore();
}
