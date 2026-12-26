// The shaking tail of a coiled rattlesnake. The home page and the browser tab's icon both come from this one drawing.
// The rattle stands on the point 0 0, and gets narrower towards its end.
const segments = (...colors) => [92, 88, 81, 72, 61, 46].map((width, i) => `<rect x="${-width / 2}" y="${-36 - i * 32}" width="${width}" height="38" rx="17" fill="${colors[i % colors.length]}"/>`).reverse().join('');
const diamonds = (y, ...xs) => `<path d="${xs.map((x) => `M${x} ${y - 25}l30 25-30 25-30-25z`).join('')}" fill="#c9483f"/>`;
const tail = `<g opacity=".5"><g transform="rotate(-19)">${segments('#8f9ce0')}</g><g transform="rotate(19)">${segments('#8f9ce0')}</g></g>
<path d="M-31-12V126H31V-12z" fill="#ff7f6b"/>
<path d="M0 22l20 24-20 24-20-24z" fill="#c9483f"/>
${segments('#f7b538', '#ffd98a')}`;
// Waves are parts of circles around the rattle's middle: a radius, and the angles where the wave starts and ends.
const waves = (...list) => `<g fill="none" stroke-width="12" stroke-linecap="round">${list.map(([radius, from, to], i) => {
  const point = (angle) => `${Math.round(radius * Math.cos(angle * Math.PI / 180))} ${Math.round(radius * Math.sin(angle * Math.PI / 180)) - 100}`;
  return `<path d="M${point(from)}A${radius} ${radius} 0 0 1 ${point(to)}" stroke="${i % 2 ? '#8f9ce0' : '#e8edff'}"/>`;
}).join('')}</g>`;
export const logo = `<svg class="logo" viewBox="-10 -24 520 514" role="img" aria-label="The shaking tail of a coiled rattlesnake">
<g transform="translate(215 340) rotate(20) translate(0 -112)">
${tail}
${waves([140, -30, 12], [168, -8, 34], [196, -26, 8], [222, 0, 22], [140, 166, 210], [168, 146, 186], [196, 174, 208], [222, 160, 184])}</g>
<g fill="#ff7f6b" stroke="#24306b" stroke-width="10"><rect x="85" y="308" width="320" height="92" rx="46"/><rect x="30" y="390" width="430" height="96" rx="48"/></g>
${diamonds(354, 155, 245, 335)}${diamonds(438, 110, 200, 290, 380)}
</svg>`;
export const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 430">
<rect width="430" height="430" rx="94" fill="#24306b"/>
<g transform="translate(215 200) rotate(20) scale(1.25) translate(0 100)">
${tail}
${waves([128, -28, 8], [156, 0, 26], [128, 172, 208], [156, 150, 180])}</g></svg>
`;
