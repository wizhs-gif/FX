import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

// Code-native schematic art. Replace with commissioned pixel illustrations later.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'public/assets/events');
await mkdir(output, { recursive: true });
const c = { pink: '#ee76ac', pale: '#fff0f6', rose: '#ce5186', dark: '#62304e', gold: '#f5c567', mint: '#87d7bf', blue: '#93bada' };
const rect = (x, y, w, h, fill = c.pink) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const path = (d, fill = c.pink, stroke = '') => `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="4" stroke-linejoin="miter"` : ''}/>`;
const line = (points, color = c.mint, width = 5) => `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="square" stroke-linejoin="miter"/>`;
const star = (x, y, color = c.gold) => rect(x - 2, y - 7, 4, 14, color) + rect(x - 7, y - 2, 14, 4, color);
const arrow = (x, y, up = true, color = c.mint) => `<g transform="translate(${x} ${y})${up ? '' : ' rotate(180)'}">${path('M-7 26 V0 H-20 L0 -20 L20 0 H7 V26 Z', color)}</g>`;
const coinSources = Object.fromEntries(await Promise.all(['btc', 'eth', 'sol', 'doge', 'shib', 'pepe'].map(async coin => [coin, (await readFile(resolve(root, `public/assets/currency/${coin}.svg`), 'utf8')).replace(/<svg[^>]*>/, '').replace('</svg>', '')])));
const coin = (id, x, y, size = 60) => `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 96 96">${coinSources[id]}</svg>`;
const character = async name => `data:image/png;base64,${(await readFile(resolve(root, `public/assets/characters/jiurumi/kurumi-${name}.png`))).toString('base64')}`;
const calm = await character('calm');
const profit = await character('profit');
const panel = rect(30, 35, 260, 110, '#fff2f8') + rect(30, 35, 260, 8, '#e8a0bd');
const chart = line('55,118 80,105 100,113 124,86 145,97 170,65 200,76 235,51', c.mint);
const magnifier = `<circle cx="164" cy="85" r="29" fill="#e9f8ef" stroke="${c.dark}" stroke-width="7"/>${line('185,109 212,137', c.dark, 10)}`;
const scenes = [
  coin('btc', 125, 47, 80) + arrow(77, 106) + arrow(244, 106) + line('48,135 87,135 112,110', c.gold) + line('276,135 237,135 212,110', c.gold),
  rect(176, 55, 80, 77, c.blue) + rect(187, 64, 58, 12, c.pale) + [0,1,2].map(i => rect(187+i*20, 85, 12, 30, c.pale)).join('') + coin('eth', 57, 57, 70) + arrow(145, 92, false, c.rose),
  [0,1,2].map((i) => `<g transform="translate(${45+i*82} ${45+(i%2)*13})">${rect(0,0,64,44,c.pale)}${path('M10 44 V55 L24 44',c.pale)}${star(32,22,c.pink)}</g>`).join('') + coin('doge', 121, 84, 68),
  ['btc','eth','sol','doge','shib','pepe'].map((id,i) => coin(id, 35+i*44, 85+(i%2)*13, 40)).join('') + arrow(160, 49, true, c.gold) + line('45,65 115,65 135,52',c.gold) + line('275,65 205,65 185,52',c.gold),
  path('M77 95 Q160 -20 243 95 Z',c.rose) + line('160,95 160,132 174,132 174,119',c.dark) + coin('btc', 105, 102, 38) + coin('eth', 177, 102, 38) + line('32,75 45,53 57,84 69,62',c.blue) + line('250,70 263,48 275,83 287,61',c.blue),
  panel + [0,1,3,6].map((i,j) => rect(52,54+i*10,88-j*16,6,c.mint)).join('') + [0,2,5,7].map((i,j)=>rect(180+j*12,54+i*10,78-j*12,6,c.rose)).join('') + path('M152 47 L140 77 L165 90 L148 119 L168 141', 'none', c.gold),
  rect(44,55,77,70,c.blue) + rect(203,55,77,70,c.rose) + coin('eth',128,47,66) + line('105,130 130,110 151,126 175,103 200,120',c.gold) + path('M162 26 L144 60 L165 73 L148 105 L177 80 L158 63 L176 26',c.dark),
  panel + line('54,101 266,101',c.rose,2) + line('54,129 90,123 117,114 149,114 171,96 188,86 214,69 252,56',c.mint) + coin('doge', 197, 88, 50) + arrow(260, 60,true,c.gold),
  ['btc','eth','sol'].map((id,i)=>coin(id,44+i*37,50+i*15,35)).join('') + line('70,128 181,128 204,106',c.blue) + path('M228 45 L269 60 V100 Q267 128 228 144 Q189 128 187 100 V60 Z',c.blue) + rect(215,76,26,26,c.pale),
  [0,1,2,3].map(i => rect(40+i*64,58+(i%2)*36,35,35,c.blue)).join('') + line('57,75 122,111 185,75 249,111',c.dark) + coin('sol',130,48,58) + [0,1,2,3].map(i=>rect(93+i*16,126,10,12,c.rose)).join('') + path('M250 37 L277 81 H223 Z',c.gold),
  panel + line('48,118 78,69 104,117 135,60 160,123 193,53 223,111 269,57',c.rose) + path('M172 24 L132 84 H158 L144 151 L203 70 H174 L194 24 Z',c.gold),
  path('M57 81 Q97 38 190 65 Q230 77 238 110 L275 84 L270 129 L238 118 Q183 161 99 130 Q60 119 57 81 Z',c.blue) + rect(97,87,7,7,c.dark) + coin('pepe',149,77,50) + line('65,145 45,125 67,108',c.mint) + line('254,40 277,61 255,76',c.rose),
  panel + rect(78,64,26,60,c.rose) + rect(120,64,26,60,c.rose) + line('170,110 193,87 214,99 259,69',c.blue) + [0,1,2].map(i=>star(185+i*32,55+(i%2)*70,c.pale)).join(''),
  coin('btc',53,67,65) + line('134,125 165,88 204,66 251,66 251,108',c.rose) + path('M235 103 H267 L251 124 Z',c.rose) + line('145,137 173,114 208,99',c.blue,3) + star(182,47),
  path('M73 112 Q90 72 144 86 Q173 103 185 77 L180 52 L193 35 L208 39 L202 57 L213 79 Q223 114 187 132 Q136 155 73 112 Z',c.dark) + path('M201 42 L229 48 L204 52 Z',c.gold) + path('M152 25 L139 65 L165 75 L146 114 L178 78 L156 60 L172 25',c.rose) + line('39,120 70,135 91,127 116,148 142,139 171,158 218,146 273,163',c.rose),
  `<image href="${calm}" x="36" y="13" width="164" height="144" style="image-rendering:pixelated"/>` + magnifier + coin('btc',143,65,42) + star(250,54) + star(268,114,c.mint),
  panel + [0,1,2,3,4].map(i=>rect(52,54+i*15,25+i*15,8,c.mint)+rect(180,54+i*15,80-i*13,8,c.rose)).join('') + magnifier,
  `<image href="${profit}" x="21" y="15" width="164" height="144" style="image-rendering:pixelated"/>` + path('M178 51 H278 V74 L267 84 L278 94 V130 H178 V108 L189 96 L178 84 Z',c.gold) + star(228,91,c.pale) + line('246,123 266,42',c.dark,5) + rect(248,35,36,9,c.rose),
];
for (const [index, scene] of scenes.entries()) {
  const id = `e${String(index+1).padStart(2,'0')}`;
  const bg = rect(0,0,320,180,'#f8d9e8') + rect(0,140,320,40,'#eeb1ce') + [0,1,2,3,4,5,6,7].map(i=>rect(i*44,151-(i%3)*10,29,29+(i%3)*10,'#eaa2c3')).join('') + rect(12,12,296,2,'#fff1f8') + rect(12,12,2,156,'#fff1f8') + star(29,33,c.pale) + star(293,34,c.pale);
  await writeFile(resolve(output,`${id}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="576" viewBox="0 0 320 180" shape-rendering="crispEdges"><title>${id} event schematic placeholder</title>${bg}${scene}</svg>\n`);
}
console.log(`Created ${scenes.length} distinct schematic event illustrations in ${output}`);
