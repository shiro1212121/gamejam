import { ITEM_MAP, itemSize } from './config';
import type { ItemInstance } from './types';

type Request=Pick<ItemInstance,'defId'|'uid'>;
export interface PackingPlan {
  carry: ItemInstance[];
  packed: ItemInstance[];
  left: Request[];
}

const size=(it:Request)=>ITEM_MAP[it.defId]?itemSize(ITEM_MAP[it.defId]):{w:0,h:0};

/**
 * 不旋转、不改传入对象。先试大件，摆不下时回退尝试前一件的下一空位。
 * 同尺寸的物品只试一种前后顺序。单格物品放在最后，不用枚举其排列。
 */
function arrange(items:Request[],cols:number,rows:number,fixed:ItemInstance[]) {
  const room=cols*rows;
  const pieces=items.map((it,i)=>({it,i,...size(it)})).sort((a,b)=>b.w*b.h-a.w*a.h||b.h-a.h);
  const used=(it:Request)=>{const {w,h}=size(it);return w*h;};
  if(pieces.some(a=>!a.w||!a.h||a.w>cols||a.h>rows)||
     pieces.reduce((n,a)=>n+a.w*a.h,0)+fixed.reduce((n,a)=>n+used(a),0)>room)return null;
  const taken=new Uint8Array(room);
  const mark=(at:number,w:number,h:number,value:number)=>{
    for(let j=0;j<h;j++)taken.fill(value,at+j*cols,at+j*cols+w);
  };
  for(const f of fixed){
    const {w,h}=size(f);
    mark((f.y??0)*cols+(f.x??0),w,h,1);
  }
  const free=(at:number,w:number,h:number)=>{
    for(let j=0;j<h;j++)for(let k=0;k<w;k++)if(taken[at+j*cols+k])return false;
    return true;
  };
  const cells:number[]=[];
  let budget=8000; // 限制自定义大网格的回溯成本
  function layout(i:number):boolean{
    if(i===pieces.length)return true;
    const {w,h}=pieces[i],prev=pieces[i-1];
    if(w===1&&h===1){
      let at=0;
      for(let j=i;j<pieces.length;j++){
        while(at<room&&taken[at])at++;
        if(at===room)return false;
        cells[j]=at++;
      }
      return true;
    }
    const first=prev&&prev.w===w&&prev.h===h?cells[i-1]+1:0;
    for(let at=first;at<=(rows-h)*cols+cols-w;at++){
      if(at%cols+w>cols||!free(at,w,h))continue;
      if(--budget<0)return false;
      cells[i]=at;mark(at,w,h,1);
      if(layout(i+1))return true;
      mark(at,w,h,0);
    }
    return false;
  }
  if(!layout(0))return null;
  const result:ItemInstance[]=[];
  pieces.forEach(({i,it},j)=>result[i]={...it,x:cells[j]%cols,y:Math.floor(cells[j]/cols)});
  return result;
}

/** 随身物品必须保留。其余按既有先后顺序取舍，摆不下的大件不拦住后面的小件。 */
export function planBag(carry:ItemInstance[],wants:Request[],cols:number,rows:number,locked=false):PackingPlan{
  const place=(pending:Request[])=>locked
    ? arrange(pending,cols,rows,carry)
    : arrange([...carry,...pending],cols,rows,[]);
  const result=(arranged:ItemInstance[],left:Request[]):PackingPlan=>({
    carry:locked?carry:arranged.slice(0,carry.length),
    packed:locked?arranged:arranged.slice(carry.length),
    left,
  });
  const together=place(wants);
  if(together)return result(together,[]);
  const accepted:Request[]=[],left:Request[]=[];
  let best:ItemInstance[]|null=null;
  for(const it of wants){
    const trial=place([...accepted,it]);
    if(trial){accepted.push(it);best=trial;}
    else left.push(it);
  }
  // 自定义摆法搜不到解时保留原行囊，绝不丢弃已有物品。
  return result(best||place([])||carry,left);
}
