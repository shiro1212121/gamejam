import { DUEL, FACE_LABEL } from '../config';
import { previewCombatRoll } from '../combat';
import { canTradeTicket, hasBridgeTicket } from '../enemyRules';
import { play } from '../presentation/audio';
import { enemyPips } from '../schools';
import { visibleFrame, type Beat } from '../render/battle';
import type { CombatState, FaceResult, TurnReport } from '../types';
import { cube, flatFace, markedFace } from './dice';
import { esc } from './shared';

const ribbonSide=`<path d="M82 33 4 34 25 64 4 96 95 92Z" fill="#b73739"/>
  <path d="m17 42 37 1M17 87l39-2" stroke="#ffcc70" stroke-width="2"/>
  <path d="m57 74 36 18-2-31Z" fill="#802736"/>`;
const cloud=`<path d="M85 48h27q12 0 12-8c0-9-16-9-16-1 0 4 7 4 7 1M94 55h45q13 0 13-8 0-7-8-7c-8 0-7 9-2 7M101 62h24" fill="none" stroke="#ffda86" stroke-width="3"/>
  <path d="m136 22 3 6 6 2-6 2-3 6-3-6-6-2 6-2Z" fill="#ffe5a4" stroke="none"/>`;
const both=(side:string)=>side+'<g transform="translate(540 0) scale(-1 1)">'+side+'</g>';

/** 尾角在后、金边朱红缎面在前。文字与图案分层，沿用游戏题字字体。 */
export function startRibbon(){
  return `<div class="battle-ribbon" role="status">
    <svg viewBox="0 0 540 106" aria-hidden="true" fill="none" stroke="#24253e" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
      ${both(ribbonSide)}
      <path fill="#c93b38" d="M57 25Q57 16 67 16Q270 -7 473 16Q483 16 483 25V71Q483 81 474 80Q270 65 66 80Q57 81 57 71Z"/>
      <path stroke="#ffd17b" stroke-width="3" d="M65 27Q65 23 71 23Q270 1 469 23Q475 23 475 27V68Q475 73 470 73Q270 58 70 73Q65 73 65 68Z"/>
      ${both(cloud)}
    </svg><strong>战斗开始</strong>
  </div>`;
}

function faceLabel(d:FaceResult,i:number){
  const face=d.face;
  const mark=FACE_LABEL[face.icon||'blank']+(face.extra?'、'+FACE_LABEL[face.extra]:'')+(face.value>1?' ×'+face.value:'');
  return esc(`第 ${i+1} 颗，${d.diceName}，${mark}${d.upgraded?'（转为暴击）':d.guaranteed?'（空面保底）':''}${d.called?'，点卯'+(face.icon||face.extra?'已到':'缺席'):''}`);
}

export function combatSelection(){
  return Array.from(document.querySelectorAll<HTMLElement>('#battle .pick-die[aria-pressed="true"]'),b=>Number(b.dataset.val));
}

export function toggleCombatDie(button:HTMLElement,quiet=false){
  const retry=document.querySelector<HTMLButtonElement>('#battle [data-act="combat-reroll"]');
  if(!retry||button.hasAttribute('disabled'))return;
  const index=button.dataset.linked??button.dataset.val;
  const selected=String(button.getAttribute('aria-pressed')!=='true');
  // 攻守双面可点任意一边，只选中同一枚实骰。
  for(const el of document.querySelectorAll('#battle .hero [data-die="'+index+'"],#battle .hero [data-linked="'+index+'"]')){
    el.setAttribute('aria-pressed',selected);
  }
  const count=combatSelection().length;
  retry.hidden=count===0;
  retry.disabled=count===0;
  const prompt=document.querySelector<HTMLElement>('#battle .pick-note');
  if(prompt)prompt.textContent=count?'已选 '+count+' 颗':'点骰重投';
  if(!quiet)play('select');
}

type Side='hero'|'foe';
type Lane='attack'|'guard'|'other';
type RollPhase='throw'|'reroll'|'choose'|'follow';
const emptyLanes=()=>({attack:[] as string[],guard:[] as string[],other:[] as string[]});
type Ranks=ReturnType<typeof emptyLanes>;

