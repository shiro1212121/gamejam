import { catalogKeys, artPath, catalog } from '../art/refs';
import { lootLights } from '../art/lootLight';
import { chestCap, defaultQuality } from '../data/chestRules';
import type { AssetCategory } from './assets';
import { state, touch } from './store';
import { FACE_KINDS, FACE_LABEL, affixOptions, colorOptions, colorLabels } from './schema';
import { esc, inputHtml, selectHtml } from './fields';
import { assetSelectHtml, assetPreviewHtml } from './assets';

const BALANCE_LABEL: Record<string, string> = {
  combatRerolls: '每场斗法重投次数',
  qualityManaSave: '无战斗骰装备每品省灵力（%）',
  maxHp: '最大生命', manaMax: '初始灵力', manaCostMove: '移动耗灵力', manaCostSearch: '搜集耗灵力',
  manaCostCombat: '战斗耗灵力', manaCostFlee: '撤退耗灵力', manaStarveDamage: '燃尽掉血',
  manaPillRestore: '灵力丹回复', fleeMoveBase: '绕开基数', fleeMovePerTier: '绕开/等级',
  moveRollBase: '移动投骰基数', searchRollBase: '暗门及眼力检定基数',
  vaultSlots: '保险库格数', affixSlots: '词条槽', rarePowerPerLevel: '稀有属性/级',
  basePower: '基础强度', rareShareCap: '稀有占比上限',
};
const LAYOUT_LABEL: Record<string, string> = {
  // cols 同时用于棋盘列数与背包列数，标签兼容两处含义
  cols: '列数（棋盘 / 背包）', rowCount: '行数', colGap: '列距', rowGap: '行距',
  originX: '原点 X', originY: '原点 Y', tileSize: '地块边长',
  tiles: '相机视野', minScale: '最小缩放', maxScale: '最大缩放', dragLimit: '拖动上限',
  rows: '背包基础行',
};

function kvCard(title: string, prefix: string, obj: any, labels: Record<string, string>): string {
  return `<div class="ed-card"><h3>${title}</h3><div class="ed-kv">${Object.keys(obj || {})
    .filter(k => typeof obj[k] === 'number')
    .map(k => `<label class="ed-f"><span>${esc(labels[k] || k)}</span>${inputHtml(`${prefix}.${k}`, obj[k], 'number')}</label>`).join('')}</div></div>`;
}

