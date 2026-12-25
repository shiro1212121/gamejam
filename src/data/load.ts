import { migrateKeys, oldMapReference } from './migrateKeys';
import { migrateStoryMap } from './story';
import defaults from './game.json';
import { migratePatrols } from './migratePatrols';
import { migrateExpedition } from './migrateExpedition';
import { migrateMomentum } from './migrateMomentum';
import { migrateDuelConfig, migrateEnemyRules, migrateGearQuality, migrateGearGrowth } from './migrateDuel';
import { chestCap, defaultQuality, defaultTier } from './chestRules';
import { validateConfig } from './validate';
import type { GameConfig } from './types';

/** 编辑器草稿：只在浏览器本地生效，导出定稿后才会进仓库 / 随包发布 */
export const DRAFT_KEY = 'soushenbang-config-draft-v1';
export const SCHEMA_VERSION = 1;

/** 无效资源面原本就不命中，转成空面时保留面色和命中率。 */
export function cleanMoveFaces(die:GameConfig['diceDefs'][number]){
  if(!Array.isArray(die?.faces))return;
  for(const f of die.faces){
    if(f.icon!=='move')f.icon=null;
    delete f.extra;
  }
}

/** 旧草稿的固定攻击按期望值换成可见的六面骰。只迁移一次，不覆盖自定义骰面。 */
function migrateCombatDice(c:GameConfig) {
  const source=defaults as GameConfig;
  const seal=c.styles?.find(s=>s.id==='seal');
  if(seal?.desc==='每个封面让一枚敌骰失效，先封高伤再封盾。固定攻击仍会打来。'){
    seal.desc=source.styles.find(s=>s.id==='seal')!.desc;
  }
  const stockDie='ty_enemy_bash';
  const oldEnemies=(c.enemies||[]) as (GameConfig['enemies'][number]&{attack?:number})[];
  const oldGhosts=(c.ghosts||[]) as (GameConfig['ghosts'][number]&{attackBase?:number;attackPerPower?:number;attackCap?:number})[];
  for(const g of oldGhosts){
    // 仅靠携带装备和显式骰池的旅人不需要另外配成长骰。
    if(g.attackBase===undefined){
      g.diceBase??=0;
      g.dicePerPower??=0;
      g.diceCap??=0;
    }
  }
  if(!oldEnemies.some(e=>e.attack!==undefined)&&!oldGhosts.some(g=>g.attackBase!==undefined))return;
  if(!c.diceDefs.some(d=>d.id===stockDie))c.diceDefs.push(structuredClone(source.diceDefs.find(d=>d.id===stockDie)!));
  const previous:Record<string,string>={
    ty_enemy_drum:'attack,attack,crit,crit,attack+attack,attack+defense',
    ty_enemy_wall:'defense,defense,defense,defense,defense+defense,attack+defense',
    ty_enemy_crash:'attack,crit,crit+defense,attack+crit,crit+attack,crit+crit',
  };
  for(const d of c.diceDefs){
    if(!d.id||!previous[d.id]||!Array.isArray(d.faces))continue;
    if(d.faces.map(f=>[f.icon,f.extra].filter(Boolean).join('+')).join(',')!==previous[d.id])continue;
    if(d.faces.some(f=>f.color))continue;
    d.faces=structuredClone(source.diceDefs.find(x=>x.id===d.id)!.faces);
  }
  for(const e of oldEnemies){
    if(e.attack===undefined)continue;
    const count=Math.round(e.attack*(e.boss?1:c.rings?.[e.ring??0]?.mul??1));
    if(!Number.isSafeInteger(count)||count<0||count>256)throw new Error(e.id+' 旧攻击值无法转换为战斗骰');
    const extra=Array<string>(count).fill(stockDie);
    e.diceIds=[...(e.diceIds||[]),...extra];
    if(e.signature?.diceIds)e.signature.diceIds.push(...extra);
    e.retreatDamage??=Math.max(1,Math.round(count*.6));
    delete e.attack;
  }
  for(const g of oldGhosts){
    if(g.attackBase===undefined)continue;
    g.powerDieId??=stockDie;
    // 兼容旧版先取整再减半取整的强度档位。
    g.diceBase??=g.attackBase/2+.25;
    g.dicePerPower??=(g.attackPerPower??0)/2;
    g.diceCap??=Math.round((g.attackCap??0)/2);
    delete g.attackBase;delete g.attackPerPower;delete g.attackCap;
  }
}

