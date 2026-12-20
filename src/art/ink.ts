/** 纸片动画共用的固定笔画。每个轮廓只解析一次，位移和关节转动由画布处理。 */
import type { Ctx } from './images';

const strokes=new Map<string,Path2D>();
export function shape(d:string){
  let p=strokes.get(d);
  if(!p){p=new Path2D(d);strokes.set(d,p);}
  return p;
}

type Paint=string|CanvasGradient;
export function brush(c:Ctx,outline='#22253e',weight=3){
  c.lineCap=c.lineJoin='round';
  function paint(p:Path2D,fill?:Paint,line?:string,width=weight){
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke(p);}
  }
  return {
    path:(d:string,fill?:Paint,line=outline,w=weight)=>paint(shape(d),fill,line,w),
    line:(d:string,stroke=outline,w=weight)=>paint(shape(d),undefined,stroke,w),
    dot(x:number,y:number,r:number,fill:Paint,line='',w=weight){
      const p=new Path2D();p.arc(x,y,r,0,2*Math.PI);paint(p,fill,line,w);
    },
    at(x:number,y:number,r:number,draw:()=>void){
      c.save();c.translate(x,y);c.rotate(r);draw();c.restore();
    },
  };
}
