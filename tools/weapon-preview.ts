import { catalog, type ArtKey } from '../src/art/refs';
import { weaponPath, weapons, type Weapon } from '../src/art/weapons';
import { cover, ink, paper, picture, stamp } from '../src/art/images';
import { drawActor, petals } from '../src/render/actor';
import { label, pill, segment } from '../src/render/primitives';
import { fireAt } from '../src/render/weaponMotion';
import { beatAt, paintBattle, stages } from '../src/render/battle';
import type { CombatState, Impact, TurnReport } from '../src/types';

const screen=document.querySelector<HTMLCanvasElement>('#showcase')!;
const ctx=screen.getContext('2d')!;
const slider=document.querySelector<HTMLInputElement>('#time')!;
const toggle=document.querySelector<HTMLButtonElement>('#toggle')!;
const rate=document.querySelector<HTMLSelectElement>('#rate')!;
const tabs=[...document.querySelectorAll<HTMLButtonElement>('nav button')];
const marks=['直伤 · 仙剑','防御 · 八卦镜','减益 · 符箓','增益 · 令牌'];
const wind=['沉身捏诀','引镜聚光','扬符结印','举令引星'];
const fire=['踏风突刺','推镜破阵','飞符点穴','落印敕令'];
const block=['架剑','举镜','拢符','立令'];
const dyes=['#096956','#155d8e','#ac3826','#673c86'];
const duration=6000, total=weapons.length*duration;
const ease=(t:number)=>t*t*(3-2*t);
const timed=(v:number)=>Math.min(1,Math.max(0,v));

// 使用固定战报展示挡下、破盾和反击。不同动作段保留与游戏相同的相对时长。
function impact(raw:number,guard:number):Impact{
  const absorbed=Math.min(raw,guard),loss=raw-absorbed;
  return {raw,guard,absorbed,remaining:guard-absorbed,loss,hpBefore:20,hpAfter:20-loss,acted:true};
}
function demo(kind:Weapon){
  const strike=impact(kind==='sword'?7:4,2),counter=impact(4,kind==='mirror'?4:2);
  const report:TurnReport={hero:[],foe:[],turn:1,heal:0,energyGain:0,triggered:[],burst:0,
    before:{hero:20,foe:20,energy:20},after:{hero:counter.hpAfter,foe:strike.hpAfter,energy:20},strike,counter};
  const seq=stages(report);
  return {state:{foeId:'',report} as CombatState,seq,length:seq.reduce((n,[,t])=>n+t,0)};
}
const samples=weapons.map(demo);
const dice:ArtKey[]=['dice/jade-atk','dice/jade-def','dice/red-def','dice/red-atk'];
function toss(p:number){
  for(let i=0;i<4;i++){
    const side=i<2?-1:1, end=640+(i-1.5)*84, from=640+side*302;
    const u=timed((p-.055*(i%2))/.74);
    const x=from+(end-from)*ease(u),y=288-122*Math.sin(u*Math.PI)-22*(1-u);
    ctx.save();ctx.translate(x,y);ctx.rotate(side*(1-u)*6.8);
    ctx.globalAlpha=timed(p*8)*timed((1-p)*8);
    stamp(ctx,dice[i],0,0,76);ctx.restore();
  }
}
function badge(index:number,phrase:string) {
  const tint=dyes[index],mid=640;
  pill(ctx,mid,75,300,74,ink,ink,4);pill(ctx,mid,70,300,74,paper,ink,4);
  for(const s of [-1,1]){
    ctx.save();ctx.translate(mid+s*123,70);ctx.rotate(Math.PI/4);
    ctx.fillStyle=tint;ctx.fillRect(-6,-6,12,12);ctx.restore();
  }
  label(ctx,marks[index],mid,69,34,tint);
  for(const s of [-1,1])segment(ctx,mid+s*88,634,mid+s*149,634,3,ink);
  pill(ctx,mid,637,169,55,ink,ink,3);pill(ctx,mid,634,169,55,tint,ink,3);
  label(ctx,phrase,mid,633,26,paper);
}
function render(ms:number){
  const i=Math.min(3,Math.floor(ms/duration)),k=weapons[i],local=ms-duration*i;
  const {state,seq}=samples[i];
  const time=(local-950)*samples[0].length/4680;
  const beat=beatAt(seq,Math.max(time,0));
  const {phase,p}=beat;
  let word='收势';
  if(time<0){
    const u=timed(local/460);
    cover(ctx,'scenes/court',1280,720);
    drawActor(ctx,{key:'cast/tiger',scene:'battle',x:1280*.814,y:720*.757,height:720*.426});
    drawActor(ctx,{key:'cast/girl',scene:'battle',weapon:k,action:u<.96?'step':'idle',
      x:198+27.28*ease(u),y:720*.757,height:720*.51,lift:64*Math.sin(Math.PI*u)});
    word=u<.96?'跃步':'定势';
  }else{
    paintBattle(screen,state,beat,k);
    if(phase==='throw'){word='投骰';toss(p);}
    if(phase==='brace')word=block[i]+'起盾';
    if(phase==='strike')word=p<fireAt(k)?wind[i]:p<.74?fire[i]:'收势';
    if(phase==='counter')word=p<.36?block[i]+'迎击':p<.6?'格挡':i===1?'收势':p<.91?'受击':'收势';
  }
  petals(ctx,1280,720,ms/1000,14);
  badge(i,word);
  slider.value=String(ms);
  tabs.forEach((t,n)=>t.setAttribute('aria-pressed',String(i===n)));
}

let playing=true,last=0,cursor=0;
function play(on:boolean){
  playing=on;toggle.textContent=on?'暂停':'播放';last=performance.now();
}
function drawShowcase(ms:number){
  play(false);cursor=Math.max(0,Math.min(total,ms));render(cursor);
}
function tick(now:number){
  if(playing){
    cursor=(cursor+Math.max(0,now-last)*Number(rate.value))%total;render(cursor);
  }
  last=now;requestAnimationFrame(tick);
}
const paths=[...weapons.flatMap(k=>[weaponPath(k),weaponPath(k,true)]),
  ...(['scenes/court','cast/tiger','cast/t1','cast/t2','cast/t3','cast/t4',...dice] as ArtKey[]).map(k=>catalog[k].path)];
const showcaseReady=new Promise<void>((resolve,reject)=>{
  const start=performance.now();
  const wait=()=>{
    if(paths.map(picture).every(Boolean)){
      tabs.forEach((button,i)=>button.onclick=()=>{cursor=i*duration;render(cursor);play(true);});
      slider.max=String(total);
      slider.oninput=()=>drawShowcase(Number(slider.value));
      toggle.onclick=()=>play(!playing);
      screen.onclick=()=>play(!playing);
      render(0);play(true);requestAnimationFrame(tick);resolve();
    }else if(performance.now()-start>20000)reject(new Error('动作素材未载入'));
    else requestAnimationFrame(wait);
  };wait();
});
Object.assign(window,{showcaseReady,drawShowcase,durationMs:total});