/** 只迁移已知的旧桃源库。保留草稿自配的权重、数量、刷新方式和新选的库。 */
function migrateTaoyuanChests(c:GameConfig){
  const map=c.maps.find(m=>m.id==='taoyuan');
  if(!map)return;
  const stock=(defaults as GameConfig).maps.find(m=>m.id===map.id);
  const old:Record<string,string[][]>={
    a10:[['ty_trinket_II']],a12:[['ty_weapon_II']],
    b9:[['ty_get_ty_star','ty_get_ty_star_two']],b10:[['ty_armor_III'],['ty_trinket_III']],
  };
  for(const t of map.tiles||[]){
    const ref=stock?.tiles.find(a=>a.id===t.id&&a.ring===t.ring);
    if(!ref?.chestTier||!t.lootRolls?.length)continue;
    t.chestTier??=ref.chestTier;
    for(const [i,r] of t.lootRolls.entries()){
      if(!old[t.id]?.[i]?.includes(r.poolId))continue;
      const id=ref.lootRolls?.[i]?.poolId;
      if(id==='ty_trinket_I'&&!c.lootPools.some(p=>p.id===id)){
        const entries=c.lootPools.find(p=>p.id==='ty_trinket_A')?.entries.filter(e=>
          c.items.some(item=>item.id===e.itemId&&item.grade===1));
        if(entries?.length)c.lootPools.push({id,name:'Ⅰ · 饰品定向',entries:structuredClone(entries),favor:'fixed'});
      }
      if(id&&c.lootPools.some(p=>p.id===id))r.poolId=id;
    }
  }
  const net=c.items.find(i=>i.id==='ty_story_net');
  const art=c.techniques.find(t=>t.id==='art_fortune');
  if(net)net.chestRerolls??=1;
  if(art)art.chestRerolls??=1;
}

/**
 * 结构归一化：旧草稿（v0.8.x）里 ItemDef 还是单个内嵌 dice、没有骰子库 / 颜色预设 / 心法。
 * 这里就地补齐，让运行时代码只需要面对新结构；编辑器导出的 JSON 也是新结构。
 */
