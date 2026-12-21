/** 小型合成音效。只有交互后才能初始化，静音、不可用或后台时直接跳过。 */
const pref='taoyuan-sfx-v1';
let audio:AudioContext|undefined,bus:GainNode|undefined;
let enabled=true;
try{enabled=localStorage.getItem(pref)!=='off';}catch{}
function activate(){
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
  window.addEventListener('pointerdown',activate,{passive:true});
  window.addEventListener('keydown',activate);
}
export function soundEnabled(){return enabled;}
export function soundLabel(){return enabled?'音效 开':'音效 关';}
export function toggleSound(){
  enabled=!enabled;
  try{localStorage.setItem(pref,enabled?'on':'off');}catch{}
  if(enabled)activate();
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
type Clip='cast-red'|'land'|'settle'|'select'|'guard'|'block'|'impact'|'open'|'gate'|'step'|'won'|'lost'|'story'|'craft';
export function play(key:Clip){
  if(!enabled||!audio||audio.state!=='running'||document.hidden)return;
  switch(key){
    case 'cast-red':note(167,402,.16,.21,0,'triangle');note(221,570,.19,.115,.065,'triangle');break;
    case 'land':note(456,151,.10,.57,0,'triangle');note(667,320,.061,.37,.045,'triangle');break;
    case 'settle':note(577,232,.09,.45,0,'triangle');bell(988,.04,.11,.25);break;
    case 'step':note(296,86,.16,.42,0,'triangle');note(345,146,.1,.15,.055,'triangle');break;
    case 'select':bell(880,0,.18,.2);break;
    case 'guard':note(311,659,.22,.18);bell(659,.07,.2);bell(988,.115,.16);break;
    case 'block':bell(987,0,.36,.54);bell(1479,.024,.28,.31);note(266,119,.105,.45);break;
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
