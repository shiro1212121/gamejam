import { countTaps } from '../dummy';
import { backdrop, practiceIcon as icon, windowArt } from '../art/practice';
import { complete, ornaments, strawman } from '../art/strawman';
import { activeMap, BASE } from '../config';
import { combatRetries, practiceLevels, supplyName, trainingBonus, upgradeConflict, upgradeQuote, victoryRecovery } from '../progression';
import { G, startingHp, startingMana, bagSize } from '../state';
import type { UpgradeKey } from '../types';
import { readCourses, renderTree, roman, section, sheetTint, type Selection } from './practiceTree';
import { $, esc } from './shared';

export function practiceContent(edition:string){
  return `<section id="camp" class="camp-practice" role="dialog" aria-modal="true" aria-labelledby="camp-heading" tabindex="-1">
  <header>
    <div id="pr-heading"><span id="pr-floret">${icon("plum")}</span><h1 id="camp-heading">修行</h1><span id="pr-stamp">小筑</span></div>
    <div id="pr-purse" aria-label="灵钱与库存"></div>
    <button id="pr-home" data-act="camp-tab" data-val="room" class="outline" title="回到桃源小筑" aria-label="回到桃源小筑">${icon("back")}<span>回小筑</span></button>
  </header>
  <section id="pr-stage" aria-label="练功桩与修行功课">
    <div id="pr-wall" aria-hidden="true">${backdrop()}</div>
    <div id="pr-board">
      <div id="pr-moon" aria-hidden="true">${windowArt()}</div>
      <svg id="pr-paths" preserveAspectRatio="none" aria-hidden="true"></svg>
      <div id="pr-routes"></div>
      <div id="pr-figure" role="img"><span id="pr-straw"></span></div>
    </div>
    <div id="pr-rankKey" aria-hidden="true"><span><i></i>已练</span><span><i></i>可练</span><span><i></i>缺料</span><span><i></i>未解锁</span></div>
  </section>
  <section id="pr-sheet" aria-label="功课详情">
    <div id="pr-sheetBody">
      <div id="pr-info"><div id="pr-lead"><h2 id="pr-title"></h2></div><div id="pr-ranks"></div></div>
      <div id="pr-gain"><div id="pr-effect"></div><div id="pr-rule"></div></div>
      <div id="pr-cost"><div id="pr-price"></div><div id="pr-note"></div></div>
      <div id="pr-actions"><button id="pr-train" class="strong"></button></div>
    </div>
  </section>
  <footer id="pr-summary">
    ${edition}
    <span id="pr-caption" role="status"></span><span id="pr-total"></span>
  </footer>
  <div class="sr-only" id="pr-reader" aria-live="polite"></div>
</section>`;
}

const currency=['coin','silk','cloud','moon','relic'] as const;
const held=(grade:number)=>grade ? G.save.stock[grade]||0 : G.save.materials;
const material=(grade:number)=>grade ? supplyName(grade) : '灵钱';
function resource(grade:number,count:number){
  const name=material(grade);
  return `<span class="res${count>held(grade)?' short':''}" title="${name} ${count}" aria-label="${name} ${count}">
    ${icon(currency[grade])}<span>${name}</span><b>${count}</b></span>`;
}

type Quote=ReturnType<typeof upgradeQuote>;
function meaning(key:UpgradeKey,n:number,q:Quote){
  const val=(a:number|string,b:number|string)=>`<span class="before">${a}</span><i>→</i><em>${b}</em>`;
  const prev=n-1;
  switch(key){
    case 'health':return ['气血上限 '+val(startingHp(prev),startingHp(n)),'出发时气血回满。'];
    case 'mana':return ['灵力上限 '+val(startingMana(prev),startingMana(n)),'出发时灵力回满。'];
    case 'recovery':return ['胜后回血 '+val(prev?'+'+victoryRecovery(prev):0,'+'+victoryRecovery(n)),'获胜收拾战利品时恢复，不超过气血上限。'];
    case 'rare':return trainingBonus(1,n).atk ?
      ['攻击或暴击时 <em>总攻 +1</em>',`每轮只加一次，每场仍可重投 ${combatRetries(n)} 次。`]:
      ['每场重投 '+val(combatRetries(prev),combatRetries(n)+' 次'),'只增加斗法的重投次数。'];
    case 'technique':return ['器灵槽 '+val(prev?BASE.techniqueSlots+prev:0,(BASE.techniqueSlots+n)+' 个'),n===1?'开启器灵，可献祭金装。':'回家后可多装一颗器灵骰。'];
    case 'bag':{
      const {cols,rows}=bagSize(),base=rows-G.save.upgrades.bag;
      return ['当前行囊 '+val(cols+'×'+(base+prev),cols+'×'+(base+n)),`永久增加一行，当前多 ${cols} 格。换背包后依然生效。`];
    }
    case 'search':return ['每趟翻找 '+val(prev,n+' 次'),'开箱、暗门和奇遇都整组重骰，结果会替换原骰。每次限一次。'];
    case 'cooking':{
      const {reserve,surplus}=q.reserve;
      const conditions=[q.needsSoy?'交回酱油':'',activeMap().useStock?`留足修行用的 ${reserve} 桃丝，再多备 ${surplus} 份`:''].filter(Boolean);
      return ['向婶婶请教，<em>开启小灶</em>',G.save.upgrades.cooking||!conditions.length?'回家后在小灶做饭。':conditions.join('，')+'。'];
    }
  }
}

