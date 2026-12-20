import type { Ctx } from './images';
import { brush } from './ink';

const ink='#292338',brass='#ffc355',shine='#fff1a0',burnish='#bc5429',red='#df3830',wine='#8d1d29';
const narrow=2.7;

/** 朱漆如意箱，脚底为原点。箱背、双面翻盖和箱口先画，便于人物进入箱口。 */
export function lacquerChest(c:Ctx,x:number,y:number,width:number,open:number,inside?:()=>void){
  const {path,line,dot,at}=brush(c,ink,4);
  const mirror=(draw:()=>void)=>{
    draw();c.save();c.scale(-1,1);draw();c.restore();
  };
  function cloud(){
    path('M-25 6Q-18 7 -18 0C-18 -7 -11 -11 -5 -8C-3 -18 12 -17 14 -8C28 -8 28 9 17 9L-25 9Z',brass,wine,narrow);
    line('M-8 -3Q-16 -2 -12 4Q-9 7 -6 4M6 -4C5 -10 15 -6 10 0Q6 5 0 3M20 4H10',burnish,2.5);
    line('M-14 -5Q-11 -8 -5 -6Q-1 -15 8 -11',shine,2.6);
  }
  c.save();c.translate(x,y);c.scale(width/200,width/200);
  // 后沿的合页固定在箱身上。盖板绕合页从外漆面翻到内衬面。
  path('M-95 -81L-81 -114H81L95 -81V-17H-95Z',wine);
  const angle=open*1.74;
  at(0,-110,0,()=>{
    const front=Math.cos(angle),raised=Math.sin(angle);
    c.scale(1-.07*raised,Math.max(.04,raised));
    if(open>0){
      path('M-92 1L-96 -65Q-97 -82 -82 -82H82Q97 -82 96 -65L92 1Z',red);
      path('M-80 -1L-84 -65Q-84 -71 -76 -71H76Q84 -71 84 -65L80 -1Z','#832338',ink,narrow);
      line('M-74 -4L-76 -57Q-66 -57 -66 -64H66Q66 -57 76 -57L74 -4','#fa944f',2.8);
      // 内盖如意纹。无论能否搜到物品，都不会在这里预示其品阶。
      at(0,-35,0,()=>{
        c.scale(1.35,1.35);cloud();
        mirror(()=>line('M29 1H44M36 -4H42',brass,2.4));
      });
      mirror(()=>{
        path('M-96 -50L-97 -68Q-97 -83 -82 -83H-56V-72H-65Q-65 -59 -83 -59V-50Z',brass,ink,narrow);
        dot(-84,-71,3.5,shine);
        line('M-93 -69Q-93 -79 -82 -79H-62',shine,3);
      });
      line('M-88 -6L-89 -41 M88 -6L89 -41',brass,4);
    }
    // 防止低角度时重叠的盖板越过合页。
    if(front<0)line('M-84 0H84',burnish,5);
  });
  path('M-96 -87L-81 -110H81L96 -87V-77H-96Z',brass);
  path('M-83 -83L-75 -102H75L83 -83Z','#431c32',wine,3);
  line('M-72 -97H72','#6d2737',4);
  if(open<.47){
    // 漆面朝前时，投影厚度随翻盖减小。盖檐为中式翘角。
    at(0,-84-104*Math.sin(angle),0,()=>{
      c.scale(1-.07*open,1-open/.47);
      path('M-95 -3L-82 -43Q-80 -49 -73 -49H73Q80 -49 82 -43L95 -3Z',red);
      path('M-90 -12H90L95 -3H-95Z',wine,'');
      path('M-85 -47Q-78 -40 -62 -40H62Q78 -40 85 -47L82 -34Q77 -29 63 -29H-63Q-77 -29 -82 -34Z',brass,ink,3.3);
      line('M-76 -41Q-71 -38 -53 -38H53Q71 -38 76 -41',shine,3.5);
      mirror(()=>{
        path('M-94 -2L-84 -37L-67 -33L-73 -4Z',brass,ink,3);
        line('M-88 -9L-81 -31',shine,3.5);
        line('M-59 -23H-30M-43 -16H-25','#fa8954',3);
        dot(-79,-20,2.5,burnish);
      });
      at(0,-15,0,cloud);
      path('M-98 -13Q-88 -5 -64 -5H64Q88 -5 98 -13L96 3L83 8H-83L-96 3Z',brass,ink,3.6);
      line('M-87 -4Q-76 -1 -59 -1H59Q76 -1 87 -4',shine,3);
    });
  }
  c.restore();
  inside?.();

  // 前板始终遮住入箱的身体，云头铜包角、玉璧和红绳保持独立轮廓。
  c.save();c.translate(x,y);c.scale(width/200,width/200);
  mirror(()=>path('M-87 -20H-59V-9L-68 -3H-86Z',wine));
  path('M-92 -84H92V-20Q92 -11 83 -11H-83Q-92 -11 -92 -20Z',red);
  path('M-89 -81H89V-65H-89ZM-89 -39Q-69 -24 -33 -24H89V-15H-89Z',wine,'');
  line('M-70 -32V-62H70V-32Z','#fa8545',3.5);
  path('M-98 -88Q-86 -84 -64 -84H64Q86 -84 98 -88L96 -72L85 -69H-85L-96 -72Z',brass);
  line('M-92 -83Q-84 -80 -64 -80H64Q84 -80 92 -83',shine,4);
  mirror(()=>{
    path('M-93 -70H-65V-61Q-76 -61 -76 -52H-92ZM-93 -34H-78Q-78 -23 -64 -23V-11H-85Q-94 -11 -94 -20Z',brass,ink,3);
    line('M-89 -65H-76M-89 -29V-22Q-89 -16 -83 -16',shine,3);
    line('M-84 -51V-35',brass,7);
    at(-50,-45,0,()=>{c.scale(.68,.76);cloud();});
  });
  // 铜包边如意锁，压住箱沿。下坠的流苏在开盖时摆动。
  path('M-26 -66Q-28 -78 -17 -79Q0 -101 17 -79Q28 -78 26 -66Q27 -56 15 -55L0 -42L-15 -55Q-27 -56 -26 -66Z',brass,ink,3.5);
  dot(0,-68,16,shine,burnish,2.8);
  dot(0,-68,11,'#187561',ink,2.6);
  line('M-6 -69Q-4 -76 3 -74','#83edbe',3.5);
  dot(4,-65,1.8,shine);
  at(0,-50,-.31*Math.sin(open*Math.PI),()=>{
    path('M0 -3V7L-7 24Q0 29 7 24L0 7Z','#a01832',ink,narrow);
    line('M0 11L-1 22','#fc6251',2.6);
    dot(0,6,4.4,brass,ink,2);
  });
  c.restore();
}
