// A two-sided, die-cut paper figure. Perspective camera centered at mid-height.
// Runs of opaque pixels along each source column describe the paper cross
// section, including gaps between the arms, the ribbons and the body.
const {createCanvas}=require('@napi-rs/canvas')
const {min,max,abs,sin,cos,floor,ceil,round}=Math
const data=new WeakMap()
function prepare(image){
 let cached=data.get(image)
 if(cached)return cached
 let w=image.width,h=image.height
 const can=createCanvas(w,h),ctx=can.getContext('2d')
 ctx.drawImage(image,0,0)
 const px=ctx.getImageData(0,0,w,h).data
 const sections=[]
 for(let x=0;x<w;x++){
  let s=[],start=-1
  for(let y=0;y<=h;y++){
   let solid=y<h&&px[(y*w+x)*4+3]>106
   if(solid&&start<0)start=y
   if(!solid&&start>=0){s.push(start/h-.5,y/h-.5);start=-1}
  }
  sections.push(s)
 }
 cached={w,h,px,sections,levels:[{w,px}]}
 data.set(image,cached)
 return cached
}
// Mipmap across the turning axis only. Almost edge-on cards need heavy
// horizontal filtering while the vertical face details remain sharp.
function mip(levels,level,H){
 while(levels.length<=level){
  let prev=levels[levels.length-1],w=ceil(prev.w/2),px=new Uint8ClampedArray(w*H*4)
  let src=prev.px
  for(let y=0;y<H;y++)for(let x=0;x<w;x++){
   let a=(y*prev.w+2*x)*4,b=x*2+1<prev.w?a+4:a,pos=(y*w+x)*4
   let u=src[a+3],v=src[b+3],total=u+v
   if(!total)continue
   for(let n=0;n<3;n++)px[pos+n]=(src[a+n]*u+src[b+n]*v)/total
   px[pos+3]=total*.5
  }
  levels.push({w,px})
 }
 return levels[level]
}
// Colour of the layered paper core, from its back rim to its front rim.
const layers=[[132,70,28],[254,192,85],[255,249,187],[236,167,77],[248,186,92],[207,118,44],[252,190,88],[253,206,118],[255,222,149],[255,238,174],[184,91,29],[255,238,175],[255,254,233],[255,251,198]]
const clamp=x=>min(255,max(0,round(x)))
function project(image,h,yaw,anchor,quality){
 const {w,h:H,levels,sections}=prepare(image),ratio=w/H
 const C=cos(yaw),S=sin(yaw),sgn=C<0?-1:1
 // Units are multiples of the paper figure height.
 const D=4.35,k=.013,L=D-k,R=min(1700,max(240,round(h*quality)))
 const start=-anchor*ratio,end=start+ratio
 const projectX=(u,z)=>L*(u*C+z*S)/(D+u*S-z*C)
 let corners=[projectX(start,k),projectX(start,-k),projectX(end,k),projectX(end,-k)]
 let left=floor(min(...corners)*R)-3,right=ceil(max(...corners)*R)+3
 let width=right-left,mid=ceil(.5*L*R/(D+min(start*S,end*S)-abs(C)*k))+4,height=mid*2
 const out=createCanvas(width,height),ctx=out.getContext('2d')
 const target=ctx.createImageData(width,height),dst=target.data
 // Painter's sweep in increasing world depth. Each infinitesimal vertical
 // paper strip spans z = -k ... k in local space. Ray / strip intersection
 // gives the exact Z and the vertical perspective scale on its cut edge.
 const dir=S>0?-1:1
 const x0=dir<0?w-1:0
 let sides=new Uint32Array(width*height)
 const palette=new Uint32Array(192)
 for(let i=0;i<palette.length;i++){
  let p=i/191*(layers.length-1),n=min(layers.length-2,floor(p)),m=p-n
  let rgb=layers[n].map((a,j)=>clamp(a+m*(layers[n+1][j]-a)))
  palette[i]=0xff000000|(rgb[0]<<16)|(rgb[1]<<8)|rgb[2]
 }
 for(let f=0;f<w;f++){
  const a=x0+dir*f,runs=sections[a]
  if(!runs.length)continue
  let u=(a+.5)/H+start
  let p=R*projectX(u,-k)-left,q=R*projectX(u,k)-left
  let lo=max(0,ceil(min(p,q)-.5)),hi=min(width-1,floor(max(p,q)-.5))
  for(let i=lo;i<=hi;i++){
   let x=(i+left+.5)/R
   let z=(x*(D+u*S)-L*u*C)/(L*S+x*C)
   let qy=R*L/(D+u*S-z*C)
   let colour=palette[min(191,max(0,round((z/k+1)*95.5)))]
   for(let j=0;j<runs.length;j+=2){
    let top=mid+round(runs[j]*qy),bottom=mid+round(runs[j+1]*qy)
    sides.fill(colour,i*height+top,i*height+bottom)
   }
  }
 }
 const light=1-.13*(1-abs(C))
 for(let i=0;i<width;i++){
  let shade=.94+.06*sin(i*.11)
  for(let j=0;j<height;j++){
   let col=sides[i*height+j]
   if(!col)continue
   let y=j/height,brightness=shade*(1.07-y*.19)+.08*max(0,1-abs(y-.34)*8)
   let pos=(j*width+i)*4
   dst[pos]=(col>>16&255)*brightness;dst[pos+1]=(col>>8&255)*brightness;dst[pos+2]=(col&255)*brightness;dst[pos+3]=255
  }
 }
 // Inverse project the face visible from the camera. Use premultiplied
 // bilinear filtering so the antialiased white outline has no dark halo.
 if(abs(C)*D>k){
  let z=sgn*k
  for(let i=0;i<width;i++){
   let x=(i+left+.5)/R,u=(x*(D-z*C)-L*z*S)/(L*C-x*S)
   let samples=H/R*L*(D*abs(C)-k)/(L*C-x*S)**2
   let level=min(7,max(0,floor(Math.log2(samples)+.38)))
   let {w,px}=mip(levels,level,H)
   let srcX=(u-start)*H/(1<<level)-.5
   if(srcX<-.5||srcX>w-.5)continue
   let xa=max(0,min(w-1,floor(srcX))),xb=min(w-1,xa+1),fx=max(0,srcX-xa)
   let scale=R*L/(D+u*S-z*C),step=H/scale
   let y0=mid-round(.5*scale),y1=mid+round(.5*scale)
   let shine=33*(1-abs(C))*max(0,1-abs((srcX/w-.5)*1.3+C)*3)**2
   for(let j=y0;j<y1;j++){
    let v=max(0,(j+.5-mid)*step+.5*H-.5),ya=min(H-1,floor(v)),yb=min(ya+1,H-1)
    let fy=v-ya,p=(ya*w+xa)*4,q=(ya*w+xb)*4,r=(yb*w+xa)*4,s=(yb*w+xb)*4
    let a=px[p+3]*(1-fx)*(1-fy),b=px[q+3]*fx*(1-fy),d=px[r+3]*(1-fx)*fy,e=px[s+3]*fx*fy
    let opacity=a+b+d+e
    if(opacity<1)continue
    let m=(j*width+i)*4,bg=dst[m+3]*(1-opacity/255),alpha=opacity+bg
    for(let n=0;n<3;n++){
     let rgb=a*px[p+n]+b*px[q+n]+d*px[r+n]+e*px[s+n]
     dst[m+n]=(rgb*light+opacity*shine+bg*dst[m+n])/alpha
    }
    dst[m+3]=alpha
   }
  }
 }
 ctx.putImageData(target,0,0)
 return [out,left/R,-mid/R-.5,width/R,height/R]
}
function paper(c,image,x,y,h,yaw=0,lean=0,anchor=.5){
 if(!image||!(h>0))return
 c.save()
 try{
  c.translate(x,y);if(lean)c.rotate(lean)
  if(abs(sin(yaw))<.004){
   if(cos(yaw)<0)c.scale(-1,1)
   const w=h*image.width/image.height
   c.drawImage(image,-w*anchor,-h,w,h)
  }else{
   const m=c.getTransform(),q=min(3.5,max(1.55,Math.hypot(m.c,m.d)*1.65))
   const [tex,left,top,width,height]=project(image,h,yaw,anchor,q)
   c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high'
   c.drawImage(tex,h*left,h*top,h*width,h*height)
  }
 }finally{c.restore()}
}
module.exports={paper}
