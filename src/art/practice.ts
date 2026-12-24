import { svg, flower } from './strawman';

const motifs={
 plum:flower(32,32,1.52,-8,'#f96271','#ffd26a'),
 health:`<path d="M32 55C24 47 5 36 5 21 5 7 23 3 32 17 40 3 59 7 59 21 59 36 42 46 32 55Z" fill="#dd434e"/><path d="M32 48Q6 28 9 18C12 8 25 9 32 20 44 5 54 11 55 20Q54 32 32 48" fill="#fc747a" stroke="none"/><path d="M14 23Q15 16 21 16" stroke="white" stroke-width="4"/><path d="M19 32H26L30 25 35 38 40 31H46" stroke="#fff7da" stroke-width="3.6"/>`,
 recovery:`<path d="M32 51Q9 54 4 33L15 34M32 51Q55 54 60 33L49 34" fill="#56b69b"/><path d="M32 48C17 48 10 34 10 18Q26 20 32 36 38 20 54 18C54 32 47 48 32 48Z" fill="#ff8895"/><path d="M32 46Q12 28 32 6Q52 28 32 46Z" fill="#ffb4bc"/><path d="M32 39Q24 30 32 19Q40 30 32 39" fill="#fff4ae" stroke="none"/><path d="M12 56Q30 53 51 56" stroke="#248c76"/>`,
 mana:`<path d="M32 5C26 17 12 28 12 39A20 20 0 0 0 52 39C52 28 40 18 32 5Z" fill="#3498ad"/><path d="M32 10C27 21 15 31 15 38S46 51 48 36Q47 29 32 10" fill="#69dacc" stroke="none"/><path d="M22 39Q22 45 29 48" stroke="#fffdf1" stroke-width="5"/><path d="M48 10L50 16 56 18 50 20 48 26 46 20 40 18 46 16Z" fill="#ffda73" stroke-width="2.5"/>`,
 rare:`<path d="M21 36 47 8 58 5 55 16 28 43Z" fill="#fffce0"/><path d="M27 40 54 10 52 16 28 41" fill="#69cbb9" stroke="none"/><path fill="#a8463d" d="M22 35 28 41 13 57 6 50Z"/><path d="M14 44 20 49M5 48 14 58" stroke="#ffd572" stroke-width="3"/><path fill="#f8b949" d="M12 32Q13 28 20 31Q30 35 35 45Q38 53 32 53L27 46 18 38Z"/><circle cx="24" cy="39" r="4" fill="#68bfa3" stroke-width="2"/><path d="M15 9 18 17 25 19 18 22 15 29 13 22 6 19 13 17Z" stroke-width="2" fill="#ffb630"/>`,
 technique:`<g transform="rotate(-9 32 32)"><path fill="#ffcb72" d="M9 10H46L54 15V52L13 55 8 49Z"/><path d="M10 11H44V43H14Q8 43 8 49V16Z" fill="#82c9b9"/><path d="M44 17Q44 10 49 10T54 17V48Q54 56 46 55H14C6 55 6 44 14 44H46V20" fill="#fff3ce"/><path d="M16 49H42" stroke="#be7f45" stroke-width="2.4"/><path fill="#ffc254" d="M26 15 36 27 26 38 16 27Z"/><path d="M26 24V30" stroke-width="2.5"/></g>`,
 bag:`<path fill="#2c816b" d="M20 24Q9 10 12 6L23 9 31 5 42 10 52 7Q51 16 43 24C68 54 49 57 32 58S-2 53 20 24Z"/><path d="M21 23Q0 53 31 53C60 52 50 33 42 23Z" fill="#39a183" stroke="none"/><path fill="#ed8d36" d="M14 21Q14 18 19 18H45Q50 18 50 22L48 25H16Q13 25 14 21Z"/><path d="M44 21Q56 22 54 32" stroke="#ce4133"/><circle cx="54" cy="33" r="4" fill="#f7bc55" stroke-width="2.5"/>${flower(31,40,.65,0,'#ffe7a7','#ff9932')}`,
 search:`<g transform="rotate(-12 30 31)"><rect x="11" y="10" width="43" height="43" rx="8" fill="#32826a"/><path d="M16 20V16H21M44 16H49V21M16 42V47H21" stroke="#ffcd65" stroke-width="4"/><circle cx="29" cy="28" r="11" fill="#a7e7dc" stroke="#fff1b4" stroke-width="4"/><path d="M36 37 45 46" stroke="#ffcd65" stroke-width="6"/><path d="M25 28Q25 25 29 24" stroke="white" stroke-width="3"/></g>`,
 cooking:`<path d="M40 28 52 7M47 30 58 12" stroke="#9c5334" stroke-width="4"/><path d="M9 32Q10 20 21 21Q30 11 40 21Q51 19 54 32Z" fill="#fffdf0"/><path fill="#df4942" d="M6 30H58Q52 53 32 53T6 30Z"/><path d="M11 36H53" stroke="#ffcb63" stroke-width="4"/><path fill="#ffc966" d="M21 52H43V57H21Z"/><path d="M17 15Q22 12 18 6M29 11Q33 7 30 3" stroke="#b06a37" stroke-width="3"/>`,
 coin:`<circle cx="32" cy="32" r="26" fill="#dd8732"/><circle cx="32" cy="29" r="23" fill="#ffc34c"/><circle cx="32" cy="29" r="17" stroke="#ffe697"/><path d="M24 21H40V37H24Z" fill="#a65d39"/>`,
 silk:`<path fill="#e36983" d="M18 10L56 22 45 54 7 43Z"/><path d="M14 19 45 14M12 27 52 21M10 34 49 29M9 41 47 36M18 45 45 42M27 48 44 47" stroke="#ffd3d4" stroke-width="3.2"/><path fill="#ffb191" d="M17 6 58 19 56 25 15 12ZM8 38 50 51 48 56 6 43Z" stroke-width="2.6"/>`,
 cloud:`<path fill="#87bced" d="M18 51C1 50 2 29 15 28C18 8 41 9 45 25C60 24 63 47 48 51Z"/><path d="M14 36H31C40 36 36 25 31 29M29 43H47" stroke="#fffce7" stroke-width="3.5"/>`,
 moon:`<path d="M42 4 52 34 21 58 11 35Z" fill="#a389dc"/><path d="M41 9 29 32 15 34ZM33 33 49 33 25 52Z" fill="#decfff" stroke="none"/><path d="M29 33 43 11M29 33 23 51M29 33H47" stroke="#fff5fc" stroke-width="2"/><path d="M12 10V21M6 16H18" stroke-width="3"/>`,
 relic:`<path d="M34 5C41 21 57 30 49 46Q35 65 19 51C4 37 26 21 34 5Z" fill="#eb863d"/><path d="M32 22Q54 44 33 51Q17 46 32 22" fill="#ffde5e" stroke="#fff2ae" stroke-width="3"/><path d="M51 8V19M46 14H57" stroke="#d95229" stroke-width="4"/>`,
 back:'<path d="M26 13 7 31 26 49M8 31H40Q55 31 55 46V50" stroke="currentColor" stroke-width="6"/>',
 lock:'<path d="M18 29V22A14 14 0 0 1 46 22V29" stroke="currentColor" stroke-width="6"/><rect x="10" y="27" width="44" height="29" rx="6" fill="currentColor" stroke="none"/><path d="M32 38V45" stroke="#fff3cf" stroke-width="6"/>',
 check:'<path d="M13 33 26 46 52 16" stroke="currentColor" stroke-width="8"/>',
};
export const practiceIcon=(k:keyof typeof motifs)=>svg(motifs[k]);

