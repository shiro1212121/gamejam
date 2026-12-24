/** 路签与 DOM 骰子共用靴纹及深浅色规则。 */
export const moveShape='M-57-49Q-42-40 16-50L18-34Q-5-27-27-28Q-51-28-57-49Z M-46-26Q-30-19 14-26L13-12Q-6-7-22-9Q-40-10-46-26Z M-36-8Q-21-2-6-4Q-14 9-27 6Q-35 4-36-8Z M-24 12Q-9 13-1-4L14-6Q14 6 22 11C51-12 70 26 46 39Q35 45 13 42Q-5 39-29 40L-30 27Q-24 22-24 12Z';
export const moveTrail='M-54 32h16M-60 19h23';
export function dieInk(color:string){
  const rgb=parseInt(color.slice(1),16);
  const light=((rgb>>16)*299+((rgb>>8)&255)*587+(rgb&255)*114)>=151000;
  return light?'#382841':'#fff9dc';
}

let boot:Path2D,wind:Path2D;
export function drawMoveDie(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,color:string){
  boot??=new Path2D(moveShape);
  wind??=new Path2D(moveTrail);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(.12);
  ctx.scale(size/100,size/100);
  ctx.fillStyle='#282338';
  ctx.beginPath();ctx.roundRect(-42,-42,89,90,20);ctx.fill();
  ctx.beginPath();ctx.roundRect(-42,-42,84,84,18);
  ctx.fillStyle=color;ctx.fill();
  ctx.strokeStyle='#282338';ctx.lineWidth=5;ctx.stroke();
  ctx.save();
  ctx.clip();
  for(const a of [-1,1])for(const b of [-1,1]){
    ctx.beginPath();ctx.arc(a*44,b*44,18,0,2*Math.PI);
    ctx.fillStyle='#ffc964';ctx.fill();
    ctx.lineWidth=3;ctx.strokeStyle='#dc963e';ctx.stroke();
  }
  ctx.restore();
  ctx.scale(.51,.51);
  ctx.fillStyle=ctx.strokeStyle=dieInk(color);
  ctx.fill(boot);
  ctx.lineWidth=8;ctx.lineCap='round';ctx.stroke(wind);
  ctx.restore();
}
