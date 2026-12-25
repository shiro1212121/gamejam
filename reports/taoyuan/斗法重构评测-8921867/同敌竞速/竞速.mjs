/** 从项目根目录运行 node reports/taoyuan/斗法重构评测-8921867/同敌竞速/竞速.mjs 2000 */
import {createServer} from 'vite';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const N=Number(process.argv[2]||2000);
assert(Number.isSafeInteger(N)&&N>1);
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
const original=Math.random;
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
function stream(seed){
  return ()=>{seed=(seed+0x6d2b79f5)|0;let x=Math.imul(seed^(seed>>>15),1|seed);
    x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296;};
}
function save(file,txt){writeFileSync(new URL(file,import.meta.url),txt)}
function csv(file,rows){
  const columns=Object.keys(rows[0]);
  const data=rows.map(r=>columns.map(k=>r[k]));
  save(file+'.csv','\ufeff'+[columns,...data].map(r=>r.join(',')).join('\r\n')+'\r\n');
}
const average=rows=>rows.reduce((a,b)=>a+b,0)/rows.length;
const pct=x=>(100*x).toFixed(2)+'%';
const table=rows=>[rows[0],rows[0].map((_,i)=>i?'---:':'---'),...rows.slice(1)]
  .map(row=>'| '+row.join(' | ')+' |').join('\n');
