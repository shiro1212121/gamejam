/**
 * 仓库根运行 node reports/taoyuan/调息影响测试/first-upgrade.mjs [每系地图数]
 * 首趟自动出发，空手只比较两种回血规则。交酱油后各系一阶原款武器、衣服等权，
 * 固定 8 灵钱、1 桃丝的首笔预算。旧免费 4 仅还原回血，其他战斗规则都用当前版。
 * 只测战损，不开箱、不计奇遇、食物和战利品，不撤退，不换装。重复经过同格只打一次。
 * 到达是活着进终点，过关是击败石狮（首趟为抵达渡口），不计石狮战后的回血。
 */
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createServer} from 'vite';

const n=Number(process.argv[2]||1024);
assert.ok(Number.isSafeInteger(n)&&n>0);
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
const original=Math.random;
function seed(x){
  Math.random=()=>{
    x=x+0x6d2b79f5|0;
    let y=Math.imul(x^x>>>15,1|x);
    y^=y+Math.imul(y^y>>>7,61|y);
    return ((y^y>>>14)>>>0)/4294967296;
  };
}
try{
  const {G,makeItem,startingHp}=await load('state');
  const {activeMap,BASE,STYLES}=await load('config');
  const {instantiateBoard,entryCost,linkBlocked}=await load('board');
  const {combatRetries,payUpgrade,recoveryOnClaim}=await load('progression');
  const {startCombat,prepareCombatRoll,rerollCombat,rollTurn}=await load('combat');
  const map=activeMap(),base=structuredClone(G.save),errand=map.mainStory.paths.errand;
  assert.equal(map.id,'taoyuan');
  const plans=['none','recovery','health','rare','old'].map((key,i)=>{
    G.save=structuredClone(base);
    G.save.materials=8;
    G.save.stock[1]=1;
    if(i>0&&i<4)assert.ok(payUpgrade(key));
    return {key,name:['不花','调息一','强身一','练剑一','旧免费4'][i],upgrades:G.save.upgrades,
      money:8-G.save.materials,silk:1-G.save.stock[1],hp:startingHp(),tries:combatRetries()};
  });
  const rows=new Map();
  function duel(t,x){
    seed(x);
    const c=startCombat(t);
    while(!c.over){
      assert.ok(c.turn<=100);
      prepareCombatRoll(c);
      const blanks=c.pending.hero.flatMap((d,k)=>d.face.icon||d.face.extra?[]:[k]);
      if(c.rerollsLeft&&blanks.length)rerollCombat(c,blanks);
      rollTurn(c);
    }
    return c.victory;
  }
  function trip(route,path,style,i){
    const r=G.run,tiles=path.map(id=>r.board.find(t=>t.defId===id));
    for(const [j,t] of tiles.entries())if(j){
      const from=tiles[j-1];
      assert.ok(from.links.includes(t.id)&&!linkBlocked(from.id,t.id));
    }
    // 徒步每投至少 1 点。即使全空也不会耗尽灵力，所以不需要模拟省灵或枯竭。
    assert.ok(BASE.moveRollBase>=1&&BASE.manaCostCombat===0);
    assert.ok(tiles.slice(1).reduce((v,t)=>v+entryCost(t),0)*BASE.manaCostMove<r.maxMana);
    const target=tiles.at(-1),road=[...new Set(tiles)].filter(t=>['enemy','ghost'].includes(t.kind));
    assert.equal(target.kind,style?'gate':'extract');
    r.equipped=style?{weapon:makeItem('ty_'+style.id+'_weapon1'),armor:makeItem('ty_'+style.id+'_armor1')}:{};
    for(const p of plans){
      if(!style&&p.money)continue;
      G.save.upgrades=p.upgrades;
      r.hp=r.maxHp=p.hp;
      let healed=0;
      // 每格重置战斗随机流。不同升级的重投次数不会改变下一战的起始种子。
      const fight=t=>duel(t,Math.imul(i+1,19349663)+Math.imul(t.id+1,73856093));
      for(const t of road){
        if(!fight(t))break;
        const gain=p.key==='old'?Math.min(4,r.maxHp-r.hp):recoveryOnClaim();
        healed+=gain;r.hp+=gain;
      }
      const hp=r.hp,pass=hp>0&&(!style||fight(target));
      const cuts=[['全部','全部'],['全部',road.length]];
      if(style)cuts.push([style.name,'全部']);
      for(const [kind,count] of cuts){
        const key=[route,kind,count,p.name,p.money,p.silk,p.hp,p.tries].join(',');
        if(!rows.has(key))rows.set(key,{out:0,in:0,pass:0,hp:0,healed:0,battles:0});
        const a=rows.get(key);
        a.out++;a.in+=Number(hp>0);a.pass+=Number(pass);a.hp+=hp;
        a.healed+=hp>0?healed:0;a.battles+=road.length;
      }
    }
  }
  for(let i=0;i<n*STYLES.length;i++){
    G.save=structuredClone(base);
    seed(171223+i);instantiateBoard(0);
    trip('首趟空手买酱油',errand,null,i);
    G.save=structuredClone(base);
    G.save.runs=1;G.save.story.done.push('soy');G.save.exploredTiles[map.id]=[...errand];
    seed(271223+i);instantiateBoard(0);
    const style=STYLES[i%STYLES.length];
    trip('石狮直达','a0 a1 a2 a3 a4 a5 a6 a17 a18 a19'.split(' '),style,i);
    trip('绕荷塘与茶摊','a0 a1 a2 a3 a4 a5 a6 a7 a21 a22 a6 a5 a4 a14 a15 a16 a18 a19'.split(' '),style,i);
  }
  const avg=(x,y)=>y?(x/y).toFixed(2):'';
  const csv=['路线,武衣流派,终点前战斗场数,方案,灵钱花费,桃丝花费,满血,每战重投,出发数,到达数,通过数,到达率%,通过率%,到达后通过率%,到达均血,到达者沿途平均有效回血,路线平均战斗数不含终点'];
  for(const [key,a] of rows)csv.push([key,a.out,a.in,a.pass,avg(100*a.in,a.out),avg(100*a.pass,a.out),
    avg(100*a.pass,a.in),avg(a.hp,a.in),avg(a.healed,a.in),avg(a.battles,a.out)].join(','));
  writeFileSync(new URL('first-upgrade.csv',import.meta.url),'\uFEFF'+csv.join('\r\n')+'\r\n');
  console.log(csv.filter((line,i)=>!i||line.includes(',全部,全部,')).join('\n'));
}finally{Math.random=original;await server.close();}
