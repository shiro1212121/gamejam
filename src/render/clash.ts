import type { Impact, ContactKind } from '../types';

// 攻守交手只回放结算记录，绝不在演出中再算一轮伤害或掷骰。
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const approach=306, recover=392;
interface Accent {point:number; kind:ContactKind; power:number; hold:number}
export interface Contact extends Accent {age:number; nextIn:number}

// 骰面逐点扣除。首次撞盾、破盾、首次伤血和最后一击才顿帧，同一点只触发一次。
function timeline(a:Impact){
  const count=a.acted?a.absorbed+a.loss+(a.starsLost||0)+(a.spared||0):0;
  const step=Math.min(128,1220/Math.max(1,count-1));
  const span=Math.max(0,count-1)*step;
  const beats:Accent[]=[];
  let duration=approach+span+recover;
  const add=(point:number)=>{
    if(point<1||point>count||beats.at(-1)?.point===point)return;
    const kind=point<=a.absorbed ? point===a.guard?'break':'block'
      : point===count&&a.hpAfter===0?'finish':'hit';
    const power=kind==='finish'?1:kind==='break'?.69:kind==='block'?.4:Math.min(.94,.62+.065*a.loss);
    const hold=kind==='block'?44:kind==='break'?72:kind==='finish'?108:Math.round(power*110);
    beats.push({point,kind,power,hold});
    duration+=hold;
  };
  add(1);
  add(a.absorbed);
  add(a.absorbed+1);
  add(count);
  return {count,step,span,beats,duration};
}
export function clashDuration(a:Impact){return timeline(a).duration;}

/** 一次接触耗一点攻，先逐点破盾再逐点失血。击倒后溢出的攻击直接收起。 */
export function clashAt(a:Impact,p:number) {
  const {count,step,span,duration,beats}=timeline(a);
  // t 是扣除顿帧后的动作时间，age 是本次撞击的真实时间，音效和镜头沿用后者。
  let t=p*duration-approach;
  let accent:Contact|undefined;
  for(let i=0;i<beats.length;i++){
    const beat=beats[i];
    const at=(beat.point-1)*step;
    if(t<at-1e-6)break;
    const age=Math.max(0,t-at);
    const nextIn=beats[i+1]?(beats[i+1].point-beat.point)*step:Infinity;
    accent={...beat,age,nextIn};
    t=at+Math.max(0,age-beat.hold);
  }
  const used=t<0?0:Math.min(count,1+Math.floor((t+1e-6)/step));
  const blocked=Math.min(a.absorbed,used),lost=Math.min(a.loss,used-blocked);
  const stars=Math.min(a.starsLost||0,used-blocked-lost);
  const remaining=used===count&&used>0?0:a.raw-used;
  const since=t-Math.max(0,used-1)*step;
  const flash=used?clamp(since/(used<count?step:245)):1;
  const block=used>0&&!lost;
  // 将任意次数的命中映射到纸偶原有的起手、盾面、身体和收招四个关键帧。
  const first=a.absorbed?.36:.42,contact=a.absorbed?.60:.42;
  const end=t-span;
  let pose=first*clamp(1+t/approach);
  if(t>=0){
    const pass=a.absorbed*step;
    if(a.loss&&a.absorbed)pose+= (contact-first)*clamp((t-pass+step)/step);
    if(end>=0)pose+=(1-pose)*clamp(end/recover);
  }
  return {used,blocked,lost,remaining,block,flash,pose,contact,accent,stars};
}