try {
  Math.random=stream(2301);
  const {STYLES,UPGRADE_DEFS,CONFIG}=await load('config');
  const {G,makeItem,startingHp,startingMana,createEmptyRun,activeSpirits}=await load('state');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn}=await load('combat');
  const {challengeReady}=await load('dummy');
  const {qualityId}=await load('data/chestRules');
  assert.equal(CONFIG.meta.activeMapId,'taoyuan');
  assert.equal(STYLES.length,8);
  const slots=['weapon','armor','trinket','shoes'];
  function run(style,dummy,variant='空面'){
    const id=style.id,level=dummy?3:1;
    const worn=slots.map(slot=>{
      const branch=slot==='shoes'&&variant==='降神鞋'?'avatar':id;
      return makeItem(qualityId('ty_'+branch+'_'+slot+'4',level));
    });
    const arts=dummy?['weapon4','armor4','weapon3'].map(p=>'ty_'+id+'_'+p):[];
    for(const u of UPGRADE_DEFS)G.save.upgrades[u.key]=dummy?u.max:0;
    G.save.dummyDefeated=false;G.save.worn=worn;
    G.save.techniques=G.save.unlockedTechniques=arts;
    const hp=startingHp(),mana=startingMana();
    G.run={...createEmptyRun(),active:!dummy,maxHp:hp,hp,mana,maxMana:mana,
      techniques:arts,equipped:Object.fromEntries(slots.map((slot,j)=>[slot,worn[j]]))};
    assert.equal(hp,dummy?30:20);assert.equal(challengeReady(),false);
    assert.equal(activeSpirits().length,arts.length);
    const outcomes=[];
    for(let i=0;i<N;i++){
      Math.random=stream(923917+4*973+(dummy?3:2)*281+Math.imul(i+1,27077));
      G.run.hp=hp;
      const s=startCombat({refId:dummy?'dummy':'ty_foe_c22',kind:dummy?'enemy':'gate',ring:2,tier:6},dummy);
      if(!i){
        assert.equal(s.dice.length,dummy?11:8);
        assert.equal(s.dice.filter(d=>d.spirit).length,arts.length);
        assert.equal(s.enemyMaxHp,dummy?65:32);
      }
      let rounds=0,first=0;
      while(!s.over&&rounds<60){
        prepareCombatRoll(s);
        const chosen=s.pending.hero.flatMap((d,j)=>{
          const canCrit=d.die.faces.some(f=>f.icon==='crit'||f.extra==='crit');
          const keep=d.face.icon==='crit'||d.face.extra==='crit';
          const change=!d.face.icon||(variant==='追暴'&&canCrit&&!keep);
          return change?[j]:[];
        });
        if(chosen.length&&variant!=='不投')rerollCombat(s,chosen);
        const r=rollTurn(s);rounds++;
        if(rounds===1)first=r.strike.raw;
      }
      assert.ok(s.over,'遇到超时，请单独检查');
      outcomes.push({ok:s.victory,rounds,hp:G.run.hp,first});
    }
    return outcomes;
  }
  // 只评判通关表现。双败打平，避免把更早阵亡算为快。
  function race(a,b){
    if(a.ok!==b.ok)return a.ok?1:-1;
    if(!a.ok)return 0;
    return Math.sign(b.rounds-a.rounds)||Math.sign(a.hp-b.hp);
  }
  function compare(left,right){
    let w=0,l=0,d=0,h=0,t=0,p=0;
    for(let i=0;i<N;i++){
      const a=left[i],b=right[i],r=race(a,b);
      if(r===1){
        w++;
        if(!b.ok)p++;else if(a.rounds!==b.rounds)t++;else h++;
      }else if(r===-1)l++;else d++;
    }
    const score=(w+d/2)/N;
    assert.equal(p+t+h,w);
    assert.equal(w+l+d,N);
    return {w,l,d,p,t,h,score};
  }
  const details=[],runs=[],summary=[];
  const sections=[
    '# 同敌竞速 · 八流派交叉比较',
    '这是同一敌人面前的通关表现比较。当前版本没有原生玩家对战。两边的封印、火层、格挡和追击均作用在各自的怪物战中，表中分数不能用来判断流派直接对打的胜负。',
    '以行流派对列流派。通关优先，双方均通关时先比回合少，再比结算前剩余气血多。若仍相同或双败，各得半分。表内为每 '+N+' 组配对的平均得分率。先比回合会偏向速杀，保命价值需结合通关率与耗血查看。'
  ];
  for(const dummy of [false,true]){
    const scene=dummy?'蓝装对桩':'白装对白虎';
    const data=STYLES.map(s=>run(s,dummy)),names=STYLES.map(s=>s.name);
    const pairs=data.map(a=>data.map(b=>compare(a,b)));
    const matrix=[['行对列',...names,'等权得分']],board=[];
    for(const [i,a] of data.entries()){
      const perf=pairs[i].filter((_,j)=>j!==i);
      const overall=average(perf.map(p=>p.score));
      matrix.push([names[i],...pairs[i].map((p,j)=>i===j?'—':pct(p.score)),pct(overall)]);
      for(const [j,p] of pairs[i].entries()){
        if(i===j)continue;
        assert(Math.abs(p.score+pairs[j][i].score-1)<1e-9);
        details.push({情境:scene,行流派:names[i],列流派:names[j],配对数:N,行胜:p.w,行负:p.l,平局:p.d,
          行独自通关:p.p,行凭回合胜:p.t,行凭余血胜:p.h,行得分率:pct(p.score)});
      }
      const won=a.filter(x=>x.ok),turns=average(a.map(x=>x.rounds)).toFixed(2);
      const remaining=won.length?average(won.map(x=>x.hp)).toFixed(2):'—';
      board.push({name:names[i],overall,rate:pct(won.length/N),turns,remaining});
      summary.push({情境:scene,流派:names[i],场次:N,通关数:won.length,通关率:pct(won.length/N),平均回合:turns,胜时平均余血:remaining,等权得分率:pct(overall)});
      a.forEach((x,j)=>runs.push({情境:scene,序号:j+1,流派:names[i],通关:+x.ok,回合:x.rounds,余血:x.hp}));
    }
    assert(Math.abs(average(board.map(x=>x.overall))-.5)<1e-10);
    board.sort((a,b)=>b.overall-a.overall);
    sections.push(dummy?'## 四阶蓝装对暴怒的练功桩':'## 四阶白装对白虎将军',
      dummy?'满修，30 点气血。同派四阶金武器、四阶金衣服、三阶金武器各提供一颗器灵骰。此处仅绕过挑战入口做计算，正常入口要求四阶金装齐全。':'零修炼，20 点气血，无器灵。两档均为同流派四件套。',
      table(matrix),table([['流派','等权得分','通关率','场均回合','胜时平均余血'],...board.map(x=>[x.name,pct(x.overall),x.rate,x.turns,x.remaining])]));
    const match=(a,b)=>pairs[names.indexOf(a)][names.indexOf(b)];
    const example=dummy?match('连击','灼烧'):match('降神','连击');
    sections.push(dummy?
      '连击对灼烧有 '+example.w+' 组领先，其中 '+example.t+' 组靠更早击倒练功桩。看生存则换一把尺子，灼烧胜时平均余血 '+board.find(x=>x.name==='灼烧').remaining+' 点，连击剩 '+board.find(x=>x.name==='连击').remaining+' 点。':
      '降神对连击有 '+example.w+' 组领先，其中 '+example.h+' 组是同回合通关、降神余血更多。降神的高分主要来自耗血少。因而竞速排名和单看平均回合会有差异。');
    console.log(scene,board);
  }
  sections.push('## 复跑和边界',
    '源版本 8921867。使用正式战斗模块，每轮至多将所有空面整批重投一次，保留单神符。两档各有 8 个流派，每派 '+N+' 场独立起局，合计 '+runs.length+' 场。每档重复使用同一批单局结果生成 28 组不同配对，镜像格反向显示。等权得分取其余七个流派的平均值。',
    '同序号重置为同一伪随机种子，和主报告一致。不同流派消耗的随机数数量不同，双方的敌方骰面并不保证一致。场均回合包括战败，余血采集于胜后调息前。样本中没有超过 60 回合的战斗。相近分数不宜作精细排名。',
    '[配对得分及判胜原因](./竞速配对.csv) · [流派汇总](./流派汇总.csv) · [逐场记录](./逐场记录.csv) · [模拟脚本](./竞速.mjs)',
    '在项目根目录执行 \u0060node reports/taoyuan/斗法重构评测-8921867/同敌竞速/竞速.mjs '+N+'\u0060 可复跑。');
  csv('竞速配对',details);csv('逐场记录',runs);csv('流派汇总',summary);
  if(process.argv.includes('--strategy')){
    const rows=[];
    for(const [id,variants] of [['crit',['不投','空面','追暴']],['fortune',['空面','降神鞋']]]){
      const style=STYLES.find(t=>t.id===id);
      for(const variant of variants){
        const sample=run(style,true,variant);
        rows.push({蓝装对桩:style.name,方式:variant,场次:N,通关率:pct(average(sample.map(x=>+x.ok))),
          场均回合:average(sample.map(x=>x.rounds)).toFixed(2),
          场均失血:average(sample.map(x=>30-x.hp)).toFixed(2),
          首轮原攻:average(sample.map(x=>x.first)).toFixed(2)});
      }
    }
    csv('策略补测',rows);
    sections.push('## 补测 · 操作与混穿的影响',
      '蓝装满修对桩，器灵保持原流派。追暴指每轮至多一次，将空面和所有能出暴击但未出暴击的骰子一并重投。降神鞋指只把运势鞋换为四阶蓝色降神鞋，仍只重投空面。补测的两个空面对照复现上表，其余三组另计，不计入竞速配对。',
      table([Object.keys(rows[0]),...rows.map(row=>Object.values(row))]),
      '运势穿降神鞋会在开局获得 18 星，立即吃满 10 攻和 6 盾。暴击流则可以通过主动重投有效面争取更多暴击。评估每套装备的上限时，应同时检查搭配和重投策略。',
      '[补测数据](./策略补测.csv)　复跑时在上方命令末尾加 `--strategy`。');
  }
  save('同敌竞速.md',sections.join('\n\n')+'\n');
}finally{Math.random=original;await server.close()}
