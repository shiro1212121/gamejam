/** 三关强招、半血过线与编辑器配置。只在内存中固定出手面，不写玩家存档。 */
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
try {
  const {ENEMY_MAP}=await load('config');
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
  const run=instantiateBoard(0);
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
      assert.equal(fixedTurn(s).signature,special?e.signature.name:undefined);
    }
  }
  assert.deepEqual(ENEMY_MAP[crane].diceIds,['ty_art_storm_drum','ty_art_storm_bash','ty_enemy_wall','ty_enemy_shell']);
  assert.deepEqual(tigerDef.diceIds,['ty_art_star_drum','ty_enemy_drum','ty_enemy_claw','ty_enemy_wall','ty_enemy_veil','ty_enemy_drum']);
  const waitDice=['ty_art_star_drum','ty_enemy_claw','ty_enemy_wall','ty_enemy_veil','ty_enemy_bash'];
  assert.deepEqual(tigerDef.signature.halfHp.diceIds,waitDice);
  console.log('三关基础节拍、实际换池、石狮教学、仙鹤攻守提示通过');

  // 第四轮打到 17，第五轮仅靠灼烧越线。原定第六轮的强招必须取消。
  const s=start(tiger);
  assert.equal(signatureRange(s),'0–15');
  for(let turn=1;turn<=4;turn++){
    prepareCombatRoll(s);
    fixedTurn(s,turn===4?15:0);
  }
  assert.equal(s.enemyHp,17);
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
  assert.equal(rollTurn(s).hits[0].impact.hpAfter,16);
  assert.equal(s.turn,6);
  assert.ok(isWarningTurn(s));
  assert.equal(signatureTurn(s),7);
  assert.match(signatureSchedule(s),/第 6 回合伏身/);
  checkPool(s,waitDice);
  assert.match(signatureHint(s),/伏身中 · 本轮仍会还手，下轮猛虎下山/);
  const prepared=structuredClone(s.pending.foe);
  assert.deepEqual(previewCombatRoll(s),previewCombatRoll(s));
  assert.ok(rerollCombat(s,[0]));
  prepareCombatRoll(s);
  assert.deepEqual(s.pending.foe,prepared);
  assert.equal(fixedTurn(s,1,1).counter.loss,1);
  assert.ok(isWarningTurn(s,s.report.turn)&&!isWarningTurn(s));
  for(let turn=7;turn<=11;turn++){
    const attack=turn%2===1;
    checkPool(s,attack?tigerDef.signature.diceIds:tigerDef.diceIds);
    assert.equal(!!fixedTurn(s).signature,attack);
    assert.equal(s.warningTurn,6);
  }
  // 直接过线和提前结束。不能在胜负已定的回合追加伏身。
  for(const [damage,retaliation,warning] of [[16,0,2],[31,0,2],[32,1,undefined],[16,run.maxHp,undefined]]){
    const fresh=start(tiger);
    const r=fixedTurn(fresh,damage,retaliation);
    assert.equal(fresh.warningTurn,warning);
    assert.equal(fresh.over,warning==null);
    assert.equal(r.counter.acted,damage<32);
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
} finally {await server.close();}
