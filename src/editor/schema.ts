import type { GameConfig } from '../data/types';

export type FieldType = 'text' | 'number' | 'select' | 'bool' | 'idlist' | 'faces' | 'stats' | 'options' | 'color';
export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  min?: number; max?: number; step?: number;
  wide?: boolean;
}
export interface SectionDef {
  key: 'items' | 'enemies' | 'ghosts' | 'events' | 'affixes';
  label: string;
  unit: string;
  fields: FieldDef[];
  create: () => any;
}

export const FACE_KINDS = ['', 'attack', 'defense', 'move', 'search', 'heal', 'crit', 'energy'];
export const FACE_LABEL: Record<string, string> = {
  '': '空', attack: '攻击 ⚔', defense: '防御 ⛨', move: '移动 ➜', search: '搜集 ⌕',
  heal: '治疗 ✚', crit: '暴击 ✦', energy: '能量 ◇',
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
export const STAT_KEYS = ['atk', 'shield', 'hp', 'move', 'search', 'extraDie', 'manaSave'];
export const STAT_LABEL: Record<string, string> = {
  atk: '攻击', shield: '护盾', hp: '生命', move: '移动', search: '搜集', extraDie: '额外骰', manaSave: '省灵力',
};

export const SECTIONS: SectionDef[] = [
  {
    key: 'items', label: '道具', unit: '件道具',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'icon', label: '图标', type: 'text' },
      { key: 'kind', label: '类型', type: 'select', options: ['equipment', 'material', 'consumable'] },
      { key: 'rarity', label: '稀有度', type: 'select', options: ['common', 'rare', 'epic'] },
      { key: 'slot', label: '槽位', type: 'select', options: ['', 'weapon', 'armor', 'head', 'trinket'] },
      { key: 'power', label: '强度', type: 'number' },
      { key: 'w', label: '占宽', type: 'number', min: 0, max: 4 },
      { key: 'h', label: '占高', type: 'number', min: 0, max: 4 },
      { key: 'manaRestore', label: '回灵力', type: 'number' },
      { key: 'materialValue', label: '材料值', type: 'number' },
      { key: 'color', label: '颜色', type: 'color' },
      { key: 'desc', label: '描述', type: 'text', wide: true },
      { key: 'dice', label: '骰子（6 面）', type: 'faces', wide: true },
    ],
    create: () => ({
      id: '', name: '新道具', icon: '✦', kind: 'equipment', rarity: 'common',
      slot: 'trinket', power: 3, desc: '', color: '#8fa0ac',
      dice: { name: '新骰', color: '#8fa0ac', type: 'attack', faces: Array.from({ length: 6 }, () => ({ icon: null })) },
    }),
  },
  {
    key: 'enemies', label: '敌人', unit: '个敌人',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'icon', label: '图标', type: 'text' },
      { key: 'hp', label: '生命', type: 'number' },
      { key: 'attack', label: '攻击', type: 'number' },
      { key: 'tier', label: '等级', type: 'number' },
      { key: 'boss', label: 'Boss', type: 'bool' },
      { key: 'ring', label: '圈层', type: 'number' },
      { key: 'rewards', label: '固定奖励', type: 'idlist', wide: true },
    ],
    create: () => ({ id: '', name: '新敌人', icon: '✕', hp: 5, attack: 2, tier: 1, rewards: [] }),
  },
  {
    key: 'ghosts', label: '心魔', unit: '个心魔',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'name', label: '名称', type: 'text' },
      { key: 'icon', label: '图标', type: 'text' },
      { key: 'tier', label: '等级', type: 'number' },
      { key: 'hpBase', label: '生命基数', type: 'number' },
      { key: 'hpPerPower', label: '生命/强度', type: 'number', step: 0.01 },
      { key: 'hpCap', label: '生命上限', type: 'number' },
      { key: 'attackBase', label: '攻击基数', type: 'number' },
      { key: 'attackPerPower', label: '攻击/强度', type: 'number', step: 0.01 },
      { key: 'attackCap', label: '攻击上限', type: 'number' },
      { key: 'gear', label: '携带构筑', type: 'idlist', wide: true },
      { key: 'rewards', label: '固定掉落', type: 'idlist', wide: true },
    ],
    create: () => ({
      id: '', name: '新心魔', icon: '◈', tier: 3,
      hpBase: 14, hpPerPower: 0.06, hpCap: 20,
      attackBase: 2, attackPerPower: 0.02, attackCap: 4,
      gear: [], rewards: [],
    }),
  },
  {
    key: 'events', label: '事件', unit: '个事件',
    fields: [
      { key: 'id', label: 'id', type: 'text' },
      { key: 'title', label: '标题', type: 'text' },
      { key: 'text', label: '正文', type: 'text', wide: true },
      { key: 'options', label: '选项', type: 'options', wide: true },
    ],
    create: () => ({
      id: '', title: '新事件', text: '',
      options: [{ label: '选项一', effect: 'nothing', value: 0 }],
    }),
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
export function affixOptions(c: GameConfig): string[] { return c.affixes.map(a => a.id); }
