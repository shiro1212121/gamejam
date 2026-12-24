/** 一次性设计试算。只在 Vite 独立进程中临时替换玩家骰面和效果，不会写入游戏或存档。
 * 从仓库根目录运行。各分组说明见同目录的平衡试算与建议.md。 */
import {createServer} from 'vite';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const mode=process.argv[2]||'verify', n=Number(process.argv[3]||4096);
assert.ok(Number.isSafeInteger(n)&&n>0&&n%16===0);
const out=name=>new URL(name,import.meta.url);
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
const original=Math.random;
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};

// 相同对手、回合、样本号在每一套构筑下使用相同基础骰序列。
// 独立骰流避免玩家的追投、神骰和重投改变下一轮敌人的手气。
function mix(x){
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}
function stream(seed){
  return ()=>{
    seed=(seed+0x6d2b79f5)|0;
    let v=Math.imul(seed^(seed>>>15),1|seed);
    v^=v+Math.imul(v^(v>>>7),61|v);
    return ((v^(v>>>14))>>>0)/4294967296;
  };
}
function shared(seed,count){
  const hero=stream(mix(seed^0xd1572ed3)),foe=stream(mix(seed^0x44b8451d));
  Math.random=()=>count-->0?hero():foe();
}
try{
  const {DICE_MAP,DICE_DEFS,ITEMS,BASE,STYLES,ITEM_MAP,ENEMY_MAP,TECHNIQUE_MAP,activeMap}=await load('config');
  const {G,makeItem,startingHp,activeTechniques}=await load('state');
  const {instantiateBoard,combatDicePool}=await load('board');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn,previewCombatRoll}=await load('combat');
  const {nextDice}=await load('schools');
  const {qualityId,registerChestQualities}=await load('data/chestRules');
  const {recoveryOnClaim,victoryRecovery}=await load('progression');
  assert.equal(BASE.manaCostCombat,0);
  Math.random=stream(1331);
  const run=instantiateBoard(0), u=G.save.upgrades;
  run.bag=[];
  const bosses=['ty_foe_a19','ty_foe_b21','ty_foe_c22'];
  const elites=['ty_guard_bell','ty_guard_whistle','ty_guard_roll'];
  const regular=bosses.map((_,r)=>activeMap().tiles.filter(t=>t.kind==='enemy'&&ENEMY_MAP[t.refId].ring===r&&!ENEMY_MAP[t.refId].elite)
    .map(t=>[t.refId,...t.enemyVariants||[]]));
  for(const pools of regular)assert.deepEqual(pools.map(a=>a.length).sort(),[2,3]);
  const slots=['weapon','armor','shoes','trinket'];
  const cloud=['art_counter','art_combo','art_crit','art_ward'];
  const deep=['art_poison','art_avatar','art_fortune','art_seal'];
  const rows=[], t0=Date.now();
  let battles=0,turns=0;
  const rings=['桃溪','云桥','灵台'];
  const quant=(a,q)=>a.sort((a,b)=>a-b)[Math.ceil(a.length*q)-1]??0;
  const label=a=>a.map(x=>TECHNIQUE_MAP[x].name).join('＋');
  const getArts=(r,pick,style,i)=>pick==='route'?[[],[cloud[i%4]],[cloud[i%4],deep[(i>>2)%4]]][r]:
    pick==='own'?[style.techniqueId]:pick||[];
  const seed0=mode==='probe'?0x839bcd12:mode==='verify'?0xc2508750:mode==='route'?0x5717ca1d:mode==='quality'?0x4ddbb206:mode==='match'?0xa35b207b:mode==='bridge'?0xe3ac2214:mode==='spirit'?0x1e71c8a1:mode==='endgame'?0x3e799cd4:mode==='ceiling'?0xf4bb25b6:mode==='swap'?0xab6747ac:mode==='event'?0x503ce2ff:mode==='extra'?0x468d3f92:0xadef36ac;
  const targetPairs={
    combo:['art_combo','art_avatar'],crit:['art_combo','art_avatar'],
    ward:['art_counter','art_ward'],counter:['art_counter','art_ward'],
    poison:['art_poison','art_avatar'],seal:['art_avatar','art_seal'],
    fortune:['art_avatar','art_fortune'],avatar:['art_avatar','art_fortune']
  };
  // 只用当前公开的点数和六面分布。未出的追投按界面的保底预览，不查看乱数。
  // 一轮最多一批，先补空。无空面时看能否用单骰扭转这次交锋。
  // C、O 只用于纯控制。基础投掷没有追投或变面，重投后依据已知的封印数设置测试上限。
  // 每次读取预览前同步，手动选择策略和实际出手读取同一数值，不探查敌方随机数。
  function syncSeals(s){
    if(!/[CO]/.test(mods))return;
    const marks=s.pending.hero.reduce((n,d)=>n+Number(d.face.icon==='seal')+Number(d.face.extra==='seal'),0);
    TECHNIQUE_MAP.probe_seal.effects[0].terms[0].value=1+Number(marks>=(mods.includes('C')?2:3));
  }
  function decide(s,blank){
    const roll=s.pending;
    function value(p){
      const hit=Math.max(0,p.power-p.enemyShield)+p.poison;
      if(hit>=s.enemyHp)return s.enemyHp+9;
      const cost=Math.max(0,p.incoming-p.playerShield);
      return hit-cost-(cost>=run.hp?12:0);
    }
    syncSeals(s);
    let best=value(previewCombatRoll(s));
    if(best>=s.enemyHp)return [];
    if(blank.length)return blank;
    best+=0.75;
    let target=[];
    for(let i=0;i<roll.hero.length;i++){
      const die=roll.hero[i].die;
      const hero=roll.hero.slice();
      const pending={...roll,hero,rerolls:roll.rerolls+1};
      const proxy={...s,pending};
      let score=0;
      for(const [index,face] of die.faces.entries()){
        hero[i]={...roll.hero[i],index,face};
        syncSeals(proxy);
        score+=value(previewCombatRoll(proxy));
      }
      score/=die.faces.length;
      if(score>best){best=score;target=[i];}
    }
    return target;
  }
  function measure(style,r,test,opt={}){
    const grade=opt.grade??r+1, quality=opt.quality??1, pieces=opt.pieces??4;
    u.health=opt.health??[1,1,2][r];
    u.rare=opt.rare??[1,2,2][r];
    u.recovery=opt.recovery??r+1;
    run.maxHp=startingHp();
    const start=run.maxHp-(opt.injury??(opt.chain?0:6));
    run.equipped=Object.fromEntries(slots.slice(0,pieces).map((slot,k)=>{
      const base=opt.gear?.[k]||`ty_${style.id}_${slot}${grade}`;
      const id=quality>1?qualityId(base,quality):base;
      assert.ok(ITEM_MAP[id],id);
      return [slot,makeItem(id)];
    }));
    const dice=combatDicePool().length;
    const enemy=opt.enemy??bosses[r];
    const residue=[],winLoss=[],winRounds=[];
    let wins=0, rounds=0,wrounds=0, clean=0, hp=0, lost=0, raw=0,guard=0,absorb=0,
      rerolls=0, effects=0, fired=0, first=0, sig=0, gated=0, entered=0, fails=0, initial=0, empty=0;
    for(let i=0;i<n;i++){
      const root=mix(seed0^Math.imul(i+1,0x9e3779b1)^Math.imul(r+1,0x158eb4ad));
      const chosen=[...getArts(r,opt.arts,style,i)];
      if(mods.includes('M'))chosen.push('probe_guard');
      if(/[PGLFJKVE]/.test(mods))chosen.push('probe_avatar');
      if((mods.includes('B')||mods.includes('T')||/[NCO]/.test(mods))&&!chosen.includes('art_seal'))chosen.push('probe_seal');
      assert.ok(chosen.length<=3);
      G.save.unlockedTechniques=run.techniques=chosen;
      u.technique=chosen.length;
      if(i<16)assert.equal(activeTechniques().length,chosen.length);
      run.hp=start;
      run.mana=20;
      const pick=pool=>pool[Math.floor(stream(mix(root^0x9764389a^pool.length))()*pool.length)];
      const line=opt.chain?[...regular[r].map(pick),elites[r],bosses[r]]:[enemy];
      let round=0,loss=0,proc=0,won=false;
      for(const [j,id] of line.entries()){
        if(j===line.length-1){gated++;entered+=run.hp;}
        const def=ENEMY_MAP[id];
        assert.equal(def.ring,r);
        const tile={refId:id,ring:r,kind:def.boss?'gate':'enemy'};
        const base=mix(root^Math.imul(j+1,0x74dcb303));
        shared(mix(base^1),dice);
        const s=startCombat(tile);
        if(mods.includes('I'))s.stars=1;
        if(mods.includes('W')&&pieces>=2){
          const a=s.styles.find(v=>v.def.id==='avatar');
          a.limit=Math.max(2,a.limit);
        }
        battles++;
        if(i<16){
          assert.equal(s.dice.length,dice);
          assert.equal(s.pending.hero.length,dice);
          assert.equal(s.enemyTechnique?.id,def.techniqueId||undefined);
          assert.equal(s.techniqueNames.length,chosen.length);
        }
        if(!i&&!j)initial=s.rerollsLeft;
        while(!s.over){
          if(s.turn>80)throw Error(`超时 ${test} ${style.id} ${id}`);
          const seed=mix(base^s.turn);
          if(!s.pending){
            shared(seed,nextDice(s).length);
            prepareCombatRoll(s);
          }
          if(/[PGLFJKVE]/.test(mods)){
            const art=TECHNIQUE_MAP.probe_avatar;
            const D=!!s.divineTurns;
            const three=D&&mods.includes('P')&&s.dice.length===3&&s.styles.some(v=>v.def.id==='avatar'&&v.pieces>=4);
            const partial=D&&pieces>=2&&pieces<4;
            const basic=partial&&(mods.includes('V')||mods.includes('E'));
            const gate=mods.includes('F')||mods.includes('J')?1:3-(s.stars||0);
            art.condition=three||basic?{kind:'always'}:{kind:'icon',icon:'star',cmp:'>=',n:D?99:gate};
            const potency=mods.includes('A')&&s.dice.length>=3?2:1;
            const shield=three?1:basic?potency*Number(mods.includes('V')):mods.includes('G')?2:mods.includes('L')?3:mods.includes('K')?2:mods.includes('F')?1:0;
            const attack=basic?potency:three||mods.includes('J')||mods.includes('K')?1:0;
            art.effects=[{type:'shield',terms:[{kind:'const',op:'+',value:shield}]},
                         {type:'damage',terms:[{kind:'const',op:'+',value:attack}]}];
          }
          const indices=[];
          s.pending.hero.forEach(({face},k)=>{if(!face.icon&&!face.extra)indices.push(k);});
          Math.random=stream(mix(seed^0x385b76ad));
          if(s.rerollsLeft>0&&opt.policy!=='none'){
            const chosen=opt.policy==='read'?decide(s,indices):indices;
            if(chosen.length)assert.ok(rerollCombat(s,chosen));
          }
          Math.random=stream(mix(seed^0xa0a5b2d1));
          syncSeals(s);
          const a=rollTurn(s);
          const b=a.breakdown;
          turns++;round++;
          loss+=a.counter.loss;
          raw+=a.strike.raw;guard+=a.counter.guard;absorb+=a.counter.absorbed;
          rerolls+=a.rerolls;
          if(a.signature&&a.counter.acted)sig++;
          if(!a.strike.loss&&!a.venom?.loss)empty++;
          const delta=style.id==='combo'?b.comboChases:style.id==='crit'?b.critChases:
            style.id==='ward'?b.converted:style.id==='poison'?a.venom?.loss:
            style.id==='seal'?a.foe.filter(d=>d.sealed).length:
            style.id==='avatar'?Number(a.hero.some(d=>d.divine)):
            b.attack.find(x=>x.name===(style.id==='fortune'?'运势':'还击'))?.value;
          if(delta){proc+=delta;if(s.turn===1)first++;}
        }
        won=s.victory;
        if(!won)break;
        if(j<line.length-1)run.hp+=recoveryOnClaim();
      }
      if(won){
        wins++;wrounds+=round;winRounds.push(round);
        winLoss.push(loss);hp+=run.hp;
        if(!loss)clean++;
      }else fails++;
      if(proc>0)fired++;
      residue.push(run.hp);
      lost+=loss;rounds+=round;effects+=proc;
    }
    const avg=(x,y=n)=>y?+(x/y).toFixed(5):0;
    const pct=x=>avg(x*100);
    assert.equal(wins+fails,n);
    const row={
      test,region:rings[r],enemy:opt.chain?'常规×2＋精英＋关主':ENEMY_MAP[enemy].name,
      style:style.name,id:style.id,grade,quality,pieces,dice,hp:start,practice:u.rare,recovery:opt.chain?victoryRecovery():0,
      arts:opt.arts==='route'?['无','云桥四选一','两区各一门'][r]:label(getArts(r,opt.arts,style,0))||'无',
      policy:opt.policy||'blank',n,wins,win:pct(wins),perfect:pct(clean),reach:pct(gated),entry:avg(entered,gated),
      meanHP:avg(hp),p10HP:quant(residue,0.1),loss:avg(lost),winLoss:avg(winLoss.reduce((a,b)=>a+b,0),wins),
      p90Loss:quant(winLoss,0.9),rounds:avg(rounds),winTurns:avg(wrounds,wins),p90Turns:quant(winRounds,0.9),
      damage:avg(raw,rounds),guard:avg(guard,rounds),blocked:avg(absorb,rounds),zeroDamage:avg(100*empty,rounds),
      initial:opt.arts==='route'&&r===2?'4~5':initial,rerolls:avg(rerolls),special:avg(effects),activated:pct(fired),
      firstRound:opt.chain?'':pct(first),signatures:avg(sig)
    };
    rows.push(row);
    return row;
  }
  // 同一字母在一次试验中表示一次改面。均在原件上测试，不加骰。
  // H 攻变攻盾，D 盾变盾攻，S 盾变双盾，U 攻变双攻。
  // X、Y 将本门图标加到单攻、单盾上。Q、R 将单独的本门图标补成攻或盾的复合面。
  // I 每场开局自带一星。M 出本门图标时 +1 盾。B/T 从暂停营业移出 1/2 攻交给武器。
  const copy=JSON.parse(JSON.stringify(DICE_DEFS));
  const own={combo:'attack',crit:'crit',poison:'poison',seal:'seal',fortune:'star',avatar:'star'};
  let mods='';
  function candidate(style,grade,spec,updateBox=false,restore=true){
    if(restore)for(const d of copy)DICE_MAP[d.id].faces=d.faces;
    mods=spec;
    const icon=own[style.id];
    const w=DICE_MAP[`ty_${style.id}_atk${grade}`];
    const a=DICE_MAP[`ty_${style.id}_def${grade}`];
    // 使用游戏现有的图标条件求值器模拟装备效果。独立 id 不会增加门派件数、挤占原心法或影响敌人。
    const trigger=(name,type,value)=>({id:name,name,condition:{kind:'icon',icon,cmp:'>=',n:1},
      effects:[{type,terms:[{kind:'const',op:'+',value}]}]});
    TECHNIQUE_MAP.probe_avatar=trigger('probe_avatar','shield',0);
    TECHNIQUE_MAP.probe_guard=trigger('probe_guard','shield',1);
    TECHNIQUE_MAP.probe_seal=trigger('probe_seal','damage',spec.includes('T')?2:1);
    if(spec.includes('N'))TECHNIQUE_MAP.probe_seal.effects[0].terms=[{kind:'icon',icon:'seal',op:'+'}];
    const edit=(die,from,extra)=>{
      const at=die.faces.findIndex(f=>f.icon===from&&!f.extra);
      if(at<0)throw Error(`${die.id} 没有可改的 ${from} ${spec}`);
      die.faces=die.faces.map((f,i)=>i===at?{...f,extra}:f);
    };
    for(const ch of spec)switch(ch){
      case 'H': edit(w,'attack','defense'); break;
      case 'D': edit(a,'defense','attack'); break;
      case 'S': edit(a,'defense','defense'); break;
      case 'U': edit(w,'attack','attack'); break;
      case 'X': edit(w,'attack',icon); break;
      case 'Y': edit(a,'defense',icon); break;
      case 'Q': edit(w,icon,'attack'); break;
      case 'R': edit(a,icon,'defense'); break;
      case 'C':case 'O':case 'N':case 'B':case 'T':assert.equal(style.id,'seal');break;
      case 'A': case 'W': case 'V': case 'E': case 'I': case 'P': case 'G': case 'L': case 'F': case 'J': case 'K': assert.equal(style.id,'avatar');break;
      case 'Z':{
        const index=w.faces.findIndex(f=>f.icon==='attack'&&!f.extra);
        assert.ok(index>=0);
        w.faces=w.faces.map((f,i)=>i===index?{...f,icon}:f);
        break;
      }
      case 'M':case '-':break;
      default:throw Error(spec);
    }
    if(updateBox){
      for(const k of Object.keys(DICE_MAP))if(k.startsWith('@箱'))delete DICE_MAP[k];
      registerChestQualities(ITEMS,ITEM_MAP,DICE_MAP,BASE.qualityManaSave);
    }
  }
  function options(id,g){
    const late=g===3;
    switch(id){
      case 'combo':return g===1?['-']:['-','D','H','S','DH','DS','DD','HH','HU','DDH','DHH','DDS'];
      case 'crit':return g===1?['-']:['-','D','H','S','R','X','Y','RH','RS','XS','XH','XR','XY','XRS','XDH','XHH','YR'];
      case 'seal':return ['-','B','T','D','U','H','X','Y','BD','BU','BH','BX','BY','BS','DD','DH',...(!late?['Q','R','QR','BR','BQ','BQR']:[])];
      case 'poison':case 'fortune':return ['-','H','S','D','X','Y','M','Q','QH','QS','XS','XH','XY','XM','XX','YY','XQ','QY','YXH',...(!late?['R','QR','XR','QRX','QRM','YR','QRH']:[])];
      case 'avatar':return ['-','I','M','X','Y','H','Q','S','IX','IY','IH','IS','IQ','IM','XM','XY',...(g===2?['XH','XYH']:[]),'IXY','XQ','QH',...(!late?['R','QR','IR','IQR','IXR','QRX','XR','IRH']:[])];
      default:return ['-'];
    }
  }

  // 额外对照。P 仅对 3 枚战斗骰的四件套，神临每轮再加 1 攻盾。G/L 攒满星当轮给 2/3 盾。
  // F 非神临有星 +1 盾，J 非神临有星 +1 攻，K 攒满星当轮 1 攻 2 盾，Z 普通攻击面换本门图标。
  function others(id,g){
    if(id==='avatar')return ['-','I','G','L','K','F','J','IG','IL','IK','IF','IJ','XG','XK','XF','XJ','QG',
      ...(g===2?['P','IP','IXP','GP','LP','KP','IGP','ILP','IKP','IFP','XP','XGP','XKP','IXGP','QP','IQP','QRGP']:[])];
    if(id==='combo'&&g===3)return ['-','U','DU','DUS','SU','HU','DH','HD','DS'];
    if(id==='crit'&&g>1)return ['-','Z','ZH','ZS','ZR','ZD','H','Y','RY'];
    if(id==='seal')return ['-','B','T','BD','BS','BU','BH','BX','BY','DS','DH','UD','UH','US',...(g<3?['DQ','RQ','RQD','HR','DR','SR','RQH','BR']:[])];
    if(id==='poison')return ['-','M','X','QH','XH','S','YS','QS','SS','SD','HH','HS',...(g<3?['QR','QRH','QRS','QRX']:[])];
    if(id==='fortune')return ['-','X','XH','XS','D','QS','QH','YH','XY','XM'];
    return [];
  }

  // W 将两件时的神临延长到至少两轮。V 为 2 至 3 件在神临轮给 1 攻 1 盾；E 仅给 1 攻。
  // A 将基础神临加成在神骰至少三枚时升到 2 攻盾。N 让武器每个封印图标加 1 攻，有心法时仍按原式。
  // C 为第 1、2 个封各加 1 攻，O 改为第 1、3 个封。玩家带暂停营业时仍用原心法总值。
  const profiles={
    combo:  [['-','-','DU','-'],  ['-','-','DH','-']],
    crit:   [['-','-','Z','-'],   ['-','-','ZR','-']],
    poison: [['M','M','M','M'],   ['X','X','X','-']],
    seal:   [['BR','BR','BU','B'],['UD','UD','UD','-']],
    fortune:[['XS','XS','XS','-'],['X','X','X','-']],
    avatar: [['LP','LP','LP','LP'],['IGP','IGP','IGP','IGP']]
  };
  const target=(id,grade)=>({
            combo:['-','-','DU','S'],crit:['-','-','ZR','-'],
            poison:['M','QRM','M','M'],seal:['BR','BR','OU','O'],
            fortune:['XS','XQR','X','-'],avatar:['IGWVP','IGWVP','IGWVP','IGWVP']
          }[id]?.[grade-1]||'-');
  const eventItems={"combo":"ty_story_bento","crit":"ty_story_bell","ward":"ty_story_pot","counter":"ty_story_spring","poison":"ty_story_pickle","seal":"ty_story_shadow","fortune":"ty_story_fish","avatar":"ty_story_moon"};
  // 整套候选改面一并生效，避免只测到部分阶数的变化。武器决定控制保底，衣服决定蚀伤盾。
  function build(style,w,apply){
    for(let g=1;g<=4;g++)candidate(style,g,apply?target(style.id,g):'-',false,g===1);
    mods=apply?target(style.id,w):'-';
  }
  for(const style of STYLES){
    for(const r of [0,1,2]){
      const route=r?'route':[];
      if(mode==='probe'){
        for(const code of options(style.id,r+1)){
          candidate(style,r+1,code);
          measure(style,r,code,{arts:route});
        }
      }else if(mode==='extra'){
        for(const code of others(style.id,r+1)){
          candidate(style,r+1,code);
          measure(style,r,code,{arts:route});
        }
      }else if(['early','high','march'].includes(mode)){
        const plan=profiles[style.id];
        if(mode==='early'&&r===2||mode==='high'&&r<2)continue;
        for(const grade of (r===2&&mode!=='march'?[3,4]:[r+1])){
          const list=plan?['-',plan[0][grade-1],plan[1][grade-1]]:['-'];
          for(const spec of new Set(list)){
            candidate(style,grade,spec,true);
            const cfg={grade,arts:route};
            const step=(type,params={})=>measure(style,r,type+'·'+spec,{...cfg,...params});
            if(mode==='march'){
              step('连战',{chain:true});
            }else{
              step('同阶');
              step('两件',{pieces:2});
              step('蓝品',{quality:3});
              if(r===2)step('定向',{arts:targetPairs[style.id]});
              if(r)step('空槽',{arts:[]});
            }
          }
        }
      }else if(mode==='partial'){
        if(style.id!=='avatar')continue;
        for(const grade of r===2?[3,4]:[r+1]){
          const plans=['-','LP','LWP','LWEP','LWVP','GWVP','IGWVP','IGVP','IVP','ILWVP','GP'];
          for(const code of plans){
            candidate(style,grade,code);
            for(const pieces of [2,3])measure(style,r,'成套前·'+code,{pieces,grade,arts:route});
          }
        }
      }else if(['verify','route','quality','match'].includes(mode)){
        for(const grade of r===2?[3,4]:[r+1]){
          const id=style.id;
          const plan=target(id,grade);
          for(const spec of new Set(['-',plan])){
            candidate(style,grade,spec,mode==='quality'||mode==='match');
            const step=(type,params={})=>measure(style,r,type+'·'+mods,{grade,arts:route,...params});
            if(mode==='verify'){
              step('关主');
              if(spec==='IGWVP')candidate(style,grade,'GWVPA');
              step('武衣',{pieces:2});
              if(id==='avatar')step('三件',{pieces:3});
            }
            if(mode==='route')step('连战',{chain:true});
            if(mode==='quality'){
              step('蓝品',{quality:3});
              if(r===2)step('定向',{arts:targetPairs[id]});
              if(r===2&&id==='seal')step('无封心',{arts:['art_combo','art_poison']});
              if(r===1)step('空槽',{arts:[]});
            }
            if(mode==='match'){
              step('满血',{injury:0});
              step('择投',{policy:'read'});
              if(grade===3)step('蓝择投',{policy:'read',quality:3});
            }
          }
        }
      }else if(mode==='bridge'){
        if(r!==1)continue;
        const list={
          poison:['-','M','RM','QM','QRM','SM','HM','XM','XH','SDM'],
          fortune:['-','XS','XH','XSR','XSH','XQ','XQR','XY','XX','XXS','XYS'],
        }[style.id]||[];
        for(const code of list){
          candidate(style,2,code);
          measure(style,r,'关主·'+code,{arts:route});
          measure(style,r,'连战·'+code,{arts:route,chain:true});
        }
      }else if(mode==='spirit'){
        if(style.id!=='avatar')continue;
        for(const grade of r===2?[3,4]:[r+1]){
          for(const spec of ['-','GWVP','GWVPA','GVPA','IGVPA','GVPAX','GWVPAX','WVPAX','IGWVP']){
            candidate(style,grade,spec);
            for(const pieces of spec==='IGWVP'?[4]:[2,3]){
              measure(style,r,'过渡·'+spec,{grade,arts:route,pieces});
            }
          }
        }
      }else if(mode==='endgame'){
        if(r!==2)continue;
        for(const grade of [3,4]){
          const list={
            seal:grade===3?['-','BU','B','N','NU','T','BDU']:['-','B','N','T'],
            combo:grade===3?['-','DU','UHH','USH','UUH','UU']:['-','S'],
            crit:grade===3?['-','ZR','Z','ZH','ZS']:[],
          }[style.id]||[];
          for(const spec of list){
            candidate(style,grade,spec);
            measure(style,r,'关主·'+spec,{arts:route,grade});
            if(style.id==='seal')measure(style,r,'无封心·'+spec,{arts:['art_combo','art_poison'],grade});
          }
        }
      }else if(mode==='ceiling'){
        if(style.id!=='seal'||r!==2)continue;
        for(const grade of [3,4]){
          for(const spec of grade===3?['-','B','BU','C','CU','O','OU','N']:['-','B','C','O','N']){
            candidate(style,grade,spec);
            measure(style,r,'关主·'+spec,{arts:route,grade});
            measure(style,r,'连战·'+spec,{arts:route,grade,chain:true});
            measure(style,r,'空槽·'+spec,{arts:[],grade});
          }
        }
      }else if(mode==='swap'){
        const grade=r+1;
        const make=(key,t)=>'ty_'+style.id+'_'+key+t;
        for(const apply of [false,true]){
          const tag=apply?'建议':'现行';
          for(const [dw,da,name] of [[0,0,'原套'],[1,0,'换武'],[0,1,'换衣'],[1,1,'换两件']]){
            build(style,grade+dw,apply);
            measure(style,r,name+'·'+tag,{grade,arts:route,gear:[make('weapon',grade+dw),make('armor',grade+da)]});
          }
        }
      }else if(mode==='event'){
        const item=ITEM_MAP[eventItems[style.id]];
        if(r!==Math.min(2,item.grade-1))continue;
        const grade=item.grade;
        const slot=slots.indexOf(item.slot);
        assert.ok(slot>=0);
        for(const apply of [false,true]){
          build(style,grade,apply);
          const tag=apply?'建议':'现行';
          measure(style,r,'原套·'+tag,{grade,arts:route});
          const gear=[];gear[slot]=item.id;
          measure(style,r,'奇遇·'+tag,{grade,arts:route,gear});
        }
      }else throw Error(mode);
    }
    console.log(mode,style.name,battles,'场',turns,'回合',((Date.now()-t0)/1000).toFixed(1)+'s');
  }
  const csv=[Object.keys(rows[0]),...rows.map(row=>Object.values(row))];
  assert.ok(csv.flat().every(v=>typeof v==='string'?!/[,\n"]/.test(v):Number.isFinite(v)));
  writeFileSync(out(mode+'.csv'),'\uFEFF'+csv.map(row=>row.join(',')).join('\n')+'\n');
}finally{
  Math.random=original;
  await server.close();
}
