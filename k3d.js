'use strict';
// GOW 3D – Krypta Zakonu: pełna plansza w zamkniętym wnętrzu ze wszystkimi mocami i umiejętnościami z wersji 2D.
// Korzysta z silnika g3d.js (render, charDraws, moveEnt, box/pillar/torch, sfx, seg) – ładowany po nim.

// ---------- moce (koszty i ikony jak w game.js) ----------
const POWERS = ['pull', 'push', 'shield', 'trick', 'heal', 'throw', 'choke', 'bolt'];
const PCOST = { pull: 45, push: 35, shield: 40, trick: 40, heal: 70, throw: 25, choke: 50, bolt: 55 };
const PNAME = { pull: 'Przyciąganie', push: 'Odepchnięcie', shield: 'Tarcza aury', trick: 'Omamienie', heal: 'Leczenie',
  throw: 'Rzut ostrzem', choke: 'Uścisk', bolt: 'Pioruny' };
const LNAME = { pull: 'PRZYCIĄGNIĘCIE', push: 'FALA', shield: 'TARCZA', trick: 'ZWÓD', heal: 'ODNOWA',
  throw: 'WIR OSTRZA', choke: 'UŚCISK', bolt: 'BURZA' };
const PICON = {
  pull: '<path d="M27 6 Q19 16 27 26"/><path d="M21 9 Q15 16 21 23"/><path d="M15 16 H4"/><path d="M8 12 L4 16 L8 20"/>',
  push: '<path d="M17 6 Q25 16 17 26"/><path d="M23 9 Q29 16 23 23"/><path d="M4 16 H14"/><path d="M10 12 L14 16 L10 20"/>',
  shield: '<path d="M16 4 L26 8 V16 Q26 24 16 29 Q6 24 6 16 V8 Z"/><path d="M16 9 V24" stroke-width="1.4"/>',
  trick: '<path d="M4 16 Q16 6 28 16 Q16 26 4 16 Z"/><circle cx="16" cy="16" r="3.5"/><path d="M20 6 L23 3 M12 6 L9 3" stroke-width="1.4"/>',
  heal: '<path d="M16 27 Q4 19 5 11 Q7 5 13 7 Q15 8 16 10 Q17 8 19 7 Q25 5 27 11 Q28 19 16 27 Z"/><path d="M16 12 V21 M11.5 16.5 H20.5" stroke="#90ffb0"/>',
  throw: '<path d="M7 25 L23 9" stroke="#7fe0ff" stroke-width="3"/><path d="M4 28 L8 24" stroke="#c0c8d4" stroke-width="3"/><path d="M14 4 Q27 5 28 18" stroke-dasharray="2 3"/><path d="M28 18 L25 14 M28 18 L30 14" stroke-width="1.6"/>',
  choke: '<path d="M9 26 V14 Q9 11 11 11 Q13 11 13 14 V12 Q13 9 15 9 Q17 9 17 12 V12 Q17 10 19 10 Q21 10 21 13 Q21 11 23 12 Q24 13 24 15 V20 Q24 26 18 27 H12"/><path d="M5 6 Q10 3 14 6 M18 5 Q23 2 27 6" stroke-width="1.4"/>',
  bolt: '<path d="M18 3 L8 17 H15 L12 29 L24 13 H17 Z" stroke="#c0a0ff"/>'
};
// seria ciosów (umiejętność „combo” z 2D): kolejne wciśnięcia J w krótkim odstępie
const COMBO = [
  { n: 'CIĘCIE', dur: .36, at: .45, wind: .3, dmg: 1, rng: 2.2, arc: .35 },
  { n: 'CIĘCIE ODWROTNE', dur: .36, at: .45, wind: .3, dmg: 1, rng: 2.2, arc: .35, rev: 1 },
  { n: 'MŁYNIEC', dur: .55, at: .55, wind: .25, dmg: 1, rng: 2.7, arc: -2, spin: 1 },
  { n: 'PCHNIĘCIE', dur: .45, at: .45, wind: .35, dmg: 1, rng: 3.3, arc: .6, lunge: 8, thrust: 1 },
  { n: 'CIOS Z GÓRY', dur: .62, at: .6, wind: .45, dmg: 2, rng: 2.4, arc: .3, heavy: 1 },
];
const LORD_MV = { wind: .5, dur: .85, at: .6 };

// ---------- strefy krypty (x0, x1, z0, z1, sufit) ----------
const ZB = [[0, 20, -6, 6, 7], [20.6, 45.4, -6, 6, 10], [46, 54, -1.6, 1.6, 3.2], [54.6, 76, -8, 8, 8], [76.6, 100, -10, 10, 12]];
const ZNAME = ['Sala Wejściowa', 'Rozpadlina', 'Korytarz Pieczęci', 'Galeria Straży', 'Arena Lorda'];
function zoneOf(x) { return x < 20.3 ? 0 : x < 45.7 ? 1 : x < 54.3 ? 2 : x < 76.3 ? 3 : 4; }
const SUN = norm([.25, 1, .15]), SUNC = [3.8, 3.1, 2.3];
const OCULI = [{ x: 30.5, y: 10, z: 0, w: 4.6, floor: -3 }, { x: 88, y: 12, z: 0, w: 5, floor: 0 }];

// ściana poprzeczna (stała x) z otworem drzwi
function wallX(x0, x1, z0, z1, h, d0, d1, dtop) {
  box(x0, 0, z0, x1, h, d0, MAT.wall); box(x0, 0, d1, x1, h, z1, MAT.wall); box(x0, dtop, d0, x1, h, d1, MAT.wall);
  box(x0 - .18, 0, d0 - .4, x1 + .18, dtop + .35, d0, MAT.trim, false);
  box(x0 - .18, 0, d1, x1 + .18, dtop + .35, d1 + .4, MAT.trim, false);
  box(x0 - .18, dtop, d0, x1 + .18, dtop + .35, d1, MAT.trim, false);
}
function oculus(x0, x1, z0, z1, y, zz0, zz1, xx0, xx1) {
  box(xx0, y, zz0, x0, y + .8, zz1, MAT.dark); box(x1, y, zz0, xx1, y + .8, zz1, MAT.dark);
  box(x0, y, zz0, x1, y + .8, z0, MAT.dark); box(x0, y, z1, x1, y + .8, zz1, MAT.dark);
  box(x0 - .3, y - .3, z0 - .3, x1 + .3, y, z0, MAT.trim, false); box(x0 - .3, y - .3, z1, x1 + .3, y, z1 + .3, MAT.trim, false);
  box(x0 - .3, y - .3, z0, x0, y, z1, MAT.trim, false); box(x1, y - .3, z0, x1 + .3, y, z1, MAT.trim, false);
}
const statueChs = [];
function buildLevel() {
  // Sala Wejściowa
  box(-.6, -1, -6.6, 20.6, 0, 6.6, MAT.floor);
  box(-.6, 0, -6.6, 0, 7, 6.6, MAT.wall);
  box(0, 0, -6.6, 20, 7, -6, MAT.wall); box(0, 0, 6, 20, 7, 6.6, MAT.wall);
  box(0, 7, -6.6, 20, 7.8, 6.6, MAT.dark);
  for (let x = 1.5; x < 20; x += 4) box(x, 6.5, -6, x + .5, 7, 6, MAT.trim, false);
  for (const x of [5, 10, 15]) for (const z of [-3.6, 3.6]) pillar(x, z, 0, 6.25, .38);
  box(0, 0, -1.2, 1.8, .5, 1.2, MAT.trim); statueChs.push({ x: .9, y: .5, z: 0, yaw: Math.PI / 2 });
  for (const x of [3, 8, 13]) { torch(x, 3.4, -6, 1); torch(x, 3.4, 6, -1); }
  box(16.7, 4.1, -6, 17.3, 4.9, -5.85, MAT.iron, false); // płyta dźwigni
  wallX(20, 20.6, -6.6, 6.6, 10, -1.5, 1.5, 4);
  // Rozpadlina
  box(20.6, -1, -6.6, 28, 0, 6.6, MAT.floor); box(20.6, -15, -6.6, 28, -1, 6.6, MAT.rock);
  box(33, -1, -6.6, 45.4, 0, 6.6, MAT.floor); box(33, -15, -6.6, 45.4, -1, 6.6, MAT.rock);
  box(28, -16, -6, 33, -15, 6, MAT.rock);
  box(20.6, -15, -6.6, 45.4, 10, -6, MAT.wall); box(20.6, -15, 6, 45.4, 10, 6.6, MAT.wall);
  box(27.7, -.25, -6, 28, .12, 6, MAT.trim, false); box(33, -.25, -6, 33.3, .12, 6, MAT.trim, false);
  oculus(28.2, 32.8, -2.3, 2.3, 10, -6.6, 6.6, 20.6, 45.4);
  for (const x of [23.5, 37, 42]) for (const z of [-4.9, 4.9]) pillar(x, z, 0, 9.25, .45);
  for (const x of [22.5, 39.5]) { torch(x, 3.4, -6, 1); torch(x, 3.4, 6, -1); }
  torch(35, 3.4, -6, 1); torch(35, 3.4, 6, -1);
  wallX(45.4, 46, -6.6, 6.6, 10, -1.6, 1.6, 3.2);
  // Korytarz Pieczęci (dół na ciężki blok)
  box(45.4, -1, -1.6, 50, 0, 1.6, MAT.floor); box(45.4, -5, -1.6, 50, -1, 1.6, MAT.rock);
  box(52.2, -1, -1.6, 54, 0, 1.6, MAT.floor); box(52.2, -5, -1.6, 54, -1, 1.6, MAT.rock);
  box(50, -5, -1.6, 52.2, -3.2, 1.6, MAT.rock);
  box(46, -5, -2.2, 54, 3.2, -1.6, MAT.wall); box(46, -5, 1.6, 54, 3.2, 2.2, MAT.wall);
  box(46, 3.2, -2.2, 54, 3.8, 2.2, MAT.dark);
  torch(53.2, 2.4, -1.6, 1); torch(53.2, 2.4, 1.6, -1);
  wallX(54, 54.6, -8.6, 8.6, 8, -1.6, 1.6, 3.2);
  // Galeria Straży: balkon, schody, kolumny
  box(54, -1, -8.6, 76, 0, 8.6, MAT.floor);
  box(54.6, 0, -8.6, 76, 8, -8, MAT.wall); box(54.6, 0, 8, 76, 8, 8.6, MAT.wall);
  box(54.6, 8, -8.6, 76, 8.8, 8.6, MAT.dark);
  for (let x = 56; x < 76; x += 4) box(x, 7.5, -8, x + .5, 8, 8, MAT.trim, false);
  box(56, 2.6, -8, 74, 3, -5, MAT.trim);
  box(56, 3, -5.18, 72, 3.85, -5, MAT.trim);
  for (let x = 56.4; x < 72; x += .8) box(x, 3, -5.14, x + .12, 3.85, -5.04, MAT.iron, false);
  for (let i = 0; i < 8; i++) box(72, 0, -1.5 - .5 * i, 74, .375 * (i + 1), -1 - .5 * i, MAT.trim);
  for (const x of [58, 63, 68]) pillar(x, -5.35, 0, 1.85, .22);
  for (const x of [60, 66, 71]) pillar(x, 5.4, 0, 7.25, .4);
  for (const x of [58, 66, 74]) torch(x, 3.6, 8, -1);
  for (const x of [61, 69]) torch(x, 5.6, -8, 1);
  wallX(76, 76.6, -10.6, 10.6, 12, -2, 2, 4.5);
  // Arena Lorda
  box(76, -1, -10.6, 100.6, 0, 10.6, MAT.floor);
  box(100, 0, -10.6, 100.6, 12, 10.6, MAT.wall);
  box(76.6, 0, -10.6, 100, 12, -10, MAT.wall); box(76.6, 0, 10, 100, 12, 10.6, MAT.wall);
  oculus(84, 92, -4, 4, 12, -10.6, 10.6, 76.6, 100);
  add(MS.cyl, C(M4.T(88, .015, 0), M4.S(11, .03, 11)), MAT.trim);
  add(MS.cyl, C(M4.T(88, .02, 0), M4.S(9.6, .03, 9.6)), MAT.basalt);
  for (const [x, z] of [[81, -6.5], [81, 6.5], [95, -6.5], [95, 6.5], [88, -8.6], [88, 8.6]]) pillar(x, z, 0, 11.25, .5);
  for (const x of [80, 88, 96]) { torch(x, 4, -10, 1); torch(x, 4, 10, -1); }
  box(97.4, 0, -1.6, 99.6, 1, 1.6, MAT.trim); statueChs.push({ x: 98.5, y: 1, z: 0, yaw: -Math.PI / 2 });
  for (const z of [-5, 5]) { box(98.6, 0, z - .8, 100, 6.5, z + .8, MAT.trim, false); add(MS.box, C(M4.T(99.9, 4, z), M4.S(.1, 4.5, 1.2)), mat([.45, .06, .05], .9, 0, 5)); }
}
buildLevel();
const STATUES = statueChs.map(s => ({ ...s, walk: 0, move: 0, arm: -.6, bladeTilt: .2, mat: { all: MAT.statue } }));

