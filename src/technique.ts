import { DICE_COLOR_MAP, FACE_LABEL } from './config';
import type {
  DiceFace, FormulaTerm, TechniqueCondition, TechniqueDef, TechniqueEffect,
} from './types';

/**
 * 心法求值的纯逻辑层：编辑器用它预览公式文案，战斗用它算实际提升量。
 * 一次攻击掷骰 = 一组投中的骰面；心法条件只在这组骰面里统计图标与颜色数量。
 */
export interface RollContext {
  /** 图标 → 个数；空面记为 'blank' */
  icon: Record<string, number>;
  /** 预设颜色 id → 个数 */
  color: Record<string, number>;
}

export function rollContext(roll: { face: DiceFace }[]): RollContext {
  const ctx: RollContext = { icon: {}, color: {} };
  for (const r of roll) {
    const k = r.face.icon || 'blank';
    ctx.icon[k] = (ctx.icon[k] || 0) + 1;
    if (r.face.extra) ctx.icon[r.face.extra] = (ctx.icon[r.face.extra] || 0) + 1;
    if (r.face.color) ctx.color[r.face.color] = (ctx.color[r.face.color] || 0) + 1;
  }
  return ctx;
}

const cmpLabel: Record<string, string> = { '>=': '≥', '==': '＝', '<=': '≤' };
function compare(a: number, op: string, b: number): boolean {
  if (op === '>=') return a >= b;
  if (op === '<=') return a <= b;
  if (op === '==') return a === b;
  return false;
}

export function checkCondition(n: TechniqueCondition | undefined, ctx: RollContext, depth = 0): boolean {
  if (!n || depth > 8) return false;
  switch (n.kind) {
    case 'always': return true;
    case 'icon': return compare(ctx.icon[n.icon] || 0, n.cmp, n.n);
    case 'color': return compare(ctx.color[n.color] || 0, n.cmp, n.n);
    case 'and': return (n.children || []).every(ch => checkCondition(ch, ctx, depth + 1));
    case 'or': return (n.children || []).some(ch => checkCondition(ch, ctx, depth + 1));
    case 'not': return !checkCondition(n.child, ctx, depth + 1);
    default: return false;
  }
}

function termValue(t: FormulaTerm, ctx: RollContext): number {
  if (t.kind === 'const') return Number(t.value) || 0;
  if (t.kind === 'icon') return ctx.icon[t.icon || 'blank'] || 0;
  if (t.kind === 'color') return ctx.color[t.color || ''] || 0;
  return 0;
}

/** 从左到右依次做加减乘除；除零按 0 处理，结果由调用方四舍五入 */
export function evalFormula(terms: FormulaTerm[] | undefined, ctx: RollContext): number {
  if (!terms?.length) return 0;
  let v = termValue(terms[0], ctx);
  for (let i = 1; i < terms.length; i++) {
    const x = termValue(terms[i], ctx);
    switch (terms[i].op) {
      case '+': v += x; break;
      case '-': v -= x; break;
      case '*': v *= x; break;
      case '/': v = x === 0 ? 0 : v / x; break;
    }
  }
  return Number.isFinite(v) ? v : 0;
}

// ---------------------------------------------------------------- 文案（编辑器预览 / 战斗日志共用）
export function iconLabel(icon: string): string {
  return FACE_LABEL[icon as keyof typeof FACE_LABEL] || icon || '空';
}
export function colorLabel(id: string): string {
  return DICE_COLOR_MAP[id]?.name || id || '未设颜色';
}
export function termLabel(t: FormulaTerm): string {
  if (t.kind === 'const') return String(t.value ?? 0);
  if (t.kind === 'icon') return `${iconLabel(t.icon || 'blank')}图标数`;
  if (t.kind === 'color') return `${colorLabel(t.color || '')}数`;
  return '?';
}
const opLabel: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };
export function formulaLabel(terms: FormulaTerm[] | undefined): string {
  if (!terms?.length) return '（空公式）';
  return terms.map((t, i) => (i ? `${opLabel[t.op] || t.op} ` : '') + termLabel(t)).join(' ');
}
export function conditionLabel(n: TechniqueCondition | undefined, depth = 0): string {
  if (!n || depth > 8) return '（无条件）';
  if (n.kind === 'always') return '无条件';
  if (n.kind === 'icon') return `${iconLabel(n.icon)}图标 ${cmpLabel[n.cmp] || n.cmp} ${n.n}`;
  if (n.kind === 'color') return `${colorLabel(n.color)} ${cmpLabel[n.cmp] || n.cmp} ${n.n}`;
  if (n.kind === 'and') return (n.children || []).map(x => conditionLabel(x, depth + 1)).join(' 且 ');
  if (n.kind === 'or') return (n.children || []).map(x => conditionLabel(x, depth + 1)).join(' 或 ');
  if (n.kind === 'not') return `非（${conditionLabel(n.child, depth + 1)}）`;
  return '（无条件）';
}
export function effectLabel(e: TechniqueEffect): string {
  return `${e.type === 'damage' ? '伤害' : '护盾'} + ${formulaLabel(e.terms)}`;
}

export interface TechniqueResult {
  damage: number;
  shield: number;
  /** 已经被触发的心法，供战斗日志展示 */
  fired: { name: string; detail: string }[];
}

/** 一次攻击掷骰里，所有已装备心法按顺序结算 */
export function resolveTechniques(techs: TechniqueDef[], roll: { face: DiceFace }[]): TechniqueResult {
  const ctx = rollContext(roll);
  const out: TechniqueResult = { damage: 0, shield: 0, fired: [] };
  for (const t of techs) {
    if (!checkCondition(t.condition, ctx)) continue;
    const detail: string[] = [];
    for (const e of t.effects || []) {
      const v = Math.round(evalFormula(e.terms, ctx));
      if (e.type === 'damage') out.damage += v; else out.shield += v;
      detail.push(`${e.type === 'damage' ? '伤害' : '护盾'} +${v}`);
    }
    out.fired.push({ name: t.name, detail: detail.join('、') });
  }
  return out;
}
