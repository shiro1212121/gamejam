/** 只在内存里试穿。确认经卷架、装备对比、斗法详情使用同一套来源与上限。 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

globalThis.localStorage={getItem:()=>null,setItem:()=>assert.fail('查看推荐不应存档')};
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
const load=name=>server.ssrLoadModule('/src/'+name+'.ts');
try {
  const {G,makeItem}=await load('state');
  const {ITEM_MAP,TECHNIQUES}=await load('config');
  const {buildSummary,compareBuild,styleStatus,techniquePanel}=await load('ui/buildAdvice');
  const {styleRanks}=await load('progression');
  const {combatDicePool}=await load('board');
  const {focusContent}=await load('ui/journal');
  const wear=(...ids)=>{G.save.worn=ids.map(id=>makeItem('ty_'+id));};
  const full=(style,grade)=>wear(...['weapon','armor','shoes','trinket'].map(slot=>style+'_'+slot+grade));
  const tryOn=id=>compareBuild(ITEM_MAP['ty_'+id],true).join('');
  const card=id=>{
    const html=techniquePanel().split('data-val="art_'+id+'"')[1];
    assert.ok(html,id);
    return html.split('</button>')[0];
  };
  const first=()=>techniquePanel().match(/data-val="art_([^"]+)"/)?.[1];
  const summary=()=>buildSummary(false);
  assert.equal(techniquePanel(),'');
  assert.match(focusContent(),/穿 1 件开启流派/);
  wear('counter_weapon1');
  const baseline=structuredClone(G.save);
  assert.match(tryOn('seal_shoes2'),/封骰上限 无 → 1.*缺少封印图标 · 暂不可触发/s);
  assert.deepEqual(G.save,baseline);
  let missing=0;
  for(const id of ['combo','crit','ward','counter','seal','poison','avatar','fortune']){
    for(const slot of ['shoes','trinket'])for(const grade of [1,2,3,4]){
      wear(id+'_'+slot+grade);
      const msg=styleStatus(styleRanks()[0]);
      if(['counter','ward'].includes(id))assert.match(msg,/每场 1 次/);
      else {assert.match(msg,/暂不可触发/);missing++;}
    }
  }
  assert.equal(missing,48);
  wear('story_moon');
  assert.match(summary(),/可跨轮攒至 3 星/);
  assert.doesNotMatch(summary(),/暂不可触发/);

  G.save.unlockedTechniques=TECHNIQUES.map(t=>t.id);
  G.save.upgrades.technique=1;
  wear('ward_shoes1');
  G.save.techniques=['art_ward'];
  assert.match(card('ward'),/缺少蓝面.*转伤上限 2 → 4/s);
  assert.match(summary(),/每场 1 次/);
  const styles=styleRanks();
  assert.match(styleStatus(styles[0],{styles,dice:combatDicePool(),limitedWard:true,wardUsed:true}),/已用完/);
  assert.match(tryOn('ward_trinket1'),/每轮可转攻/);
  assert.match(card('avatar'),/主效果暂不可触发.*主动重投每批 \+2 盾/s);
  assert.match(card('fortune'),/主效果暂不可触发.*每场多 1 次斗法重投.*每趟多 1 次翻找重投/s);
  assert.match(card('seal'),/替换锅盖护身经/);
  wear('counter_weapon1');
  assert.equal(first(),'counter');
  assert.match(tryOn('counter_weapon2'),/试穿后推荐 · 锅盖护身经/);
  assert.equal(first(),'counter','试穿建议不改变当前装备');
  wear('counter_weapon2');
  assert.equal(first(),'ward');
  assert.match(card('ward'),/未穿叠盾装备/);
  assert.match(tryOn('combo_weapon2'),/锅盖护身经 · 缺少蓝面/);
  assert.match(tryOn('ward_shoes3'),/每场 1 次/);
  assert.equal(techniquePanel().match(/<em>[^<]*推荐<\/em>/g).length,2);
  assert.equal(techniquePanel().match(/data-act="technique"/g).length,TECHNIQUES.length);
  G.save.techniques=[];
  wear('combo_weapon1');
  assert.match(card('combo'),/最多 1 个金面 · 主效果暂不可触发/);
  assert.match(tryOn('combo_shoes1'),/留金.*最多追投 1 枚/s);
  wear('combo_weapon1','combo_shoes1');
  assert.match(card('combo'),/连击追骰凑双金/);
  assert.match(card('combo'),/上限 2 → 3，当前最多 1/);
  wear('crit_weapon1');
  assert.match(card('combo'),/暴伤追骰凑双金/);
  wear('fortune_weapon4');
  assert.match(card('fortune'),/最多 6 个星图标/);
  wear('avatar_weapon1','crit_shoes1');
  assert.match(card('crit'),/神临后可掷出暴击/);
  full('crit',3);
  assert.match(card('crit'),/暴击骰上限 4 → 8，当前最多 4/);
  assert.match(tryOn('ward_shoes1'),/失去 4 件 · 连续 1 轮/);
  full('combo',1);
  assert.match(tryOn('ward_shoes1'),/失去 4 件 · 第 2 轮加投/);
  full('avatar',3);
  assert.match(card('fortune'),/补 1 星不足以单独起盾/);
  assert.match(card('avatar'),/神临时仍可加攻/);
  assert.match(tryOn('fortune_shoes3'),/失去 4 件 · 神临每 2 枚/);
  G.save.worn=[makeItem('@箱6_ty_ward_armor1')];
  assert.match(summary(),/每轮可转攻 · 常规骰面最多 2 盾/);
  assert.match(card('ward'),/最多 1 个蓝面 · 主效果暂不可触发/);
  wear('poison_weapon1');
  assert.equal(first(),'poison');
  wear('seal_weapon1');
  assert.equal(first(),'seal');
  G.run.active=true;
  G.run.techniques=['art_avatar'];
  assert.match(techniquePanel(),/disabled/);
  assert.doesNotMatch(techniquePanel(),/data-val="art_seal"|<em>/);
  console.log('试穿来源、鞋饰散件、心法推荐、实穿档位、神临与追投、野外锁定通过');
} finally {
  await server.close();
}
