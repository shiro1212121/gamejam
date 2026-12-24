import { state, setFocus, notify } from './store';
import { SECTIONS, KIND_LABEL } from './schema';
import { esc } from './fields';
import { focusTile, setSelection } from './mapview';
import type { GameConfig } from '../data/types';
import type { TechniqueCondition, FormulaTerm } from '../types';

/** 一条可跳转的搜索结果。id 用于模糊匹配，label 是副文本（中文名 / 引用说明）也能被搜到 */
export interface SearchHit {
  id: string;
  label: string;
  title: string;
  group: string;
  page: string;
  kind: '定义' | '引用';
  detail: string;
  mapId?: string;
  tileId?: string;
  rowId?: string;
}

const PAGES: Record<string, string> = Object.fromEntries(SECTIONS.map(s => [s.key, s.label]));
PAGES.map = '地图'; PAGES.global = '全局'; PAGES.duel='斗法与器灵';

function rowTitle(row: any): string {
  return String(row.name || row.title || row.q || row.id || '');
}

/** 把整份配置摊平成「定义 + 引用」两类可定位条目 */
export function buildIndex(c: GameConfig): SearchHit[] {
  const out: SearchHit[] = [];
  const def = (id: string, label: string, group: string, page: string, detail = '', extra: Partial<SearchHit> = {}) => {
    if (id) out.push({ id, label, title: label || id, group, page, kind: '定义', detail, ...extra });
  };
  const ref = (id: string, where: string, page: string, extra: Partial<SearchHit> = {}) => {
    if (id) out.push({ id, label: where, title: id, group: '引用', page, kind: '引用', detail: where, ...extra });
  };

  // ---- 内容表定义
  for (const sec of SECTIONS) {
    const rows: any[] = (c as any)[sec.key] || [];
    for (const r of rows) def(r.id, rowTitle(r), `${sec.label} · 定义`, sec.key, `${sec.label}表里的 ${r.id}`);
  }
  for(const p of c.eventPools||[])for(const id of p.events||[])ref(id,'事件池 '+p.name,'eventPools',{rowId:p.id});
  for(const e of c.events||[]){
    if(e.after)ref(e.after,'前集 · '+e.title,'events',{rowId:e.id});
    for(const o of e.options||[]){
      if(o.wearStyle)ref(o.wearStyle,'奇遇穿戴 · '+e.title,'events',{rowId:e.id});
      if(o.check?.loanDieId)ref(o.check.loanDieId,'借骰 · '+e.title,'events',{rowId:e.id});
      if(o.poolId)ref(o.poolId,'奇遇 · '+e.title,'events',{rowId:e.id});
      for(const id of o.items||[])ref(id,e.title+' · '+o.label,'events',{rowId:e.id});
    }
  }
  for(const s of c.styles||[]){
    ref(s.colorId,'流派 · '+s.name,'styles',{rowId:s.id});
    def(s.id,s.name+' · 各阶技能与骰面','斗法与器灵','duel','武器、衣服、头冠、鞋子');
  }
  for(const id of c.duel?.dummy?.diceIds||[])ref(id,'练功桩战斗骰','duel',{rowId:'dummy'});
  for(const i of c.items||[])for(const id of [i.afterUnlock,i.styleId,i.exclusiveEventId])
    if(id)ref(id,'道具 · '+i.name,'items',{rowId:i.id});
  // ---- 地图 / 格子
  for (const m of c.maps || []) {
    def(m.id, m.name || m.id, '地图 · 定义', 'global', `${m.tiles.length} 个格子`);
    ref(m.startTileId, `地图 ${m.id} 的起点`, 'global');
    for (const [ring, id] of Object.entries(m.spawnByRing || {})) ref(id, `地图 ${m.id} 圈层 ${ring} 落点`, 'global');
    for (const t of m.tiles) {
      def(t.id, t.name || t.label || t.id, `地图·${m.name} · 格子`, 'map',
        `第 ${t.col} 列 / 第 ${t.row} 行 · ${KIND_LABEL[t.kind] || t.kind}${t.note ? ` · ${t.note.split('\n')[0]}` : ''}`,
        { mapId: m.id, tileId: t.id });
      const at = `格子 ${t.id}（第 ${t.col} 列 / 第 ${t.row} 行）`;
      const mp = { mapId: m.id, tileId: t.id };
      if(t.eventPoolId)ref(t.eventPoolId,at+' 的奇遇','map',mp);
      for(const hit of m.landmarks||[])if(hit.from===t.id){
        ref(hit.to,at+' 远眺的目标','map',mp);
        for(const step of hit.returnPath||[])ref(step,at+' 末段回收路线','map',mp);
      }
      for(const r of t.rewardRolls||[])ref(r.poolId,at+' 的胜利奖池','map',mp);
      if (t.refId) ref(t.refId, `${at} 的 refId`, 'map', mp);
      for (const id of t.enemyVariants || []) ref(id, `${at} 的备选敌人`, 'map', mp);
      if (t.shuffleGroup) ref(t.shuffleGroup, `${at} 的随机组`, 'map', mp);
      for (const l of t.links || []) ref(l, `${at} 的连线`, 'map', mp);
      for (const [i, r] of (t.lootRolls || []).entries())
        ref(r.poolId, `${at} 的第 ${i + 1} 条搜集配置`, 'map', mp);
      for (const id of t.rewards || []) ref(id, `${at} 的战斗奖励`, 'map', mp);
      for (const d of t.doors || []) {
        ref(d.to, `${at} 的门 → ${d.to}`, 'map', mp);
        for (const cst of d.cost || []) ref(cst.id, `${at} 的开门材料`, 'map', mp);
      }
    }
  }
  ref(c.meta?.activeMapId || '', 'meta.activeMapId（当前启用地图）', 'global');

  // ---- 道具库里的道具引用
  for (const p of c.lootPools || []) for (const [i, e] of p.entries.entries())
    ref(e.itemId, `道具库 ${p.id} 第 ${i + 1} 组`, 'lootPools');

  // ---- 骰子 / 颜色 / 怪物招式 的引用
  const colorRefs: { id: string; where: string; page: string }[] = [];
  for (const d of c.diceDefs || []) {
    for (const id of c.items.filter(x => (x.diceIds || []).includes(d.id || '')).map(x => x.id))
      ref(d.id || '', `道具 ${id} 提供的骰子`, 'items');
    for (const id of c.enemies.filter(x => (x.diceIds || []).includes(d.id || '')||x.signature?.diceIds?.includes(d.id || '')).map(x => x.id))
      ref(d.id || '', `敌人 ${id} 的骰子`, 'enemies');
    for (const id of c.ghosts.filter(x => (x.diceIds || []).includes(d.id || '')||x.powerDieId===d.id).map(x => x.id))
      ref(d.id || '', `心魔 ${id} 的额外骰子`, 'ghosts');
    d.faces.forEach((f, i) => { if (f.color) colorRefs.push({ id: f.color, where: `骰子 ${d.id} 第 ${i + 1} 面`, page: 'diceDefs' }); });
  }
  for (const [type, d] of Object.entries(c.dice?.bare || {})) {
    d.faces.forEach((f, i) => { if (f.color) colorRefs.push({ id: f.color, where: `基础骰 ${type} 第 ${i + 1} 面`, page: 'global' }); });
  }
  for (const it of c.items || []) for (const id of it.diceIds || []) ref(id, `道具 ${it.id} 的 diceIds`, 'items');
  for (const e of c.enemies || []) {
    if(e.techniqueId)ref(e.techniqueId,`敌人 ${e.name} 的携带怪物招式`,'enemies',{rowId:e.id});
    for (const id of e.diceIds || []) ref(id, `敌人 ${e.id} 的 diceIds`, 'enemies');
    for (const id of e.signature?.diceIds || []) ref(id, `敌人 ${e.id} · ${e.signature.name} 的替换骰`, 'enemies');
    for (const id of e.signature?.halfHp?.diceIds || []) ref(id, `敌人 ${e.id} · 半血伏身骰`, 'enemies',{rowId:e.id});
    for (const id of e.rewards || []) ref(id, `敌人 ${e.id} 的固定奖励`, 'enemies');
  }
  for (const g of c.ghosts || []) {
    for (const id of g.gear || []) ref(id, `心魔 ${g.id} 的携带构筑`, 'ghosts');
    for (const id of g.diceIds || []) ref(id, `心魔 ${g.id} 的额外骰子`, 'ghosts');
    if(g.powerDieId)ref(g.powerDieId,`心魔 ${g.id} 的成长骰`,'ghosts');
    for (const id of g.rewards || []) ref(id, `心魔 ${g.id} 的固定掉落`, 'ghosts');
  }
  for (const id of c.balance?.initialStash || []) ref(id, 'balance.initialStash 初始装备', 'global');

  const walkCond = (n: TechniqueCondition | undefined, where: string, depth = 0): void => {
    if (!n || depth > 8) return;
    if (n.kind === 'color') colorRefs.push({ id: n.color, where: `${where} 的条件`, page: 'techniques' });
    if (n.kind === 'and' || n.kind === 'or') n.children.forEach(ch => walkCond(ch, where, depth + 1));
    if (n.kind === 'not') walkCond(n.child, where, depth + 1);
  };
  const walkTerms = (terms: FormulaTerm[], where: string) => {
    for (const t of terms) if (t.kind === 'color' && t.color) colorRefs.push({ id: t.color, where: `${where} 的公式`, page: 'techniques' });
  };
  for (const t of c.techniques || []) {
    walkCond(t.condition, `怪物招式 ${t.id}`);
    t.effects.forEach(e => walkTerms(e.terms, `怪物招式 ${t.id}`));
    def(t.id, `${t.name}（怪物招式）`, '怪物招式 · 定义', 'techniques', `条件 / 效果配置`);
  }
  for (const cr of colorRefs) ref(cr.id, cr.where, cr.page);
  for (const u of c.balance?.upgradeDefs || []) def(u.key, u.name, '升级项 · 定义', 'global', u.desc);
  return out;
}

