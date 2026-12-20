/* 搜神榜 · 桃源灵骰
   Each die is a rounded 3D mesh, projected through a perspective camera.
   The face illustrations are generated once and reused across throws. */
const {createCanvas,Path2D}=require('@napi-rs/canvas')
const {sin,cos,PI,abs,min,max,sqrt,floor}=Math
const clamp=x=>min(1,max(0,x))
const rand=(s,k)=>{let q=sin(s*28.271+k*87.459+0.54)*3947.187;return q-floor(q)}
const surfaces=new Map,still=new Map
const faces=['move','search','atk','def','blank','energy']
const res=512
const ink='#202236',cream='#fff3d9'
function faceArt(kind,red,corner){
 const k=(red?'r':'g')+kind+corner
 if(surfaces.has(k))return surfaces.get(k)
 const a=createCanvas(res,res),c=a.getContext('2d')
 c.scale(res/200,res/200);c.translate(100,100)
 c.lineJoin='round';c.lineCap='round'
 function fill(path,f,s,w){
  if(typeof path==='string')path=new Path2D(path)
  if(f){c.fillStyle=f;c.fill(path)}
  if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke(path)}
 }
 const main=red?'#b13b41':'#318c63'
 c.fillStyle=ink;c.fillRect(-100,-100,200,200)
 // A single light band on the top edge of every illustrated face.
 let plaque=new Path2D;plaque.roundRect(-90,-90,180,180,30)
 fill(plaque,red?'#ef7a69':'#85d0a1')
 c.save();c.clip(plaque)
 let inside=new Path2D;inside.roundRect(-90,-82,180,175,25)
 fill(inside,main)
 if(corner)for(let j=0;j<4;j++){
  c.rotate(PI*.5);c.save();c.translate(19,19);c.scale(1.225,1.225)
  fill('M-90 -92H-47V-80Q-47 -69 -59 -68Q-67 -68 -68 -58Q-68 -47 -79 -47H-91Z','#edac55')
  fill('M-90 -92H-47V-82Q-47 -74 -58 -73Q-72 -73 -73 -59Q-74 -49 -82 -48H-91Z','#ffd67f');c.restore()
 }
 c.restore()
 if(kind==='atk'){
  c.save();c.rotate(.735)
  fill('M0 -72 L14 -45 L10 15 H-10 L-14 -45Z',cream,cream,1.2)
  fill('M0 -69 V15 H10 L14 -45Z','#fffcef')
  fill('M-25 18 H25 Q30 18 30 24 Q30 30 25 30 H-25Q-30 30 -30 24Q-30 18 -25 18Z',cream)
  fill('M-6 32H6V49 C19 61 -4 74 -10 59 Q-12 53 -6 49Z',cream)
  c.restore()
 }else if(kind==='def'){
  fill('M0 -52 Q17 -43 46 -39 Q48 27 0 55 Q-48 27 -46 -39 Q-17 -43 0 -52Z',null,cream,10)
  fill('M0 -35 Q11 -29 29 -27 Q27 13 0 34 Q-27 13 -29 -27 Q-11 -29 0 -35Z',cream,cream,1.5)
 }else if(kind==='move'){
  fill('M-57 -49 Q-42 -40 16 -50 L18 -34 Q-5 -27 -27 -28 Q-51 -28 -57 -49Z M-46 -26 Q-30 -19 14 -26 L13 -12 Q-6 -7 -22 -9 Q-40 -10 -46 -26Z M-36 -8 Q-21 -2 -6 -4 Q-14 9 -27 6 Q-35 4 -36 -8Z',cream)
  fill('M-24 12 Q-9 13 -1 -4 L14 -6 Q14 6 22 11 C51 -12 70 26 46 39 Q35 45 13 42 Q-5 39 -29 40 L-30 27 Q-24 22 -24 12 Z',cream)
  fill('M-14 30 Q15 36 35 32 Q52 28 44 16 Q38 11 33 20',null,main,6)
  fill('M-54 32 L-38 32 M-60 19L-37 19',null,cream,6)
 }else if(kind==='search'){
  let ring=new Path2D;ring.arc(-10,-10,36,0,PI*2)
  fill(ring,null,cream,13)
  fill('M17 17 L45 45',null,cream,18)
  fill('M-11 -31 Q-8 -14 10 -11 Q-8 -6 -11 10 Q-15 -6 -31 -11 Q-15 -14 -11 -31Z',cream)
 }else if(kind==='energy'){
  fill('M-7 -52 H32 L9 -11 H42 L-23 54 L-7 10 H-38Z',cream)
 }else{
  fill('M0 -47 Q7 -8 34 0 Q6 10 0 47 Q-7 10 -34 0 Q-7 -8 0 -47Z',cream)
 }
 let data=c.getImageData(0,0,res,res).data
 surfaces.set(k,data)
 return data
}
// An outer die-cut border follows the true projected silhouette even while rolling.
function paperEdge(c,pts,S){
 pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 function arc(arr){
  let out=[]
  for(let p of arr){
   while(out.length>1){
    let a=out[out.length-2],b=out[out.length-1]
    if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break
    out.pop()
   }
   out.push(p)
  }
  out.pop()
  return out
 }
 const hull=arc(pts).concat(arc(pts.reverse()))
 c.save()
 c.beginPath();for(let v of hull)c.lineTo(v[0]+.5,v[1]+.5);c.closePath()
 c.lineJoin='round';c.globalCompositeOperation='destination-over'
 c.strokeStyle=ink;c.lineWidth=S*.064;c.stroke()
 c.fillStyle=ink;c.fill()
 c.strokeStyle='#fffaf0';c.lineWidth=S*.145;c.stroke()
 c.restore()
}
// One grid per side. The outer part of the grid wraps around the filleted edge.
const mesh=[],axes=[
 [1,0,0,0,1,0,0,0,1],[0,0,-1,0,1,0,1,0,0],[-1,0,0,0,1,0,0,0,-1],
 [0,0,1,0,1,0,-1,0,0],[1,0,0,0,0,-1,0,1,0],[1,0,0,0,0,1,0,-1,0]]