function normalizeConfig(c: GameConfig): GameConfig {
  // 旧版定稿及本地草稿只写了主标题。保留作者自行填写的名称。
  if (c.meta?.title === '搜神榜') c.meta.title = defaults.meta.title;
  const any = c as any;
  if (!Array.isArray(any.diceColors)) any.diceColors = [];
  if (!Array.isArray(any.diceDefs)) any.diceDefs = [];
  if (!Array.isArray(any.techniques)) any.techniques = [];
  if (!Array.isArray(any.lootPools)) any.lootPools = [];
  if (any.styles === undefined) any.styles = [];
  if (any.eventPools === undefined) any.eventPools = [];
  if (!any.dice) any.dice = { bare: {} };
  if (!any.dice.bare) any.dice.bare = {};
  if (!any.balance) any.balance = {};
  if (typeof any.balance.techniqueSlots !== 'number') any.balance.techniqueSlots = 0;
  if (!Array.isArray(any.balance.upgradeDefs)) any.balance.upgradeDefs = [];
  // 旧配置中的初始问答、词条及对应升级已停用。
  delete any.affixes;
  delete any.quiz;
  delete any.balance.affixSlots;
  delete any.balance.manaPillRestore;
  any.balance.upgradeDefs=any.balance.upgradeDefs.filter((u:any)=>u?.key!=='affix');
  const colorIds = new Set<string>(any.diceColors.map((x: any) => x?.id));
  // 新数据的流派色只来自显式着色，不能把徒手骰和空面染成首行的流派。
  const explicit = any.styles?.length > 0;
  const fallbackColor = explicit ? '' : colorIds.has('ash') ? 'ash' : (any.diceColors[0]?.id || '');
  const iconColor: Record<string, string> = {
    attack: 'red', defense: 'azure', move: 'jade', search: 'gold',
    heal: 'jade', crit: 'violet', energy: 'violet',
  };
  const paint = (def: any) => {
    if (!def || !Array.isArray(def.faces)) return;
    def.faces = def.faces.slice(0, 6).map((f: any) => {
      const icon = f?.icon ?? null;
      const want = f?.color || iconColor[icon] || 'ash';
      const extra = f?.extra != null ? { extra:f.extra } : {};
      if (explicit) return { icon, ...extra, ...(f?.color ? {color:f.color} : {}) };
      return { icon, ...extra, ...(colorIds.has(want) ? { color: want } : fallbackColor ? { color: fallbackColor } : {}) };
    });
    while (def.faces.length < 6) def.faces.push({ icon: null, ...(fallbackColor ? { color: fallbackColor } : {}) });
    if(def.type==='move')cleanMoveFaces(def);
  };
  for (const d of Object.values(any.dice.bare) as any[]) paint(d);
  for (const d of any.diceDefs) paint(d);

  // 旧内嵌骰 → 骰子库条目 + 装备上的 diceIds
  const used = new Set<string>(any.diceDefs.map((d: any) => d?.id).filter(Boolean));
  for (const it of any.items || []) {
    // 旧槽位 head（头部）已改为 shoes（鞋子）
    if (it.slot === 'head') it.slot = 'shoes';
    const legacy = it.dice;
    if (legacy) {
      const list = Array.isArray(legacy) ? legacy : [legacy];
      const ids: string[] = [];
      list.forEach((d: any, k: number) => {
        let id = `die_${it.id}${k ? `_${k + 1}` : ''}`;
        while (used.has(id)) id += '_x';
        used.add(id);
        const def = { ...d, id };
        paint(def);
        any.diceDefs.push(def);
        ids.push(id);
      });
      it.diceIds = ids;
      delete it.dice;
    }
    if (!Array.isArray(it.diceIds)) it.diceIds = [];
  }
  for (const e of any.enemies || []) {
    if (!Array.isArray(e.diceIds)) e.diceIds = [];
  }
  migrateCombatDice(c);
  for (const t of any.techniques) {
    if (!t.condition) t.condition = { kind: 'always' };
    if (!Array.isArray(t.effects)) t.effects = [];
  }

  // 只给没有斗法重骰字段的旧草稿补默认值，保留玩家显式设定的 0 和自配心法。
  if(any.balance.combatRerolls===undefined){
    const source=defaults as GameConfig;
    any.balance.combatRerolls=source.balance.combatRerolls;
    for(const t of c.techniques){
      const original=source.techniques.find(x=>x.id===t.id);
      if(original?.combatRerolls)t.combatRerolls??=original.combatRerolls;
      if(original?.rerollShield)t.rerollShield??=original.rerollShield;
    }
  }
  // 旧道具进度退役，暗门仍使用自己的 searchNeed。只补齐草稿没有的规则。
  const searchUpgrade=any.balance.upgradeDefs?.find(d=>d.key==='search');
  if(['每级每趟增加一次搜集重骰，整组重投，每次搜集限一次','每级每趟增加一次翻找。开箱可选骰，暗门和奇遇整组重投，每次限一次。'].includes(searchUpgrade?.desc))
    searchUpgrade.desc=defaults.balance.upgradeDefs.find(d=>d.key==='search').desc;
  const oldSearch=any.balance.chestQualityByHits===undefined;
  if(oldSearch)any.balance.chestQualityByHits=[...defaultQuality];
  // 缺少整套新版规则时，升级旧草稿；已有新表保持原样，交给校验器报告输入错误。
  if(!any.duel){
    any.duel=structuredClone(defaults.duel);
    // 原版桃溪按一颗攻击骰设计。只有沿用原装气血和骰池的敌人才跟随换档。
    const stock=defaults as GameConfig;
    if(c.maps.some(m=>m.id==='taoyuan')){
      if(!c.diceDefs.some(d=>d.id==='ty_enemy_paper')){
        const at=c.diceDefs.findIndex(d=>d.id.startsWith('ty_art_'));
        c.diceDefs.splice(at<0?c.diceDefs.length:at,0,structuredClone(stock.diceDefs.find(d=>d.id==='ty_enemy_paper')));
      }
      const prior:Record<string,[number,string,string?]>={
        ty_foe_a7:[5,'bash shell'],ty_wild_bean:[5,'tap bash'],ty_foe_a17:[8,'tap shell bash'],
        ty_wild_drift:[7,'claw shell tap'],ty_guard_bell:[7,'bash shell','bash bash shell'],
        ty_foe_a19:[11,'bash claw shell','drum claw bash shell']
      };
      const ids=(keys:string)=>keys.split(' ').map(x=>'ty_enemy_'+x).join(',');
      for(const e of c.enemies){
        const p=prior[e.id],ref=stock.enemies.find(x=>x.id===e.id);
        if(!p||!ref||e.hp!==p[0]||e.diceIds?.join(',')!==ids(p[1])||
            (p[2]&&e.signature?.diceIds?.join(',')!==ids(p[2])))continue;
        e.hp=ref.hp;e.diceIds=[...ref.diceIds];
        if(p[2])e.signature.diceIds=[...ref.signature.diceIds];
      }
    }
    any.balance.chestQualityByHits=[...defaults.balance.chestQualityByHits];
    for(const s of c.styles){
      const next=defaults.styles.find(x=>x.id===s.id);
      if(next)Object.assign(s,{name:next.name,desc:next.desc,unit:next.unit});
    }
    for(const it of c.items)if(it.styleId||it.slot==='backpack'){
      const ref=defaults.items.find(d=>d.id===it.id);
      if(ref)it.diceIds=[...(ref.diceIds||[])];
    }
    for(const d of Object.values(c.dice.bare)){
      d.color=c.duel.colors.white;
      if(d.type==='search')d.faces=d.faces.map(f=>f.icon==='search'?f:{icon:null});
    }
  }else{
    if(any.duel.enemyRules===undefined)migrateEnemyRules(c,defaults as GameConfig);
    migrateGearQuality(c,defaults as GameConfig);
    migrateGearGrowth(c,defaults as GameConfig);
  }
  for(const it of any.items||[])delete it.searchNeed;
  for(const [index,ring] of (any.rings||[]).entries())ring.chestGradeMax??=chestCap(ring,index);
  if(oldSearch)migrateTaoyuanChests(c);
  // 早期自定义地图直接在地块存放物品，转成等价的候选库。
  const poolIds = new Set<string>(any.lootPools.map((p: any) => p?.id).filter(Boolean));
  // 旧草稿（v0.11.x）用 layer/lane 表示地图坐标；现在是纯位置 col（列）/ row（行），无层级语义。
  const board = any.layout?.board;
  if (board) {
    if (typeof board.cols !== 'number' && typeof board.layers === 'number') { board.cols = board.layers; delete board.layers; }
    if (typeof board.rowCount !== 'number' && typeof board.laneCount === 'number') { board.rowCount = board.laneCount; delete board.laneCount; }
    if (typeof board.colGap !== 'number' && typeof board.layerGap === 'number') { board.colGap = board.layerGap; delete board.layerGap; }
    if (typeof board.rowGap !== 'number' && typeof board.laneGap === 'number') { board.rowGap = board.laneGap; delete board.laneGap; }
    if (Array.isArray(board.gateLayers)) { board.gateCols = board.gateLayers; delete board.gateLayers; }
  }
  for (const mp of any.maps || []) {
    for (const t of mp.tiles || []) {
      if (typeof t.col !== 'number' && typeof t.layer === 'number') { t.col = t.layer; delete t.layer; }
      if (typeof t.row !== 'number' && typeof t.lane === 'number') { t.row = t.lane; delete t.lane; }
      if (Array.isArray(t.loot) && !Array.isArray(t.lootRolls)) {
        const entries = new Map<string, number>();
        for (const l of t.loot) if (l?.id) entries.set(l.id, (entries.get(l.id) || 0) + 1);
        const n = t.loot.length;
        if (n && entries.size) {
          const pid = `pool_${mp.id}_${t.id}`;
          if (!poolIds.has(pid)) {
            any.lootPools.push({
              id: pid, name: `${t.id} · 旧掉落`,
              entries: [...entries].map(([itemId, count]) => ({ itemId, count, weight: 1 })),
            });
            poolIds.add(pid);
          }
          t.lootRolls = [{ poolId: pid, chance: 100, refresh: true }];
          t.lootMax = n;
        } else {
          t.lootRolls = [];
          t.lootMax = 0;
        }
        delete t.loot;
      }
      if (!Array.isArray(t.lootRolls)) t.lootRolls = [];
      if (typeof t.lootMax !== 'number') t.lootMax = 0;
      if(t.lootRolls.length&&t.chestTier===undefined)t.chestTier=defaultTier(t.ring);
      for (const r of t.lootRolls) {
        if (typeof r.chance !== 'number') r.chance = 100;
        if (typeof r.refresh !== 'boolean') r.refresh = true;
      }
      for (const d of t.doors || []) {
        if (typeof d.discoverBySearch !== 'boolean') d.discoverBySearch = false;
        // 搜集型暗门补一个默认发现进度，让编辑器里能直接看到 / 修改
        if (d.discoverBySearch && !(typeof d.searchNeed === 'number' && Number.isFinite(d.searchNeed) && d.searchNeed >= 1)) d.searchNeed = 8;
      }
    }
  }
  const reference=oldMapReference(c,defaults as GameConfig);
  migrateStoryMap(c,reference);
  // 早期草稿会在补随机对手和精英时先检查骰子是否齐备。
  if(c.balance.techniqueStartRing===undefined&&c.maps.some(m=>m.id==='taoyuan')){
    for(const d of (defaults as GameConfig).diceDefs){
      if(d.id?.startsWith('ty_art_')&&!c.diceDefs.some(x=>x.id===d.id))c.diceDefs.push(structuredClone(d));
    }
  }
  migrateExpedition(c,reference);
  migrateKeys(c,defaults as GameConfig);
  migrateMomentum(c,defaults as GameConfig);
  migrateDuelConfig(c,defaults as GameConfig);
  migrateTrainingConfig(c);
  migrateDiscoveries(c);
  migratePatrols(c,defaults as GameConfig);
  // 导出按字段顺序比较。先补齐旧版修行字段，再固定装备概率表的位置，保留自定义阈值。
  const {chestGearQuality=structuredClone(defaults.balance.chestGearQuality),...balance}=c.balance;
  c.balance={...balance,chestGearQuality};
  const chestTask=c.maps.find(m=>m.id==='taoyuan')?.mainStory?.tasks?.find(t=>t.id==='chest');
  if(chestTask?.goal==='遇上宝箱就搜一次。命中搜集面越多，品质越高。')
    chestTask.goal=defaults.maps.find(m=>m.id==='taoyuan').mainStory.tasks.find(t=>t.id==='chest').goal;
  const art=c.maps.find(m=>m.id==='taoyuan')?.mainStory?.tasks?.find(t=>t.id==='art');
  if(art?.goal==='在家园的经卷架，装上一门战斗中领悟的心法。'){
    const ref=defaults.maps.find(m=>m.id==='taoyuan').mainStory.tasks.find(t=>t.id==='art');
    art.goal=ref.goal;
    if(art.title==='现学现用')art.title=ref.title;
    if(art.record==='把对手的本事学到了手。')art.record=ref.record;
  }
  const path=c.balance.upgradeDefs.find(u=>u.key==='technique');
  if(path&&path.name==='心法'){
    path.name='器灵';
    path.desc=defaults.balance.upgradeDefs.find(u=>u.key==='technique').desc;
  }
  return c;
}