function shortage(q:Quote){
  if(q.reserve?.short)return `还差 ${q.reserve.short} 桃丝`;
  return '缺 '+q.missing.map(m=>m.count+' '+material(m.grade)).join('、');
}
function hint(sel:Selection,q:Quote,state:string,conflict:ReturnType<typeof upgradeConflict>){
  const {key,rank}=sel;
  if(state==='done')return (key==='technique'&&rank===1?'器灵初醒 · ':'桩饰 · ')+ornaments[key][rank-1];
  if(state==='wait')return q.needsSoy?'先把酱油交给婶婶':'先练到第'+roman[rank-1]+'重';
  if(state==='need'){
    const grade=q.reserve?.short?1:q.missing.find(m=>m.grade)?.grade||0;
    const source=['材料存入储物箱','桃溪','云桥或石狮','灵台或仙鹤','仙鹤或白虎'][grade];
    return shortage(q)+(grade&&!activeMap().mainStory?'':' · '+source);
  }
  if(conflict){
    const {u,other}=conflict;
    return `练完后，${u.name}${roman[other.lv+1]}重${shortage(other)}`;
  }
  return key==='cooking'&&!q.cost&&!q.need.length?'只在做饭时消耗食材':'';
}

function price(q:Quote){
  const bill=[{grade:0,count:q.cost},...q.need].filter(it=>it.count)
    .map(it=>resource(it.grade,it.count)).join('');
  const reserve=q.reserve&&activeMap().useStock?
    `<b>仓内</b> ${resource(1,q.reserve.reserve+q.reserve.surplus)} <span>不扣除</span>`:'';
  return (reserve+bill)||'不耗灵钱和材料';
}

type Courses=ReturnType<typeof readCourses>;
function detail(courses:Courses,sel:Selection){
  const {key,rank}=sel;
  const {name,max,level,next,states}=courses[key];
  const state=states[rank],done=state==='done',ready=state==='ready';
  const q=upgradeQuote(key,G.save,rank-1);
  $('pr-sheet').style.cssText=sheetTint(key);
  $('pr-title').textContent=section(name,rank);
  $('pr-ranks').innerHTML=Array.from({length:max},(_,i)=>`<button data-act="practice-select" data-val="${key}" data-rank="${i+1}"
    class="tab ${states[i+1]}" aria-label="预览${esc(section(name,i+1))}" aria-pressed="${rank===i+1}">${roman[i+1]}</button>`).join('');
  const [delta,rule]=meaning(key,rank,q);
  $('pr-effect').innerHTML=delta;
  $('pr-rule').textContent=rule;
  $('pr-price').innerHTML=done?`已练 ${level} / ${max} 重`:price(q);
  const conflict=ready?upgradeConflict(key):undefined;
  const note=hint(sel,q,state,conflict);
  $('pr-note').textContent=note;
  $('pr-note').classList.toggle('alert',state==='need'||!!conflict);
  const step=(state==='wait'&&next!==rank)||(done&&level<max);
  const action=$('pr-train') as HTMLButtonElement;
  action.disabled=!ready&&!step;
  action.classList.toggle('step',step);
  action.dataset.act=ready?'upgrade':'practice-select';
  action.dataset.val=key;
  action.dataset.rank=String(next);
  action.textContent=step?(done?'看下一重':'查看前置'):done?'已圆满':ready?
    (key==='cooking'?'请教婶婶':'修炼此重'):q.needsSoy?'待交酱油':'材料不足';
  $('pr-reader').textContent=section(name,rank)+'，'+$('pr-effect').textContent+'。'+note;
}

function showProgress(courses:Courses,paid?:UpgradeKey){
  const levels=practiceLevels();
  const finished=complete(levels);
  const count=Object.values(courses).reduce((n,c)=>n+c.level,0);
  const total=Object.values(courses).reduce((n,c)=>n+c.max,0);
  $('pr-total').textContent=`已练 ${count} / ${total} 重`;
  $('pr-purse').innerHTML=(activeMap().useStock?[0,1,2,3,4]:[0]).map(i=>resource(i,held(i))).join('');
  const parts=Object.entries(ornaments).filter(([k])=>levels[k]).map(([k,names])=>names[levels[k]-1]);
  $('pr-figure').setAttribute('aria-label',[finished?'镇宅小天将':'练功桩',...parts].join('，'));
  const body=$('pr-straw');
  body.innerHTML=strawman('practice',levels,G.save.dummyDefeated?'lost':'calm');
  if(paid){
    body.querySelectorAll(`[data-part="${paid}"]`).forEach(el=>el.classList.add('newPart'));
    if(finished)body.querySelector('[data-complete]')?.classList.add('reveal');
  }
  body.classList.remove('hit');
  void body.offsetWidth;
  body.classList.add('hit');
  return finished?'镇宅小天将':parts.length?`练功桩 · ${parts.length} 件装饰`:'练功桩';
}

