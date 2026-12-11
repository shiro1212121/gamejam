import { state, touch, newId } from './store';
import { SECTIONS, FACE_KINDS, FACE_LABEL, DICE_TYPES, EFFECTS, EFFECT_LABEL, STAT_KEYS, STAT_LABEL, itemOptions } from './schema';
import { esc, inputHtml, selectHtml } from './fields';

const SELECT_LABELS: Record<string, Record<string, string>> = {
  kind: { equipment: '装备', material: '材料', consumable: '消耗', '': '—' },
  rarity: { common: '普通', rare: '稀有', epic: '史诗' },
  slot: { '': '—', weapon: '武器', armor: '护甲', head: '头部', trinket: '饰品' },
  type: { attack: '攻击骰', defense: '防御骰', move: '移动骰', search: '搜集骰' },
};

function usage(key: string, id: string): string {
  const tabs = state.config.maps.flatMap(m => m.tiles);
  let n = 0;
  if (key === 'enemies' || key === 'ghosts' || key === 'events')
    n = tabs.filter(t => t.refId === id).length;
  else if (key === 'items')
    n = tabs.reduce((s, t) => s + (t.loot || []).filter(l => l.id === id).length + (t.rewards || []).filter(r => r === id).length, 0);
  else if (key === 'affixes')
    n = state.config.quiz.reduce((s, q) => s + q.a.filter(a => a.affix === id).length, 0);
  return n ? `${n} 处引用` : '—';
}

function diceCell(dice: any, path: string): string {
  if (!dice) return `<button class="ed-btn" data-ed-act="add-dice" data-i="${path.split('.')[2]}">＋ 骰子</button>`;
  const faces = (dice.faces || []).map((f: any, i: number) =>
    selectHtml(`${path}.faces.${i}.icon`, f?.icon || '', FACE_KINDS, 'face', FACE_LABEL)).join('');
  return `<div class="ed-faces"><span>${esc(dice.name)}</span>${faces}
      <button class="ed-x" data-ed-act="del-dice" data-i="${path.split('.')[2]}" title="移除骰子">✕</button></div>
    <div class="ed-faces"><span></span>
      <input type="text" data-bind="${path}.name" data-kind="text" value="${esc(dice.name)}" style="width:82px" />
      ${selectHtml(`${path}.type`, dice.type, DICE_TYPES, 'text', SELECT_LABELS.type)}
      <input type="color" data-bind="${path}.color" data-kind="text" value="${esc(dice.color || '#8fa0ac')}" />
    </div>`;
}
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

function cellHtml(def: any, row: any, path: string, rowIdx: number): string {
  const v = row[def.key];
  switch (def.type) {
    case 'bool': return inputHtml(path, v, 'bool');
    case 'number': return inputHtml(path, v, 'number', `style="width:62px"`);
    case 'color': return inputHtml(path, v, 'color');
    case 'select': return selectHtml(path, v ?? '', def.options || [], 'optional', SELECT_LABELS[def.key]);
    case 'idlist': return inputHtml(path, v, 'idlist', 'style="min-width:180px"');
    case 'faces': return diceCell(v, path);
    case 'stats': return statsCell(v, path);
    case 'options': return optionsCell(v || [], path, rowIdx);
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
    return `<tr>${cells}<td class="ref">${usage(sec.key, row.id)}</td>
      <td><button class="ed-btn" style="padding:2px 7px" data-ed-act="dup-row" data-i="${i}">复制</button>
      <button class="del" data-ed-act="del-row" data-i="${i}" title="删除">✕</button></td></tr>`;
  }).join('');
  return `<div class="ed-h">${sec.label}</div>
    <div class="ed-sub">共 ${rows.length} ${sec.unit}。改动即时写入本地草稿；id 被地图或其它表引用时，「引用」列显示次数。道具 id 列表用逗号分隔；<b>表格可横向滚动</b>，最右侧是骰面 / 选项 / 效果等展开字段。</div>
    <div class="ed-toolbar">
      <button class="ed-btn primary" data-ed-act="add-row">＋ 新增${sec.label}</button>
      <span class="ed-hint">常用道具 id：${esc(itemOptions(state.config).slice(0, 6).join(' · '))} …</span>
    </div>
    <div class="ed-table-wrap"><table class="ed-table"><thead><tr>${head}<th>引用</th><th></th></tr></thead><tbody>${body}</tbody></table></div>`;
}

/** 内容表页的点击动作；返回 true 表示已处理 */
export function handleTableClick(act: string, ds: DOMStringMap, key: string): boolean {
  const sec = SECTIONS.find(s => s.key === key);
  if (!sec) return false;
  const rows: any[] = (state.config as any)[sec.key];
  const i = Number(ds.i);
  if (act === 'add-row') {
    const obj = sec.create();
    obj.id = newId(`${sec.key.slice(0, 3)}_`, rows.map(r => r.id));
    rows.push(obj);
  } else if (act === 'dup-row') {
    const copy = JSON.parse(JSON.stringify(rows[i]));
    copy.id = newId(`${sec.key.slice(0, 3)}_`, rows.map(r => r.id));
    if (copy.name) copy.name += ' · 副本';
    rows.splice(i + 1, 0, copy);
  } else if (act === 'del-row') {
    rows.splice(i, 1);
  } else if (act === 'add-dice') {
    rows[i].dice = { name: '新骰', color: '#8fa0ac', type: 'attack', faces: Array.from({ length: 6 }, () => ({ icon: null })) };
  } else if (act === 'del-dice') {
    delete rows[i].dice;
  } else if (act === 'add-option') {
    const r = Number(ds.row);
    rows[r].options.push({ label: '新选项', effect: 'nothing', value: 0 });
  } else if (act === 'del-option') {
    rows[Number(ds.row)].options.splice(i, 1);
  } else return false;
  touch();
  return true;
}
