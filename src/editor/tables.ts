import { state, touch, newId } from './store';
import {
  SECTIONS, FACE_KINDS, FACE_LABEL, DICE_TYPES, EFFECTS, EFFECT_LABEL, STAT_KEYS, STAT_LABEL,
  itemOptions, diceOptions, colorOptions, colorLabels,
  COND_KINDS, COND_LABEL, CMP_OPTIONS, CMP_LABEL, OP_OPTIONS, OP_LABEL,
  TERM_KINDS, TERM_LABEL,
} from './schema';
import { esc, inputHtml, selectHtml, bindGet, bindSet } from './fields';
import { conditionLabel, formulaLabel } from '../technique';
import { iconCellHtml } from './assets';
import type { FormulaTerm, TechniqueCondition, TechniqueEffect } from '../types';

const SELECT_LABELS: Record<string, Record<string, string>> = {
  kind: { equipment: '装备', material: '材料', consumable: '消耗', '': '—' },
  rarity: { common: '普通', rare: '稀有', epic: '史诗' },
  slot: { '': '—', weapon: '武器', armor: '衣服', shoes: '鞋子', trinket: '饰品', backpack: '背包' },
  type: { attack: '攻击骰', defense: '防御骰', move: '移动骰', search: '搜集骰', damage: '伤害提升', shield: '护盾提升' },
};
const FACE_LABELS: Record<string, string> = { ...FACE_LABEL, blank: '空（无图标）' };
const FACE_WITH_BLANK = [...FACE_KINDS.filter(Boolean), 'blank'];
const EFFECT_TYPE_LABEL: Record<string, string> = { damage: '伤害提升', shield: '护盾提升' };

function usage(key: string, id: string): string {
  const tabs = state.config.maps.flatMap(m => m.tiles);
  const allDice = [...state.config.diceDefs, ...Object.values(state.config.dice.bare)];
  let n = 0;
  if (key === 'enemies' || key === 'ghosts' || key === 'events')
    n = tabs.filter(t => t.refId === id).length;
  else if (key === 'items')
    n = state.config.lootPools.reduce((s, p) => s + p.entries.filter(e => e.itemId === id).length, 0)
      + tabs.reduce((s, t) => s + (t.rewards || []).filter(r => r === id).length, 0)
      + state.config.ghosts.reduce((s, g) => s + g.gear.filter(x => x === id).length, 0);
  else if (key === 'lootPools')
    n = tabs.reduce((s, t) => s + (t.lootRolls || []).filter(r => r.poolId === id).length, 0);
  else if (key === 'affixes')
    n = state.config.quiz.reduce((s, q) => s + q.a.filter(a => a.affix === id).length, 0);
  else if (key === 'diceDefs')
    n = [...state.config.items, ...state.config.enemies, ...state.config.ghosts]
      .reduce((s, x) => s + (x.diceIds || []).filter(d => d === id).length, 0);
  else if (key === 'diceColors')
    n = allDice.reduce((s, d) => s + d.faces.filter(f => f.color === id).length, 0)
      + state.config.techniques.reduce((s, t) => s + countColorInCondition(t.condition, id)
        + t.effects.reduce((s2, e) => s2 + e.terms.filter(x => x.kind === 'color' && x.color === id).length, 0), 0);
  else if (key === 'techniques') return '局外装配';
  return n ? `${n} 处引用` : '—';
}
function countColorInCondition(n: TechniqueCondition | undefined, id: string, depth = 0): number {
  if (!n || depth > 8) return 0;
  if (n.kind === 'color') return n.color === id ? 1 : 0;
  if (n.kind === 'and' || n.kind === 'or') return n.children.reduce((s, x) => s + countColorInCondition(x, id, depth + 1), 0);
  if (n.kind === 'not') return countColorInCondition(n.child, id, depth + 1);
  return 0;
}

