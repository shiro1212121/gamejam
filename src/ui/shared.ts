import { weaponOf, heldWeapon } from '../art/held';
import { weaponPath } from '../art/weapons';
import { assetUrl, BASE, ITEM_MAP } from '../config';
import { itemSign } from '../art/itemSigns';
import { lootLights } from '../art/lootLight';
import { artSrc } from '../art/resolve';
import type { ArtKey } from '../art/refs';
import { G, bagCells, bagUsedCells, manaSaveChance } from '../state';
import type { ItemDef, StyleRank } from '../types';

export const $=(id:string)=>document.getElementById(id)!;
export const esc=(v:unknown)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export const safeColor=(s:string,def='#246b52')=>/^#[0-9a-f]{6}$/i.test(s)?s:def;
export const artImg=(key:ArtKey,cls='',alt='')=>`<img class="piece ${cls}" alt="${esc(alt)}" draggable="false" src="${esc(artSrc(key))}">`;
export function travelerImage(cls='',kind=heldWeapon(),alt=''){
  return kind?`<img class="piece ${cls}" alt="${esc(alt)}" draggable="false" src="${esc(assetUrl(weaponPath(kind)))}">`:artImg('cast/girl',cls,alt);
}
export const userImage=(path:string)=>`<img class="art-icon" alt="" draggable="false" src="${esc(assetUrl(path))}">`;
export const life=(n:number,max:number)=>Math.min(100,Math.max(0,n*100/Math.max(1,max)));

/** 用未取整的占用率选一种整条填充色。60% 到 80% 在蓝、红两色间插值。 */
export function bagMeter(used=bagUsedCells(), capacity=bagCells()){
  const pct=life(used,capacity);
  const t=Math.max(0,Math.min(1,(pct-60)/20));
  const mix=(a:number,b:number)=>Math.round(a+(b-a)*t);
  const color=pct<30?'#1fa468':`rgb(${mix(40,222)},${mix(126,56)},${mix(222,65)})`;
  return `<span class="bag-meter" role="progressbar" aria-label="行囊占用" aria-valuemin="0" aria-valuemax="${capacity}" aria-valuenow="${used}" aria-valuetext="已用 ${Math.round(pct)}%">
    <span style="width:${pct}%;background-color:${color}"></span></span>`;
}

export function wornStyle({def,pieces,limit}:StyleRank) {
  return `${esc(def.name)} ${pieces} 件 · ${esc(def.unit)}上限 ${limit}`;
}

export function actionPrice(cost:number) {
  if(G.run.active&&G.run.mana<=0){
    const dmg=BASE.manaStarveDamage;
    return `<span class="hazard">${manaSaveChance()?'可能':''}耗 ${dmg} 气血${G.run.hp<=dmg?' · 危险':''}</span>`;
  }
  return cost?`${cost} 灵力`:'不耗灵力';
}
export const rarityName=(d:ItemDef)=>d.baseId?lootLights[d.lootLevel-1].name+'品':({common:'普通',rare:'稀有',epic:'珍品'})[d.rarity]||'普通';