// ---------- elementy ruchome ----------
const gate = { y: 0, open: false, S: [20.05, 0, -1.5, 20.55, 4, 1.5] }; solids.push(gate.S);
const lever = { x: 17, y: 4.5, z: -5.85, a: .55, pulled: false };
const blk = { x: 47.2, y: 0, vy: 0, state: 'idle', S: [47.2, 0, -1.6, 49.4, 3.2, 1.6] }; solids.push(blk.S);
const ff = { on: true, red: false, a: 1, S: [76.05, 0, -2, 76.55, 4.5, 2] }; solids.push(ff.S);
const NOWHERE = [1e6, 1e6, 1e6, 1e6, 1e6, 1e6];
function setSolid(S, v) { for (let i = 0; i < 6; i++) S[i] = v[i]; }

// ---------- postacie ----------
const START = { x: 7, y: 0, z: 0 };
const player = { ...START, yaw: Math.PI / 2, vy: 0, g: true, walk: 0, move: 0, arm: -.75, blade: 'blue', bladeTilt: .55, bladeRoll: 0, spin: 0,
  hp: 6, max: 6, aura: 100, atk: 0, did: false, mv: null, combo: 0, comboT: 0, queue: false, block: false, hurt: 0, stun: 0, kx: 0, kz: 0,
  jumps: 0, mega: 0, dash: false, shield: 0, castT: 0, thrown: false };
const TROOPER_MAT = { armor: MAT.white, robe: MAT.gray, boot: mat([.1, .1, .11], .5, 0, 5), belt: mat([.12, .12, .13], .5, 0, 5), skin: MAT.gray };
let foeId = 0;
function trooper(x, y, z, yaw) {
  return { id: ++foeId, kind: 'trooper', x, y, z, yaw, home: { x, z, yaw }, vy: 0, g: true, walk: 0, move: 0, arm: -1.05, gun: true, gunTilt: 0, muzzle: 0,
    hp: 3, max: 3, aware: false, confused: 0, stun: 0, hurt: 0, kx: 0, kz: 0, cd: 1 + Math.random(), choke: null, fall: 0, dead: 0,
    zone: zoneOf(x), seed: Math.random() * 6, wa: Math.random() * 6, mat: TROOPER_MAT };
}
function drone(x, y, z, aware) {
  return { id: ++foeId, kind: 'drone', x, y, z, yaw: -Math.PI / 2, vy: 0, hp: 2, max: 2, aware: !!aware, confused: 0, stun: 0, hurt: 0, kx: 0, kz: 0,
    cd: 1.5 + Math.random(), choke: null, dead: 0, zone: zoneOf(x), alt: y, ang: Math.random() * 6, pulled: 0, home: { x, z } };
}
const foes = [
  trooper(11, 0, 1, Math.PI / 2), trooper(16, 0, -3, Math.PI / 2),
  drone(30.5, 3, 2.5), drone(30.5, 3.4, -2.5), trooper(42, 0, 3, -Math.PI / 2),
  trooper(62, 0, 3, -Math.PI / 2), trooper(69, 0, 4.5, -Math.PI / 2), trooper(60, 3, -6.5, -Math.PI / 2), trooper(66, 3, -6.6, -Math.PI / 2),
  drone(65, 3.6, 2),
];
const LORD_POST = { x: 92, z: 0 };
const lord = { x: 92, y: 0, z: 0, yaw: -Math.PI / 2, vy: 0, g: true, walk: 0, move: 0, arm: -.9, blade: 'red', bladeTilt: .9, bladeRoll: 0,
  hp: 12, max: 12, atk: 0, did: false, block: false, blockT: 0, hurt: 0, stun: 0, cd: 1.5, fall: 0, kx: 0, kz: 0,
  throwCd: 3, summoned: false, lockCd: 2, kind: 'lord',
  mat: { robe: mat([.10, .09, .10], .7, 0, 5), cloak: mat([.06, .05, .06], .8, 0, 5), armor: MAT.armorR, skin: mat([.5, .38, .34], .6, 0), boot: mat([.05, .05, .05], .4, 0, 5) } };
const game3 = { state: 'play', t: 0, sparks: [], flash: null, check: { ...START }, engaged: false, deaths: 0, cleared3: false, toastT: 0 };
const shots = [], fxs = [];
let lock = null;

// ---------- sterowanie ----------
const keys = {}, tk = {};
const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
let drag = null, mouseBlock = false;
function fullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'Escape') { location.href = 'index.html'; return; }
  if (e.code === 'KeyF') fullscreen();
  if (game3.state !== 'play') {
    if (e.code === 'KeyR') game3.state === 'lost' ? respawn() : location.reload();
    else if (e.code === 'Enter' && game3.state === 'won') location.href = 'index.html';
    return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyJ') attack();
  else if (e.code === 'Space') jumpPress();
  else if (e.code === 'KeyC') megaJump();
  else { const m = /^(Digit|Numpad)([1-8])$/.exec(e.code); if (m) cast(POWERS[+m[2] - 1]); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
const cam = { yaw: Math.PI, pitch: .3, dist: 5, cur: 5 };
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  sfx('');
  if (e.pointerType === 'touch' && e.clientX < innerWidth * .45 && stick.id === null) {
    Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
    const k = $('stick'); k.style.display = 'block'; k.style.left = e.clientX + 'px'; k.style.top = e.clientY + 'px'; return;
  }
  if (e.button === 2) { mouseBlock = true; return; }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing';
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) { stick.x = Math.max(-1, Math.min(1, (e.clientX - stick.x0) / 55)); stick.y = Math.max(-1, Math.min(1, (e.clientY - stick.y0) / 55));
    $('knob').style.transform = `translate(${stick.x * 30}px,${stick.y * 30}px)`; return; }
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy);
  cam.yaw -= dx * .006; cam.pitch = Math.max(-.2, Math.min(1.1, cam.pitch + dy * .005)); drag.x = e.clientX; drag.y = e.clientY;
});
function ptrUp(e) {
  if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').style.display = 'none'; $('knob').style.transform = ''; return; }
  if (e.button === 2) { mouseBlock = false; return; }
  if (drag && drag.id === e.pointerId) { if (drag.moved < 8 && game3.state === 'play') attack(); drag = null; cv.style.cursor = 'grab'; }
}
cv.addEventListener('pointerup', ptrUp); cv.addEventListener('pointercancel', ptrUp);
cv.addEventListener('wheel', e => { cam.dist = Math.max(2.5, Math.min(9, cam.dist * (1 + Math.sign(e.deltaY) * .1))); });
for (const b of document.querySelectorAll('#touch button')) {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); tk[k] = true; sfx('');
    if (game3.state !== 'play') return;
    if (k === 'atk') attack(); else if (k === 'jmp') jumpPress(); else if (k === 'mega') megaJump(); else if (k === 'cam') { cam.yaw = Math.atan2(-Math.cos(player.yaw), -Math.sin(player.yaw)); cam.pitch = .3; } });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { tk[k] = false; });
}
if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) document.body.classList.add('touch');
addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
// dotyk: tap na komunikacie końca = respawn / menu; dwa palce po ekranie = zoom kamery
const pinch = new Map();
cv.addEventListener('touchmove', e => {
  if (e.touches.length !== 2 || stick.id !== null) { pinch.clear(); return; }
  const [a, b] = e.touches, d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  if (pinch.has('d')) cam.dist = Math.max(2.5, Math.min(9, cam.dist * pinch.get('d') / d));
  pinch.set('d', d); e.preventDefault();
}, { passive: false });
cv.addEventListener('touchend', () => pinch.clear());
// pasek mocy (klik / dotyk)
$('powers').innerHTML = POWERS.map((k, i) => `<button data-p="${k}" title="${PNAME[k]} (${i + 1})"><span class="k">${i + 1}</span><svg viewBox="0 0 32 32">${PICON[k]}</svg><span class="c">${PCOST[k]}</span></button>`).join('');
for (const b of document.querySelectorAll('#powers button')) b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sfx(''); cast(b.dataset.p); });

