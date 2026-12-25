import type { ContactKind } from '../types';

/** 小型合成音效。浏览器允许有声播放或用户交互时初始化，静音、不可用或后台时跳过。 */
const pref='taoyuan-sfx-v1';
let audio:AudioContext|undefined,bus:GainNode|undefined;
let enabled=true;
try{enabled=localStorage.getItem(pref)!=='off';}catch{}
export function activateSound(){
  if(!enabled||typeof AudioContext==='undefined')return;
  try{
    if(!audio){
      audio=new AudioContext();
      bus=audio.createGain();
      bus.gain.value=.24;
      bus.connect(audio.destination);
    }
    if(audio.state==='suspended')void audio.resume().catch(()=>{});
  }catch{/* 无音轨设备也可以游玩 */}
}
export function initSound(){
  window.addEventListener('pointerdown',activateSound,{passive:true});
  window.addEventListener('keydown',activateSound,{capture:true});
}
export function soundEnabled(){return enabled;}
export function soundLabel(){return enabled?'音效 开':'音效 关';}
/** 标题停留时由浏览器预载门环声，点击时接入已有音效总线。录音未就绪就略过，不等网络。 */
export function prepareKnock(url:string){
  const recording=new Audio();
  recording.preload='auto';
  recording.src=url;
  return ()=>{
    if(!enabled||document.hidden||recording.readyState<HTMLMediaElement.HAVE_CURRENT_DATA)return;
    activateSound();
    if(!audio||!bus)return;
    try{
      const source=audio.createMediaElementSource(recording);
      source.connect(bus);
      recording.onended=()=>source.disconnect();
      void recording.play().catch(()=>source.disconnect());
    }catch{/* 无可用音轨时仍可推门 */}
  };
}
export function toggleSound(){
  enabled=!enabled;
  try{localStorage.setItem(pref,enabled?'on':'off');}catch{}
  if(enabled)activateSound();
  if(audio&&bus)bus.gain.setTargetAtTime(enabled?.24:0,audio.currentTime,.009);
  if(enabled)play('select');
}
function note(freq:number,end:number,duration:number,volume:number,delay=0,type:OscillatorType='sine'){
  if(!audio||!bus)return;
  const time=audio.currentTime+delay;
  const src=audio.createOscillator(),adsr=audio.createGain();
  src.type=type;
  src.frequency.setValueAtTime(freq,time);
  src.frequency.exponentialRampToValueAtTime(end,time+duration);
  adsr.gain.setValueAtTime(.0001,time);
  adsr.gain.linearRampToValueAtTime(volume,time+.005);
  adsr.gain.exponentialRampToValueAtTime(.0001,time+duration);
  src.connect(adsr); adsr.connect(bus);
  src.start(time); src.stop(time+duration+.012);
  src.onended=()=>{src.disconnect();adsr.disconnect();};
}
function bell(f:number,at=0,v=.32,len=.4){
  note(f,f*.997,len,v,at);
  note(f*2.015,f*2.01,len*.55,v*.4,at);
  note(f*3.18,f*3.14,len*.32,v*.11,at);
}

type LaunchSound='kick'|'land';
const effects=new Map<ContactKind|LaunchSound,AudioBuffer>();

