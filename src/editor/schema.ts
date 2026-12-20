import type { GameConfig } from '../data/types';

export type FieldType =
  'text' | 'number' | 'select' | 'bool' | 'idlist' | 'dicelist' | 'faces' | 'icon' |
  'diceFaces' | 'condition' | 'effects' | 'stats' | 'options' | 'poolEntries' | 'color' | 'ref' | 'caps' | 'recaps' | 'favor' | 'eventList' | 'signature';
export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  min?: number; max?: number; step?: number;
  wide?: boolean;
}
export interface SectionDef {
  key: 'items' | 'lootPools' | 'diceDefs' | 'diceColors' | 'techniques'
    | 'enemies' | 'ghosts' | 'events' | 'affixes' | 'eventPools' | 'styles';
  label: string;
  unit: string;
  fields: FieldDef[];
  create: () => any;
}

export const FACE_KINDS = ['', 'attack', 'defense', 'move', 'search', 'heal', 'crit', 'energy', 'critUp','poison','seal','star'];
export const FACE_LABEL: Record<string, string> = {
  '': '空', attack: '攻击 ⚔', defense: '防御 ⛨', move: '移动 ➜', search: '搜集 ⌕',
  heal: '治疗 ✚', crit: '暴击 ✦', energy: '能量 ◇', critUp:'暴伤', poison:'蚀', seal:'封', star:'星',
};
export const DICE_TYPES = ['attack', 'defense', 'move', 'search'];
export const TILE_KINDS = ['start', 'empty', 'enemy', 'ghost', 'event', 'gate', 'extract'];
export const KIND_LABEL: Record<string, string> = {
  start: '起点', empty: '空地', enemy: '敌人', ghost: '心魔', event: '事件', gate: 'Boss 门', extract: '撤离点',
};
export const KIND_COLOR: Record<string, string> = {
  start: '#4c6b7a', empty: '#2c4350', enemy: '#8d3f3c', ghost: '#5a4385',
  event: '#8a6a2e', gate: '#7d3550', extract: '#2f6a52',
};
export const EFFECTS = ['heal', 'mana', 'loot', 'material', 'damage', 'nothing'];
export const EFFECT_LABEL: Record<string, string> = {
  heal: '回血', mana: '灵力', loot: '战利品', material: '材料', damage: '掉血', nothing: '无',
};
export const STAT_KEYS = ['atk', 'shield', 'hp', 'move', 'search', 'chestRerolls', 'extraDie', 'manaSave'];
export const STAT_LABEL: Record<string, string> = {
  atk: '攻击', shield: '护盾', hp: '生命', move: '移动', search: '探查', chestRerolls:'每箱重骰', extraDie: '额外骰（开箱除外）', manaSave: '省灵力',
};

