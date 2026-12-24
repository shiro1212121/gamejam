import type { SaveData, UpgradeKey } from '../types';

type Levels = Readonly<SaveData['upgrades']>;

// 每一重都替换这个部位的造型。只读已有等级，桩饰没有自己的存档或属性。
export const ornaments:Record<UpgradeKey,string[]> = {
  health: ['赤缨肩甲','叠鳞肩甲','金翎肩甲'],
  recovery: ['铜边护心镜','碧玉护心镜','莲瓣护心镜','金莲护心镜'],
  mana: ['镶玉桩座','流云座','腾云金台'],
  rare: ['桃木剑','青锋双剑','流光双剑'],
  technique: ['一叶眉玉','束发金冠','凤翅金冠'],
  bag: ['系囊腰带','双囊腰带','佩玉锦带'],
  search: ['铜扣护腕','罗盘护腕'],
  cooking: ['婶婶的红围巾']
};
export const complete = (lv:Levels) => Object.entries(ornaments).every(([k,a])=>lv[k]===a.length);

export const svg=(body:string,box='0 0 64 64',sw=3.3,fit=false)=>`<svg ${fit?'preserveAspectRatio="none" ':''}xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="${box}" fill="none" stroke="#28263d" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
export const flower=(x:number,y:number,r=1,rot=0,shade='#f88089',center='#ffc056')=>`<g transform="translate(${x} ${y}) rotate(${rot}) scale(${r})" stroke="none">${[0,72,144,216,288].map(a=>`<path d="M0 1C-10 -3 -11 -17 -4 -18L0 -15L4 -18C11 -17 10 -4 0 1Z" fill="${shade}" transform="rotate(${a})"/>`).join('')}<circle r="5" fill="${center}"/></g>`;

function wardrobe(tag:string,lv:Levels) {
 const ink='#28243d', midnight='#232944', dark='#12394b', bone='#fff4cc', honey='#ffa337', yellow='#ffd567', white='#fffdfa', marine='#16665f', mint='#77efd1', shadow='#aa292d';
 const gradient=(id:string,colors:[number,string][],x2='.25',y2='1')=>`<linearGradient id="${id}${tag}" x2="${x2}" y2="${y2}">${colors.map(([pos,c])=>`<stop offset="${pos}" stop-color="${c}"/>`).join('')}</linearGradient>`;
 const defs=gradient('metal',[[0,'#fff6b9'],[.32,'#ffda69'],[.61,'#ffb236'],[.9,'#ec7731'],[1,'#ffd356']])+gradient('jade',[[0,'#9af6cd'],[.33,'#32c8ac'],[1,'#0e6967']])+gradient('cloth',[[0,'#ff7454'],[.34,'#f34630'],[.8,'#c81f29'],[1,'#95263b']])+gradient('blued',[[0,'#4b567e'],[.5,'#283e58'],[1,'#171b3a']])+gradient('petal',[[0,'#fff4c6'],[.36,'#ffaca3'],[1,'#eb4158']])+gradient('blade',[[0,'#fffde7'],[.44,'#d1fff4'],[1,'#4de3d9']],'.14','1');
 const paint=(id:string)=>'url(#'+id+tag+')', gold=paint('metal'), jade=paint('jade'), red=paint('cloth'), navy=paint('blued'), pink=paint('petal');
 const p=(d:string,f='none',sw=4.4,c=ink)=>`<path d="${d}" fill="${f}" stroke="${sw?c:'none'}" stroke-width="${sw}"/>`;
 const ln=(d:string,c:string,w=2.5)=>p(d,'none',w,c);
 const circle=(x:number,y:number,r:number,f:string,sw=3.4,c=ink)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${sw?c:'none'}" stroke-width="${sw}"/>`;
 const group=(v:string,t:string)=>`<g transform="${t}">${v}</g>`;
 const pair=(v:string,dy=0)=>v+group(v,`translate(302 ${dy}) scale(-1 1)`);
 const slot=(k:UpgradeKey,v:string)=>lv[k]?`<g data-part="${k}" data-level="${lv[k]}">${v}</g>`:'';
 const gleam=(x:number,y:number,s:number)=>`<g transform="translate(${x} ${y}) scale(${s})"><g class="shine">${p('M0 -17 Q2 -2 13 0 Q2 2 0 17 Q-2 2 -13 0 Q-2 -2 0 -17Z','#fffbd7',2.3,'#d58432')}</g></g>`;
 const gem=(x:number,y:number,s=1,f=jade)=>group(p('M0 -14 Q4 -8 12 0 L0 15 -12 0Z',gold,3.1)+p('M0 -8 7 0 0 9 -7 0Z',f,1.65)+ln('M-3 0 0 -4',white,2),`translate(${x} ${y}) scale(${s})`);
 const stud=(x:number,y:number,r=4)=>circle(x,y,r,yellow,1.9)+circle(x-1,y-1,1.35,white,0);
 const master=complete(lv);
 const halo=()=>!master?'':`<g data-complete="true">
  <circle cx="151" cy="134" r="164" fill="#ffdf71" fill-opacity=".33" stroke="#fff7c7" stroke-width="6"/>
  ${circle(151,134,162,'none',4.5,'#eb871f')+circle(151,134,153,'none',6,'#ffcb46')+circle(151,134,148,'none',2,'#fffde6')}
  ${pair(p('M-9 167 Q-37 131 -16 92 Q-15 110 -3 115 Q-2 78 18 63 L17 107 Q-4 128 -9 167Z',gold,3,'#ad532b')+ln('M-10 139Q-19 130 -17 116',bone,4)+p('M49 8Q68 -21 95 -25L86 -16Q115 -32 137 -22L115 -7 63 27Z',gold,3,'#ae5227')+p('M-2 201L6 187 14 201 6 216Z',yellow,2.8,'#ca5b2e'))}
  ${Array.from({length:16},(_,i)=>group(p('M151 -31L155 -19 151 -12 147 -19Z','#fffbc3',1.8,'#eda03c'),`rotate(${11.25+i*22.5} 151 134)`)).join('')}
 </g>`;
 const sword=(n:number)=>{
  if(!n)return '';
  const spirit=n===3, basic=n===1;
  let b=p('M-8 0L-6 78 6 78 8 0Z','#723938',4)
    +ln('M-5 25L5 34M-5 35L5 44M-5 45L5 54',yellow)
    +p(spirit?'M-16 0L-13 -82Q-11 -117 0 -143Q11 -118 13 -82L16 0Z':'M-12 1L-9 -97 0 -116 9 -97 12 1Z',basic?'#b56837':spirit?paint('blade'):'#cdf3ea',4.8)
    +p(spirit?'M0 -135L2 -8 -10 -8 -9 -84Z':'M0 -109V-5L-8 -5 -6 -94Z',basic?'#ffa85a':'#fffef1',0)
    +ln(spirit?'M0 -104V-21':'M0 -90V-14',basic?'#843b24':'#287e82',2.7)
    +p('M-14 -5L-15 -23 0 -13 15 -23 14 -5Z',basic?'#ffe27c':navy,3.9)
    +p('M-33 -12 Q-18 -3 -10 -7 L0 -15 10 -7 Q17 -3 33 -12 L29 2 Q16 10 7 8 L0 14 -7 8 Q-20 9 -29 2Z',gold,4);
  if(spirit)b+=pairLocal(p('M-6 -4 Q-25 -7 -40 -35 L-38 -16 -46 -19 Q-41 -5 -29 2L-13 5Z',gold,3.9)+ln('M-33 -16L-24 -8',bone,2.6))+p('M0 -69L7 -50 0 -25 -7 -50Z',gold,2.2,'#286677')+p('M0 -60L3 -50 0 -39 -3 -50Z',marine,0);
  b+=gem(0,0,1.15,spirit?red:jade);
  const one=group(b,`translate(${spirit?60:65} ${spirit?94:104}) rotate(-34)`);
  return basic?one:pair(one);
 };
 function pairLocal(v:string){return v+group(v,'scale(-1 1)')}
 const silk=()=>p('M115 137 Q107 189 60 212 Q40 225 11 214 Q20 242 48 247 L16 266 Q57 281 94 253 L117 231 148 174Z',red,4.8)
    +p('M98 163 Q64 250 21 223 Q36 249 62 243 L42 258 Q78 256 111 211Z',shadow,0)
    +ln('M34 263Q79 263 101 225M23 227Q42 247 76 224',yellow,3.1)
    +p('M171 146Q233 228 289 219 L266 242 Q298 240 327 216 Q327 256 286 277 L305 278 Q236 309 182 236Z',red,5)
    +p('M186 171Q231 260 291 234L271 251Q301 249 319 229Q300 275 255 275L268 284Q226 282 189 231Z','#c52c35',0)
    +p('M203 243 Q254 284 278 279 C242 293 224 269 203 243Z','#8c2039',0)
    +ln('M214 235 Q276 295 320 231 M239 271Q256 284 281 281 M230 222Q244 230 267 227',yellow,3.6)
    +flower(285,248,.5,26,'#ffb354','#fff2b2');
 const shoulder=(n:number)=>{
  let part=p('M78 140 Q78 124 102 122 Q117 122 123 143 L115 176 76 172Z',n===1?red:navy,4.5)
   +p('M76 159 Q95 154 117 165 L115 177 Q92 168 76 172Z',gold,3.25)
   +p('M74 151 Q80 117 101 121 Q113 121 123 142 L119 154 Q92 146 74 154Z',n===1?red:jade,4)
   +ln('M84 140Q90 128 104 128',bone,3.5)+stud(102,140);
  if(n>=2)part+=p('M75 159 Q95 149 118 159 L121 171Q98 161 74 170Z',navy,3.25)
   +p('M76 172Q97 162 118 175L116 186Q95 176 77 183Z',marine,3.5)
   +ln('M80 178Q97 172 112 180',yellow,3)+stud(87,161,3);
  if(n===3)part+=p('M116 153 Q109 112 82 118 Q69 118 56 102 Q54 123 72 132 L58 131 Q66 147 80 151 L74 157 Q93 158 108 164Z',gold,4.4)
   +ln('M72 124Q85 134 93 132M75 141L86 144',bone,3.1)
   +p('M79 143 Q83 118 103 125 Q115 132 111 149 L99 157Z',navy,3.2)
   +gem(95,138,.86,red);
  return pair(part,5);
 };
 const cuff=(n:number)=>{
   let v=p('M58 132 Q36 154 49 190 L78 186Q68 160 88 137Z',navy,4.7)
    +p('M57 133Q37 155 49 190L58 188 Q46 157 66 134ZM81 136Q63 157 72 187L81 186Q72 160 90 138Z',gold,3.1)
    +circle(64,162,10.5,gold,2.7)+circle(64,162,5,red,1.8);
   if(n===2)v+=p('M66 137L77 153 87 163 73 176 63 187 53 174 40 163 53 151Z',gold,3.5)
    +circle(64,162,18,midnight,3.2)+circle(64,162,13.6,jade,2.1,'#f9cd66')
    +p('M73 151L68 166 55 173 60 158Z','#fff5be',2.3)+p('M73 151L68 166 60 158Z',red,1.25)
    +circle(64,162,2.3,white,0);
   return v+group(v,'translate(307 14) scale(-1 1) rotate(12 64 162)');
 };
 const belt=(n:number)=>{
   const pouch=p('M97 228L108 219 115 224Q123 236 120 249L87 249Q85 237 97 228Z',navy,4)
    +p('M86 238L103 245 119 239 120 251Q108 263 89 254Z',jade,3.6)
    +p('M90 229Q97 221 115 224L117 235 102 240 88 236Z',gold,3.25)
    +circle(103,234,3,ink,0);
   let v=p('M107 214 Q150 223 196 214 L198 235 Q151 244 105 235Z',navy,4.7)
    +ln('M112 222Q151 230 191 222',yellow,3.1)
    +ln('M112 230Q151 237 191 230',marine,3)
    +(n>1?pair(pouch):pouch)+p('M138 218 H164V238H138Z',gold,3.5);
   if(n>=2)v+=circle(151,229,10,jade,2.5)+circle(148,226,3.5,bone,0);
   if(n===3)v+=pair(p('M123 228L136 231 130 269 117 278 110 263Z',red,3.6)+ln('M116 262L120 269 126 264 M126 237L120 255',yellow,2.8))
    +p('M133 228L151 215 169 228 165 241 151 249 137 241Z',gold,3.8)+gem(151,232,1.02)
    +p('M151 246 Q138 259 143 278L151 272 158 278Q162 257 151 246Z',red,3.3)
    +circle(151,250,5.4,yellow,2.7);
   return v;
 };
 const scarf=()=>p('M108 129 Q144 138 181 131 Q189 128 200 138L189 150Q153 155 114 148L105 141Z',red,4)
    +ln('M119 137Q151 145 184 136', '#ff9c68',3.25)
    +p('M178 139Q186 121 199 130Q207 137 197 146L190 151Z',red,3.9)
    +p('M191 150Q207 162 199 175L191 167 187 173Q191 157 179 150Z',red,3.6)
    +circle(185,141,10,gold,2.8)+flower(185,141,.45,22,'#c12d2b',bone);
 const mirror=(n:number)=>{
   let b=circle(151,181,36,gold,4.4)+circle(151,181,32,'#eb4032',2.4,'#89372f');
   if(n>1)b+=circle(151,181,39,navy,3.3)+circle(151,181,35,jade,2,yellow)+circle(151,181,28,'#d53429',2.6,ink);
   if(n>2)b+=Array.from({length:8},(_,i)=>group(
      p('M139 147Q138 139 151 133Q164 139 163 147L151 154Z',n===4?gold:pink,3.1)
      +p('M146 147L151 139 156 147 151 151Z',n===4?'#ed4234':'#ff6574',0),
      `rotate(${22.5+i*45} 151 181)`)).join('')
      +circle(151,181,32,n===4?gold:navy,3.4)+circle(151,181,27,'#d53429',2.5,ink);
   b+=circle(151,181,23.5,'#fff2c2',0)+circle(151,181,16.5,red,0)+circle(151,181,8,'#fff2c2',0);
   if(n===4)b+=ln('M138 167Q142 162 150 161',white,3.5)
      +pair(p('M120 194Q111 194 105 179 Q116 179 123 185L117 170 Q130 177 128 193L124 201Z',gold,3.4))
      +stud(151,212,4.6);
   return b;
 };
 const crown=(n:number)=>{
   let middle=gem(151,82,1.2);
   if(n>=2)middle=p('M111 68 Q119 48 132 47 L140 42 151 29 162 42Q183 43 192 67L185 79Q148 70 117 78Z',navy,4.5)
     +p('M109 68Q149 57 194 68L195 77 Q148 69 107 77Z',gold,3.4)
     +p('M126 53L138 56 151 36 164 56 176 53 173 69 151 79 129 69Z',gold,3.8)
     +gem(151,70,1.45,jade);
   if(n===3)middle=pair(p('M138 68Q113 61 101 44 Q88 28 73 24 Q72 53 89 63 L75 60 Q80 79 105 83L102 93Q121 93 136 84Z',gold,4.5)
     +ln('M81 38Q88 58 115 66 M88 71L103 77','#fff4ae',3.4)
     +p('M111 75Q104 66 97 60L116 66 112 50 137 73 123 84Z',navy,3.4)
     +p('M129 73Q112 76 106 67L117 68 111 60 128 67Z',jade,1.6))
     +middle+circle(151,31,8.5,gold,3.75)+circle(151,31,5,red,1.4)
     +gem(151,70,1.45,red);
   return group(middle,'rotate(5 154 100)');
 };
 const plume=()=>group(p('M149 44 Q104 -17 166 -44 C197 -59 234 -41 252 -52 Q246 -36 232 -24 Q246 -28 256 -33 Q245 -6 202 -2 Q214 2 229 2 Q214 11 184 8 Q158 10 159 46Z',red,5)
     +p('M152 24Q151 -26 208 -30Q185 -17 214 -19Q171 -8 158 18Z','#a52734',0)
     +ln('M143 -1Q146 -28 180 -36Q197 -39 212 -38','#ffbd65',3.9)
     +p('M138 30Q150 22 163 27L166 48 140 48Z',gold,3.7),'rotate(5 154 100)');
 const basePlate=(n:number)=>{
  let body=p('M60 303 Q77 319 151 319 Q225 319 242 303L242 340 Q226 360 151 360Q75 360 60 340Z',navy,4.8)
   +p('M60 311 Q80 325 151 325Q222 325 242 311V327Q214 341 151 341 Q88 341 60 327Z',jade,3)
   +p('M60 335Q88 350 151 350 Q214 350 242 335L241 346 Q231 363 151 363Q71 363 61 346Z',gold,3.8)
   +gem(151,338,n>1?1.65:1.16)
   +pair(stud(88,327,6));
  if(n>=2)body+=pair(p('M116 345Q94 365 68 352 Q42 358 31 341Q22 326 35 315 Q39 292 60 297 Q74 278 94 289 C128 307 104 334 87 325 Q92 337 116 345Z',jade,4.8)
   +p('M36 316 Q40 296 61 301 Q73 281 95 294 C122 312 91 337 81 313 Q98 322 96 310 C91 296 66 299 64 317 Q44 306 42 325 Q37 335 58 345Q24 343 36 316Z','#b6ffdf',0)
   +ln('M112 344Q69 351 67 330 Q61 312 49 325',bone,4.1));
  if(n===3)body+=pair(p('M52 337 C27 344 5 339 -2 317 Q-16 316 -19 303 Q-7 305 0 299 Q-6 269 22 268Q50 266 52 289 C76 274 97 289 105 307 C121 307 131 311 134 325 Q140 343 124 349 C118 362 84 366 73 350 Q52 352 52 337Z',jade,5)
    +p('M-11 308 Q2 309 6 300 C-4 272 32 263 43 286 Q31 276 18 286Q9 297 24 304 C36 302 30 290 26 296 Q28 282 40 294 Q45 303 37 311 Q24 324 -11 308Z',bone,0)
    +p('M29 318 C47 316 40 295 67 290 Q90 284 99 311 Q115 311 120 323C142 346 91 361 95 334Q108 346 114 333Q112 314 84 326Q95 303 73 300Q57 298 49 313 Q45 327 29 318Z','#d1ffe8',0)
    +p('M41 332Q54 329 58 316Q68 322 84 313Q73 329 91 344 Q72 345 63 333Q49 341 41 332Z',gold,3.3)
    +ln('M59 345Q85 361 117 350',yellow,3.6))
    +p('M114 345 Q129 357 134 344L151 369 169 344Q173 356 190 345 Q191 373 151 379 Q111 373 114 345Z',gold,3.8)
    +gem(151,343,1.9,red);
  return body;
 };
 const {health:h,recovery:r,mana:m,rare:f,technique:t,bag:b,search:s,cooking:c}=lv;
 const paper=p('M139 57L122 22Q150 2 185 14L211 36 190 62 209 81Q243 79 265 103L249 128 230 115 233 132 211 137 207 119 197 144 241 150 283 141Q304 176 274 214L238 204 208 194Q206 213 199 227L221 261 181 284 181 298Q235 299 235 317V342Q226 363 151 363Q73 363 65 343L65 318Q65 301 122 298V284L80 261 100 226Q84 213 88 186L73 185 40 186 29 184Q13 156 38 120L63 140 110 143Q89 127 105 77Z',white,15,white);
 // 背剑、飘带和冠翎在身后，底座独立，其余部位随身体一起晃动。
 const layers:[UpgradeKey,number,(n:number)=>string][] = [
   ['health',h,shoulder],['search',s,cuff],['cooking',c,scarf],
   ['recovery',r,mirror],['bag',b,belt],['technique',t,crown],
 ];
 return {defs,paper,halo:halo(),back:(c?slot('cooking',silk()):'')+(f?slot('rare',sword(f)):'')+(t===3?slot('technique',plume()):''),
   foot:m?slot('mana',basePlate(m)):'',
   gear:layers.map(([k,rank,draw])=>rank?slot(k,draw(rank)):'').join(''),
   fx:master?`<g data-sparkles="">${gleam(-9,60,1.08)+gleam(296,28,.8)+gleam(305,185,.77)+gleam(30,260,.76)+gleam(76,285,.66)+gleam(238,300,.8)+gleam(107,41,.58)+gleam(126,192,.5)}</g>`:''
 };
}

