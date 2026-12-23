/**
 * 在项目根目录执行 node reports/taoyuan/斗法体验评测-1e06f15/proposal.mjs
 * 输出 CSV 至控制台。默认按文档样本量运行，传入 0.1 可做十分之一抽样。
 * 只在本进程模拟玩家结算与敌人排期。没有模拟选择界面、动画播放、地图资源和省灵。
 * 随机源沿用评测脚本。追骰数改变后，后续随机序列可能错位。
 */
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const vite=createRequire(resolve('package.json')).resolve('vite');
const {createServer}=await import(pathToFileURL(vite).href);
const scale=Number(process.argv[2]||1);
assert.ok(scale>0 && scale<=1);
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
globalThis.trial={};
const plugin={
  name:'proposal',enforce:'pre',
  transform(code,id){
    const swap=(src,dst)=>{
      assert.ok(code.includes(src),'版本不符，请核对 '+src);
      code=code.replace(src,dst);
    };
    if(id.endsWith('/src/schools.ts')){
      swap('if(!avatar||!s.divineTurns)return s.dice;',`
        if(globalThis.trial.combo && rank(s,'combo')?.pieces===4 && ((s.dice.length>=4&&(s.turn-2)%3===0)||s.turn===2))
          return s.dice.concat(DICE_MAP.ty_combo_atk1);
        if(!avatar||!s.divineTurns)return s.dice;`);
      swap('let faces=hero.filter(gold).length,used=0;',`
        const current=hero.filter(gold).length;
        let faces=current+(s.gold||0),used=0;`);
      swap('if(used)effects.push',`
        if(globalThis.trial.combo && combo.pieces>=2)s.gold=Number(!used && current===1);
        if(used)effects.push`);
      swap('const count=rollContext(hero).icon.crit||0;',`
        let count=rollContext(hero).icon.crit||0;
        if(globalThis.trial.crit && crit.pieces===4 && s.prevMiss>=(s.dice.length>=4?1:2)){
          const die=hero.find(d=>icons(d.face).includes('attack'));
          if(die){
            die.face={...die.face,[die.face.icon==='attack'?'icon':'extra']:'crit'};
            count++;
          }
        }
        s.prevMiss=count?0:(s.prevMiss||0)+1;`);
      swap('if(n) {',`
        if(n && globalThis.trial.crit && crit.pieces>=2){
          const miss=hero.find(d=>d.bonus==='crit'&&!d.face.icon&&!d.face.extra);
          if(miss)miss.face={icon:'critUp',color:'storm'};
        }
        if(n) {`);
      swap('power+=(icon.critUp||0)*(icon.crit||0);',`
        const opts=globalThis.trial;
        const add=(icon.critUp||0)*(icon.crit||0);
        power+=opts.crit?Math.min(8,add):add;
        s.gift=0;
        if(opts.combo && rank(s,'combo')?.pieces>=3 && hero.filter(r=>r.bonus==='combo').length>=2)s.gift++;
        if(opts.crit && rank(s,'crit')?.pieces>=3 && icon.crit>=2)s.gift+=2;`);
      swap('if(ward&&guard>0){',`
        s.converted=0;
        if(ward && guard>0 && !s.wardUsed){
          if(s.limitedWard)s.wardUsed=true;`);
      swap('power+=n;','power+=n; s.converted=n;');
      swap('if(!counter || !x.acted || !x.raw || x.hpAfter<=0)return;',`
        if(!counter || !x.acted || !x.raw || x.hpAfter<=0 || s.counterUsed)return;
        if(globalThis.trial.share && s.converted){
          // 只改本次蓄劲计算的局部参数，不改真实受击和余血。
          const budget=Math.max(0,globalThis.trial.share-s.converted);
          x={...x,absorbed:0,loss:Math.min(budget,x.raw)};
          if(!x.loss)return;
        }
        if(s.limitedCounter)s.counterUsed=true;`);
      return code;
    }
    if(id.endsWith('/src/combat.ts')){
      swap('const tech=resolveTechniques(arts,hero);',`
        const P=globalThis.trial;
        const pieces=id=>s.styles.find(a=>a.def.id===id)?.pieces||0;
        const divine=P.divine && hero.some(d=>d.divine) && pieces('avatar')>=3;
        const tech=resolveTechniques(arts,divine?hero.concat({face:{icon:'star'}}):hero);
        const fixed=divine && pieces('avatar')===4 ? Math.min(2,Math.floor(s.dice.length/2)):0;
        const reserve=P.shield?Math.max(0,tech.shield-1):0;
        // 只用于比较暂停营业的固定伤害分配，不纳入推荐版。
        const seal=P.seal && pieces('seal')>=2 && hero.some(d=>icons(d.face).includes('seal'));
        if(seal && tech.fired.some(t=>t.name==='暂停营业'))tech.damage-=P.seal;`);
      swap('shieldIcons+tech.shield,effects);',`shieldIcons+tech.shield-reserve,effects);
        augmented.guard+=reserve+fixed+(s.gift||0);
        augmented.power+=fixed+(P.seal||0)*Number(!!seal && foe.some(d=>d.sealed));`);
      return code;
    }
  }
};
const server=await createServer({configFile:false,cacheDir:resolve(tmpdir(),'ssb-variant-cache-'+process.pid),
  appType:'custom',logLevel:'error',plugins:[plugin],server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const old=Math.random;
function seed(n) {
  Math.random=()=>{n=n+0x6d2b79f5|0;let x=Math.imul(n^(n>>>15),1|n);x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296;};
}
try {
 const load=n=>server.ssrLoadModule('/src/'+n+'.ts');
 const {G,makeItem,startingHp}=await load('state');
 const {STYLES,ENEMY_MAP,DICE_MAP,TECHNIQUE_MAP,activeMap}=await load('config');
 const {instantiateBoard}=await load('board');
 const {prepareCombatRoll,startCombat,rerollCombat,rollTurn}=await load('combat');
 const {stages}=await load('render/battle');
 assert.equal(activeMap().id,'taoyuan');
 seed(5000);
 const r=instantiateBoard(0), slots=['weapon','armor','shoes','trinket'];
 const styles=STYLES.map(s=>s.id);
 const pure=x=>Array(4).fill(x);
 const original=styles.map(x=>pure(x));
 const mixed=styles.map(x=>[x,x,'ward','counter']);
 const profiles=styles.flatMap((x,i)=>{const y=styles[(i+3)%8];return [pure(x),[x,y,x,y]]});
 const ids=['ty_foe_a19','ty_foe_b21','ty_foe_c22','ty_guard_whistle','ty_guard_roll'];
 const bosses=ids.map(k=>structuredClone(ENEMY_MAP[k]));
 const prep=['ty_art_star_drum','ty_enemy_claw','ty_enemy_wall','ty_enemy_veil','ty_enemy_bash'].map(k=>DICE_MAP[k]);
 const cloud=['art_counter','art_combo','art_crit','art_ward'];
 const inner=['art_poison','art_avatar','art_fortune','art_seal'];
 const p90=vs=>vs.sort((a,b)=>a-b)[Math.ceil(vs.length*.9)-1].toFixed(2);
 const pct=(a,b)=>(100*a/b).toFixed(2);
 console.log('组别,敌人,装备,心法,入场血,武器阶,样本,胜率%,平均回合,演出P90秒,简播估算P90秒,伏身次数,伏身后扑击实际出手,神临场数,神临中替班触发率%');
 function test(label,id,gears,opts={},cfg={},n=2000){
   globalThis.trial=opts;
   const d=structuredClone(bosses[id]),g=d.ring+1;
   if(opts.boss&&id===1){
     d.diceIds=['ty_art_storm_drum','ty_art_storm_bash','ty_enemy_wall','ty_enemy_shell'];
     d.signature.period=2;
   }
   if(opts.boss&&id===2){
     d.diceIds=['ty_art_star_drum','ty_enemy_drum','ty_enemy_claw','ty_enemy_wall','ty_enemy_veil','ty_enemy_drum'];
     d.signature.at=3;
   }
   ENEMY_MAP[d.id]=d;
   Object.assign(G.save.upgrades,{health:cfg.newbie?0:g===3?2:1,rare:cfg.newbie?0:g===1?1:2});
   r.maxHp=startingHp();
   const hp=r.maxHp-(cfg.injury||0),weapon=cfg.weapon||g;
   let win=0,t=0,m=0,signal=0,attacked=0,div=0,df=0,dr=0;
   const full=[],short=[];
   for(const [i,gear] of gears.entries()){
     r.equipped=Object.fromEntries(gear.map((style,k)=>[slots[k],makeItem('ty_'+style+'_'+slots[k]+(k===0?weapon:g))]));
     for(let j=0;j<Math.ceil(n*scale);j++){
       const a=cfg.arts??[cloud[j%4],inner[(j>>2)%4]].slice(0,d.ring);
       r.techniques=G.save.unlockedTechniques=a;
       G.save.upgrades.technique=a.length;
       const index=cfg.profile??(gears.length===8?i*2:i);
       seed(((gears.length===1 && cfg.profile==null?389441:64327+Math.imul(index+1,73856093))+Math.imul(j+1,19349663))>>>0);
       r.hp=hp;
       const s=startCombat({refId:d.id,ring:d.ring,kind:id<3?'gate':'enemy'});
       const single=x=>opts.single&&gear.filter(k=>k===x).length===1&&!gear.slice(0,2).includes(x);
       s.limitedWard=single('ward');s.limitedCounter=single('counter');
       const normal=s.enemyDice;
       let warn=0,ms=1080,fast=1080,seen=false;
       while(!s.over&&s.turn<=80){
         if(opts.boss&&id===2){
           if(!warn&&s.enemyHp<=16){
             warn=s.turn;signal++;
             s.signature.at=warn+1;s.signature.period=2;
           }
           s.enemyDice=warn===s.turn?prep:normal;
         }
         prepareCombatRoll(s);
         const blanks=s.pending.hero.flatMap((d,k)=>d.face.icon||d.face.extra?[]:[k]);
         if(blanks.length&&s.rerollsLeft)rerollCombat(s,blanks);
         const report=rollTurn(s);
         if(warn && report.turn===warn+1 && report.counter.acted)attacked++;
         if(report.hero.some(d=>d.divine)){
           if(!seen)div++;
           seen=true;dr++;
           if(report.triggered.some(e=>e.name==='神仙替班'))df++;
         }
         const big=report.turn===1||report.signature||report.turn===warn;
         ms+=1040*report.rerolls;
         fast+=(big?1040:560)*report.rerolls;
         for(const [phase,len] of stages(report)){
           ms+=len;
           fast+=big || (s.over&&phase!=='throw')?len:({throw:730,brace:220,release:160}[phase]??len);
         }
         t++;
       }
       if(!s.over)throw Error('超过80回合');
       full.push(ms/1000);short.push(fast/1000);
       m++;if(s.victory)win++;
     }
   }
   const preset=gears===original?'八系原配':gears===mixed?'八系换鞋饰':gears===profiles?'16组':gears[0].map(k=>STYLES.find(x=>x.id===k).name).join('+');
   console.log([label,d.name,preset,cfg.arts?(cfg.arts.map(k=>TECHNIQUE_MAP[k].name).join('+')||'空槽'):(g===1?'空槽':'轮换'),hp,weapon,m,pct(win,m),(t/m).toFixed(2),p90(full),p90(short),signal,attacked,div,dr?pct(df,dr):''].join(','));
 }
 // 对照先拆单项，再合并。每一行重新取相同的一批起始种子。
 const gearRule={single:true,shield:true,share:4,combo:true,crit:true,divine:true};
 const joint={...gearRule,boss:true};
 for(const id of [0,1,2]){
   for(const [name,opts] of [['现版',{}],['只改关主',{boss:true}],['只改装备与心法',gearRule],['合并',joint]]){
     test(name,id,profiles,opts,{},320);
     if(name==='合并'||name==='现版')test(name+'缺血',id,profiles,opts,{injury:6},320);
   }
   for(const [name,opts] of [['现版',{}],['合并',joint]]){
     test(name,id,original,opts,{arts:[]},384);
     test(name,id,mixed,opts,{arts:[]},384);
   }
   test('只限鞋饰一次',id,mixed,{single:true},{arts:[]},384);
 }
 for(const id of [3,4]){
   test('现版',id,profiles,{}, {},320);
   test('合并',id,profiles,joint,{},320);
 }
 for(const gear of [pure('ward'),pure('counter'),['counter','counter','ward','counter'],['counter','ward','ward','counter'],['ward','counter','ward','counter']]){
   for(const [name,opts] of [['现版',{}],['仅鞋饰和心法盾',{single:true,shield:true}],['再限合计4',gearRule],['合并',joint]]){
     test(name,2,[gear],opts,{arts:['art_ward'],injury:6});
   }
 }
 for(const x of ['combo','crit','avatar']){
   for(const i of [0,1,2,3]){
     const cfg={arts:i===0?[]:i===1?(x==='avatar'?[]:['art_'+x]):['art_'+x,x==='avatar'?'art_fortune':'art_avatar'],weapon:i+1};
     const id=Math.min(2,i);
     for(const [name,opts] of [['现版',{}],['只改装备与心法',gearRule],['合并',joint]]){
       test(name,id,[pure(x)],opts,cfg);
     }
   }
 }
 for(const [name,opts] of [['现版',{}],['合并',joint]]){
   for(const gear of [pure('combo'),['combo','combo','ward','combo'],['combo','combo','combo','counter'],['combo','combo','ward','counter']]){
     test(name,0,[gear],opts,{arts:[],newbie:true},3000);
   }
   test(name,2,[pure('avatar')],opts,{arts:['art_avatar'],injury:6});
 }
 // 控制流专项不改敌人，独立观察装备补伤。
 for(const arts of [[],['art_seal']]){
   for(const seal of [0,1,2]){
      test('控制补'+seal,2,[pure('seal')],{seal},{arts,injury:6});
      test('控制补'+seal,1,[pure('seal')],{seal},{arts});
   }
 }
 // 白虎对固定配装的影响。组内同种子，避免把配装调整算进关主变化。
 for(const i of [7,8,14]){
   for(const [name,opts] of [['现版',{}],['只改关主',{boss:true}],['只改装备与心法',gearRule],['合并',joint]]){
     test(name,2,[profiles[i]],opts,{profile:i});
   }
 }
}finally{Math.random=old;await server.close()}