export const SECTIONS: SectionDef[] = [
  {
    key: 'items', label: '道具', unit: '件道具',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'icon', label: '图标', type: 'icon' },
      { key: 'kind', label: '类型', type: 'select', options: ['equipment', 'material', 'consumable'] },
      { key: 'rarity', label: '稀有度', type: 'select', options: ['common', 'rare', 'epic'] },
      { key: 'slot', label: '槽位', type: 'select', options: ['', 'weapon', 'armor', 'shoes', 'trinket', 'backpack'] },
      { key: 'grade', label: '品阶', type: 'number', min:1, max:4 },
      { key: 'lootLevel', label: '非开箱光球等级', type: 'select' },
      { key: 'styleId', label: '流派', type: 'ref' },
      { key: 'power', label: '强度', type: 'number' },
      { key: 'w', label: '占宽', type: 'number', min: 0, max: 4 },
      { key: 'h', label: '占高', type: 'number', min: 0, max: 4 },
      { key: 'bagCols', label: '背包列数', type: 'number', min: 1, max: 8 },
      { key: 'bagRows', label: '背包行数', type: 'number', min: 1, max: 8 },
      { key: 'manaRestore', label: '回灵力', type: 'number' },
      { key: 'chestRerolls', label: '装备后每箱重骰', type: 'number' },
      { key: 'materialValue', label: '材料值', type: 'number' },
      { key: 'refine', label: '修行用料', type: 'bool' },
      { key: 'upgradeTo', label: '升阶成品', type: 'ref' },
      { key: 'afterUnlock', label: '已开门换发', type: 'ref' },
      { key: 'exclusiveEventId', label: '唯一事件', type: 'ref' },
      { key: 'color', label: '颜色', type: 'color' },
      { key: 'desc', label: '描述', type: 'text', wide: true },
      { key: 'diceIds', label: '骰子（可多个）', type: 'dicelist', wide: true },
    ],
    create: () => ({
      id: '', name: '新道具', icon: '✦', kind: 'equipment', rarity: 'common',
      slot: 'trinket', power: 3, desc: '', color: '#8fa0ac', diceIds: [],
    }),
  },
  {
    key: 'lootPools', label: '道具库', unit: '个道具库',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'favor', label: '定向倍率 / fixed', type: 'favor' },
      { key: 'entries', label: '道具组（道具 / 个数 / 权重）', type: 'poolEntries', wide: true },
    ],
    create: () => ({ id: '', name: '新道具库', entries: [] }),
  },
  {
    key: 'diceDefs', label: '骰子', unit: '枚骰子',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'type', label: '类型', type: 'select', options: DICE_TYPES },
      { key: 'color', label: '骰体色', type: 'color' },
      { key: 'faces', label: '骰面（图标 + 颜色 · 6 面）', type: 'diceFaces', wide: true },
    ],
    create: () => ({
      id: '', name: '新骰', color: '#8fa0ac', type: 'attack',
      faces: Array.from({ length: 6 }, () => ({ icon: null })),
    }),
  },
  {
    key: 'diceColors', label: '颜色预设', unit: '种颜色',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'hex', label: '色值', type: 'color' },
    ],
    create: () => ({ id: '', name: '新颜色', hex: '#57d9c8' }),
  },
  {
    key: 'styles', label: '流派', unit: '支',
    fields:[
      {key:'id',label:'机制 ID',type:'text'},
      {key:'name',label:'名称',type:'text'},
      {key:'colorId',label:'颜色',type:'ref'},
      {key:'unit',label:'单位',type:'text'},
      {key:'threshold',label:'触发阈值',type:'number'},
      {key:'caps',label:'各档上限 · 1 / 2 / 3 / 4 件 / 第五档',type:'caps',wide:true},
      {key:'trainingSteps',label:'心法加档 · 1–4，空为 4',type:'number'},
      {key:'techniqueId',label:'配套心法',type:'ref'},
      {key:'bonusDice',label:'追投或神攻骰 · 一至四阶',type:'dicelist',wide:true},
      {key:'guardDice',label:'神防骰 · 一至四阶',type:'dicelist',wide:true},
      {key:'desc',label:'效果',type:'text',wide:true},
    ],
    create:()=>({id:'',name:'新流派',colorId:'',unit:'次',threshold:1,caps:[1,2,3,4,5],trainingSteps:1,techniqueId:'',desc:''}),
  },
  {
    key: 'techniques', label: '心法', unit: '门心法',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'color', label: '颜色', type: 'color' },
      { key: 'desc', label: '描述', type: 'text', wide: true },
      { key: 'chestRerolls', label: '装配后每箱重骰', type: 'number' },
      { key: 'combatRerolls', label: '每场斗法额外重投', type: 'number' },
      { key: 'rerollShield', label: '每次重投当轮加盾', type: 'number' },
      { key: 'condition', label: '触发条件（与 / 或 / 非 可嵌套）', type: 'condition', wide: true },
      { key: 'effects', label: '额外效果（公式）', type: 'effects', wide: true },
    ],
    create: () => ({
      id: '', name: '新心法', color: '#b79bff', desc: '',
      condition: { kind: 'always' },
      effects: [{ type: 'damage', terms: [{ op: '+', kind: 'const', value: 1 }] }],
    }),
  },
  {
    key: 'enemies', label: '敌人', unit: '个敌人',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'icon', label: '图标', type: 'icon' },
      { key: 'hp', label: '生命', type: 'number' },
      { key: 'retreatDamage', label: '撤退扣血', type: 'number' },
      { key: 'tier', label: '等级', type: 'number' },
      { key: 'boss', label: 'Boss', type: 'bool' },
      { key: 'ring', label: '圈层', type: 'number' },
      { key: 'diceIds', label: '骰子（可多个）', type: 'dicelist', wide: true },
      { key: 'signature', label: '预告招式 · 当轮替换骰池', type: 'signature', wide: true },
      { key: 'rewards', label: '固定奖励', type: 'idlist', wide: true },
    ],
    create: () => ({ id: '', name: '新敌人', icon: '✕', hp: 5, retreatDamage: 1, tier: 1, diceIds: [], rewards: [] }),
  },
  {
    key: 'ghosts', label: '心魔', unit: '个心魔',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'icon', label: '图标', type: 'icon' },
      { key: 'tier', label: '等级', type: 'number' },
      { key: 'hpBase', label: '生命基数', type: 'number' },
      { key: 'hpPerPower', label: '生命/强度', type: 'number', step: 0.01 },
      { key: 'hpCap', label: '生命上限', type: 'number' },
      { key: 'powerDieId', label: '成长骰', type: 'ref' },
      { key: 'diceBase', label: '成长骰基数', type: 'number' },
      { key: 'dicePerPower', label: '每点强度加骰', type: 'number', step: 0.001 },
      { key: 'diceCap', label: '成长骰上限', type: 'number' },
      { key: 'gear', label: '携带构筑', type: 'idlist', wide: true },
      { key: 'diceIds', label: '额外骰子', type: 'dicelist', wide: true },
      { key: 'rewards', label: '固定掉落', type: 'idlist', wide: true },
    ],
    create: () => ({
      id: '', name: '新心魔', icon: '◈', tier: 3,
      hpBase: 14, hpPerPower: 0.06, hpCap: 20,
      diceBase: 1, dicePerPower: 0.01, diceCap: 2,
      gear: [], rewards: [],
    }),
  },
  {
    key: 'events', label: '事件', unit: '个事件',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'title', label: '标题', type: 'text' },
      { key: 'text', label: '正文', type: 'text', wide: true },
      { key:'series',label:'系列名',type:'text' },
      { key:'after',label:'前一集',type:'ref' },
      { key:'sideStory',label:'外传首集 · 前一集需为别篇结局',type:'bool' },
      { key:'recaps',label:'前集选项回顾 · 每行一条',type:'recaps',wide:true },
      { key: 'options', label: '选项', type: 'options', wide: true },
    ],
    create: () => ({
      id: '', title: '新事件', text: '',
      options: [{ label: '选项一', effect: 'nothing', value: 0 }],
    }),
  },
  {
    key:'eventPools',label:'事件池',unit:'个事件池',
    fields:[
      {key:'id',label:'id',type:'text'},
      {key:'name',label:'名称',type:'text'},
      {key:'events',label:'事件 ID 列表 · 逗号分隔',type:'eventList',wide:true},
    ],
    create:()=>({id:'',name:'新事件池',events:[]}),
  },
  {
    key: 'affixes', label: '词条', unit: '个词条',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'color', label: '颜色', type: 'color' },
      { key: 'power', label: '强度', type: 'number' },
      { key: 'desc', label: '描述', type: 'text', wide: true },
      { key: 'stats', label: '效果', type: 'stats', wide: true },
    ],
    create: () => ({ id: '', name: '新词条', color: '#57d9c8', power: 3, desc: '', stats: {} }),
  },
];