function enterPractice(origin?:DOMRect){
  const straw=$('pr-straw'),to=straw.getBoundingClientRect();
  if(origin?.width&&to.width&&straw.animate&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    const dx=origin.left+origin.width*.5-to.left-to.width*.5;
    const dy=origin.top+origin.height*.5-to.top-to.height*.5;
    const scale=Math.min(1,origin.width/to.width);
    straw.animate([{transform:`translate(${dx}px,${dy}px) scale(${scale})`,transformOrigin:'50% 50%'},
      {transform:'translate(0,0) scale(1)',transformOrigin:'50% 50%'}],{duration:350,easing:'cubic-bezier(.22,.74,.32,1)'});
  }
  $('camp').classList.add('opened');
}

// 选择、预览和反馈只在这次打开期间有效。购买统一交给游戏主流程。
export function bindPractice(onUpgrade:(key:UpgradeKey,rank:number)=>boolean,origin?:DOMRect,onChallenge?:()=>boolean){
  const portrait=matchMedia('(max-aspect-ratio:11/10), (max-width:770px) and (min-height:550px)');
  const squeezed=matchMedia('(max-height:505px) and (min-aspect-ratio:11/10)');
  let courses=readCourses();
  const keys=Object.keys(courses) as UpgradeKey[];
  const ready=(k:UpgradeKey)=>courses[k].states[courses[k].next]==='ready';
  const key=ready('recovery')?'recovery':keys.find(ready)||
    keys.find(k=>courses[k].level<courses[k].max)||(courses.technique?'technique':'recovery');
  let sel:Selection={key,rank:courses[key].next};
  let caption=showProgress(courses),timer:number,stepAfter=0;
  const status=$('pr-caption');
  status.textContent=caption;
  function draw(paid=false){
    const focus=document.activeElement as HTMLElement;
    const {val,rank}=focus?.dataset||{};
    const kind=focus?.classList.contains('tab')?'tab':focus?.classList.contains('bead')?'bead':'plaque';
    const {viewBox,lines,body}=renderTree(courses,sel,portrait.matches,squeezed.matches,paid);
    $('pr-paths').setAttribute('viewBox',viewBox);
    $('pr-paths').innerHTML=lines;
    $('pr-routes').innerHTML=body;
    detail(courses,sel);
    if(val&&courses[val]&&(!focus.isConnected||focus.matches(':disabled'))){
      const target=$('camp').querySelector<HTMLElement>(`.${kind}[data-val="${val}"]${rank?'[data-rank="'+rank+'"]':''}`)||
        $('camp').querySelector<HTMLElement>(`.plaque[data-val="${val}"]`);
      target?.focus({preventScroll:true});
    }
  }
  function redraw(){
    $('camp').classList.remove('opened');
    draw();
  }
  const listeners=[portrait,squeezed];
  listeners.forEach(m=>m.addEventListener('change',redraw));
  draw();
  enterPractice(origin);
  const tapped=countTaps(),figure=$('pr-figure');
  let angryTimer=0;
  const tap=()=>{
    if(G.save.dummyDefeated||angryTimer||!tapped(performance.now()))return;
    const body=$('pr-straw');
    body.innerHTML=strawman('practice',practiceLevels(),'angry');
    body.classList.add('angry');
    angryTimer=window.setTimeout(()=>{
      angryTimer=0;
      if(!figure.isConnected||onChallenge?.())return;
      body.classList.remove('angry');
      body.innerHTML=strawman('practice',practiceLevels(),G.save.dummyDefeated?'lost':'calm');
    },1350);
  };
  if(!G.save.dummyDefeated)figure.addEventListener('click',tap);
  return {
    select(key:UpgradeKey,rank:number,fromAction:boolean){
      if(fromAction&&performance.now()<stepAfter)return;
      const course=courses[key];
      if(!course)return;
      rank=rank||course.next;
      if(!course.states[rank])return;
      sel={key,rank};
      status.textContent=caption;
      redraw();
    },
    train(key:UpgradeKey,rank:number){
      if(key!==sel.key||rank!==sel.rank||courses[key].states[rank]!=='ready')return;
      if(!onUpgrade(key,rank))return;
      courses=readCourses();
      stepAfter=performance.now()+430;
      $('camp').classList.remove('opened');
      caption=showProgress(courses,key);
      draw(true);
      const label=complete(practiceLevels())?'八项圆满':courses[key].name+roman[rank]+'重';
      status.textContent=label+' · '+ornaments[key][rank-1];
      clearTimeout(timer);
      timer=window.setTimeout(()=>{status.textContent=caption;},1800);
    },
    dispose(){
      clearTimeout(angryTimer);figure.removeEventListener('click',tap);
      listeners.forEach(m=>m.removeEventListener('change',redraw));
      clearTimeout(timer);
    },
  };
}
