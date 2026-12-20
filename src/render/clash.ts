import type { Impact } from '../types';

// 攻守交手只回放结算记录，绝不在演出中再算一轮伤害或掷骰。
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const contacts=(a:Impact)=>a.absorbed+a.loss;
const approach=306, recover=358;
export function clashDuration(a:Impact){
  return approach+recover+Math.min(1390,Math.max(0,contacts(a)-1)*146);
}

/** 一次接触耗一点攻，先逐点破盾再逐点失血。击倒后溢出的攻击直接收起。 */
export function clashAt(a:Impact,p:number) {
  const count=contacts(a),duration=clashDuration(a);
  const step=(duration-approach-recover)/Math.max(1,count-1);
  const t=p*duration-approach;
  const used=t<0||!a.acted?0:Math.min(count,step?1+Math.floor(t/step):1);
  const blocked=Math.min(a.absorbed,used),lost=used-blocked;
  const remaining=used===count&&used>0?0:a.raw-used;
  const since=t-Math.max(0,used-1)*step;
  const flash=used?clamp(since/(used<count?step:245)):1;
  const block=used>0&&!lost;
  // 将任意次数的命中映射到纸偶原有的起手、盾面、身体和收招四个关键帧。
  const first=a.absorbed?.36:.42,contact=a.absorbed?.60:.42;
  const end=t-Math.max(0,count-1)*step;
  let pose=first*clamp(1+t/approach);
  if(t>=0){
    const pass=a.absorbed*step;
    if(a.loss&&a.absorbed)pose+= (contact-first)*clamp((t-pass+step)/step);
    if(end>=0)pose+=(1-pose)*clamp(end/recover);
  }
  return {used,blocked,lost,remaining,block,flash,pose,contact};
}
