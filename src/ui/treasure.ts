import { floorArt } from '../art/resolve';
import { curTile } from '../board';
import { ITEM_MAP } from '../config';
import type { ChestRoll } from '../chestRoll';
import { chestTiers } from '../data/chestRules';
import { cancelToss, play, tossSound } from '../presentation/audio';
import { gatherPoseActive } from '../render';
import { ease } from '../render/gatherer';
import { screen, view } from '../render/projection';
import { drawTreasure } from '../render/treasure';
import { G } from '../state';
import type { RollDieView } from '../types';
import { rewardRows, showRewards, type SearchFinds } from './loot';
import { chooseDice, hitLabel } from './reroll';

interface DiceArt {
  cube:(d:RollDieView,i:number)=>string;
  face:(d:RollDieView)=>string;
}

/** 低级箱沿用大地图镜头，中高级箱推近。三种箱子共用一次性结算和重骰流程。 */
export function treasureRoll(host:HTMLElement,session:ChestRoll,reduced:boolean,
  collect:()=>SearchFinds,done:()=>void,art:DiceArt){
  const tile=curTile(),floor=floorArt(G.run.mapId,tile),local=session.tier==='low';
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d')!;
  const stage=document.createElement('div');
  stage.className='roll-stage';
  canvas.setAttribute('aria-hidden','true');
  host.replaceChildren(canvas,stage);
  host.classList.add('gathering');
  host.classList.toggle('local-gather',local);
  gatherPoseActive(true);

  const start=performance.now();
  let phase:'rolling'|'choosing'|'revealing'|'done'='rolling';
  let raf=0,guard=0,tossAt=0,settleAt=0,resultAt=0,shown=false;
  let rewards:ReturnType<typeof rewardRows>=[],light=0;
  const end=reduced?510:local?1150:1410;

  function toss(retry=false){
    phase='rolling';
    host.classList.remove('choosing');
    stage.hidden=true;
    const dice=session.views.map(art.cube);
    const delay=(dice.length-1)*37;
    stage.style.setProperty('--count',String(dice.length));
    stage.style.setProperty('--wait',590+delay+'ms');
    stage.innerHTML=`<div class="roll-name">${chestTiers[session.tier].name} · ${retry?'全部重骰':'投 '+dice.length+' 颗'}</div>
      <div class="roll-dice">${dice.join('')}</div>
      <div class="roll-total" id="roll-total">${hitLabel(session)}</div><small>点击跳过</small>`;
    tossAt=performance.now()+(reduced||retry?0:local?355:465);
    settleAt=tossAt+(reduced?175:845+delay);
    // 页面不可见时 RAF 可能被暂停。超时也只到下一阶段，绝不替玩家确认。
    guard=window.setTimeout(land,settleAt-performance.now()+280);
  }
  function land(){
    if(phase!=='rolling')return;
    window.clearTimeout(guard);
    cancelToss(true);
    if(!session.remaining){reveal();return;}
    phase='choosing';
    stage.hidden=true;
    host.classList.add('choosing');
    const panel=chooseDice(session,art.face,retry=>{
      if(phase!=='choosing')return;
      if(retry)toss(true);
      else reveal();
    });
    host.append(panel);
    panel.tabIndex=-1;
    panel.focus({preventScroll:true});
  }
  function reveal(){
    if(phase==='revealing'||phase==='done')return;
    phase='revealing';
    host.classList.remove('choosing');
    resultAt=performance.now();
    rewards=rewardRows(collect());
    // 装备优先，避免一件金色补给把白装箱的光球染成金色。
    light=rewards.find(r=>ITEM_MAP[r.id].kind==='equipment')?.level??rewards[0]?.level??1;
    guard=window.setTimeout(finish,end+320);
  }
  function present(){
    if(shown)return;
    shown=true;
    host.classList.add('revealing');
    play('open');
    showRewards(rewards);
  }
  function finish(){
    if(phase!=='revealing')return;
    phase='done';
    cancelAnimationFrame(raf);window.clearTimeout(guard);
    present();
    gatherPoseActive(false);
    done();
  }
  function tick(){
    if(phase==='done')return;
    const now=performance.now(),ms=now-start;
    if(phase==='rolling'){
      if(now>=tossAt&&stage.hidden){
        stage.hidden=false;
        if(now<settleAt)tossSound();
      }
      if(now>=settleAt)land();
    }
    const after=phase==='revealing'?now-resultAt:-1;
    const level=after>=0?light:0;
    if(after>=(reduced?0:476))present();
    if(after>=end){finish();return;}
    const exit=reduced?0:ease(end-150,end,after);
    if(exit)host.classList.add('leaving');

    const w=host.clientWidth,h=host.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      c.setTransform(dpr,0,0,dpr,0,0);
      c.imageSmoothingQuality='high';
    }
    const p=screen(tile);
    drawTreasure(c,w,h,{
      ms:reduced?700:ms,sinceResult:reduced&&level?804:after,
      origin:{x:p.x,y:p.y+22*view.scale},floor,local,level,exit,
    });
    raf=requestAnimationFrame(tick);
  }
  toss();
  tick();
  return ()=>{
    if(phase==='rolling')land();
    if(phase==='revealing')finish();
  };
}