// ---------- narzędzia ----------
function rayT(o, d, tmax) { // najbliższe trafienie promienia w bryłę (slab test)
  let best = tmax;
  for (const b of solids) {
    let t0 = 0, t1 = best, ok = true;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-9) { if (o[k] < b[k] || o[k] > b[k + 3]) { ok = false; break; } continue; }
      let ta = (b[k] - o[k]) / d[k], tb = (b[k + 3] - o[k]) / d[k]; if (ta > tb) { const q = ta; ta = tb; tb = q; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) { ok = false; break; }
    }
    if (ok && t0 < best) best = t0;
  }
  return best;
}
function clearLine(a, b) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return rayT(a, d.map(v => v / l), l) >= l - .05; }
function solidAt(p) { for (const b of solids) if (p[0] > b[0] && p[0] < b[3] && p[1] > b[1] && p[1] < b[4] && p[2] > b[2] && p[2] < b[5]) return true; return false; }
function floorBelow(x, z, y) { let best = -20; for (const b of solids) if (x > b[0] && x < b[3] && z > b[2] && z < b[5] && b[4] <= y + .05 && b[4] > best) best = b[4]; return best; }
function chest(t) { return t.kind === 'drone' ? [t.x, t.y, t.z] : [t.x, t.y + 1.2, t.z]; }
function alive(t) { return t.hp > 0; }
function targets() { const a = foes.filter(alive); if (lord.hp > 0 && zoneOf(player.x) === 4) a.push(lord); return a; }
function hdist(a, b) { return Math.hypot(b.x - a.x, b.z - a.z); }
function angTo(a, b) { return Math.atan2(b.x - a.x, b.z - a.z); }
function pick(range, cosMin, except) {
  const p = player; let best = null, bs = 1e9;
  for (const t of targets()) {
    if (except && except.includes(t)) continue;
    const d = Math.hypot(t.x - p.x, t.z - p.z, (chest(t)[1] - p.y - 1.2) * .6); if (d > range) continue;
    const c = Math.cos(angTo(p, t) - p.yaw); if (c < cosMin) continue;
    if (!clearLine([p.x, p.y + 1.4, p.z], chest(t))) continue;
    const s = d * (1.6 - c); if (s < bs) { bs = s; best = t; }
  }
  return best;
}
function toast(s) { const el = $('toast'); el.textContent = s; el.style.opacity = 1; game3.toastT = 1.5; }
function burst(p, col, n, spd = 7) {
  for (let i = 0; i < n; i++) game3.sparks.push({ p: [...p], v: [(Math.random() - .5) * spd, Math.random() * spd * .7 + 1, (Math.random() - .5) * spd], life: .4 + Math.random() * .4, c: col });
  game3.flash = { p: [...p], c: col.map(v => v * .5), t: .18 };
}
function knock(d, a, k) { const dx = d.x - a.x, dz = d.z - a.z, l = Math.hypot(dx, dz) || 1; d.kx = dx / l * k; d.kz = dz / l * k; }
function alertFoe(f) {
  if (f.hp <= 0 || f.aware) return;
  f.aware = true; f.cd = Math.max(f.cd, .6);
  for (const o of foes) if (o !== f && o.hp > 0 && !o.aware && o.confused <= 0 && Math.hypot(o.x - f.x, o.z - f.z) < 15 && o.zone === f.zone) { o.aware = true; o.cd = Math.max(o.cd, .9); }
}

// ---------- obrażenia ----------
function hurtPlayer(n, src) {
  const p = player;
  if (p.hp <= 0 || game3.state !== 'play') return;
  p.hp -= n; p.hurt = .45; sfx('hit'); if (src) knock(p, src, 4);
  burst([p.x, p.y + 1.2, p.z], [12, 3, 2], 10);
  if (p.hp <= 0) { p.hp = 0; lock = null; $('qte').style.display = 'none'; end('lost'); }
}
function killFoe(f) {
  f.hp = 0; f.choke = null; f.dead = 1e-4; f.stun = 0; f.confused = 0;
  if (f.kind === 'drone') { burst([f.x, f.y, f.z], [16, 7, 2], 26, 9); sfx('clash'); f.vy = 2; }
  if (!game3.cleared3 && f.zone === 3 && !foes.some(o => o.zone === 3 && o.hp > 0)) {
    game3.cleared3 = true; ff.on = false; toast('Pole siłowe gaśnie'); sfx('lever');
  }
}
function damageFoe(t, n, src, how) {
  if (t === lord) { lordDamage(n); return; }
  if (t.hp <= 0) return;
  const stealth = (how === 'blade' || how === 'throw') && t.kind === 'trooper' && (!t.aware || t.confused > 0);
  if (stealth) { n = t.hp; toast('CICHE ZABÓJSTWO'); game3.stealth = (game3.stealth || 0) + 1; }
  t.hp -= n; t.hurt = .35; sfx('hit');
  burst(chest(t), t.kind === 'drone' ? [14, 8, 3] : [10, 10, 12], 12);
  if (src && t.kind === 'trooper' && !t.choke) knock(t, src, 4.5);
  if (t.hp <= 0) killFoe(t); else { t.aware = true; t.confused = 0; alertFoe(t); }
}
function lordDamage(n) {
  const e = lord; if (e.hp <= 0) return;
  e.hp -= n; e.hurt = .35; e.blockT = 0; e.cd = Math.min(e.cd, .5);
  burst([e.x, e.y + 1.3, e.z], BLADE.blue, 16); sfx('hit');
  if (e.hp <= 0) { e.hp = 0; lock = null; $('qte').style.display = 'none'; ff.on = false; end('won'); }
}

// ---------- ruch gracza: skoki ----------
function canAct() { return game3.state === 'play' && player.hp > 0 && player.stun <= 0 && !lock; }
function jumpPress() {
  const p = player; if (!canAct()) return;
  if (p.g && p.atk <= 0) { p.vy = 7.2; p.g = false; p.jumps = 1; }
  else if (!p.g && p.jumps < 2) { p.vy = 7; p.jumps = 2; sfx('jump'); burst([p.x, p.y, p.z], [2, 5, 14], 10, 4); }
}
function megaJump() {
  const p = player; if (!canAct() || !p.g) return;
  if (p.aura < 20) { toast('Za mało aury'); sfx('deny'); return; }
  p.aura -= 20; p.vy = 10.2; p.g = false; p.jumps = 1; p.mega = 1; sfx('jump'); sfx('force');
  fxs.push({ k: 'ring', p: [p.x, p.y + .05, p.z], t: 0, dur: .45, c: [1.2, 2.2, 6] });
}

// ---------- walka wręcz i seria ciosów ----------
function attack() {
  const p = player;
  if (lock) { lockPress(null); return; }
  if (!canAct() || p.block) return;
  if (p.thrown) { toast('Ostrze w locie'); return; }
  if (p.atk > 0) { if (p.atk > .3) p.queue = true; return; }
  const idx = p.comboT > 0 ? (p.combo + 1) % COMBO.length : 0;
  p.combo = idx; p.mv = COMBO[idx]; p.atk = 1e-4; p.did = false; p.queue = false;
  const t = pick(3.6, -1); if (t) p.yaw = angTo(p, t);
  if (idx >= 2) toast(p.mv.n);
  sfx('swing');
}
function strikeArea(p, mv) {
  let any = false;
  for (const t of targets()) {
    const d = hdist(p, t), dy = t.kind === 'drone' ? t.y - p.y : t.y - p.y;
    if (t.kind === 'drone' ? (dy > 3 || dy < -.6) : Math.abs(dy) > 1.3) continue;
    if (d > mv.rng + (t.kind === 'drone' ? .3 : 0)) continue;
    if (mv.arc > -1.5 && Math.cos(angTo(p, t) - p.yaw) < mv.arc) continue;
    any = true;
    const sp = [(p.x + t.x) / 2, p.y + 1.35, (p.z + t.z) / 2];
    if (t === lord) {
      if (lord.block && facing(lord, p, .2) && lord.stun <= 0) {
        burst(sp, [14, 12, 8], 18); sfx('clash'); knock(p, lord, 3); p.stun = .45; p.atk = 0; p.queue = false;
        if (lord.lockCd <= 0 && lord.hp <= 10 && Math.random() < .5) startLock();
        return;
      }
      burst(sp, BLADE.blue, 10); lordDamage(mv.dmg); knock(lord, p, mv.heavy ? 6 : 4);
      continue;
    }
    damageFoe(t, mv.dmg, p, 'blade');
  }
  // świst ostrza słyszą żołnierze w pobliżu
  for (const f of foes) if (f.hp > 0 && f.kind === 'trooper' && !f.aware && f.confused <= 0 && hdist(p, f) < 5) alertFoe(f);
  return any;
}
function pose(c, dt, mv) {
  let arm = -.75 + c.move * .12, tilt = .55, roll = 0;
  if (c.block) { arm = -1.2; tilt = 1.5; roll = 1.35; }
  if (c.lockPose) { arm = -1.4; tilt = 1.0; roll = c === player ? .9 : -.9; }
  let spin = 0;
  if (c.atk > 0 && mv) {
    const t = c.atk, w = mv.wind, sg = mv.rev ? -1 : 1, top = mv.heavy ? -2.6 : -2.1;
    if (mv.thrust) {
      if (t < w) { const k = t / w; arm = lerp(-.75, -.55, k); tilt = lerp(.55, 1.1, k); }
      else if (t < w + .25) { const k = (t - w) / .25; arm = lerp(-.55, -1.55, k); tilt = lerp(1.1, 1.62, k); }
      else { const k = Math.min(1, (t - w - .25) / (.75 - w)); arm = lerp(-1.55, -.75, k); tilt = lerp(1.62, .55, k); }
    } else if (mv.spin) {
      arm = -1.35; tilt = 1.55; roll = 1.25;
      spin = Math.PI * 2 * Math.min(1, Math.max(0, (t - w) / (mv.at + .2 - w)));
    } else if (t < w) { const k = t / w; arm = lerp(-.75, top, k); tilt = lerp(.55, -.7, k); roll = -.2 * k * sg; }
    else if (t < w + .2) { const k = (t - w) / .2; arm = lerp(top, -.5, k); tilt = lerp(-.7, 2.2, k); roll = lerp(-.2, .5, k) * sg; }
    else { const k = Math.min(1, (t - w - .2) / (.8 - w)); arm = lerp(-.5, -.75, k); tilt = lerp(2.2, .55, k); roll = .5 * (1 - k) * sg; }
  }
  c.spin = spin;
  if (c.stun > 0 && !c.lockPose) { arm = -.35; tilt = 1.1; roll = .7; }
  const s = Math.min(1, dt * (c.atk > 0 ? 40 : 18));
  c.arm += (arm - c.arm) * s; c.bladeTilt += (tilt - c.bladeTilt) * s; c.bladeRoll += (roll - c.bladeRoll) * s;
}

