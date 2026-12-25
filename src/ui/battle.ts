import { play as sound, playImpact } from '../presentation/audio';
import { battleGuide } from './fieldGuide';
import { BASE, DUEL, ITEM_MAP, diceByIds } from '../config';
import { G, hasKey, keyGuard, mapLocks } from '../state';
import { previewCombatRoll } from '../combat';
import { defenseDetail } from './defense';
import { recoveryOnClaim, trainingLabel, victoryRecovery } from '../progression';
import { enemyRule, signatureHint, signatureRange, signatureSchedule } from '../signature';
import { breakdownLines, choiceInfo, handNotes, retreatInfo } from './battleInfo';
import { styleStatus } from './buildAdvice';
import { conditionLabel, effectLabel } from '../technique';
import { nextDice } from '../schools';
import { hitName } from '../render/duelEffects';
import { battleSequence, currentHit, beatAt, paintBattle, visibleFrame, type Beat, type BattlePlay } from '../render/battle';
export type { BattlePlay } from '../render/battle';
import { Playback } from '../presentation/playback';
import { heldWeapon } from '../art/held';
import { weaponStrike } from '../art/weapons';
import { imageRevision } from '../art/images';
import { $, actionPrice, artImg, esc, life, wornStyle } from './shared';
import { clashAt } from '../render/clash';
import {
  combatRollPanel, combatExchange, combatPrompt, dealMotion, exchangeMotion, fitBoard,
  handPositions, startRibbon,
} from './combatRoll';
import { flatFace, markedFace, settled, shortMotion } from './dice';
import type { CombatState, DiceDef, Impact, TurnReport } from '../types';

const playback=new Playback();
const briefKey='mistfall-battle-brief';
let brief=false;
try{brief=localStorage.getItem(briefKey)==='on';}catch{}
export function toggleBrief(button:HTMLElement){
  brief=!brief;
  try{localStorage.setItem(briefKey,brief?'on':'off');}catch{}
  button.setAttribute('aria-pressed',String(brief));
  button.textContent=brief?'简播 · 开':'简播 · 关';
}
let current:CombatState|null=null;
let frameRequest=0;
export function battlePlaying(){return playback.playing;}
export function skipBattle(){playback.skip();}
export function leaveBattle(){
  current=null;playback.cancel();
  flight=exchange=undefined;origins.clear();
  if(frameRequest)window.cancelAnimationFrame(frameRequest);
  frameRequest=0;
}
function pips(value:number,spent:number,total:number) {
  let markers='';
  if(total>0 && total<=12) {
    for(let i=0;i<total;i++)markers+=`<i class="${i<value?'':'used'}"></i>`;
  }
  return `<span class="guard-icon">${flatFace('defense')}</span><strong>盾 ${value}</strong><span class="guard-segments">${markers}</span>${spent?`<span>已挡 ${spent}</span>`:''}`;
}
function fighter(label:string,dice:number,hp:number,max:number,guard:number,spent:number,enemy=false) {
  return `<div class="fighter ${enemy?'foe':'ally'}">
    <div class="fighter-title"><b>${esc(label)}</b><small>${enemy?'敌方':'我方'} · ${dice} 骰</small></div>
    <div class="fighter-health">${artImg('hud/heart')}<b>${hp}/${max}</b><span class="hp-gauge"><i style="width:${life(hp,max)}%"></i></span></div>
    <div class="shield-row ${guard||spent?'':'no-guard'}">${pips(guard,spent,guard+spent)}</div>
  </div>`;
}
function practiceTag(s:CombatState,pre:ReturnType<typeof previewCombatRoll>) {
  if(!s.enemyTechnique)return '';
  const effect=pre?.enemyTechnique?.detail;
  const short=effect?.replaceAll('护盾 +','盾+').replaceAll('伤害 +','攻+').replace('空面重投','重投');
  return '招式 · '+s.enemyTechnique.name+(short?' '+short:'');
}