/** 每枚实骰只有一个位置和一个可选下标。双面骰的两种贡献均进入数值。 */
function rankDice(set:FaceResult[],side:Side,phase:RollPhase|'exchange',s?:CombatState){
  const ranks=emptyLanes(),enemy=side==='foe';
  const passive=enemy||phase==='exchange';
  const active=phase==='choose'&&(s?.rerollsLeft??0)>0;
  const linked:string[]=[];
  let order=0;
  set.forEach((die,i)=>{
    const pips=enemyPips(die,!enemy);
    const lane:Lane=pips.damage?'attack':pips.guard?'guard':'other';
    if(phase==='exchange'&&lane==='other'&&!die.called&&!die.fire&&!die.sealed&&die.face.icon!=='poison'&&die.face.icon!=='star'&&die.face.icon!=='seal')return;
    const changed=!passive&&s?.pending?.changed.includes(i);
    const spin=phase==='throw'||phase==='reroll'&&changed||phase==='follow'&&die.bonus;
    const moving=spin?`<span class="flight" data-order="${order}">${cube(die.die.faces,die.index,order++,enemy,die.die.color)}</span>`:'';
    const badge=die.upgraded?'暴':die.guaranteed?'保':'';
    const present=die.face.icon||die.face.extra;
    const call=die.called?`<i class="roll-call ${present?'present':'absent'}" aria-hidden="true">${present?'到':'缺'}</i>`:'';
    const content=`${moving}<span class="landed">${markedFace(die,enemy)}${badge?'<i class="roll-badge">'+badge+'</i>':''}${call}</span>`;
    const attr=`data-side="${side}" data-die="${i}" data-damage="${die.sealed?0:pips.damage}" data-guard="${die.sealed?0:pips.guard}"`;
    const label=faceLabel(die,i);
    if(!die.sealed&&pips.damage&&pips.guard){
      const attrs=`class="slot linked-guard" data-linked="${i}" title="${label} · 同一枚骰的护盾"`;
      linked.push(passive?`<span ${attrs}>${flatFace('defense')}</span>`:
        `<button type="button" ${attrs} data-act="combat-die" aria-pressed="false" aria-label="${label}，同一枚骰的护盾" ${active?'':'disabled'}>${flatFace('defense')}</button>`);
    }
    ranks[lane].push(passive
      ? `<span class="slot ${side}-die" ${attr} aria-label="${label}">${content}</span>`
      : `<button type="button" class="slot pick-die${changed&&phase==='choose'?' just-landed':''}" ${attr}
           data-act="combat-die" data-val="${i}" aria-pressed="false" aria-label="${label}" title="${label}" ${active?'':'disabled'}>
           ${content}<i class="pick-badge" aria-hidden="true"></i></button>`);
  });
  ranks.guard.push(...linked);
  return ranks;
}

type Totals={hero:{attack:number;guard:number};foe:{attack:number;guard:number}};
function board(totals:Totals,hero:Ranks,foe:Ranks,combat:boolean){
  const cells={hero,foe};
  const row=(lane:Lane,label:string)=>{
    const half=(side:Side)=>{
      const dice=cells[side][lane];
      const number=lane==='other'?'':`<strong class="lane-count" data-total="${totals[side][lane]}">${totals[side][lane]}</strong>`;
      return `<div class="duel-half ${side}" data-team="${side}" aria-label="${side==='hero'?'我方':'敌方'}${label}">
        ${number}<div class="duel-dice">${dice.join('')}</div></div>`;
    };
    return `<div class="duel-lane ${lane}" data-lane="${lane}">${half('hero')}<b class="lane-seal">${lane==='other'?'':label}</b>${half('foe')}</div>`;
  };
  const other=hero.other.length||foe.other.length;
  return `<div class="combat-board${combat?' exchanging':''}" role="group" aria-label="${combat?'攻守交手':'投骰结果'}">
    ${row('attack','攻')}${row('guard','守')}${other?row('other','其余骰子'):''}</div>`;
}

export function combatRollPanel(s:CombatState,phase:RollPhase) {
  const playing=phase==='follow';
  const hand=playing?s.report!:s.pending!;
  const pre=playing?undefined:previewCombatRoll(s);
  const totals:Totals={
    hero:{attack:pre?.power??s.report!.strike.raw,guard:pre?.playerShield??s.report!.counter.guard},
    foe:{attack:pre?.incoming??s.report!.counter.raw,guard:pre?.enemyShield??s.report!.strike.guard},
  };
  return board(totals,rankDice(pre?.hero??hand.hero,'hero',phase,s),rankDice(pre?.foe??hand.foe,'foe',phase,s),false);
}