/** 旧草稿只有线性价格和单一门槛。替换旧制内容，保留个性化地图与剧情。 */
function migrateTrainingConfig(c:GameConfig) {
  const old=c.balance.upgradeDefs as unknown as {key:string;costBase?:number}[];
  const source=defaults as GameConfig;
  const legacy=!old.length||old.some(x=>x.key==='vault'||x.costBase!=null);
  const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
  for(const it of c.items||[])delete (it as any).upgradeTo;
  for(const m of c.maps||[]){
    delete (m as any).forgeCosts;
    delete (m as any).rareAttackLimit;
  }
  if(!legacy){
    // 旧的逐级价格草稿只补新节点，保留已编辑的价格和需求。
    if(!old.some(u=>u.key==='cooking'))c.balance.upgradeDefs.unshift(copy(source.balance.upgradeDefs.find(u=>u.key==='cooking')!));
    if(!old.some(u=>u.key==='recovery')){
      const index=source.balance.upgradeDefs.findIndex(u=>u.key==='recovery');
      c.balance.upgradeDefs.splice(index,0,copy(source.balance.upgradeDefs[index]));
    }
    return;
  }
  c.balance.upgradeDefs=copy(source.balance.upgradeDefs);
  const sweet=c.items.find(i=>i.id==='mana_pill');
  if(sweet?.name==='灵力丹')sweet.name='薄荷凉糖';
  const candyPool=c.lootPools.find(p=>p.id==='ty_get_灵力丹');
  if(candyPool?.name==='灵力丹')candyPool.name='含在嘴里的那块糖';
  delete (c.balance as any).rarePowerPerLevel;
  delete (c.balance as any).rareShareCap;
  for(const d of source.items.filter(i=>i.recipe)){
    if(!c.items.some(it=>it.id===d.id))c.items.push(copy(d));
  }
  const pearl=c.items.find(i=>i.id==='ty_pearl');
  if(pearl){pearl.refine=true;pearl.materialValue=0;}
  const map=c.maps.find(m=>m.id==='taoyuan');
  if(!map)return;
  const shipped=source.maps.find(m=>m.id===map.id);
  for(const tile of map.tiles){
    const ref=shipped.tiles.find(t=>t.id===tile.id);
    if(!ref)continue;
    if(tile.ring&&(tile.moveCost??1)===(['b14','c10'].includes(tile.id)?2:1))tile.moveCost=ref.moveCost;
    if(tile.id==='c15')tile.lootRolls=tile.lootRolls.filter(r=>r.poolId!=='ty_get_ty_pearl');
    if(tile.id==='b21'&&!tile.rewardRolls?.some(r=>r.poolId==='ty_get_ty_pearl'))
      (tile.rewardRolls??=[]).push(copy(ref.rewardRolls.find(r=>r.poolId==='ty_get_ty_pearl')));
  }
  for(const e of c.events)for(const opt of e.options)if(opt.items?.includes('ty_pearl')){
    opt.items=opt.items.map(id=>id==='ty_pearl'?'ty_star':id);
    if(opt.reply)opt.reply=opt.reply.replace('两粒桃核','两片月亮').replace('一颗桃核','一弯月牙');
  }
}