// ---------------------------------------------------------------- 骰面（图标 + 颜色）
function diceFacesCell(faces: any[], path: string): string {
  const cols = colorOptions(state.config);
  const labels = colorLabels(state.config);
  const hexOf = (id: string) => state.config.diceColors.find(c => c.id === id)?.hex || '#3a4a55';
  return `<div class="ed-faces-grid">${Array.from({ length: 6 }, (_, i) => {
    const f = faces?.[i] || {};
    return `<div class="ed-face-col"><b>${i + 1}</b>
      ${selectHtml(`${path}.${i}.icon`, f.icon || '', FACE_KINDS, 'face', FACE_LABEL)}
      <div class="ed-face-color">${selectHtml(`${path}.${i}.color`, f.color || '', ['', ...cols], 'optional', labels)}
      <i style="background:${hexOf(f.color || '')}"></i></div>
    </div>`;
  }).join('')}</div>`;
}

function diceIdsCell(value: any, path: string): string {
  const ids = diceOptions(state.config);
  return `${inputHtml(path, value, 'idlist', 'placeholder="骰子 id，逗号分隔" style="min-width:200px"')}
    <div class="ed-hint" style="margin-top:3px;max-width:220px">${ids.length} 枚可选：${esc(ids.slice(0, 4).join(' · '))}${ids.length > 4 ? ' …' : ''}</div>`;
}

