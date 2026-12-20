import { ink, paper, type Ctx } from '../art/images';
export function pill(ctx:Ctx,x:number,y:number,width:number,height:number,fill=paper,stroke=ink,lineWidth=1.8) {
  ctx.save();
  ctx.lineWidth=lineWidth; ctx.strokeStyle=stroke;ctx.fillStyle=fill;
  ctx.beginPath();ctx.roundRect(x-width/2,y-height/2,width,height,height/2);
  ctx.fill(); if(lineWidth)ctx.stroke();ctx.restore();
}
export function label(ctx:Ctx,txt:string,x:number,y:number,size:number,color=ink,maxWidth?:number) {
  ctx.save();ctx.font=`bold ${size}px "Microsoft YaHei",system-ui,sans-serif`;
  ctx.fillStyle=color;ctx.textBaseline='middle';ctx.textAlign='center';
  if(maxWidth)ctx.fillText(txt,x,y+.8,maxWidth);else ctx.fillText(txt,x,y+.8);
  ctx.restore();
}
export function segment(ctx:Ctx,x:number,y:number,bx:number,by:number,w:number,col:string) {
  ctx.save();ctx.lineCap='round';ctx.lineWidth=w;ctx.strokeStyle=col;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(bx,by);ctx.stroke();ctx.restore();
}
export function disk(ctx:Ctx,x:number,y:number,r:number,fill:string,stroke?:string,lineWidth=1.5) {
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.lineWidth=lineWidth;ctx.strokeStyle=stroke;ctx.stroke();}
}