function header(s:CombatState,b:Beat){
  const choosing=b.phase==='invoke'||b.phase==='throw'||b.phase==='choose'||b.phase==='reroll';
  const r=G.run,v=visibleFrame(s,b),t=choosing?undefined:s.report;
  const turn=t?.turn||s.turn;
  const pre=b.phase==='choose'?previewCombatRoll(s):undefined;
  const key=b.phase==='choose'&&turn===1&&!s.dummy&&r.board[r.cur]&&mapLocks.find(l=>keyGuard(l.id)===r.board[r.cur]&&!hasKey(l.id));
  const carrier=key?'持有'+ITEM_MAP[key.id].name:'';
  const rule=choosing?enemyRule(s):undefined;
  const special=t?t.signature:signatureHint(s,pre);
  const art=pre&&(!rule||pre.enemyTechnique)?practiceTag(s,pre):'';
  const note=[special,carrier,art].filter(Boolean).join(' · ');
  const preview=rule&&pre?`<button type="button" class="enemy-move enemy-rule" data-act="combat-info"
      title="${esc(rule.detail)}" aria-controls="duel-details">
      <b>${esc(rule.name)}</b> ${esc(note||'查看应对')}<span aria-hidden="true"> ›</span></button>`:
    note?`<span class="enemy-move">${esc(note)}</span>`:'';
  const en=b.phase==='follow'&&t?t.before.energy:s.energy;
  const risk=pre&&r.mana<=0?`<span class="duel-risk">${retreatInfo(s).risk}</span>`:'';
  return `${fighter('小剑仙',t?.hero.length??s.pending?.hero.length??s.dice.length,v?.heroHp??r.hp,r.maxHp,v?.heroGuard||0,v?.heroSpent||0)}
    <div class="duel-center"><b>${s.dummy?'切磋':s.isBoss?'关主':s.isGhost?'旅人':'斗法'} · 第 ${turn} 回合</b>
      <div>${artImg('hud/spirit')}${r.mana}/${r.maxMana}${en?' · 蓄能 '+en+'/5':''}${risk}</div>
    </div>
    ${fighter(s.enemyName,t?.foe.length??s.pending?.foe.length??s.enemyDice.length,v?.foeHp??s.enemyHp,s.enemyMaxHp,v?.foeGuard||0,v?.foeSpent||0,true)}
    ${s.over?'':preview}`;
}
function hitResult(a:Impact) {
  if(!a.acted||!a.raw)return '';
  if(a.starsLost)return `挡 ${a.absorbed} · 耗星 ${a.starsLost}${a.spared?' · 免伤 '+a.spared:''}`;
  if(a.absorbed===a.raw)return `全挡 ${a.absorbed}`;
  return (a.absorbed?`挡 ${a.absorbed} · `:'')+`失血 ${a.loss}`;
}
function guardLine(a:Impact) {
  const result=hitResult(a);
  if(!result)return a.guard?`起盾 ${a.guard}`:'';
  if(!a.guard)return '无盾 · '+result;
  return `起盾 ${a.guard} · ${result}${a.remaining?' · 余 '+a.remaining:''}`;
}
function teamSummary(r:TurnReport,enemy=false) {
  const attack=enemy?r.counter:r.strike,defense=enemy?r.strike:r.counter;
  const set=enemy?r.foe:r.hero;
  const title=enemy?'敌方':'我方';
  const name=attack.acted?`攻 ${attack.raw}`:'未反击';
  const guarded=guardLine(defense);
  const shown=set.filter(o=>o.face.icon||o.face.color||o.bonus||o.sealed||o.called);
  return `<div class="turn-side ${enemy?'right':''}"><header><b>${title} · ${name}</b>
   ${guarded?`<span class="defend-result">${flatFace('defense')}${guarded}</span>`:''}</header>
   <div class="turn-dice ${shown.length>12?'many':''}">${shown.map(o=>markedFace(o,enemy)).join('')||'<small>空面</small>'}
    ${shown.length&&set.length>shown.length?`<small>空 ×${set.length-shown.length}</small>`:''}</div></div>`;
}
function reportLine(r:TurnReport){
  const cues=[r.enemyTechnique?'敌方 · '+esc(r.enemyTechnique.name+' '+r.enemyTechnique.detail):'',r.signature?esc(r.signature)+(r.counter.acted?'':' · 未出手'):'',r.heal?'回气血 '+r.heal:'',r.burst?'蓄能爆发 +'+r.burst:'',...r.triggered.map(t=>esc(t.name)+(t.detail?' '+esc(t.detail):'')),...(r.effects||[]).map(t=>esc(t.name)+' '+esc(t.detail))].filter(Boolean).join(' · ');
  return `<div class="turn-summary">${teamSummary(r)}${teamSummary(r,true)}</div>
    ${r.breakdown?breakdownLines(r.breakdown,r.strike.raw,r.counter.guard):''}
    ${cues?`<div class="turn-effects">${cues}</div>`:''}`;
}
function display(s:CombatState,b:Beat){
  const r=s.report;
  if(b.phase==='ready')return startRibbon();
  if(b.phase==='invoke')return '';
  if(b.phase==='throw'||b.phase==='choose'||b.phase==='reroll'||b.phase==='follow')return combatRollPanel(s,b.phase);
  if(!r)return '';
  if(b.phase==='settled')return `<div class="outcome ${s.victory?'win':'lose'}" role="status">
    <strong>${s.dummy?(s.victory?'练功桩认输':'再练几招'):(s.victory?'斗法获胜':'力竭倒下')}</strong>
    ${s.dummy&&s.rewardIds.length?`<small class="dummy-prize">获得 ${esc(ITEM_MAP[s.rewardIds[0]].name)} · 倒下会丢失</small>`:''}
    ${!s.dummy&&s.victory&&recoveryOnClaim()?`<small>收拾战利品时，调息恢复 ${recoveryOnClaim()} 点气血</small>`:''}
  </div>`;
  return combatExchange(r);
}
function caption(s:CombatState,b:Beat) {
  const r=s.report!;
  switch(b.phase){
    case 'follow':return '追投 · '+r.hero.filter(d=>d.bonus).length+' 枚';
    case 'invoke':return s.opening?.divine?'降神 · '+s.opening.divine:s.opening?.fire?'点燃敌骰':'封印';
    case 'stars':return '得星 +'+r.gainedStars;
    case 'depart':return '退神 · '+r.exited;
    case 'brace':{
      const sealed=r.foe.filter(d=>d.sealed).length;
      return [sealed&&'封骰 '+sealed,r.burst&&'蓄能爆发 +'+r.burst].filter(Boolean).join(' · ');
    }
    case 'strike':
    case 'counter':{
      const incoming=b.phase==='counter',hit=currentHit(r,b),a=incoming?r.counter:hit.impact;
      const weapon=heldWeapon();
      const who=incoming?(r.signature||'敌方反击'):hit.kind!=='normal'?hitName[hit.kind]:weapon?weaponStrike[weapon]:'我方出剑';
      const step=clashAt(a,b.p);
      const result=[step.blocked&&'格挡 '+step.blocked,step.stars&&'耗星 '+step.stars,step.lost&&'失血 '+step.lost].filter(Boolean).join(' · ');
      return `${who} ${a.raw}${result?' · '+result:''}`;
    }
    case 'release':{
      const rule=enemyRule(s);
      const result=rule&&r.effects?.filter(e=>e.name===rule.name).at(-1);
      return [result&&rule.name+' · '+result.detail,r.rerollGain&&'重投 +'+r.rerollGain].filter(Boolean).join(' · ');
    }
    default:return '';
  }
}
function battleCosts(s:CombatState) {
  if(s.dummy)return '<p>家中切磋，落败或退出都可再战。</p>';
  const fee=retreatInfo(s);
  return `<p><b>战斗</b> · ${fee.risk||actionPrice(BASE.manaCostCombat)}。胜后调息 +${victoryRecovery()} 气血。</p>
    <p><b>重投</b> · 余 ${s.rerollsLeft} 次，最多持有 ${DUEL.rerollCap} 次。多颗一起投只用 1 次。本场跨回合保留，结束后清空。</p>
    <p id="duel-retreat-cost"><b>退回上一格</b> · ${fee.cost}。${fee.detail}</p>`;
}
function detail(s:CombatState) {
  const pre=previewCombatRoll(s);
  const art=s.enemyTechnique;
  const rule=enemyRule(s);
  const pool=(dice:DiceDef[],enemy:boolean)=>{
    const list=new Map<DiceDef,number>();
    for(const d of dice)list.set(d,(list.get(d)||0)+1);
    return [...list].map(([d,n])=>`<div class="pool-row"><span>${esc(d.name)}${n>1?' ×'+n:''}</span>
      <div>${d.faces.map(face=>settled(face,enemy,d.color)).join('')}</div></div>`).join('');
  };
  return `<details class="battle-log" id="duel-details"><summary>骰池与战报</summary><section>
    ${rule?`<h4>${esc(s.enemyName)} · ${esc(rule.name)}</h4>
       <p>${esc(rule.detail)}</p>${pre?`<p><strong>本轮来袭 ${pre.incoming} · 敌盾 ${pre.enemyShield}</strong>　${esc(signatureHint(s,pre))}</p>`:''}`:''}
    ${pre?`<h4>本轮预估 · 未计随机追投</h4>
       ${breakdownLines(pre.breakdown,pre.power,pre.playerShield)}
       <p>${handNotes(s,pre).join(' · ')}</p>
       ${pre.enemyTechnique?`<p>敌方 · ${esc(pre.enemyTechnique.name+' '+pre.enemyTechnique.detail)}</p>`:''}
       ${pre.effects.map(e=>`<p>${esc(e.name)} · ${esc(e.detail)}</p>`).join('')}`:''}
    ${s.report?'<h4>'+(s.over?'末轮':'上轮')+'结算</h4>'+reportLine(s.report):''}
    ${s.over?'':battleCosts(s)}
    ${defenseDetail(s.guardLog)}
    ${s.styles?.length?`<h4>我方流派</h4>${s.styles.map(a=>`<p><b>${wornStyle(a)}</b><br><strong>${styleStatus(a,s)}</strong><br>${esc(a.def.desc)}</p>`).join('')}`:''}
    <h4>我方骰池${s.over?' · 末轮':s.divine?' · 降神':''}</h4>
    ${G.save.upgrades.rare?`<p>修行 · ${trainingLabel()}</p>`:''}
    ${pool(s.over?s.report.hero.filter(d=>!d.bonus).map(d=>d.die):nextDice(s),false)}
    ${s.techniqueNames.length?`<p>器灵 · ${s.techniqueNames.map(esc).join('、')}</p>`:''}
    ${art?`<h4>敌方招式 · ${esc(art.name)}</h4>
      <p>${esc(conditionLabel(art.condition))} → ${esc(art.effects.map(effectLabel).join('，'))}${art.combatRerolls||art.rerollShield?`。空面自动重投，剩 ${s.enemyRerollsLeft} 次${art.rerollShield?'，重投当轮加 '+art.rerollShield+' 盾':''}`:''}</p>`:''}
    <h4>敌方骰池 · 等级 ${s.tier}</h4>
    ${s.ghostGear?.length?`<p>旅人装备 · ${s.ghostGear.map(id=>esc(ITEM_MAP[id]?.name)).join('、')}</p>`:''}
    ${pool(s.enemyDice,true)}
    ${s.signature?`<h4>${esc(s.signature.name)} · 骰面攻击 ${signatureRange(s)}</h4>
      <p>${esc(signatureSchedule(s))} 封印只对骰子生效，额外攻击可以格挡。先击倒就不会被反击。</p>
      ${pool(s.signature.dice,true)}
      ${s.signature.halfHp?'<h4>伏身骰池</h4>'+pool(diceByIds(s.signature.halfHp.diceIds),true):''}`:''}
    ${s.lines.length?`<h4>战斗记录</h4>${s.lines.map(l=>`<p>${esc(l)}</p>`).join('')}`:''}
  </section></details>`;
}
function actions(s:CombatState) {
  if(s.over)return `<button class="btn ${s.victory?'primary':'danger'} major" data-act="combat-close">${s.dummy?'回修行':s.victory?'收拾战利品':'查看结果'}</button>`;
  return `${s.rerollsLeft?'<button class="btn reroll-btn" data-act="combat-reroll" hidden disabled>重投</button>':''}
    <button class="btn primary major" data-act="combat-roll">战斗</button>`;
}
function retreatButton(s:CombatState){
  if(s.dummy)return '<button class="btn danger retreat" data-act="combat-flee">退出切磋</button>';
  const fee=retreatInfo(s);
  return `<button type="button" class="btn danger retreat" data-act="combat-flee" aria-describedby="duel-retreat-cost" title="${fee.detail}">
  <span>
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 5 3 11l6 6M4 11h9a8 8 0 0 1 8 8"/>
  </svg>撤退${fee.fatal?' · 危险':''}</span><small>${fee.tag}</small></button>${fee.confirm}`;
}