// ---------- moce ----------
function cast(k) {
  const p = player;
  if (lock) { lockPress(k); return; }
  if (!canAct() || p.castT > 0) return;
  const cost = PCOST[k];
  if (p.aura < cost) { toast('Za mało aury'); sfx('deny'); return; }
  if (k === 'heal' && p.hp >= p.max) { toast('Pełne zdrowie'); sfx('deny'); return; }
  if (k === 'throw' && p.thrown) return;
  let tgt = null;
  if (k === 'choke' || k === 'bolt') {
    tgt = pick(k === 'choke' ? 10 : 9, .45) || pick(6, -2);
    if (!tgt) { toast('Brak celu w zasięgu'); sfx('deny'); return; }
    p.yaw = angTo(p, tgt);
  }
  p.aura -= cost; p.castT = .35; p.atk = 0;
  game3.casts = game3.casts || {}; game3.casts[k] = (game3.casts[k] || 0) + 1;
  const btn = document.querySelector(`#powers button[data-p="${k}"]`); if (btn) { btn.classList.add('act'); setTimeout(() => btn.classList.remove('act'), 250); }
  POWER[k](tgt);
}
const POWER = {
  pull() {
    const p = player; sfx('force');
    fxs.push({ k: 'wave', p: [p.x, p.y + 1.2, p.z], yaw: p.yaw, t: 0, dur: .45, c: [2.2, .9, 4.5], inv: 1 });
    if (!lever.pulled && zoneOf(p.x) === 0 && Math.hypot(lever.x - p.x, lever.z - p.z) < 14) {
      lever.pulled = true; gate.open = true; sfx('lever'); toast('Brama otwarta!');
      burst([lever.x, lever.y, lever.z + .3], [8, 6, 3], 16);
    }
    for (const t of targets()) {
      const d = hdist(p, t); if (d > 12 || Math.cos(angTo(p, t) - p.yaw) < .2 || !clearLine([p.x, p.y + 1.4, p.z], chest(t))) continue;
      const k = Math.min(60, 8 * Math.max(0, d - 1.6)), a = angTo(t, p);
      if (t === lord) { t.kx = Math.sin(a) * k * .5; t.kz = Math.cos(a) * k * .5; t.stun = Math.max(t.stun, .4); continue; }
      t.kx = Math.sin(a) * k; t.kz = Math.cos(a) * k;
      if (t.kind === 'trooper') { t.vy = 6; t.g = false; t.stun = Math.max(t.stun, 1); }
      else { t.pulled = 2.5; t.stun = Math.max(t.stun, 1.2); }
      alertFoe(t);
    }
  },
  push() {
    const p = player; sfx('force');
    fxs.push({ k: 'wave', p: [p.x, p.y + 1.2, p.z], yaw: p.yaw, t: 0, dur: .45, c: [1, 1.8, 5] });
    if (blk.state === 'idle' && zoneOf(p.x) === 2 && p.x < blk.x && blk.x - p.x < 7 && Math.sin(p.yaw) > .3) {
      blk.state = 'slide'; sfx('lever'); toast('Blok sunie w głąb korytarza!');
    }
    for (const t of targets()) {
      const d = hdist(p, t); if (d > 7 || Math.cos(angTo(p, t) - p.yaw) < .35) continue;
      if (t === lord) { knock(t, p, 9); t.stun = Math.max(t.stun, .7); continue; }
      knock(t, p, 14);
      if (t.kind === 'trooper') { t.vy = 5; t.g = false; t.stun = Math.max(t.stun, 1.2); }
      else { t.stun = Math.max(t.stun, 1); damageFoe(t, 1, p, 'push'); }
      alertFoe(t);
    }
  },
  shield() { const p = player; p.shield = 6; sfx('force'); burst([p.x, p.y + 1, p.z], [2, 5, 12], 12); },
  trick() {
    const p = player; sfx('zap');
    fxs.push({ k: 'ring', p: [p.x, p.y + 1, p.z], t: 0, dur: .6, c: [3, 1, 5], big: 9 });
    for (const t of targets()) {
      if (hdist(p, t) > 9) continue;
      if (t === lord) { t.stun = Math.max(t.stun, 1.5); continue; }
      t.confused = 5; t.aware = false;
    }
  },
  heal() { const p = player; p.hp = Math.min(p.max, p.hp + 1); sfx('heal'); fxs.push({ k: 'ring', p: [p.x, p.y, p.z], t: 0, dur: .9, c: [1, 6, 2], rise: 1 }); },
  throw() {
    const p = player, t = pick(12, .4);
    const o = [p.x + Math.sin(p.yaw) * .5, p.y + 1.3, p.z + Math.cos(p.yaw) * .5];
    let d = t ? norm([chest(t)[0] - o[0], chest(t)[1] - o[1], chest(t)[2] - o[2]]) : [Math.sin(p.yaw), 0, Math.cos(p.yaw)];
    if (t) p.yaw = angTo(p, t);
    shots.push({ kind: 'saber', p: o, v: d.map(v => v * 15), mine: true, life: 4, back: false, run: 0, hit: new Set() });
    p.thrown = true; p.blade = null; sfx('swing');
  },
  choke(t) {
    sfx('force');
    if (t === lord) { lord.stun = Math.max(lord.stun, 1.4); lord.atk = 0; toast('Lord opiera się Uściskowi!'); burst([lord.x, lord.y + 1.6, lord.z], [6, 2, 8], 12); return; }
    t.choke = { t: 0, y0: t.y, d1: false, d2: false }; t.atk = 0; t.kx = t.kz = 0; alertFoe(t);
  },
  bolt(first) {
    const p = player, chain = [first];
    while (chain.length < 3) {
      const last = chain[chain.length - 1]; let best = null, bd = 6;
      for (const t of targets()) { if (chain.includes(t)) continue; const d = Math.hypot(t.x - last.x, t.z - last.z); if (d < bd) { bd = d; best = t; } }
      if (!best) break; chain.push(best);
    }
    const pts = [[p.x + Math.sin(p.yaw) * .4, p.y + 1.35, p.z + Math.cos(p.yaw) * .4], ...chain.map(chest)];
    fxs.push({ k: 'bolt', pts, t: 0, dur: .4 }); sfx('zap');
    for (const t of chain) { if (t === lord) { lordDamage(1); lord.stun = Math.max(lord.stun, .6); } else { t.stun = Math.max(t.stun, 1.2); damageFoe(t, 1, p, 'bolt'); } }
  },
};

// ---------- zwarcie ostrzy z Lordem ----------
function startLock() {
  const p = player, e = lord;
  lock = { v: .5, t: 0, fin: null };
  p.atk = e.atk = 0; p.queue = false; e.lockCd = 9;
  const a = angTo(p, e); e.x = p.x + Math.sin(a) * 1.25; e.z = p.z + Math.cos(a) * 1.25;
  p.yaw = a; e.yaw = a + Math.PI; p.lockPose = e.lockPose = true;
  $('qte').style.display = 'block'; sfx('clash'); toast('ZWARCIE!');
}
function lockPress(k) {
  if (!lock) return;
  if (!k) { lock.v += .065; sfx('swing'); return; }
  const p = player;
  if (p.aura >= 15) { p.aura -= 15; lock.v += .22; lock.fin = k; sfx('force'); } else sfx('deny');
}
function updLock(dt) {
  const p = player, e = lord;
  lock.t += dt; lock.v -= dt * (.17 + (e.hp < 6 ? .06 : 0));
  if (Math.random() < dt * 14) { const a = angTo(p, e); burst([p.x + Math.sin(a) * .62, p.y + 1.55, p.z + Math.cos(a) * .62], [14, 10, 6], 2, 4); }
  if (lock.v >= 1 || (lock.t > 7 && lock.v > .5)) {
    const fin = lock.fin; lock = null; p.lockPose = e.lockPose = false; $('qte').style.display = 'none';
    toast((fin ? LNAME[fin] : 'PRZEŁAMANIE') + '!');
    finisherFx(fin); e.stun = 1.6; knock(e, p, 9); lordDamage(fin ? 3 : 2);
  } else if (lock.v <= 0 || lock.t > 7) {
    lock = null; p.lockPose = e.lockPose = false; $('qte').style.display = 'none';
    toast('Lord przełamał zwarcie'); p.stun = .8; hurtPlayer(1, e); knock(p, e, 7);
  }
}
function finisherFx(k) {
  const p = player, e = lord, c = [e.x, e.y + 1.3, e.z];
  if (k === 'bolt') fxs.push({ k: 'bolt', pts: [[p.x, p.y + 1.4, p.z], c], t: 0, dur: .5 });
  else if (k === 'push' || k === 'pull') fxs.push({ k: 'wave', p: [p.x, p.y + 1.2, p.z], yaw: p.yaw, t: 0, dur: .45, c: [1, 1.8, 5], inv: k === 'pull' ? 1 : 0 });
  else if (k === 'heal') { p.hp = Math.min(p.max, p.hp + 1); fxs.push({ k: 'ring', p: [p.x, p.y, p.z], t: 0, dur: .9, c: [1, 6, 2], rise: 1 }); }
  else if (k) fxs.push({ k: 'ring', p: c, t: 0, dur: .5, c: [4, 2, 8], big: 4 });
  burst(c, [14, 10, 6], 30, 10);
}

