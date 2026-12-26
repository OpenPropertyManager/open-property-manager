import { mkdirSync } from "node:fs";
import sharp from "sharp";

/**
 * Draws the pictures in the sample data: node scripts/sample-pictures.mjs
 * Drawn here, so nobody's home or photo is used and there is no licence to check.
 */
const W = 1200, H = 900;
const defs = `<defs>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0.35 0 0 0 -0.08"/></filter>
  <filter id="wall" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.03" numOctaves="4" seed="9"/><feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.2  0 0 0 0 0.15  0.3 0 0 0 -0.09"/></filter>
  <filter id="wood" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.09" numOctaves="4" seed="3"/><feColorMatrix values="0 0 0 0 0.22  0 0 0 0 0.12  0 0 0 0 0.05  1.1 0 0 0 -0.36"/></filter>
  <filter id="stain" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.009" numOctaves="4" seed="21" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="150"/><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="14"/></filter><filter id="soft2"><feGaussianBlur stdDeviation="5"/></filter>
  <linearGradient id="chrome" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f4f7f9"/><stop offset=".3" stop-color="#aeb8bf"/><stop offset=".48" stop-color="#5f6b73"/><stop offset=".6" stop-color="#c9d1d6"/><stop offset="1" stop-color="#7f8a91"/></linearGradient>
  <linearGradient id="chromeV" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#6d7880"/><stop offset=".25" stop-color="#f2f5f7"/><stop offset=".55" stop-color="#9aa5ac"/><stop offset=".8" stop-color="#dfe5e8"/><stop offset="1" stop-color="#5d686f"/></linearGradient>
  <radialGradient id="flash" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient>
</defs>`;
const finish = `<rect width="${W}" height="${H}" fill="url(#flash)"/><rect width="${W}" height="${H}" filter="url(#grain)" opacity=".55"/>`;

const tiles = (w, h, a, b, grout, ox = 0, oy = 0) => {
  let s = `<rect width="${W}" height="${H}" fill="${grout}"/>`;
  for (let y = oy, r = 0; y < H; y += h, r++) for (let x = ox - w; x < W; x += w) { const t = ((x * 7 + y * 13) % 5 + 5) % 5; s += `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="4" fill="${t > 2 ? a : b}"/><path d="M${x + 8} ${y + 9}h${w - 16}" stroke="#fff" stroke-opacity=".6" stroke-width="3"/>`; }
  return s;
};

