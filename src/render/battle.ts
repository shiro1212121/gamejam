import { clashAt, clashDuration } from './clash';
import { isWarningTurn, signatureTurn } from '../signature';
import type { CombatState, TurnReport } from '../types';
import { type Ctx, cover, jade, ink, paper, red } from '../art/images';
import { art, portrait } from '../art/resolve';
import type { ArtKey } from '../art/refs';
import type { Weapon } from '../art/weapons';
import { weaponEffect, weaponMotion } from './weaponMotion';
import { drawActor, petals } from './actor';
import { impactBurst, impactField, impactText, reaction } from './impact';
import { disk, label, pill } from './primitives';

export type Phase='ready'|'throw'|'reroll'|'choose'|'follow'|'brace'|'strike'|'venom'|'counter'|'release'|'settled';
export interface Beat {phase:Phase; p:number; time:number}
export type BattlePlay='deal'|'reroll'|'resolve';

/** 结算播放的是上一手，随后开骰是新一手。分开判定，避免预警轮被一起加速。 */
export function battleSequence(s:CombatState,play:BattlePlay,brief:boolean):[Phase,number][]{
  const seq:[Phase,number][]=[];
  if(play==='deal')seq.push(['ready',1080]);
  if(play==='resolve'){
    const r=s.report!;
    const shorten=brief&&!s.over&&r.turn>1&&!r.signature&&!isWarningTurn(s,r.turn);
    for(const [phase,ms] of stages(r)){
      if(phase==='throw')continue;
      seq.push([phase,shorten&&phase==='brace'?220:shorten&&phase==='release'?160:ms]);
    }
  }
  if(s.pending){
    const shorten=brief&&s.turn>1&&signatureTurn(s)!==s.turn&&!isWarningTurn(s);
    seq.push(play==='reroll'?['reroll',shorten?560:1040]:['throw',shorten?730:1430]);
  }
  return seq;
}
export function stages(r:TurnReport):[Phase,number][]{
  const seq:[Phase,number][]=[['throw',1430]];
  const bonus=r.hero.filter(x=>x.bonus).length;
  if(bonus)seq.push(['follow',940+Math.min(7,bonus-1)*45]);
  seq.push(['brace',640]);
  if(r.strike.raw>0)seq.push(['strike',clashDuration(r.strike)]);
  if(r.venom?.loss)seq.push(['venom',570]);
  if(r.counter.acted&&r.counter.raw>0)seq.push(['counter',clashDuration(r.counter)]);
  seq.push(['release',410]);return seq;
}
export function beatAt(seq:[Phase,number][],time:number):Beat {
  let t=time;
  for(const [phase,duration] of seq){if(t<duration)return {phase,p:t/duration,time};t-=duration;}
  return {phase:'settled',p:1,time};
}
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>x*x*(3-2*x);
export function visibleFrame(s:CombatState,b:Beat) {
  const r=s.report;
  if(!r||b.phase==='ready'||b.phase==='settled'||b.phase==='choose'||b.phase==='reroll'||(b.phase==='throw'&&s.pending))return null;
  const i=['throw','follow','brace','strike','venom','counter','release'].indexOf(b.phase);
  const a=i<3?0:i===3?b.p:1;
  const c=i<5?0:i===5?b.p:1;
  const poisoned=i>4 || (i===4&&b.p>=.35);
  const strike=clashAt(r.strike,a),counter=clashAt(r.counter,c);
  return {
    heroHp:i<2?r.before.hero:r.counter.hpBefore-counter.lost,
    foeHp:poisoned?r.after.foe:r.strike.hpBefore-strike.lost,
    heroGuard:i<2?0:r.counter.guard-counter.blocked,
    foeGuard:i<2?0:r.strike.guard-strike.blocked,
    heroSpent:counter.blocked,foeSpent:strike.blocked,
    heroPower:strike.remaining,foePower:counter.remaining,
  };
}