export function combatPrompt(s:CombatState,bonus:number){
  const note=s.rerollsLeft?'点骰重投':'重投';
  let ticket='';
  if(hasBridgeTicket(s)){
    const can=canTradeTicket(s),{reduction,rerolls}=DUEL.enemyRules.crane;
    const blocked=s.rerollsLeft===DUEL.rerollCap?'重投已满':'重投会超限';
    const hint=can?`换票 · 重投 +${rerolls}，本轮不再抵消 ${reduction} 攻`:`${blocked}，过桥票仍可抵消 ${reduction} 攻`;
    ticket=`<button type="button" class="bridge-ticket" data-act="combat-ticket" aria-label="${hint}" title="${hint}" ${can?'':'disabled'}>
      ${can?'换票 · 重投 +'+rerolls:blocked}</button>`;
  }else if(s.pending?.ticketTraded)ticket='<b class="ticket-spent">已换票</b>';
  return `<div class="tries"><span role="status"><span class="pick-note">${note}</span>余 <strong>${s.rerollsLeft}</strong> 次${bonus?`<span class="reroll-gain">盾 +${bonus}</span>`:''}</span>${ticket}</div>`;
}

export function combatExchange(r:TurnReport){
  const totals:Totals={hero:{attack:r.strike.raw,guard:r.counter.guard},foe:{attack:r.counter.raw,guard:r.strike.guard}};
  // 只回放本轮实骰，保留颜色、双面、封印与追投标记。加成归入点数，不增骰。
  return board(totals,rankDice(r.hero,'hero','exchange'),rankDice(r.foe,'foe','exchange'),true);
}

/** 身位、窄屏和超大骰池都按实际空位计算，每一侧的骰子从中线向外排。 */
export function fitBoard(host:HTMLElement) {
  const board=host.querySelector<HTMLElement>('.combat-board');
  if(!board)return;
  const w=window.innerWidth,h=window.innerHeight;
  const tight=w>=460&&h<=500,portrait=w<=600&&!tight;
  const fighting=board.classList.contains('exchanging');
  const gap=portrait||tight?2:4;
  const head=document.getElementById('duel-head')!.getBoundingClientRect().bottom;
  const extras=Array.from(document.querySelectorAll<HTMLElement>('#duel-head .enemy-move,#duel-head .shield-row'));
  const headBottom=Math.max(head,...extras.map(el=>el.getBoundingClientRect().bottom));
  const top=Math.max(headBottom+6,head+(tight?6:19));
  const bar=document.querySelector<HTMLElement>('.roll-planning');
  const bottom=Math.min(h*(tight?.754:portrait?(h<760?.49:.51):fighting?.56:.713),
    bar?bar.getBoundingClientRect().top-12:h);
  const available=Math.max(78,bottom-top);
  const width=board.clientWidth;
  const seal=Math.round(Math.min(width*.1,h*(fighting?.064:.078),fighting?52:76));
  const counter=Math.ceil(Math.max(seal*.88,(width<360?22:28)));
  const padding=tight||width<355?4:width<475?6:10;
  const inner=Math.floor((width-seal)/2)-counter-padding-3;
  const extraWidth=Math.floor(width/2)-4*padding-5;
  const rows=Array.from(board.querySelectorAll<HTMLElement>('.duel-lane'),row=>
    Math.max(...Array.from(row.querySelectorAll('.duel-dice'),g=>g.childElementCount)));
  const ideal=Math.round(Math.min(width*(portrait?.113:.096),h*(fighting?.059:.081),fighting?53:76));
  const tall=(slot:number)=>{
    return rows.reduce((n,len,i)=>{
      const cols=Math.max(1,Math.floor(((i===2?extraWidth:inner)+gap)/(slot+gap)));
      const lines=Math.max(1,Math.ceil(len/cols));
      return n+Math.max(i===2?0:seal,lines*(slot+gap)-gap)+padding*2+4;
    },0)+(rows.length-1)*(gap+4);
  };
  let slot=ideal;
  // 普通骰池优先一行，放不下才换行。保持同一手的空面和有效面同样好点。
  const single=Math.floor(Math.min((inner+gap)/Math.max(1,rows[0],rows[1]),(extraWidth+gap)/Math.max(1,rows[2]||0))-gap);
  if(single>=Math.min(ideal*.72,portrait?31:40))slot=Math.min(ideal,single);
  while(slot>14&&tall(slot)>available)slot--;
  const center=Math.max(top+tall(slot)/2,Math.min(bottom-tall(slot)/2,h*(tight?.48:portrait?.351:fighting?.337:.436)));
  host.style.top=center+'px';
  board.style.cssText=`--slot:${slot}px;--gap:${gap}px;--seal:${seal}px;--count-w:${counter}px;--pad:${padding}px`;
}

