const fs=require('fs'),{spawn}=require('child_process'),{createCanvas,loadImage,Path2D,GlobalFonts}=require('@napi-rs/canvas')
for (const [k,n] of Object.entries({s:'SerifCJK-Bold',b:'SansCJK-Bold'})){
 const systemFont='/usr/share/fonts/opentype/noto/Noto'+n+'.ttc'
 const subset=require('node:path').join(__dirname,'font',n+'.otf')
 GlobalFonts.registerFromPath(fs.existsSync(systemFont)?systemFont:subset,k)
}
const W=1600,H=900,rate=30,endtime=36,mode=process.argv[2],scale=mode=='proof'?.6:1.2,A={},pi=Math.PI,T=2*pi
let t=0,main=createCanvas(Math.round(W*scale),Math.round(H*scale)),c=main.getContext('2d')
const {sin,cos,sqrt,exp,pow,min,max,abs,atan2,hypot,floor}=Math,
lim=(n,l=0,h=1)=>max(l,min(h,n)),fr=a=>a-floor(a),rnd=i=>fr(sin(i*27.31+5.339)*15739.427),
smo=p=>(p=lim(p),p*p*(3-2*p)),S=(a,b,z=t)=>smo((z-a)/(b-a)),mix=(a,b,p)=>a+(b-a)*p,env=(a,b,d=.25,z=t)=>S(a,a+d,z)*(1-S(b-d,b,z)),pulse=(a,b,z=t)=>exp(-(((z-a)/b)**2))
const white='#fff8e4',gold='#f7c964',cream='#ffecaf',black='#05191b',dark='#0d2e2d',teal='#81fce6',red='#d34821',bronze='#a86029'
function wrap(x,y,z,r,f){c.save();c.translate(x,y);if(r)c.rotate(r);if(z!==1)c.scale(z,z);f();c.restore()}
function fade(o,f){if(o<=.002)return;c.save();c.globalAlpha*=lim(o);f();c.restore()}
function paint(bg,st=null,w=1){if(bg){c.fillStyle=bg;c.fill()}if(st){c.strokeStyle=st;c.lineWidth=w;c.stroke()}}
function fill(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function ell(x,y,w,h,col,st,r){c.beginPath();c.ellipse(x,y,w,h,0,0,T);paint(col,st,r)}
function pth(d,col,st,r=1){let p=new Path2D(d);if(col){c.fillStyle=col;c.fill(p)}if(st){c.strokeStyle=st;c.lineWidth=r;c.stroke(p)}}
function poly(a,col,st,w=1){c.beginPath();c.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);if(col)c.closePath();paint(col,st,w)}
function ln(a,col,w=1){poly(a,null,col,w)}
function lin(x,y,X,Y,colors){let g=c.createLinearGradient(x,y,X,Y);colors.forEach((cl,i)=>g.addColorStop(i/(colors.length-1),cl));return g}
function bloom(x,y,r,col,p=.45,h=1){if(p<=.002||r<=0)return;fade(p,()=>{c.translate(x,y);c.scale(1,h);let g=c.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,col);g.addColorStop(.4,col+'65');g.addColorStop(1,col+'00');fill(-r,-r,r*2,r*2,g)})}
function text(str,x,y,z=24,col=white,f='s',al='center',shadow=0){c.save();c.font=z+'px '+f;c.textBaseline='middle';c.textAlign=al;c.fillStyle=col;if(shadow){c.shadowColor=black;c.shadowBlur=shadow;c.shadowOffsetY=2}c.fillText(str,x,y);c.restore()}

process.chdir(__dirname)
for(let dir of ['final','shots','work']) fs.mkdirSync(dir,{recursive:true})
const {drawDie}=require('./dice.cjs')
const bgNames=['meadow','forest','snow','duel']
function sprite(name,x,y,h,oy=.5,ox=.5){const a=A[name];const w=a.width*h/a.height;c.drawImage(a,x-w*ox,y-h*oy,w,h)}
function offscreen(n,w,h,f){
 let old=c,can=createCanvas(w,h);c=can.getContext('2d');c.imageSmoothingQuality='high';c.lineJoin=c.lineCap='round'
 f();c=old;A[n]=can
}

const {paper}=require('./flip.cjs')
const inkBrown='#22253e',hot='#ff4573',mint='#24b8a0',navy='#293953',manila='#fff6df',amber='#ffca40'

async function init(){
 for(const [k,n] of Object.entries({g0:'girl',t0:'tiger',g1:'g1',g2:'g2',g3:'g3',g4:'g4',t1:'t1',t2:'t2',t3:'t3',t4:'t4'}))
  A[k]=await loadImage('../assets/cast/'+n+'.png')
 for(const bg of ['meadow','court'])A[bg]=await loadImage('../assets/scenes/'+bg+'.png')
 for(let i=0;i<4;i++)boardTile(i)
}
function star(x,y,h,col=white){if(h<.01)return;wrap(x,y,h,0,()=>pth('M0 -1 Q.05 -.1 .7 0 Q.05 .08 0 1 Q-.05 .08 -.7 0 Q-.05 -.1 0 -1',col))}
function burst(x,y,p,color=cream,count=30,R=135,flat=1){
 if(p<=0||p>=1)return
 fade(1-p*p,()=>{for(let i=0;i<count;i++){let a=rnd(i)*T,r=(.23+.9*rnd(i+33))*R*(1-(1-p)**3),u=x+r*cos(a),v=y+flat*r*sin(a)+p*p*R*.24
 let s=rnd(i+746)*6+1
 if(i%5===2)star(u,v,s*2,color);else wrap(u,v,s,a,()=>ell(0,0,.49+1.38*(1-p),.34,i%3?color:white))
 }})
}
function halo(x,y,r,yScale,col,p=1){fade(p,()=>{wrap(x,y,1,0,()=>{c.scale(1,yScale)
 c.shadowColor=col;c.shadowBlur=14;ell(0,0,r,r,null,col,4);c.shadowBlur=0;ell(0,0,r-5,r-5,null,white,1.8)
 for(let i=0;i<8;i++)wrap(0,0,1,i*pi*.25+t,()=>poly([0,-r-10,4,-r,0,-r+6,-4,-r],cream))
 })})}
function talisman(x,y,r,amt=1){
 fade(amt,()=>wrap(x,y,r/200,t*.25,()=>{
 for(let j of [200,190,160,153,130])ell(0,0,j,j,null,cream,j==190?3:1.25)
 for(let j=0;j<64;j++)wrap(0,0,1,T*j/64,()=>ln([0,-195,0,-(j%8?190:182)],gold,1.5))
 for(let j=0;j<8;j++)wrap(0,0,1,T*j/8,()=>{
 for(let k=0;k<3;k++){let y=-181+7*k; if((j>>k)&1)fill(-24,y,48,4,cream);else{fill(-24,y,20,4,cream);fill(4,y,20,4,cream)}}
 poly([0,-149,6,-141,0,-132,-6,-141],gold)
 })
 }))
}