export function windowArt(){
 const cloud=(x:number,y:number,s:number)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0Q-6 -17 23 -14C31 -37 60 -35 70 -14Q95 -22 100 0H55Q72 -7 61 -16C50 -25 33 -10 48 -5C54 -3 58 -7 54 -11Q60 -8 54 -4Q48 0 40 0Z" fill="#fff8da"/></g>`;
 return svg(`<defs><clipPath id="circle"><circle cx="200" cy="200" r="179"/></clipPath><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#8ddacd"/><stop offset=".6" stop-color="#fff6cc"/></linearGradient></defs>
 <g stroke="none"><circle cx="200" cy="204" r="197" fill="#a15b3e" opacity=".25"/><circle cx="200" cy="200" r="194" fill="#733e34" stroke="#502d31"/><circle cx="200" cy="200" r="186" fill="#ffcf7e" stroke="#efa861"/>
 <g clip-path="url(#circle)"><path fill="url(#sky)" d="M0 0H400V400H0Z"/><circle cx="255" cy="107" r="53" fill="#fff7ce"/>
 ${cloud(45,111,.87)}${cloud(249,131,.77)}${cloud(133,70,.65)}
 <path d="M0 185Q64 100 109 144T195 151L280 156Q350 89 410 140V405H0Z" fill="#77b6a6"/>
 <path d="M0 243Q46 130 124 206T242 200Q290 139 342 180T408 173V405H0Z" fill="#55978d"/>
 <path d="M0 190Q37 245 76 211 117 239 159 209T233 224Q329 190 333 208Q390 163 410 204V405H0Z" fill="#93c17b"/>
 <path d="M-20 219Q170 261 414 226V430H-20Z" fill="#73c7bb"/><path d="M-10 260C37 258 107 222 188 277L211 311 420 263V400H0Z" fill="#c3d681"/>
 <path d="M325 71Q303 100 335 137L311 182 362 144 400 123 403 20Z" fill="#fab8a6"/>
 <path d="M400 90Q345 130 295 139M358 116 333 89M52 285 101 237" stroke="#904a43" stroke-width="7"/>
 ${[[304,142,.86],[362,96,1.36],[329,114,1.1],[289,116,.7],[349,152,1],[75,255,1.5],[45,240,.97],[100,221,.8],[22,265,1.3],[365,255,1.5]].map(([x,y,r],i)=>flower(x,y,r,i*12,i%2?'#ff887d':'#ffe5c6')).join('')}
 <g fill="none" stroke="#824033" stroke-width="6">${[0,90,180,270].map(t=>`<path transform="rotate(${t} 200 200)" d="M44 83H104V49H139V83H174V18M105 48V22M140 49H173M68 83V116H38"/>`).join('')}</g>
 </g></g><circle cx="200" cy="200" r="179" stroke="#6f3933" stroke-width="5"/>`,'0 0 400 400',3)
}
export function backdrop(){
 const twig=`<path fill="#975346" stroke="#673830" stroke-width="4" d="M0 14Q51 8 98 34T188 64L240 51 206 74Q275 88 323 61L284 88 208 87 231 134 246 137 220 139 183 90Q113 70 82 68L121 110 180 144 122 124 90 140 110 114 55 73 0 63Z"/>
 <g stroke="none"><path fill="#fbad98" d="M-10 4H278Q318 22 286 51Q301 65 270 69Q251 80 214 61Q187 76 159 58Q163 97 112 96Q91 116 72 105Q39 135 -8 107Z"/><path fill="#ffcfaa" d="M-10 -1H254Q242 24 213 24Q204 40 151 28Q118 69 65 54Q34 86 -9 73Z"/>
 ${[[27,91,2],[15,41,1.2],[75,64,1.55],[118,44,1.4],[147,92,.96],[183,53,1.05],[238,70,1.2],[279,40,1.15],[316,65,.75],[96,139,.9],[218,132,.7],[60,27,.75],[167,136,.55],[40,158,.6],[249,26,.75]].map(([x,y,s],i)=>flower(x,y,s,i*18,['#ffd9bf','#f88379','#fff4cd','#f69c84'][i%4])).join('')}</g>`;
 const brace=`<path d="M12 202V13H305M12 140H58V102H22V66H94V17M52 16V43H140V11M13 116Q104 91 129 8" stroke="#a96b4a" stroke-width="7" fill="none"/>`;
 const cloud=`<path d="M18 485H179Q212 506 182 529H95Q80 502 127 508M18 471H92Q122 429 164 459H240Q266 456 271 484T318 508Q363 505 394 524M17 545H245Q277 546 265 521" fill="none" stroke="#d88e58" stroke-width="4" opacity=".36"/>`;
 const tassel=`<g transform="translate(51 100)" stroke="#793529" stroke-width="3"><path d="M0 0V63" stroke="#ac5031" stroke-width="5"/><path d="M-11 68Q-8 90 -17 123Q-5 130 15 123Q6 89 11 68Z" fill="#cf382c"/><path d="M-4 83 -7 118M3 83 6 118" stroke="#f87b43"/><path d="M-9 66H9V80H-9Z" fill="#ffda72"/><path d="M0 13 19 35 0 58 -19 35Z" fill="#bd342b"/><circle cy="35" r="9" fill="#ffdc7f"/><rect x="-8" y="57" width="16" height="12" rx="5" fill="#ffc05c"/></g>`;
 const both=(s:string)=>s+`<g transform="translate(1500 0) scale(-1 1)">${s}</g>`;
 return `<svg viewBox="0 0 1500 650" preserveAspectRatio="none" aria-hidden="true"><defs>
 <linearGradient id="paper" x2="0" y2="1"><stop stop-color="#ffdcaa"/><stop offset=".2" stop-color="#ffedc5"/><stop offset=".65" stop-color="#fff4d6"/><stop offset="1" stop-color="#fbd6a4"/></linearGradient>
 <pattern id="waves" width="60" height="30" patternUnits="userSpaceOnUse"><g stroke="#eeb069" stroke-width="1.3" fill="none"><path d="M0 30Q30 -17 60 30M0 30Q30 -8 60 30M0 30Q30 2 60 30M-30 15Q0 -32 30 15Q60 -32 90 15M-30 15Q0 -23 30 15Q60 -23 90 15"/></g></pattern>
 <radialGradient id="shade"><stop stop-color="#ffefce" stop-opacity="0" offset=".54"/><stop stop-color="#e1986e" stop-opacity=".36" offset="1"/></radialGradient></defs>
 <path fill="url(#paper)" d="M0 0H1500V650H0Z"/><path fill="url(#waves)" opacity=".17" d="M0 0H1500V650H0Z"/><path fill="url(#shade)" d="M0 0H1500V650H0Z"/>
 ${both(brace+cloud)}
 <path d="M0 558H1500V650H0Z" fill="#e8ac78"/><path d="M0 557H1500V573H0Z" fill="#b77450"/><path d="M0 571H1500M0 589H1500M0 621H1500M240 624 156 651M1250 624 1308 651M450 570 428 590M1050 570 1070 590" stroke="#a96b4b" stroke-width="3" opacity=".52"/>
 <ellipse cx="750" cy="627" rx="374" ry="26" stroke="#c77e5c" stroke-width="5" fill="#f7c994"/><ellipse cx="750" cy="627" rx="343" ry="20" stroke="#dd835f" stroke-width="5" fill="#ffdca6"/>
 <g stroke="#7f4939" stroke-width="4"><path d="M0 0H1500V16H0Z" fill="#af6444"/><path d="M0 14H1500" stroke="#86412b"/>
 ${both('<path d="M0 0H28V557H0Z" fill="#ba6f49"/><path d="M15 0V557" stroke="#e58f4e" stroke-width="5"/><path d="M0 538H38V573H0" fill="#ad5940"/>')}</g>
 ${both(twig+tassel)}
 <g fill="#f98673" opacity=".78">${[[325,109],[1280,174],[112,227],[207,361],[1050,37],[51,524],[404,593],[1180,578],[1433,315],[1370,477],[1018,290],[435,48]].map(([x,y],i)=>`<path transform="translate(${x} ${y}) rotate(${i*65})" d="M0 0Q-18 -6 -8 -16L-4 -12 0 -16Q7 -14 0 0Z"/>`).join('')}</g>
 </svg>`
}
export function cord(path:string,colour:string[],lit:boolean,w=9){
 const tones=lit?colour:['#985931','#d69754','#ffe0a0'];
 return `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${path}" stroke="#995e36" stroke-width="${w+5}" transform="translate(0 3)" opacity=".18"/><path d="${path}" stroke="${tones[0]}" stroke-width="${w+3}"/><path d="${path}" stroke="${tones[1]}" stroke-width="${w}"/><path d="${path}" stroke="${tones[2]}" stroke-width="${w-2}" stroke-dasharray="2 7" stroke-linecap="butt" opacity=".73"/></g>`;
}
export function plaque(){
 return `<svg class="plateArt" viewBox="0 0 192 80" preserveAspectRatio="none" aria-hidden="true" stroke-linejoin="round"><path d="M3 17Q14 16 17 4H174Q178 16 188 17V63Q178 65 174 77H17Q15 66 3 63Z" fill="#c88043" stroke="#412638" stroke-width="4"/>
 <path d="M3 14Q14 13 17 2H174Q178 13 188 14V59Q178 62 174 72H17Q15 62 3 59Z" fill="var(--panel)" stroke="#31243a" stroke-width="3"/>
 <path d="M9 19Q20 17 22 8H169Q173 17 182 19V55Q173 58 169 66H22Q19 57 9 55Z" fill="none" stroke="var(--edge)" stroke-width="2"/>
 <path d="M24 5H168" stroke="#fffde6" stroke-width="3"/><circle cx="15" cy="37" r="3" fill="#bb7a3a"/><circle cx="176" cy="37" r="3" fill="#bb7a3a"/></svg>`;
}

export function finishedKnot([dark,mid,light]:string[]){
 const belt='M32 9 C18 -2 -1 15 16 30 L34 48 C54 68 69 40 48 26 L32 9 M32 9 C46 -2 65 15 48 30 L30 48 C10 68 -5 40 16 26 L32 9';
 return svg(`<path d="${belt}" stroke="${dark}" stroke-width="10"/><path d="${belt}" stroke="${mid}" stroke-width="6"/><path d="M15 10Q6 17 19 26M45 11Q53 15 46 22" stroke="${light}" stroke-width="2.4"/><rect x="14" y="12" width="36" height="36" rx="8" transform="rotate(45 32 30)" fill="${mid}" stroke="${dark}" stroke-width="3"/><path d="M21 29 29 37 43 22" stroke="#fffad7" stroke-width="5.6"/>`,'0 -2 64 65');
}
