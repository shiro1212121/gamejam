/** 小格图标只从随包字典取形状。配置存键名，不向界面插入配置里的绘图内容。 */
const signs: Record<string,[title:string, paths:string]> = {
  'item/home-lid': ['我家的锅盖', `
    <ellipse fill="#346571" cx="32" cy="43" rx="28" ry="10"/>
    <path fill="#ec9950" d="M6 41Q10 15 32 15T58 41Q34 55 6 41Z"/>
    <path fill="#ffe19b" d="M5 38Q32 51 59 38L60 44Q32 60 4 44Z"/>
    <path fill="#984132" d="M27 21V12Q20 5 32 5T37 12V21Q32 25 27 21Z"/>
    <path stroke="#fff5d4" d="M15 33Q17 26 22 24" fill="none"/>`],
  'item/bell': ['半只铜铃', `
    <path fill="#ef5654" d="M31 19Q8 15 16 5q6-5 15 10Q43-3 48 7q3 9-17 12Z"/>
    <circle fill="#b75f2e" cx="30" cy="49" r="9"/>
    <path fill="#ffba43" d="M43 21Q22 7 15 29L9 43q-7 4-2 8h37l-7-9 6-6-9-7Z"/>
    <path fill="none" d="M11 42h23"/><path fill="none" stroke="#fff2b0" d="M21 32q0-6 6-8"/>
    <path fill="#ffce69" d="m48 28 7-3 4 10-7 3Z"/>`],
  'item/whistle': ['下班哨', `
    <path fill="none" stroke="#bc3938" stroke-width="5" d="M14 36Q3 56 19 58q10 0 9-10"/>
    <path fill="#e58b30" d="M8 29q3-14 24-13l22-8 5 14-13 8q-1 21-22 18Q5 46 8 29Z"/>
    <path fill="#ffcf64" d="M9 25Q16 12 30 13l22-6 4 11-25 11Z"/>
    <circle cx="21" cy="32" r="14" fill="#ffe088"/><circle cx="21" cy="32" r="6" fill="#633849"/>
    <path fill="#5f3849" d="m34 15 8-3 3 5-8 3Z"/>`],
  'item/slip': ['点名木牌', `
    <path fill="#ec5747" d="m22 18-3-9 6-5 8 3 6-2 3 4-6 9-6-2-4-6-1 7Z"/>
    <path fill="#ce7740" d="m11 24 10-10h22l10 10v33H11Z"/>
    <path fill="#ffe3a4" d="M12 21 22 12h17l9 9v32H12Z"/>
    <circle cx="30" cy="19" r="3" fill="#df5540"/>
    <path stroke="#ab3e33" fill="none" stroke-width="5" d="m20 36 7 7 12-15"/>`],
  'item/silk': ['歪头桃丝', `
    <path fill="none" stroke="#a5384b" stroke-width="4" d="M32 43q-2 13 12 9t12 6"/>
    <g transform="rotate(-23 31 31)">
      <rect x="18" y="7" width="25" height="48" rx="3" fill="#f1ac5c"/>
      <rect x="12" y="13" width="37" height="36" rx="9" fill="#ef7588"/>
      <path fill="#ffb0ab" d="M14 20q10 3 34 13v10Q27 36 13 31Z"/>
      <path fill="none" stroke="#fff0d6" d="M20 37l21 6M27 18l15 7"/>
      <path stroke="#863044" d="m13 37 35-15"/>
    </g>`],
  'item/cloud': ['没睡醒的云', `
    <path fill="#9bd9ec" d="M15 51C-2 48 2 26 17 25 18 5 46 3 48 25c16 0 17 25 1 26Z"/>
    <path fill="#fffef1" stroke="none" d="M15 44c-9-1-10-15 4-15C19 8 45 9 45 28c16 0 14 14 5 16Z"/>
    <path fill="none" d="M17 33q4 5 9 0m11 0q5 5 9 0"/><ellipse cx="32" cy="41" rx="2.7" ry="2.4" fill="#eb8883"/>
    <path fill="none" stroke="#435e9e" d="M48 7h10L48 17h10"/>`],
  'item/moonchip': ['月亮边角料', `
    <path fill="#ffc448" d="M34 5 25 19l7 6-6 6q8 13 31 4C46 63 9 60 6 33 5 18 18 5 34 5Z"/>
    <path fill="none" stroke="#fff4b8" stroke-width="4" d="M15 24q-5 14 10 21"/>
    <path fill="#ffec8c" d="m46 5 4 9 10 3-9 5-4 8-4-8-9-4 9-4Z"/>`],
  'item/kernel': ['桃核舍利', `
    <path fill="#b46a44" d="M31 4Q5 24 10 42q4 15 22 16 28-2 21-29Q49 17 31 4Z"/>
    <path fill="#ffbb75" d="M30 8Q6 30 17 48q8 6 15 4l-6-7 9-9-6-9 6-7Z"/>
    <path d="m42 23 3 11-6 8" fill="none" stroke="#7b403a"/>
    <circle cx="31" cy="36" r="9" fill="#ffeb95"/><circle cx="29" cy="33" r="3" fill="#fff" stroke="none"/>`],

  'item/tea': ['会续杯的茶', `
    <path d="M21 15Q14 9 24 5m11 10q-8-6 2-10" fill="none" stroke="#307371"/>
    <ellipse cx="30" cy="53" rx="24" ry="5" fill="#6bbdab"/>
    <path d="M45 29q16-9 13 2-1 10-16 10" fill="#f6efdc"/>
    <path fill="#fdf9e1" d="M9 26q3 26 20 26t20-26Z"/>
    <ellipse cx="29" cy="26" rx="20" ry="7" fill="#e8a844"/>
    <path d="M18 38q11 0 17 6-10 7-17-6Z" fill="#73cd8d" stroke-width="2"/>`],
  'item/jelly': ['月光凉粉', `
    <path fill="none" stroke-width="6" stroke="#75494d" d="M41 34 56 9"/>
    <rect x="11" y="18" width="22" height="20" rx="4" fill="#fff8d3"/>
    <path fill="#d8effa" d="m24 31 4-21 17 5-5 20Zm15 1 5-10 11 7-4 9Z"/>
    <path fill="#84bfde" d="M5 31h54Q55 50 39 51l3 6H22l3-6Q10 50 5 31Z"/>
    <path stroke="#fff3bd" stroke-width="5" d="M17 37q2 6 9 7" fill="none"/>`],
  'item/bundle': ['云朵包袱', `
    <path fill="#7eaad9" d="M30 24Q8 26 10 7q16-2 20 10Q41 3 55 9q-1 14-18 15Z"/>
    <path fill="#74a1c6" d="M28 19C13 21 5 37 5 45q2 12 25 12 26 0 29-11-1-21-24-27Z"/>
    <path d="M12 49q18-6 35-23" fill="none"/>
    <path fill="#fffbee" d="M24 49q-7-6 1-10 5-12 14-2 11 1 5 12Z"/>
    <ellipse cx="31" cy="20" rx="8" ry="6" fill="#edb14e"/>`],
  'item/courtyard': ['随身小院', `
    <path fill="none" stroke="#a55f38" stroke-width="6" d="M18 23Q18 6 31 6t14 17"/>
    <path fill="#ffdfa0" d="M9 28h46v28H9Z"/>
    <path fill="#329184" d="M4 30q11-3 14-13h28q1 7 14 13l-4 4H8Z"/>
    <path fill="#e46542" d="M24 56V40h16v16Z"/><path fill="#aedac5" d="M9 40h9v9H9Zm37 0h9v9h-9Z"/>
    <circle cx="33" cy="48" r="2" fill="#ffde62" stroke="none"/>`],

  'item/fishshoes': ['一双左脚', `
    <g transform="translate(8 -7) scale(.96)" fill="#f3984e">
      <path d="M29 18h22l-2 13 10-4-1 13-10 7H14Q8 30 29 31Z"/><path d="M13 43h35" fill="none"/>
    </g>
    <path fill="#ed6143" d="M24 27h21l-2 14 11-5-1 13-10 7H6Q4 37 24 40Z"/>
    <path fill="#ffeac0" d="M6 50h36l2 7H6Zm22-2 7-7v9Z"/>
    <circle cx="15" cy="45" r="2.5" stroke="none" fill="#2c2443"/>`],
  'item/leave': ['影子的假条', `
    <g transform="rotate(12 32 32)">
      <path fill="#71688f" d="M17 10h37v48H17z"/><path fill="#ffedbe" d="M10 6h38v47H10Z"/>
      <path fill="#3e355b" d="M17 37q0-7 8-10-11-12 2-14 12 3 2 14 8 2 9 10Z"/>
      <path d="M17 44h9"/><rect x="33" y="33" width="16" height="16" rx="2" fill="#d94636"/>
      <path stroke="#fff4d0" d="m37 41 3 3 5-7" fill="none"/>
    </g>`],
  'item/noodles': ['追面长筷', `
    <path fill="none" stroke="#6e3f36" stroke-width="5" d="M48 6 10 46M58 14 14 51"/>
    <path fill="none" stroke="#f06945" stroke-width="6" d="M49 6 37 18M58 14 44 26"/>
    <path fill="none" stroke-width="9" d="M20 34q0-9 7-6 8 4-3 15-4 8 7 10 14 2 14-10"/>
    <path fill="none" stroke="#ffc945" stroke-width="4" d="M20 34q0-9 7-6 8 4-3 15-4 8 7 10 14 2 14-10"/>`],
  'item/rabbit': ['值夜兔印', `
    <path fill="#fff9ea" d="M20 36q-5-7 1-14Q10 5 21 4q8-1 10 14h3Q38 1 46 5q6 4-4 17 8 6 2 14Z"/>
    <path stroke="#f19283" d="m21 9 4 8m18-8-4 8"/><path d="M27 27v1m10-1v1"/>
    <rect fill="#eda646" x="12" y="35" width="40" height="15" rx="4"/>
    <rect fill="#d94442" x="8" y="47" width="48" height="10" rx="3"/>
    <path stroke="#ffedca" d="M21 51h21"/>`],

  'item/lid': ['不服锅盖', `
    <g transform="rotate(-22 32 32)">
      <rect fill="#e86848" x="23" y="9" width="18" height="16" rx="6"/>
      <path fill="#92b1c4" d="M8 41a24 22 0 0 1 48 0Z"/>
      <path stroke="#fffaea" stroke-width="4" d="M15 36q3-8 9-8" fill="none"/>
      <path fill="#cbdce2" d="M6 39h52v8H6Z"/>
      <path fill="none" d="m35 30 5 5 4-5m-4 5v2"/>
    </g>
    <path d="m43 12 4-7m2 14 8-4" stroke="#dc673e" fill="none"/>`],
  'item/quilt': ['记仇棉被', `
    <path fill="#f08682" d="M8 20q0-7 8-7h33q8 0 8 8v23q0 9-9 9H15q-7 0-7-7Z"/>
    <path fill="#ffe9ca" d="m9 36 38-1q7-1 10-7v18l-47 1Z"/>
    <path fill="#e46465" d="M9 48q-11-16 4-32 4-3 12-2v22Q8 32 9 48Z"/>
    <path fill="#83bba2" d="M30 14h9v38h-9Z"/>
    <path fill="none" stroke="#ab4145" d="m45 25 6-4m-6 0 6 4M14 28l4-5"/>`],
  'item/pickle': ['会打雷的菜坛', `
    <path fill="#775275" d="M17 20h31l-3 7q16 9 3 29H16Q2 38 20 27Z"/>
    <path fill="#e95545" d="M14 15 45 12l6 9-9 6-9-4-8 6-13-6Z"/>
    <path fill="#fff2b8" d="m32 32 10 8-10 10-10-10Z"/>
    <path fill="#ffd34e" d="M47 4h13l-7 9h6L44 26l4-10h-8Z"/>`],
  'item/clockboot': ['误时钟履', `
    <path fill="#ea7148" d="M9 11h24v25q18-9 23 3 4 8-5 14H9q6-23 0-42Z"/>
    <path fill="#fff4c6" d="M8 46q32 4 48-3l-3 10q-12 5-45 3Z"/>
    <circle fill="#ffcd53" cx="36" cy="22" r="17"/><circle fill="#fff4cf" cx="36" cy="22" r="12" stroke-width="2"/>
    <path d="M36 14v8h7" fill="none"/>`],
  'item/net': ['捞星漏勺', `
    <path fill="#be664a" d="M39 27 51 6q4-6 9 1l-15 26Z"/>
    <path fill="#6fc2eb" d="M5 34q0 17 16 23 26 7 32-24Z"/>
    <path fill="none" stroke="#335681" stroke-width="2.5" d="m12 39 14 18m-1-17 14 14m0-17 7 10m-22-5-9 8m24-10L24 56m25-18L37 53"/>
    <ellipse fill="#f5b062" cx="29" cy="32" rx="25" ry="12"/>
    <ellipse fill="#5ca6d0" cx="29" cy="32" rx="20" ry="8" stroke-width="2"/>
    <path fill="#ffdf58" d="m27 4 5 10 12 2-9 8 2 11-10-5-10 5 2-11-8-8 11-2Z"/>
    <path d="M24 19v2m6-2v2" fill="none"/>`],
  'item/egg': ['蛋壳铺盖', `
    <path fill="#e56d57" d="M11 27Q3 31 9 51q2 8 22 7 21 1 24-7 4-19-2-22Z"/>
    <path fill="#fff3ce" d="M12 37C6 29 20 5 32 5s27 26 20 32Z"/>
    <circle fill="#ffc656" cx="32" cy="26" r="13"/>
    <path fill="#fff6dc" d="m11 22 11 12 8-8 9 9 12-12 1 21-37 2Z"/>
    <path fill="#71d5c0" d="M8 34q26 8 48 0l-1 13q-20 7-47 0Z"/>
    <path fill="none" stroke="#fff3ce" stroke-width="2.7" d="m17 41 6 3m16 0 6-3"/>
    <path fill="#ffaf47" d="m32 37 6 6-6 6-6-6Z"/>`],
  'item/peach-biscuit': ['桃花饼', `
    <path fill="#d57839" d="M6 29h52v10C58 62 6 62 6 39Z"/>
    <path fill="none" stroke="#ffb462" d="M15 41v5m9-2v6m16-6v6m9-9v5"/>
    <ellipse cx="32" cy="28" rx="26" ry="20" fill="#ffcb73"/>
    <ellipse cx="32" cy="28" rx="20" ry="15" fill="#ffedb5" stroke="#de803b" stroke-width="2.5"/>
    <path fill="#fa818a" stroke="#a74042" stroke-width="2" d="M26 24c-5-10 16-10 12 0 13-4 13 11 2 9 3 10-8 10-8 2-4 9-14 5-9-3-11 0-9-13 3-8Z"/>
    <circle fill="#ffe088" cx="32" cy="28" r="3" stroke="none"/>`],
  'item/cloud-brew': ['醒神茶', `
    <path fill="#a2dfc1" d="M21 51h22l-3 7H24Z"/>
    <path fill="#fffbe1" d="M6 26q5 30 26 28 21 2 26-28Z"/>
    <ellipse fill="#5db2a0" cx="32" cy="26" rx="26" ry="9"/>
    <ellipse fill="#eeb045" cx="32" cy="28" rx="19" ry="5" stroke-width="2"/>
    <path fill="#61b975" d="M31 28Q17 32 16 16q13-2 15 12ZM32 28Q30 7 49 6q1 19-17 22Z"/>
    <path fill="none" stroke="#26776e" stroke-width="4" d="M15 39q9 10 17 1 8 10 17-1"/>
    <path fill="none" stroke="#fff6ac" stroke-width="2.4" d="m36 23 8-11"/>`],
  'item/crescent-puff': ['月牙酥', `
    <path fill="#d77d35" d="M6 32h13q5 15 35 5l3 6C43 69 6 61 6 32Z"/>
    <path fill="#ffca55" d="M31 6C-1 7-5 48 28 51q21 3 29-16Q21 45 31 6Z"/>
    <path d="M13 32q-4-11 8-16m3 27 3 1" fill="none" stroke="#fffbce" stroke-width="4"/>
    <path fill="none" stroke="#a35328" stroke-width="3" d="m21 23 5-3m-4 13 6-5m3 12 4-7m6 10 1-6"/>
    <path fill="#fffac9" d="m47 7 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" stroke-width="2.8"/>`],
  'item/kernel-cake': ['桃核糕', `
    <path fill="#50ac7b" d="M3 43Q22 24 58 37L48 55Q21 66 3 43Z"/>
    <path fill="#da7a59" d="M11 24h42v18Q35 55 11 42Z"/>
    <path fill="#ffeab5" d="M11 32q21 12 42 0v7q-21 12-42 0Z" stroke-width="2"/>
    <path fill="#ffa997" d="M11 24C12 8 51 9 53 24q-18 14-42 0Z"/>
    <path fill="#a75a38" d="M22 19Q21 13 31 5q15 9 10 15-8 7-19-1Z"/>
    <path fill="none" stroke="#ffca79" stroke-width="3" d="M31 12q-4 5-1 6"/>
    <path fill="#ffdc93" d="m54 5 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" stroke-width="2"/>`],
  'item/lotus': ['打死结的藕丝', `
    <path fill="#df9957" d="M9 31C7 17 34-1 50 10S62 46 38 54L21 54Z"/>
    <circle fill="#ffdf9c" cx="24" cy="35" r="20"/>
    <g fill="#a55d42" stroke="none"><ellipse cx="24" cy="24" rx="3" ry="5"/><ellipse cx="24" cy="46" rx="3" ry="5"/><circle cx="14" cy="30" r="3.6"/><circle cx="34" cy="30" r="3.6"/><circle cx="14" cy="40" r="3.6"/><circle cx="34" cy="40" r="3.6"/><circle cx="24" cy="35" r="2.8"/></g>
    <path fill="none" stroke="#c3454b" stroke-width="4" d="M39 14q21-4 15 8t-9-1q-5-13 11-5l-11 8 14 9"/>`],
  'item/shower': ['不肯落地的雨', `
    <path fill="#90d9f4" d="M8 39Q8 29 31 6q22 21 22 33 0 19-23 19T8 39Z"/>
    <path fill="#fff9da" d="M17 29q4-8 10-11-3 10-10 11Z" stroke="none"/>
    <path fill="none" d="M21 37v4m18-4v4m-13 7q4-4 9 0"/>
    <path fill="#f28986" d="m24 11 8-3q14-10 25 6l-7 3-4-4-6 4-5-5-6 3Z"/>
    <path fill="none" d="M41 8l-4 13q0 6 4 4"/>`],
  'item/mirror': ['照反的月亮', `
    <path fill="#fa9f42" d="m21 36 7 6L13 59q-8 3-8-6Z"/>
    <circle fill="#ffce65" cx="36" cy="26" r="22"/>
    <circle fill="#83a7d0" cx="36" cy="26" r="17"/>
    <path fill="#fff6a9" d="M40 13q-7 13 8 17-15 14-22-1-4-13 14-16Z" stroke-width="2"/>
    <path fill="#fff9db" d="m46 8 4 5 8 2-6 5v7l-6-5-7 2 2-8-4-5Z" stroke-width="2"/>`],
};

export const itemSigns=Object.entries(signs).map(([key,[title]])=>({key,title}));
export const isItemSign=(id:string)=>Object.hasOwn(signs,id);
export function itemSign(id:string,editor=false) {
  if(!isItemSign(id))return '';
  return `<svg class="${editor?'ed-art-mini':'emblem'}" viewBox="0 0 64 64" aria-hidden="true" fill="#ffce6a"
    stroke="#30283e" stroke-linejoin="round" stroke-linecap="round" stroke-width="3.4">${signs[id][1]}</svg>`;
}