/** 模糊打分：完全匹配 > 前缀 > 子串 > 顺序子序列；中文名等副文本也能命中 */
export function score(hit: SearchHit, q: string): number {
  const s = q.trim().toLowerCase();
  if (!s) return 1;
  const id = hit.id.toLowerCase(), label = (hit.label || '').toLowerCase();
  let v = 0;
  if (id === s) v = 1000;
  else if (id.startsWith(s)) v = 800 - Math.min(50, id.length - s.length);
  else if (id.includes(s)) v = 600 - Math.min(80, id.indexOf(s) * 3);
  else {
    let j = 0, gaps = 0, streak = 0, bonus = 0;
    for (let i = 0; i < id.length && j < s.length; i++) {
      if (id[i] === s[j]) { j++; streak++; bonus += Math.min(streak, 4); }
      else { gaps++; streak = 0; }
    }
    v = j === s.length ? 300 - gaps * 2 + bonus : 0;
  }
  if (label === s) v = Math.max(v, 900);
  else if (label.includes(s)) v = Math.max(v, 450 - Math.min(60, label.indexOf(s)));
  return v;
}

export function query(q: string, index: SearchHit[] = buildIndex(state.config)): SearchHit[] {
  return index.map(h => ({ h, s: score(h, q) }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || (a.h.kind === '定义' ? -1 : 1) || a.h.id.localeCompare(b.h.id))
    .slice(0, 1000)
    .map(x => x.h);
}

let cache: SearchHit[] = [];
let active = -1;
function invalidate(): void { cache = buildIndex(state.config); }

const $ = (id: string) => document.getElementById(id)!;

function resultsHtml(hits: SearchHit[], q: string): string {
  if (!hits.length) return `<div class="ed-search-empty">没有匹配的 id。试试道具 / 骰子 / 格子 / 怪物招式的 id 或中文名。</div>`;
  return `<div class="ed-search-count">${q.trim() ? `「${esc(q.trim())}」 · ` : ''}共 ${hits.length} 条结果 · 定义与引用都列出</div>`
    + hits.map((h, i) => `<div class="ed-search-hit ${i === active ? 'on' : ''} ${h.kind === '定义' ? 'def' : 'ref'}" data-i="${i}">
        <span class="ed-sh-kind">${h.kind}</span>
        <span class="ed-sh-id">${esc(h.id)}</span>
        <span class="ed-sh-title">${esc(h.title !== h.id ? h.title : (PAGES[h.page] || h.page))}</span>
        <span class="ed-sh-detail">${esc(h.detail)}</span>
      </div>`).join('');
}

function show(q: string): void {
  invalidate();   // 编辑器里随时可能改过 id，展示前重建一次索引
  const hits = query(q, cache);
  active = hits.length ? Math.min(active, hits.length - 1) : -1;
  const box = $('ed-search-results');
  box.innerHTML = resultsHtml(hits, q);
  box.dataset.hits = JSON.stringify(hits.map(h => ({ ...h })));
  box.classList.add('on');
}
function close(): void { $('ed-search-results').classList.remove('on'); active = -1; }
function hits(): SearchHit[] {
  try { return JSON.parse($('ed-search-results').dataset.hits || '[]'); } catch { return []; }
}
function markActive(): void {
  const box = $('ed-search-results');
  box.querySelectorAll('.ed-search-hit').forEach((el, i) => el.classList.toggle('on', i === active));
  (box.querySelector('.ed-search-hit.on') as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
}

export function jump(h: SearchHit): void {
  if (h.page === 'map' && h.tileId) {
    state.page = 'map';
    state.mapId = h.mapId || state.mapId;
    setSelection([h.tileId]);
    state.linkFrom = ''; state.selectedLink = '';
    state.focusPage = 'map'; state.focusId = h.tileId;
    notify();
    requestAnimationFrame(() => focusTile(h.tileId!));
  } else {
    setFocus(h.page, h.rowId || h.id);
  }
  close();
  const input = $('ed-search-input') as HTMLInputElement;
  input.blur();
}

/** 顶栏搜索：Ctrl+F 激活，模糊匹配，回车 / 点击跳转到 id 所在页并高亮 */
export function initSearch(): void {
  invalidate();
  const input = $('ed-search-input') as HTMLInputElement;
  const box = $('ed-search-results');
  input.addEventListener('input', () => { active = 0; show(input.value); });
  input.addEventListener('focus', () => { if (!box.classList.contains('on')) { active = 0; show(input.value); } });
  input.addEventListener('keydown', e => {
    const list = hits();
    if (e.key === 'Escape') { close(); input.blur(); e.preventDefault(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!list.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      markActive(); e.preventDefault(); return;
    }
    if (e.key === 'Enter') {
      const h = list[active >= 0 ? active : 0];
      if (h) jump(h);
      e.preventDefault();
    }
  });
  box.addEventListener('mousedown', e => {
    const el = (e.target as Element).closest('.ed-search-hit') as HTMLElement | null;
    if (!el) return;
    e.preventDefault();
    const h = hits()[Number(el.dataset.i)];
    if (h) jump(h);
  });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      invalidate();
      input.focus(); input.select();
      active = 0; show(input.value);
    }
  });
  document.addEventListener('mousedown', e => {
    if (!(e.target as Element).closest('#ed-search')) close();
  });
}