const knots=[-1,-.93,-.86,-.79,-.72,-.67,-.62,.62,.67,.72,.79,.86,.93,1],N=knots.length
for(let axis of axes){
 let verts=[]
 for(let v of knots)for(let u of knots){
  let uv=[u,v,1],out=uv.map(z=>max(-.62,min(.62,z))),d=uv.map((z,i)=>z-out[i])
  let len=Math.hypot(...d);d=d.map(z=>z/len)
  let ps=out.map((z,i)=>z+.38*d[i])
  let local=a=>[0,1,2].map(i=>a[0]*axis[i]+a[1]*axis[i+3]+a[2]*axis[i+6])
  verts.push([...local(ps),(ps[0]+.954)*(res-1)/1.908,(ps[1]+.954)*(res-1)/1.908])
 }
 mesh.push(verts)
}
function tri(dest,W,a,b,d,tex,light){
 let bx=b[0]-a[0],by=b[1]-a[1],dx=d[0]-a[0],dy=d[1]-a[1],det=bx*dy-by*dx
 if(det<.00005)return
 let x0=max(0,Math.ceil(min(a[0],b[0],d[0]))),x1=min(W-1,floor(max(a[0],b[0],d[0])))
 let y0=max(0,Math.ceil(min(a[1],b[1],d[1]))),y1=min(W-1,floor(max(a[1],b[1],d[1])))
 bx/=det;by/=det;dx/=det;dy/=det
 for(let y=y0;y<=y1;y++){
  let v=(x0-a[0])*dy-(y-a[1])*dx,w=bx*(y-a[1])-by*(x0-a[0])
  for(let x=x0;x<=x1;x++,v+=dy,w-=by){
   let u=1-v-w
   if(u<-.00003||v<-.00003||w<-.00003)continue
   let A=u*a[2],B=v*b[2],D=w*d[2],f=1/(A+B+D)
   
   let s=(A*a[3]+B*b[3]+D*d[3])*f,t=(A*a[4]+B*b[4]+D*d[4])*f
   let ix=floor(s),iy=floor(t),fx=s-ix,fy=t-iy
   let j=4*(ix+res*iy),i=4*(x+y*W)
   let c0=(1-fx)*(1-fy),c1=fx*(1-fy),c2=(1-fx)*fy,c3=fx*fy
   for(let n=0;n<3;n++){
    const p=j+n
    dest[i+n]=(c0*tex[p]+c1*tex[p+4]+c2*tex[p+res*4]+c3*tex[p+res*4+4])*(n===2?light+.079*(1-light):light)
   }
   dest[i+3]=255
  }
 }
}
function render(S,face,team,rx,ry,rz){
 const pts=[],W=Math.ceil(1.93*S/2)*2,canvas=createCanvas(W,W),c=canvas.getContext('2d'),buf=c.createImageData(W,W)
 const sx=sin(rx),cx=cos(rx),sy=sin(ry),cy=cos(ry),sz=sin(rz),cz=cos(rz)
 let rotate=(x,y,z)=>{
  let Y=y*cx-z*sx,Z=y*sx+z*cx,X=x*cy+Z*sy
  return [X*cz-Y*sz,X*sz+Y*cz,Z*cy-x*sy]
 }
 for(let j=0;j<6;j++){
  let f=mesh[j],n=axes[j]
  const normal=rotate(n[6],n[7],n[8]); if(normal[2]<-.51)continue
  const gain=.645+.355*clamp((normal[2]-.34)/.44)
  let tex=faceArt(j===0?face:j===2?faces[(2+max(0,faces.indexOf(face)))%6]:'blank',team==='red',j===0||j===2)
  let v=f.map(p=>{let [x,y,z]=rotate(p[0],p[1],p[2]),r=9/(10-z)
   return [W/2+x*S*.5*r,W/2+y*S*.5*r,r,p[3],p[4]]})
  pts.push(...v)
  for(let i=0;i<N-1;i++)for(let k=0;k<N-1;k++){
   let l=i*N+k,a=v[l],b=v[l+1],d=v[l+N],e=v[l+N+1]
   tri(buf.data,W,a,b,d,tex,gain);tri(buf.data,W,b,e,d,tex,gain)
  }
 }
 c.putImageData(buf,0,0)
 paperEdge(c,pts,S)
 return canvas
}
function drawDie(c,x,y,size,face='move',team='jade',age=1,seed=0,opts={}){
 if(age<0||size<1)return
 let p=clamp(age/.55),q=clamp((age-.55)/.24),r=clamp((age-.79)/.12)
 let side=rand(seed,1)<.5?1:-1
 let height=p*(1-p)*4+.227*q*(1-q)*4+.06*r*(1-r)*4
 let dx=side*size*(.34*(1-p)-.154*sin(p*PI)+.09*(1-q)+.03*(1-r)),dy=120*(1-p)**2-size*height*.955
 dx*=.75
 let swing=(1-p)*(.73+.27*(1-p))+.145*(1-q)**1.45+.019*(1-r)
 let rx=.15+.105*rand(seed,5)+swing*(4.3+rand(seed,3)*3.3)
 let ry=side*(.229+.094*rand(seed,9))+swing*side*(3+rand(seed,4)*3)
 let tilt=opts.tilt??((rand(seed,10)-.5)*.645)
 let rz=tilt+swing*(rand(seed,6)-.5)*5.8
 if(age>.55)rx-=.49*sin(PI*q)+.08*sin(PI*r)
 let scale=(.67+.33*clamp(p*3))*(1+.364*height)
 let S=max(164,Math.round(size*scale*(age>=.79?2.67:1.62))),key=[S,face,team,seed,tilt].join('/')
 let sprite=age>=.91?still.get(key):null
 if(!sprite){
  sprite=render(S,face,team,rx,ry,rz)
  if(age>=.91){if(still.size>100)still.delete(still.keys().next().value);still.set(key,sprite)}
 }
 let width=sprite.width*size*scale/S
 c.save()
 c.globalAlpha*=clamp(age/.065)
 c.translate(x+dx,y)
 if(opts.shadow!==false){
  c.save();c.translate(size*.02,size*.706+120*(1-p)**2)
  c.globalAlpha*=.96-.63*height
  c.beginPath();c.ellipse(0,0,size*(.62+.089*height),size*(.113+.045*height),0,0,PI*2)
  c.fillStyle='#59383185';c.fill();c.restore()
 }
 c.imageSmoothingEnabled=true;c.imageSmoothingQuality='medium'
 c.drawImage(sprite,-width/2,dy-width/2,width,width)
 c.restore()
}
module.exports={drawDie}