/** 盾先在防守者一侧完整成形。命中时碎光朝外飞，透盾后才显示失血。 */
function arc(ctx:Ctx,x:number,y:number,r:number,dir:number,p:number,flash:number) {
  ctx.save();ctx.translate(x,y);ctx.scale(dir,1);
  const size=Math.max(.01,p)*r;
  const g=ctx.createLinearGradient(0,0,r,0);
  g.addColorStop(0,'rgba(81,209,174,0)');g.addColorStop(1,`rgba(109,246,219,${.37+.46*flash})`);
  ctx.beginPath();ctx.arc(0,0,size,-1.04,1.04);ctx.closePath();ctx.fillStyle=g;ctx.fill();
  const paths:[number,string,number][]=[[1,'#184952',.083],[1,'#80f0cc',.056],[.985,'#fffee7',.022],[.875,'#bdfff4',.014]];
  for(const [scale,c,width] of paths) {
    ctx.beginPath();ctx.arc(0,0,size*scale,-1.04,1.04);
    ctx.lineCap='round';ctx.lineWidth=Math.max(1.3,r*width);ctx.strokeStyle=c;ctx.stroke();
  }
  for(let i=-1;i<=1;i++)disk(ctx,Math.cos(i*.66)*size,Math.sin(i*.66)*size,size*.042,'#fffac3','#27755d');
  ctx.restore();
}
/** 按红骰的实际图标识别当前击。单剑一道，双剑两点各一道，封掉的骰面完全跳过。 */
function enemySwing(r:TurnReport,point:number){
  for(const die of r.foe){
    if(die.sealed)continue;
    for(const icon of [die.face.icon,die.face.extra]){
      if(icon==='attack'&&--point===0)return 0;
      if(icon==='crit'){
        if(point<=2)return point;
        point-=2;
      }
    }
  }
  return 0;
}
function slash(ctx:Ctx,x:number,y:number,h:number,stage:number,flash:number,blocked:boolean){
  if(flash>=1)return;
  ctx.save();
  ctx.translate(x,y);
  // 爪痕的弧尖紧贴盾面；未挡住的亮边跨过身体。
  const scale=h*(stage?.34:.258);
  ctx.scale(scale,scale);
  ctx.rotate(stage===2?-.57:stage===1?.6:.41);
  const draw=(angle:number,alpha:number)=>{
    ctx.save();ctx.rotate(angle);
    ctx.globalAlpha=alpha*(1-flash*flash);
    ctx.beginPath();ctx.moveTo(.74,-1);
    ctx.quadraticCurveTo(blocked?-.47:-.94,-.27,blocked?.31:-.47,1);
    ctx.quadraticCurveTo(blocked?-.14:-.62,-.15,.74,-1);
    ctx.fillStyle=blocked?'#8bf7e3':stage?'#ff632f':'#ffb854';ctx.fill();
    ctx.strokeStyle='#fffbd2';ctx.lineWidth=.044;ctx.stroke();
    ctx.restore();
  };
  if(stage===2)draw(1.17,.58);
  draw(0,1);
  ctx.restore();
}

function floater(ctx:Ctx,x:number,y:number,txt:string,color:string,fs:number,p:number) {
  const w=fs*Math.max(3,txt.length*.9+1.3),h=fs*1.84;
  const top=y-fs*(.35+Math.min(1,p*3)*.64);
  ctx.save();ctx.globalAlpha=clamp((1-p)*6);
  pill(ctx,x,top,w,h,color,ink,1.8);label(ctx,txt,x,top,fs,paper,w-10);ctx.restore();
}