type Position={x:number;y:number};
const keyOf=(el:HTMLElement)=>el.dataset.side+el.dataset.die;
function centerOf(el:HTMLElement):Position{
  const rect=el.getBoundingClientRect();
  return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
}
export function handPositions(){
  const slots=document.querySelectorAll<HTMLElement>('#duel-display [data-die]');
  return new Map(Array.from(slots,el=>[keyOf(el),centerOf(el)]));
}

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>v*v*(3-2*v);
const wave=(v:number)=>4*v*(1-v);
function showCount(el:HTMLElement,n:number){
  if(el.textContent!==String(n)){
    el.textContent=String(n);
    el.classList.add('scored');
    el.classList.toggle('tick');
  }
}

/** 每段只量一次落点。重投从原槽起飞，未选中的骰子只因补位平移。 */
export function dealMotion(host:HTMLElement,from:Map<string,Position>,phase:RollPhase){
  const w=window.innerWidth,h=window.innerHeight;
  const deal=phase==='throw';
  const slots=Array.from(host.querySelectorAll<HTMLElement>('[data-die]'));
  const read=(selector:string)=>host.querySelectorAll(selector).length;
  const counts={hero:read('.hero .flight'),foe:read('.foe .flight')};
  const links=Array.from(host.querySelectorAll<HTMLElement>('.linked-guard'),badge=>{
    const target=badge.closest<HTMLElement>('[data-team]')!.dataset.team;
    return {badge,die:slots.find(el=>el.dataset.side===target&&el.dataset.die===badge.dataset.linked)!};
  });
  const head=document.getElementById('duel-head')!.getBoundingClientRect().bottom;
  const items=slots.map(el=>{
    const end=centerOf(el),side=el.dataset.side as Side,enemy=side==='foe';
    const flight=el.querySelector<HTMLElement>('.flight');
    const cube=flight?.querySelector<HTMLElement>('.d3-cube');
    const i=Number(flight?.dataset.order||0);
    const start=(!deal&&from.get(keyOf(el)))||{
      x:w*(enemy?.738:.247),y:h*(w<=600&&h>500?.676:enemy?.578:.497),
    };
    const frac=i/Math.max(1,counts[side]-1);
    const delay=deal?(enemy?.145:.083)+.225*frac:.018+.148*frac;
    const span=deal?.571:.73;
    const size=el.offsetWidth;
    const space=Math.max(size*.42,Math.min(start.y,end.y)-head-size*.86);
    return {el,flight,cube,side,enemy,delay,span,i,size,space,dx:start.x-end.x,dy:start.y-end.y,
      damage:Number(el.dataset.damage),guard:Number(el.dataset.guard)};
  });
  const totals=Array.from(host.querySelectorAll<HTMLElement>('.lane-count'),el=>({
    el,side:el.closest<HTMLElement>('[data-team]')!.dataset.team as Side,
    kind:el.closest('.attack')?'attack' as const:'guard' as const,value:Number(el.dataset.total),
  }));
  return (p:number)=>{
    const shown:Totals={hero:{attack:0,guard:0},foe:{attack:0,guard:0}};
    const done={hero:true,foe:true};
    for(const a of items){
      const {el,flight,cube,side,enemy,dx,dy,i,size}=a;
      const t=clamp((p-a.delay)/a.span);
      const landed=!flight||t>=.91;
      if(landed){
        shown[side].attack+=a.damage;shown[side].guard+=a.guard;
      }else done[side]=false;
      if(!flight||!cube){
        if(!deal&&(dx||dy)){
          const slide=1-ease(clamp((p-.12)/.52));
          el.style.transform=slide?`translate(${dx*slide}px,${dy*slide}px)`:'';
        }
        continue;
      }
      el.classList.toggle('is-flying',!landed);
      el.classList.toggle('touching',t>.74&&t<1);
      if(landed)continue;
      const arc=clamp(t/.74),u=ease(arc),spin=1-ease(clamp(t/.935));
      const dir=(enemy?-1:1)*(i%2===0?1:-1);
      const bounce=wave(clamp((t-.74)/.21));
      const apex=Math.min(a.space,Math.min(h*(deal?.143:.122),size*(deal?2.42:1.68))*(.82+i%4*.106));
      const x=dx*(1-u)+dir*size*.38*wave(arc);
      const y=dy*(1-arc)-apex*wave(arc)-bounce*size*.26;
      const scale=1+wave(arc)*.28-(deal?.48:0)*(1-clamp(arc*3))-.1*bounce;
      flight.style.transform=`translate3d(${x}px,${y}px,0) scale(${scale})`;
      flight.style.opacity=String(deal?clamp(t*9):1);
      cube.style.transform=`rotateX(${spin*(535+i%3*90)-8}deg) rotateY(${dir*(420+i%4*60)*spin-11}deg) rotateZ(${dir*spin*100+7}deg)`;
    }
    for(const {badge,die} of links)badge.classList.toggle('hidden-link',die.classList.contains('is-flying'));
    for(const {el,side,kind,value} of totals){
      showCount(el,done[side]?value:Math.min(value,shown[side][kind]));
    }
  };
}