/** 开箱物品用同一张色表标明品质，流派小签仍保留流派色。 */
export function chestTone(d:ItemDef){
  if(!d?.baseId)return '';
  const {rim,light}=lootLights[d.lootLevel-1];
  return `--quality:${rim};--glow:color-mix(in srgb,${light} 21%,#fffdf3);`;
}
const iconPaths:Record<string,string>={
  weapon:'<path fill="#ffdf9d" d="M18 38 44 8 55 5 53 17 26 44Z"/><path fill="#fff7dc" d="m25 36 28-28-24 33"/><path stroke="#6a3131" stroke-width="7" d="M22 42 11 54"/><path fill="#e7a54a" d="m14 29-5 6 20 20 6-6z"/><circle cx="11" cy="54" r="5"/>',
  mirror:'<path d="M32 3 51 11 60 30 52 49 32 58 12 49 4 30 12 11Z" fill="#f8c866"/><path d="M32 8 48 14 55 30 48 46 32 53 16 46 9 30 16 14Z" fill="#2e8278" stroke-width="1.8"/><path stroke="#ffe2a2" d="M28 12h8m-8 37h8M14 27v7m36-7v7m-33-13 5-5m20 28 5-5M17 39l5 5m20-28 5 5"/><circle cx="32" cy="30" r="14" fill="#fff7d6"/><path d="M32 16a14 14 0 0 1 0 28c-10 0-10-14 0-14s10-14 0-14" fill="#25273c" stroke="none"/><circle cx="32" cy="23" r="2" fill="#25273c" stroke="none"/><circle cx="32" cy="37" r="2" fill="#fff7d6" stroke="none"/>',
  talisman:'<path d="m10 12 25-9 17 47-26 10z" fill="#ed9460"/><path d="m24 4 29 7-12 50-29-7z" fill="#ffe18b"/><path stroke="#b13531" stroke-width="3.5" fill="none" d="m28 13 13 3m-16 4 18 4m-10-7-4 18 9-4-9 16m-5-20 13 16m-16 2 11 5"/>',
  token:'<path d="M32 45v13m-5-2 5-4 5 4" stroke="#ac3633" stroke-width="5"/><path d="M32 3 51 16 46 48 32 54 18 48 13 16Z" fill="#e8a644"/><path d="M32 9 45 19 41 43 32 47 23 43 19 19Z" fill="#b53935" stroke-width="2"/><path d="m24 26 8-9 8 9m-10 0 4 1m-8 5h11l-6 8" stroke="#ffeaad" stroke-width="3" fill="none"/>',
  armor:'<path fill="#65b49a" d="M22 9 9 15 3 34l12 6 6-12-6 25q18 8 34 0l-6-25 6 12 12-6-6-19-13-6Z"/><path fill="#fff8d8" d="m21 10 6-3 5 12 6-12 6 3-13 24-5-6 3-4z"/><path fill="#ef8661" d="M19 32h26v7H19z"/><path d="m36 37 7 13m-7-13-1 14"/>',
  shoes:'<path fill="#80bfc0" d="M10 10h25l-3 20q2 7 13 2 18-9 13 11-4 14-32 10H8l-1-9q9-3 8-16Z"/><path fill="#ffdb7d" d="M7 9h32v9H7z"/><path fill="#ffffdf" d="M8 44q38 4 50-5l-2 9q-8 9-48 5Z"/><path d="M14 36q12 0 17-9"/>',
  trinket:'<path stroke="#ae4140" stroke-width="5" d="M31 20q-8-16-15-11-4 5 11 10m6 1q8-16 15-11 4 5-11 10M33 48v11"/><path fill="#96ddbf" d="m31 14 19 17-19 21-18-21Z"/><path fill="#398c75" d="m31 23 9 9-9 10-9-10Z"/><circle cx="31" cy="32" r="4"/>',
  crystal:'<path fill="#b9eada" d="M8 23 21 8h22l13 15-24 34Z"/><path fill="#76c3a7" d="M9 24h46L32 56Z"/><path fill="#d8fff2" d="M21 24 32 9l11 15-11 30Z"/>',
  coin:'<ellipse cx="31" cy="40" rx="24" ry="11"/><ellipse fill="#f5bb54" cx="30" cy="34" rx="24" ry="11"/><ellipse fill="#f7d678" cx="34" cy="23" rx="23" ry="13"/><ellipse fill="none" stroke="#cf8134" cx="34" cy="23" rx="16" ry="8"/><path fill="#fff5cc" d="M29 20h11v7H29z"/>',
  key:'<path stroke="#e9a239" stroke-width="10" d="M36 28 9 54"/><path fill="#efb253" d="M30 21a14 14 0 1 1 12 14l-8-1-9 9 4 6-6 5-5-5-9 9-6-5 27-27Z"/><circle cx="44" cy="20" r="6" fill="#f8faeb"/>',
  pill:'<path fill="#d46a54" d="M23 6h17v9H23z"/><path fill="#ffe7b3" d="M21 14h22v7l-5 2v4q23 10 9 26-18 13-31 0Q2 37 26 27v-4l-5-2Z"/><path fill="#40ae92" d="M11 39h40q2 20-19 20T11 39Z"/><path fill="#ffea93" d="m32 31 11 11-11 11-11-11Z"/>',
  leaf:'<path d="M8 45Q4 11 55 7 53 51 20 51Z" fill="#74c296"/><path d="m6 57 36-35M25 38l-1-13m7 8 12 1"/>',
  flower:'<path fill="#fcada8" d="M32 17Q44-4 52 11q4 8-8 15 26-2 14 14-5 6-16 0 15 20-2 18-7 0-9-11-8 21-18 8-5-7 6-15-23 6-15-10 2-6 16-4Q3 9 19 7q9-1 13 10Z"/><circle cx="31" cy="31" r="8"/>',
  lock:'<path fill="none" stroke-width="7" d="M18 30V17C18 1 46 1 46 17v13"/><rect x="10" y="24" width="44" height="32" rx="7"/><path fill="#a46034" d="M28 35h8l-1 13h-6Z"/>',
};
export function emblem(key:string,cls='') {
  return `<svg class="emblem ${cls}" viewBox="0 0 64 64" aria-hidden="true" fill="#ffcf69" stroke="#34283c" stroke-linejoin="round" stroke-linecap="round" stroke-width="3">${iconPaths[key]||iconPaths.flower}</svg>`;
}
export function itemIcon(d:ItemDef) {
  if(!d)return emblem('flower');
  if(d.icon?.startsWith('art/'))return userImage(d.icon);
  const sign=itemSign(d.icon);
  if(sign)return sign;
  if(d.slot==='backpack')return artImg((d.baseId||d.id)==='储物戒（暂无功能）'?'props/ring':'props/bag');
  const kind=weaponOf(d);
  if(kind&&kind!=='sword')return emblem(kind);
  if(d.slot)return emblem(d.slot);
  return emblem(d.kind==='consumable'?'pill':d.afterUnlock||/钥匙|令牌|路引/.test(d.name)?'key':(d.baseId||d.id)==='灵石'?'coin':(d.baseId||d.id)==='dust'?'leaf':'crystal');
}
export function itemSummary(ids:string[], empty='无'){
  const groups=new Map<string,number>();
  for(const id of ids)groups.set(id,(groups.get(id)||0)+1);
  return [...groups].map(([id,n])=>{
    const d=ITEM_MAP[id];return `<span class="mini-item">${itemIcon(d)}${esc(d?.name||id)}${n>1?' ×'+n:''}</span>`;
  }).join('') || `<small class="dim">${esc(empty)}</small>`;
}