function appearance() {
  const c=state.config;
  const cats:Record<string,AssetCategory>={cast:'heroes',tiles:'tiles',props:'icons',hud:'icons',scenes:'scenes',dice:'dice'};
  const parts=catalogKeys.map(k=>{
    const cat=cats[k.split('/')[0]];
    const defaultPic=artPath(c,k),slot=c.assets?.overrides?.[k];
    return `<div class="ed-face-map-row"><span title="${esc(catalog[k].path)}">${esc(k)}</span>
      ${assetSelectHtml('global.assets.overrides.'+k,slot,cat,'（交接原图）')}
      ${assetPreviewHtml(defaultPic,'ed-art-mini')}</div>`;
  });
  const portraits=[...c.enemies,...c.ghosts].map(e=>{
    const path=c.assets?.portraits?.[e.id];
    if(/[.]/.test(e.id)||['__proto__','prototype','constructor'].includes(e.id))return `<p>请先调整 ${esc(e.id)} 的编号</p>`;
    return `<div class="ed-face-map-row"><span title="${esc(e.id)}">${esc(e.name)}</span>
      ${assetSelectHtml('global.assets.portraits.'+e.id,path,'heroes','（默认）')}
      ${assetPreviewHtml(path,'ed-art-mini')}</div>`;
  });
  return `<div class="ed-card" data-global-id="heroArt"><h3>桃源美术</h3>
    <p class="ed-hint">角色与场景默认使用交接原图。下方可逐项替换，清空覆盖即可复原。图集按脚底锚点显示，普通立绘取底边中心。</p>
    <details><summary>角色与场景、格面、定面骰、行囊和界面 · ${parts.length}</summary>
      <div class="ed-face-map">${parts.join('')}</div></details>
    <details><summary>敌人和旅人立绘 · ${portraits.length}</summary>
      <div class="ed-face-map">${portraits.join('')}</div></details>
    ${c.layout.board.heroArt||c.layout.board.sceneArt?`<details><summary>早期自定义立绘和背景</summary>
      <label class="ed-f"><span>角色待机</span>${assetSelectHtml('global.layout.board.heroArt',c.layout.board.heroArt,'heroes')}</label>
      <label class="ed-f"><span>草地场景</span>${assetSelectHtml('global.layout.board.sceneArt',c.layout.board.sceneArt,'scenes')}</label></details>`:''}
    <div class="ed-hint">单格样式在地图页配置。局内骰面图案在资源页映射。</div></div>`;
}
export function renderGlobal(): string {
  const c = state.config;
  const upg = c.balance.upgradeDefs.map((u, i) => `<tr data-global-id="${esc(u.key)}">
    <td>${esc(u.key)}</td><td>${inputHtml(`global.balance.upgradeDefs.${i}.name`, u.name, 'text')}</td>
    <td class="wide">${inputHtml(`global.balance.upgradeDefs.${i}.desc`, u.desc, 'text')}</td>
    <td>${inputHtml(`global.balance.upgradeDefs.${i}.max`, u.max, 'number')}</td>
    <td>${inputHtml(`global.balance.upgradeDefs.${i}.costBase`, u.costBase, 'number')}</td>
    <td>${inputHtml(`global.balance.upgradeDefs.${i}.costStep`, u.costStep, 'number')}</td>
    <td><button class="ed-btn" data-ed-act="stock-cost" data-i="${i}">${u.needs?'移除用料':'＋ 用料'}</button>
      ${(u.needs||[]).map((need,k)=>`<div class="ed-pool-row">${k+1}级
         ${inputHtml(`global.balance.upgradeDefs.${i}.needs.${k}.grade`,need?.grade,'number','style="width:46px"')}阶以上 ×
         ${inputHtml(`global.balance.upgradeDefs.${i}.needs.${k}.count`,need?.count,'number','style="width:46px"')}</div>`).join('')}</td>
  </tr>`).join('');
  const rings = c.rings.map((r, i) => `<tr>
    <td>${i}</td><td>${inputHtml(`global.rings.${i}.name`, r.name, 'text')}</td>
    <td>${inputHtml(`global.rings.${i}.mul`, r.mul, 'number')}</td>
    <td>${selectHtml(`global.rings.${i}.chestGradeMax`,chestCap(r,i),['1','2','3','4'],'number')}</td>
    <td>${inputHtml(`global.rings.${i}.bossName`, r.bossName, 'text')}</td>
    <td>${inputHtml(`global.rings.${i}.color`, r.color, 'color')}</td>
    <td>${inputHtml(`global.rings.${i}.glow`, r.glow, 'color')}</td>
  </tr>`).join('');
  const cols = colorOptions(c), labels = colorLabels(c);
  const dice = Object.entries(c.dice.bare).map(([type, d]) => `<div class="ed-bare-die" data-global-id="${esc(type)}">
    <div class="ed-faces"><span>${esc(type)} · 图标</span>
      ${(d.faces || []).map((f, i) => selectHtml(`global.dice.bare.${type}.faces.${i}.icon`, f?.icon || '', type==='move'?['','move']:FACE_KINDS, 'face', FACE_LABEL)).join('')}
    </div>
    ${type==='attack'||type==='defense'?`<div class="ed-faces"><span>${esc(type)} · 副图标</span>
       ${(d.faces||[]).map((f,i)=>selectHtml(`global.dice.bare.${type}.faces.${i}.extra`,f?.extra||'',FACE_KINDS,'optional',FACE_LABEL)).join('')}</div>`:''}
    <div class="ed-faces"><span>${esc(type)} · 颜色</span>
      ${(d.faces || []).map((f, i) => selectHtml(`global.dice.bare.${type}.faces.${i}.color`, f?.color || '', ['', ...cols], 'optional', labels)).join('')}
    </div>
  </div>`).join('');
  const quiz = c.quiz.map((q, i) => `<div class="ed-quiz">
    <input type="text" data-bind="global.quiz.${i}.q" data-kind="text" value="${esc(q.q)}" />
    ${q.a.map((a, j) => `<div class="ed-row">
      <input type="text" data-bind="global.quiz.${i}.a.${j}.label" data-kind="text" value="${esc(a.label)}" style="flex:1" />
      <input type="text" data-bind="global.quiz.${i}.a.${j}.desc" data-kind="text" value="${esc(a.desc)}" style="flex:2" />
      ${selectHtml(`global.quiz.${i}.a.${j}.affix`, a.affix, affixOptions(c))}
    </div>`).join('')}
  </div>`).join('');
  const maps = c.maps.map(m => `<div class="ed-row" data-global-id="${esc(m.id)}">
    <span class="ed-hint" style="width:70px">${esc(m.id)}</span>
    ${inputHtml(`global.maps.${c.maps.indexOf(m)}.name`, m.name, 'text', 'style="flex:1"')}
    <span class="ed-hint">${m.tiles.length} 格</span>
    <button class="ed-btn ${c.meta.activeMapId === m.id ? 'active' : ''}" data-ed-act="activate-map" data-id="${esc(m.id)}">${c.meta.activeMapId === m.id ? '已启用' : '设为启用'}</button>
  </div>`).join('');

  return `<div class="ed-h">全局</div>
    <div class="ed-sub">基础数值、圈层、骰面、升级项、答题与地图清单。改动即时写入本地草稿。</div>
    <div class="ed-grid2">
      ${kvCard('基础数值', 'global.balance', c.balance, BALANCE_LABEL)}
      <div>
        ${kvCard('布局 · 棋盘', 'global.layout.board', c.layout.board, LAYOUT_LABEL)}
        ${kvCard('布局 · 相机 / 背包', 'global.layout.view', c.layout.view, LAYOUT_LABEL)}
        ${kvCard('布局 · 背包', 'global.layout.bag', c.layout.bag, LAYOUT_LABEL)}
      </div>
    </div>
    ${appearance()}
    <div class="ed-card" data-global-id="initialStash"><h3>初始装备</h3>
      ${inputHtml('global.balance.initialStash', c.balance.initialStash, 'idlist', 'style="width:100%"')}
      <div class="ed-hint" style="margin-top:6px">道具 id，逗号分隔。答题结束后发给玩家。</div></div>
    <div class="ed-card"><h3>宝箱 · 命中搜集面数与品质</h3>
      <div class="ed-row">${defaultQuality.map((fallback,i)=>`<label class="ed-f"><span>${i} 面</span>${selectHtml('global.balance.chestQualityByHits.'+i,
        c.balance.chestQualityByHits?.[i]??fallback,lootLights.map((_,n)=>String(n+1)),'number',
        Object.fromEntries(lootLights.map((v,n)=>[n+1,v.name+'品'])))}</label>`).join('')}</div>
      <div class="ed-hint">低、中、高级箱分别投 3、5、7 颗骰子。默认一次。装备、词条、心法可增加自选重骰次数。物品原款由当地候选库和圈层上限决定。每升一品多一个战斗图标，没有可强化的战斗骰时改为省灵力。</div>
    </div>
    <div class="ed-card"><h3>圈层</h3><div class="ed-table-wrap"><table class="ed-table">
      <thead><tr><th>序</th><th>名称</th><th>倍率</th><th>宝箱最高品阶</th><th>Boss 名</th><th>底色</th><th>辉光</th></tr></thead>
      <tbody>${rings}</tbody></table></div></div>
    <div class="ed-card"><h3>基础骰面（每类 6 面）</h3>${dice}
      <div class="ed-hint" style="margin-top:6px">空面显示为空；配置到面上的图标即生效。颜色从「颜色预设」里选，心法按颜色统计时也会算上基础骰。</div></div>
    <div class="ed-card"><h3>局外升级项</h3><div class="ed-table-wrap"><table class="ed-table">
      <thead><tr><th>key</th><th>名称</th><th>描述</th><th>上限</th><th>基础价</th><th>每级加价</th><th>修行用料</th></tr></thead>
      <tbody>${upg}</tbody></table></div></div>
    <div class="ed-card"><h3>答题（决定初始词条）</h3>${quiz}</div>
    <div class="ed-card"><h3>地图清单</h3>${maps}
      <div class="ed-hint" style="margin-top:6px">当前启用：<code>${esc(c.meta.activeMapId)}</code>；在「地图」页编辑具体拓扑。</div></div>`;
}

export function handleGlobalClick(act: string, ds: DOMStringMap): boolean {
  if(act==='stock-cost') {
    const u=state.config.balance.upgradeDefs[Number(ds.i)];
    if(u.needs)delete u.needs;
    else u.needs=Array.from({length:u.max},(_,k)=>({grade:Math.min(k+1,4),count:1}));
    touch();return true;
  }
  if (act === 'activate-map') {
    state.config.meta.activeMapId = ds.id!;
    touch();
    return true;
  }
  return false;
}
