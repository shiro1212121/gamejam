import type { StyleId } from '../types';

export const weapons = ['sword','mirror','talisman','token'] as const;
export type Weapon = typeof weapons[number];
export const weaponByStyle:Record<StyleId,Weapon> = {
  combo:'sword', crit:'sword', ward:'mirror', counter:'mirror',
  poison:'talisman', seal:'talisman', fortune:'token', avatar:'token',
};
export const weaponStrike:Record<Weapon,string> = {
  sword:'御剑', mirror:'推镜', talisman:'飞符', token:'敕令',
};
export const weaponPath = (kind:Weapon, actions=false) =>
  'art/character/taoyuan-weapons/'+kind+(actions?'-actions':'')+'.png';

export type WeaponPose = 'idle'|'toss'|'step'|'guard'|'wind'|'attack'|'hit';
// 图集是 2 列 × 3 行。按人物的站姿身高定标，压低身体和高举令牌都不拉伸。
type Cut = [left:number,top:number,right:number,bottom:number,footX:number,standingHeight:number];
export const weaponCuts:Record<Weapon,Record<WeaponPose,Cut>> = {
  sword:{
    idle:[0,0,1024,1536,545,1536], toss:[96,8,428,506,270,496], step:[564,20,942,486,760,496],
    guard:[70,523,438,1014,266,492], wind:[540,545,961,997,747,493],
    attack:[16,1076,507,1492,240,490], hit:[533,1045,953,1523,754,495],
  },
  mirror:{
    idle:[0,0,1024,1536,545,1536], toss:[76,3,439,510,272,506], step:[531,13,952,497,779,510],
    guard:[60,521,456,1020,261,502], wind:[549,521,952,1018,773,502],
    attack:[21,1038,512,1530,252,505], hit:[518,1038,995,1534,778,503],
  },
  talisman:{
    idle:[0,0,1024,1536,545,1536], toss:[62,6,445,510,262,506], step:[538,23,984,491,788,501],
    guard:[69,517,411,1018,257,502], wind:[517,530,997,1000,789,505],
    attack:[7,1033,507,1527,255,510], hit:[519,1028,969,1527,779,505],
  },
  token:{
    idle:[0,0,1024,1536,545,1536], toss:[84,4,428,506,272,501], step:[557,11,972,478,783,490],
    guard:[84,524,406,1022,263,496], wind:[561,512,915,1024,748,475],
    attack:[26,1051,490,1532,260,500], hit:[542,1045,971,1528,781,496],
  },
};