// ---------- koniec / ponowienie ----------
function end(st) {
  if (game3.state !== 'play') return;
  game3.state = st;
  const m = $('msg'); m.style.display = 'flex';
  if (st === 'won') {
    sfx('win');
    const t = game3.t, best = +localStorage.getItem('gow_bonus3d2') || 0;
    if (!best || t < best) localStorage.setItem('gow_bonus3d2', t.toFixed(1));
    m.innerHTML = `<h2>KRYPTA OCZYSZCZONA</h2><p>Lord Varrakh pokonany · czas: ${t.toFixed(1)} s${best && best <= t ? ' · rekord: ' + best.toFixed(1) + ' s' : ' · nowy rekord!'}</p>` +
      `<p>Upadki: ${game3.deaths} · ciche zabójstwa: ${game3.stealth || 0}</p><p><kbd>Enter</kbd> – menu GOW · <kbd>R</kbd> – jeszcze raz</p>`;
    m.onclick = () => { location.href = 'index.html'; };
  } else {
    m.innerHTML = `<h2>POLEGŁEŚ</h2><p><kbd>R</kbd> – wróć do punktu kontrolnego · <kbd>Esc</kbd> – menu GOW</p>`;
    m.onclick = () => respawn();
  }
}
function respawn() {
  if (game3.state !== 'lost') return;
  const p = player;
  Object.assign(p, { ...game3.check, vy: 0, kx: 0, kz: 0, hp: p.max, aura: 100, atk: 0, stun: 0, hurt: 0, block: false, shield: 0, lockPose: false, thrown: false, blade: 'blue', yaw: Math.PI / 2 });
  shots.length = 0; lock = null; $('qte').style.display = 'none';
  if (zoneOf(p.x) === 4) {
    Object.assign(lord, { x: LORD_POST.x, z: LORD_POST.z, y: 0, hp: lord.max, stun: 0, atk: 0, blade: 'red', summoned: false, kx: 0, kz: 0, lockPose: false });
    for (let i = foes.length - 1; i >= 0; i--) if (foes[i].summon) foes.splice(i, 1);
  }
  game3.deaths++; game3.state = 'play'; $('msg').style.display = 'none';
  cam.yaw = Math.PI;
}