export function paintBattle(canvas:HTMLCanvasElement,s:CombatState,beat:Beat,weapon?:Weapon) {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const ctx=canvas.getContext('2d')!,d=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  }
  ctx.setTransform(d,0,0,d,0,0);
  const {phase}=beat,r=s.report,now=beat.time/1000;
  const live=phase==='strike'||phase==='counter';
  const intoHero=phase==='counter',hit=live&&r?(intoHero?r.counter:r.strike):null;
  const touch=hit?clashAt(hit,beat.p):null;
  const p=touch?.pose??beat.p,contact=touch?.contact??.42;
  const impact=touch?Math.sin(Math.PI*touch.flash):0;
  const swing=intoHero&&touch?.used?enemySwing(r,touch.used):0;
  const recoil=impact*(swing?.046:.028);
  const at=hit?.absorbed?.36:.42;
  const press=live?smooth(clamp((p-.07)/(at-.07)))*(1-smooth(clamp((p-.66)/.34)))*(intoHero?1-recoil:1):0;
  const hop=live?Math.sin(Math.PI*clamp(p/.38))*h*.096+Math.sin(Math.PI*clamp((p-.73)/.27))*h*.038:0;
  // 短屏停帧给回合总结留出位置，战斗演出期间的接触点不变。
  const tight=w<=600&&h<=680&&phase==='settled';
  const y=tight?h*.79:w<=600?h*.773:h*.757;
  const heroH=tight?Math.min(w*.36,h*.2):w<=600?Math.min(w*.405,h*.24):Math.min(w*.288,h*.51);
  const foeH=tight?Math.min(w*.3,h*.19):w<=600?Math.min(w*.31,h*.21):Math.min(w*.24,h*.426);
  const fs=Math.max(15,Math.min(25,w*.0178));
  const dir=intoHero?-1:1, accent=touch?.accent;
  const fx=reaction(accent,dir,intoHero?heroH:foeH);
  // 正式斗法中擂台铺在背景层，交手的纸偶从攻守栏前方掠过。独立画布仍可完整导出。
  if(canvas.id==='duel'){
    ctx.clearRect(0,0,w,h);
    canvas.parentElement?.style.setProperty('--shake',fx.dx||fx.dy?`translate(${fx.dx}px,${fx.dy}px)`:'');
  }else cover(ctx,'scenes/court',w,h);
  ctx.save();
  ctx.translate(fx.dx,fx.dy);
  const img=portrait(s.foeId);
  const path=img&&img!==art('cast/tiger')?img:'';
  // 两侧分别起盾，即便这一回合没有对应来袭或未消耗完。
  const display=visibleFrame(s,beat);
  const cast=phase==='throw'||phase==='reroll'||phase==='follow';
  const guarding=!!hit?.guard&&!touch?.lost&&p<.67;
  const heroGuarding=phase==='brace'&&!!r?.counter.guard || intoHero&&guarding;
  const foeGuarding=phase==='brace'&&!!r?.strike.guard || phase==='strike'&&guarding;
  const shieldReach=(hero:boolean)=>Math.min(hero?heroH*.41:foeH*.52,w*.126);
  const edge=(hero:boolean,blocked:boolean)=>blocked
    ?(hero?heroH:foeH)*.085+shieldReach(hero):(hero?heroH:foeH)*.26;
  // 部分格挡时先停在盾面，扣完盾再推进到第二个接触点。
  const pierces=!!hit?.absorbed&&!!hit.loss;
  const reach=(hero:boolean)=>edge(hero,!!hit?.absorbed)-
    (pierces?smooth(clamp((p-.5)/.10))*(edge(hero,true)-edge(hero,false)):0);
  // 两边都给发梢、尾巴和受击后的后仰留出边距。
  const home=Math.max(w*.176,heroH*(weapon?.59:.526));
  const foeHome=Math.min(w*.814,w-foeH*.77);
  const line=y-(intoHero||weapon==='sword'?heroH:foeH)*.45;
  const aim={x:foeHome-reach(false),y:line,at,finish:contact};
  const hurt=intoHero&&!!hit?.loss&&p>=contact&&p<.91;
  const origin=intoHero?home:foeHome;
  const point=origin-dir*edge(intoHero,!!touch?.block);
  if(accent)impactField(ctx,accent,w,h,point,line);
  const motion=weapon&&weaponMotion(weapon,{...beat,p},home,heroH,aim,heroGuarding||!!(phase==='release'&&display?.heroGuard),hurt);
  if(motion&&phase==='strike'){
    motion.x-=recoil*heroH;
    motion.lean-=recoil*.86;
  }
  // 默认剑尖与持械动作都贴合实际碰撞点，宽屏上不会隔空命中。
  const lunge=aim.x-home-heroH*.547;
  const left=intoHero?Math.max(heroH*(weapon?.53:.43),home-heroH*fx.shove)
    :motion?.x??(home+press*lunge-recoil*heroH);
  const approach=foeHome-home-reach(true)-foeH*(path?.38:.522);
  const right=intoHero?foeHome-press*approach:Math.min(foeHome+foeH*fx.shove,w-foeH*.67);
  let girl:ArtKey=cast?'cast/g1':heroGuarding?'cast/g4':'cast/girl';
  const toss=phase==='throw'?Math.sin(Math.PI*clamp((p-.09)/.48)):0;
  let tiger:ArtKey=toss>.24?(path?'cast/t3':'cast/t1'):foeGuarding?'cast/t2':'cast/tiger';
  if(live&&!intoHero)girl=p<.25||p>.83?'cast/g2':'cast/g3';
  if(intoHero)tiger='cast/t3';
  if(phase==='venom'&&p>.35)tiger='cast/t4';
  if((phase==='strike'&&touch?.lost&&(p<.84||!hit.hpAfter))||((phase==='settled'||phase==='release')&&s.victory))tiger='cast/t4';
  const heroDown=phase==='settled'&&s.over&&!s.victory;
  const foeDown=(phase==='release'||phase==='settled')&&s.victory;
  const drawHero=()=>drawActor(ctx,{scene:'battle',key:girl,weapon,action:motion?.action,x:left,y,
    height:heroH*(!weapon&&girl==='cast/g3'?.86:1),
    squash:intoHero?fx.squash:0,white:intoHero&&fx.white,
    lift:intoHero?heroH*fx.lift:motion?.lift??(live?hop:0),
    lean:heroDown?-.26:intoHero?-fx.shove*.95:(motion?.lean??press*.136)});
  const drawFoe=()=>drawActor(ctx,{scene:'battle',key:tiger,x:right,y,height:foeH,path,
    squash:intoHero?0:fx.squash,white:!intoHero&&fx.white,
    lift:intoHero?hop+foeH*recoil*.68:foeH*(toss*.063+fx.lift),
    lean:path&&foeDown?.45:intoHero?(path?-press*.13:0)+recoil*(swing===2?-1.45:1):fx.shove*.96-toss*.095,opacity:foeDown?.76:1});
  if(intoHero){drawHero();drawFoe();}else{drawFoe();drawHero();}
  if(weapon&&motion&&phase==='strike')weaponEffect(ctx,weapon,motion,y,heroH,aim,p);
  const guardAlpha = phase==='brace'?smooth(clamp(p*3)):phase==='release'?1-p:1;
  for(const defender of ['hero','foe'] as const) {
    if(!r||!display)continue;
    const hero=defender==='hero', x=hero?left:right, sign=hero?1:-1;
    const H=hero?heroH:foeH;
    const guard=hero?r.counter:r.strike;
    const active=(hero?heroGuarding:foeGuarding)||(phase==='release'&&(hero?display.heroGuard:display.foeGuard)>0);
    const directed=hit&&hero===intoHero;
    const leftOver=hero?display.heroGuard:display.foeGuard;
    const radius=shieldReach(hero);
    const flash=directed&&touch?.block?1-touch.flash:0;
    if(active && guard.guard){
      const grow=phase==='brace'?smooth(clamp(p*2.45)):1;
      ctx.save();
      if(phase==='release')ctx.globalAlpha=guardAlpha;
      if(directed&&!leftOver)ctx.globalAlpha=flash;
      arc(ctx,x+sign*H*.085,y-H*.4,radius,sign,grow,flash);ctx.restore();
    }
    const labelX=w>h?Math.max(fs*2.9,Math.min(w-fs*2.9,x-sign*w*.059)):x+sign*w*.052;
    const labelY=w>h?Math.max(y-H*.96,h*.29):y-H*.955;
    if(guard.guard&&phase==='brace') {
      floater(ctx,labelX,labelY,`起盾 +${guard.guard}`,jade,fs,p);
    }
    if(phase==='release'&&leftOver) {
      floater(ctx,x+sign*w*.16,y-H*.73,`余盾 ${leftOver} 消散`,jade,fs*.87,p);
    }
    if(directed&&touch&&accent) {
      if(hero)slash(ctx,point,line,H,swing,touch.flash,touch.block);
      else if(!touch.block&&(!weapon||weapon==='sword')){
        // 连段的中间几点保留交替剑痕与跳字，只有关键一击才整身闪白。
        ctx.save();ctx.translate(point+H*.12,line);
        ctx.scale(touch.used%2?1:-1,1);
        slash(ctx,0,0,H,0,touch.flash,false);ctx.restore();
      }
      impactBurst(ctx,accent,point,line,H,dir);
      // 横屏人物会被推向外侧，数字留在头顶内侧。竖屏让出上方的骰盘。
      const textX=origin-dir*H*(w>h?(hero?.205:.13):.03);
      const textY=w>h?Math.max(y-H*1.08,h*.29+fs*1.46):y-H*1.1;
      impactText(ctx,accent,textX,textY,dir,fs,touch.block?touch.blocked:touch.lost);
    }
    if(phase==='release'&&guard.guard&&guardAlpha>0) {
      ctx.save();ctx.globalAlpha=guardAlpha;
      for(let i=0;i<4;i++)disk(ctx,x+sign*H*(.3+.09*i),y-H*(.3+p*.35+i*.09),3,'#c3fff0');
      ctx.restore();
    }
  }
  if(phase==='venom' && r?.venom) {
    ctx.save();
    for(let i=0;i<9;i++){
      const a=2*Math.PI*(i/9+p*.19);
      ctx.globalAlpha=Math.sin(Math.PI*p)*.9;
      disk(ctx,right+Math.cos(a)*foeH*.29,y-foeH*(p*.65+.19+Math.sin(a)*.2),3+i%4,'#5d4667');
    }
    ctx.restore();
    if(p>.35)floater(ctx,right-foeH*.24,y-foeH*.7,`蚀 −${r.venom.loss}`,'#513061',fs,(p-.35)/.65);
  }
  if(phase==='brace'&&r?.heal)floater(ctx,left-heroH*.2,y-heroH*.6,`+${r.heal}`,jade,fs,p);
  if(phase==='settled'&&s.victory)petals(ctx,w,h,now,22);
  ctx.restore();
}