function round(x,y,w,h,r,col,edge=null,b=1){
 c.beginPath();c.roundRect(x-w/2,y-h/2,w,h,r);paint(col,edge,b)
}
function patch(x,y,w,h,base=manila,rad=34,paperRim=true){
 if(paperRim)round(x,y,w+7,h+7,rad+2,null,'#fffdfa',7)
 round(x,y+4,w,h,rad,inkBrown,inkBrown,5)
 round(x,y,w,h,rad,base,inkBrown,5)
}
function pop(str,x,y,z,col=manila,e=inkBrown,s=7,font='b'){
 c.save();c.textBaseline='middle';c.textAlign='center';c.font=z+'px '+font
 if(e){c.strokeStyle=e;c.lineWidth=s;c.strokeText(str,x,y)}
 c.fillStyle=col;c.fillText(str,x,y);c.restore()
}
function comicStar(x,y,r,color=amber,rot=0){
 if(r<.1)return
 wrap(x,y,r,rot,()=>{let points=[]
 for(let i=0;i<10;i++){let a=i*pi*.2-pi/2,R=i%2?.51:1;points.push(R*cos(a),R*sin(a))}
 poly(points,color,inkBrown,.16);poly(points,color,null)
 })
}
function heart(x,y,r){
 wrap(x,y,r/22,0,()=>{pth('M0 20 C-5 14 -24 4 -22 -9 C-21 -20 -7 -22 0 -11 C8 -22 22 -20 22 -8 Q22 4 0 20',hot,inkBrown,3.4);ell(-12,-10,4,3,'#fff4e6')})
}
function chip(x,y,r,col=manila){
 ell(x,y+2,r+4,r+4,'#ffffff');ell(x,y+4,r,r,inkBrown,inkBrown,4)
 ell(x,y,r,r,col,inkBrown,4)
}
function tab(x,y,txt,w=176,z=29,col=cream,accent=null){
 patch(x,y,w,z+29,accent?amber:manila)
 text(txt,x,y-2,z,inkBrown,'b')
}
function flutter(x,y,r,f,z=1){
 if(f<=0||f>=1)return
 wrap(x,y,z,0,()=>{
 for(let side of [-1,1])wrap(0,0,1,side*.19,()=>{
 fade(sin(pi*f),()=>{
 c.beginPath();c.ellipse(0,0,r,r*.26,.05*side,side<0?.1:3.29,side<0?2.33:5.45)
 paint(null,'#55333e92',6);paint(null,'#fffada',3)
 })
 })
 })
}
function turn(mid,len,time=t){return S(mid-len*.5,mid+len*.5,time)}
function specks(x,y,age,mag=1){
 let p=lim(age/.55)
 if(p<=0||p>=1)return
 fade(1-p*p,()=>{for(let j=0;j<11;j++){
 let a=T*j/11+.08,r=mag*(97+rnd(j+63)*70)*(1-(1-p)**3)
 let xx=x+r*cos(a),yy=y+r*sin(a)+70*p*p
 if(j%3===0)comicStar(xx,yy,(11+9*rnd(j+5))*mag,amber,a+p*3)
 else wrap(xx,yy,mag,a+p*6,()=>round(0,0,7,17,2,j%2?'#ff717b':manila,inkBrown,1.4))
 }})
}

