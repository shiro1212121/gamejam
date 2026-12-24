import { cord, finishedKnot, plaque, practiceIcon as icon } from '../art/practice';
import { practicePaths, upgradeQuote } from '../progression';
import type { UpgradeKey } from '../types';
import { esc } from './shared';

export interface Selection { key:UpgradeKey; rank:number }
export const roman='〇一二三四';
export const section=(name:string,n:number)=>name+' · '+roman[n]+'重';
const tags={done:'已练',ready:'可练',need:'缺料',wait:'未解锁'};
interface Course {
  name:string;
  max:number;
  level:number;
  next:number;
  states:(keyof typeof tags)[];
}

// 同一份状态用于绳结、木牌和卷轴。器灵未开启时，连空位也不绘制。
export function readCourses() {
  const courses:Partial<Record<UpgradeKey,Course>>={};
  for(const {key,name,max} of practicePaths()){
    const {lv,why,needsSoy}=upgradeQuote(key);
    const states:Course['states']=[];
    for(let n=1;n<=max;n++){
      states[n]=n<=lv?'done':n>lv+1||needsSoy?'wait':why?'need':'ready';
    }
    courses[key]={name,max,level:lv,next:Math.min(lv+1,max),states};
  }
  return courses;
}

interface Branch {
  name:string;
  color:string[];
  inks:string[];
  keys:UpgradeKey[];
}
const paths:Branch[]=[
 {name:'调养',color:['#154d49','#1c987c','#8fd7ad'],inks:['#106751','#c1ebc9'],keys:['health','recovery','mana']},
 {name:'斗法',color:['#802f28','#d7472f','#ff9b5d'],inks:['#ab362b','#ffd2a5'],keys:['rare','technique']},
 {name:'游历',color:['#234265','#497cb6','#8cd6f5'],inks:['#265784','#c0e1f7'],keys:['bag','search','cooking']}
];
const large={
 size:[1400,620],hubs:[[476,341],[700,106],[924,341]],src:[[606,339],[724,316],[794,339]],spots:{rare:[370,80],technique:[1030,80],health:[181,201],recovery:[127,348],mana:[168,496],bag:[1219,201],search:[1273,348],cooking:[1232,496]}
};
const small={
 size:[740,760],hubs:[[304,234],[370,104],[436,234]],src:[[307,427],[392,395],[433,427]],spots:{rare:[166,78],technique:[574,78],health:[129,228],recovery:[122,444],mana:[142,634],bag:[611,228],search:[618,444],cooking:[598,634]}
};

const tint=(p:Branch)=>`--ink:${p.inks[0]};--soft:${p.inks[1]};--tone:${p.color[1]};`;
export const sheetTint=(key:UpgradeKey)=>tint(paths.find(p=>p.keys.includes(key)));

// 横屏在每段绳上放一颗可点的绳结。窄屏和矮屏保留木牌上的进度点，用下方卷轴逐重选择。
export function renderTree(courses:ReturnType<typeof readCourses>,sel:Selection,tiny:boolean,short:boolean,paid:boolean){
 const {size:[W,H],src,spots,hubs}=tiny?small:large;
 const place=([x,y]:number[])=>`left:${x/W*100}%;top:${y/H*100}%;`;
 let lines='',body='';
 for(const [j,g] of paths.entries()){
   const keys=g.keys.filter(k=>!!courses[k]);
   const [x,y]=hubs[j],isOpen=keys.some(k=>k===sel.key);
   const [a,b]=src[j];
   // 斗法绳从头巾后方引出，绳头藏在桩内，横竖屏和摆动时都不断开。
   const bend=j===1
     ? tiny?'C417 293 370 292 370 234 S359 164':short?'C881 118 678 176':'Q825 177 733 156 Q696 148'
     : `Q${(a+x)/2} ${(b+y)/2+18}`;
   lines+=cord(`M${a} ${b} ${bend} ${x} ${y}`,g.color,true,tiny?10:12);
   body+=`<span class="hub${isOpen?' current':''}" style="${place([x,y])}${tint(g)}">${g.name}</span>`;
   for(const key of keys){
     const alone=j===1&&keys.length===1;
     let [X,Y]=spots[key];if(alone){X=tiny?207:375}
     const {max:count,level:rank,next,states,name}=courses[key];
     const selected=sel.key===key;
     const state=states[next];
     const left=X<x;
     const end=X+(left?1:-1)*(tiny?70:key==='mana'?94:79),start=x+(left?-1:1)*(tiny?8:25);
     const pos=(s:number)=>[start+(end-start)*s,y+(Y-y)*(Math.abs(Y-y)>80?s+.245*Math.sin(s*Math.PI):.5-.5*Math.cos(s*Math.PI))+((Y-y)<-80||Y-y>80?0:Math.sin(Math.PI*s)*6)];
     const p=(i:number)=>i===0?[x,y]:i===count+1?[end,Y]:pos(i/(count+1));
     if(tiny||short){
       lines+=cord(`M${x} ${y} C${x} ${Y} ${end} ${Y} ${X} ${Y}`,g.color,rank>0||selected,tiny?9:8);
     }else{
       for(let i=0;i<=count;i++){
         const from=p(i),mid=pos((i+.5)/(count+1)),to=p(i+1);
         const control=mid.map((m,k)=>2*m-.5*(from[k]+to[k]));
         lines+=cord(`M${from.join(' ')} Q${control.join(' ')} ${to.join(' ')}`,g.color,i<rank||rank===count,selected?10:8);
       }
     }
     let dots='';
     for(let n=1;n<=count;n++){
       const st=states[n],hot=selected&&sel.rank===n,newest=paid&&hot;
       dots+=`<i class="dot ${st}"></i>`;
       if(!tiny&&!short)body+=`<button class="bead ${st} ${hot?'active':''} ${newest?'fresh':''}" aria-label="${esc(section(name,n))}，${tags[st]}" aria-pressed="${hot}" style="${tint(g)}${place(p(n))}" data-act="practice-select" data-val="${key}" data-rank="${n}" title="${esc(section(name,n))} · ${tags[st]}"><span>${st==='done'?finishedKnot(g.color):st==='wait'?icon('lock'):roman[n]}</span></button>`;
     }
     body+=`<button class="plaque ${state} ${selected?'chosen':''} ${paid&&selected?'swing':''}" data-act="practice-select" data-val="${key}" aria-pressed="${selected}" aria-label="${esc(name)}，练成 ${rank} 重，共 ${count} 重，${tags[state]}" style="${place([X,Y])}${tint(g)}">
     ${plaque()}<span class="skillPic">${icon(key)}</span><span class="course"><b>${esc(name)}</b><small>${tiny||short?dots:rank===count?'圆满':rank+' / '+count+' 重'}</small></span>
     ${state==='ready'?'<span class="can">可练</span>':state==='done'?'<span class="finish">'+icon('check')+'</span>':state==='wait'?'<span class="blocked">'+icon('lock')+'</span>':''}</button>`;
   }
 }
 return {viewBox:`0 0 ${W} ${H}`,lines,body};
}