const pictures = {
  // One cracked wall tile behind a door.
  tile: `${tiles(300, 300, "#dfe6e6", "#d6dfe0", "#a5a9a6", 60, -60)}
    <g fill="none" stroke-linejoin="round"><path d="M462 244 L520 330 L508 396 L590 470 L640 476" stroke="#f8fbfb" stroke-width="9" transform="translate(4 4)"/><path d="M462 244 L520 330 L508 396 L590 470 L640 476 M508 396 L440 442 L372 448 M590 470 L574 530" stroke="#4a4f50" stroke-width="5"/></g>
    <path d="M508 396 L540 424 L522 446 L496 420Z" fill="#8c8478"/><path d="M508 396 L540 424 L522 446 L496 420Z" fill="none" stroke="#3f4344" stroke-width="3"/>
    <g><rect x="905" width="300" height="${H}" fill="#e9e5dc"/><rect x="905" width="26" height="${H}" fill="#b9b3a6"/><rect x="878" width="30" height="${H}" fill="#000" opacity=".28" filter="url(#soft)"/><rect x="960" y="120" width="200" height="300" fill="none" stroke="#cbc5b8" stroke-width="7"/><rect x="960" y="500" width="200" height="330" fill="none" stroke="#cbc5b8" stroke-width="7"/><rect x="918" y="430" width="80" height="22" rx="11" fill="url(#chrome)"/></g>`,

  // A scratch in a wooden floor, with light from a window.
  floor: `<rect width="${W}" height="${H}" fill="#b98a57"/>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="0" y="${i * 135}" width="${W}" height="133" fill="${["#bd8e5b", "#b18250", "#c39766", "#b5864f"][i % 4]}"/><path d="M0 ${i * 135 + 133}h${W}" stroke="#5f3f20" stroke-width="4"/><path d="M${(i * 437) % 1100 + 60} ${i * 135}v133" stroke="#5f3f20" stroke-width="4"/>`).join("")}
    <rect width="${W}" height="${H}" filter="url(#wood)"/>
    <path d="M560 -20 L980 -20 L700 920 L180 920Z M1010 -20 L1240 -20 L1160 920 L770 920Z" fill="#fff3d6" opacity=".3" filter="url(#soft)"/>
    <path d="M330 610 C470 540 640 520 860 390" stroke="#e8cfa6" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M330 613 C470 543 640 523 860 394" stroke="#6b4522" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M420 612 C520 570 610 556 700 520" stroke="#dcbc8c" stroke-width="5" fill="none"/>`,

  // A dripping basin tap.
  tap: `${tiles(200, 100, "#e4ebec", "#dce5e6", "#b9c0c0")}
    <path d="M-20 640 H1220 V920 H-20Z" fill="#f4f6f6"/><path d="M-20 640 H1220" stroke="#fff" stroke-width="10"/><ellipse cx="640" cy="800" rx="440" ry="116" fill="#cfd8da"/><ellipse cx="640" cy="812" rx="414" ry="98" fill="#e7edee"/><ellipse cx="640" cy="842" rx="46" ry="16" fill="#59646a"/><ellipse cx="640" cy="839" rx="36" ry="11" fill="#22292d"/>
    <ellipse cx="410" cy="668" rx="100" ry="20" fill="#000" opacity=".28" filter="url(#soft2)"/>
    <rect x="362" y="380" width="92" height="288" rx="16" fill="url(#chromeV)"/><ellipse cx="408" cy="666" rx="64" ry="16" fill="url(#chrome)"/>
    <path d="M400 446 H640 Q700 446 700 506 V546 H640 V520 Q640 506 624 506 H400Z" fill="url(#chrome)"/><ellipse cx="670" cy="546" rx="30" ry="8" fill="#4d575d"/>
    <rect x="374" y="340" width="68" height="44" rx="10" fill="url(#chromeV)"/><path d="M398 352 L556 288 Q576 284 578 300 Q578 312 564 317 L412 374Z" fill="url(#chrome)"/>
    <path d="M670 566 C684 594 692 606 692 620 A22 22 0 0 1 648 620 C648 606 656 594 670 566Z" fill="#a9ccda" stroke="#5f8ea3" stroke-width="2"/><ellipse cx="662" cy="616" rx="5" ry="10" fill="#fff" opacity=".9"/>
    <path d="M670 700 v24" stroke="#a9ccda" stroke-width="9" stroke-linecap="round"/><ellipse cx="670" cy="788" rx="60" ry="14" fill="none" stroke="#9fb6be" stroke-width="4"/><ellipse cx="670" cy="788" rx="28" ry="7" fill="none" stroke="#8aa5ae" stroke-width="4"/>
    <path d="M452 660 q14 -28 34 -6" stroke="#c9b58d" stroke-width="9" fill="none" opacity=".7"/>`,

  // The display of a boiler with a fault code.
  boiler: `<rect width="${W}" height="${H}" fill="#cfc9be"/><rect width="${W}" height="${H}" filter="url(#wall)"/>
    <rect x="232" y="-40" width="760" height="800" rx="26" fill="#000" opacity=".4" filter="url(#soft)"/><rect x="220" y="-60" width="760" height="800" rx="26" fill="#f1f2f1"/><rect x="220" y="430" width="760" height="4" fill="#c4c8c8"/>
    <rect x="290" y="480" width="620" height="200" rx="18" fill="#2a3036"/><rect x="330" y="508" width="300" height="144" rx="8" fill="#a9bf9d"/><rect x="330" y="508" width="300" height="22" rx="8" fill="#000" opacity=".12"/>
    <g fill="#1d2b1c"><path d="M364 548h62v12h-48v24h40v12h-40v24h48v12h-62z"/><path d="M446 548h14v84h-14z M446 548h54v12h-54z M486 548h14v84h-14z M446 620h54v12h-54z"/><path d="M524 548h54v12h-54z M524 548h14v48h-14z M564 548h14v84h-14z M524 584h54v12h-54z M524 620h54v12h-54z"/></g><circle cx="606" cy="630" r="8" fill="#1d2b1c"/>
    <circle cx="694" cy="544" r="15" fill="#ff4a34"/><circle cx="694" cy="544" r="32" fill="#ff4a34" opacity=".35" filter="url(#soft2)"/><circle cx="694" cy="616" r="15" fill="#3f4a50"/>
    ${[770, 850].map((x) => `<circle cx="${x}" cy="580" r="33" fill="#434c54"/><circle cx="${x}" cy="576" r="29" fill="#59636c"/>`).join("")}<path d="M756 580h28M836 580h28M850 566v28" stroke="#e8edf0" stroke-width="6"/>
    ${[330, 450, 700, 830].map((x, i) => `<rect x="${x}" y="738" width="${i % 2 ? 36 : 28}" height="200" fill="${i === 2 ? "#d9b13b" : "#c07a4a"}"/><rect x="${x + 6}" y="738" width="7" height="200" fill="#fff" opacity=".4"/><rect x="${x - 6}" y="746" width="${i % 2 ? 48 : 40}" height="28" rx="4" fill="url(#chrome)"/>`).join("")}`,

  // A damp stain in a bathroom ceiling, and the same corner when it was repaired.
  ceiling: `<path d="M0 0H1200V640L720 470L0 600Z" fill="#e6e3dc"/><path d="M0 600L720 470V900H0Z" fill="#c9d3d4"/><path d="M720 470L1200 640V900H720Z" fill="#b4c0c2"/>
    <rect width="${W}" height="${H}" filter="url(#wall)" opacity=".6"/><path d="M0 600L720 470L1200 640" stroke="#fbfaf6" stroke-width="13" fill="none"/><path d="M720 470V900" stroke="#94a2a4" stroke-width="5"/>
    <g filter="url(#stain)"><ellipse cx="640" cy="280" rx="270" ry="140" fill="#8c6234" opacity=".62"/><ellipse cx="640" cy="280" rx="238" ry="116" fill="#d3bd97"/><ellipse cx="670" cy="295" rx="140" ry="66" fill="#94703f" opacity=".55"/></g>
    <g fill="none" stroke="#6b5231" stroke-width="3"><path d="M560 250 l46 24 l28 -9 l60 40 M634 265 l22 -40"/></g><path d="M694 305 q36 -7 46 26 l-32 17z" fill="#f1ede3" stroke="#7c6440" stroke-width="3"/>
    <g fill="#46402f" opacity=".6">${[...Array(40)].map((_, i) => `<circle cx="${500 + ((i * 97) % 300)}" cy="${330 + ((i * 53) % 90)}" r="${2 + (i % 4)}"/>`).join("")}</g>`,
  "ceiling-done": `<path d="M0 0H1200V640L720 470L0 600Z" fill="#f3f2ee"/><path d="M0 600L720 470V900H0Z" fill="#d2dcdd"/><path d="M720 470L1200 640V900H720Z" fill="#bdc9cb"/>
    <rect width="${W}" height="${H}" filter="url(#wall)" opacity=".3"/><path d="M0 600L720 470L1200 640" stroke="#fff" stroke-width="13" fill="none"/><path d="M720 470V900" stroke="#9dabad" stroke-width="5"/>
    <g transform="translate(620 260)"><ellipse cx="8" cy="12" rx="116" ry="46" fill="#000" opacity=".2" filter="url(#soft2)"/><ellipse rx="112" ry="44" fill="#fdfdfb"/><ellipse rx="86" ry="32" fill="#e3e6e5"/>${[-50, -25, 0, 25, 50].map((x) => `<path d="M${x} -${28 - Math.abs(x) / 4}V${28 - Math.abs(x) / 4}" stroke="#98a2a3" stroke-width="7"/>`).join("")}</g>`,

  // A fuse box with one breaker that dropped.
  fuses: `<rect width="${W}" height="${H}" fill="#c8c3b7"/><rect width="${W}" height="${H}" filter="url(#wall)"/>
    <path d="M330 -10V120M390 -10V120M800 -10V120" stroke="#e8e6df" stroke-width="28"/><path d="M340 -10V120M400 -10V120M810 -10V120" stroke="#a7a398" stroke-width="5"/>
    <rect x="142" y="122" width="936" height="640" rx="20" fill="#000" opacity=".4" filter="url(#soft)"/><rect x="130" y="110" width="936" height="640" rx="20" fill="#eceeed"/><rect x="172" y="230" width="852" height="330" rx="8" fill="#2f353a"/><rect x="172" y="376" width="852" height="24" fill="#8f989c"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const x = 186 + i * 104, wide = i === 0, off = i === 5; return `<rect x="${x}" y="250" width="98" height="290" rx="5" fill="#f7f8f7"/><rect x="${x}" y="250" width="98" height="24" fill="${wide ? "#2c62b8" : "#dfe3e2"}"/><rect x="${x + 27}" y="330" width="44" height="126" rx="5" fill="#cdd3d2"/><rect x="${x + 31}" y="${off ? 396 : 336}" width="36" height="56" rx="5" fill="${wide ? "#2c62b8" : off ? "#c8322b" : "#1f262b"}"/><rect x="${x + 31}" y="${off ? 396 : 336}" width="36" height="9" fill="#fff" opacity=".35"/><text x="${x + 49}" y="312" font-family="Helvetica,Arial" font-size="22" font-weight="700" text-anchor="middle" fill="#39434a">${wide ? "30mA" : "B16"}</text>${wide ? `<rect x="${x + 35}" y="478" width="28" height="28" rx="4" fill="#efc22f"/>` : ""}`; }).join("")}
    ${["", "1", "2", "3", "4", "5", "6", "7"].map((l, i) => l && `<rect x="${200 + i * 104}" y="586" width="72" height="42" fill="#fffdf4"/><text x="${236 + i * 104}" y="616" font-family="Helvetica,Arial" font-size="26" text-anchor="middle" fill="#2b3a67">${l}</text>`).join("")}`,

  // A front door that hangs too low, next to its strike plate.
  door: `<rect width="${W}" height="${H}" fill="#24463f"/><rect width="${W}" height="${H}" filter="url(#wood)" opacity=".35"/>
    <rect x="700" width="500" height="${H}" fill="#e7e2d6"/><rect x="700" width="500" height="${H}" filter="url(#wall)" opacity=".7"/><rect x="660" width="60" height="${H}" fill="#000" opacity=".5" filter="url(#soft2)"/><path d="M668 0 L692 0 L676 900 L646 900Z" fill="#0d1513"/>
    <rect x="636" y="0" width="22" height="${H}" fill="#17332d"/><rect x="632" y="250" width="30" height="430" rx="4" fill="url(#chromeV)"/><rect x="640" y="330" width="34" height="46" rx="3" fill="url(#chrome)"/><rect x="640" y="510" width="60" height="50" rx="3" fill="url(#chrome)"/>
    <rect x="712" y="210" width="96" height="430" rx="6" fill="url(#chromeV)"/><rect x="734" y="286" width="50" height="66" fill="#15191b"/><rect x="734" y="452" width="50" height="70" fill="#15191b"/><path d="M728 528 l64 10 M726 540 l58 8 M730 552 l44 5" stroke="#4d565b" stroke-width="4"/>
    <rect x="430" y="250" width="120" height="420" rx="16" fill="url(#chromeV)"/><rect x="250" y="330" width="250" height="42" rx="21" fill="url(#chrome)"/><circle cx="490" cy="350" r="34" fill="url(#chrome)"/><circle cx="490" cy="536" r="38" fill="url(#chrome)"/><circle cx="490" cy="528" r="13" fill="#2b3236"/><path d="M485 528h10l5 34h-20z" fill="#2b3236"/>`,
};

/** The floor plan someone would get from the seller: walls, doors, furniture and sizes. Same rooms as the drawing in the app. */
const wall = "#1f2937";
const plan = (t) => `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1130" viewBox="0 0 1500 1130" font-family="Helvetica,Arial" fill="none">
  <rect width="1500" height="1130" fill="#fff"/>
  <g transform="translate(130 110)">
    <rect width="1240" height="860" fill="#fbfaf7"/><rect x="920" y="306" width="320" height="554" fill="#e8f0f3"/><rect x="700" width="540" height="306" fill="#f4efe6"/>
    <g stroke="#9aa5b1" stroke-width="3">
      <rect x="60" y="120" width="110" height="260" rx="14"/><rect x="60" y="120" width="34" height="260" rx="10"/><rect x="230" y="190" width="120" height="110" rx="6"/><rect x="430" y="60" width="180" height="110" rx="6"/>${[450, 540].map((x) => `<rect x="${x}" y="22" width="50" height="32" rx="6"/><rect x="${x}" y="176" width="50" height="32" rx="6"/>`).join("")}
      <rect x="712" y="12" width="516" height="70"/><rect x="1158" y="82" width="70" height="212"/><circle cx="1010" cy="34" r="12"/><circle cx="1050" cy="34" r="12"/><circle cx="1010" cy="62" r="12"/><circle cx="1050" cy="62" r="12"/><rect x="780" y="22" width="96" height="48" rx="8"/><circle cx="828" cy="46" r="5"/>
      <rect x="60" y="560" width="250" height="230" rx="8"/><rect x="66" y="572" width="60" height="96" rx="10"/><rect x="66" y="682" width="60" height="96" rx="10"/><path d="M150 560v230"/><rect x="560" y="492" width="126" height="350"/><path d="M560 492l126 350M686 492l-126 350"/>
      <rect x="1080" y="320" width="148" height="300" rx="10"/><rect x="1096" y="336" width="116" height="268" rx="40"/><rect x="938" y="700" width="70" height="110" rx="8"/><ellipse cx="1172" cy="760" rx="34" ry="44"/><rect x="1206" y="712" width="24" height="96" rx="4"/><ellipse cx="973" cy="755" rx="22" ry="34"/>
      <rect x="712" y="318" width="90" height="70"/><path d="M712 318l90 70M802 318l-90 70"/>
    </g>
    <g stroke="${wall}" stroke-width="20" stroke-linecap="square"><path d="M0 0H1240V860H0Z"/></g>
    <g stroke="${wall}" stroke-width="12"><path d="M700 0V306H1240M700 306V860M920 306V860M0 470H700"/></g>
    <g stroke="#fff" stroke-width="22"><path d="M140 0H420M900 0H1090M0 580V760M760 860H860M1240 420V520"/></g>
    <g stroke="${wall}" stroke-width="3"><path d="M140 -9H420V9H140ZM140 0H420M900 -9H1090V9H900ZM900 0H1090M-9 580V760H9V580ZM0 580V760M1231 420V520H1249V420ZM1240 420V520"/></g>
    <g stroke="#fff" stroke-width="14"><path d="M700 340V430M700 500V590M920 480V570M740 306H830"/></g>
    <g stroke="${wall}" stroke-width="3"><path d="M700 430H610A90 90 0 0 1 700 340M700 500H610A90 90 0 0 0 700 590M920 570H830A90 90 0 0 1 920 480M740 306V216A90 90 0 0 1 830 306M760 860V760A100 100 0 0 1 860 860"/></g>
    <g fill="${wall}" stroke="none" text-anchor="middle"><g font-size="30" font-weight="700"><text x="400" y="330">${t.living}</text><text x="930" y="190">${t.kitchen}</text><text x="810" y="650" font-size="23">${t.hallway}</text><text x="1040" y="660">${t.bathroom}</text><text x="430" y="650">${t.bedroom}</text></g>
    <g font-size="24" fill="#4b5563"><text x="400" y="364">5.60 × 3.80 m</text><text x="930" y="222">4.30 × 2.40 m</text><text x="810" y="680" font-size="20">1.70 × 4.40 m</text><text x="1040" y="690" font-size="20">2.50 × 4.40 m</text><text x="430" y="684">5.60 × 3.10 m</text></g></g>
  </g>
  <g stroke="#6b7280" stroke-width="2"><path d="M130 60H1370M130 48V72M1370 48V72M830 48V72M60 110V970M48 110H72M48 970H72M48 580H72"/></g>
  <g fill="#4b5563" font-size="22" text-anchor="middle"><text x="480" y="50">5.60 m</text><text x="1100" y="50">4.30 m</text><text transform="translate(50 345) rotate(-90)">3.80 m</text><text transform="translate(50 775) rotate(-90)">3.10 m</text></g>
  <g transform="translate(130 1036)" fill="${wall}"><text font-size="30" font-weight="700">Lindengracht 42B</text><text y="36" font-size="22" fill="#4b5563">68 m²  ·  ${t.note}</text></g>
  <g transform="translate(1310 1040)" stroke="${wall}" stroke-width="3"><circle r="40"/><path d="M0 -32L12 14L0 6L-12 14Z" fill="${wall}"/><text y="-48" text-anchor="middle" font-size="22" font-weight="700" fill="${wall}" stroke="none">N</text></g>
</svg>`;

mkdirSync("public/samples", { recursive: true });
for (const [name, body] of Object.entries(pictures))
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${body}${finish}</svg>`)).resize(960).flatten().jpeg({ quality: 76 }).toFile(`public/samples/${name}.jpg`);
const plans = {
  en: { living: "LIVING ROOM", kitchen: "KITCHEN", hallway: "HALLWAY", bathroom: "BATHROOM", bedroom: "BEDROOM", note: "scale 1:50  ·  sizes are approximate" },
  nl: { living: "WOONKAMER", kitchen: "KEUKEN", hallway: "GANG", bathroom: "BADKAMER", bedroom: "SLAAPKAMER", note: "schaal 1:50  ·  maten bij benadering" },
};
for (const [lang, t] of Object.entries(plans)) await sharp(Buffer.from(plan(t))).flatten({ background: "#fff" }).png({ palette: true, colours: 32 }).toFile(`public/samples/plan-${lang}.png`);
