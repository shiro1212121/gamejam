import { lootLights } from '../art/lootLight';
import { state, touch, newId } from './store';
import {
  SECTIONS, FACE_KINDS, FACE_LABEL, DICE_TYPES, EFFECTS, EFFECT_LABEL,
  itemOptions, diceOptions, colorOptions, colorLabels,
  COND_KINDS, COND_LABEL, CMP_OPTIONS, CMP_LABEL, OP_OPTIONS, OP_LABEL,
  TERM_KINDS, TERM_LABEL,
} from './schema';
import { esc, inputHtml, selectHtml, bindGet, bindSet } from './fields';
import { conditionLabel, formulaLabel } from '../technique';
import { iconCellHtml } from './assets';
import { STYLE_IDS } from '../types';
import { diceSlot, diceTitle, hasRedVariant, styledGear } from '../data/gearDice';
import type { FormulaTerm, TechniqueCondition, TechniqueEffect } from '../types';

const SELECT_LABELS: Record<string, Record<string, string>> = {
  kind: { equipment: '装备', material: '材料', consumable: '消耗', '': '—' },
  rarity: { common: '普通', rare: '稀有', epic: '史诗' },
  slot: { '': '—', weapon: '武器', armor: '衣服', shoes: '鞋子', trinket: '头冠', backpack: '背包' },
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
  else if (key === 'diceDefs')
    n = [...state.config.items, ...state.config.enemies, ...state.config.ghosts]
      .reduce((s, x) => s + (x.diceIds || []).filter(d => d === id).length, 0)
      + state.config.enemies.reduce((s,e)=>s+(e.signature?.diceIds||[]).filter(d=>d===id).length,0)
      + state.config.enemies.reduce((s,e)=>s+(e.signature?.halfHp?.diceIds||[]).filter(d=>d===id).length,0)
      + state.config.ghosts.filter(g=>g.powerDieId===id).length;
  else if (key === 'diceColors')
    n = allDice.reduce((s, d) => s + d.faces.filter(f => f.color === id).length, 0)
      + state.config.techniques.reduce((s, t) => s + countColorInCondition(t.condition, id)
        + t.effects.reduce((s2, e) => s2 + e.terms.filter(x => x.kind === 'color' && x.color === id).length, 0), 0);
  else if (key === 'techniques') return state.config.enemies.filter(e=>e.techniqueId===id).length+' 种敌人';
  const c=state.config;
  if(key==='styles')n+=c.items.filter(x=>x.styleId===id).length;
  if(key==='eventPools')n+=tabs.filter(t=>t.eventPoolId===id).length;
  if(key==='events')n+=(c.eventPools||[]).filter(p=>p.events.includes(id)).length+c.events.filter(e=>e.after===id).length+c.items.filter(it=>it.exclusiveEventId===id).length;
  if(key==='lootPools')n+=tabs.flatMap(t=>t.rewardRolls||[]).filter(r=>r.poolId===id).length+c.events.flatMap(e=>e.options).filter(o=>o.poolId===id).length;
  if(key==='items')n+=c.events.flatMap(e=>e.options).filter(o=>o.items?.includes(id)).length+c.items.filter(it=>it.afterUnlock===id).length+tabs.flatMap(t=>t.doors||[]).flatMap(d=>d.cost).filter(k=>k.id===id).length+[...c.enemies,...c.ghosts].filter(e=>e.rewards?.includes(id)).length;
  if(key==='diceDefs')n+=c.duel.dummy.diceIds.filter(k=>k===id).length;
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
function diceFacesCell(faces: any[], path: string, movement:boolean): string {
  const cols = colorOptions(state.config);
  const labels = colorLabels(state.config);
  const hexOf = (id: string) => state.config.diceColors.find(c => c.id === id)?.hex || '#3a4a55';
  return `<div class="ed-faces-grid">${Array.from({ length: 6 }, (_, i) => {
    const f = faces?.[i] || {};
    return `<div class="ed-face-col"><b>${i + 1}</b>
      ${selectHtml(`${path}.${i}.icon`, f.icon || '', movement?['','move']:FACE_KINDS, 'face', FACE_LABEL)}
      ${movement?'':selectHtml(`${path}.${i}.extra`,f.extra||'',FACE_KINDS,'optional',{...FACE_LABEL,'':'无副图标'})}
      <div class="ed-face-color">${selectHtml(`${path}.${i}.color`, f.color || '', ['', ...cols], 'optional', labels)}
      <i style="background:${hexOf(f.color || '')}"></i></div>
    </div>`;
  }).join('')}</div>`;
}

function diceIdsCell(value: any, path: string): string {
  if(/^cfg\.(enemies|ghosts)\./.test(path)){
    const dice=state.config.diceDefs.filter(d=>d.type==='attack'||d.type==='defense');
    const pool=(Array.isArray(value)?value:[]).map(id=>dice.find(d=>d.id===id)).filter(Boolean);
    const names=new Map<string,number>();
    for(const d of pool)names.set(d.name,(names.get(d.name)||0)+1);
    const summary=[...names].map(([name,n])=>name+(n>1?' ×'+n:'')).join(' · ');
    return `${inputHtml(path,value,'idlist','style="min-width:240px"')}
      <div class="ed-hint" style="margin-top:3px;max-width:280px">${summary?pool.length+' 枚 · '+esc(summary):'可重复填写攻击骰或防御骰 ID'}</div>`;
  }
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
function optionsCell(options:any[],path:string,rowIdx:number):string {
  const prev=state.config.events.find(e=>e.id===state.config.events[rowIdx]?.after);
  const labels=Object.fromEntries((prev?.options||[]).map((o,i)=>[String(i+1),`${i+1} · ${o.label}`]));
  return `<div class="ed-story-options">${(options||[]).map((o,i)=>{
    const p=`${path}.${i}`;
    const attrs=`data-row="${rowIdx}" data-i="${i}"`;
    return `<div class="ed-option">
      <div><b>${i+1}</b>${inputHtml(p+'.label',o.label,'text')}
        ${selectHtml(p+'.effect',o.effect,EFFECTS,'text',EFFECT_LABEL)}
        ${inputHtml(p+'.value',o.value,'number','style="width:56px"')}
        <button class="ed-x" data-ed-act="del-option" ${attrs} title="删除选项">✕</button></div>
      <div><label>扣血 ${inputHtml(p+'.hpCost',o.hpCost,'number','style="width:52px"')}</label>
        <label>耗灵 ${inputHtml(p+'.manaCost',o.manaCost,'number','style="width:52px"')}</label>
        <label>奖池 ${inputHtml(p+'.poolId',o.poolId,'optional','list="ed-reward-pools"')}</label></div>
      ${prev||o.fromChoice!=null?`<div>上集选了 ${selectHtml(p+'.fromChoice',o.fromChoice,['',...Object.keys(labels)],'number',{'':'不限',...labels})} 才出现</div>`:''}
      <div>要求穿戴 ${contentRef(p+'.wearStyle','styleId',o.wearStyle)} <small>至少一件，留空不限</small></div>
      <div>物品 ${inputHtml(p+'.items',o.items,'idlist')} 回应 ${inputHtml(p+'.reply',o.reply,'optional')}</div>
      <div><button class="ed-btn" data-ed-act="toggle-check" ${attrs}>${o.check?'删除检定':'＋ 检定'}</button>
        ${o.check?`${selectHtml(p+'.check.type',o.check.type,['move','search'],'text',SELECT_LABELS.type)}
          ≥ ${inputHtml(p+'.check.need',o.check.need,'number','style="width:45px"')}
          借骰 ${selectHtml(p+'.check.loanDieId',o.check.loanDieId||'',['',...state.config.diceDefs.filter(d=>d.type===o.check.type).map(d=>d.id)],'optional')}
          未过 ${inputHtml(p+'.check.miss',o.check.miss,'text')}`:''}</div>
    </div>`;
  }).join('')}</div>
  <button class="ed-btn" data-ed-act="add-option" data-row="${rowIdx}">＋ 选项</button>`;
}

function contentRef(path:string,key:string,v:string){
  const c=state.config;
  const entries= key==='styleId'?c.styles:key==='colorId'?c.diceColors:key==='techniqueId'?c.techniques:
    key==='afterUnlock'?c.items.filter(d=>d.kind==='material'):c.events;
  const rows=(entries||[]) as {id:string;name?:string;title?:string}[];
  const labels=Object.fromEntries(rows.map(e=>[e.id,(e.title||e.name||e.id)+' · '+e.id]));
  return selectHtml(path,v||'',['',...rows.map(e=>e.id)],'optional',labels);
}

/** 道具库：多组「道具 / 个数 / 权重」 */
function poolEntriesCell(entries: any[], path: string, rowIdx: number): string {
  const items = itemOptions(state.config);
  return `<div class="ed-pool-entries">${(entries || []).map((e, i) => `
    <div class="ed-pool-row">
      ${items.length>65?inputHtml(`${path}.${i}.itemId`,e.itemId,'text','list="ed-item-list" style="width:190px"'):
        selectHtml(`${path}.${i}.itemId`, e.itemId || '', ['', ...items])}
      <label class="ed-pool-num">个数 ${inputHtml(`${path}.${i}.count`, e.count ?? 1, 'number', 'style="width:54px"')}</label>
      <label class="ed-pool-num">权重 ${inputHtml(`${path}.${i}.weight`, e.weight ?? 1, 'number', 'style="width:54px"')}</label>
      <button class="ed-x" data-ed-act="del-pool-entry" data-row="${rowIdx}" data-i="${i}" title="删除这一组">✕</button>
    </div>`).join('')}</div>
    <button class="ed-btn" style="margin-top:4px;padding:3px 8px" data-ed-act="add-pool-entry" data-row="${rowIdx}">＋ 道具组</button>`;
}

function cellHtml(def: any, row: any, path: string, rowIdx: number): string {
  const v = row[def.key];
  switch (def.type) {
    case 'signature':
      if(!v)return `<button class="ed-btn" data-ed-act="toggle-signature" data-row="${rowIdx}">＋ 预告招式</button>`;
      return `<div style="min-width:310px"><label>招式 ${inputHtml(path+'.name',v.name,'text','style="width:125px"')}</label>
        <button class="ed-x" data-ed-act="toggle-signature" data-row="${rowIdx}" title="移除招式">✕</button>
        <div style="margin-block:5px">第 ${inputHtml(path+'.at',v.at,'number','style="width:48px"')} 回合起，
        每 ${inputHtml(path+'.period',v.period,'number','style="width:48px"')} 回合一次</div>
        ${diceIdsCell(v.diceIds,path+'.diceIds')}
        <button class="ed-btn mini" data-ed-act="toggle-half-hp" data-row="${rowIdx}">${v.halfHp?'移除半血变招':'＋ 半血变招'}</button>
        ${v.halfHp?`<div style="margin-block:5px">半血后先伏身一轮，再出招，每
          ${inputHtml(path+'.halfHp.period',v.halfHp.period,'number','style="width:48px"')} 回合一次</div>
          <label>伏身骰池</label>${diceIdsCell(v.halfHp.diceIds,path+'.halfHp.diceIds')}`:''}</div>`;
    case 'ref':
      if(def.key==='powerDieId'){
        const dice=state.config.diceDefs.filter(d=>d.type==='attack'||d.type==='defense');
        const labels=Object.fromEntries(dice.map(d=>[d.id!,d.name+' · '+d.id]));
        return selectHtml(path,v||'',['',...dice.map(d=>d.id!)],'optional',{'':'徒手攻击骰',...labels});
      }
      return contentRef(path,def.key,v);
    case 'caps':return Array.from({length:5},(_,i)=>inputHtml(path+'.'+i,v?.[i],'number','style="width:46px"')).join(' ');
    case 'recaps':return `<textarea data-bind="${path}" data-kind="recaps" rows="4" style="min-width:220px">${esc((v||[]).join('\n'))}</textarea>`;
    case 'eventList':return `<textarea data-bind="${path}" data-kind="idlist" rows="3" style="min-width:400px">${esc((v||[]).join(', '))}</textarea>
       <div class="ed-hint" style="max-width:430px;white-space:normal">${esc((v||[]).map((id:string)=>state.config.events.find(e=>e.id===id)?.title||id).join(' · '))}</div>`;
    case 'favor':return inputHtml(path,v,'favor','placeholder="随缘" style="width:85px"');
    case 'bool': return inputHtml(path, v, 'bool');
    case 'number': return inputHtml(path, v, 'number', `style="width:62px"`);
    case 'color': return inputHtml(path, v, 'color');
    case 'select':
      if(def.key==='lootLevel'){
        const levels=lootLights.map((_,i)=>String(i+1));
        return selectHtml(path,v,['',...levels],'number',{'':'跟随品阶',
          ...Object.fromEntries(levels.map((level,i)=>[level,level+' · '+lootLights[i].name]))});
      }
      return selectHtml(path, v ?? '', def.options || [], 'optional', SELECT_LABELS[def.key]);
    case 'idlist': return inputHtml(path, v, 'idlist', 'style="min-width:180px"');
    case 'dicelist': {
      if(styledGear(row)&&def.key==='diceIds'){
        const type=diceTitle[diceSlot[row.slot]],counts=state.config.duel.counts;
        const g=row.grade-1;
        if(row.exclusiveEventId)return `<span class="ed-hint">${esc(type)}骰 · 白 ${counts.white[g]}<br>事件专属装备</span>`;
        const red=hasRedVariant(row)?'，红 '+counts.red[g]:'';
        return `<span class="ed-hint">${esc(type)}骰 · 白 ${counts.white[g]}，蓝 ${counts.blue[g]}，金 ${counts.gold[g]}${red}<br>由「斗法与器灵」生成</span>`;
      }
      if(row.kind==='equipment'&&row.slot==='backpack')return '—';
      return diceIdsCell(v,path);
    }
    case 'icon': return iconCellHtml(path, v);
    case 'diceFaces': return diceFacesCell(v || [], path, row.type==='move');
    case 'condition': return condHtml(v, path) + `<div class="ed-hint ed-cond-summary">当前：${esc(conditionLabel(v))}</div>`;
    case 'effects': return effectsCell(v || [], path, rowIdx);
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
      <td><button class="ed-btn" style="padding:2px 7px" data-ed-act="dup-row" data-i="${i}" ${key==='styles'&&rows.length>=STYLE_IDS.length?'disabled':''}>复制</button>
      <button class="del" data-ed-act="del-row" data-i="${i}" title="删除">✕</button></td></tr>`;
  }).join('');
  const hint = key==='styles'?'流派名称和介绍用于搜集偏好。各部位的骰面、技能和上限在「斗法与器灵」页配置。':
    key==='events'?'同一系列的后续集填写前一集事件 ID。回顾每行对应前集一项。选「上集选了」可限定前情。已发布的选项请只在末尾追加，保留旧档编号。':
    key==='eventPools'?'格子引用事件池。前置未满足的集数不会抽中，同次出发不会抽到重复事件。':
    key === 'lootPools' ? '一个道具库可配多组道具信息：按权重随机抽中一组，一次产出该组的「个数」件；格子在「地图」页的搜集配置里按顺序引用这些库。'
    : key === 'diceDefs' ? '本页用于怪物、借骰与普通道具。八支流派的装备骰在「斗法与器灵」页配置。'
    : key==='enemies'?'从全局设置的圈层起，怪物用自己的骰面发动携带的招式。战胜怪物不会解锁玩家器灵。'
    : (key === 'items' || key === 'ghosts') ? '道具可选「桃源」内置图标。下拉也可选「资源」页导入的图片（art/ 路径）。改动即时写入本地草稿。引用列显示被地图、道具库与构筑引用的次数。'
    : key === 'techniques' ? '条件支持 与 / 或 / 非 任意嵌套；效果的提升量可以填数值，也可以填「本次掷骰中的图标 / 颜色数量」并用加减乘除组合。'
      : key === 'diceColors' ? '这里预设的颜色既能刷在骰面上，也能被怪物招式的条件与公式按 id 引用。'
        : '改动即时写入本地草稿；id 被地图或其它表引用时，「引用」列显示次数。id 列表用逗号分隔；<b>表格在视口内双向滚动，表头与 id 列固定，Shift + 滚轮可横向滑</b>。';
  const lists=key==='lootPools'?`<datalist id="ed-item-list">${state.config.items.filter(i=>!i.exclusiveEventId).map(it=>`<option value="${esc(it.id)}">${esc(it.name)}</option>`).join('')}</datalist>`:
    key==='events'?`<datalist id="ed-reward-pools">${state.config.lootPools.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</datalist>`:'';
  return `${lists}<div class="ed-h">${sec.label}</div>
    <div class="ed-sub">共 ${rows.length} ${sec.unit}。${hint}</div>
    <div class="ed-toolbar">
      <button class="ed-btn primary" data-ed-act="add-row" ${key==='styles'&&rows.length>=STYLE_IDS.length?'disabled':''}>＋ 新增${sec.label}</button>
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
    if(key==='styles'){
      const kind=STYLE_IDS.find(k=>!rows.some(s=>s.id===k));
      if(!kind)return true;
      obj.id=kind;
    }
    rows.push(obj);
  } else if (act === 'toggle-check') {
    const o=rows[Number(ds.row)].options[i];
    if(o.check)delete o.check; else o.check={type:'search',need:2,miss:'差了一点。'};
  } else if (act === 'dup-row') {
    const copy = JSON.parse(JSON.stringify(rows[i]));
    copy.id = newId(`${sec.key.slice(0, 3)}_`, rows.map(r => r.id));
    if(key==='styles'){
      const kind=STYLE_IDS.find(k=>!rows.some(s=>s.id===k));
      if(!kind)return true;
      copy.id=kind;
    }
    if (copy.name) copy.name += ' · 副本';
    rows.splice(i + 1, 0, copy);
  } else if (act === 'del-row') {
    rows.splice(i, 1);
  } else if (act === 'add-option') {
    const r = Number(ds.row);
    rows[r].options.push({ label: '新选项', effect: 'nothing', value: 0 });
  } else if (act === 'del-option') {
    rows[Number(ds.row)].options.splice(i, 1);
  } else if (act === 'toggle-signature'&&key==='enemies') {
    const row=rows[Number(ds.row)];
    if(row.signature)delete row.signature;
    else {
      const die=state.config.diceDefs.find(d=>d.type==='attack'&&d.id);
      row.signature={name:'出其不意',at:2,period:3,diceIds:row.diceIds?.length?[...row.diceIds]:die?[die.id]:[]};
    }
  } else if (act === 'toggle-half-hp'&&key==='enemies') {
    const row=rows[Number(ds.row)],a=row.signature;
    if(a.halfHp)delete a.halfHp;
    else a.halfHp={period:2,diceIds:[...(row.diceIds?.length?row.diceIds:a.diceIds)]};
  } else if (act === 'add-pool-entry') {
    const r = Number(ds.row);
    rows[r].entries.push({ itemId: itemOptions(state.config)[0] || '', count: 1, weight: 1 });
  } else if (act === 'del-pool-entry') {
    rows[Number(ds.row)].entries.splice(i, 1);
  } else return false;
  touch();
  return true;
}