function paint(b:Beat) {
  const canvas=$('duel') as HTMLCanvasElement;
  if(!current||!canvas)return;
  paintBattle(canvas,current,b,heldWeapon());
  const status=header(current,b);
  if(status!==lastHeader){$('duel-head').innerHTML=status;lastHeader=status;}
  const line=caption(current,b);
  if(line!==lastCaption){$('duel-caption').textContent=line;lastCaption=line;}
  const phase=b.phase,host=$('duel-display');
  const resize=width!==window.innerWidth||height!==window.innerHeight;
  if(phase!==lastPhase||resize){
    const exchanging=phase==='brace'||phase==='strike'||phase==='counter'||phase==='release'||phase==='stars'||phase==='depart';
    $('battle').dataset.phase=phase;
    if(phase!==lastPhase&&!(exchanging&&exchange)){
      if(phase==='throw')origins.clear();
      host.style.top='';
      host.innerHTML=display(current,b);
    }
    width=window.innerWidth;height=window.innerHeight;
    fitBoard(host);
    flight=phase==='throw'||phase==='reroll'||phase==='follow'?dealMotion(host,origins,phase):undefined;
    exchange=exchanging?exchangeMotion(host):undefined;
    lastPhase=phase;
  }
  flight?.(b.p);
  exchange?.(current,b);
}
let flight:ReturnType<typeof dealMotion>|undefined,exchange:ReturnType<typeof exchangeMotion>|undefined;
let origins:ReturnType<typeof handPositions>=new Map();
let width=0,height=0;
let lastPhase='',lastCaption='',lastHeader='';
export function presentBattle(s:CombatState,play?:BattlePlay) {
  const previous=play==='reroll'||play==='resolve'?handPositions():new Map();
  leaveBattle();current=s;
  origins=previous;
  lastPhase=lastCaption=lastHeader='';
  const choice=!play&&!s.over?previewCombatRoll(s):undefined;
  $('modal-root').innerHTML=`<div id="battle" class="battle" role="dialog" aria-label="斗法">
    <canvas id="duel" aria-hidden="true"></canvas>
    <div id="duel-head"></div><div id="duel-display"></div>
    <div id="duel-caption" role="status"></div>
    ${!play?`<div class="battle-tools">${detail(s)}${choice&&!shortMotion()?`<button class="brief-toggle" data-act="combat-brief" aria-pressed="${brief}" title="缩短普通回合，保留首轮、强招、伏身、木桩发力和末手结算">简播 · ${brief?'开':'关'}</button>`:''}</div>`:''}
    <div class="duel-actions">${choice?`<div class="roll-planning">${choiceInfo(s,choice)}${combatPrompt(s,choice.extraShield)}</div>`:''}${play?'<button class="btn skip" data-act="combat-skip">跳过演出</button>':actions(s)}</div>
    ${choice?retreatButton(s):''}</div>`;
  if(play) {
    // 跳过整段演出直接停在新一手，不确认出手、不再次抽骰。
    const seq=battleSequence(s,play,brief);
    const duration=seq.reduce((n,b)=>n+b[1],0);
    const end=()=>{if(current===s)presentBattle(s);};
    if(shortMotion()){
      // 减少动态效果时也保留一次静止的开战横幅，跳过翻滚和攻防动画。
      if(play==='deal')playback.run(700,()=>paint({phase:'ready',p:.5,time:0}),end);
      else end();
      return;
    }
    const cued=new Set<string>();
    const cue=(label:string,key:'guard'|'impact'|'land'|'settle'|'cast-red')=>{if(!cued.has(label)){cued.add(label);sound(key);}};
    playback.run(duration,t=>{
      const beat=beatAt(seq,t),report=s.report;
      if(beat.phase==='ready'&&!cued.has('ready')){cued.add('ready');sound('gate');}
      if(beat.phase==='throw'||beat.phase==='follow'||beat.phase==='reroll'){
        // 先听到两边起手，落地声跟着靠近中线和外侧的骰子分开。
        if(beat.phase==='throw'&&beat.p>=.145)cue('enemy-toss','cast-red');
        if(beat.p>=.51)cue(beat.phase+'first','land');
        if(beat.p>=.76)cue(beat.phase+'last','settle');
      }
      if(beat.phase==='invoke'&&beat.p>=.24)cue('invoke','cast-red');
      if(beat.phase==='stars'&&beat.p>=.3)cue('gain-star','settle');
      if(beat.phase==='brace'&&(report.strike.guard||report.counter.guard))cue('raise','guard');
      if(beat.phase==='strike'||beat.phase==='counter'){
        const {accent}=clashAt(currentHit(report,beat)?.impact||report.counter,beat.p);
        if(accent&&accent.age<accent.hold+60){
          const label=beat.phase+'-'+(beat.index||0)+'-'+accent.point;
          if(!cued.has(label)){cued.add(label);playImpact(accent.kind,accent.power);}
        }
      }
      paint(beat);
    },end);
  }else{
    if(s.over)sound(s.victory?'won':'lost');
    const resting:Beat={phase:s.pending?'choose':'settled',p:1,time:0};
    paint(resting);
    if(choice&&!s.dummy)battleGuide(s);
    // 首帧素材可能仍在解码，静止时只在加载或尺寸改变时重画。
    let revision=imageRevision(),w=window.innerWidth,h=window.innerHeight;
    const check=()=>{
      if(!current||!$('duel'))return;
      if(revision!==imageRevision()||w!==window.innerWidth||h!==window.innerHeight){
        revision=imageRevision();w=window.innerWidth;h=window.innerHeight;
        paint(resting);
      }
      frameRequest=requestAnimationFrame(check);
    };
    frameRequest=requestAnimationFrame(check);
  }
}