/** 同一条采样上叠加低鼓、裂响和风切。噪声使用独立序列，不消耗游戏随机数。 */
function effect(ctx:AudioContext,key:ContactKind|LaunchSound){
  const cached=effects.get(key);
  if(cached)return cached;
  const kick=key==='kick',land=key==='land',metal=key==='block'||key==='break',heavy=key==='finish'||kick;
  const rate=24000,length=kick?.49:key==='finish'?.42:metal?.34:.25;
  const clip=ctx.createBuffer(1,Math.ceil(length*rate),rate),samples=clip.getChannelData(0);
  const tau=Math.PI*2;
  const tone=(t:number,hz:number,tail:number)=>Math.sin(t*tau*hz)*Math.exp(-t/tail);
  const thump=(t:number,hz:number,tail:number)=>
    Math.sin(tau*(hz*t+3.4*(1-Math.exp(-t*72))))*Math.exp(-t/tail);
  let seed=4783,low=0,mid=0,high=0,wind=0;
  for(let i=0;i<samples.length;i++){
    const t=i/rate;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    low+=.09*(noise-low);
    mid+=.42*(noise-mid);
    high+=.85*(noise-high);
    const crack=mid-low,air=high-mid;
    const bass=thump(t,heavy?60:metal?135:land?112:82,heavy?.084:.049);
    let sound=(metal?.64:1.05)*bass;
    sound+=1.8*crack*Math.exp(-t/(metal?.019:.02));
    sound+=.74*air*Math.min(1,t/.008)*Math.exp(-t/(metal?.034:.046));
    if(metal){
      // 盾面有清脆的泛音，破盾时让余响骤断，紧跟两声碎片。
      const ring=key==='break'?.025:.083;
      sound+=.4*tone(t,971,ring)+.28*tone(t,1481,ring)+.19*tone(t,2591,ring*.7)+.09*tone(t,3520,ring*.5);
      if(key==='break'){
        if(t>.024)sound+=(1.8*air+.95*crack)*Math.exp(-48*(t-.024));
        if(t>.054)sound+=.32*tone(t-.054,1743,.046)+.23*tone(t-.054,2388,.036);
      }
    }else if(kick){
      // 衔接片头的滑音，随飞行由近到远。
      const flight=Math.min(1,t/.085)*Math.exp(-t*5);
      sound+=flight*(1.4*crack+.21*Math.sin(tau*t*(940-840*t)));
    }else if(land){
      if(t>.084)sound+=.48*thump(t-.084,170,.026)+.82*crack*Math.exp(-80*(t-.084));
    }else{
      // 劈砍后的刀风由高到低，重击另有一段低频余震。
      wind+=(.07+.66*Math.exp(-15*t))*(noise-wind);
      sound+=.47*thump(t,243,.023)+(wind-low)*Math.min(1,t/.036)*Math.exp(-t*8);
      if(heavy&&t>.045)sound+=.62*thump(t-.045,52,.077)+crack*Math.exp(-25*(t-.045));
    }
    samples[i]=Math.tanh(sound)*Math.min(1,t/.001,(length-t)/.016);
  }
  effects.set(key,clip);
  return clip;
}
function strikeSound(ctx:AudioContext,key:ContactKind|LaunchSound,level:number,rate:number){
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=effect(ctx,key);
  source.playbackRate.value=rate;
  gain.gain.value=level;
  source.connect(gain);gain.connect(bus!);
  source.onended=()=>{source.disconnect();gain.disconnect();};
  source.start();
}
let lastHit=-1,lastPriority=0,variation=0;
export function playImpact(kind:ContactKind,power:number){
  if(!enabled||audio?.state!=='running'||!bus||document.hidden)return;
  const p=Math.min(1,Math.max(0,power));
  // 丢帧补播时不同时启动一串重叠的波形，破盾与致命一击优先保留。
  const gap=audio.currentTime-lastHit;
  const priority=kind==='finish'?2:kind==='break'?1:0;
  if(gap<.04&&priority<=lastPriority)return;
  lastHit=audio.currentTime;
  lastPriority=priority;
  const gain=(.61+.56*p)*(.35+.65*Math.min(1,gap/.1));
  const pitch=1.14-.24*p+[0,.036,-.022,.013][variation++%4];
  strikeSound(audio,kind,gain,pitch);
}
export function playLaunch(phase:LaunchSound){
  if(!enabled||audio?.state!=='running'||!bus||document.hidden)return;
  strikeSound(audio,phase,phase==='kick'?.94:.78,1);
}

type Clip='cast-red'|'land'|'settle'|'select'|'guard'|'impact'|'open'|'gate'|'step'|'won'|'lost'|'story'|'craft';
export function play(key:Clip){
  if(!enabled||!audio||audio.state!=='running'||document.hidden)return;
  switch(key){
    case 'cast-red':note(167,402,.16,.21,0,'triangle');note(221,570,.19,.115,.065,'triangle');break;
    case 'land':note(456,151,.10,.57,0,'triangle');note(667,320,.061,.37,.045,'triangle');break;
    case 'settle':note(577,232,.09,.45,0,'triangle');bell(988,.04,.11,.25);break;
    case 'step':note(296,86,.16,.42,0,'triangle');note(345,146,.1,.15,.055,'triangle');break;
    case 'select':bell(880,0,.18,.2);break;
    case 'guard':note(311,659,.22,.18);bell(659,.07,.2);bell(988,.115,.16);break;
    case 'impact':note(204,47,.27,.78,0,'triangle');note(614,76,.14,.32,.01,'triangle');break;
    case 'gate':note(270,75,.27,.43,0,'triangle');bell(440,.1);bell(659,.23);break;
    case 'open':bell(659);bell(988,.085);bell(1318,.17,.28);break;
    case 'story':bell(587,.0,.2);bell(880,.09,.2);break;
    case 'craft':bell(440);bell(659,.09);bell(880,.2);break;
    case 'won':[523,659,784,1046].forEach((f,i)=>bell(f,i*.103,.28,.77));break;
    case 'lost':[440,392,293].forEach((f,i)=>bell(f,i*.16,.21,.72));break;
  }
}
let first=0,second=0;
export function tossSound(){
  cancelToss();
  first=window.setTimeout(()=>play('land'),345);
  second=window.setTimeout(()=>{second=0;play('settle');},524);
}
export function cancelToss(arrived=false){
  if(first)window.clearTimeout(first);
  if(second){window.clearTimeout(second);if(arrived)play('settle');}
  first=second=0;
}
