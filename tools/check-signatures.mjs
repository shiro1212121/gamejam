/** 三关强招、半血过线与编辑器配置。只在内存中固定出手面，不写玩家存档。 */
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
try {
  const {ENEMY_MAP,DUEL}=await load('config');
  const {defaultConfig,parseConfig,exportConfig,isDraftDirty}=await load('data/load');
  const {validateConfig}=await load('data/validate');
  const {state}=await load('editor/store');
  const {buildIndex}=await load('editor/search');
  const {renderTable,handleTableClick}=await load('editor/tables');
  const {G}=await load('state');
  const {instantiateBoard}=await load('board');
  const {startCombat,rollTurn,prepareCombatRoll,previewCombatRoll,rerollCombat}=await load('combat');
  const {signatureTurn,foePool,signatureHint,signatureRange,signatureSchedule,isWarningTurn}=await load('signature');
  const lion='ty_foe_a19',crane='ty_foe_b21',tiger='ty_foe_c22';
  const tigerDef=structuredClone(ENEMY_MAP[tiger]);
  const tigerBase=DUEL.enemyRules.tiger.base;
  const half=Math.floor(tigerDef.hp/2);
  const run=instantiateBoard(0);
  // 长排期测试需连吃十一轮虎威。先手击杀与致死边界在下方单独验证。
  run.maxHp=Math.max(run.maxHp,11*tigerBase+20);
  function start(id){
    run.hp=run.maxHp;
    return startCombat({refId:id,kind:'gate',ring:ENEMY_MAP[id].ring});
  }
  // 先检查实际掷出的骰子，再指定面。排期、重投、灼烧和击杀全部由战斗逻辑处理。
  function checkPool(s,ids){
    prepareCombatRoll(s);
    assert.deepEqual(s.pending.foe.map(x=>x.die.id),ids);
    assert.deepEqual(foePool(s).map(d=>d.id),ids);
  }
  function fixedTurn(s,attack=0,incoming=0){
    const hits=n=>Array.from({length:n},()=>({face:{icon:'attack'},die:s.dice[0]}));
    s.pending={hero:hits(attack),foe:hits(incoming),rerolls:0,changed:[]};
    return rollTurn(s);
  }
  for(const [id,rounds] of [[lion,[2,5,8]],[crane,[2,4,6,8]],[tiger,[3,6,9]]]){
    const s=start(id),e=ENEMY_MAP[id];
    for(let turn=1;turn<=9;turn++){
      const special=rounds.includes(turn);
      assert.equal(signatureTurn(s)===turn,special);
      checkPool(s,special?e.signature.diceIds:e.diceIds);
      const hint=signatureHint(s,previewCombatRoll(s));
      if(id===crane)assert.match(hint,special?/本轮双翅 · 下轮收翅/:/收翅验票 · 下轮补票双翅/);
      if(id===lion&&turn===1)assert.match(hint,/下轮狮子拍门 · 留一次重投补盾/);
      if(id===lion&&turn===2){
        const threat={power:s.enemyHp,enemyShield:1,playerShield:2,incoming:4};
        assert.match(signatureHint(s,{...threat,power:s.enemyHp+1}),/石狮不会还手/);
        assert.doesNotMatch(signatureHint(s,threat),/石狮不会还手/);
        const {hp,mana}=run;
        run.hp=1;run.mana=0;
        assert.doesNotMatch(signatureHint(s,{...threat,power:s.enemyHp+1}),/可击倒/);
        Object.assign(run,{hp,mana});
        assert.equal(signatureHint({...s,rerollsLeft:0},threat),'狮子拍门 · 本轮可挡 2');
      }
      // 拍门确实命中，避免触发拍空后少掷一爪的反制分支。
      assert.equal(fixedTurn(s,0,id===lion&&special?1:0).signature,special?e.signature.name:undefined);
    }
  }
  assert.deepEqual(ENEMY_MAP[crane].diceIds,['ty_art_storm_drum','ty_art_storm_bash','ty_enemy_drum','ty_enemy_drum','ty_enemy_drum','ty_enemy_wall']);
  assert.deepEqual(tigerDef.diceIds,['ty_art_star_drum','ty_enemy_drum','ty_enemy_claw','ty_enemy_wall','ty_enemy_veil','ty_enemy_drum']);
  const waitDice=['ty_art_star_drum','ty_enemy_claw','ty_enemy_wall','ty_enemy_veil','ty_enemy_bash'];
  assert.deepEqual(tigerDef.signature.halfHp.diceIds,waitDice);
  console.log('三关基础节拍、实际换池、石狮教学、仙鹤攻守提示通过');

  // 第四轮打到半血线以上 1 点，第五轮仅靠灼烧越线。原定第六轮的强招必须取消。
  const s=start(tiger);
  assert.equal(signatureRange(s),'0–15');
  for(let turn=1;turn<=4;turn++){
    prepareCombatRoll(s);
    fixedTurn(s,turn===4?tigerDef.hp-half-1:0);
  }
  assert.equal(s.enemyHp,half+1);
  assert.equal(s.warningTurn,undefined);
  assert.equal(signatureTurn(s),6);
  prepareCombatRoll(s);
  s.fires=[1];
  s.pending.hero=[];
  s.pending.foe=[{...s.pending.foe[0],face:{icon:'attack'}}];
  const preview=previewCombatRoll(s);
  assert.equal(preview.fire.burn,1);
  assert.match(signatureHint(s,preview),/下轮改为伏身/);
  assert.equal(signatureTurn(s),6,'预览不能提前改写排期');
  assert.equal(rollTurn(s).hits[0].impact.hpAfter,half);
  assert.equal(s.turn,6);
  assert.ok(isWarningTurn(s));
  assert.equal(signatureTurn(s),7);
  assert.match(signatureSchedule(s),/第 6 回合伏身/);
  checkPool(s,waitDice);
  assert.equal(signatureHint(s),'伏身仍还手 · 不重投，下扑 +'+DUEL.enemyRules.tiger.quiet+' 攻');
  const prepared=structuredClone(s.pending.foe);
  assert.deepEqual(previewCombatRoll(s),previewCombatRoll(s));
  assert.ok(rerollCombat(s,[0]));
  assert.equal(signatureHint(s),'伏身仍还手 · 已重投，下扑 +'+DUEL.enemyRules.tiger.loud+' 攻');
  prepareCombatRoll(s);
  assert.deepEqual(s.pending.foe,prepared);
  assert.equal(fixedTurn(s,1,1).counter.loss,1+tigerBase);
  assert.ok(isWarningTurn(s,s.report.turn)&&!isWarningTurn(s));
  for(let turn=7;turn<=11;turn++){
    const attack=turn%2===1;
    checkPool(s,attack?tigerDef.signature.diceIds:tigerDef.diceIds);
    assert.equal(!!fixedTurn(s).signature,attack);
    assert.equal(s.warningTurn,6);
  }
  // 直接过线和提前结束。不能在胜负已定的回合追加伏身。
  const lethal=tigerDef.hp,cross=lethal-half;
  for(const [damage,retaliation,warning] of [[cross,0,2],[lethal-1,0,2],[lethal,1,undefined],[cross,run.maxHp,undefined]]){
    const fresh=start(tiger);
    const r=fixedTurn(fresh,damage,retaliation);
    assert.equal(fresh.warningTurn,warning);
    assert.equal(fresh.over,warning==null);
    assert.equal(r.counter.acted,damage<lethal);
    if(warning)checkPool(fresh,waitDice);
  }
  assert.deepEqual(ENEMY_MAP[tiger],tigerDef);
  assert.equal(signatureTurn(start(tiger)),3);
  console.log('白虎灼烧越线、取消旧强招、伏身反击、预览重投、提前结束与重开通过');

  const errors=c=>validateConfig(c).filter(x=>x.level==='error');
  const cfg=defaultConfig();
  assert.deepEqual(errors(cfg),[]);
  const row=cfg.enemies.findIndex(e=>e.id===tiger);
  const phase=cfg.enemies[row].signature.halfHp;
  assert.deepEqual(parseConfig(exportConfig(cfg)).enemies[row].signature.halfHp,phase);
  for(const invalid of [{period:0},{diceIds:[]},{diceIds:['missing']},{diceIds:['ty_stride1']}]){
    const test=structuredClone(cfg);
    Object.assign(test.enemies[row].signature.halfHp,invalid);
    assert.ok(errors(test).some(x=>x.msg.includes('半血')));
  }
  assert.ok(buildIndex(cfg).some(x=>x.rowId===tiger&&x.id==='ty_enemy_bash'&&x.label.includes('半血')));
  assert.ok(renderTable('enemies').includes(`cfg.enemies.${row}.signature.halfHp.diceIds`));
  const toggle=()=>handleTableClick('toggle-half-hp',{row:String(row)},'enemies');
  assert.ok(toggle());
  assert.equal(state.config.enemies[row].signature.halfHp,undefined);
  assert.deepEqual(errors(parseConfig(exportConfig(state.config))),[]);
  assert.ok(toggle());
  assert.deepEqual(errors(state.config),[]);
  console.log('半血配置校验、旧格式读写、编辑器引用与切换通过');

  // 复原调息加入前的配置。导入未编辑过的旧稿，应和当前随包配置一致。
  const old=defaultConfig(),enemy=(c,id)=>c.enemies.find(e=>e.id===id);
  old.balance.upgradeDefs=old.balance.upgradeDefs.filter(u=>u.key!=='recovery');
  enemy(old,crane).diceIds=['ty_art_storm_drum','ty_enemy_claw','ty_art_storm_bash','ty_enemy_veil'];
  enemy(old,crane).signature.period=3;
  enemy(old,tiger).diceIds[5]='ty_enemy_bash';
  enemy(old,tiger).signature.at=2;
  delete enemy(old,tiger).signature.halfHp;
  const art=(c,id)=>c.techniques.find(t=>t.id===id);
  const style=(c,id)=>c.styles.find(t=>t.id===id);
  art(old,'art_avatar').desc='出现星面时伤害加 1。';
  style(old,'combo').desc='每两个金色攻击面立刻追投一枚连击骰，追投也能继续凑对。';
  const migrate=c=>parseConfig(exportConfig(c));
  assert.equal(isDraftDirty(migrate(old)),false);
  const prior=structuredClone(old);
  delete prior.balance.techniqueStartRing;
  for(const id of [crane,tiger]){
    const e=enemy(prior,id);
    delete e.techniqueId;delete e.techniqueChance;
    e.diceIds=e.diceIds.map(k=>k.replace(/^ty_art_[a-z]+_/,'ty_enemy_'));
  }
  prior.diceDefs=prior.diceDefs.filter(d=>!d.id.startsWith('ty_art_'));
  assert.equal(isDraftDirty(migrate(prior)),false);
  const custom=structuredClone(old);
  enemy(custom,crane).signature.period=5;
  enemy(custom,tiger).diceIds=['ty_enemy_shell'];
  art(custom,'art_avatar').rerollShield=3;
  style(custom,'combo').threshold=3;
  art(custom,'art_combo').desc='自定义护盾';
  style(custom,'ward').desc='自定义转攻';
  const retained=migrate(custom);
  for(const id of [crane,tiger])assert.deepEqual(enemy(retained,id),enemy(custom,id));
  assert.deepEqual(retained.techniques,custom.techniques);
  assert.deepEqual(retained.styles,custom.styles);
  assert.deepEqual(migrate(retained),retained);
  const altered=structuredClone(old);
  altered.diceDefs.find(d=>d.id==='ty_enemy_claw').faces[0].icon='crit';
  assert.deepEqual(migrate(altered).enemies,altered.enemies);
  // 有调息的新版草稿允许玩家主动调回旧节奏。
  old.balance.upgradeDefs=cfg.balance.upgradeDefs;
  assert.deepEqual(migrate(old),old);
  console.log('关主与文案迁移、早期无心法版接续、保留自定义骰面和排期通过');

  // 8921867 的排期、血量和骰池。迁移只在缺少专属规则的草稿上执行一次。
  const legacy=defaultConfig(),patrol='ty_guard_whistle',roll='ty_guard_roll';
  delete legacy.duel.enemyRules;
  legacy.duel.dummy.hp=65;
  legacy.duel.effects.combo.cap[3]=5;
  legacy.duel.effects.combo.whenHit[3]=3;
  for(const [id,interval] of Object.entries({combo:5,crit:6,ward:12,counter:6,poison:12,seal:6})){
    legacy.duel.effects[id].rerollEvery[3]=interval;
    const [, ,third,fourth]=DUEL.effects[id].rerollEvery;
    assert.ok(fourth<=third,id+' 四阶头冠不应比三阶更难返还重投');
  }
  legacy.duel.effects.ward.carryCap[3]=3;
  legacy.duel.faces.crit.defense.blue[3]='盾 盾 盾 盾 暴暴 空';
  const oldCritFace='攻 攻 攻 攻 暴暴 空';
  for(const quality of ['white','blue'])legacy.duel.faces.crit.attack[quality][3]=oldCritFace;
  enemy(legacy,tiger).hp=32;
  Object.assign(enemy(legacy,patrol).signature,{name:'催工鼓',at:1});
  Object.assign(enemy(legacy,roll).signature,{name:'点到为止',at:1,period:5,
    diceIds:['ty_enemy_crash','ty_enemy_drum','ty_enemy_claw','ty_enemy_bash','ty_enemy_wall']});
  const imported=migrate(legacy);
  assert.deepEqual(imported,cfg);
  assert.equal(isDraftDirty(imported),false);
  assert.deepEqual(migrate(imported),imported);
  const edited=structuredClone(legacy);
  enemy(edited,tiger).hp=53;
  enemy(edited,patrol).signature.at=3;
  enemy(edited,roll).signature.diceIds=['ty_enemy_claw'];
  edited.duel.dummy.hp=71;
  edited.duel.effects.combo.cap=[0,1,2,4];
  edited.duel.effects.combo.whenHit[2]=6;
  edited.duel.faces.crit.attack.white[3]='攻攻 攻 攻 攻 暴 空';
  edited.duel.faces.crit.attack.blue[2]=oldCritFace;
  edited.duel.faces.crit.defense.blue[3]=oldCritFace;
  const preserved=migrate(edited);
  assert.deepEqual(preserved.enemies,edited.enemies);
  assert.deepEqual(preserved.duel.dummy,edited.duel.dummy);
  assert.deepEqual(preserved.duel.effects.combo.cap,edited.duel.effects.combo.cap);
  assert.equal(preserved.duel.effects.combo.whenHit[2],6);
  assert.equal(preserved.duel.effects.combo.whenHit[3],DUEL.effects.combo.whenHit[3]);
  assert.deepEqual(preserved.duel.faces.crit.attack.white,edited.duel.faces.crit.attack.white);
  assert.equal(preserved.duel.faces.crit.attack.blue[2],oldCritFace);
  assert.equal(preserved.duel.faces.crit.attack.blue[3],DUEL.faces.crit.attack.blue[3]);
  assert.deepEqual(preserved.duel.faces.crit.defense,edited.duel.faces.crit.defense);
  const blueCustom=structuredClone(legacy);
  blueCustom.duel.faces.crit.attack.blue[3]='攻 攻 攻 暴 暴 空';
  const blueResult=migrate(blueCustom);
  assert.deepEqual(blueResult.duel.faces.crit.attack.blue,blueCustom.duel.faces.crit.attack.blue);
  assert.deepEqual(blueResult.duel.faces.crit.attack.white,DUEL.faces.crit.attack.white);
  assert.deepEqual(preserved.duel.enemyRules,DUEL.enemyRules);
  const alternate=structuredClone(legacy);
  alternate.diceDefs.find(d=>d.id==='ty_enemy_crash').faces[0].icon='star';
  assert.deepEqual(migrate(alternate).enemies,alternate.enemies);
  assert.equal(migrate(alternate).duel.dummy.hp,65);
  const classic=structuredClone(legacy);
  classic.maps=classic.maps.filter(m=>m.id!=='taoyuan');
  classic.meta.activeMapId=classic.maps[0].id;
  const classicImport=migrate(classic);
  assert.deepEqual(classicImport.enemies,classic.enemies);
  assert.equal(classicImport.duel.dummy.hp,65);
  assert.deepEqual(classicImport.duel.effects,classic.duel.effects);
  assert.deepEqual(classicImport.duel.faces,classic.duel.faces);
  legacy.duel.enemyRules=structuredClone(DUEL.enemyRules);
  assert.deepEqual(migrate(legacy),legacy,'新配置主动恢复旧数值后不可再覆盖');

  // 金装换面之前的编辑器草稿。导出后再导入，不能重复迁移手调值。
  const priorQuality=defaultConfig(),q=priorQuality.duel;
  delete q.qualityVersion;
  q.counts.red[3]=5;
  q.faces.crit.attack.red='攻 攻 攻 攻 暴暴 暴';
  q.faces.crit.defense.red='盾 盾 盾 盾 暴暴 暴';
  for(const k of ['fortune','avatar']){
    q.faces[k].attack.red='攻 攻 攻 攻星 星星 星';
    q.faces[k].defense.red='盾 盾 盾 盾星 星星 星';
  }
  q.effects.avatar.exitShield[3]=8;
  q.effects.fortune.shield[3]=8;
  q.effects.combo.rounds[3]=3;
  q.dummy.hp=87;q.dummy.diceIds[0]='ty_enemy_drum';
  q.enemyRules.dummy={base:2,threshold:8,perMark:9,releaseTurn:3};
  const current=migrate(priorQuality);
  assert.deepEqual(current,cfg);
  assert.equal(isDraftDirty(current),false);
  const tuned=structuredClone(priorQuality);
  tuned.duel.counts.red[3]=7;
  tuned.duel.faces.crit.attack.red='暴 暴 暴 暴 暴 暴';
  tuned.duel.effects.fortune.shield[3]=10;
  tuned.duel.enemyRules.dummy.perMark=4;
  const kept=migrate(tuned);
  assert.equal(kept.duel.counts.red[3],7);
  assert.equal(kept.duel.faces.crit.attack.red,tuned.duel.faces.crit.attack.red);
  assert.equal(kept.duel.effects.fortune.shield[3],10);
  assert.deepEqual(kept.duel.dummy,tuned.duel.dummy);
  assert.deepEqual(kept.duel.enemyRules,tuned.duel.enemyRules);
  priorQuality.duel.qualityVersion=DUEL.qualityVersion;
  assert.deepEqual(migrate(priorQuality),priorQuality);
  console.log('品质迁移、保留自定义红装及练功桩、反复导入一致通过');

  // 上版桃源已经有金红装和敌方机制，仍在按百分比留盾。
  const oldGrowth=defaultConfig(),eg=oldGrowth.duel.effects;
  const previous={
    combo:{whenHit:[0,2,2,4],rerollEvery:[0,3,4,3]},
    crit:{rerollEvery:[0,4,5,5]},
    ward:{need:[0,2,3,4],carryCap:[0,1,2,5],rerollEvery:[0,7,9,8],rounds:[0,1,2,2]},
    counter:{need:[0,2,3,3],cap:[0,2,2,3],shieldPct:[0,18,18,23],rerollEvery:[0,4,5,5]},
    poison:{targets:[0,1,2,1],rerollEvery:[0,6,9,9],startFire:[0,4,6,6]},
    seal:{damage:[0,1,1,2],escalate:[0,5,4,10],need:[0,1,1,1],rerollEvery:[0,4,5,5]},
  };
  for(const [id,fields] of Object.entries(previous))Object.assign(eg[id],fields);
  delete eg.ward.damagePct;
  eg.ward.carryPct=[0,6,10,80];
  delete eg.poison.fireShieldCap;
  delete eg.fortune.refundCap;
  delete eg.avatar.sustain;
  oldGrowth.duel.faces.crit.attack.blue[2]='攻 攻 攻 攻 暴暴 空';
  const latest=migrate(oldGrowth);
  assert.deepEqual(latest,cfg);
  assert.equal(isDraftDirty(latest),false);
  eg.ward.carryCap[3]=7;
  eg.ward.need[2]=1;
  eg.combo.whenHit[2]=6;
  oldGrowth.duel.faces.crit.attack.blue[2]='攻 攻 攻 攻 暴 空';
  const customGrowth=migrate(oldGrowth);
  assert.equal(customGrowth.duel.effects.ward.carryCap[3],7);
  assert.equal(customGrowth.duel.effects.ward.need[2],1);
  assert.equal(customGrowth.duel.effects.combo.whenHit[2],6);
  assert.equal(customGrowth.duel.faces.crit.attack.blue[2],oldGrowth.duel.faces.crit.attack.blue[2]);
  customGrowth.duel.effects.ward.need[2]=3;
  assert.deepEqual(migrate(customGrowth),customGrowth);
  console.log('旧留盾、升阶、保留自定义单元格及重复导入通过');
  for(const invalidate of [
    x=>x.bell.window=0,x=>x.lion.prevent=0,x=>x.roll.perBlank=-1,
    x=>x.crane.rerolls=DUEL.rerollCap+1,x=>x.tiger.quiet=x.tiger.loud+1,
    x=>x.dummy.releaseTurn=1,x=>x.dummy.threshold=0,
  ]){
    const bad=defaultConfig();
    invalidate(bad.duel.enemyRules);
    assert.ok(errors(migrate(bad)).length);
  }
  console.log('七敌机制回填、原装升级、自定义排期血量与旧地图保留、数值边界通过');
} finally {await server.close();}