/** v18 只为旧草稿补一次领悟配置。修改过的敌人骰池和骰面留给作者。 */
function migrateDiscoveries(c:GameConfig) {
  const source=defaults as GameConfig;
  c.balance.cookingSurplus??=source.balance.cookingSurplus;
  if(c.balance.techniqueStartRing!==undefined)return;
  c.balance.techniqueStartRing=source.balance.techniqueStartRing;
  for(const u of c.balance.upgradeDefs){
    if(u.key==='technique'){
      u.costs[0]=0;
      u.needs[0]=[];
      if(u.desc==='每级增加一个可装配的心法槽')u.desc=source.balance.upgradeDefs.find(d=>d.key===u.key).desc;
    }
    if(u.key==='cooking'&&u.desc==='把酱油带回家后，向婶婶学做饭，家园添一座小灶')
      u.desc=source.balance.upgradeDefs.find(d=>d.key===u.key).desc;
  }
  const story=c.maps.find(m=>m.id==='taoyuan')?.mainStory;
  const task=story?.tasks?.find(t=>t.id==='art');
  if(task?.goal==='出门前在稻草人处开个心法槽，装上一门心法。'){
    const next=source.maps.find(m=>m.id==='taoyuan').mainStory.tasks.find(t=>t.id==='art');
    task.goal=next.goal;
    if(task.title==='临出门，学一门心法')task.title=next.title;
    if(task.record==='学会了一门心法。')task.record=next.record;
  }
  const oldHp:Record<string,number>={ty_foe_a19:13,ty_foe_b21:23,ty_foe_c22:36};
  for(const ref of source.enemies){
    const e=c.enemies.find(x=>x.id===ref.id);
    if(!e)continue;
    if(ref.boss&&e.hp===oldHp[e.id])e.hp=ref.hp;
    if(!ref.techniqueId||e.techniqueId||!c.techniques.some(t=>t.id===ref.techniqueId))continue;
    const original=ref.diceIds.map(id=>id.replace(/^ty_art_[a-z]+_/,'ty_enemy_'));
    if(e.diceIds?.length!==original.length||original.some((id,i)=>{
      const current=e.diceIds[i];
      if(current!==id&&current!==ref.diceIds[i])return true;
      const faces=c.diceDefs.find(d=>d.id===current)?.faces;
      const base=source.diceDefs.find(d=>d.id===current)?.faces;
      return !base||faces?.length!==base.length||faces.some((f,k)=>f.icon!==base[k].icon||
        f.extra!==base[k].extra||f.color!==base[k].color);
    }))continue;
    if(!ref.diceIds.every(id=>c.diceDefs.some(d=>d.id===id)))continue;
    e.diceIds=[...ref.diceIds];
    e.techniqueId=ref.techniqueId;
    e.techniqueChance??=ref.techniqueChance;
  }
}

