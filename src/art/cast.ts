/** 追加的纸偶图集，保留整张原图。矩形为原图像素，最后一位是脚底横坐标。 */
export type Patch=[left:number,top:number,right:number,bottom:number,foot:number];
type SpriteSheet=[Patch,Patch,Patch,Patch];
export const sheetPath=(name:string)=>'art/character/taoyuan-extra/'+name+'.png';
export const castSheets:Record<string,SpriteSheet>={
  [sheetPath('traveller')]:[
    [102,4,559,613,307],[709,19,1167,613,924],[11,665,586,1241,352],[643,655,1242,1233,865],
  ],
  [sheetPath('crane')]:[
    [111,11,536,614,301],[695,29,1156,614,914],[9,686,615,1214,351],[658,655,1234,1202,876],
  ],
  [sheetPath('guardian')]:[
    [60,12,557,592,296],[690,31,1173,592,925],[0,676,620,1205,361],[645,646,1253,1241,901],
  ],
  [sheetPath('mouse')]:[
    [101,31,556,595,267],[716,39,1179,595,902],[1,700,624,1215,352],[670,682,1250,1191,901],
  ],
  [sheetPath('lantern')]:[
    [112,72,564,582,300],[742,78,1175,582,922],[33,705,598,1180,332],[707,706,1168,1177,936],
  ],
};

export function castFrame(path:string,key:string){
  const poses=castSheets[path];
  if(!poses)return null;
  const idx=key==='cast/t2'?1:key==='cast/t3'?2:key==='cast/t4'?3:0;
  const [x,y,x1,y1,anchor]=poses[idx];
  return {x,y,w:x1-x,h:y1-y,foot:anchor-x,base:poses[0][3]-poses[0][1]};
}
