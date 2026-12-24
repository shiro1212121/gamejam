import { isItemSign } from '../art/itemSigns';
import { checkContent } from './checkContent';
import { catalog } from '../art/refs';
import { castSheets } from '../art/cast';
import type { GameConfig, MapDef } from './types';
import type { FormulaTerm, TechniqueCondition, TechniqueDef } from '../types';

export interface ConfigIssue {
  level: 'error' | 'warn';
  scope: string;
  msg: string;
}

const EFFECTS = ['heal', 'mana', 'loot', 'material', 'damage', 'nothing'];
const KINDS = ['start', 'empty', 'enemy', 'ghost', 'event', 'gate', 'extract'];
const ITEM_KINDS = ['equipment', 'material', 'consumable', 'quest'];
const SLOTS = ['weapon', 'armor', 'shoes', 'trinket', 'backpack'];
const FACE_KINDS = ['attack', 'defense', 'move', 'search', 'heal', 'crit', 'energy', 'critUp', 'poison', 'seal', 'star'];
const DICE_TYPES = ['attack', 'defense', 'move', 'search'];
const CMP = ['>=', '==', '<='];
const OPS = ['+', '-', '*', '/'];
const TERM_KINDS = ['const', 'icon', 'color'];
const TECH_EFFECTS = ['damage', 'shield'];
const UPGRADE_KEYS = ['bag','health','recovery','rare','technique','search','mana','cooking'];
/** id 里这些字符会破坏编辑器绑定路径 / 连线键 / data 属性；中文是允许的 */
const RISKY_ID = /[.\s|>"'<]/;
/** 美术资源路径：public 下的 art/**.png|webp|jpg|jpeg|gif */
const ART_PATH_RE = /^art\/[a-z0-9/_-]+\.(png|webp|jpe?g|gif)$/;
const isArtPath = (p: unknown): p is string => typeof p === 'string' && ART_PATH_RE.test(p);

/** 配置校验：编辑器实时显示问题，运行时用来拒绝坏草稿 */
export function validateConfig(c: GameConfig): ConfigIssue[] {
  const out: ConfigIssue[] = [];
  const err = (scope: string, msg: string) => out.push({ level: 'error', scope, msg });
  const warn = (scope: string, msg: string) => out.push({ level: 'warn', scope, msg });
  if (!c || typeof c !== 'object') { err('config', '配置不是对象'); return out; }
  if (c.schemaVersion !== 1) err('config', `schemaVersion 应为 1，当前 ${c.schemaVersion}`);

  const ids = <T extends { id?: string }>(arr: T[] | undefined, scope: string): Set<string> => {
    const s = new Set<string>();
    if (!Array.isArray(arr)) { err(scope, '缺少数组'); return s; }
    for (const x of arr) {
      const id = x?.id;
      if (!id) { err(scope, '存在没有 id 的条目'); continue; }
      if (s.has(id)) err(scope, `id 重复：${id}`);
      if (RISKY_ID.test(id)) warn('id 规范', `${id} 含 . 空格 | > 或引号等字符，会破坏编辑器路径 / 连线键；建议英文、数字、下划线`);
      s.add(id);
    }
    return s;
  };
  const itemIds = ids(c.items, '道具');
  const enemyIds = ids(c.enemies, '敌人');
  const ghostIds = ids(c.ghosts, '心魔');
  const eventIds = ids(c.events, '事件');
  const mapIds = ids(c.maps, '地图');
  const colorIds = ids(c.diceColors, '颜色预设');
  const diceIds = ids(c.diceDefs, '骰子');
  const poolIds = ids(c.lootPools, '道具库');
  ids(c.techniques, '怪物招式');
  ids(c.styles ?? [], '流派');
  ids(c.eventPools ?? [], '事件池');
  const ringCount = Array.isArray(c.rings) ? c.rings.length : 0;

  // ---- 骰面颜色预设 / 骰子库 / 基础骰
  for (const col of c.diceColors || []) {
    if (!col.name) err('颜色预设', `${col.id} 没有名称`);
    if (!/^#[0-9a-fA-F]{6}$/.test(col.hex || '')) err('颜色预设', `${col.id} 的色值必须是 #rrggbb`);
  }
  const checkFaces = (scope: string, id: string, faces: any, type:string) => {
    if (!Array.isArray(faces) || faces.length !== 6) { err(scope, `${id} 必须是 6 面（3D 骰动画依赖）`); return; }
    faces.forEach((f: any, i: number) => {
      if(type==='move'&&((f.icon!=null&&f.icon!=='move')||f.extra!=null))
        err(scope,`${id} 第 ${i+1} 面只能是移动或空面，不能带副图标`);
      if (f.icon != null && !FACE_KINDS.includes(f.icon)) err(scope, `${id} 第 ${i + 1} 面图标非法：${f.icon}`);
      if (f.extra!=null && (!f.icon||!FACE_KINDS.includes(f.extra))) err(scope, `${id} 第 ${i + 1} 面的第二图标非法`);
      if (f.color && !colorIds.has(f.color)) err(scope, `${id} 第 ${i + 1} 面引用了不存在的颜色预设 ${f.color}`);
    });
  };
  for (const d of c.diceDefs || []) {
    if (!d.name) err('骰子', `${d.id} 没有名称`);
    if (!DICE_TYPES.includes(d.type)) err('骰子', `${d.id} 的类型非法：${d.type}`);
    checkFaces('骰子', d.id, d.faces, d.type);
  }
  for (const type of ['attack', 'defense', 'move', 'search'] as const) {
    const d = c.dice?.bare?.[type];
    if (!d || d.faces?.length !== 6) err('骰面', `基础骰 ${type} 必须是 6 面`);
    else checkFaces('骰面', `基础骰 ${type}`, d.faces,type);
  }

  // ---- 道具
  const combatDiceIds=new Set((c.diceDefs||[]).filter(d=>d.type==='attack'||d.type==='defense').map(d=>d.id));
  const checkDiceRefs = (scope: string, id: string, list: any,combatOnly=false) => {
    if (!Array.isArray(list)) return;
    for (const did of list) {
      if (!diceIds.has(did)) err(scope, `${id} 引用了不存在的骰子 ${did}`);
      else if(combatOnly&&!combatDiceIds.has(did))warn(scope,`${id} 的 ${did} 是资源骰，战斗时会忽略`);
    }
  };
  for (const it of c.items || []) {
    if (!it.name) err('道具', `${it.id} 没有名称`);
    if (!ITEM_KINDS.includes(it.kind)) err('道具', `${it.id} 的 kind 非法：${it.kind}`);
    if (it.kind === 'equipment' && it.slot && !SLOTS.includes(it.slot)) err('道具', `${it.id} 的 slot 非法`);
    checkDiceRefs('道具', it.id, it.diceIds);
    for (const k of ['w', 'h'] as const) {
      if (it[k] !== undefined && (it[k]! < 1 || it[k]! > 4)) err('道具', `${it.id} 的 ${k} 应在 1..4`);
    }
    if (it.slot === 'backpack') {
      for (const k of ['bagCols', 'bagRows'] as const) {
        if (it[k] === undefined) err('道具', `${it.id} 是背包道具，必须填 ${k}（背包列数 / 行数）`);
        else if (!(it[k]! >= 1 && it[k]! <= 8)) err('道具', `${it.id} 的 ${k} 应在 1..8`);
      }
    } else if (it.bagCols !== undefined || it.bagRows !== undefined) {
      warn('道具', `${it.id} 不是背包道具（slot 非 backpack），bagCols / bagRows 不会生效`);
    }
  }
  if (Array.isArray(c.balance?.initialStash)) {
    for (const id of c.balance.initialStash) if (!itemIds.has(id)) err('数值', `初始装备引用了不存在的道具 ${id}`);
  }
  if (!Number.isSafeInteger(c.balance?.techniqueSlots)||c.balance.techniqueSlots<0)err('数值','额外器灵槽必须是非负整数');
  if (!Number.isSafeInteger(c.balance?.cookingSurplus)||c.balance.cookingSurplus<1)err('数值','备餐要求的富余桃丝至少为 1 份');
  if (!Number.isSafeInteger(c.balance?.techniqueStartRing)||c.balance.techniqueStartRing<0)err('数值','怪物招式起始圈层必须是非负整数');
  const upgKeys = new Set<string>();
  for (const u of c.balance?.upgradeDefs || []) {
    if (!UPGRADE_KEYS.includes(u.key)) err('数值', `升级项 key 非法：${u.key}`);
    if (upgKeys.has(u.key)) err('数值', `升级项 key 重复：${u.key}`);
    upgKeys.add(u.key);
    if(u.key==='technique'&&(u.costs?.[0]!==0||u.needs?.[0]?.length!==0))err('修行','获得金装后首槽免费，第一级不能收费');
    if (u.max!==(u.key==='cooking'?1:u.key==='search'?2:u.key==='recovery'?4:3) || !Array.isArray(u.costs) || u.costs.length!==u.max ||
        u.costs.some(n=>!Number.isSafeInteger(n)||n<0))err('数值',u.key+' 需要完整的逐级灵钱价格');
  }
  for(const key of UPGRADE_KEYS)if(!upgKeys.has(key))err('数值','缺少升级项 '+key);

  // ---- 道具库：多组「道具 / 个数 / 权重」
  for (const p of c.lootPools || []) {
    if (!p.name) err('道具库', `${p.id} 没有名称`);
    if (!Array.isArray(p.entries) || !p.entries.length) { err('道具库', `${p.id} 至少要有一组道具信息`); continue; }
    for (const [i, e] of p.entries.entries()) {
      if (!itemIds.has(e.itemId)) err('道具库', `${p.id} 第 ${i + 1} 组引用了不存在的道具 ${e.itemId}`);
      if (!(e.count >= 1) || !Number.isInteger(e.count)) err('道具库', `${p.id} 第 ${i + 1} 组的个数必须是 ≥1 的整数`);
      if (!(e.weight > 0)) err('道具库', `${p.id} 第 ${i + 1} 组的权重必须 >0`);
    }
  }

  // ---- 怪物招式：条件树 / 公式效果
  const checkCond = (id: string, n: TechniqueCondition | undefined, depth = 0): void => {
    if (!n || depth > 8) { err('怪物招式', `${id} 的条件缺失或嵌套过深`); return; }
    if (n.kind === 'always') return;
    if (n.kind === 'icon' || n.kind === 'color') {
      if (!CMP.includes(n.cmp)) err('怪物招式', `${id} 条件的比较符非法：${n.cmp}`);
      if (!(n.n >= 0)) err('怪物招式', `${id} 条件的数量必须 ≥0`);
      if (n.kind === 'icon' && n.icon !== 'blank' && !FACE_KINDS.includes(n.icon))
        err('怪物招式', `${id} 条件引用了非法图标 ${n.icon}`);
      if (n.kind === 'color' && !colorIds.has(n.color))
        err('怪物招式', `${id} 条件引用了不存在的颜色预设 ${n.color}`);
      return;
    }
    if (n.kind === 'and' || n.kind === 'or') {
      if (!Array.isArray(n.children) || !n.children.length) { err('怪物招式', `${id} 的 ${n.kind} 条件组没有子条件`); return; }
      for (const ch of n.children) checkCond(id, ch, depth + 1);
      return;
    }
    if (n.kind === 'not') { checkCond(id, n.child, depth + 1); return; }
    err('怪物招式', `${id} 的条件类型非法：${(n as any).kind}`);
  };
  const checkTerm = (id: string, t: FormulaTerm, i: number): void => {
    if (!OPS.includes(t.op)) err('怪物招式', `${id} 第 ${i + 1} 项的运算符非法`);
    if (!TERM_KINDS.includes(t.kind)) { err('怪物招式', `${id} 第 ${i + 1} 项类型非法：${t.kind}`); return; }
    if (t.kind === 'const') {
      if (typeof t.value !== 'number' || !Number.isFinite(t.value)) err('怪物招式', `${id} 第 ${i + 1} 项缺少数值`);
      else if (i > 0 && t.op === '/' && t.value === 0) err('怪物招式', `${id} 第 ${i + 1} 项除以 0`);
    }
    if (t.kind === 'icon' && t.icon !== 'blank' && !FACE_KINDS.includes(t.icon || ''))
      err('怪物招式', `${id} 第 ${i + 1} 项引用了非法图标 ${t.icon}`);
    if (t.kind === 'color' && !colorIds.has(t.color || ''))
      err('怪物招式', `${id} 第 ${i + 1} 项引用了不存在的颜色预设 ${t.color}`);
  };
  for (const t of c.techniques || []) {
    if (!t.name) err('怪物招式', `${t.id} 没有名称`);
    checkCond(t.id, t.condition);
    if (!Array.isArray(t.effects) || !t.effects.length) { err('怪物招式', `${t.id} 没有效果`); continue; }
    t.effects.forEach((e, j) => {
      if (!TECH_EFFECTS.includes(e.type)) err('怪物招式', `${t.id} 第 ${j + 1} 个效果类型非法：${e.type}`);
      if (!Array.isArray(e.terms) || !e.terms.length) { err('怪物招式', `${t.id} 第 ${j + 1} 个效果没有公式项`); return; }
      e.terms.forEach((term, i) => checkTerm(t.id, term, i));
    });
  }

  // ---- 敌人 / 心魔 / 事件
  for (const e of c.enemies || []) {
    if (!(e.hp > 0) || !Number.isSafeInteger(e.retreatDamage??1) || (e.retreatDamage??1)<0) err('敌人', `${e.id} 的生命值或撤退扣血非法`);
    checkDiceRefs('敌人', e.id, e.diceIds,true);
    if (!e.diceIds?.length) warn('敌人', `${e.id} 没有配置骰子，战斗时会退回徒手基础骰`);
    for (const id of (e as any).rewards || []) if (!itemIds.has(id)) err('敌人', `${e.id} 奖励引用了不存在的道具 ${id}`);
  }
  for (const g of c.ghosts || []) {
    for (const id of g.gear || []) if (!itemIds.has(id)) err('心魔', `${g.id} 构筑引用了不存在的道具 ${id}`);
    for (const id of g.rewards || []) if (!itemIds.has(id)) err('心魔', `${g.id} 掉落引用了不存在的道具 ${id}`);
    checkDiceRefs('心魔', g.id, g.diceIds,true);
    if (!(g.hpCap > 0) || ![g.diceBase,g.dicePerPower,g.diceCap].every(x=>Number.isFinite(x)&&x>=0)
      || !Number.isSafeInteger(g.diceCap) || g.diceCap>256) err('心魔', `${g.id} 的生命上限、成长骰系数或数量上限非法`);
    if(g.powerDieId&&!combatDiceIds.has(g.powerDieId))
      err('心魔', `${g.id} 的成长骰必须是战斗骰`);
  }
  for (const ev of c.events || []) {
    if (!ev.options?.length) err('事件', `${ev.id} 没有选项`);
    for (const o of ev.options || []) if (!EFFECTS.includes(o.effect)) err('事件', `${ev.id} 的 effect 非法：${o.effect}`);
  }

  // ---- 地图
  if (!c.maps?.length) err('地图', '至少要有一张地图');
  if (c.meta?.activeMapId && !mapIds.has(c.meta.activeMapId)) err('地图', `activeMapId 指向不存在的地图 ${c.meta.activeMapId}`);
  for (const m of c.maps || []) validateMap(m, c, { err, warn, itemIds, enemyIds, ghostIds, eventIds, poolIds, ringCount });

  if(!out.some(i=>i.level==='error'))checkContent(c,err,warn);

  // ---- 美术路径（只校验格式，不校验文件是否存在：编辑器里可能先填后放图）
  const heroArt = c.layout?.board?.heroArt;
  if (heroArt !== undefined && !isArtPath(heroArt))
    err('布局', `玩家立绘路径非法：${heroArt}`);
  const sceneArt = c.layout?.board?.sceneArt;
  if (sceneArt !== undefined && !isArtPath(sceneArt))
    err('布局', `场景底图路径非法：${sceneArt}`);
  const iconFields: [string, string, any][] = [
    ...(c.items || []).map(it => ['道具', it.id, it] as [string, string, any]),
    ...(c.enemies || []).map(e => ['敌人', e.id, e] as [string, string, any]),
    ...(c.ghosts || []).map(g => ['心魔', g.id, g] as [string, string, any]),
  ];
  for (const [scope, id, def] of iconFields) {
    const icon = def?.icon;
    if (typeof icon === 'string' && icon.startsWith('item/') && (scope!=='道具'||!isItemSign(icon)))
      err(scope, `${id} 的内置道具图标无效：${icon}`);
    if (typeof icon === 'string' && icon.startsWith('art/') && !isArtPath(icon))
      err(scope, `${id} 的图标路径非法：${icon}`);
  }
  for(const group of ['overrides','portraits'] as const){
    const vals=c.assets?.[group];
    if(vals===undefined)continue;
    if(!vals||typeof vals!=='object'||Array.isArray(vals)){err('美术资源',`assets.${group} 必须是对象`);continue;}
    for(const [key,value] of Object.entries(vals)){
      if(value===undefined||value==='')continue;
      if(group==='overrides'&&!Object.hasOwn(catalog,key))err('美术资源',`未定义的部件 ${key}`);
      if(group==='portraits'&&!enemyIds.has(key)&&!ghostIds.has(key))warn('美术资源',`立绘没有对应敌人或旅人 ${key}`);
      if(!isArtPath(value))err('美术资源',`部件 ${key} 的路径无效 ${value}`);
      else if(group==='overrides'&&castSheets[value])err('美术资源',`${key} 需要单幅立绘，请把四姿势图集配置到敌人或旅人`);
    }
  }
  const diceFaces = c.assets?.diceFaces;
  if (diceFaces !== undefined) {
    if (!diceFaces || typeof diceFaces !== 'object' || Array.isArray(diceFaces)) {
      err('美术资源', 'assets.diceFaces 必须是对象');
    } else {
      for (const [kind, p] of Object.entries(diceFaces)) {
        if (typeof p==='string'&&p.startsWith('art/dice/taoyuan/'))err('美术资源',`${kind} 需要平面图案，不能使用整骰`);
        if (!FACE_KINDS.includes(kind)) err('美术资源', `骰面美术引用了非法骰面类型 ${kind}`);
        if (p !== undefined && p !== '' && !isArtPath(p)) err('美术资源', `骰面 ${kind} 的美术路径非法：${p}`);
      }
    }
  }
  return out;
}

function validateMap(
  m: MapDef, c: GameConfig,
  ctx: {
    err: (s: string, m: string) => void; warn: (s: string, m: string) => void;
    itemIds: Set<string>; enemyIds: Set<string>; ghostIds: Set<string>;
    eventIds: Set<string>; poolIds: Set<string>; ringCount: number;
  },
): void {
  const { err, warn, itemIds, enemyIds, ghostIds, eventIds, poolIds, ringCount } = ctx;
  const scope = `地图·${m.name || m.id}`;
  const tiles = m.tiles || [];
  const byId = new Map(tiles.map(t => [t.id, t]));
  if (tiles.length !== byId.size) err(scope, '存在重复格子 id');
  if (!byId.has(m.startTileId)) err(scope, `起点 ${m.startTileId} 不存在`);
  else if (byId.get(m.startTileId)!.kind !== 'start') err(scope, '起点格子的类型必须是 start');
  const starts = tiles.filter(t => t.kind === 'start');
  if (starts.length !== 1) err(scope, `start 格子应恰好 1 个，当前 ${starts.length} 个`);
  for (const [ring, id] of Object.entries(m.spawnByRing || {})) {
    if (!byId.has(id)) err(scope, `圈层 ${ring} 的落点 ${id} 不存在`);
    else if (byId.get(id)!.ring !== Number(ring)) warn(scope, `圈层 ${ring} 的落点 ${id} 不属于该圈层`);
  }

  const doorLinks = new Set<string>();
  const seenPos = new Set<string>();
  for (const t of tiles) {
    if (!KINDS.includes(t.kind)) err(scope, `${t.id} 的类型非法：${t.kind}`);
    if (!(t.ring >= 0 && t.ring < ringCount)) err(scope, `${t.id} 的圈层 ${t.ring} 越界`);
    if (!(t.col >= 0) || !(t.row >= 0)) err(scope, `${t.id} 的列 / 行 非法`);
    if (t.row >= (c.layout?.board?.rowCount ?? 4)) err(scope, `${t.id} 的行超出 rowCount`);
    // 地图没有层级 / 推进方向：位置只是第几列第几行，同一格不能叠放两个地块
    const pos = `${t.col},${t.row}`;
    if (seenPos.has(pos)) err(scope, `位置（列 ${t.col} / 行 ${t.row}）上有多个地块`);
    seenPos.add(pos);
    if (!(t.moveCost >= 1)) err(scope, `${t.id} 的 moveCost 必须 ≥1`);
    // 内部名称 / 备注只是编辑器元数据，允许缺省，但导入的 JSON 里类型要干净
    if (t.name !== undefined && typeof t.name !== 'string') err(scope, `${t.id} 的内部名称必须是文本`);
    if (t.note !== undefined && typeof t.note !== 'string') err(scope, `${t.id} 的备注必须是文本`);
    if (t.art !== undefined && !isArtPath(t.art))
      err(scope, `${t.id} 的地块美术路径非法：${t.art}`);
    for (const id of t.links || []) {
      if (!byId.has(id)) err(scope, `${t.id} 连向不存在的格子 ${id}`);
      else if (!byId.get(id)!.links.includes(t.id)) err(scope, `${t.id} → ${id} 的连线不是双向的`);
    }
    if (t.kind === 'enemy' && t.refId && !enemyIds.has(t.refId)) err(scope, `${t.id} 引用了不存在的敌人 ${t.refId}`);
    if (t.kind === 'ghost' && t.refId && !ghostIds.has(t.refId)) err(scope, `${t.id} 引用了不存在的心魔 ${t.refId}`);
    if (t.kind === 'gate' && t.refId && !enemyIds.has(t.refId)) err(scope, `${t.id} 引用了不存在的 Boss ${t.refId}`);
    if (t.kind === 'event' && t.refId && !eventIds.has(t.refId)) err(scope, `${t.id} 引用了不存在的事件 ${t.refId}`);
    if (['enemy', 'ghost', 'gate'].includes(t.kind) && !t.refId) warn(scope, `${t.id}（${t.kind}）没有指定 refId`);
    if (t.kind === 'event' && !t.refId && !t.eventPoolId) err(scope, `${t.id} 是事件格，必须指定事件或事件池`);
    if (t.lootMax !== undefined && (!Number.isSafeInteger(t.lootMax)||t.lootMax<0)) err(scope, `${t.id} 的每箱抽取次数必须是非负整数`);
    if ((t.lootRolls?.length || 0) && !(t.lootMax > 0)) warn(scope, `${t.id} 配了道具库但抽取次数为 0，本局不会出现宝箱`);
    for (const [i, r] of (t.lootRolls || []).entries()) {
      if (!poolIds.has(r.poolId)) err(scope, `${t.id} 第 ${i + 1} 条搜集配置引用了不存在的道具库 ${r.poolId}`);
      if (!(r.chance >= 0 && r.chance <= 100)) err(scope, `${t.id} 第 ${i + 1} 条搜集配置的概率应在 0..100`);
      if (typeof r.refresh !== 'boolean') err(scope, `${t.id} 第 ${i + 1} 条搜集配置缺少「是否刷新」`);
      if (r.max !== undefined && (!(r.max >= 1) || !Number.isInteger(r.max)))
        err(scope, `${t.id} 第 ${i + 1} 条搜集配置的上限必须是 ≥1 的整数`);
    }
    for (const id of t.rewards || []) if (!itemIds.has(id)) err(scope, `${t.id} 的奖励引用了不存在的道具 ${id}`);

    // 门：必须指向本格的一条连线、同一条连线只能有一扇门、消耗品必须是材料类道具
    for (const d of t.doors || []) {
      if (!(t.links || []).includes(d.to)) err(scope, `${t.id} 的门指向没有连线的格子 ${d.to}`);
      if (d.kind !== 'normal' && d.kind !== 'secret') err(scope, `${t.id} 的门类型非法：${d.kind}`);
      if (d.message !== undefined && typeof d.message !== 'string')
        err(scope, `${t.id} → ${d.to} 的门提示必须是文本`);
      if (d.discoverBySearch !== undefined && typeof d.discoverBySearch !== 'boolean')
        err(scope, `${t.id} → ${d.to} 的「靠搜集发现」必须是布尔值`);
      if (d.discoverBySearch && d.kind !== 'secret')
        err(scope, `${t.id} → ${d.to} 的「靠搜集发现」只能用于暗门（kind=secret）`);
      if (d.searchNeed !== undefined && !(typeof d.searchNeed === 'number' && Number.isFinite(d.searchNeed) && d.searchNeed >= 1))
        err(scope, `${t.id} → ${d.to} 的发现所需搜集进度必须是 ≥1 的数字`);
      if (!d.discoverBySearch && d.searchNeed !== undefined)
        warn(scope, `${t.id} → ${d.to} 配了发现进度但没开「靠搜集发现」，不会生效`);
      const linkKey = [t.id, d.to].sort().join('|');
      if (doorLinks.has(linkKey)) err(scope, `${t.id} ↔ ${d.to} 这条连线上定义了多扇门`);
      doorLinks.add(linkKey);
      if (d.kind!=='secret' && !d.cost?.length) warn(scope, `${t.id} → ${d.to} 的门没有配置材料消耗（点了就能开）`);
      for (const cst of d.cost || []) {
        if (!itemIds.has(cst.id)) err(scope, `${t.id} 的门消耗了不存在的道具 ${cst.id}`);
        else if (c.items.find(i => i.id === cst.id)?.kind !== 'material')
          err(scope, `${t.id} 的门只能消耗材料类道具，${cst.id} 不是材料`);
        if (!(cst.count >= 1)) err(scope, `${t.id} 的门消耗数量必须 ≥1`);
      }
    }
  }

  // 地图是自由连通图：没有层级、没有「上一层 → 下一层」的推进方向，也不要求起点在任何特定位置。
  // 位置仅用于绘制（第几列 / 第几行）与「已观察」的十字范围；拓扑完全由 links 决定，允许走回头路。
  // 每圈至少一个撤离点
  for (let r = 0; r < ringCount; r++) {
    if (!tiles.some(t => t.ring === r && t.kind === 'extract')) err(scope, `圈层 ${r} 没有撤离点`);
  }
  // 从起点可达性
  const seen = new Set<string>();
  const queue = [m.startTileId];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id) || !byId.has(id)) continue;
    seen.add(id);
    for (const n of byId.get(id)!.links) queue.push(n);
  }
  for (const t of tiles) if (!seen.has(t.id)) err(scope, `${t.id} 从起点不可达`);
}