export function strawman(tag:'room'|'practice',lv:Levels,mood:'calm'|'angry'|'lost'='calm'){
 const a=wardrobe(tag,lv);
 const outline=`<path d="M133 57L116 28 130 24 142 22 157 18 177 21 197 30 176 58Q208 69 214 99Q249 92 276 118L255 147 240 136 223 154 213 118 195 143 206 155 230 157 247 143 263 136 268 143 285 140 290 154 288 193 276 209 255 199 247 193 232 200 202 195 195 222 219 253 198 266 185 270 183 291Q240 296 240 309V340Q236 361 152 359Q65 359 65 340V309Q64 297 126 291V271L89 253 115 222 108 190 77 185 58 192 20 199 10 168 15 139 42 121 71 139 116 144 112 130Q86 104 99 80Q108 60 133 57Z" fill="#fffdf9" stroke="#fffdf9" stroke-width="13"/>`;
 const braid=(x:number,y:number,w:number,h:number)=>`<g transform="translate(${x} ${y})"><rect x="0" y="0" width="${w}" height="${h}" rx="${h*.5}" fill="#ebb158"/><path d="M7 4H${w-7}" stroke="#ffdf8a" stroke-width="3"/>${Array.from({length:Math.round(w/12)-1},(_,i)=>`<path d="M${8+i*12} 1q-5 6 8 ${h-2}" stroke="#8a512e" stroke-width="2.2"/>`).join('')}</g>`;
 return svg(`<defs>${a.defs}
 <linearGradient id="gold${tag}" x2=".7" y2=".95"><stop stop-color="#fff0a9"/><stop offset=".52" stop-color="#ffda79"/><stop offset="1" stop-color="#e19a43"/></linearGradient>
 <linearGradient id="red${tag}" x2="0" y2="1"><stop stop-color="#ff7550"/><stop offset="1" stop-color="#ed3926"/></linearGradient>
 <linearGradient id="wood${tag}"><stop stop-color="#42283a"/><stop offset=".55" stop-color="#895448"/><stop offset="1" stop-color="#432535"/></linearGradient>
 </defs>
 <ellipse cx="150" cy="345" rx="133" ry="23" stroke="none" fill="#774236" opacity=".24"/>
 ${a.halo}
 ${tag==='room'?a.paper:''}
 ${outline}
 <g class="dollBack">${a.back}</g>
 <path d="M62 306V339C62 364 241 364 241 339V306" fill="url(#wood${tag})"/>
 <path d="M67 320C96 340 198 341 236 319" stroke="#bd7954" stroke-width="2"/>
 <ellipse cx="151" cy="307" rx="89" ry="16" fill="#ffc865"/><ellipse cx="151" cy="306" rx="62" ry="9" fill="#e6994a" stroke="none"/>
 <path d="M126 249H181V303Q153 311 126 303Z" fill="url(#wood${tag})"/><path d="M139 279V300" stroke="#a56d58" stroke-width="3"/>
 ${a.foot}
 <g class="dollBody">
 <path d="M120 219L89 252 101 260 111 254 109 262 126 268 132 261 132 269 153 271 159 263 163 270 186 265 181 254 192 263 207 254 199 242 209 251 217 245 190 216Z" fill="url(#gold${tag})"/>
 <path d="M114 236L100 253M130 238L121 259M151 239V264M167 241L173 261M187 237L198 254" stroke="#bd702e" stroke-width="2.5"/>
 <path d="M112 145 61 137 39 124 31 128 39 137 27 133 17 142 26 147 14 145 10 159 19 163 9 166 13 182 22 182 17 194 29 198 45 190 63 183 115 190Z" fill="url(#gold${tag})"/>
 <path d="M191 155 237 160 257 147 263 148 267 143 281 143 280 151 288 151 291 165 286 167 292 172 288 186 280 188 285 196 276 207 265 202 264 206 235 193 191 197Z" fill="url(#gold${tag})"/>
 <path d="M22 152 44 160M28 176 46 171M257 166 279 158M256 175 274 179M253 184 271 193" stroke="#c67a35" stroke-width="2.6"/>
 <path d="M66 137Q40 153 52 188L72 185Q60 157 84 140ZM226 157Q208 175 219 198L236 197Q227 177 244 155Z" fill="url(#red${tag})"/>
 <path d="M63 145Q50 158 57 180M227 164Q217 177 224 190" stroke="#ffa164" stroke-width="3"/>
 <path d="M114 137 194 140Q212 167 192 224Q156 238 113 224Q92 164 114 137Z" fill="url(#gold${tag})"/>
 <path d="M102 169Q101 190 117 221Q164 231 190 220L194 210Q122 223 102 169Z" stroke="none" fill="#df903e"/>
 <path d="M106 169 109 181M195 161 197 172M125 148 139 149M180 214 189 210M122 215 134 218" stroke="#bd732e" stroke-width="2.5"/>
 <g class="bull"><circle cx="151" cy="181" r="33" fill="#dc4532" stroke="#fff0b5" stroke-width="2"/><circle cx="151" cy="181" r="23.5" fill="#fff0be" stroke="none"/><circle cx="151" cy="181" r="16.5" fill="#ed4a30" stroke="none"/><circle cx="151" cy="181" r="8" fill="#fff0be" stroke="none"/></g>
 ${braid(109,218,88,15)}
 <g transform="rotate(5 154 100)">
 <g class="tails"><path d="M202 86Q245 72 274 95L259 126Q238 105 208 102L235 132 212 139Q214 114 196 99Z" fill="url(#red${tag})"/><path d="M218 95Q245 96 257 106L236 94 215 92Z" fill="#bb2825" stroke="none"/></g>
 <path d="M133 60 112 29 121 24 127 27 127 20 140 18 144 22 144 15 159 14 161 20 167 14 181 17 183 24 192 20 205 27 177 61Z" fill="url(#gold${tag})"/>
 <path d="M129 30 139 45M148 22 150 42M167 23 165 45M186 29 177 43" stroke="#ba7239" stroke-width="2.6"/>
 <path d="M99 92Q102 48 147 47 190 44 205 83Q220 138 159 143 96 144 99 92Z" fill="url(#gold${tag})"/>
 <path d="M102 89Q108 130 162 134L177 136Q126 146 108 123L100 104" fill="#efa84d" stroke="none"/>
 <path d="M98 75Q133 67 202 75Q210 74 209 86L206 96Q153 89 95 93Q91 81 98 75Z" fill="url(#red${tag})"/>
 <path d="M105 78 167 77" stroke="#ffa06b" stroke-width="3"/>
 <circle cx="208" cy="87" r="7" fill="#dc382c"/>
 ${mood==='lost'?`<g data-face="lost">
   <path d="m117 102 16 15m-16 0 16-15m30 0 16 15m-16 0 16-15" stroke-width="5.5"/>
   <path d="M132 124q14-6 30 0" stroke-width="4"/>
   <path d="M144 122c-3 16 8 22 14 15q4-6-2-15z" fill="#ff8a90" stroke-width="3"/>
   <path d="M150 125l2 6" stroke="#bd424c" stroke-width="2"/></g>`:mood==='angry'?`<g data-face="angry">
   <path d="M101 94Q154 89 206 96Q210 141 157 142Q105 143 101 94Z" fill="#ed3828" stroke="none"/>
   <path d="m113 99 27 12q-14 21-27-12Zm73 0-27 12q14 21 27-12Z" fill="#fff5b6" stroke-width="4"/>
   <path d="M130 109v3m39-3v3" stroke-width="5"/>
   <path d="M136 134q10-22 26 0Z" fill="#712031" stroke-width="3"/>
   <path d="M215 68q11 0 11-12m8-1q-1 12 12 11m0 8q-13-1-12 13m-8 0q0-13-11-12" stroke="#e53127" stroke-width="6"/>
   <path d="M92 86 79 72M90 96 68 92M92 107l-15 7" stroke="#ff4c2d" stroke-width="6"/></g>`:`
   <path d="M120 104 133 116M176 104 161 116" stroke-width="7"/>
   <path d="M112 118 118 117M181 117 187 118" stroke="#f28e54" stroke-width="4"/>`}
 </g>
 ${braid(106,132,95,15)}
 ${a.gear}
 </g>
 ${lv.mana?'':`<circle cx="87" cy="335" r="10" fill="#ffbf59"/><circle cx="216" cy="335" r="10" fill="#ffbf59"/><path d="M83 332 87 330M212 332 216 330" stroke="#fff2ad" stroke-width="3"/>`}
 ${a.fx}
 `,'-50 -66 402 465',5.2,tag==='room');
}