/** refId 下拉：按格子类型给出可选择的内容 id */
export function refOptions(c: GameConfig, kind: string): string[] {
  if (kind === 'enemy') return c.enemies.filter(e => !e.boss).map(e => e.id);
  if (kind === 'gate') return c.enemies.filter(e => e.boss).map(e => e.id);
  if (kind === 'ghost') return c.ghosts.map(g => g.id);
  if (kind === 'event') return c.events.map(e => e.id);
  return [];
}
export function itemOptions(c: GameConfig): string[] { return c.items.map(i => i.id); }
export function poolOptions(c: GameConfig): string[] { return c.lootPools.map(p => p.id); }
export function poolLabels(c: GameConfig): Record<string, string> {
  return Object.fromEntries(c.lootPools.map(p => [p.id, `${p.name} (${p.id})`]));
}
export function affixOptions(c: GameConfig): string[] { return c.affixes.map(a => a.id); }
export function diceOptions(c: GameConfig): string[] { return c.diceDefs.map(d => d.id || ''); }
export function colorOptions(c: GameConfig): string[] { return c.diceColors.map(x => x.id); }
export function colorLabels(c: GameConfig): Record<string, string> {
  return Object.fromEntries(c.diceColors.map(x => [x.id, `${x.name} (${x.id})`]));
}
export const COND_KINDS = ['always', 'icon', 'color', 'and', 'or', 'not'];
export const COND_LABEL: Record<string, string> = {
  always: '无条件', icon: '掷出图标', color: '掷出颜色', and: '与（全部满足）', or: '或（任一满足）', not: '非（取反）',
};
export const CMP_OPTIONS = ['>=', '==', '<='];
export const CMP_LABEL: Record<string, string> = { '>=': '≥', '==': '＝', '<=': '≤' };
export const OP_OPTIONS = ['+', '-', '*', '/'];
export const OP_LABEL: Record<string, string> = { '+': '+ 加', '-': '− 减', '*': '× 乘', '/': '÷ 除' };
export const TERM_KINDS = ['const', 'icon', 'color'];
export const TERM_LABEL: Record<string, string> = { const: '直接填数值', icon: '图标数量', color: '颜色数量' };
