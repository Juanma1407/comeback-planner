/* Futuristic body map: front and back silhouettes with tappable muscles. */
(function(){
const A=window.APP;
/* shapes are drawn for the left half (x<110) and mirrored */
const BODY='M110 8C97 8 92 19 93 31C94 42 98 49 101 53L100 66C92 74 80 76 68 80C52 84 45 98 45 116C43 134 41 146 38 160C34 176 28 196 25 214L22 232C17 240 17 254 24 260C31 264 36 256 37 246L40 234C47 216 55 196 58 178C62 164 65 150 68 134C71 150 75 166 77 184C78 196 75 208 71 222C66 242 65 268 69 292C72 310 75 322 75 334C71 350 69 366 73 386C76 402 79 416 80 428L72 442C70 449 78 452 92 450C98 448 98 440 96 432C98 414 101 392 100 370C100 356 98 344 99 332C101 314 105 290 107 268L110 240';
const FRONT={neck:['M101 54L110 58L110 74L106 76L100 66Z'],
 traps:['M99 68L106 77L84 79L70 82C80 77 92 74 99 68Z'],
 shoulders:['M70 83C57 84 49 93 48 106C47 115 48 122 51 126C58 116 64 106 77 97C82 92 83 87 82 83Z'],
 chest:['M108 82L86 83C83 92 76 100 68 108C70 122 79 131 92 132C101 132 107 129 108 125Z'],
 biceps:['M50 128C56 118 62 112 67 111C68 126 66 146 59 162C54 168 47 166 45 160C45 148 47 138 50 128Z'],
 forearms:['M43 168C49 172 55 171 58 168C57 184 49 204 40 228L29 226C31 208 36 188 43 168Z'],
 abs:['M108 135L93 136C91 160 92 192 98 214L108 224Z','M89 136C82 134 76 130 72 126C74 148 80 166 81 186C82 196 82 204 83 208L94 214C88 190 87 162 89 136Z'],
 quads:['M81 214C74 232 69 252 71 278C73 298 78 314 83 324L94 322C100 304 104 280 105 256L106 236C98 228 89 220 81 214Z'],
 calves:['M76 340C73 354 73 370 78 392L84 418L90 418C95 396 98 372 96 352L93 338C87 344 81 344 76 340Z']};
const BACK={neck:['M101 52L109 52L109 66L100 65Z'],
 traps:['M109 68L98 68C90 76 78 79 70 82L90 93L109 132Z'],
 shoulders:['M68 83C56 85 49 93 48 106C47 115 48 122 51 126C58 116 66 107 80 98L86 92Z'],
 triceps:['M50 129C56 119 62 112 67 111C69 128 66 146 60 162C54 166 48 165 45 160C45 148 47 138 50 128Z'],
 forearms:FRONT.forearms,
 back:['M87 95L70 107C69 122 72 140 77 158C82 170 90 178 100 184L107 137Z'],
 lowerback:['M108 140L101 185C92 182 84 174 79 166C80 182 82 192 80 204C90 200 100 202 108 208Z'],
 glutes:['M108 212C98 204 86 204 79 210C73 222 69 238 71 250C80 262 98 262 108 252Z'],
 hamstrings:['M72 256C68 272 69 296 76 322L84 326L91 322L96 326C102 308 106 282 107 260C96 268 82 266 72 256Z'],
 calves:['M75 338C70 352 71 368 78 386C82 396 84 408 84 420L91 420C93 404 99 386 100 370C100 354 98 342 94 336C88 342 80 343 75 338Z']};

A.bodySVG=(side,level,selected)=>{const map=side==='back'?BACK:FRONT,mirror=p=>`${p}<g transform="translate(220 0) scale(-1 1)">${p}</g>`;
  const muscles=Object.entries(map).map(([k,paths])=>`<g class="muscle l${level(k)}${selected===k?' sel':''}" data-a="muscle" data-m="${k}" role="button" tabindex="0" aria-label="${LIB.muscles[k]}">${mirror(paths.map(d=>`<path d="${d}"/>`).join(''))}</g>`).join('');
  return`<svg class="bodysvg" viewBox="0 0 220 460"><defs><radialGradient id="aura"><stop offset="0" stop-color="#2f7dff" stop-opacity=".35"/><stop offset="1" stop-color="#2f7dff" stop-opacity="0"/></radialGradient></defs>
  <ellipse cx="110" cy="220" rx="110" ry="225" fill="url(#aura)"/><ellipse class="ring" cx="110" cy="448" rx="70" ry="9"/>
  ${mirror(`<path class="shell" d="${BODY}"/>`)}${muscles}<rect class="scan" x="20" y="0" width="180" height="2"/></svg>`;};
})();