/** 命中轨迹始终从当前手牌的真实位置开始。翻面、窄屏换行后重新量取。 */
function spreadFire(host:HTMLElement,s:CombatState){
  const r=s.report;
  if(!r)return;
  const cell=(side:string,i:number)=>host.querySelector<HTMLElement>(`.${side} [data-die="${i}"]`);
  const origins=r.hero.flatMap((d,i)=>[d.face.icon,d.face.extra].filter(icon=>icon==='poison').map(()=>cell('hero',i)));
  for(const [i,d] of r.foe.entries()){
    if(!d.ignited)continue;
    const end=cell('foe',i)?.getBoundingClientRect();
    if(!end)continue;
    for(let n=0;n<d.ignited;n++){
      const source=origins.shift()||host.querySelector<HTMLElement>('.hero [data-die]');
      const start=source?.getBoundingClientRect();
      if(!start)continue;
      const mote=document.createElement('i');
      mote.className='fire-flight';
      mote.innerHTML=flatFace('poison');
      const parent=host.getBoundingClientRect();
      mote.style.left=start.left+start.width/2-parent.left+'px';
      mote.style.top=start.top+start.height/2-parent.top+'px';
      host.append(mote);
      const dx=end.left+end.width/2-start.left-start.width/2,dy=end.top+end.height/2-start.top-start.height/2;
      const flight=mote.animate([
        {transform:'translate(0,0) scale(.62)',opacity:0},
        {opacity:1,offset:.15},
        {transform:`translate(${dx*.5}px,${dy*.5-32-n*12}px) scale(1.25)`,opacity:1,offset:.52},
        {transform:`translate(${dx}px,${dy}px) scale(.72)`,opacity:0}
      ],{duration:410,delay:Math.min(120,i*21+n*24),easing:'ease-in-out'});
      flight.onfinish=()=>mote.remove();
    }
  }
}

export function exchangeMotion(host:HTMLElement){
  let spread=false;
  // 星、火、封等独立骰没有攻守合计栏，只播放标记和飞行轨迹。
  const rows=Array.from(host.querySelectorAll<HTMLElement>('.attack .duel-half,.guard .duel-half'),el=>{
    const hero=el.dataset.team==='hero';
    const key=el.closest('.attack')?(hero?'heroPower':'foePower'):(hero?'heroGuard':'foeGuard');
    const count=el.querySelector<HTMLElement>('.lane-count')!;
    return {count,key,dice:el.querySelector<HTMLElement>('.duel-dice')!};
  });
  return (s:CombatState,b:Beat)=>{
    if(!spread&&b.phase==='brace'){spreadFire(host,s);spread=true;}
    const frame=visibleFrame(s,b);
    if(!frame)return;
    for(const {count,key,dice} of rows){
      const left=frame[key as keyof typeof frame];
      showCount(count,left);
      // 数字逐击扣减。整侧用尽后淡化原骰，避免把装备的额外攻守摊到某颗骰子上。
      dice.classList.toggle('spent',!left&&Number(count.dataset.total)>0);
    }
  };
}
