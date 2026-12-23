/**
 * 在项目根目录执行 node reports/taoyuan/斗法体验评测-1e06f15/replay.mjs
 * 仅用内存存档。汇总表写入系统临时目录下的新目录，不覆盖项目文件。
 * 报告版本 1e06f15。动画常量对应 src/ui/battle.ts，胜利回血对应 src/main.ts。
 */
import {createServer} from 'vite';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const out = mkdtempSync(join(tmpdir(), 'ssb-review-'));
globalThis.localStorage = {getItem:()=>null,setItem:()=>{}};
const server = await createServer({
  configFile:false, appType:'custom', logLevel:'error', cacheDir:join(out,'cache'),
  server:{middlewareMode:true,hmr:false,ws:false,watch:null}, optimizeDeps:{noDiscovery:true}
});
const load = name => server.ssrLoadModule('/src/'+name+'.ts');
const originalRandom = Math.random;
function seed(n) {
  Math.random = () => {
    n = n + 0x6d2b79f5 | 0;
    let x = Math.imul(n ^ (n>>>15), 1|n);
    x ^= x + Math.imul(x ^ (x>>>7), 61|x);
    return ((x ^ (x>>>14))>>>0)/4294967296;
  };
}
const sum = a => a.reduce((v,x)=>v+x,0);
const round = x => +x.toFixed(2);
const quantile = (a,q=.5) => a.length ? round([...a].sort((x,y)=>x-y)[Math.ceil(q*a.length)-1]) : '';
const save = (name,rows) => {
  const fields=Object.keys(rows[0]);
  const values=[fields,...rows.map(row=>fields.map(k=>row[k]))];
  const csv=values.map(line=>line.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n');
  writeFileSync(join(out,name+'.csv'),'\uFEFF'+csv+'\r\n');
};

try {
  const {G,makeItem,startingHp} = await load('state');
  const {BASE,ITEM_MAP,ENEMY_MAP,GHOST_MAP,activeMap,STYLES,TECHNIQUE_MAP,DICE_MAP} = await load('config');
  const {instantiateBoard} = await load('board');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn,previewCombatRoll} = await load('combat');
  const {stages} = await load('render/battle');
  const {signatureTurn} = await load('signature');
  const {enemyPips} = await load('schools');
  const map=activeMap(), base=structuredClone(G.save);
  assert.equal(map.id,'taoyuan');
  assert.equal(BASE.manaCostCombat,0);
  const route = map.mainStory.paths.errand;
  const routeCounts = {};
  for(let i=0;i<2000;i++) {
    seed(300210+i);
    G.save=structuredClone(base);
    const board=instantiateBoard(0).board;
    const count=board.filter(t=>route.includes(t.defId)&&['enemy','gate','ghost'].includes(t.kind)).length;
    routeCounts[count]=(routeCounts[count]||0)+1;
  }
  console.log('酱油路径遭遇数分布',routeCounts);
  G.save=structuredClone(base);
  seed(5000);
  const run=instantiateBoard(0);
  const slots=['weapon','armor','shoes','trinket'];
  const cloud=['art_counter','art_combo','art_crit','art_ward'];
  const inner=['art_poison','art_avatar','art_fortune','art_seal'];
  const profiles=STYLES.flatMap(({id},i)=>{
    const b=STYLES[(i+3)%8].id;
    return [[id,id,id,id],[id,b,id,b]];
  });
  const records=[];
  // 用骰库内存在的面复核文案与两场试玩。只固定投出的结果，不改战斗公式。
  function fixed(weapon,art,id='ty_foe_a19'){
    run.techniques=G.save.unlockedTechniques=art?[art]:[];
    Object.assign(G.save.upgrades,{health:0,rare:0,technique:run.techniques.length});
    run.hp=run.maxHp=startingHp();
    run.equipped={weapon:makeItem(weapon)};
    return startCombat({refId:id,ring:0,kind:ENEMY_MAP[id].boss?'gate':'enemy'});
  }
  function setFaces(set,values) {
    assert.equal(set.length,values.length);
    set.forEach((d,k)=>{
      const i=d.die.faces.findIndex(f=>[f.icon,f.extra].filter(Boolean).join('+')===values[k]);
      assert.ok(i>=0,d.diceName+' '+values[k]);
      Object.assign(d,{index:i,face:d.die.faces[i]});
    });
  }
  function check(s,hero,foe,expect,retry=-1) {
    prepareCombatRoll(s);
    setFaces(s.pending.foe,foe);
    if(retry>=0){
      setFaces(s.pending.hero,hero.map((v,i)=>i===retry?'':v));
      assert.ok(rerollCombat(s,[retry]));
    }
    setFaces(s.pending.hero,hero);
    const pre=previewCombatRoll(s);
    const r=rollTurn(s);
    assert.deepEqual([pre.power,pre.playerShield,r.venom?.loss||0],expect);
    assert.deepEqual([r.strike.raw,r.counter.guard],expect.slice(0,2));
    return sum(stages(r).map(x=>x[1]))+1040*r.rerolls;
  }
  const blank=['','',''];
  check(fixed('ty_fortune_weapon4','art_fortune'),['star+star','','',''],blank,[3,3,0]);
  check(fixed('ty_poison_weapon4','art_poison'),['poison+poison','','',''],blank,[0,1,2]);
  check(fixed('ty_ward_weapon1','art_avatar'),['attack',''],blank,[1,2,0],1);
  check(fixed('ty_counter_weapon2','art_ward'),['attack','attack',''],blank,[2,2,0]);
  const rat=fixed('@箱2_ty_ward_weapon1',null,'ty_foe_a2');
  console.log('首战演出毫秒',1080+check(rat,['attack','defense'],[''],[2,1,0],1));
  assert.ok(rat.victory);
  const lamp=fixed('ty_counter_weapon1',null,'ty_foe_a7');
  const ms=[
    check(lamp,['attack','defense'],['attack',''],[1,1,0]),
    check(lamp,['defense','defense'],['crit','defense'],[0,2,0],1),
    check(lamp,['attack','defense'],['crit','defense'],[3,1,0]),
    check(lamp,['attack','defense'],['attack','defense'],[3,1,0])
  ];
  assert.ok(lamp.victory&&run.hp===19);
  console.log('小灯演出毫秒',1080+sum(ms),'各轮含开骰',ms);
  function fight(def,gear,arts,opts,i,j) {
    const g=def.ring+1;
    const u=G.save.upgrades;
    u.health=opts.health??(g===3?2:1);
    u.rare=opts.rare??(g===1?1:2);
    run.maxHp=startingHp();
    run.hp=run.maxHp-(opts.injury||0);
    G.save.unlockedTechniques=run.techniques=arts;
    u.technique=arts.length;
    run.equipped={};
    for (const [k,style] of gear.entries()) {
      const id='ty_'+style+'_'+slots[k]+(k===0&&opts.weapon||g);
      assert.ok(ITEM_MAP[id],id);
      run.equipped[slots[k]]=makeItem(id);
    }
    // 专项对照使用共同种子序列。综合组另按搭配编号区分。
    seed(((opts.paired?389441:64327+Math.imul(i+1,73856093))+Math.imul(j+1,19349663))>>>0);
    const s=startCombat({refId:def.id,kind:def.kind,ring:def.ring});
    const hp=run.hp;
    const conditional = opts.trial==='重投转攻';
    const secondary=id=>gear.slice(2).includes(id)&&!gear.slice(0,2).includes(id);
    const ward=s.styles.find(a=>a.def.id==='ward'&&a.pieces===1);
    // 试调组只改这一场的临时对象，专门用来检验方向。
    if(opts.trial==='补骰') {
      s.dice.push(DICE_MAP.ty_combo_atk1);
      s.pending=undefined;
      seed((389441+Math.imul(j+1,19349663))>>>0);
    }
    for(const a of s.styles) {
      if(a.pieces!==1) continue;
      if(opts.trial==='限一'&&['ward','counter'].includes(a.def.id)) a.limit=1;
      if(opts.trial==='看格挡'&&a.def.id==='ward') a.def={...a.def,threshold:2};
    }
    let turns=0,ms=1080,fast=1080,spent=0,flat=0,fired=0,divine=0,batches=0;
    let totalAtk=0,totalGuard=0,visibleKill=0,actualKill=0;
    while(!s.over && turns<80) {
      const bonus=opts.trial==='强招补骰'&&s.turn===signatureTurn(s);
      if(bonus)s.dice.push(DICE_MAP.ty_combo_atk1);
      prepareCombatRoll(s);
      if(bonus)s.dice.pop();
      if(!s.rerollsLeft)spent++;
      const target=opts.target;
      const pre=previewCombatRoll(s);
      if(s.rerollsLeft && !opts.noRoll) {
        const seek=target && !s.divineTurns && pre.power-pre.enemyShield<s.enemyHp;
        const indices=s.pending.hero.flatMap(({face},k)=>{
          const icons=[face.icon,face.extra].filter(Boolean);
          if(!icons.length)return [k];
          if(!seek||icons.includes(target)||icons.length>1)return [];
          if(icons.includes('defense')&&pre.incoming>=pre.playerShield)return [];
          return [k];
        });
        if(opts.divineReroll && s.divineTurns && pre.power-pre.enemyShield<s.enemyHp) {
          // 主动用神仙替班换盾。重投攻守合计最低的一枚神骰，同值选在前的一枚。
          const values=s.pending.hero.map(d=>{
            const p=enemyPips(d);
            return p.damage+p.guard;
          });
          rerollCombat(s,[values.indexOf(Math.min(...values))]);
        } else if(indices.length)rerollCombat(s,indices);
      }
      if(conditional&&ward&&secondary('ward')) ward.limit=s.pending.rerolls?2:0;
      const prediction=s.pending.rerolls||conditional?previewCombatRoll(s):pre;
      const before=s.charge||0;
      const r=rollTurn(s);
      if((opts.trial==='看格挡'||(conditional&&secondary('counter')))&&
        s.styles.some(a=>a.def.id==='counter'&&a.pieces===1)&&r.counter.acted) {
        const retained=r.effects.some(e=>e.name==='还击')?0:before;
        s.charge=Math.max(retained,Math.min(2,r.counter.absorbed));
      }
      if(s.victory) {
        actualKill++;
        if(prediction.power-prediction.enemyShield>=r.before.foe)visibleKill++;
      }
      turns++;
      fired+=Number(r.triggered.length>0);
      divine+=Number(r.hero.some(x=>x.divine));
      batches+=r.rerolls;
      totalAtk+=r.strike.raw;
      totalGuard+=r.counter.guard;
      flat+=Number(r.after.hero===r.before.hero&&r.after.foe===r.before.foe);
      const keep=r.turn===1||!!r.signature||s.over;
      const short={throw:730,brace:220,release:160};
      // stages 含当轮开骰。结算阶段不再额外累加下一轮的开骰。
      ms+=1040*r.rerolls;
      fast+=(keep?1040:560)*r.rerolls;
      for(const [phase,t] of stages(r)) {
        ms+=t;
        fast+=keep?t:(short[phase]??t);
      }
    }
    assert.ok(s.over,'超出80回合 '+def.name);
    return {turns,spent,flat,fired,divine,batches,totalAtk,totalGuard,visibleKill,actualKill,
      hp,loss:hp-run.hp,net:hp-Math.min(run.maxHp,run.hp+4),ms:ms/1000,fast:fast/1000,win:s.victory};
  }
  function stats(group,label,foe,rows) {
    const n=rows.length, wins=rows.filter(x=>x.win);
    const total=k=>sum(rows.map(x=>x[k]));
    const sec=rows.map(x=>x.ms),turns=rows.map(x=>x.turns),all=sum(turns);
    const pct=(num,d=n)=>d?round(100*num/d):'';
    const mean=k=>round(total(k)/n);
    records.push({
      对照:group,敌人:foe,条件:label,场数:n,胜场:wins.length,'胜率%':pct(wins.length),
      入场血:rows[0].hp,平均回合:mean('turns'),回合P50:quantile(turns),回合P90:quantile(turns,.9),
      演出秒P50:quantile(sec),演出秒P90:quantile(sec,.9),胜局秒P50:quantile(wins.map(x=>x.ms)),
      '至少60秒%':pct(sec.filter(x=>x>=60).length),缩时估算秒P90:quantile(rows.map(x=>x.fast),.9),
      '开局已无重投的回合%':pct(total('spent'),all),'双方血量不变回合%':pct(total('flat'),all),
      '胜局回血后无净损失%':pct(wins.filter(x=>x.net<=0).length,wins.length),
      平均失血含败局:mean('loss'),平均重投批数:mean('batches'),
      '心法主效果触发回合%':pct(total('fired'),all),'曾投神骰场次%':pct(rows.filter(x=>x.divine).length),
      场均神骰回合:mean('divine'),每轮总攻:round(total('totalAtk')/all),每轮起盾:round(total('totalGuard')/all),
      '胜局末手仅看攻减盾不足击杀%':pct(total('actualKill')-total('visibleKill'),wins.length)
    });
  }
  function sample(group,label,id,opts={},count=320) {
    const tile=map.tiles.find(t=>t.refId===id||t.enemyVariants?.includes(id));
    const enemy=ENEMY_MAP[id]||GHOST_MAP[id];
    const def={id,kind:tile?.kind||'enemy',ring:tile?.ring??enemy.ring};
    const rows=[];
    for (const [i,p] of profiles.entries()) {
      if(opts.gear&&i||opts.pure&&i%2)continue;
      const gear=opts.gear??p.slice(0,opts.slots??4).map((style,k)=>opts.swap?.[k]||style);
      for(let j=0;j<count;j++) {
        const arts=opts.arts??[cloud[j%4],inner[(j>>2)%4]].slice(0,def.ring);
        rows.push(fight(def,gear,arts,opts,i,j));
      }
    }
    stats(group,label,enemy.name,rows);
  }
  const lion='ty_foe_a19',crane='ty_foe_b21',tiger='ty_foe_c22';
  const bosses=[lion,crane,tiger];
  const novice={health:0,rare:0,arts:[],paired:true};
  for(const noRoll of [false,true]) {
    const a=['ty_foe_a2','ty_wild_wick','ty_wild_pebble'].flatMap(id=>
      Array.from({length:3000},(_,j)=>fight({id,kind:'enemy',ring:0},[],[],{health:0,rare:0,noRoll},0,j)));
    stats('初遇',noRoll?'不重投':'空面重投','临溪三怪等权',a);
  }
  for(const slots of [1,2])sample('前期',slots===1?'仅武器':'武器与衣服','ty_guard_bell',
    {slots,pure:slots===1,health:0,rare:0});
  for(const t of map.tiles.filter(t=>['enemy','ghost','gate'].includes(t.kind))) {
    for(const id of [t.refId,...(t.enemyVariants||[])])sample('同区满血','16种搭配',id);
  }
  for(const id of bosses) {
    sample('缺6血','基准',id,{injury:6});
    sample('缺6血','不重投',id,{injury:6,noRoll:true});
    for(const [label,swap,trial] of [
      ['原配',{}],['换反击饰',{3:'counter'}],['换叠盾鞋和反击饰',{2:'ward',3:'counter'}],
      ['换两件后单件上限降至1',{2:'ward',3:'counter'},'限一'],
      ['换两件后单件两盾转攻与仅格挡蓄劲',{2:'ward',3:'counter'},'看格挡'],
      ['换两件后单件鞋饰仅重投转攻与仅格挡蓄劲',{2:'ward',3:'counter'},'重投转攻']
    ])sample(trial?'试调单件':'八系换装',label,id,{pure:true,arts:[],swap,trial},384);
  }
  for(const [label,opts] of [['空槽',{arts:[]}],['练剑三',{rare:3}],['四阶武器',{weapon:4}]])
    sample('缺6血',label,tiger,{injury:6,...opts});
  for(const [label,shoe,charm,trial] of [
    ['无鞋饰'],['四件连击','combo','combo'],['仅换碗底鞋','ward','combo'],
    ['仅换纸弹弓','combo','counter'],['鞋饰都换','ward','counter'],
    ['四件连击多给一阶攻击骰','combo','combo','补骰'],
    ['四件连击仅强招回合多给一阶攻击骰','combo','combo','强招补骰']
  ])sample(trial?'试调套装':'连击换装',label,lion,{...novice,gear:['combo','combo',shoe,charm].filter(Boolean),trial},3000);
  const single={paired:true,injury:6};
  for(const style of STYLES) {
    const gear=Array(4).fill(style.id);
    for(const key of new Set(['',style.techniqueId,'art_avatar'])) {
      const label=style.name+' · '+(TECHNIQUE_MAP[key]?.name||'空槽');
      sample('单槽',label,tiger,{...single,gear,arts:key?[key]:[]},2000);
    }
    if(['crit','fortune','avatar','seal'].includes(style.id)) {
      const target={crit:'crit',seal:'seal'}[style.id]||'star';
      sample('单槽追图标',style.name+' · 本系',tiger,{...single,gear,arts:[style.techniqueId],target},2000);
    }
  }
  for(const shoe of ['counter','ward']) {
    for(const art of shoe==='counter'?['art_ward']:['','art_counter','art_ward']) {
      const gear=['counter','counter',shoe,'counter'];
      sample('反击换鞋',ITEM_MAP['ty_'+shoe+'_shoes3'].name+' · '+(TECHNIQUE_MAP[art]?.name||'空槽'),
        tiger,{...single,gear,arts:art?[art]:[]},2000);
    }
  }
  for(const style of ['avatar','fortune'])for(const weapon of [3,4]) {
    const name=style==='avatar'?'降神':'运势';
    sample('双星心法',name+' · 武器'+weapon+'阶',tiger,
      {pure:true,gear:Array(4).fill(style),paired:true,weapon,arts:['art_avatar','art_fortune']},2000);
  }
  sample('双星心法','降神 · 武器3阶 · 主动重投神骰',tiger,
    {gear:Array(4).fill('avatar'),paired:true,divineReroll:true,arts:['art_avatar','art_fortune']},2000);
  save('斗法对照',records);
  const trials=records.filter(x=>x.对照.startsWith('试调'));
  console.log('现版',sum(records.map(x=>x.场数))-sum(trials.map(x=>x.场数)),'试调',sum(trials.map(x=>x.场数)));
  console.log(join(out,'斗法对照.csv'));
} finally {
  Math.random=originalRandom;
  await server.close();
}