// ---------------------------------------------------------------- 心法条件树
function condSelect(path: string, kind: string): string {
  return selectHtml(`${path}.kind`, kind, COND_KINDS, 'text', COND_LABEL);
}
function condHtml(node: TechniqueCondition | undefined, path: string, depth = 0): string {
  const n = node || { kind: 'always' as const };
  const kind = (n as any).kind as string;
  let fields = '';
  if (kind === 'icon') {
    fields = `掷出 ${selectHtml(`${path}.icon`, (n as any).icon, FACE_WITH_BLANK, 'text', FACE_LABELS)}
      ${selectHtml(`${path}.cmp`, (n as any).cmp, CMP_OPTIONS, 'text', CMP_LABEL)}
      ${inputHtml(`${path}.n`, (n as any).n, 'number', 'style="width:56px"')} 个`;
  } else if (kind === 'color') {
    fields = `掷出 ${selectHtml(`${path}.color`, (n as any).color, colorOptions(state.config), 'text', colorLabels(state.config))} 颜色
      ${selectHtml(`${path}.cmp`, (n as any).cmp, CMP_OPTIONS, 'text', CMP_LABEL)}
      ${inputHtml(`${path}.n`, (n as any).n, 'number', 'style="width:56px"')} 个`;
  }
  const isRoot = depth === 0;
  const wrap = `<span class="ed-cond-tools">
      ${(kind === 'and' || kind === 'or') ? `<button class="ed-btn mini" data-ed-act="cond-add" data-path="${path}">＋ 子条件</button>` : ''}
      <button class="ed-btn mini" data-ed-act="cond-wrap" data-path="${path}" data-kind="and" title="包进「与」组">＋且</button>
      <button class="ed-btn mini" data-ed-act="cond-wrap" data-path="${path}" data-kind="or" title="包进「或」组">＋或</button>
      <button class="ed-btn mini" data-ed-act="cond-wrap" data-path="${path}" data-kind="not" title="取反">非</button>
      ${isRoot ? '' : `<button class="ed-x" data-ed-act="cond-del" data-parent="${depth === 1 ? path : ''}" data-path="${path}" title="删除这个条件">✕</button>`}
    </span>`;
  const children: string[] = [];
  if (kind === 'and' || kind === 'or') {
    for (const [i, ch] of ((n as any).children || []).entries())
      children.push(condHtml(ch, `${path}.children.${i}`, depth + 1));
  } else if (kind === 'not') {
    children.push(condHtml((n as any).child, `${path}.child`, depth + 1));
  }
  return `<div class="ed-cond" style="--d:${depth}">
    <div class="ed-cond-row">${condSelect(path, kind)}<span class="ed-cond-fields">${fields}</span>${wrap}</div>
    ${children.length ? `<div class="ed-cond-kids">${children.join('')}</div>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- 心法效果公式
function termHtml(t: FormulaTerm, path: string, row: number, j: number, k: number): string {
  let operand = '';
  if (t.kind === 'const') operand = inputHtml(`${path}.value`, t.value ?? 0, 'number', 'style="width:62px"');
  else if (t.kind === 'icon') operand = selectHtml(`${path}.icon`, t.icon || 'attack', FACE_WITH_BLANK, 'text', FACE_LABELS);
  else if (t.kind === 'color') operand = selectHtml(`${path}.color`, t.color || '', colorOptions(state.config), 'text', colorLabels(state.config));
  return `<div class="ed-term">
    ${k ? selectHtml(`${path}.op`, t.op, OP_OPTIONS, 'text', OP_LABEL) : '<span class="ed-term-first">首项</span>'}
    ${selectHtml(`${path}.kind`, t.kind, TERM_KINDS, 'text', TERM_LABEL)}
    ${operand}
    <button class="ed-x" data-ed-act="term-del" data-i="${row}" data-j="${j}" data-k="${k}" ${k === 0 ? 'disabled' : ''}>✕</button>
  </div>`;
}
function effectsCell(effects: TechniqueEffect[], path: string, row: number): string {
  return `<div class="ed-effs">${(effects || []).map((e, j) => {
    const p = `${path}.${j}`;
    return `<div class="ed-eff">
      <div class="ed-eff-head">
        ${selectHtml(`${p}.type`, e.type, ['damage', 'shield'], 'text', EFFECT_TYPE_LABEL)}
        <button class="ed-x" data-ed-act="eff-del" data-i="${row}" data-j="${j}" title="删除效果">✕</button>
      </div>
      <div class="ed-terms">${(e.terms || []).map((t, k) => termHtml(t, `${p}.terms.${k}`, row, j, k)).join('')}</div>
      <div class="ed-term-foot">
        <button class="ed-btn mini" data-ed-act="term-add" data-i="${row}" data-j="${j}">＋ 项</button>
        <span class="ed-formula">= ${esc(formulaLabel(e.terms))}</span>
      </div>
    </div>`;
  }).join('')}
  <button class="ed-btn mini" data-ed-act="eff-add" data-i="${row}">＋ 效果</button>
  <div class="ed-hint" style="margin-top:4px">参数取「本次掷骰」里的图标 / 颜色数量；从左到右依次加减乘除，结果取整。</div>
  </div>`;
}

// ---------------------------------------------------------------- 单元格 / 表格
function statsCell(stats: any, path: string): string {
  return `<div style="display:flex;flex-wrap:wrap;gap:4px;max-width:280px">${STAT_KEYS.map(k => {
    const isBool = k === 'extraDie' || k === 'manaSave';
    const ctl = isBool
      ? `<input type="checkbox" data-bind="${path}.${k}" data-kind="bool" ${stats?.[k] ? 'checked' : ''} />`
      : `<input type="number" step="any" data-bind="${path}.${k}" data-kind="number" value="${stats?.[k] ?? ''}" style="width:44px" />`;
    return `<span style="font-size:11px;color:var(--ed-dim);display:flex;align-items:center;gap:3px">${STAT_LABEL[k]}${ctl}</span>`;
  }).join('')}</div>`;
}
function optionsCell(options: any[], path: string, rowIdx: number): string {
  return `<table style="border-collapse:collapse;font-size:11px">${(options || []).map((o, i) => `
    <tr>
      <td><input type="text" data-bind="${path}.${i}.label" data-kind="text" value="${esc(o.label)}" style="width:86px" /></td>
      <td>${selectHtml(`${path}.${i}.effect`, o.effect, EFFECTS, 'text', EFFECT_LABEL)}</td>
      <td><input type="number" step="any" data-bind="${path}.${i}.value" data-kind="number" value="${o.value ?? 0}" style="width:52px" /></td>
      <td><button class="ed-x" data-ed-act="del-option" data-row="${rowIdx}" data-i="${i}">✕</button></td>
    </tr>`).join('')}</table>
    <button class="ed-btn" style="margin-top:4px;padding:3px 8px" data-ed-act="add-option" data-row="${rowIdx}">＋ 选项</button>`;
}

/** 道具库：多组「道具 / 个数 / 权重」 */
function poolEntriesCell(entries: any[], path: string, rowIdx: number): string {
  const items = itemOptions(state.config);
  return `<div class="ed-pool-entries">${(entries || []).map((e, i) => `
    <div class="ed-pool-row">
      ${selectHtml(`${path}.${i}.itemId`, e.itemId || '', ['', ...items])}
      <label class="ed-pool-num">个数 ${inputHtml(`${path}.${i}.count`, e.count ?? 1, 'number', 'style="width:54px"')}</label>
      <label class="ed-pool-num">权重 ${inputHtml(`${path}.${i}.weight`, e.weight ?? 1, 'number', 'style="width:54px"')}</label>
      <button class="ed-x" data-ed-act="del-pool-entry" data-row="${rowIdx}" data-i="${i}" title="删除这一组">✕</button>
    </div>`).join('')}</div>
    <button class="ed-btn" style="margin-top:4px;padding:3px 8px" data-ed-act="add-pool-entry" data-row="${rowIdx}">＋ 道具组</button>`;
}

function cellHtml(def: any, row: any, path: string, rowIdx: number): string {
  const v = row[def.key];
  switch (def.type) {
    case 'bool': return inputHtml(path, v, 'bool');
    case 'number': return inputHtml(path, v, 'number', `style="width:62px"`);
    case 'color': return inputHtml(path, v, 'color');
    case 'select': return selectHtml(path, v ?? '', def.options || [], 'optional', SELECT_LABELS[def.key]);
    case 'idlist': return inputHtml(path, v, 'idlist', 'style="min-width:180px"');
    case 'dicelist': return diceIdsCell(v, path);
    case 'icon': return iconCellHtml(path, v);
    case 'diceFaces': return diceFacesCell(v || [], path);
    case 'condition': return condHtml(v, path) + `<div class="ed-hint ed-cond-summary">当前：${esc(conditionLabel(v))}</div>`;
    case 'effects': return effectsCell(v || [], path, rowIdx);
    case 'stats': return statsCell(v, path);
    case 'options': return optionsCell(v || [], path, rowIdx);
    case 'poolEntries': return poolEntriesCell(v || [], path, rowIdx);
    default: return inputHtml(path, v, 'text', def.key === 'id' ? 'style="width:112px"' : def.wide ? 'style="min-width:160px"' : '');
  }
}

export function renderTable(key: string): string {
  const sec = SECTIONS.find(s => s.key === key)!;
  const rows: any[] = (state.config as any)[sec.key] || [];
  const head = sec.fields.map(f => `<th>${esc(f.label)}</th>`).join('');
  const body = rows.map((row, i) => {
    const cells = sec.fields.map(f => {
      const html = cellHtml(f, row, `cfg.${sec.key}.${i}.${f.key}`, i);
      return `<td class="${f.wide ? 'wide' : ''}">${html}</td>`;
    }).join('');
    const focus = state.focusPage === key && state.focusId === row.id ? ' ed-row-focus' : '';
    return `<tr class="${focus}" data-row-id="${esc(row.id)}">${cells}<td class="ref">${usage(sec.key, row.id)}</td>
      <td><button class="ed-btn" style="padding:2px 7px" data-ed-act="dup-row" data-i="${i}">复制</button>
      <button class="del" data-ed-act="del-row" data-i="${i}" title="删除">✕</button></td></tr>`;
  }).join('');
  const hint = key === 'lootPools' ? '一个道具库可配多组道具信息：按权重随机抽中一组，一次产出该组的「个数」件；格子在「地图」页的搜集配置里按顺序引用这些库。'
    : key === 'diceDefs' ? '每个骰面先选图标、再选预设颜色；颜色在「颜色预设」页里定义，心法按颜色 id 统计。骰子显示的美术图在「资源」页按图标类型统一映射。'
    : (key === 'items' || key === 'enemies' || key === 'ghosts') ? '图标可以直接填一个字符，也可以从下拉里选「资源」页导入的图片（写入 art/ 路径）。改动即时写入本地草稿；引用列显示被地图 / 道具库 / 构筑引用的次数。'
    : key === 'techniques' ? '条件支持 与 / 或 / 非 任意嵌套；效果的提升量可以填数值，也可以填「本次掷骰中的图标 / 颜色数量」并用加减乘除组合。'
      : key === 'diceColors' ? '这里预设的颜色既能刷在骰面上，也能被心法的条件与公式按 id 引用。'
        : '改动即时写入本地草稿；id 被地图或其它表引用时，「引用」列显示次数。id 列表用逗号分隔；<b>表格在视口内双向滚动，表头与 id 列固定，Shift + 滚轮可横向滑</b>。';
  return `<div class="ed-h">${sec.label}</div>
    <div class="ed-sub">共 ${rows.length} ${sec.unit}。${hint}</div>
    <div class="ed-toolbar">
      <button class="ed-btn primary" data-ed-act="add-row">＋ 新增${sec.label}</button>
      <span class="ed-hint">常用道具 id：${esc(itemOptions(state.config).slice(0, 6).join(' · '))} …</span>
    </div>
    <div class="ed-table-wrap"><table class="ed-table"><thead><tr>${head}<th>引用</th><th></th></tr></thead><tbody>${body}</tbody></table></div>
    <div class="ed-hscroll-box"><div class="ed-hscroll" title="拖动这里横向滚动表格；也可按住 Shift 滚轮"><div class="ed-hscroll-spacer"></div></div><i class="ed-hscroll-thumb"></i></div>`;
}

// ---------------------------------------------------------------- 心法树 / 公式的结构化改动
const condDefault = (kind: string): TechniqueCondition => {
  const first = colorOptions(state.config)[0] || '';
  if (kind === 'icon') return { kind: 'icon', icon: 'attack', n: 1, cmp: '>=' };
  if (kind === 'color') return { kind: 'color', color: first, n: 1, cmp: '>=' };
  if (kind === 'and' || kind === 'or') return { kind, children: [{ kind: 'always' }] };
  if (kind === 'not') return { kind: 'not', child: { kind: 'always' } };
  return { kind: 'always' };
};
const termDefault = (kind: string, op = '+'): FormulaTerm => {
  if (kind === 'icon') return { op: op as FormulaTerm['op'], kind: 'icon', icon: 'attack' };
  if (kind === 'color') return { op: op as FormulaTerm['op'], kind: 'color', color: colorOptions(state.config)[0] || '' };
  return { op: op as FormulaTerm['op'], kind: 'const', value: 1 };
};

/** 条件节点的 kind / 公式项的 kind 由下拉改动时，需要顺手把节点结构补齐 */
export function handleTechFieldChange(path: string, value: string): boolean {
  if (!path.startsWith('cfg.techniques.')) return false;
  if (path.includes('.condition') && path.endsWith('.kind') && COND_KINDS.includes(value)) {
    bindSet(path.slice(0, -'.kind'.length), condDefault(value));
    touch(); return true;
  }
  if (path.includes('.terms.') && path.endsWith('.kind') && TERM_KINDS.includes(value)) {
    const term = bindGet(path.slice(0, -'.kind'.length)) || {};
    bindSet(path.slice(0, -'.kind'.length), termDefault(value, term.op || '+'));
    touch(); return true;
  }
  return false;
}

function parentAndIndex(path: string): { parent: string; idx: number } | null {
  const m = path.match(/^(.*)\.(\d+)$/);
  return m ? { parent: m[1], idx: Number(m[2]) } : null;
}
function handleTechAction(act: string, ds: DOMStringMap, rows: any[]): boolean {
  const path = ds.path || '';
  const row = Number(ds.i);
  if (act === 'cond-add') {
    const node = bindGet(path);
    if (!node || !Array.isArray(node.children)) return false;
    node.children.push({ kind: 'always' });
  } else if (act === 'cond-wrap') {
    const node = bindGet(path) || { kind: 'always' };
    const kind = ds.kind || 'and';
    bindSet(path, kind === 'not' ? { kind: 'not', child: node } : { kind, children: [node, { kind: 'always' }] });
  } else if (act === 'cond-del') {
    if (path.endsWith('.child')) {
      const node = bindGet(path.slice(0, -'.child'.length));
      if (!node || node.kind !== 'not') return false;
      node.child = { kind: 'always' };
      touch(); return true;
    }
    const p = parentAndIndex(path);
    if (!p) return false;
    const node = bindGet(p.parent);
    if (Array.isArray(node)) {
      // 父路径本身就是 children 数组（且 / 或 组的子条件）
      node.splice(p.idx, 1);
      if (!node.length) {
        const groupPath = p.parent.replace(/\.children$/, '');
        const g = bindGet(groupPath);
        if (g && (g.kind === 'and' || g.kind === 'or')) bindSet(groupPath, { kind: 'always' });
      }
    } else if (node && Array.isArray(node.children)) {
      node.children.splice(p.idx, 1);
      if (!node.children.length) bindSet(p.parent, { kind: 'always' });
    } else if (node && node.kind === 'not') {
      node.child = { kind: 'always' };
    } else return false;
  } else if (act === 'eff-add') {
    rows[row].effects.push({ type: 'damage', terms: [{ op: '+', kind: 'const', value: 1 }] });
  } else if (act === 'eff-del') {
    rows[row].effects.splice(Number(ds.j), 1);
  } else if (act === 'term-add') {
    rows[row].effects[Number(ds.j)].terms.push(termDefault('const', '+'));
  } else if (act === 'term-del') {
    const terms = rows[row].effects[Number(ds.j)].terms;
    if (terms.length <= 1 || Number(ds.k) <= 0) return false;
    terms.splice(Number(ds.k), 1);
  } else return false;
  touch();
  return true;
}

/** 内容表页的点击动作；返回 true 表示已处理 */
export function handleTableClick(act: string, ds: DOMStringMap, key: string): boolean {
  const sec = SECTIONS.find(s => s.key === key);
  if (!sec) return false;
  const rows: any[] = (state.config as any)[sec.key];
  const i = Number(ds.i);
  if (['cond-add', 'cond-wrap', 'cond-del', 'eff-add', 'eff-del', 'term-add', 'term-del'].includes(act))
    return handleTechAction(act, ds, rows);
  if (act === 'add-row') {
    const obj = sec.create();
    obj.id = newId(sec.key === 'diceColors' ? 'color_' : sec.key === 'diceDefs' ? 'die_'
      : sec.key === 'lootPools' ? 'pool_' : `${sec.key.slice(0, 3)}_`, rows.map(r => r.id));
    if (sec.key === 'lootPools') obj.entries = [{ itemId: itemOptions(state.config)[0] || '', count: 1, weight: 1 }];
    rows.push(obj);
  } else if (act === 'dup-row') {
    const copy = JSON.parse(JSON.stringify(rows[i]));
    copy.id = newId(`${sec.key.slice(0, 3)}_`, rows.map(r => r.id));
    if (copy.name) copy.name += ' · 副本';
    rows.splice(i + 1, 0, copy);
  } else if (act === 'del-row') {
    rows.splice(i, 1);
  } else if (act === 'add-option') {
    const r = Number(ds.row);
    rows[r].options.push({ label: '新选项', effect: 'nothing', value: 0 });
  } else if (act === 'del-option') {
    rows[Number(ds.row)].options.splice(i, 1);
  } else if (act === 'add-pool-entry') {
    const r = Number(ds.row);
    rows[r].entries.push({ itemId: itemOptions(state.config)[0] || '', count: 1, weight: 1 });
  } else if (act === 'del-pool-entry') {
    rows[Number(ds.row)].entries.splice(i, 1);
  } else return false;
  touch();
  return true;
}