/** 返回干净的副本：编辑器会直接 mutate config，绝不能让它改到随包默认对象 */
export function defaultConfig(): GameConfig {
  return normalizeConfig(JSON.parse(JSON.stringify(defaults)) as GameConfig);
}

export function parseConfig(text: string): GameConfig {
  const c = JSON.parse(text) as GameConfig;
  if (!c || typeof c !== 'object' || !Array.isArray(c.maps)) throw new Error('不是有效的游戏配置');
  if (c.schemaVersion !== SCHEMA_VERSION) throw new Error(`schemaVersion 应为 ${SCHEMA_VERSION}`);
  return normalizeConfig(c);
}

export function exportConfig(c: GameConfig): string {
  return JSON.stringify(c, null, 2) + '\n';
}

export function readDraft(): GameConfig | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? parseConfig(raw) : null;
  } catch { return null; }
}

export function saveDraft(c: GameConfig): void {
  localStorage.setItem(DRAFT_KEY, exportConfig(c));
}

export function clearDraft(): void {
  localStorage.removeItem(DRAFT_KEY);
}

/** 草稿与随包配置是否不同（用于编辑器显示「未导出」） */
export function isDraftDirty(c: GameConfig = readDraft() || defaultConfig()): boolean {
  return exportConfig(c) !== exportConfig(defaultConfig());
}

/** 随包入口只切换本页的配置来源，不会清除或覆盖编辑器草稿。 */
export const USE_BUNDLE=typeof location!=='undefined'&&new URLSearchParams(location.search).get('config')==='bundled';

function resolve(): { config: GameConfig; source: 'draft' | 'default' } {
  const draft = USE_BUNDLE ? null : readDraft();
  if (draft) {
    try {
      const errors = validateConfig(draft).filter(x => x.level === 'error');
      if (!errors.length) return { config: draft, source: 'draft' };
      console.warn('[config] 本地草稿有错，已回退到随包配置：', errors.slice(0, 5));
    } catch (e) {
      console.warn('[config] 本地草稿结构不完整，已回退到随包配置。', e);
    }
  }
  return { config: defaultConfig(), source: 'default' };
}

const resolved = resolve();
/** 运行时配置：进程内只读，编辑器改草稿后刷新游戏页才会生效 */
export const CONFIG: GameConfig = resolved.config;
export const CONFIG_SOURCE: 'draft' | 'default' = resolved.source;

export function activeMap(c: GameConfig = CONFIG) {
  return c.maps.find(m => m.id === c.meta.activeMapId) || c.maps[0];
}