// ---------- aktualizacja: gracz ----------
function updatePlayer(dt) {
  const p = player, play = game3.state === 'play' && p.hp > 0 && !lock;
  const f = play ? (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y : 0;
  const s = play ? (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x : 0;
  const fx = -Math.cos(cam.yaw), fz = -Math.sin(cam.yaw);
  let mx = fx * f - fz * s, mz = fz * f + fx * s; const ml = Math.min(1, Math.hypot(mx, mz));
  p.stun = Math.max(0, p.stun - dt); p.hurt = Math.max(0, p.hurt - dt); p.shield = Math.max(0, p.shield - dt); p.castT = Math.max(0, p.castT - dt);
  if (p.atk <= 0) p.comboT = Math.max(0, p.comboT - dt);
  p.block = play && (keys.KeyK || mouseBlock || tk.blk) && p.atk <= 0 && p.stun <= 0 && !p.thrown;
  p.dash = play && (keys.ShiftLeft || keys.ShiftRight || tk.dash) && ml > .1 && p.aura > 1 && !p.block && p.stun <= 0;
  if (p.dash) p.aura = Math.max(0, p.aura - 24 * dt); else p.aura = Math.min(100, p.aura + 13 * dt);
  const sp = 5.2 * (p.dash ? 1.9 : 1) * (p.mega && !p.g ? 1.4 : 1) * (p.block ? .35 : p.atk > 0 ? .3 : p.stun > 0 ? .2 : 1);
  if (ml > .05) { const l = Math.hypot(mx, mz); mx = mx / l * ml * sp; mz = mz / l * ml * sp; if (p.atk <= 0) turnTo(p, Math.atan2(mx, mz), dt * 12); } else mx = mz = 0;
  if (p.block) { const t = pick(5, -1); if (t) turnTo(p, angTo(p, t), dt * 10); }
  if (p.atk > 0 && p.mv && p.mv.lunge && p.atk < p.mv.at) { mx += Math.sin(p.yaw) * p.mv.lunge; mz += Math.cos(p.yaw) * p.mv.lunge; }
  p.move += ((ml > .05 ? ml : 0) - p.move) * Math.min(1, dt * 10);
  p.walk += dt * 9 * p.move * (p.dash ? 1.4 : 1);
  if (lock) { mx = mz = 0; p.kx = p.kz = 0; }
  if ((p.kx || p.kz) && p.g && !groundAt(p.x + p.kx * .12, p.z + p.kz * .12, p.y)) p.kx = p.kz = 0;
  moveEnt(p, mx + p.kx, mz + p.kz, dt);
  p.kx *= Math.exp(-dt * 8); p.kz *= Math.exp(-dt * 8);
  if (p.g) { p.jumps = 0; p.mega = 0; } else if (p.jumps === 0) p.jumps = 1;
  if (p.dash && Math.random() < dt * 30) game3.sparks.push({ p: [p.x + (Math.random() - .5) * .4, p.y + .2 + Math.random() * 1.4, p.z + (Math.random() - .5) * .4], v: [-mx * .1, .4, -mz * .1], life: .35, c: [1.5, 3.5, 10] });
  // kamera łagodnie wraca za plecy, gdy gracz idzie
  if (ml > .3 && !drag && p.atk <= 0) { const want = Math.atan2(-Math.cos(p.yaw), -Math.sin(p.yaw)); let d = want - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); cam.yaw += d * Math.min(1, dt * .9 * Math.max(0, f)); }
  // punkty kontrolne
  const z = zoneOf(p.x), ck = game3.check;
  if (p.g && p.y > -.1) {
    if (z === 1 && p.x > 21.5 && ck.x < 21) game3.check = { x: 22, y: 0, z: 0 };
    if (z === 1 && p.x > 34 && ck.x < 34) game3.check = { x: 35, y: 0, z: 0 };
    if (z === 3 && p.x > 55.5 && ck.x < 55) game3.check = { x: 56, y: 0, z: 0 };
    if (z === 4 && p.x > 78 && ck.x < 77) game3.check = { x: 78, y: 0, z: 0 };
  }
  if (p.y < -8 && play) {
    hurtPlayer(1, null); toast('Upadek!');
    if (p.hp > 0) Object.assign(p, { ...game3.check, vy: 0, kx: 0, kz: 0, yaw: Math.PI / 2 });
  }
  pose(p, dt, p.mv);
  if (p.atk > 0) {
    const mv = p.mv; p.atk += dt / mv.dur;
    if (!p.did && p.atk >= mv.at) { p.did = true; strikeArea(p, mv); }
    if (p.atk >= 1) { p.atk = 0; p.comboT = .55; if (p.queue) { p.queue = false; attack(); } }
  }
}

// ---------- aktualizacja: żołnierze i drony ----------
function fireBolt(f) {
  const y = f.kind === 'drone' ? f.y : f.y + 1.42, o = [f.x + Math.sin(f.yaw) * .6, y, f.z + Math.cos(f.yaw) * .6];
  const p = player, tg = [p.x + p.kx * .05, p.y + 1.15, p.z + p.kz * .05];
  const d = norm([tg[0] - o[0] + (Math.random() - .5) * .5, tg[1] - o[1] + (Math.random() - .5) * .3, tg[2] - o[2] + (Math.random() - .5) * .5]);
  shots.push({ kind: 'bolt', p: o, v: d.map(v => v * 16), from: f, mine: false, life: 2.5 });
  f.muzzle = .08; sfx('shot');
}
function chokeStep(f, dt) {
  const c = f.choke; c.t += dt;
  const ty = c.y0 + (f.kind === 'drone' ? .6 : 1.2) * Math.min(1, c.t / .4);
  f.y += (ty - f.y) * Math.min(1, dt * 10); f.vy = 0; f.g = false; f.kx = f.kz = 0; f.move = 0;
  if (f.kind === 'trooper') f.arm = -2 + Math.sin(T * 22) * .25;
  if (c.t > .7 && !c.d1) { c.d1 = true; f.hp--; f.hurt = .3; sfx('hit'); }
  if (c.t > 1.4 && !c.d2) { c.d2 = true; f.hp--; f.hurt = .3; sfx('hit'); }
  if (f.hp <= 0) { killFoe(f); f.vy = -1; return; }
  if (c.t >= 1.6) { f.choke = null; f.vy = -1; f.stun = Math.max(f.stun, .8); } // puszczony wróg spada na ziemię
}
function foeTimers(f, dt) {
  f.stun = Math.max(0, f.stun - dt); f.hurt = Math.max(0, f.hurt - dt); f.confused = Math.max(0, f.confused - dt); f.muzzle = Math.max(0, (f.muzzle || 0) - dt);
}
function updTrooper(f, dt) {
  if (f.hp <= 0) {
    f.dead += dt; f.fall = Math.min(Math.PI / 2, f.fall + dt * 3); f.move = 0; if (f.dead > .3) f.gun = false;
    moveEnt(f, f.kx, f.kz, dt); f.kx *= Math.exp(-dt * 6); f.kz *= Math.exp(-dt * 6); return;
  }
  foeTimers(f, dt);
  if (f.choke) { chokeStep(f, dt); if (!f.choke && f.hp > 0) moveEnt(f, 0, 0, dt); return; }
  const p = player, dx = p.x - f.x, dz = p.z - f.z, dist = Math.hypot(dx, dz) || 1;
  const active = zoneOf(p.x) === f.zone && p.hp > 0 && game3.state === 'play';
  let mx = 0, mz = 0;
  if (f.stun > 0) {}
  else if (f.confused > 0) {
    f.wa += dt * (.6 + Math.sin(T + f.seed) * .5); mx = Math.sin(f.wa) * 1.1; mz = Math.cos(f.wa) * 1.1;
    if (!groundAt(f.x + mx * .4, f.z + mz * .4, f.y)) mx = mz = 0;
    turnTo(f, f.wa, dt * 4);
  } else if (!f.aware) {
    turnTo(f, f.home.yaw, dt * 2);
    if (active && dist < 12 && Math.cos(Math.atan2(dx, dz) - f.yaw) > .45 && clearLine([f.x, f.y + 1.6, f.z], [p.x, p.y + 1.4, p.z])) alertFoe(f);
    if (active && p.dash && dist < 6) alertFoe(f);
  } else if (active) {
    turnTo(f, Math.atan2(dx, dz), dt * 8);
    let w = 0; if (dist > 10) w = 2.6; else if (dist < 5.5) w = -2.2;
    const st = Math.sin(T * .7 + f.seed) * 1.3;
    mx = dx / dist * w + dz / dist * st; mz = dz / dist * w - dx / dist * st;
    if (!groundAt(f.x + mx * .35, f.z + mz * .35, f.y)) mx = mz = 0;
    f.cd -= dt;
    if (f.cd <= 0) { if (dist < 18 && clearLine([f.x, f.y + 1.5, f.z], [p.x, p.y + 1.2, p.z])) fireBolt(f); f.cd = 1.2 + Math.random() * .8; }
  }
  f.move += ((mx || mz ? Math.min(1, Math.hypot(mx, mz) / 2.6) : 0) - f.move) * Math.min(1, dt * 10);
  f.walk += dt * 9 * f.move;
  moveEnt(f, mx + f.kx, mz + f.kz, dt);
  f.kx *= Math.exp(-dt * 8); f.kz *= Math.exp(-dt * 8);
  f.arm += ((f.stun > 0 ? -.4 : f.confused > 0 ? -.6 : -1.05) - f.arm) * Math.min(1, dt * 10);
  if (f.y < -8) { killFoe(f); f.dead = 9; }
}
function updDrone(f, dt) {
  if (f.hp <= 0) {
    f.dead += dt; f.vy -= 20 * dt; f.y += f.vy * dt; f.x += f.kx * dt; f.z += f.kz * dt; f.kx *= Math.exp(-dt * 4); f.kz *= Math.exp(-dt * 4);
    const gy = floorBelow(f.x, f.z, f.y + .5) + .35; if (f.y < gy) { f.y = gy; f.vy = 0; }
    if (Math.random() < dt * 8) game3.sparks.push({ p: [f.x, f.y + .2, f.z], v: [(Math.random() - .5), 1.5, (Math.random() - .5)], life: .6, c: [.6, .5, .45] });
    return;
  }
  foeTimers(f, dt);
  if (f.choke) { chokeStep(f, dt); return; }
  const p = player, dx = p.x - f.x, dz = p.z - f.z, dist = Math.hypot(dx, dz) || 1;
  const active = zoneOf(p.x) === f.zone && p.hp > 0 && game3.state === 'play';
  f.pulled = Math.max(0, f.pulled - dt);
  const ty = f.pulled > 0 ? p.y + 1.1 : f.alt + Math.sin(T * 2 + f.ang) * .15;
  f.y += (ty - f.y) * Math.min(1, dt * (f.pulled > 0 ? 6 : 2));
  let mx = 0, mz = 0;
  if (f.stun > 0) {}
  else if (f.confused > 0) { f.ang += dt * 1.5; mx = Math.cos(f.ang) * 2; mz = Math.sin(f.ang) * 2; f.yaw += dt * 3; }
  else if (!f.aware) {
    f.yaw += dt * .4;
    if (active && Math.hypot(dx, dz, p.y - f.y) < 14 && clearLine([f.x, f.y, f.z], [p.x, p.y + 1.4, p.z])) alertFoe(f);
  } else if (active) {
    f.ang += dt * .5;
    const tx = p.x + Math.cos(f.ang) * 6, tz = p.z + Math.sin(f.ang) * 6, ex = tx - f.x, ez = tz - f.z, el = Math.hypot(ex, ez) || 1;
    if (el > .3) { mx = ex / el * Math.min(3.5, el * 2); mz = ez / el * Math.min(3.5, el * 2); }
    turnTo(f, Math.atan2(dx, dz), dt * 6);
    f.cd -= dt;
    if (f.cd <= 0) { if (clearLine([f.x, f.y, f.z], [p.x, p.y + 1.2, p.z])) fireBolt(f); f.cd = 1.6 + Math.random() * .8; }
  }
  f.x += (mx + f.kx) * dt; f.z += (mz + f.kz) * dt; f.kx *= Math.exp(-dt * 5); f.kz *= Math.exp(-dt * 5);
  const b = ZB[f.zone]; f.x = Math.max(b[0] + .6, Math.min(b[1] - .6, f.x)); f.z = Math.max(b[2] + .6, Math.min(b[3] - .6, f.z));
  f.y = Math.min(b[4] - .6, f.y);
}

// ---------- aktualizacja: Lord ----------
function lordStrike() {
  const a = lord, d = player;
  if (d.hp <= 0 || hdist(a, d) > 2.2 || Math.abs(d.y - a.y) > 1.2 || !facing(a, d)) return;
  const sp = [(a.x + d.x) / 2, a.y + 1.35, (a.z + d.z) / 2];
  if (d.block && facing(d, a, .2)) { burst(sp, [14, 12, 8], 18); sfx('clash'); knock(a, d, 3); a.stun = .9; a.atk = 0; return; }
  burst(sp, BLADE.red, 12); hurtPlayer(1, a);
}
function updateLord(dt) {
  const e = lord, p = player;
  if (e.hp <= 0) { e.fall = Math.min(Math.PI / 2, e.fall + dt * 3); e.blade = null; e.move = 0; moveEnt(e, e.kx, e.kz, dt); e.kx *= Math.exp(-dt * 6); e.kz *= Math.exp(-dt * 6); return; }
  e.stun = Math.max(0, e.stun - dt); e.hurt = Math.max(0, e.hurt - dt); e.cd -= dt; e.lockCd -= dt;
  if (lock) { e.move = 0; pose(e, dt, LORD_MV); return; }
  const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 1;
  const eng = zoneOf(p.x) === 4 && (p.x > 79 || game3.engaged) && p.hp > 0 && game3.state === 'play';
  if (eng && !game3.engaged) { toast('LORD VARRAKH'); ff.on = true; ff.red = true; sfx('lever'); }
  game3.engaged = eng;
  let mx = 0, mz = 0;
  turnTo(e, Math.atan2(dx, dz), dt * (e.atk > 0 ? 2 : 7));
  if (eng) {
    // faza 2: rzut ostrzem
    if (e.hp <= 7 && e.blade && e.atk <= 0 && e.stun <= 0) {
      e.throwCd -= dt;
      if (e.throwCd <= 0 && dist > 3) {
        const o = [e.x + Math.sin(e.yaw) * .6, e.y + 1.35, e.z + Math.cos(e.yaw) * .6], d = norm([p.x - o[0], p.y + 1.2 - o[1], p.z - o[2]]);
        shots.push({ kind: 'lblade', p: o, v: d.map(v => v * 13), from: e, mine: false, life: 5, back: false, run: 0 });
        e.blade = null; e.throwCd = 5 + Math.random() * 2; sfx('swing'); toast('Lord ciska ostrzem – blokuj!');
      }
    }
    // faza 3: przyzwanie dronów
    if (e.hp <= 4 && !e.summoned) {
      e.summoned = true; toast('Lord przyzywa drony!'); sfx('zap');
      for (const z of [-3, 3]) { const d = drone(88, 6, z, true); d.summon = true; d.zone = 4; foes.push(d); burst([88, 6, z], [14, 3, 2], 16); }
    }
    if (p.atk > 0 && p.atk < .3 && dist < 2.6 && e.blockT === 0 && e.atk <= 0 && e.stun <= 0 && e.blade) e.blockT = Math.random() < .45 ? .55 : -.5;
    if (e.stun <= 0 && e.atk <= 0 && !(e.blockT > 0)) {
      if (!e.blade) { if (dist < 4) { mx = -dx / dist * 2.4; mz = -dz / dist * 2.4; } }
      else {
        if (dist > 1.6) { mx = dx / dist * 3.3; mz = dz / dist * 3.3; }
        else if (dist < 1.05) { mx = -dx / dist * 1.6; mz = -dz / dist * 1.6; }
        if (e.cd <= 0 && dist < 2.0) { e.atk = 1e-4; e.did = false; sfx('swing'); e.cd = (e.hp <= 6 ? .8 : 1.0) + Math.random() * .8; }
      }
    }
  } else {
    const hx = LORD_POST.x - e.x, hz = LORD_POST.z - e.z, hd = Math.hypot(hx, hz);
    if (hd > .3) { mx = hx / hd * 2; mz = hz / hd * 2; }
  }
  if (e.blockT > 0) e.blockT = Math.max(0, e.blockT - dt); else if (e.blockT < 0) e.blockT = Math.min(0, e.blockT + dt);
  e.block = e.blockT > 0 && e.stun <= 0 && !!e.blade;
  e.move += ((mx || mz ? Math.hypot(mx, mz) / 3.3 : 0) - e.move) * Math.min(1, dt * 10);
  e.walk += dt * 9 * e.move;
  moveEnt(e, mx + e.kx, mz + e.kz, dt);
  e.kx *= Math.exp(-dt * 8); e.kz *= Math.exp(-dt * 8);
  pose(e, dt, LORD_MV);
  if (e.atk > 0) { e.atk += dt / LORD_MV.dur; if (!e.did && e.atk >= LORD_MV.at) { e.did = true; lordStrike(); } if (e.atk >= 1) e.atk = 0; }
}

// ---------- pociski: blastery, rzucone ostrza ----------
function reflectShot(s, why) {
  const f = s.from, c = f ? chest(f) : null;
  const d = c ? norm([c[0] - s.p[0], c[1] - s.p[1], c[2] - s.p[2]]) : s.v.map(v => -v / 16);
  s.v = d.map(v => v * 18); s.mine = true; s.back = false; s.refl = true; s.life = 2;
  sfx('clash'); burst(s.p, why === 'shield' ? [2, 6, 14] : [14, 12, 8], 10, 5);
}
function updShots(dt) {
  const p = player;
  for (const s of shots) {
    s.life -= dt;
    if (s.kind === 'saber' || s.kind === 'lblade') {
      const home = s.kind === 'saber' ? [p.x, p.y + 1.3, p.z] : (s.from.hp > 0 ? [s.from.x, s.from.y + 1.3, s.from.z] : null);
      if (!home) { s.life = 0; continue; }
      s.run += Math.hypot(...s.v) * dt;
      if (!s.back && (s.run > (s.kind === 'saber' ? 10 : 14) || solidAt(s.p))) { s.back = true; if (s.hit) s.hit.clear(); }
      if (s.back && !(s.kind === 'lblade' && s.refl)) {
        const d = norm([home[0] - s.p[0], home[1] - s.p[1], home[2] - s.p[2]]); s.v = d.map(v => v * 17);
        if (Math.hypot(home[0] - s.p[0], home[1] - s.p[1], home[2] - s.p[2]) < .7) {
          s.life = 0;
          if (s.kind === 'saber') { p.thrown = false; p.blade = 'blue'; } else s.from.blade = 'red';
          continue;
        }
      }
    }
    const step = s.v.map(v => v * dt), n = Math.max(1, Math.ceil(Math.hypot(...step) / .3));
    for (let i = 0; i < n && s.life > 0; i++) {
      for (let k = 0; k < 3; k++) s.p[k] += step[k] / n;
      if (s.kind === 'bolt' && solidAt(s.p)) { burst(s.p, [10, 3, 2], 6, 4); s.life = 0; break; }
      if (!s.mine) {
        const c = [p.x, p.y + 1, p.z];
        if (p.shield > 0 && Math.hypot(s.p[0] - c[0], s.p[1] - c[1], s.p[2] - c[2]) < 1.45) { reflectShot(s, 'shield'); break; }
        if (!s.hitP && Math.hypot(s.p[0] - p.x, s.p[2] - p.z) < .45 && s.p[1] > p.y && s.p[1] < p.y + 1.95 && p.hp > 0) {
          const src = s.from || { x: s.p[0] - s.v[0], z: s.p[2] - s.v[2] };
          if (p.block && facing(p, src, .1)) { reflectShot(s, 'block'); break; }
          if (s.kind === 'lblade') { s.hitP = true; s.back = true; hurtPlayer(1, lord); }
          else { s.life = 0; hurtPlayer(1, s.from); }
          break;
        }
      } else {
        for (const t of targets()) {
          if (s.hit && s.hit.has(t)) continue;
          const c = chest(t), hitIt = t.kind === 'drone' ? Math.hypot(s.p[0] - c[0], s.p[1] - c[1], s.p[2] - c[2]) < .7
            : Math.hypot(s.p[0] - t.x, s.p[2] - t.z) < .55 && s.p[1] > t.y && s.p[1] < t.y + 2;
          if (!hitIt) continue;
          if (s.kind === 'saber') {
            s.hit.add(t);
            if (t === lord && lord.stun <= 0 && Math.random() < .5) { burst(s.p, [14, 12, 8], 10); sfx('clash'); s.back = true; continue; }
            damageFoe(t, 1, p, 'throw');
          } else if (s.kind === 'lblade') {
            if (t !== lord) continue;
            lordDamage(1); lord.stun = Math.max(lord.stun, 1.2); lord.blade = 'red'; s.life = 0; toast('Ostrze wraca do Lorda!');
          } else { damageFoe(t, 1, p, 'bolt'); if (t.kind === 'trooper') t.stun = Math.max(t.stun, .4); s.life = 0; }
          break;
        }
      }
    }
    if (s.life <= 0 && s.kind === 'saber') { p.thrown = false; p.blade = 'blue'; }
    if (s.life <= 0 && s.kind === 'lblade' && lord.hp > 0) lord.blade = 'red';
  }
  for (let i = shots.length - 1; i >= 0; i--) if (shots[i].life <= 0) shots.splice(i, 1);
}

// ---------- świat: brama, blok, pole ----------
function updWorld(dt) {
  if (gate.open && gate.y < 3.95) { gate.y = Math.min(3.95, gate.y + dt * 1.6); gate.S[1] = gate.y; gate.S[4] = gate.y + 4; }
  if (lever.pulled) lever.a = Math.min(2.6, lever.a + dt * 6);
  if (blk.state === 'slide') {
    blk.x = Math.min(50, blk.x + dt * 4.5);
    if (blk.x >= 50) { blk.state = 'fall'; sfx('clash'); }
  } else if (blk.state === 'fall') {
    blk.vy -= 20 * dt; blk.y = Math.max(-3.2, blk.y + blk.vy * dt);
    if (blk.y <= -3.2) { blk.state = 'done'; sfx('hit'); toast('Most z bloku gotowy'); burst([51.1, 0, 0], [6, 5, 4], 30, 6); }
  }
  setSolid(blk.S, [blk.x, blk.y, -1.6, blk.x + 2.2, blk.y + 3.2, 1.6]);
  ff.a += ((ff.on ? 1 : 0) - ff.a) * Math.min(1, dt * 4);
  setSolid(ff.S, ff.on ? [76.05, 0, -2, 76.55, 4.5, 2] : NOWHERE);
}

// ---------- HUD ----------
const HINTS = [
  () => !gate.open ? 'Podkradnij się od tyłu – cios w nieświadomego wroga zabija od razu.<br><small>Dźwignia nad bramą jest za wysoko: Przyciąganie – klawisz 1.</small>' : 'Brama otwarta – ruszaj dalej.',
  () => 'Rozpadlina: Zryw (Shift) + skok, podwójny skok (Spacja w powietrzu) albo megaskok (C).<br><small>Blok (K) odbija strzały blasterów w strzelca.</small>',
  () => blk.state === 'idle' ? 'Ciężki blok zagradza korytarz – Odepchnij go Mocą (klawisz 2).' : '',
  () => { const n = foes.filter(f => f.zone === 3 && f.hp > 0).length; return n ? `Galeria Straży: pozostało wrogów – ${n}. Tarcza (3) odbija strzały, Pioruny (8) rażą kilku naraz,<br><small>Uścisk (7) i Przyciąganie (1) ściągają strażników z balkonu, Omamienie (4) daje ciche zabójstwa.</small>` : 'Pole siłowe zgasło – Arena Lorda czeka.'; },
  () => lock ? '' : game3.engaged ? '<small>Blok w chwili ciosu ogłusza Lorda · zwarcie: wciskaj J, moc = wykończenie · Uścisk tylko go ogłusza</small>' : 'Arena Lorda.',
];
let hudCache = '';
function hud(dt) {
  const p = player;
  const bar = (c) => '<i class="on"></i>'.repeat(Math.max(0, c.hp)) + '<i></i>'.repeat(c.max - Math.max(0, c.hp));
  const key = p.hp + '|' + lord.hp + '|' + game3.engaged;
  if (key !== hudCache) { hudCache = key; $('php').innerHTML = bar(p); $('ehp').innerHTML = bar(lord); }
  $('aura').firstChild.style.width = p.aura.toFixed(1) + '%';
  $('ebar').style.display = game3.engaged || (lord.hp < lord.max && lord.hp > 0 && zoneOf(p.x) === 4) ? 'block' : 'none';
  $('hurt').style.opacity = Math.min(1, p.hurt * 2.5);
  for (const b of $('powers').children) {
    const k = b.dataset.p, off = p.aura < PCOST[k] || (k === 'throw' && p.thrown);
    if (b.classList.contains('off') !== off) b.classList.toggle('off', off);
  }
  const h = game3.state === 'play' ? HINTS[zoneOf(p.x)]() : '';
  if ($('hint').innerHTML !== h) $('hint').innerHTML = h;
  if (game3.toastT > 0 && (game3.toastT -= dt) <= 0) $('toast').style.opacity = 0;
  if (lock) $('qbar').firstChild.style.left = (Math.max(0, Math.min(1, lock.v)) * 100) + '%';
}

function update(dt) {
  if (game3.state === 'play') game3.t += dt;
  if (lock) updLock(dt);
  updatePlayer(dt);
  for (const f of foes) (f.kind === 'drone' ? updDrone : updTrooper)(f, dt);
  updateLord(dt); updShots(dt); updWorld(dt);
  for (const s of game3.sparks) { s.v[1] -= 14 * dt; for (let k = 0; k < 3; k++) s.p[k] += s.v[k] * dt; s.life -= dt; }
  game3.sparks = game3.sparks.filter(s => s.life > 0);
  if (game3.flash && (game3.flash.t -= dt) <= 0) game3.flash = null;
  for (const f of fxs) f.t += dt;
  for (let i = fxs.length - 1; i >= 0; i--) if (fxs[i].t >= fxs[i].dur) fxs.splice(i, 1);
  hud(dt);
}

// ---------- rysowanie ----------
const glowM = (e, t = 9) => mat([0, 0, 0], 1, 0, t, e);
const M_DRONE = mat([.36, .37, .4], .35, 1, 4), M_SHAFT = glowM([.05, .042, .03], 10), M_SHAFT2 = glowM([.08, .067, .05], 10);
function droneDraws(f, out, lights) {
  const R = C(M4.T(f.x, f.y, f.z), M4.RY(f.yaw), M4.RZ(f.hp > 0 ? Math.sin(T * 3 + f.ang) * .08 : 1.1));
  out.push({ mesh: MS.sph, M: C(R, M4.S(.62, .5, .62)), m: f.hp > 0 ? M_DRONE : MAT.iron });
  out.push({ mesh: MS.cyl, M: C(R, M4.S(.9, .07, .9)), m: MAT.armor });
  for (const s of [-1, 1]) out.push({ mesh: MS.box, M: C(R, M4.T(s * .45, 0, -.05), M4.S(.08, .34, .4)), m: MAT.iron });
  if (f.hp > 0) {
    const e = f.confused > 0 ? [6, 2, 10] : f.aware ? [16, 2, 1.2] : [10, 6, 1];
    out.push({ mesh: MS.sph, M: C(R, M4.T(0, .02, .27), M4.S(.15, .15, .12)), m: glowM(e, 0), glow: 1 });
    lights.push({ p: xf(R, [0, 0, .5]), c: e.map(v => v * .08) });
  }
}
function confusedDraws(f, out) {
  const c = f.kind === 'drone' ? [f.x, f.y + .6, f.z] : [f.x, f.y + 2.15, f.z];
  for (let i = 0; i < 3; i++) { const a = T * 4 + i * 2.1; out.push({ mesh: MS.sph, M: C(M4.T(c[0] + Math.cos(a) * .35, c[1], c[2] + Math.sin(a) * .35), M4.S(.09, .09, .09)), m: glowM([5, 2, 9], 0), glow: 1 }); }
}
function bladeAt(o, spin, kind, out, lights) {
  const B = C(M4.T(...o), M4.RY(spin), M4.RZ(Math.PI / 2));
  out.push({ mesh: MS.cyl, M: C(B, M4.S(.05, .3, .05)), m: MAT.hilt });
  out.push({ mesh: MS.cyl, M: C(B, M4.T(0, .7, 0), M4.S(.034, 1.1, .034)), m: glowM(BLADE[kind], 0), glow: 1 });
  lights.push({ p: o, c: BLIGHT[kind].map(v => v * 1.4), prio: 1 });
}
function jag(a, b, n, amp) { // poszarpany piorun
  const pts = [a];
  for (let i = 1; i < n; i++) { const k = i / n; pts.push([lerp(a[0], b[0], k) + (Math.random() - .5) * amp, lerp(a[1], b[1], k) + (Math.random() - .5) * amp, lerp(a[2], b[2], k) + (Math.random() - .5) * amp]); }
  pts.push(b); return pts;
}
function worldDraws(out, lights) {
  // krata bramy
  for (let z = -1.35; z <= 1.36; z += .3) out.push({ mesh: MS.cyl, M: C(M4.T(20.3, gate.y + 2, z), M4.S(.08, 4, .08)), m: MAT.iron });
  for (const y of [.8, 2.4, 3.6]) out.push({ mesh: MS.box, M: C(M4.T(20.3, gate.y + y, 0), M4.S(.1, .12, 3)), m: MAT.iron });
  // dźwignia
  const lp = [lever.x, lever.y, lever.z], le = [lever.x, lever.y + Math.cos(lever.a) * .75, lever.z + Math.sin(lever.a) * .75];
  out.push({ mesh: MS.cyl, M: seg(lp, le, .08), m: MAT.iron });
  const lc = lever.pulled ? [1, 5, 1.5] : [8, 4, 1];
  out.push({ mesh: MS.sph, M: C(M4.T(...le), M4.S(.16, .16, .16)), m: glowM(lc, 0), glow: 1 });
  lights.push({ p: le, c: lc.map(v => v * .25) });
  // ciężki blok
  out.push({ mesh: MS.box, M: C(M4.T(blk.x + 1.1, blk.y + 1.6, 0), M4.S(2.2, 3.2, 3.2)), m: MAT.basalt });
  if (blk.state === 'idle') for (const z of [-1.61, 1.61]) out.push({ mesh: MS.box, M: C(M4.T(blk.x + 1.1, 1.6, z), M4.S(1.4, .08, .02)), m: glowM([.6, 1.4, 4], 0), glow: 1 });
  if (blk.state === 'idle') out.push({ mesh: MS.box, M: C(M4.T(blk.x - .001, 1.6, 0), M4.S(.02, .9, .9)), m: glowM([.6, 1.4, 4], 0), glow: 1 });
  // pole siłowe
  if (ff.a > .02) {
    const c = ff.red ? [2.2, .35, .25] : [.25, .7, 2.2];
    out.push({ mesh: MS.box, M: C(M4.T(76.3, 2.25, 0), M4.S(.12, 4.5, 4)), m: mat([0, 0, 0], 1, 0, 7, c.map(v => v * ff.a)) });
    lights.push({ p: [76.3, 2, 0], c: c.map(v => v * 1.2 * ff.a) });
  }
  // snopy światła z oculusów
  for (const o of OCULI) {
    const len = (o.y - o.floor) / SUN[1], top = [o.x, o.y + .4, o.z], bot = [o.x - SUN[0] * len, o.floor, o.z - SUN[2] * len];
    // gdy kamera stoi w snopie, przygaś go (inaczej tylne ściany walca zalewają obraz)
    const e = camEye, k = Math.max(0, Math.min(1, (e[1] - o.floor) / (o.y - o.floor)));
    const ax = lerp(bot[0], top[0], k), az = lerp(bot[2], top[2], k);
    const f = Math.max(.05, Math.min(1, (Math.hypot(e[0] - ax, e[2] - az) - o.w * .5) / 6));
    out.push({ mesh: MS.cyl, M: seg(top, bot, o.w), m: f > .99 ? M_SHAFT : glowM([.05 * f, .042 * f, .03 * f], 10), add: true });
    out.push({ mesh: MS.cyl, M: seg(top, bot, o.w * .6), m: f > .99 ? M_SHAFT2 : glowM([.08 * f, .067 * f, .05 * f], 10), add: true });
    lights.push({ p: [bot[0], o.floor + 1.5, bot[2]], c: [3, 2.5, 1.9] });
  }
  // pochodnie
  for (const [i, tp] of torches.entries()) {
    const fl = .85 + .15 * Math.sin(T * 13 + i * 3) * Math.sin(T * 7.3 + i);
    out.push({ mesh: MS.sph, M: C(M4.T(tp[0], tp[1] + .02, tp[2]), M4.S(.16 * fl, .34 * fl, .16 * fl)), m: MAT.flame, glow: 1 });
    out.push({ mesh: MS.sph, M: C(M4.T(tp[0], tp[1] - .06, tp[2]), M4.S(.22, .18, .22)), m: glowM([14, 5, 1], 0), glow: 1 });
    lights.push({ p: [tp[0], tp[1] + .1, tp[2]], c: [5.5 * fl, 2.3 * fl, .7 * fl] });
  }
}
function fxDraws(out, lights) {
  const p = player;
  for (const s of game3.sparks) out.push({ mesh: MS.sph, M: C(M4.T(...s.p), M4.S(.05, .05, .05)), m: glowM(s.c, 0), glow: 1 });
  if (game3.flash) lights.push({ p: game3.flash.p, c: game3.flash.c, prio: 2 });
  if (p.shield > 0) {
    const a = Math.min(1, p.shield * 2);
    out.push({ mesh: MS.sph, M: C(M4.T(p.x, p.y + 1, p.z), M4.S(2.7, 2.7, 2.7)), m: glowM([.25 * a, .65 * a, 1.6 * a], 8), add: true });
    lights.push({ p: [p.x, p.y + 1.2, p.z], c: [.5 * a, 1.2 * a, 3 * a], prio: 1 });
  }
  for (const f of fxs) {
    const k = f.t / f.dur, fade = 1 - k;
    if (f.k === 'wave') {
      const r = f.inv ? lerp(7, .8, k) : lerp(.8, 7, k), fwd = r * .55;
      const c = [f.p[0] + Math.sin(f.yaw) * fwd, f.p[1], f.p[2] + Math.cos(f.yaw) * fwd];
      out.push({ mesh: MS.sph, M: C(M4.T(...c), M4.RY(f.yaw), M4.S(r, r * .55, r * .5)), m: glowM(f.c.map(v => v * fade), 8), add: true });
      lights.push({ p: c, c: f.c.map(v => v * fade * .6), prio: 2 });
    } else if (f.k === 'ring') {
      const r = (f.big || 1.6) * (f.rise ? 1 : .3 + k), y = f.p[1] + (f.rise ? k * 2 : 0);
      out.push({ mesh: MS.cyl, M: C(M4.T(f.p[0], y, f.p[2]), M4.S(r, .25, r)), m: glowM(f.c.map(v => v * fade), 8), add: true });
      lights.push({ p: [f.p[0], y + .5, f.p[2]], c: f.c.map(v => v * fade * .5), prio: 2 });
    } else if (f.k === 'bolt') {
      for (let i = 0; i + 1 < f.pts.length; i++) {
        const j = jag(f.pts[i], f.pts[i + 1], 7, .5);
        for (let q = 0; q + 1 < j.length; q++) {
          out.push({ mesh: MS.cyl, M: seg(j[q], j[q + 1], .06), m: glowM([6 * fade, 5 * fade, 16 * fade]), add: true });
          out.push({ mesh: MS.cyl, M: seg(j[q], j[q + 1], .2), m: glowM([1 * fade, .8 * fade, 3 * fade]), add: true });
        }
        lights.push({ p: f.pts[i + 1], c: [2 * fade, 1.6 * fade, 6 * fade], prio: 2 });
      }
    }
  }
  for (const s of shots) {
    if (s.kind === 'bolt') {
      const d = norm(s.v), a = [s.p[0] - d[0] * .7, s.p[1] - d[1] * .7, s.p[2] - d[2] * .7];
      const c = s.mine ? [4, 10, 18] : [18, 2.5, 1.5];
      out.push({ mesh: MS.cyl, M: seg(a, s.p, .07), m: glowM(c, 0), glow: 1 });
      lights.push({ p: s.p, c: c.map(v => v * .06), prio: 1 });
    } else bladeAt(s.p, T * 22, s.kind === 'saber' ? 'blue' : 'red', out, lights);
  }
}
function frameDraws() {
  const draws = statics.slice(), lights = [];
  charDraws(player, draws, lights);
  if (lord.hp > 0 || lord.fall < Math.PI / 2 + .01) charDraws(lord, draws, lights);
  for (const s of STATUES) charDraws(s, draws, []);
  for (const f of foes) {
    if (f.kind === 'drone') droneDraws(f, draws, lights); else charDraws(f, draws, lights);
    if (f.hp > 0 && f.confused > 0) confusedDraws(f, draws);
    if (f.choke) draws.push({ mesh: MS.sph, M: C(M4.T(f.x, f.y + (f.kind === 'drone' ? 0 : 1.62), f.z), M4.S(.5, .3, .5)), m: glowM([2, .6, 4], 8), add: true });
    if (f.muzzle > 0) lights.push({ p: [f.x + Math.sin(f.yaw) * .8, f.y + (f.kind === 'drone' ? 0 : 1.45), f.z + Math.cos(f.yaw) * .8], c: [6, 1, .6], prio: 1 });
  }
  worldDraws(draws, lights); fxDraws(draws, lights);
  return { draws, lights };
}
let last = 0, camEye = [0, 0, 0];
function camView() {
  const p = player, tgt = [p.x, p.y + 1.6, p.z];
  const dir = [Math.cos(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.sin(cam.yaw) * Math.cos(cam.pitch)];
  const hitT = rayT(tgt, dir, cam.dist + .3), want = Math.max(.5, Math.min(cam.dist, hitT - .3));
  cam.cur = want < cam.cur ? want : cam.cur + (want - cam.cur) * .08;
  const eye = [tgt[0] + dir[0] * cam.cur, tgt[1] + dir[1] * cam.cur, tgt[2] + dir[2] * cam.cur];
  return { eye, tgt: [tgt[0], tgt[1] - .3, tgt[2]] };
}
function frame(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; T += dt;
  update(dt);
  const v = camView(), p = player; camEye = v.eye;
  const { draws, lights } = frameDraws();
  render(draws, lights, { ...v, focus: [p.x, p.y + 1, p.z], sun: SUN, sunCol: SUNC, indoor: true, shadowCtr: [p.x, 0, p.z], shadowHalf: 26, fogK: .028, amb: .55 });
  requestAnimationFrame(frame);
}
window.G3 = { player, lord, foes, cam, keys, game3, gate, blk, ff, cast, attack, jumpPress, megaJump, update, respawn, startLock, get lock() { return lock; } };
requestAnimationFrame(frame);
