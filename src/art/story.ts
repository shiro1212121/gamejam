// 主线小物与演出共用轮廓。只拼接固定图形，配置中只存画面名。
const egg=`<path fill="#fffcdf" d="M-30 3Q-34-10-20-13Q-12-29 7-22Q21-23 22-10Q37-6 30 7Q30 18 16 16Q7 25-8 20Q-29 24-30 3Z"/>
  <ellipse fill="#ffb130" cx="1" cy="-2" rx="15" ry="13"/><path fill="none" d="M-8-4q1-5 9-6" stroke="#fff2a3" stroke-width="5"/>`;
const pan=`<path fill="#372f45" d="M122 86L172 36Q189 29 190 48L131 105Z"/>
  <path fill="#dd6950" d="M155 51L173 33Q191 28 191 47L173 68Z"/>
  <path fill="#41626a" d="M21 86Q28 157 92 155Q148 150 158 86Z"/>
  <path stroke="#74b7a2" fill="none" d="M39 116Q57 145 101 142"/>
  <ellipse cx="90" cy="85" rx="71" ry="38" fill="#99dbbd"/>
  <ellipse cx="90" cy="85" rx="62" ry="30" fill="#374051"/>
  <g transform="translate(65 80) scale(.89 .85) rotate(-13)">${egg}</g>
  <g transform="translate(113 88) scale(.89 .85) rotate(8)">${egg}</g>`;
const lid=`<path fill="#8d513c" d="M22 111Q91 142 178 111Q105 171 22 111Z"/>
  <path fill="#ef994b" d="M25 102Q40 42 101 42T175 102Q103 141 25 102Z"/>
  <path fill="#ffe19b" d="M20 96Q100 132 180 96L183 110Q100 151 17 110Z"/>
  <path fill="#a44438" d="M88 54V35Q67 13 100 13T112 35V54Q100 64 88 54Z"/>
  <path stroke="#fff6cc" stroke-width="9" d="M52 82Q58 69 72 65" fill="none"/>`;
const jug=`<path d="M71 75C2 42 11 135 56 119" stroke-width="17" fill="none"/>
  <path d="M71 75C2 42 11 135 56 119" stroke="#f5a03b" stroke-width="7" fill="none"/>
  <path d="M79 44L77 63Q41 70 45 112Q50 140 70 151Q106 165 138 148Q175 119 150 83Q141 70 124 64L123 41Z" fill="#8c432c"/>
  <path d="M77 61Q42 70 46 99Q64 103 69 91Q101 108 137 90L158 95Q153 70 124 62Z" fill="#ffd483"/>
  <path d="M73 33H129V53Q100 60 73 53Z" fill="#ffe094"/>
  <path d="M63 29Q99 7 138 29L128 48L106 43L89 52L74 43Z" fill="#ff6557"/>
  <path d="M76 56Q100 62 125 55L148 48L133 61L148 73L125 63Q102 69 76 64Z" fill="#ffbd32"/>
  <path d="M102 73L141 111L102 148L64 111Z" fill="#fa5749"/>
  <text x="102" y="123" fill="#fff4be" font-size="33" text-anchor="middle" stroke="none">酱</text>
  <path stroke="#e99a56" stroke-width="6" fill="none" d="M58 111q1 9 7 15"/>`;
const bell=`<path fill="#f75f50" d="M99 36Q43 35 63 10Q83 0 100 30Q117-1 137 11Q153 35 99 36Z"/>
  <circle cx="100" cy="133" r="19" fill="#d87535"/>
  <path fill="#ffbf42" d="M25 124Q46 102 47 74Q49 34 100 34T153 74Q154 103 175 124Q101 141 25 124Z"/>
  <path d="M39 106Q99 117 161 106L174 125Q108 140 26 125Z" fill="#ffdf77"/>
  <path fill="none" stroke="#fff3bd" stroke-width="8" d="M66 78Q66 58 88 54"/>
  <path d="M100 69L111 84L100 100L89 84Z" fill="#de5542"/>`;
const bowl=`<path d="M137 113L181 22M118 107L150 12" fill="none" stroke-width="8"/>
  <path d="M74 119H127V144Q100 153 74 144Z" fill="#78c6bc"/>
  <path d="M24 74Q42 128 100 130Q159 128 176 74Z" fill="#fffada"/>
  <ellipse cx="100" cy="74" rx="76" ry="23" fill="#b6ebd4"/>
  <path d="M52 110Q102 137 148 110" stroke="#417d84" fill="none"/>
  <g transform="translate(100 72) scale(1.14 .79)">${egg}</g>`;
function paper(kind:string){
  const text=kind==='seal'?'煎':kind==='ledger'?'簿':kind==='ticket'?'归':'仙';
  return `<g transform="rotate(-8 100 80)"><path d="M22 27H178V133H22Z" fill="#ce5246"/>
    <path d="M31 37H169V122H31Z" fill="#fff0bd" stroke="#863f31" stroke-width="3"/>
    <path d="M47 54h25M47 66h17M128 98h26M136 109h18" stroke="#df9451" stroke-width="5"/>
    <path fill="#e9b04d" d="M100 29L154 79L100 133L46 79Z"/>
    <path fill="#bc3930" d="M100 40L142 79L100 121L58 79Z" stroke-width="3"/>
    <text x="100" y="95" font-size="43" text-anchor="middle" fill="#fff2b6" stroke="none">${text}</text></g>`;
}
const clouds=`<path d="M46 91C71 74 20 59 59 36M89 79C120 61 66 46 113 17M131 79Q152 64 138 47" fill="none" stroke="#fff9e3" stroke-width="12"/>`;
export function storyArt(kind:string){
  const body=kind==='jug'?jug:kind==='lid'||kind==='bridge'?lid:
    kind==='bell'?bell:kind==='bowl'||kind==='table'?bowl:
    ['eggs','flying','steam'].includes(kind)?pan:paper(kind);
  return `<svg class="story-prop" aria-hidden="true" viewBox="0 0 200 164" fill="none" stroke="#29253e" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
    <g class="story-object">${body}</g>
    ${kind==='steam'?'<g class="story-cover">'+lid+'</g>':''}
    ${kind==='steam'||kind==='eggs'?'<g class="breakfast-cloud">'+clouds+'</g>':''}</svg>`;
}