const ink=inkBrown, milk='#fffbf1', pink='#ff7991', apricot='#ffd267', pine='#177966', crimson='#ae383d'
function arcJump(a,b,h=1){let v=lim((t-a)/(b-a));return h*v*(1-v)*4}
function back(z){let x=lim(z)-1;return 1+2.38*x*x*x+1.38*x*x}
function leaf(x,y,z,rot,cl='#ffd1d6'){
 wrap(x,y,z,rot,()=>pth('M0 1.22 Q-1.1 .3 -.82 -.66 Q-.56 -1.31 -.04 -.91 Q.58 -1.38 .87 -.51 Q.97 .45 0 1.22',cl,'#df617e',.068))
}
function flower(x,y,size,col='#f58894',core=milk,rot=0){
 wrap(x,y,size,rot,()=>{
 for(let k=0;k<5;k++)wrap(0,0,1,k*T/5,()=>pth('M0 0 C-1 -.83 -.34 -1.22 0 -.92 C.42 -1.23 .89 -.67 0 0',col))
 for(let k=0;k<5;k++)wrap(0,0,1,(k+.5)*T/5,()=>ell(0,-.18,.1,.2,core))
 ell(0,0,.16,.16,core)
 })
}
function petals(near=false,strong=0){
 const total=near?9:33
 for(let j=0;j<total;j++){
  let w=rnd(j+49),a=t*(1.52+2*w)+j*128,phase=(near?.46:.04)
  let x=fr(rnd(j*9+91)+(.6+1.3*w)*t*(near?.117:.053)+phase)*2020-228+50*sin(a*.68)
  let y=fr(rnd(j*17+3)+t*(near?.19:.121)*(.4+.7*w)+phase)*1190-135+sin(a)*13
  if(near&&x>274&&x<1326&&y>100&&y<800)continue
  let size=(near?10:4)+(near?12:6)*w
  fade(.55+.33*cos(a*.8),()=>wrap(x,y,size,a,()=>{
   c.scale(.29+.71*abs(cos(a*1.41)),1);leaf(0,0,1,0,j%2?'#ffafbc':'#ffe1de')
  }))
 }
}
function rays(x,y,z,d=1){
 fade(d,()=>wrap(x,y,z,t*.51,()=>{
 for(let i=0;i<17;i++){
 let r=119+rnd(i+77)*65
 wrap(0,0,1,T*i/17,()=>{poly([-4,17,-15,r,8,r+7,1,17],'#fff6aa43');ln([0,104,0,r+24],'#fffdd2',2.2)})}
 }))
}
function glint(x,y,z=1,col=apricot){
 if(z<.01)return
 wrap(x,y,z,.08,()=>{
 let d='M0 -23 Q3 -3 21 0 Q4 3 0 24 Q-3 5 -21 0 Q-4 -2 0 -23'
 pth(d,'#fffef1',col,2.8)
 })
}
function echo(x,y,age,r=1,col=milk){
 let f=lim(age/.44)
 if(f<=0||f>=1)return
 fade(1-f*f,()=>{let s=(35+98*sqrt(f))*r;ell(x,y,s,s*.28,null,col,5*(1-f)+.5);burst(x,y,f,col,13,133*r,.39)})
}
function flat(x,y,w,h,bg=milk,sw=5){
 round(x,y+3,w,h,h*.46,'#58413866')
 round(x,y,w,h,h*.46,bg,ink,sw)
}
function info(str,x,y,w=224,cl=milk,h=60,z=31){
 flat(x,y,w,h,cl,4.5);text(str,x,y-2,z,ink,'b')
}
function health(x,y,n,z=1){
 wrap(x,y,z,0,()=>{flat(0,0,169,66,milk,5.5)
 heart(-43,-1,23);text(''+n,28,-3,49,ink,'b')})
}
function seal(x,y,txt,z=1,color=hot){
 wrap(x,y,z,-.12,()=>{ell(0,0,36,36,milk);ell(0,0,31,31,color,ink,4)
 pop(txt,0,-3,42,milk,ink,3)})
}
function dotTrail(x,y,d,age){
 let p=lim(age/.3);if(p===0||p===1)return
 fade(sin(p*pi),()=>wrap(x,y,1,d,()=>{
 for(let i=-1;i<=1;i++)poly([29,i*20,72+(i?0:23),i*32+7,71+(i?0:23),i*32-7],white,'#cc8644',1.8)
 }))
}
function bell(ix,iy,start){
 let a=t-start
 dotTrail(ix,iy,-.22,a);dotTrail(ix,iy,pi+.22,a+.1)
 glint(ix-13,iy-12,1.23*pulse(.24,.19,a))
}
function curtain(time){
 let p=(t-time)/(time===22.95?.36:.44)
 if(abs(p)>1)return
 const s=time===29.67?-1:1
 wrap(800,450,1,0,()=>{
 c.scale(s,1)
 for(let j=0;j<3;j++){
  let k=p*(1.08-.125*j),d=k*2830
  c.beginPath()
  c.moveTo(d-1550,-590)
  for(let i=0;i<12;i++){let y=i*105-555,dx=1150+sin(i*3.9+.47)*113
   c.lineTo(d+dx,y-27);c.bezierCurveTo(d+dx+210,y-51,d+dx+196,y+158,d+dx+9,y+119)}
  for(let i=11;i>=0;i--){let y=i*105-555,dx=-1117+cos(i*4.3+.11)*129
   c.lineTo(d+dx,y+109);c.bezierCurveTo(d+dx-180,y+145,d+dx-211,y-75,d+dx,y-22)}
  c.closePath()
  paint(['#fa8893','#ffbeae','#ffe4cf'][j],['#c85d69','#ffe3ba','#fff2d9'][j],9)
  if(j===2){
   c.save();c.clip()
   for(let i=0;i<27;i++){
    let x=d-1200+2400*rnd(i+31),y=1000*rnd(i+15)-520
    flower(x,y,52+rnd(i+6)*142,i%3?'#ffd7c1':'#ffcdba','#ffe4ce',t+i)
   }
   flower(d,0,158,'#ffa6a6',white,p*1.4)
   c.restore()
  }
 }
 })
}
const dx=151,dy=85
function plane(x,y,draw){
 c.save();c.translate(x,y);c.transform(dx/200,dy/200,-dx/200,dy/200,0,0);draw();c.restore()
}
function boardTile(i){
 offscreen('slab'+i,640,396,()=>{
 c.scale(2,2);c.translate(160,88)
 for(let j=20;j>=0;j--){
  let col=j>17?'#134d4a':j>9?'#328878':j>7?'#266861':j>4?'#9fc695':'#22685b'
  plane(0,j,()=>round(0,0,196,196,23,j?col:lin(0,-120,0,120,['#ffebc9','#fff2d9','#ffe8c7']),'#1b4050',j>0?1:4.5))
 }
 plane(0,0,()=>round(0,0,174,174,15,null,'#ffcf8f',3))
 const x=i===0?-63:60,y=18
 wrap(x,y,1,0,()=>{
 if(i===0){
 pth('M-19 -13 Q-25 -1 -15 9 Q-2 5 24 17 M-8 9 Q3 -1 1 -13 M3 11 L17 1',null,'#7e5955',3.7)
 flower(-18,-10,11,'#ee7781','#fff1bf',.24)
 ell(1,-13,4.7,5.5,'#ff8492','#c25963',1.7);ell(18,0,4,4,'#f58f91','#c56268',1.4)
 }
 if(i===1){
 pth('M1 11 Q-2 -12 -24 -13 Q-21 5 1 11 M6 10 Q7 -13 26 -16 Q24 5 6 10','#7aa880','#618e6a',2.2)
 pth('M-18 -9 L1 11 M6 11 L20 -8',null,'#cce4b2',2.1)
 ell(17,-4,4,5.5,'#7bded0',milk,2);ell(16,-5,1.6,1.6,milk)
 }
 if(i===2)pth('M-10 9 Q-21 -3 -32 3 Q-24 4 -17 11 M-6 10 Q-7 -8 2 -14 Q-12 -10 -12 7 M-1 11 Q4 -11 21 -7 Q11 -4 5 10','#74996e')
 if(i===3){
 pth('M-32 8 Q-16 3 -9 -8 C4 -28 25 -16 19 -7 Q12 -2 5 -5 Q13 -6 11 -11 Q5 -15 0 -5 Q-5 8 -32 8 M-7 14 Q19 7 24 -11 Q34 4 -7 14','#7abbb1')
 }
 })
 })
}
function tile(x,y,i,light){
 c.drawImage(A['slab'+i],x-160,y-88,320,198)
 fade(light,()=>{
 plane(x,y,()=>{
 round(0,0,191,191,22,'#ffdd5740','#ffcf3d',7)
 c.shadowBlur=0;round(0,0,181,181,19,null,'#fffacc',3)})
 let a=t*2.4;star(x+114*cos(a),y+51*sin(a),12+3*cos(6*t))
 })
}
function chest(x,y,z,open){
 wrap(x,y,z,-.012,()=>{
 for(let d of [-1,1])round(41*d,-4,20,15,5,'#984441',ink,4)
 round(0,-35,116,59,11,'#9b453a',ink,5)
 round(0,-39,112,44,8,'#dc6044')
 for(let d of [-1,1]){
 round(41*d,-33,13,46,1,'#f8c35f',ink,3.7)
 ell(41*d,-21,2.6,2.6,'#8f4f29')
 }
 round(0,-61,121,20,6,'#592b40',ink,5)
 wrap(0,-68,1+open*.04,0,()=>{
 c.translate(0,-open*33);c.scale(1,1+.31*open)
 round(0,-5,119,48,18,'#d75a41',ink,5)
 round(0,-15,106,15,8,'#f8854f')
 for(let d of [-1,1])round(41*d,-6,14,41,4,'#ffd675',ink,3)
 round(0,9,125,17,5,'#e8a142',ink,4);round(0,6,117,6,3,'#ffe488')
 fade(open,()=>round(0,-5,100,35,9,'#712438',ink,3))
 })
 round(0,-47,29,31,6,'#ffd56d',ink,4)
 ell(0,-51,5,5,ink);ln([0,-51,0,-42],ink,5)
 if(open>0){bloom(0,-72,102,'#fff473',open);ell(0,-68,52*open,8,cream)}
 })
}
function ring(x,y,h,r=0){
 wrap(x,y,h/150,r,()=>{
 c.save()
 c.rotate(-.53);ell(0,9,54,56,null,milk,30);ell(0,9,54,56,null,ink,22)
 ell(0,9,54,56,null,'#dda148',14);ell(0,8,51,57,null,'#ffe294',7)
 for(let i of [-1,1])wrap(i*34,-36,1,.37*i,()=>{
 pth('M1 18 Q-14 19 -18 6 C-18 -5 -9 -11 -3 -5 Q3 -23 13 -11 Q23 1 1 18','#f9c760',ink,4)
 })
 c.beginPath();c.ellipse(0,-49,34,32,0,0,T);paint('#ffd26a',ink,5)
 ell(0,-49,25,23,'#168679',ink,4);ell(2,-53,23,16,'#46d8af')
 pth('M-19 -49 Q0 -59 16 -60 Q-1 -65 -11 -61 Q-18 -57 -19 -49',milk)
 star(7,-47,11)
 c.restore()
 })
}
function bag(x,y,s){
 wrap(x,y,s,.11,()=>{
 pth('M-15 -13 Q-28 -24 -27 -36 Q-16 -36 -13 -32 Q-7 -48 4 -36 Q12 -41 18 -34 L29 -36 Q26 -20 14 -13 Q59 31 14 38 Q-19 43 -29 27 Q-41 12 -15 -13Z','#257560',ink,4)
 pth('M-15 -10 Q-32 11 -21 23 Q-5 28 20 6 Q14 -10 -15 -10','#429b77')
 flower(0,11,15,apricot,milk,.33)
 round(0,-15,38,10,5,apricot,ink,3)
 ln([22,-12,30,7],'#a63642',6);ell(30,9,4,4,apricot)
 })
}
function stair(x,y,h){
 wrap(x,y,h,0,()=>{
 ell(0,0,126,38,'#2f513c44')
 for(let i=0;i<3;i++)round(0,-6-i*15,220-18*i,20,7,'#bad1bf',ink,4)
 for(let d of [-1,1]){
 round(d*74,-127,19,192,3,'#b33633',ink,4)
 round(d*74-4,-130,5,179,1,'#fb8150')
 round(d*74,-51,26,32,4,'#eed495',ink,4)
 round(d*74,-192,29,23,4,'#ffbe64',ink,4)
 ell(d*100,-146,13,21,'#eb5f4d',ink,4)
 ln([d*100,-124,d*100,-109],'#c4443a',5)
 ell(d*100,-166,7,4,ink)
 }
 round(0,-188,219,26,4,'#b73a3a',ink,5)
 pth('M-133 -231 Q-101 -207 -17 -261 L-16 -273 L16 -273 L17 -261 Q105 -207 133 -231 Q125 -205 95 -198 L-95 -198 Q-125 -205 -133 -231Z','#315461',ink,5)
 pth('M-128 -228 Q-97 -198 -26 -250 Q-65 -210 -103 -213 Q-117 -212 -128 -228 M128 -228 Q97 -198 26 -250 Q65 -210 103 -213 Q117 -212 128 -228','#83b9aa')
 for(let j=-4;j<=4;j++)ln([j*12,-242+abs(j)*4,j*21,-207],'#487779',4)
 round(0,-186,110,48,6,'#144651',apricot,4)
 text('飞升门',0,-189,28,cream,'s')
 for(let j=0;j<3;j++)fade(.85,()=>{ell(0,-24,76+j*8,18+2.6*j,null,j?'#fdedaf':'#fff',3)})
 bloom(0,-83,122,'#fff8a4',.81,1.2)
 for(let j=0;j<22;j++){
 let q=fr(rnd(j+98)+t*(.63+rnd(j+2)*.7))
 fade(sin(pi*q),()=>star(53*sin(j*13),-27-q*109,4+7*rnd(j),milk))
 }
 })
}
function fieldHUD(over){
 let n=20-(t>=1.4)-(t>=4.42)-(t>=8.15)-(t>=30.40)
 fade(env(.89,11.33,.43)+env(29.82,33.23,.27),()=>{
  flat(161,70,234,62,milk,4)
  heart(82,69,19);text(over?'18':'20',130,68,32,ink,'b')
  pth('M185 83 Q171 73 186 51 Q204 68 198 78 Q191 88 185 83','#53c9b5',ink,3.2)
  text(''+n,231,68,32,ink,'b')
  flat(1465,808,180,70,milk,4)
  text('行囊',1436,805,31,ink,'b')
  bag(1505,800,1.04+.18*pulse(7.43,.075))
  burst(1502,785,(t-7.41)/.45,cream,17,82)
 })
 let lab=over?(t<32.63?'掷骰移动':'飞升撤离'):(t<3.75||t>7.65?'掷骰移动':'掷骰搜集')
 let fadeIn=env(.91,3.7,.26)+env(3.76,6.05,.21)+env(7.69,10.42,.26)+env(29.82,32.46,.16)+env(32.53,33.39,.16)
 let b=.05*pulse(1.29,.11)+.06*pulse(4.33,.085)+.05*pulse(8.04,.12)+.05*pulse(30.29,.11)
 fade(fadeIn,()=>wrap(206,810+20*(1-fadeIn),1-b,0,()=>{
 let exit=lab==='飞升撤离'
 flat(0,0,260,77,exit?'#ffcb62':'#ffe3a5',4.5)
 text(lab,28,-1,33,ink,'b')
 if(!exit)drawDie(c,-88,-5,59,lab==='掷骰移动'?'move':'search','jade',1.2,1,{shadow:false,tilt:-.23})
 else{chip(-83,-1,23,ink);text('E',-83,-3,26,cream,'b')}
 }))
}
function dicePop(s,what,px,py,xx,yy,seed){
 let p=t-s
 if(p<0||p>1.86)return
 let glide=1-S(0,.5,p),a=env(-.04,1.84,.17,p),res=S(.85,1.04,p)
 let x=mix(xx,px,glide),y=mix(yy,py-98,glide)
 fade(a,()=>{
 let phase=lim(p/.55),shine=pulse(1.04,.23,p)
 if(p<.5)fade(sin(pi*phase)*.87,()=>{
 for(let j=0;j<4;j++)pth('M'+px+' '+(py+j*5)+' Q'+(px+120)+' '+(py-210+j*6)+' '+x+' '+(y-93*sin(pi*phase)+3*j),null,j?'#fff5ab':'#f7ac3b',j===0?5:2)
 })
 fade(res,()=>{
 bloom(xx,yy,245,'#ffef80',.79)
 rays(xx,yy,1.2,.6)
 })
 echo(xx,yy+105,p-.55,1.25);echo(xx,yy+105,p-.79,.92)
 drawDie(c,x,y,166+8*shine,what,'jade',p,seed,{tilt:-.16})
 fade(res,()=>{
 wrap(xx,yy+163,1+.091*pulse(1.08,.1,p),0,()=>{
 flat(0,0,205,61,milk,4)
 text((what==='move'?'移动力':'搜集力')+'   2',0,-1,31,ink,'b')
 })
 burst(xx,yy,(p-.91)/.71,cream,20,193)
 glint(xx-105,yy-101,1+.24*sin(11*t));glint(xx+117,yy+49,.75+.18*cos(17*t))
 })
 })
}
function prize(x,y){
 let f=S(6.02,6.38),go=S(6.97,7.43),xx=mix(x,1080,f),yy=mix(y,391,f)-74*sin(f*pi)
 let u=mix(xx,1504,go),v=mix(yy,780,go)-109*sin(go*pi)
 fade(env(6.03,7.49,.1),()=>{
 fade(f*(1-go),()=>{
  bloom(xx,yy,278,'#ffed89',.86);rays(xx,yy,1.19,.91)
  halo(xx,yy,122,1,cream,.83)
  burst(xx,yy,(t-6.14)/1.0,cream,29,226)
  info('获得储物戒',xx,yy+171,231,manila)
 })
 if(go>0){for(let k=0;k<13;k++){
 let p=lim(go-k*.018)
 star(mix(xx,1504,p),mix(yy,780,p)-109*sin(p*pi),13-k*.72,white)
 }}
 let sc=back((t-6.03)/.38)
 if(sc>.005)ring(u,v,(171+8*sin(6*t))*(1-.8*go)*sc,-.3*(1-f)+.18*sin(t*6)+6*go)
 glint(u+48*(1-go),v-63*(1-go),f*(1-go)*1.13)
 })
}
function mapScene(){
 const over=t>=29
 let first=S(3.07,3.95),second=S(9.72,10.67),fin=S(31.97,32.95),event=S(10.34,11.57)
 let cameraX=over?(-285+98*fin):mix(17,-103,first)-3*second+116*event
 let cameraY=over?157-51*fin:10+68*first+72*second+7*event
 const intro=1-S(.02,1.54),p=over?S(29.76,33.67):S(0,11.66)
 let z=over?1.1+.155*p:1.003+.044*p+.26*intro+.064*env(3.37,7.77,.68)+.17*event
 cameraX+=191*intro
 let camY=cameraY-30*intro
 function tx(a){return 800+cameraX+(a-800)*z}
 function ty(v){return 450+camY+(v-450)*z}
 let bgX=over?-63+47*fin:cameraX*.21-4,bgY=over?33:cameraY*.167
 let bz=1.018+max(abs(bgX)/800,abs(bgY)/450)+.05*intro+.064*event
 wrap(800+bgX,450+bgY,bz,0,()=>{
 c.drawImage(A.meadow,-800,-450,1600,900)
 bell(-401,-169,.3)
 for(let [x,y] of [[78,-248],[284,-203],[625,185],[492,248]]){
 let i=fr(t*.65+x*.235)
 fade(sin(i*pi)**2,()=>{glint(x+42*i,y, .5*sin(i*pi),'#fffdb3');ln([x-26+20*i,y+6,x+2+28*i,y+6],'#fffeef',2.3)})
 }
 })
 fade(.105,()=>fill(0,0,W,H,'#fff4dc'))
 petals()
 let pts=Array.from({length:15},(_,k)=>{let i=k-2;return {x:476+dx*(i-2),y:605+dy*(i<4?2-i:i<6?i-6:6-i),i}})
 // The second bend returns to the stream.
 let get=i=>pts[i+2]
 let a=over?get(4):t<7.84?get(2):get(3),b=get(a.i+1)
 let start=over?30.4:a.i===2?1.4:8.15,hop=over?32.06:start+1.71+(a.i===2?.01:0),end=hop+.53
 let d=lim((t-hop)/.53),j=smo(d),lift=arcJump(hop,end),foot=d===1?b:a
 let moveOff=over?(-69*S(32.35,32.69)+106*S(33.03,33.62)):t<7.84? -56*S(3.55,3.94):(-56*(1-S(7.84,8.23))-78*S(10.22,10.7))
 let x=mix(a.x,b.x,j)+moveOff,y=mix(a.y,b.y,j)
 const got=t>4.36&&t<5.55,launch=(t>start-.05&&t<start+.95)||got
 const v=launch?1:lift>.03?2:0
 const taking=over?S(33,33.71):0
 let yaw=over?T*taking: t<3?pi*(1-turn(23/30,.51)):pi*(turn(7.71,.29)-turn(8,.28))
 let spin=abs(sin(yaw)),toss=14*pulse(.11,.13,t-start)+14*pulse(4.54,.14)
 let yy=y+5-103*lift-3.8*sin(t*5)+6*pulse(end+.044,.073)-20*spin-toss-106*taking
 let h=over?272:271
 wrap(800+cameraX,450+camY,z,0,()=>{
 c.translate(-800,-450)
 let sorted=pts.slice().sort((u,v)=>u.y-v.y)
 for(let o of sorted)plane(o.x,o.y+25,()=>round(0,0,203,203,25,'#103a385c'))
 for(let o of sorted){
 let on=o===foot,next=o===b&&d<1?env(start+.78,end,.16):0
 tile(o.x,o.y,((o.i%4)+4)%4,on?.99:next*(.39+.15*sin(t*15)))
 if(next)fade(next,()=>{let u=.682-.046*sin(t*12)
 if(!over)fade(1-S(hop-.07,hop+.12),()=>{ell(o.x+22,o.y-3,25,22,milk,ink,3.7);text('1',o.x+22,o.y-7,29,ink,'b')})
 wrap(mix(a.x,b.x,u),mix(a.y,b.y,u),1,atan2(b.y-a.y,b.x-a.x),()=>{
 for(let k=0;k<2;k++)poly([-18+k*21,-18,0+k*21,0,-18+k*21,18,-31+k*21,18,-14+k*21,0,-31+k*21,-18],white,'#b67739',3)
 })})
 }
 if(over){
 let q=get(5)
 stair(q.x+34,q.y-19,.76)
 }
 ell(x+2,y+2,(50-10*lift)*(1-.53*spin),12,'#4a332259')
 echo(a.x,a.y,t-hop,.64);echo(b.x,b.y,t-end,.81)
 if(lift){
 for(let k=1;k<=14;k++){
 let p=lim(d-.022*k)
 star(mix(a.x,b.x,smo(p))+8*cos(k*51),mix(a.y,b.y,smo(p))-410*p*(1-p)-15+24*sin(k*197),lift*(17-k)*.76,k%2?cream:milk)
 }}
 let lean=.016*sin(t*5.2)+.07*spin+.135*sin(T*d)+.078*pulse(end+.023,.08)+.083*pulse(start+.14,.17)
 fade(1-taking**3,()=>paper(c,A['g'+v],x,yy,h*(1-.67*taking),yaw,lean,[.54,.503,.51][v]))
 flutter(x,yy-h*.56,109,.5*spin)
 if(t>3.74&&t<7.96){
 let z=back((t-3.74)/.34)*(1-S(7.31,7.89)),o=S(5.97,6.23)
 if(z>.01){
 let u=get(3).x+57,k=get(3).y-2
 ell(u,k+8,57*z,11*z,'#70432361')
 chest(u,k-10*pulse(6.12,.12),.9*z,o)
 glint(u+43,k-74,.63+.34*cos(9*t))
 burst(u,k-62,(t-6.04)/.62,cream,27,127)
 }}
 if(!over&&t>10.34){
 let enter=S(10.34,10.66),tx=get(4).x+100+80*(1-enter),iy=get(4).y-4
 fade(enter,()=>{
 ell(tx,iy,77,14,'#49333455')
 paper(c,A.t0,tx,iy-95*arcJump(10.34,10.66)-16*arcJump(10.67,10.91)-3*sin(t*6),235,0,-.08*pulse(10.67,.14)+.02*sin(5*t),.42)
 echo(tx,iy,t-10.64,.86)
 fade(S(10.89,11.07),()=>seal(tx,iy-264,'!',.87+.22*pulse(11.08,.09)))
 })
 }
 if(over){
 halo(x,y,112+8*sin(t*11),.51,'#fffec1',S(32.53,32.78))
 bloom(x,y,254,'#fff9ac',taking,.75);rays(x,y-154,1.5,taking)
 burst(x,y-72,(t-32.97)/.91,white,46,268)
 }
 })
 petals(true)
 fieldHUD(over)
 if(!over&&t<7.5)prize(tx(get(3).x+57),ty(get(3).y-101))
 dicePop(start,'move',tx(x)+78,ty(yy)-166,over?1112:1086,431,over?2:a.i===2?4:3)
 if(!over)dicePop(4.42,'search',tx(x)+89,ty(yy)-163,1086,429,6)
}
function spin(mid,dt=.2,len=.23){return pi*(turn(mid,len)+turn(mid+dt,len))}
function showFighter(id,pose,x,y,h,angle,lean,ground=710,alpha=1){
 const g=id==='g',anc=(g?[.54,.521,.51,.454,.475]:[.407,.49,.426,.46,.52])[pose]
 const tw=abs(sin(angle)),width=(g?.229:.289)*h*(1-.57*tw)*(1-.0022*lim(ground-y,0,190))
 fade(alpha,()=>{
 ell(x,ground-1,width,19-5*tw,'#723b3267')
 ell(x,ground-1,width*.73,11-4*tw,'#6e3c312a')
 paper(c,A[id+pose],x,y,h,angle,lean,anc)
 flutter(x,y-h*.495,h*.487,tw*.5)
 })
}
function girl(){
 const last=t>=22.95
 const start=last?23.72:13.02
 let angle=last?0:pi*(1-turn(12.2,.44))
 let p=(t>=start-.09&&t<start+(last?.67:1.09))?1:0
 let x=334,y=711,h=542
 let lean=.012*sin(t*5.1)+.073*pulse(start+.21,.18)
 let high=last?0:arcJump(11.82,12.57,69)+arcJump(12.57,12.79,12)
 x-=(last?0:231*(1-S(11.74,12.47)))
 high+=arcJump(start-.082,start+.33,23)+arcJump(start+.38,start+.61,11)
 if(!last&&t>=17.36){
  let ready=S(17.36,18.09),dash=S(18.12,18.59),resist=S(18.64,19.05),hit=S(19.07,19.44),retreat=S(19.56,20.31)
  p=t<17.6?0:t<18.25?4:t<19.95?3:t<21.69?4:0
  angle=spin(18+5/30,.20,.213)
  x+=-39*ready+513*dash-179*resist+243*hit-443*retreat-65*pulse(21.24,.173)-95*S(21.65,22.05)
  lean+=-.083*ready+.117*dash-.14*resist+.172*hit-.081*retreat-.134*pulse(21.19,.119)
  high+=arcJump(17.58,17.87,19)+arcJump(18.03,18.61,91)+arcJump(18.65,19.43,72)+arcJump(19.48,20.32,111)+arcJump(20.32,20.52,17)+arcJump(21.11,21.47,52)+arcJump(21.65,22.06,36)
  h-=93*S(18.16,18.33)*(1-S(19.93,20.03))
 }
 if(last&&t>25.32){
  let go=S(25.38,25.89),back=S(25.95,26.36),one=S(26.46,26.86),recoil=S(26.92,27.13),two=S(27.15,27.36),rest=S(27.57,28.44)
  p=t<25.53?0:t<26.53?4:t<27.95?3:t<28.33?4:0
  x+=95*go-114*back+553*one-178*recoil+297*two-384*rest
  lean+=-.14*pulse(26.02,.084)-.124*pulse(26.42,.15)+.125*pulse(26.83,.25)-.05*recoil+.1*two-.05*rest
  high+=arcJump(25.45,25.94,26)+arcJump(25.95,26.34,44)+arcJump(26.42,26.9,82)+arcJump(26.9,27.37,87)+arcJump(27.48,28.37,89)+arcJump(28.39,28.65,18)
  angle=spin(26.5,.167,.176)+spin(27.97,.199,.21)
  h-=93*S(26.44,26.59)*(1-S(27.95,28.09))
 }
 if(t>22.95)x-=28*env(23.08,25,.29)
 y-=high+4*sin(t*4)
 showFighter('g',p,x,y,h,angle,lean,710)
}
function tiger(){
 let last=t>=22.95,start=last?23.8:13.18
 let p=(t>=start-.08&&t<start+(last?.63:1.02))?1:0
 let x=1264,y=694,h=499,angle=last?0:pi*(1-turn(12.2,.44))
 let lean=.013*sin(t*4.4)-.083*pulse(start+.22,.16),opacity=1
 let high=(last?0:arcJump(11.82,12.57,58)+arcJump(12.57,12.79,11))+arcJump(start-.08,start+.34,22)
 x+=last?0:229*(1-S(11.74,12.48))
 if(p===1){x+=32;h-=14}
 if(!last&&t>17.51){
 let guard=S(17.51,18.35),ouch=S(19.47,19.82),attack=S(20.54,21.075),land=S(21.12,21.91)
 p=t<18.06?0:t<19.47?2:t<20.28?4:t<20.62?0:t<21.4?3:t<21.88?4:0
 x+=-63*guard+51*pulse(18.74,.168)+114*ouch-51*S(20.06,20.37)-488*attack+488*land
 high+=arcJump(18.05,18.34,22)+arcJump(18.63,19.04,42)+arcJump(19.47,20.18,136)+arcJump(20.18,20.35,24)+arcJump(20.47,21.1,119)+arcJump(21.11,21.92,117)+arcJump(21.92,22.12,24)
 angle=spin(19+21/30,.234,.25)+spin(20+19/30,.177,.18)+spin(21+12/30,.212,.225)
 lean+=.083*pulse(18.73,.122)+.12*sin((t-19.47)*10)*env(19.47,20.4,.14)-.077*pulse(21,.19)+.069*pulse(21.27,.1)
 h-=22*env(19.45,20.46,.19)+58*env(20.47,21.64,.21)
 }
 if(last&&t>25.38){
 let d=S(25.45,25.94),recoil=S(25.95,26.61),hit=S(26.9,27.17),fly=S(27.38,28.09)
 x+=-492*d+353*recoil+131*hit+167*fly
 p=t<25.54?0:t<26.18?3:t<26.66?2:4
 angle=spin(26.13,.214,.226)+spin(27+19/30,.245,.26)
 lean+=-.124*pulse(25.76,.165)+.136*pulse(26.98,.133)+.243*fly
 high+=arcJump(25.38,25.95,119)+arcJump(25.95,26.64,92)+arcJump(26.9,27.38,91)+arcJump(27.38,28.14,144)
 h-=61*env(25.39,26.4,.18)
 h*=1-.76*fly
 opacity=1-S(27.78,28.13)
 }
 y-=high-5*sin(t*4.6+.5)
 showFighter('t',p,x,y,h,angle,lean,690,opacity)
}
function hp(){
 let end=t>=22.95,loss=pulse(19.47,.15)+pulse(26.91,.12)+pulse(27.4,.169)
 let ap=env(11.9,29.58,.42)
 fade(ap,()=>{
 health(337+211*S(27.72,28.49),776,end?18:20,.995)
 fade(1-S(27.94,28.26),()=>health(1264,776+5*loss*sin(t*97),end?t>=27.38?0:t>=26.9?1:2:t>=19.47?9:10,1+.093*loss))
 })
}
function plate(){
 fade(env(15.7,17.98,.37),()=>{
 for(let j=0;j<2;j++){
 let y=j?470:292,ph=back((t-15.73-j*.073)/.35)
 if(ph<.01)continue
 wrap(800,y,.88+.12*ph,0,()=>{
 flat(0,0,607,111,'#fff6e0',4)
 chip(0,0,42,j?pine:crimson)
 text(j?'守':'攻',0,-4,44,milk,'b')
 fade(S(16.52,16.86),()=>{
 for(let d of [-1,1])text(!j&&d<0?'2':'1',d*80,-3,45,ink,'b')
 })
 })
 }
 })
}
function duelDice(){
 if(t<12.95||t>27.45)return
 let last=t>22.95
 const states=[
 [550,614,13.02,'atk',1,-.33,18.63,0],
 [924,612,13.18,'atk',5,-.32,21.11,0],
 [675,612,13.32,'atk',3,.32,19.47,1],
 [1050,614,13.47,'def',9,.34,18.63,0],
 [611,484,13.62,'def',1,.35,21.11,0],
 [992,484,13.77,'blank',4,-.34,15.71,0]]
 for(let j=0;j<6;j++){
 let [x,y,time,face,seed,tilt,when,slot]=states[j],d=j%2?1:-1
 if(last){time=23.72+j*.08;when=[26.9,25.95,27.38,25.24,25.95,25.28][j];if(j===3)face='blank'}
 let age=t-time,isAtk=face==='atk',blank=face==='blank',team=d<0?'jade':'red'
 if(age<=0||t>=when+.02)continue
 let opacity=1-S(when-(blank?.2:.062),when+.02)
 let lift=1-S(0,.52,age)
 let u=mix(x,d<0?464:1132,lift),v=mix(y,354,lift)
 let q=last?0:S(15.69+j*.108,16.38+j*.108)
 if(!blank){
 u=mix(u,800+d*(154+92*slot),q)
 v=mix(v,isAtk?292:470,q)-sin(q*pi)*91
 }
 let move=last?S(25.06,25.56):S(17.54,18.09)
 if(blank)move=0
 let dock=800+d*(246+([0,0,1,1,2,2][j]-1)*87)
 u=mix(u,dock,move)
 v=mix(v,711,move)-sin(move*pi)*41
 let fly=blank?0:S(when-.36,when-.02)
 if(fly>0){
 let endX=when===18.63?1048:when===19.47?1130:when===26.9?1113:when===27.38?1212:567
 let endY=when===21.11||when===25.95?469:510
 let prev=[u,v]
 for(let i=1;i<=15;i++){
  let step=fly*i/15,xx=mix(u,endX,step),yy=mix(v,endY,step)-sin(pi*step)*67
  fade(opacity*(i/15),()=>{ln([...prev,xx,yy],d<0?'#76ffce':'#ff955c',3+9*i/15);ln([...prev,xx,yy],white,2+4*i/15)})
  prev=[xx,yy]
 }
 u=prev[0];v=prev[1]
 }
 fade(opacity,()=>{
 let scale=88-13*q-move*(last?26:13)-fly*29
 echo(x,y+60,age-.55,.58)
 if(lift>0)fade(1-lift,()=>pth('M'+(d<0?463:1133)+' 382 Q'+x+' 230 '+u+' '+(v-51),null,'#fff9d5',5))
 fade(S(.81,.99,age)*(1-move)*(1-q),()=>{
 if(j>3){
 glint(x+75,y-28, .69+.16*cos(t*7),amber)
 if(j===4)dotTrail(x,y,-2.26,t-time-.83)
 fade(.98,()=>{let dx=d*92
 pth('M'+(x+dx)+' '+(y+20)+' q '+(d*33)+' 14 '+(d*40)+' 49 q '+(-d*17)+' -27 '+(-d*40)+' -36Z','#fff3cc')})
 }
 burst(x,y,(age-.91)/.53,cream,14,114)
 })
 drawDie(c,u,v,scale,face,team,age,seed,{tilt:tilt*(1-q*.87)*(1-move*.69),shadow:q<.52&&fly<.2})
 })
 }
}
const hits=[[18.63,1048,510,1,1],[19.47,1130,510,1,0],[21.11,556,465,-1,1],[25.95,556,465,-1,1],[26.9,1113,503,1,0],[27.38,1212,510,1,0,1]]
function wake(at,x,y,d,guard,fin){
 const u=env(at-.38,at+.043,.11),p=S(at-.38,at)
 if(u>0)fade(u*.84,()=>wrap(x-d*(238+269*(1-p)),y-78*(1-p),1,0,()=>{
  c.scale(d,1)
  for(let i=0;i<11;i++){
   let a=-190-112*fr(t*3+i*.78),b=rnd(i*114)*296-160
   poly([a-296*rnd(i+92)-39,b+12,a+19,b-6,a+180,b,a,b+4],i%2?white:d>0?'#94ffdf':'#ffbc73')
  }
 }))
}
function strike(at,x,y,d,guard,fin){
 const age=t-at,s=fin?1.26:1,cl=guard?'#60f0cd':'#ffba47'
 if(age<-.14||age>.78)return
 let q=env(-.127,.19,.095,age),dx=1-S(-.125,0,age)
 fade(q,()=>wrap(x-177*d*dx,y-48*dx,s,.028,()=>{
  c.scale(d,1)
  pth('M-338 111 Q-306 86 -225 80 Q-80 67 18 -24 Q-50 77 -338 111Z',d>0?'#57ebc3':'#ff966a')
  pth('M-357 115 Q-104 74 25 -28 Q-44 64 -357 115Z',milk)
  pth('M-211 131 Q-111 101 -57 71 Q-120 114 -211 131Z',white)
 }))
 if(age<0)return
 fade((1-S(0,.105,age))*(fin?.27:.115),()=>fill(-20,-20,1640,940,'#fffce7'))
 const a=lim(age/.32)
 bloom(x,y,256*s,cl,.99*(1-a))
 fade(1-S(.073,.268,age),()=>wrap(x,y,s*(.65+.6*sqrt(a)),a*.37,()=>{
  let v=[]
  for(let i=0;i<20;i++){
    let w=i*pi/10-.12,r=i%2?34:rnd(27+i)*75+63
    v.push(r*cos(w),r*sin(w))
  }
  poly(v,cl,ink,3.5)
  c.scale(.69,.69);poly(v,milk)
  glint(0,0,2,white)
 }))
 if(guard)fade(1-S(0,.37,age),()=>wrap(x,y,1,0,()=>{
   c.scale(d,1)
   let r=128+86*sqrt(a)
   c.beginPath();c.ellipse(r*.8,0,.94*r,r,0,pi-.87,pi+.87);paint(null,'#00a98d',13);paint(null,milk,8)
 }))
 burst(x,y,age/.54,cl,17,225*s)
 specks(x,y,age,s*.81)
 const ty=guard?272:219,tx=guard?(d<0?578:966):fin?1212:x-47
 fade(env(.04,guard?.7:fin?.76:.618,.1,age),()=>wrap(tx,ty+49-99*sqrt(lim(age/.65)),.63+.37*back((age-.027)/.15),d*.087,()=>{
  let str=guard?'格挡':'−1',size=guard?60:fin?96:82
  pop(str,0,1,size,ink,milk,18)
  pop(str,0,-2,size,guard?'#85ffe1':'#ff7869',ink,9)
 }))
}
function settle(){
 fade(env(21.83,22.82,.18),()=>wrap(800,411,.87+.13*back((t-21.83)/.31),0,()=>{
   flat(0,0,469,93,manila,4.5)
   text('剑仙',-162,-2,35,ink,'b');text('无伤',-78,-2,37,pine,'b')
   flower(0,0,16)
   text('白虎',79,-2,35,ink,'b');text('−1',162,-2,42,crimson,'b')
 }))
}
function chapter(){
 fade(env(22.69,23.89,.173),()=>wrap(800,450-247*S(23.12,23.57),.91+.09*back((t-22.75)/.36),0,()=>{
   info('数回合后',0,0,292,manila,80,40)
   for(let i of [-1,1])flower(i*135,0,21,'#fb9297',milk,i*.72+t)
 }))
}
function win(){
 if(t<27.67)return
 let age=t-27.79,p=lim(age/1.52)
 if(p>0){
  burst(1375,435,p*1.34,cream,53,351)
  fade(1-p*p,()=>{for(let i=0;i<37;i++){
   let a=rnd(58+i)*T,r=(90+355*rnd(92+i))*(1-(1-p)**4)
   let u=1375+r*cos(a)-192*p,v=438+r*sin(a)+206*p*p
   if(i%6===0)flower(u,v,15+rnd(i)*15,'#ff98ab',milk,a+6*p)
   else leaf(u,v,5+rnd(i)*13,a+7*p,i%2?'#ffb0b7':'#ffe7df')
  }})
 }
 let h=back((t-28.14)/.37)
 if(h<.01)return
 wrap(1048,433+7*sin(t*4),h,0,()=>{
   bloom(0,0,419,'#ffebb2',.81,.9)
   rays(0,0,1.81,.81)
   burst(0,0,(t-28.22)/.91,'#ffda46',30,282)
   flat(0,0,484,163,'#fff6e2',6)
   round(0,1,456,136,71,null,'#d5a35c',2.2)
   text('斗法胜利',0,-6,78,ink,'s')
   for(let d of [-1,1]){
    flower(d*227,-4,36,'#ff8c92',milk,t*.42)
    glint(d*185,d*102,1+.28*sin(9*t+d),amber)
    glint(d*134,-d*119,.78+.31*sin(9*t-d),amber)
   }
 })
}
function arena(){
 let z=1.012+.09*env(17.53,22.45,.76)+.09*env(25.33,28.31,.63)
 let a=0,b=0
 for(let [at,x,y,d,no,fin] of hits){
   let age=t-at
   if(age>=0&&age<.23){
     let g=exp(-age*15)*(fin?16:no?8:10)
     a+=g*d*cos(age*95);b-=.61*g*cos(age*121)
   }
 }
 wrap(a,b,1,0,()=>{
 wrap(800+5*sin(t*2),450,z,0,()=>c.drawImage(A.court,-800,-450,1600,900))
 fill(-16,-16,1632,932,'#fff2dc27')
 petals()
 for(let [at,x,y] of [[12.57,334,710],[12.57,1264,694],[18.61,807,710],[20.18,1307,692],[20.32,427,710],[21.92,1264,692],[26.34,327,710],[27.38,973,710],[28.37,548,710]])echo(x,y,t-at,1.17)
 for(let v of hits)wake(...v)
 let switchOrder=(t>20.47&&t<21.89||t>25.39&&t<26.55)
 if(switchOrder){girl();tiger()}else{tiger();girl()}
 plate();duelDice()
 for(let v of hits)strike(...v)
 })
 settle();win()
 petals(true);hp()
}
function cloudBank(x,y,z,col,edge){
 wrap(x,y,z,0,()=>{
 pth('M-300 130 L-300 0 Q-290 -62 -215 -48 Q-200 -129 -126 -107 Q-50 -187 15 -97 Q103 -158 127 -82 Q211 -100 223 -43 Q274 -68 305 2 V130Z',col,edge,4)
 pth('M-298 17 Q-268 -27 -223 4 Q-158 -54 -95 -2 Q-128 -43 -90 -61 Q-47 -80 -26 -52 Q-7 -28 -45 -14 Q-20 -46 -58 -47 Q-96 -49 -63 -7 Q-30 37 70 9 Q157 -7 187 41 Q131 7 61 30 Q-33 59 -95 15 Q-149 -21 -229 19 Q-267 -6 -298 17Z',edge)
 })
}
function ending(){
 let p=S(33.73,36.1)
 wrap(800+16*p,450,1.09+.075*p,0,()=>c.drawImage(A.court,-800,-450,1600,900))
 fill(0,0,1600,900,'#fff6dc4f')
 petals()
 for(let k=0;k<3;k++)cloudBank(-40+k*719-67*p,809+14*cos(k*26+t*3),1.63,'#ffedd2','#f5cc92')
 for(let k=0;k<3;k++)cloudBank(50+k*665+70*p,897+13*cos(k*16+t*3),1.44,'#fff9e4','#ffdca8')
 let x=430+28*p,fy=710+8*sin(t*5)-24*S(33.8,34.44)
 bloom(x,430,446,'#fff5a8',.74)
 rays(x,436,2.13,.85)
 ell(x,fy+34,154,26,'#bb775b57')
 paper(c,A.g0,x,fy,565+56*p,0,-.034+.04*sin(t*3.5),.54)
 for(let i=0;i<10;i++){let a=i*6.283/10+t*.49
 glint(x+254*cos(a),fy-284+287*sin(a),.71+.27*sin(t*7+i),amber)}
 for(let k of [1,-1])cloudBank(x+285*k,fy+176+k*11,1.12,'#fff7df','#ffd894')
 wrap(1043,451+48*(1-S(33.91,34.25)),.965+.045*back((t-33.8)/.45),0,()=>{
  bloom(0,0,443,'#fff7e5',.93,.87)
  flat(0,0,649,418,'#fff7e5',6)
  round(0,0,622,390,180,null,'#dfaf6c',2.4)
  for(let k of [-1,1]){
   flower(k*298,15,35,'#f89893',milk,t*.34)
   glint(k*177,-55,.92+.26*sin(7*t+k),amber)
  }
  wrap(0,-175,1,0,()=>info('搜 神 榜',0,0,217,'#ffcf6b',64,33))
  text('飞升成功',0,-68,74,ink,'s')
  ln([-211,10,211,10],'#d9a369',2)
  flower(0,10,13,'#f98c7b',milk)
  let sc=back((t-34.08)/.33)
  fade(sc,()=>{ring(-135,86,108*sc,.13*sin(7*t))
   text('储物戒  × 1',53,78,40,ink,'b')
   text('已带回',50,132,23,pine,'b')
   glint(-95,44,.92,apricot)})
  burst(-134,93,(t-34.12)/.73,'#f3b53c',28,126)
 })
 petals(true)
}
function frame(time){
 t=time;c.setTransform(scale,0,0,scale,0,0);c.lineJoin=c.lineCap='round';c.imageSmoothingQuality='high'
 if(t>=11.65&&t<29.67)arena()
 else if(t>=33.78)ending()
 else mapScene()
 for(let q of [11.65,22.95,29.67,33.78])curtain(q)
 if(t>22.6&&t<24)chapter()
 fade(S(35.62,36),()=>fill(0,0,W,H,'#142336'))
}
async function run(){
 await init()
 if(mode==='movie'){
 const [a,b,n]=process.argv.slice(3),start=Math.round(a*rate),stop=Math.round(b*rate)
 const p=spawn('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','1920x1080','-framerate','30','-i','-','-vf','scale=out_color_matrix=bt709:out_range=limited,format=yuv420p','-c:v','libx264','-threads','3','-preset','veryfast','-crf','15','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','work/'+n+'.mp4'],{stdio:['pipe','inherit','inherit']})
 for(let f=start;f<stop;f++){
 frame(f/rate)
 if(!p.stdin.write(Buffer.from(main.data())))await new Promise(r=>p.stdin.once('drain',r))
 if((f-start)%90===0)console.log(n+' '+f+' / '+stop)}
 p.stdin.end()
 }else for(let j of process.argv.slice(3)){frame(+j);fs.writeFileSync('shots/'+j+'.jpg',main.toBuffer('image/jpeg',96))}
}
run().catch(e=>{console.error(e);process.exitCode=1})

