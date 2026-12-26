// Мир «Na sluh»: войлочные колышки в деревянной деке, старое радио с кольцами, герой в наушниках вяжет шарф.
// Собран через makeWorld: своё хозяйство живёт в хуках build/layout/live/poke/pick/probes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Glide, seeded } from './hero.js';
import { clamp, lerp, ss, minJerk, uprightTablet, tabletFrame } from './motion.js';
import { makeWorld } from './world.js';
import { sfx } from './sound.js';
import { breath } from './breath.js';
import word from './assets/nasluh-word.json';
import shot from './assets/nasluh-screen.webp';
import woodColUrl from './tex/wood_col.jpg';
import woodRoughUrl from './tex/wood_rough.jpg';
import woodNorUrl from './tex/wood_nor.jpg';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
const JUMP = PI / 2;

/* ---------- размеры и ритмы ---------- */
const P = 0.42, DECK_Y = 0.26, STEM_H = 0.42, CAP_R = 0.195, CAP_H = 0.078, CAP_TOP = 0.028;
const PEG_REST = DECK_Y + CAP_TOP - CAP_H - STEM_H; // низ ножки в покое: ножка и низ шляпки спрятаны в деке
// Кольцо: фронт идёт 8 клеток/с, ширина колокола 2.5 клетки; шляпки отвечают на давление лёгкой пружиной (0.045).
const RING_T = 4.6, RING_GAP = 0.38, RING_V = 8, RING_W = 2.5, RING_A1 = 0.35, RING_A2 = 0.16, RING_LOSS = 0.55;
const RING_BACK = 2.2 * RING_W; // фронт стартует на 2.2 ширины позади динамика, чтобы давление на поле начиналось с нуля
const F_PEG = 1.0, Z_PEG_HAT = 0.85, T_PEG_HAT = 0.75 / F_PEG, GAIN_RING = 0.8062, GAIN_WAVE = 0.7691;
const BURST_AMP = 0.65, BURST_AT = 0.08;
const WAVE_AMP = 0.30, WAVE_W = 2.2, WAVE_R = 5.0, WAVE_AT = 0.07, WAVE_BACK = 2.5 * WAVE_W, WAVE_LIFE = 1.9, PRESS_LIFE = 0.62;
const LANE_AMP = 0.94, LANE_GAP = 0.42, LANE_ROW = 0.075, LANE_UP = 0.70, LANE_HOLD = 2.9, LANE_STAG = 0.18, LANE_DOWN = 0.9, LANE_FALL = 0.75, LANE_LIFE = 5.1;
const LANE_COLS = [0, 2, 4], LANE_TINT = ['#fff0cc', '#b9432d', '#432d23'];
const LOOP = 1.35; // петля: ввести спицу 0.30, обвести нить 0.25, вытянуть 0.40, снять петлю 0.20, пауза 0.20
const PRESS_T = [0, 0.15, 0.24, 0.36, 0.46, 0.60], PRESS_V = [0, -0.30, -0.332, 0, 0.033, 0]; // нажатие колышка: 30% вниз и отскок 10.7%
const WR0 = 2 * PI / LOOP, Td = 0.12 * 2.364;
const RAF = (() => { let mn = 1e9, mx = -1e9; for (let i = 0; i < 720; i++) { const ang = WR0 * LOOP * i / 720, v = 0.5 * Math.cos(ang - WR0 * 0.42) + 0.035 * Math.cos(2 * (ang - WR0 * 0.36) + 0.5) + 0.010 * Math.cos(3 * (ang - WR0 * 0.30) + 1.1); mn = Math.min(mn, v); mx = Math.max(mx, v); } return { mid: (mn + mx) / 2, span: mx - mn }; })();
const NOD_T = 2.7, NOD_AMP = 5 * PI / 180, BODY_AMP = 2 * PI / 180, NOD_LEN = 0.8, NOD_LAG = 0.1;
// Время пружины в motion.js: w = 2π/time*0.75, значит собственная частота f = 0.75/time.
const Tm = (f) => 0.75 / f;
const T_RAD = Tm(3.2), Z_RAD = 0.72; // кнопка радио: 3.2 Гц, ζ 0.72, перелёт 3.8%; шляпка, наушники и шарф — гладкие кривые с перелётом 10–12%

/* ---------- математика движения: всё C2, чтобы скорость и ускорение не прыгали ---------- */
const mj01 = (x) => minJerk(clamp(x, 0, 1));
/** Гладкий бугорок 0…1 с нулевой скоростью и ускорением на концах. */
const bump = (u) => (u <= 0 || u >= 1 ? 0 : 64 * (u * (1 - u)) ** 3);
/** Колокол с нулевой скоростью и ускорением на краях |s| = w/2. */
const bell = (s, w) => { const x = 2 * s / w; return Math.abs(x) < 1 ? (1 - x * x) ** 3 : 0; };
/** Кусочная кривая из отрезков minJerk: скорость и ускорение непрерывны в узлах. */
function curveAt(ts, vs, t) {
  const n = ts.length; if (t <= ts[0]) return vs[0]; if (t >= ts[n - 1]) return vs[n - 1];
  let y = vs[0];
  for (let i = 1; i < n; i++) y += (vs[i] - vs[i - 1]) * minJerk(clamp((t - ts[i - 1]) / (ts[i] - ts[i - 1]), 0, 1));
  return y;
}
/** Сумма одинаковых кривых от нескольких нажатий: нажатия складываются. */
function pulses(key, list, T) { let s = 0; for (let i = 0; i < list.length; i++) s += curveAt(key.ts, key.vs, T - list[i]); return s; }
const BOUNCE_KEY = { ts: [0, 0.30, 0.58, 0.76, 0.92], vs: [0, 1, -0.25, 0.06, 0] };
/** Мягкий предел: до 0.7 тождество, дальше плавно подходит к 1. */
const softcap = (x) => (x < 0.7 ? x : 0.7 + 0.3 * Math.tanh((x - 0.7) / 0.3));

/* ---------- цвета ---------- */
const linOf = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const FELT_AVG = 0.735, WOOD_AVG = [0.106, 0.047, 0.018];
const tintFor = (hex, avg = WOOD_AVG) => { const c = linOf(hex); return [c[0] / avg[0], c[1] / avg[1], c[2] / avg[2]]; };
const feltLin = (hex) => linOf(hex).map((v) => v / FELT_AVG);

/* ---------- раскладки: широкий экран и телефон ---------- */
const CFG = {
  wide: {
    hero: [-1.3, 0.72, 1.05],
    deck: { x0: -5.47, x1: 5.97, z0: -2.34, z1: 4.90, wingX0: -6.57, wingZ1: 0.34 },
    cols: 26, rows: 16, xg: -5.21, zg: -2.08,
    radio: { x: -4.65, y: DECK_Y, z: -0.50, s: 1.0, onDeck: true },
    radius: 0.195, carve: true, ball: [-2.27, 2.12],
    word: { pos: [-2.92, 2.70, -5.0], scale: 0.86 },
    screen: { pos: [0.95, DECK_Y, 4.22], scale: 0.82, yaw: -0.32 },
  },
  phone: {
    hero: [0.62, 0.72, -0.55],
    deck: { x0: -3.62, x1: 3.62, z0: -4.20, z1: 3.88 },
    cols: 16, rows: 18, xg: -3.36, zg: -4.20,
    radio: { x: -2.0, y: DECK_Y, z: -2.95, s: 0.80, onDeck: true },
    radius: 0.19, carve: true, ball: [-0.84, 0.68],
    word: { pos: [0, 3.67, -5.2], scale: 0.58 },
    screen: { pos: [1.63, 0, 4.55], scale: 0.56, yaw: -0.25 },
  },
};

/* ---------- текстуры на холсте: вязка, намотка, шкала ---------- */
function canvasTex(draw, w, h, srgb) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function strand(g, x0, y0, x1, y1, w, col) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
/** Ряд лицевых петель: четыре «галочки» в ряд, одна строка шарфа. */
function knitDraw(hi) {
  return (g, w, h) => {
    g.fillStyle = hi ? '#1c1c1c' : '#7c2418'; g.fillRect(0, 0, w, h);
    const C = hi ? (k) => { const v = Math.round(k * 255); return `rgb(${v},${v},${v})`; } : (k) => k;
    for (let i = 0; i < 4; i++) {
      const x = i * 128 + 64;
      const cols = hi ? [C(0.16), C(0.40), C(0.68), C(0.86), C(1)] : ['#5e170e', '#8a2c1d', '#b9432d', '#bd4830', '#c9563f'];
      strand(g, x, 122, x - 46, 6, 40, cols[0]); strand(g, x, 122, x + 46, 6, 40, cols[0]);
      strand(g, x, 121, x - 44, 5, 32, cols[1]); strand(g, x, 121, x + 44, 5, 32, cols[1]);
      strand(g, x - 1, 120, x - 44, 4, 20, cols[2]); strand(g, x - 2, 120, x + 43, 4, 20, cols[2]);
      strand(g, x - 4, 118, x - 44, 6, 9, cols[3]); strand(g, x - 7, 118, x + 39, 6, 8, cols[3]);
      strand(g, x - 6, 116, x - 44, 9, 4, cols[4]); strand(g, x - 9, 116, x + 37, 9, 3.5, cols[4]);
    }
    const gr = g.createLinearGradient(0, 0, 0, 18); gr.addColorStop(0, hi ? 'rgba(0,0,0,0.75)' : 'rgba(40,8,4,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, 18);
  };
}
/** Намотка пряжи: наклонные витки, тайл бесшовный. */
function windDraw(hi) {
  return (g, w, h) => {
    g.fillStyle = hi ? '#222' : '#7a2519'; g.fillRect(0, 0, w, h);
    const cols = hi ? ['#555', '#aaa', '#eee'] : ['#983526', '#b9432d', '#dc6146'];
    for (let i = -8; i <= 16; i++) { const x = i * 16; strand(g, x, 0, x + 128, 128, 12, cols[0]); strand(g, x + 2, 0, x + 130, 128, 7, cols[1]); strand(g, x + 4, 0, x + 130, 128, 3, cols[2]); }
  };
}
/** Шкала радио: риски и стрелка-невидимка (сама стрелка — отдельная деталь). */
function dialDraw(g, w, h) {
  g.fillStyle = '#f1e0bc'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#d9c293'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
  g.strokeStyle = '#6b4a2a'; g.lineWidth = 3;
  for (let i = 0; i <= 36; i++) { const x = 20 + i * (w - 40) / 36, long = i % 6 === 0; g.beginPath(); g.moveTo(x, h - 22); g.lineTo(x, h - 22 - (long ? 26 : 12)); g.stroke(); }
  g.fillStyle = '#8a5a2a'; g.font = 'bold 17px Georgia'; g.textAlign = 'center'; for (const [x, t] of [[46, '54'], [118, '72'], [190, '88'], [262, '100']]) g.fillText(t, x * w / 300, 34);
  g.strokeStyle = '#754326'; g.lineWidth = 4; g.beginPath(); g.moveTo(16, 48); g.lineTo(w - 16, 48); g.stroke();
}

/* ---------- геометрия: помощники ---------- */
function mergeG(list) { return mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false); }
function paint(geo, r, g, b) { const n = geo.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b; } geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo; }
function scaleUV(geo, su, sv) { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su, u.getY(i) * sv); return geo; }
/** Лента постоянного сечения вдоль кривой: используется для обода наушников. */
function bandGeo(pts, halfW, halfT, n = 44, sec = 8) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0))), P = [], I = [], U = [], p = V(), t = V();
  for (let i = 0; i <= n; i++) {
    const u = i / n; curve.getPoint(u, p); curve.getTangent(u, t); const nx = -t.y, ny = t.x;
    for (let j = 0; j < sec; j++) { const a = j / sec * 2 * PI, c = Math.cos(a), s = Math.sin(a); P.push(p.x + nx * s * halfT, p.y + ny * s * halfT, c * halfW); U.push(u * 7, j / sec); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < sec; j++) { const a = i * sec + j, b = i * sec + (j + 1) % sec, c = a + sec, d = b + sec; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

/* ---------- дека из досок ---------- */
async function buildDeck(cfg, M, rnd) {
  const d = cfg.deck, parts = [], tint = M.deckTint;
  const add = (x0, x1, z0, z1, y0, y1, k = 1) => {
    const w = x1 - x0, h = y1 - y0, dd = z1 - z0, r = Math.min(0.035, h * 0.3, w * 0.3, dd * 0.3);
    const g = new RoundedBoxGeometry(w - 0.014, h - 0.004, dd - 0.014, 2, r);
    scaleUV(g, w / 0.9, dd / 2.4); const u = g.attributes.uv, ox = rnd() * 2, oy = rnd() * 3; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + ox, u.getY(i) + oy);
    const vr = 1 + (rnd() - 0.5) * 0.07, vg = 1 + (rnd() - 0.5) * 0.09, vb = 1 + (rnd() - 0.5) * 0.14;
    paint(g, tint[0] * k * vr, tint[1] * k * vg, tint[2] * k * vb);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); parts.push(g);
  };
  // тёмная подложка видна в щелях между досками
  { const g = new RoundedBoxGeometry(d.x1 - d.x0 - 0.04, DECK_Y - 0.035, d.z1 - d.z0 - 0.04, 1, 0.02); scaleUV(g, 2, 2); paint(g, 0.03, 0.016, 0.008); g.translate((d.x0 + d.x1) / 2, (DECK_Y - 0.03) / 2, (d.z0 + d.z1) / 2); parts.push(g); }
  await breath();
  const plankX = async (xa, xb, n, z0, z1, y0 = 0.0, y1 = DECK_Y) => { for (let i = 0; i < n; i++) { const x0 = lerp(xa, xb, i / n), x1 = lerp(xa, xb, (i + 1) / n); add(x0, x1, z0, z1, y0, y1, 1); if (i % 4 === 3) await breath(); } };
  if (d.wingX0 !== undefined) { // широкий стол: слева у радио дека шире
    await plankX(d.x0, d.x1, 12, d.z0, d.z1);
    const w = d.x0 - d.wingX0; add(d.wingX0, d.x0, d.z0, d.wingZ1, 0, DECK_Y); add(d.wingX0 + w * 0.42, d.x0 + 0.01, d.z0, d.wingZ1, 0, DECK_Y);
  } else await plankX(d.x0, d.x1, 12, d.z0, d.z1);
  await breath();
  const mesh = new THREE.Mesh(mergeG(parts), M.deck);
  mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
}

/* ---------- радио ---------- */
async function buildRadio(cfg, M, rnd) {
  const g = new THREE.Group(), W = 3.75, H = 2.55, D = 1.20, yb = 0.10, zf = D / 2;
  g.position.set(cfg.x, cfg.y, cfg.z); g.scale.setScalar(cfg.s);
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 5, 0.24), M.radioWood); body.position.y = yb + H / 2; body.castShadow = body.receiveShadow = true; g.add(body);
  // короткие войлочные ножки
  const feet = []; for (const [fx, fz] of [[-1.34, 0.36], [1.34, 0.36], [-1.34, -0.36], [1.34, -0.36]]) { const f = new THREE.CylinderGeometry(0.15, 0.17, 0.10, 14); f.translate(fx, 0.05, fz); feet.push(f); }
  const feetMesh = new THREE.Mesh(mergeG(feet), M.radioFeet); feetMesh.castShadow = feetMesh.receiveShadow = true; g.add(feetMesh);
  await breath();
  // динамик: центр решётки, латунное кольцо, шкала, ручка настройки
  const gx = -0.68, gy = 1.50, R = 1.08;
  const dx = 1.16, dy = 1.98;
  const brass = [];
  { const r = new THREE.TorusGeometry(R + 0.022, 0.055, 6, 36); r.translate(gx, gy, zf + 0.012); brass.push(r); }
  { const f = new RoundedBoxGeometry(1.14, 0.62, 0.07, 3, 0.07); f.translate(dx, dy, zf + 0.012); brass.push(f); }
  { const k = new THREE.CylinderGeometry(0.17, 0.19, 0.15, 22).rotateX(JUMP); k.translate(dx, 1.31, zf + 0.05); brass.push(k); const kc = new THREE.CylinderGeometry(0.105, 0.13, 0.05, 18).rotateX(JUMP); kc.translate(dx, 1.31, zf + 0.13); brass.push(kc); }
  { const plate = new THREE.CylinderGeometry(0.22, 0.22, 0.02, 20).rotateX(JUMP); plate.translate(dx, 1.31, zf + 0.005); brass.push(plate); }
  const brassMesh = new THREE.Mesh(mergeG(brass), M.brass); brassMesh.castShadow = brassMesh.receiveShadow = true; g.add(brassMesh);
  await breath();
  // лицо шкалы и стрелка
  const faceMat = new THREE.MeshStandardMaterial({ map: M.dialTex, roughness: 0.9, metalness: 0 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.48), faceMat); face.position.set(dx, dy, zf + 0.052); g.add(face);
  const pivot = new THREE.Group(); pivot.position.set(dx, dy - 0.22, zf + 0.062); g.add(pivot);
  { const n = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.40, 0.014, 1, 0.006), M.needle); n.position.y = 0.16; pivot.add(n); }
  await breath();
  // решётка из войлочных полос: плетение крест-накрест
  const grille = new THREE.Group(); grille.position.set(gx, gy, zf); g.add(grille);
  { const back = new THREE.Mesh(new THREE.CircleGeometry(R - 0.02, 36), M.grilleBack); back.position.z = 0.004; back.receiveShadow = true; grille.add(back); }
  {
    const Rs = R - 0.045, strips = [], step = 0.128, tone = [1.0, 0.92, 0.80], toneH = [0.84, 0.75, 0.60];
    for (let k = -8; k <= 8; k++) {
      const off = k * step; if (Math.abs(off) > Rs - 0.06) continue; const len = 2 * Math.sqrt(Rs * Rs - off * off);
      const gv = new RoundedBoxGeometry(0.078, len, 0.03, 1, 0.012); scaleUV(gv, 0.3, len * 0.9); paint(gv, tone[0], tone[1], tone[2]); gv.translate(off, 0, 0.020); strips.push(gv);
      const gh = new RoundedBoxGeometry(len, 0.078, 0.03, 1, 0.012); scaleUV(gh, len * 0.9, 0.3); paint(gh, toneH[0], toneH[1], toneH[2]); gh.translate(0, off, 0.040); strips.push(gh);
    }
    const weave = new THREE.Mesh(mergeG(strips), M.weave); weave.castShadow = true; weave.receiveShadow = true; grille.add(weave);
  }
  await breath();
  // четыре большие деревянные кнопки в тёмном гнезде
  const slot = new THREE.Mesh(new RoundedBoxGeometry(1.34, 0.46, 0.06, 2, 0.05), M.slot); slot.position.set(1.155, 0.60, zf + 0.008); slot.receiveShadow = true; g.add(slot);
  const buttons = [];
  for (let i = 0; i < 4; i++) {
    const bg = new THREE.Group(), x = 0.645 + i * 0.33, z0 = zf + 0.06; bg.position.set(x, 0.60, z0);
    const m = new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.34, 0.30, 3, 0.055), M.radioBtn); m.castShadow = m.receiveShadow = true; bg.add(m); g.add(bg);
    buttons.push({ group: bg, x, z0, z: z0, val: 0, goal: 0, v: 0, mesh: m }); if (i === 1) await breath();
  }
  return { group: g, body, grille, pivot, buttons, dx, dy, zf, gx, gy, R, hc: yb + H / 2 };
}

/* ---------- колышки ---------- */
function buildPegs(cfg, M, rnd) {
  const cols = cfg.cols, rows = cfg.rows, list = [], map = new Array(cols * rows).fill(null);
  const rH = 1 + (rnd() - 0.5) * 0.055, sxCor = cfg.hero[0] - 0.12;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = cfg.xg + (c + 0.5) * P, z = cfg.zg + (r + 0.5) * P, id = r * cols + c;
    // клетки под радиатором, катушкой, шарфом и клубком свободны от колышков
    if (cfg.carve && x < cfg.radio.x + 2.10 * cfg.radio.s && z < cfg.radio.z + 0.97 * cfg.radio.s) continue;
    if (Math.hypot(x - cfg.hero[0], z - cfg.hero[2]) < 1.10) continue;
    if (Math.abs(x - sxCor) < 0.41 && z > cfg.hero[2] - 0.25) continue;
    if (Math.hypot(x - cfg.ball[0], z - cfg.ball[1]) < 0.42) continue;
    if (cfg.screen) { // под стендом экрана колышки не ставятся: он стоит на деке
      const dx = x - cfg.screen.pos[0], dz = z - cfg.screen.pos[2], cs = Math.cos(cfg.screen.yaw), sn = Math.sin(cfg.screen.yaw), lx = cs * dx - sn * dz, lz = sn * dx + cs * dz, sc = cfg.screen.scale;
      if (Math.abs(lx) < 1.95 * sc + 0.24 && Math.abs(lz) < 0.31 * sc + 0.24) continue;
    }
    const k = list.length, col = new THREE.Color();
    const v = 1 + (rnd() - 0.5) * 0.085, cr = 1 + (rnd() - 0.5) * 0.03, cb = 1 + (rnd() - 0.5) * 0.07;
    col.setRGB(M.capTint[0] * v * cr, M.capTint[1] * v, M.capTint[2] * v * cb);
    const tiltX = (rnd() - 0.5) * 0.07, tiltZ = (rnd() - 0.5) * 0.07, rotY = rnd() * 2 * PI, hOff = (rnd() - 0.5) * 0.014, s = 1 + (rnd() - 0.5) * 0.05;
    const p = { k, id, r, c, x, z, col, base: col.clone(), tiltX, tiltZ, rotY, hOff, s, lane: LANE_COLS.indexOf(c), lift: 0, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, rotY, tiltZ)) };
    list.push(p); map[id] = p;
  }
  // откуда расходятся кольца: динамик радио, спроецированный на деку
  const sx = cfg.radio.x + (-0.68) * cfg.radio.s, sz = cfg.radio.z + 0.80 * cfg.radio.s;
  let dmax = 0, dmin = 1e9;
  for (const p of list) { const d = Math.hypot(p.x - sx, p.z - sz) / P; p.d = d; if (d > dmax) dmax = d; if (d < dmin) dmin = d; }
  // геометрия: точёная тёмная ножка и мягкая войлочная шляпка
  const nSeg = cfg.slim ? 5 : 6, cSeg = cfg.slim ? 8 : 10;
  const stem = new THREE.LatheGeometry([[0, 0], [0.086, 0.0], [0.088, 0.035], [0.056, 0.075], [0.074, 0.21], [0.058, 0.26], [0.072, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)), nSeg);
  const cap = new THREE.LatheGeometry([[0, 0], [0.170, 0], [0.195, 0.024], [0.180, 0.070], [0, CAP_H]].map(([x, y]) => new THREE.Vector2(x * (cfg.radius / 0.195), y)), cSeg);
  stem.translate(0, 0, 0); cap.translate(0, STEM_H, 0);
  const stems = new THREE.InstancedMesh(stem, M.stem, list.length), caps = new THREE.InstancedMesh(cap, M.cap, list.length);
  stems.castShadow = false; stems.receiveShadow = true; caps.castShadow = true; caps.receiveShadow = true;
  stems.frustumCulled = caps.frustumCulled = false; // колышки двигаются, а границу группы three считает один раз: у края экрана они пропадали
  for (let i = 0; i < list.length; i++) caps.setColorAt(i, list[i].base);
  caps.instanceColor.needsUpdate = true;
  stems.instanceMatrix.setUsage(THREE.DynamicDrawUsage); caps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const lastM = new Float32Array(list.length).fill(NaN), lastCol = new Float64Array(list.length).fill(-1);
  return { list, map, cols, rows, stems, caps, lastM, lastCol, source: { x: sx, z: sz }, dmax, dmin, pX: new Float32Array(list.length), pV: new Float32Array(list.length) };
}

/* ---------- катушка ---------- */
function buildSpool(M) {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.76, 0], [0.84, 0.012], [0.865, 0.045], [0.865, 0.085], [0.83, 0.115], [0.585, 0.125], [0.55, 0.14], [0.55, 0.36], [0.585, 0.375], [0.84, 0.385], [0.88, 0.415], [0.88, 0.445], [0.845, 0.46], [0.60, 0.46], [0, 0.46]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.LatheGeometry(prof, 26); scaleUV(body, 3, 1.6); body.computeVertexNormals();
  const m = new THREE.Mesh(body, M.spoolWood); m.position.y = DECK_Y - 0.002; m.castShadow = m.receiveShadow = true; g.add(m);
  const wrap = []; for (let i = 0; i <= 14; i++) { const u = i / 14, y = lerp(0.127, 0.372, u), r = 0.605 + 0.032 * Math.abs(Math.sin(u * PI * 4.5)); wrap.push(new THREE.Vector2(r, y)); }
  const w = new THREE.LatheGeometry(wrap, 22); scaleUV(w, 5, 1); w.computeVertexNormals();
  const wm = new THREE.Mesh(w, M.yarnWrap); wm.position.y = DECK_Y - 0.002; wm.castShadow = wm.receiveShadow = true; g.add(wm);
  return { group: g };
}

/* ---------- клубок и нить ---------- */
function buildBall(M, cfg, set) {
  const g = new THREE.Group(), R = 0.192;
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), M.yarnBall); s.scale.set(R, R * 0.97, R); s.position.y = R * 0.97; s.castShadow = s.receiveShadow = true; g.add(s);
  g.position.set(cfg.ball[0], DECK_Y, cfg.ball[1]);
  // нить: дуга с тремя опорными точками, буфер обновляется каждый кадр
  const N = 12, RAD = 5, pos = new Float32Array((N + 1) * RAD * 3), nor = new Float32Array((N + 1) * RAD * 3), idx = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < RAD; j++) { const a = i * RAD + j, b = i * RAD + (j + 1) % RAD, c = a + RAD, d = b + RAD; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
  const thread = new THREE.Mesh(geo, M.yarnThread); thread.frustumCulled = false; thread.castShadow = false;
  return { group: g, ball: s, thread, threadGeo: geo, R };
}
/** Квадратичная трубка: p0, p1 (управляющая), p2. Без выделений памяти в кадре. */
const TU = V(), T1 = V(), T2 = V(), T3 = V();
function updateTube(geo, p0, p1, p2, rad) {
  const P = geo.attributes.position.array, Nn = geo.attributes.normal.array, n = 12, r = 5;
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    TU.set(a * p0.x + b * p1.x + c * p2.x, a * p0.y + b * p1.y + c * p2.y, a * p0.z + b * p1.z + c * p2.z);
    T1.set(2 * (1 - u) * (p1.x - p0.x) + 2 * u * (p2.x - p1.x), 2 * (1 - u) * (p1.y - p0.y) + 2 * u * (p2.y - p1.y), 2 * (1 - u) * (p1.z - p0.z) + 2 * u * (p2.z - p1.z)).normalize();
    T2.set(0, 1, 0); if (Math.abs(T1.y) > 0.9) T2.set(1, 0, 0);
    T3.crossVectors(T1, T2).normalize(); T2.crossVectors(T3, T1).normalize();
    for (let j = 0; j < r; j++) { const ang = j / r * 2 * PI, cs = Math.cos(ang), sn = Math.sin(ang), nx = T2.x * cs + T3.x * sn, ny = T2.y * cs + T3.y * sn, nz = T2.z * cs + T3.z * sn; P[k] = TU.x + nx * rad; P[k + 1] = TU.y + ny * rad; P[k + 2] = TU.z + nz * rad; Nn[k] = nx; Nn[k + 1] = ny; Nn[k + 2] = nz; k += 3; }
  }
  geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
}

/* ---------- шарф: лента вдоль пути, вязка холстом, подтягивается за край ---------- */
const SC_N = 60, SC_M = 7;
function buildScarf(set, M, cfg) {
  const { hx, hz, sx } = set, zf = cfg.deck.z1, hs = cfg.hero[1];
  const pts = [
    V(sx - 0.02, hs + 0.56, hz + 0.93), V(sx, hs + 0.30, hz + 1.02), V(sx, hs - 0.08, hz + 1.26), V(sx, DECK_Y + 0.105, hz + 1.55),
    V(sx, DECK_Y + 0.044, hz + 2.15), V(sx, DECK_Y + 0.042, zf - 1.15), V(sx, DECK_Y + 0.042, zf - 0.16),
    V(sx, DECK_Y + 0.036, zf + 0.028), V(sx, DECK_Y - 0.020, zf + 0.058), V(sx, DECK_Y - 0.105, zf + 0.062), V(sx, DECK_Y - 0.190, zf + 0.056),
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const base = new Float32Array(SC_N * 3), tan = new Float32Array(SC_N * 3), nor = new Float32Array(SC_N * 3), arc = new Float32Array(SC_N), w1 = new Float32Array(SC_N), w2 = new Float32Array(SC_N);
  let len = 0, prev = curve.getPoint(0);
  for (let i = 0; i < SC_N; i++) {
    const u = i / (SC_N - 1), p = curve.getPointAt(u), t = curve.getTangentAt(u).normalize(); if (i) len += p.distanceTo(prev); prev = p;
    base[i * 3] = p.x; base[i * 3 + 1] = p.y; base[i * 3 + 2] = p.z; arc[i] = len;
    tan[i * 3] = t.x; tan[i * 3 + 1] = t.y; tan[i * 3 + 2] = t.z;
    const nl = Math.hypot(t.z, t.y) || 1; nor[i * 3] = 0; nor[i * 3 + 1] = t.z / nl; nor[i * 3 + 2] = -t.y / nl;
    w1[i] = clamp((p.y - (DECK_Y + 0.05)) / 0.55, 0, 1); w1[i] = w1[i] * w1[i] * (3 - 2 * w1[i]);
    w2[i] = Math.max(clamp((p.z - (zf - 0.10)) / 0.10, 0, 1) * clamp((DECK_Y + 0.06 - p.y) / 0.06, 0, 1), clamp((len - (len - 0.6)) / 0.6, 0, 1) * 0);
  }
  // последний отрезок за краем: вес свободного конца растёт к низу
  const iLip = (() => { for (let i = 0; i < SC_N; i++) if (base[i * 3 + 2] > zf) return i; return SC_N - 1; })();
  for (let i = 0; i < SC_N; i++) w2[i] = clamp((i - iLip + 1) / Math.max(4, SC_N - iLip), 0, 1);
  const pos = new Float32Array(SC_N * SC_M * 3), uvs = new Float32Array(SC_N * SC_M * 2), idx = [];
  for (let i = 0; i < SC_N; i++) for (let j = 0; j < SC_M; j++) { const u = j / (SC_M - 1) * 2 - 1; uvs[(i * SC_M + j) * 2] = (u * 0.5 + 0.5) * 1.25; uvs[(i * SC_M + j) * 2 + 1] = arc[i] * 8; }
  for (let i = 0; i < SC_N - 1; i++) for (let j = 0; j < SC_M - 1; j++) { const a = i * SC_M + j, b = a + 1, c = a + SC_M, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); geo.setIndex(idx);
  geo.computeVertexNormals();
  const tex = M.knitMap.clone(), bmp = M.knitBump.clone(); tex.needsUpdate = bmp.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ map: tex, bumpMap: bmp, bumpScale: 2.2, roughness: 0.96, metalness: 0, side: THREE.DoubleSide, color: '#ffffff' });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  return { mesh, geo, mat, tex, bmp, base, tan, nor, arc, w1, w2, len, halfW: 0.31, pts };
}
/** Перестраивает ленту шарфа: подъём у спиц, запаздывание конца, лёгкая волна. */
function updateScarf(sc, scroll, lift, endLag, T) {
  const pos = sc.geo.attributes.position.array, M = SC_M, hw0 = sc.halfW;
  for (let i = 0; i < SC_N; i++) {
    const u1 = sc.w1[i] * lift, u2 = sc.w2[i] * endLag, s = sc.arc[i], by = sc.base[i * 3 + 1];
    // у спиц лента собрана уже, к деке расправляется; верхний край провисает дугой от точки вязки
    const hw = hw0 * (0.58 + 0.42 * ss(s, 0.0, 1.15)), droop = 0.075 * clamp((by - DECK_Y - 0.10) / 0.55, 0, 1);
    const wave = 0.007 * Math.sin(s * 5.2 - T * 1.1) * (0.3 + 0.7 * (1 - sc.w1[i])) + 0.006 * Math.sin(s * 2.1 + T * 0.7);
    const cx = sc.base[i * 3] + 0.014 * Math.sin(s * 3 + T * 0.9) * (0.5 + 0.5 * u1) - 0.028 * u2 * (0.5 - 0.5 * Math.cos(s * 9)),
      cy = by + 0.085 * u1 + 0.060 * u2 + wave * 0.4,
      cz = sc.base[i * 3 + 2] - 0.018 * u1 + 0.030 * u2;
    const nx = sc.nor[i * 3], ny = sc.nor[i * 3 + 1], nz = sc.nor[i * 3 + 2];
    for (let j = 0; j < M; j++) {
      const u = j / (M - 1) * 2 - 1, k = (i * M + j) * 3, off = -0.022 * u * u + wave + 0.013 * Math.sin(s * 6.5 + u * 2.2 + T * 0.9) * (1 - u * u) * 0.6 - droop * u * u;
      pos[k] = cx + hw * u; pos[k + 1] = cy + ny * off; pos[k + 2] = cz + nz * off;
    }
  }
  sc.geo.attributes.position.needsUpdate = true; sc.geo.computeVertexNormals();
  sc.tex.offset.y = -scroll; sc.bmp.offset.y = -scroll;
}

/* ---------- наушники ---------- */
async function buildHeadphones(hero, M) {
  const hp = new THREE.Group(); hp.visible = false; hero.head.add(hp);
  const yc = 0.70;
  // подушечки из кожи повторяют изгиб головы: контактное кольцо посередине между радиусами эллипсоида по y и z
  const padProf = [[0.145, 0.884], [0.20, 0.870], [0.25, 0.854], [0.30, 0.834], [0.35, 0.810], [0.40, 0.7805], [0.425, 0.795], [0.438, 0.845], [0.440, 0.905], [0.430, 0.965], [0.405, 1.005], [0.360, 1.020], [0.30, 1.020]].map(([x, y]) => new THREE.Vector2(x, y));
  const padR = new THREE.LatheGeometry(padProf, 18).rotateZ(-JUMP); padR.translate(0, yc, 0);
  const seamR = new THREE.TorusGeometry(0.434, 0.014, 6, 24).rotateY(JUMP); seamR.translate(0.938, yc, 0);
  const padsGeo = mergeG([padR, seamR, padR.clone().rotateY(PI), seamR.clone().rotateY(PI)]);
  const cupProf = [[0, 1.245], [0.10, 1.248], [0.22, 1.238], [0.33, 1.208], [0.41, 1.160], [0.452, 1.10], [0.454, 1.055], [0.43, 1.015], [0.40, 0.985]].map(([x, y]) => new THREE.Vector2(x, y));
  const cupR = new THREE.LatheGeometry(cupProf, 18).rotateZ(-JUMP); cupR.translate(0, yc, 0);
  const cupL = cupR.clone().rotateY(PI);
  const cups = new THREE.Group(); hp.add(cups);
  const pads = new THREE.Mesh(padsGeo, M.leather); pads.castShadow = pads.receiveShadow = true;
  const cupsM = new THREE.Mesh(mergeG([cupR, cupL]), M.cupWood); cupsM.castShadow = cupsM.receiveShadow = true;
  cups.add(pads, cupsM);
  await breath();
  // строчка по подушечкам (едет вместе с чашками)
  const st = [];
  for (const sgn of [1, -1]) { for (let i = 0; i < 14; i++) {
    const a = i / 14 * 2 * PI, g = new THREE.CapsuleGeometry(0.0085, 0.045, 3, 6).rotateZ(JUMP);
    g.rotateX(a); g.translate(sgn * 0.938, yc + Math.cos(a) * 0.438, Math.sin(a) * 0.438); st.push(g);
  } await breath(); }
  const padSt = new THREE.Mesh(mergeG(st), M.thread); padSt.castShadow = false; cups.add(padSt);
  await breath();
  // обод: кожаная лента по голове, повторяет и сжатие
  const bandPts = [[-1.03, 1.13], [-0.92, 1.17], [-0.80, 1.29], [-0.62, 1.40], [-0.36, 1.50], [0, 1.545], [0.36, 1.50], [0.62, 1.40], [0.80, 1.29], [0.92, 1.17], [1.03, 1.13]];
  const band = new THREE.Mesh(bandGeo(bandPts, 0.105, 0.030, 32, 6), M.bandLeather); band.castShadow = band.receiveShadow = true; hp.add(band);
  await breath();
  // строчка по ободу и латунные ползунки
  const bst = [], curve = new THREE.CatmullRomCurve3(bandPts.map(([x, y]) => V(x, y, 0)));
  for (let i = 0; i < 22; i++) {
    const u = 0.04 + i / 21 * 0.92, p = curve.getPoint(u), t = curve.getTangent(u), n = V(-t.y, t.x, 0);
    const g = new THREE.CapsuleGeometry(0.009, 0.045, 3, 6).rotateZ(JUMP); const ang = Math.atan2(t.y, t.x); g.rotateZ(ang); g.translate(p.x + n.x * 0.032, p.y + n.y * 0.032, 0); bst.push(g);
    if (i === 10) await breath();
  }
  const bandSt = new THREE.Mesh(mergeG(bst), M.thread); bandSt.castShadow = false; hp.add(bandSt);
  await breath();
  const sl = [];
  for (const sgn of [1, -1]) {
    const b = new RoundedBoxGeometry(0.062, 0.27, 0.092, 2, 0.022); b.rotateZ(sgn * 0.42); b.translate(sgn * 1.045, 1.145, 0); sl.push(b);
    for (const z of [-0.12, 0.12]) { const r = new THREE.SphereGeometry(0.026, 10, 8); r.translate(sgn * 1.215, 0.70, z); sl.push(r); }
  }
  const sliders = new THREE.Mesh(mergeG(sl), M.brass); sliders.castShadow = true; hp.add(sliders);
  return { group: hp, cups, cupLift: 0, probes: [V(1.10, yc, 0), V(-1.10, yc, 0), V(0, 1.55, 0)] };
}

/* ---------- спицы ---------- */
const TIP = 0.56; // короче, чем до подбородка: длинные кончики проходили сквозь голову
function buildNeedles(M) {
  const Ltot = 1.224 + TIP; // от ручки до перекрестья и дальше до кончика
  const prof = [[0, 0], [0.052, 0], [0.072, 0.02], [0.058, 0.055], [0.038, 0.10], [0.036, 0.60], [0.031, 1.22], [0.022, Ltot - 0.26], [0.012, Ltot - 0.06], [0.004, Ltot - 0.004], [0, Ltot]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(prof, 10);
  const mk = () => { const m = new THREE.Mesh(geo, M.needleWood); m.castShadow = m.receiveShadow = true; return m; };
  return { a: mk(), b: mk() };
}

/* ---------- сборка мира ---------- */
export async function makeNasluh({ stage, phone = stage.phone, hero }) {
  const own = [], rnd = seeded(20261225);
  await breath();
  const loadTex = (url, srgb, rx = 1, ry = rx) => { let ok; own.push(new Promise((r) => { ok = r; })); const t = new THREE.TextureLoader().load(url, ok, undefined, ok); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const W = { col: loadTex(woodColUrl, true), rough: loadTex(woodRoughUrl, false), nor: loadTex(woodNorUrl, false) };
  await breath();
  const dialTex = canvasTex(dialDraw, 300, 128, true);
  await breath();
  const knitMap = canvasTex(knitDraw(false), 512, 128, true), knitBump = canvasTex(knitDraw(true), 512, 128, false);
  knitMap.flipY = knitBump.flipY = false; // строки вязки идут от спиц вниз, к переднему краю
  await breath();
  const windMap = canvasTex(windDraw(false), 128, 128, true), windBump = canvasTex(windDraw(true), 128, 128, false);
  await breath();
  // стрелка шкалы и латунь
  const brass = new THREE.MeshStandardMaterial({ color: '#c8953c', metalness: 1, roughness: 0.35, envMap: stage.scene.environment, envMapIntensity: 1.0 });
  const leather = new THREE.MeshStandardMaterial({ color: '#432d23', roughness: 0.62, metalness: 0 });
  const bandLeather = new THREE.MeshStandardMaterial({ color: '#4e3327', roughness: 0.66, metalness: 0 });
  const thread = hero.materials.thread;
  const capTint = feltLin('#F2C653'), laneLin = LANE_TINT.map(feltLin);
  const woodFrom = (hex, more) => { const t = tintFor(hex), m = new THREE.MeshStandardMaterial({ map: W.col, roughnessMap: W.rough, normalMap: W.nor, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 1.0, metalness: 0, ...more }); m.color.setRGB(t[0], t[1], t[2]); return m; };
  const M = {
    deck: new THREE.MeshStandardMaterial({ map: W.col, roughnessMap: W.rough, normalMap: W.nor, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 1.0, vertexColors: true }),
    deckTint: tintFor('#A96830'),
    radioWood: woodFrom('#754326', { normalScale: new THREE.Vector2(0.5, 0.5) }),
    radioBtn: woodFrom('#9a6236'),
    spoolWood: hero.materials.wood, needleWood: hero.materials.wood,
    radioFeet: null, stem: woodFrom('#4a2c18'), cap: null, brass, leather, bandLeather, thread, dialTex, needle: new THREE.MeshStandardMaterial({ color: '#b9432d', roughness: 0.55, metalness: 0 }),
    grilleBack: new THREE.MeshStandardMaterial({ color: '#33200f', roughness: 0.95, metalness: 0 }),
    slot: new THREE.MeshStandardMaterial({ color: '#2b190e', roughness: 0.9, metalness: 0 }),
    weave: null, cupWood: woodFrom('#8a5730', { normalScale: new THREE.Vector2(0.4, 0.4) }),
    capTint, laneLin,
    yarnWrap: new THREE.MeshStandardMaterial({ map: windMap, bumpMap: windBump, bumpScale: 1.6, roughness: 0.95 }),
    yarnBall: new THREE.MeshStandardMaterial({ map: windMap.clone(), bumpMap: windBump.clone(), bumpScale: 1.2, roughness: 0.95 }),
    yarnThread: new THREE.MeshStandardMaterial({ color: '#c8503a', roughness: 0.92 }),
    knitMap, knitBump,
  };
  M.yarnBall.map.repeat.set(3, 2); M.yarnBall.bumpMap.repeat.set(3, 2); M.yarnBall.map.needsUpdate = M.yarnBall.bumpMap.needsUpdate = true;
  let feltMat;
  const sets = {};
  const state = {
    active: null, loopOn: false, loopT: 0, loops: 0, row: 0, rowCount: 0, introDone: false, leaving: false, gaze: 'stitch', glance: null, nextViewer: 0, nodT0: 0,
    liftBuf: new Float32Array(0), bounceClicks: [],
  };
  let knitLoop = null, knitGain = 0.2, ringC1 = null, ringC2 = null, ringR1 = 0, ringR2 = 0;

  async function makeSet(name) {
    const cfg = CFG[name], hx = cfg.hero[0], hy = cfg.hero[1], hz = cfg.hero[2], S = 1.2;
    const group = new THREE.Group(); group.visible = false;
    const deckMesh = await buildDeck(cfg, M, rnd); group.add(deckMesh); await breath();
    const pegs = buildPegs({ ...cfg, slim: name === 'phone', hero: cfg.hero }, M, rnd); group.add(pegs.stems, pegs.caps); await breath();
    const radio = await buildRadio(cfg.radio, M, rnd); group.add(radio.group); await breath();
    const spool = buildSpool(M); spool.group.position.set(hx, 0, hz); group.add(spool.group); await breath();
    const ball = buildBall(M, cfg, null); group.add(ball.group, ball.thread); await breath();
    const set = {
      name, cfg, group, deckMesh, pegs, radio, spool, ball, hx, hy, hz, S,
      C: V(hx, hy + S * 0.70, hz + S * 0.80), sx: hx - 0.12,
      cup: 0, roll: 0, // фазы подёргиваний
      scarf: null, scarfClicks: [], hpClicks: [], rollClicks: [], bursts: [], waves: [], press: [], lanes: { on: false, t0: 0 },
      buttonPress: [], rockPress: [], buttonCount: 0, needlePress: [],
    };
    set.scarf = await buildScarf(set, M, cfg); group.add(set.scarf.mesh); await breath();
    set.scarfScroll = new Glide(0);
    set.cupKey = { ts: [0, 0.55, 1.05, 1.28, 1.50], vs: [0, 1, -0.10, 0.02, 0] };
    set.scarfKey = { ts: [0, 0.60, 1.15, 1.40, 1.62], vs: [0, 1, -0.12, 0.03, 0] };
    set.rollKey = { ts: [0, 0.50, 1.00, 1.22], vs: [0, 1, -0.12, 0] };
    // три дорожки: колонки LANE_COLS, волна идёт от дальнего края к переднему
    set.laneCells = pegs.list.filter((p) => p.lane >= 0);
    set.laneCols = LANE_TINT.map((h) => { const c = new THREE.Color(); c.setRGB(...feltLin(h)); return c; });
    set.anchor = pegs.list.reduce((b, p) => { const d = Math.hypot(p.x - (hx + 0.9), p.z - (hz + 1.4)); return (!b || d < b.dd) ? { p, dd: d } : b; }, null)?.p ?? pegs.list[0];
    // опорные колышки для проб: ближний к динамику, средние и дальний; нажатый колышек и соседи в пробы не входят
    const sorted = pegs.list.slice().sort((a, b) => a.d - b.d).filter((p) => Math.hypot(p.x - set.anchor.x, p.z - set.anchor.z) > 0.9);
    set.probePegs = [0.12, 0.4, 0.66, 0.9].map((f) => sorted[Math.floor(sorted.length * f)]);
    // редкие колышки для тихого каскада по фронту: без него на один фронт пришлось бы слишком много попаданий
    const byD = pegs.list.slice().sort((a, b) => a.d - b.d), pick = (fs) => fs.map((f) => byD[Math.min(byD.length - 1, Math.floor(byD.length * f))]).filter((q, i, a) => a.indexOf(q) === i);
    set.ringPegs = pick([0.15, 0.42, 0.68, 0.9]); set.burstPegs = pick([0.25, 0.62, 0.88]);
    return set;
  }

  const hooks = {
    async build(kit) {
      feltMat = kit.feltMat;
      M.radioFeet = feltMat('#4a2c1a', 0.5); M.cap = feltMat('#ffffff', 0.8, { roughness: 0.98 }); M.weave = feltMat('#ffffff', 0.85, { vertexColors: true });
      await breath();
      for (const n of ['wide', 'phone']) { sets[n] = await makeSet(n); kit.root.add(sets[n].group); await breath(); }
      // наушники и спицы живут на герое и в корне мира
      const hp = await buildHeadphones(hero, M); hp.group.visible = false; // фигурка одна на все миры: наушники видны только здесь
      await breath();
      const needles = buildNeedles(M); kit.root.add(needles.a, needles.b);
      Object.assign(state, { hp, needles, needleA: needles.a, needleB: needles.b });
      return { debug: { sets, state, M, cfg: CFG, O: kit.O } };
    },
    layout(d) {
      const S = d ? sets.wide : sets.phone, prev = state.active;
      for (const n of ['wide', 'phone']) sets[n].group.visible = sets[n] === S;
      state.active = S;
      if (prev !== S && prev && world.active) {
        hero.root.position.set(S.hx, S.hy, S.hz); hero.root.rotation.set(0, 0, 0); hero.still();
        if (!state.leaving) S.scarfScroll.set(state.rowCount);
      }
      state.liftBuf = new Float32Array(S.pegs.list.length);
    },
    swapped(inside) {
      const S = state.active; state.hp.group.visible = inside; ringC1 = ringC2 = null; shotTimes.length = 0;
      if (inside) { hero.root.position.set(S.hx, S.hy, S.hz); hero.root.rotation.set(0, 0, 0); }
      else { knitLoop = null; resetVisit(); }
    },
    ambient() {
      knitGain = 0.2; knitLoop = sfx.loop('R30', { gain: knitGain });
      return [knitLoop];
    },
    intro(k = 1) {
      const S = state.active;
      // Вернулись с полпути выхода, пока мир ещё открыт: продолжаем с текущего состояния, без сброса петли.
      if (state.introDone && world.active) {
        state.leaving = false; state.gaze = 'stitch'; state.glance = null; state.nextViewer = T + 4.3;
        state.ringFadeGlide.to(1, 0.45);
        return [[0.3, () => { if (!state.glance) hero.look(0.04, -0.42, 0.62); }]];
      }
      state.leaving = false; state.introDone = false; state.loopOn = true; state.loopT = 0; state.loops = 0; state.rowCount = 0; state.row = 0; state.gaze = 'intro'; state.glance = null;
      state.ringFade = 1; state.ringFadeGlide.set(1);
      S.scarfScroll.set(0); S.scarfClicks.length = 0; S.hpClicks.length = 0; S.rollClicks.length = 0; S.waves.length = 0; S.press.length = 0; S.bursts.length = 0; S.lanes.on = false; laterList.length = 0; S.buttonCount = 0; S.pegs.pX.fill(0); S.pegs.pV.fill(0);
      for (const b of S.radio.buttons) { b.val = 0; b.v = 0; b.goal = 0; b.z = b.z0; }
      bodyApply(0, 0, 0);
      return [
        [-0.50, () => { hero.arms.grow.set(1); bodyApply(T, 0, 0); }], // руки уже держат спицы, как только камера вынырнула из войлока (кадр закрыт пеленой)
        [0.00, () => hero.look(0.30, -0.12, 0.8)],      // взгляд на чашку и левую руку
        [0.20, () => pressButton(S, 0, true)],          // первое кольцо открывает радио, пока камера встаёт
        [0.22, () => { S.hpClicks.push(T); sound('R12', { gain: 0.5, rate: 0.94 }); }], // ладонь поправляет чашку
        [0.42, () => state.reachL.to(0, 0.5)],          // рука уходит от чашки к спице
        [0.66, () => hero.look(0.04, -0.42, 0.62)],
        [0.86, () => { state.nodT0 = T; state.loops = 0; state.rowCount = 0; state.row = 0; S.scarfScroll.set(0); state.introDone = true; state.gaze = 'stitch'; state.nextViewer = T + 4.3; }], // первая петля и кивок
      ];
    },
    outro() {
      state.leaving = true;
      return [[0.12, () => state.ringFadeGlide.to(0, 0.8)]]; // кольца затихают, пока камера поднимается в войлок
    },
    finish() {
      const S = state.active;
      state.reachR.set(1); state.reachL.set(0); state.loopOn = true; state.introDone = true; state.loopT = 0.62; state.loops = 0; state.rowCount = 0; state.row = 0; state.gaze = 'stitch'; state.glance = null; state.nodT0 = T - 0.6; state.nextViewer = T + 4.3;
      S.scarfScroll.set(0); state.leaving = false; state.ringFade = 1; state.ringFadeGlide.set(1);
      bodyApply(T, 0, 0);
    },
    live(dt, Tw, mode) { live(dt, Tw, mode); },
    probes(off, api) { return probes(off); },
    poke(name, x) { return poke(name, x); },
    pick(test, boxed) { return hookPick(test, boxed); },
  };

  await breath();
  const world = await makeWorld({
    stage, phone, hero, island: 'nasluh', seed: 59,
    felt: '#eab438', wallFelt: '#eab438', veil: [0.957, 0.718, 0.23],
    joint: { at: [7.3, 1.2, 4.25], to: [7.15, 0.2, 3.1] },
    heroPlace: { pos: CFG[stage.camera.aspect > 0.9 ? 'wide' : 'phone'].hero, s: 1.2 },
    view: (aspect) => aspect > 0.9 ? { at: [0.5, 9.7, 16.6], to: [0.5, 1.95, 0.35], fov: 30 } : uprightTablet() ? tabletFrame({ at: [0, 10.238, 24.563], to: [0, -0.75, 1], fov: 36 }, [10, 69, 365, 468], innerHeight - 333) : (() => { const k = Math.max(1, 0.4618 / aspect), at = [0, 10.238, 24.563], to = [0, -0.75, 1]; return { at: to.map((v, i) => v + (at[i] - v) * k), to, fov: 36 }; })(),
    word, wordColor: '#fff0cc', stitchColor: '#754326',
    wordPlace: (d) => CFG[d ? 'wide' : 'phone'].word,
    shot, screenPlace: (d) => CFG[d ? 'wide' : 'phone'].screen,
    hooks,
  });
  world.ready = Promise.all([world.ready, ...own]);
  const O = world.debug.O;
  state.reachR = new Glide(0); state.reachL = new Glide(1); state.ringFade = 1; state.ringFadeGlide = new Glide(1);
  // Начальное состояние до входа
  hooks.layout(stage.camera.aspect > 0.9);

  /* ---------- кнопки и кольца ---------- */
  const shotTimes = [];
  function sound(id, o) { // не больше 14 одиночных звуков в секунду
    for (let i = shotTimes.length - 1; i >= 0; i--) if (T - shotTimes[i] >= 1) shotTimes.splice(i, 1);
    if (shotTimes.length >= 14) return;
    shotTimes.push(T); sfx.play(id, o);
  }
  const pegPan = (S, p) => clamp((p.x - (S.cfg.deck.x0 + S.cfg.deck.x1) / 2) / ((S.cfg.deck.x1 - S.cfg.deck.x0) / 2) * 0.4, -0.4, 0.4);
  function waveNear(S, p) {
    const near = S.pegs.list.filter((q) => q !== p && Math.hypot(q.x - p.x, q.z - p.z) / P < WAVE_R).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    return [0.12, 0.45, 0.78].map((f) => near[Math.floor(near.length * f)]).filter((q, i, a) => q && a.indexOf(q) === i).map((q) => ({ q, wd: Math.hypot(q.x - p.x, q.z - p.z) / P }));
  }
  function pressButton(S, idx, quiet) {
    if (idx < 0 || idx > 3) idx = 0;
    const b = S.radio.buttons[idx], now = T;
    sound('R29', { gain: quiet ? 0.46 : 0.64, rate: 0.94 + 0.04 * idx, pan: -0.3 });
    sound('R31', { gain: quiet ? 0.32 : 0.5, rate: 0.9 + 0.025 * idx, pan: -0.3, delay: BURST_AT });
    b.goal = 1; b.goalT = now;
    S.buttonPress.push(now); S.rockPress.push(now); S.needlePress.push(now);
    if (S.buttonPress.length > 5) S.buttonPress.shift();
    if (S.rockPress.length > 4) S.rockPress.shift();
    if (S.needlePress.length > 4) S.needlePress.shift();
    later(now + BURST_AT, () => S.bursts.push({ t0: T, hit: 0 }));
    if (!quiet) { // нажатия зрителя считаются: любые четыре подряд поднимают три дорожки
      S.buttonCount++;
      if (S.buttonCount % 4 === 0) later(now + 0.22, () => {
        S.lanes.on = true; S.lanes.t0 = T;
        const g = state.ringFade;
        if (g > 0.08) { sound('R31', { gain: 0.3 * g, rate: 0.86, pan: -0.25 }); sound('R29', { gain: 0.2 * g, rate: 0.9, pan: -0.2 }); }
      });
    }
  }
  const laterList = [];
  const later = (t, f) => { laterList.push({ t, f }); };
  function resetVisit() {
    laterList.length = 0;
    state.loopOn = false; state.loopT = 0; state.loops = 0; state.rowCount = 0; state.row = 0; state.introDone = false; state.leaving = false; state.gaze = 'intro'; state.glance = null;
    state.ringFade = 1; state.ringFadeGlide.set(1);
    state.reachR.set(1); state.reachL.set(1);
    state.bounceClicks.length = 0; state.hp.cups.position.set(0, 0, 0); hero.root.rotation.set(0, 0, 0); hero.squash(0.003 * Math.sin(1));
    for (const n of ['wide', 'phone']) {
      const S = sets[n];
      S.scarfClicks.length = 0; S.hpClicks.length = 0; S.rollClicks.length = 0; S.bursts.length = 0; S.waves.length = 0; S.press.length = 0; S.lanes.on = false;
      S.pegs.pX.fill(0); S.pegs.pV.fill(0);
      S.buttonPress.length = 0; S.rockPress.length = 0; S.needlePress.length = 0; S.buttonCount = 0;
      S.scarfScroll.set(0);
      for (const b of S.radio.buttons) { b.val = 0; b.v = 0; b.goal = 0; b.z = b.z0; }
    }
  }

  const pegMat = new THREE.Matrix4(), tV = V(), tS = V();
  const rockE = new THREE.Euler(), rockX = V(), rockZ = V();
  let T = 0;

  /* ---------- покадровая жизнь мира ---------- */
  // На узком экране набор ставит стенд вниз по центру; возвращаем его в точку из таблицы совета.
  function syncScreen() {
    const sc = world.debug.screen, cfg = CFG.phone.screen;
    sc.home.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]); sc.yaw = cfg.yaw; sc.root.scale.setScalar(cfg.scale);
    sc.root.position.set(cfg.pos[0], cfg.pos[1] + Math.max(0, sc.hop.x), cfg.pos[2]);
    sc.root.rotation.y = cfg.yaw + sc.spin.x;
  }
  function bodyApply(Tw, lift, bounce) {
    // Дыхание, кивок корпуса с запаздыванием 100 мс и отклик на нажатия; сжатие приходит в hero.update на следующем кадре.
    const breath = 0.008 * Math.sin(Tw * (2 * PI / 4.6)) + 0.003 * Math.sin(Tw * (2 * PI / 1.7) + 1);
    const backPhase = state.introDone ? ((((Tw - NOD_LAG) - state.nodT0) % NOD_T) + NOD_T) % NOD_T : -1;
    const nodLag = backPhase >= 0 && backPhase < NOD_LEN ? bump(backPhase / NOD_LEN) : 0;
    hero.squash(breath + 0.032 * bounce - 0.012 * lift);
    hero.root.rotation.set(BODY_AMP * nodLag + 0.018 * bounce, 0, 0.012 * Math.sin(Tw * 0.6));
    hero.root.updateMatrixWorld(true);
  }
  function live(dt, Tw, mode) {
    T = Tw;
    const S = state.active;
    if (stage.camera.aspect <= 0.9) syncScreen();
    // отложенные события
    for (let i = 0; i < laterList.length;) { if (laterList[i].t <= T) { const e = laterList.splice(i, 1)[0]; e.f(); } else i++; }
    state.ringFade = state.ringFadeGlide.update(dt);
    const fade = state.ringFade;
    // петля вязания
    if (state.loopOn) {
      state.loopT += dt;
      if (state.loopT >= LOOP) {
        state.loopT -= LOOP; state.loops++;
        if (state.row < 6) state.row++;
        if (state.row >= 6 && state.loops % 6 === 0) {
          state.rowCount++; state.row = 0;
          S.scarfScroll.to(state.rowCount, 0.62);
          if (state.rowCount % 3 === 0) { const g = state.rowCount / 3; startGlance(g % 3 === 0 ? 'viewer' : 'radio', g % 3 === 0 ? 1.0 : 1.35); }
        }
      }
    }
    // вязание: громкость петли чуть растёт на «вытянуть»
    if (knitLoop && state.loopOn) {
      const kg = 0.2 + 0.08 * bump((state.loopT - 0.55) / 0.40);
      if (Math.abs(kg - knitGain) > 0.01) { knitGain = kg; knitLoop.set(kg, 1); }
    }
    // взгляд и кивок
    let gy = 0.04, gp = -0.42, gtime = 0.62;
    if (state.gaze === 'intro') { gy = 0.14; gp = -0.26; }
    else if (state.glance) {
      if (T >= state.glance.until) state.glance = null;
      else { gy = state.glance.kind === 'radio' ? -0.88 : 0.06; gp = state.glance.kind === 'radio' ? -0.06 : 0.07; gtime = 0.62; }
    }
    if (!state.glance && state.introDone && !state.leaving && T >= state.nextViewer) { startGlance('viewer', 0.95); state.nextViewer = T + 10.5 + 3.5 * rnd(); gy = 0.06; gp = 0.07; gtime = 0.62; }
    const nodPhase = state.introDone ? ((T - state.nodT0) % NOD_T + NOD_T) % NOD_T : -1;
    const nod = nodPhase >= 0 && nodPhase < NOD_LEN ? bump(nodPhase / NOD_LEN) : 0;
    hero.look(gy, gp - NOD_AMP * nod, gtime);
    // вступление: подъём рук к спицам
    state.reachR.update(dt); const kl = state.reachL.update(dt);
    // шарф, наушники, клубок: подёргивания считаются гладкими кривыми
    const scroll = S.scarfScroll.update(dt);
    const lift = pulses(S.scarfKey, S.scarfClicks, T), endLag = pulses(S.scarfKey, S.scarfClicks, T - 0.18);
    while (S.scarfClicks.length && T - S.scarfClicks[0] > 1.95) S.scarfClicks.shift();
    updateScarf(S.scarf, scroll, lift, endLag, T);
    const cupV = pulses(S.cupKey, S.hpClicks, T);
    while (S.hpClicks.length && T - S.hpClicks[0] > 1.75) S.hpClicks.shift();
    state.hp.cups.position.set(0, 0.042 * cupV, 0);
    const roll = pulses(S.rollKey, S.rollClicks, T);
    while (S.rollClicks.length && T - S.rollClicks[0] > 1.5) S.rollClicks.shift();
    const bdx = S.cfg.ball[0] - S.hx, bdz = S.cfg.ball[1] - S.hz, bl = Math.hypot(bdx, bdz) || 1;
    S.ball.group.position.x = S.cfg.ball[0] + bdx / bl * 0.20 * roll; S.ball.group.position.z = S.cfg.ball[1] + bdz / bl * 0.20 * roll;
    S.ball.ball.rotation.set(bdz / bl * 0.20 * roll / 0.19, 0, -bdx / bl * 0.20 * roll / 0.19);
    // радио: кнопки, качание, стрелка, диффузор
    for (const b of S.radio.buttons) {
      if (b.goal === 1 && T - b.goalT > 0.16) b.goal = 0;
      const w = 2 * PI / T_RAD * 0.75, h = dt / 2;
      for (let i = 0; i < 2; i++) { b.v += (w * w * (b.goal - b.val) - 2 * Z_RAD * w * b.v) * h; b.val += b.v * h; }
      b.group.position.z = b.z0 - 0.05 * b.val;
    }
    let rock = 0, jig = 0;
    for (let i = 0; i < S.rockPress.length; i++) { const a = T - S.rockPress[i]; if (a > 0 && a < 2.4) rock += Math.exp(-a * 3.2) * Math.sin(a * 11.0) * mj01(a / 0.14); }
    for (let i = 0; i < S.needlePress.length; i++) { const a = T - S.needlePress[i]; if (a > 0 && a < 1.4) jig += Math.exp(-a * 3.8) * Math.sin(a * 15.0) * mj01(a / 0.12); }
    const rx = -0.012 * rock, rz = 0.010 * rock, er = rockE.set(rx, 0, rz);
    const ax = rockX.set(1, 0, 0).applyEuler(er).y, az = rockZ.set(0, 0, 1).applyEuler(er).y;
    S.radio.group.rotation.x = rx; S.radio.group.rotation.z = rz;
    // качание идёт вокруг опорного контура ножек: нижняя точка остаётся на деке, без ухода в неё
    S.radio.group.position.y = S.cfg.radio.y + S.cfg.radio.s * (1.34 * Math.abs(ax) + 0.36 * Math.abs(az) + 0.17 * Math.hypot(ax, az));
    const wander = 0.30 * Math.sin(T * 0.52 + 0.3) + 0.13 * Math.sin(T * 0.91 + 1.7) + 0.05 * Math.sin(T * 1.63 + 0.2);
    S.radio.pivot.rotation.z = wander + 0.34 * jig;
    // диффузор ходит на 2-3 мм перед каждым кольцом и при нажатии кнопки
    let cone = 0;
    for (const o of [0, RING_GAP]) { const u = (((T - o + 0.22) % RING_T) + RING_T) % RING_T; if (u < 0.30) cone += bump(u / 0.30); }
    for (let i = 0; i < S.buttonPress.length; i++) { const a = T - S.buttonPress[i]; if (a > 0 && a < 0.36) cone += bump(a / 0.36) * 0.9; }
    S.radio.grille.position.z = S.radio.zf + 0.030 * cone;
    S.radio.grille.scale.set(1 + 0.012 * cone, 1 + 0.012 * cone, 1);
    // кольца, всплески и волны: давление на шляпки, лёгкая пружина шляпки даёт гладкий подъём и спад
    const bLife = (S.pegs.dmax + RING_BACK + 2.5 * RING_W) / RING_V + 0.15;
    for (let i = S.bursts.length - 1; i >= 0; i--) if (T - S.bursts[i].t0 >= bLife) S.bursts.splice(i, 1);
    for (let i = S.waves.length - 1; i >= 0; i--) if (T - S.waves[i].t0 >= WAVE_LIFE) S.waves.splice(i, 1);
    for (let i = S.press.length - 1; i >= 0; i--) if (T - S.press[i].t0 >= PRESS_LIFE) S.press.splice(i, 1);
    let laneAge = -1; if (S.lanes.on) { laneAge = T - S.lanes.t0; if (laneAge > LANE_LIFE) { S.lanes.on = false; laneAge = -1; } }
    const cyc1 = Math.floor(T / RING_T), tau1 = T - cyc1 * RING_T, cyc2 = Math.floor((T - RING_GAP) / RING_T), tau2 = T - RING_GAP - cyc2 * RING_T;
    const amp1 = (RING_A1 / GAIN_RING) * (1 + 0.05 * Math.sin(cyc1 * 1.7 + 0.4) + 0.03 * Math.sin(cyc1 * 0.83 + 2.1));
    const amp2 = (RING_A2 / GAIN_RING) * (1 - 0.06 * Math.sin(cyc2 * 1.3 + 1.2));
    const R1 = RING_V * tau1 - RING_BACK + 0.10 * Math.sin(tau1 * 1.9 + cyc1 * 1.1) * Math.sin(tau1 * 0.7 + 0.3);
    const R2 = RING_V * tau2 - RING_BACK + 0.10 * Math.sin(tau2 * 1.9 + cyc2 * 1.1) * Math.sin(tau2 * 0.7 + 0.3);
    const win1 = mj01(tau1 / 0.30) * (1 - mj01((tau1 - (RING_T - 0.30)) / 0.30)), win2 = mj01(tau2 / 0.30) * (1 - mj01((tau2 - (RING_T - 0.30)) / 0.30));
    // звуки колец, всплесков и волн: момент, когда фронт доходит до динамика или колышка
    if (dt > 0) {
      const base = RING_A1 / GAIN_RING;
      if (ringC1 !== cyc1) {
        ringC1 = cyc1; ringR1 = R1;
        const g = 0.5 * (amp1 / base) * fade;
        if (g > 0.06) sound('R31', { gain: clamp(g, 0, 1.2), rate: 0.9, pan: -0.3 });
      } else {
        for (const p of S.ringPegs) if (ringR1 < p.d && R1 >= p.d) {
          const g = 0.32 * (amp1 / base) * (1 - RING_LOSS * clamp(p.d / S.pegs.dmax, 0, 1)) * fade;
          if (g > 0.06) sound('R29', { gain: clamp(g, 0, 1.2), rate: 1.06 - 0.12 * p.s, pan: pegPan(S, p) });
        }
        ringR1 = R1;
      }
      if (ringC2 !== cyc2) {
        ringC2 = cyc2; ringR2 = R2;
        const g = 0.5 * (amp2 / base) * fade;
        if (g > 0.06) sound('R31', { gain: clamp(g, 0, 1.2), rate: 0.95, pan: -0.3 });
      } else {
        for (const p of S.ringPegs) if (ringR2 < p.d && R2 >= p.d) {
          const g = 0.32 * (amp2 / base) * (1 - RING_LOSS * clamp(p.d / S.pegs.dmax, 0, 1)) * fade;
          if (g > 0.06) sound('R29', { gain: clamp(g, 0, 1.2), rate: 1.06 - 0.12 * p.s, pan: pegPan(S, p) });
        }
        ringR2 = R2;
      }
      for (const b of S.bursts) {
        const front = RING_V * (T - b.t0) - RING_BACK;
        while (b.hit < S.burstPegs.length) {
          const p = S.burstPegs[b.hit]; if (front < p.d) break; b.hit++;
          const g = 0.2 * (BURST_AMP / RING_A1) * (1 - RING_LOSS * clamp(p.d / S.pegs.dmax, 0, 1)) * fade;
          if (g > 0.06) sound('R29', { gain: clamp(g, 0, 1.2), rate: 1.06 - 0.12 * p.s, pan: pegPan(S, p) });
        }
      }
      for (const w of S.waves) {
        const front = RING_V * (T - w.t0) - WAVE_BACK;
        while (w.hit < w.pegs.length) {
          const e = w.pegs[w.hit]; if (front < e.wd) break; w.hit++;
          const g = 0.34 * (WAVE_AMP / RING_A1) * (1 - RING_LOSS * clamp(e.wd / WAVE_R, 0, 1)) * fade;
          if (g > 0.06) sound('R29', { gain: clamp(g, 0, 1.2), rate: 1.06 - 0.12 * e.q.s, pan: pegPan(S, e.q) });
        }
      }
    }
    const bAmp = BURST_AMP / GAIN_RING, wAmp = WAVE_AMP / GAIN_WAVE;
    const L = state.liftBuf, list = S.pegs.list, pX = S.pegs.pX, pV = S.pegs.pV;
    const stems = S.pegs.stems, caps = S.pegs.caps, lastM = S.pegs.lastM, lastCol = S.pegs.lastCol;
    const colArr = caps.instanceColor ? caps.instanceColor.array : null;
    let mMn = list.length, mMx = -1, cMn = list.length, cMx = -1;
    const nSub = dt > 0 ? Math.max(1, Math.ceil(dt * 240)) : 0, hh = nSub ? dt / nSub : 0;
    const Wp2 = (2 * PI * F_PEG) ** 2, kP = 2 * Z_PEG_HAT * (2 * PI * F_PEG), R2c = RING_W * RING_W, W2c = WAVE_W * WAVE_W;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], d = p.d, fall = 1 - RING_LOSS * clamp(d / S.pegs.dmax, 0, 1);
      let s = R1 - d, pr = (amp1 * win1 * Math.exp(-(s * s) / R2c) + amp2 * win2 * Math.exp(-((R2 - d) * (R2 - d)) / R2c)) * fall;
      for (let k = 0; k < S.bursts.length; k++) { const a = T - S.bursts[k].t0, sb = RING_V * a - RING_BACK - d; if (sb > -3 * RING_W) pr += bAmp * fall * Math.exp(-(sb * sb) / R2c) * mj01(a / 0.2); }
      for (let k = 0; k < S.waves.length; k++) {
        const w = S.waves[k], wd = Math.hypot(p.x - w.x, p.z - w.z) / P;
        if (wd < WAVE_R) { const a = T - w.t0, sw = RING_V * a - WAVE_BACK - wd; pr += wAmp * Math.exp(-(sw * sw) / W2c) * (1 - mj01((wd - (WAVE_R - 1.6)) / 1.6)) * mj01(a / 0.15) * (1 - mj01((a - (WAVE_LIFE - 0.45)) / 0.45)); }
      }
      let x = pX[i], v = pV[i]; pr *= fade; // затухание на выходе гасит давление, а не готовую высоту: скорость и ускорение остаются гладкими
      for (let q = 0; q < nSub; q++) { v += (Wp2 * (pr - x) - kP * v) * hh; x += v * hh; }
      pX[i] = x; pV[i] = v;
      // три дорожки и нажатие колышка
      let lt = 0, ln = 0;
      if (laneAge >= 0 && p.lane >= 0) {
        const k = p.lane, up = mj01((laneAge - (k * LANE_GAP + p.r * LANE_ROW)) / LANE_UP), dn = mj01((laneAge - (LANE_HOLD + k * LANE_STAG + (S.pegs.rows - 1 - p.r) * (LANE_DOWN / S.pegs.rows))) / LANE_FALL);
        lt = up * (1 - dn); ln = LANE_AMP * lt;
      }
      let press = 0;
      for (let k = 0; k < S.press.length; k++) { const e = S.press[k]; if (e.k === p.k) { const a = T - e.t0; if (a >= 0 && a < PRESS_LIFE) press += curveAt(PRESS_T, PRESS_V, a); } }
      const liftN = softcap(x + ln) + press;
      L[i] = liftN;
      const y = PEG_REST + liftN * STEM_H + p.hOff, yf = Math.fround(y);
      if (yf !== lastM[i]) {
        lastM[i] = yf;
        tV.set(p.x, y, p.z); pegMat.compose(tV, p.quat, tS.setScalar(p.s));
        stems.setMatrixAt(i, pegMat); caps.setMatrixAt(i, pegMat);
        if (i < mMn) mMn = i; if (i > mMx) mMx = i;
      }
      // цвет шляпки: тон дорожки плавно проявляется вместе с подъёмом
      const cLt = p.lane >= 0 && lt > 0.0005 ? lt : 0;
      if (cLt !== lastCol[i]) {
        lastCol[i] = cLt;
        if (cLt) colTmp.lerpColors(p.base, S.laneCols[p.lane], cLt); else colTmp.copy(p.base);
        const o = i * 3;
        if (colArr && (Math.fround(colTmp.r) !== colArr[o] || Math.fround(colTmp.g) !== colArr[o + 1] || Math.fround(colTmp.b) !== colArr[o + 2])) {
          caps.setColorAt(i, colTmp);
          if (i < cMn) cMn = i; if (i > cMx) cMx = i;
        }
      }
    }
    if (mMx >= 0) { const a = mMn * 16, c = (mMx - mMn + 1) * 16; stems.instanceMatrix.addUpdateRange(a, c); caps.instanceMatrix.addUpdateRange(a, c); stems.instanceMatrix.needsUpdate = true; caps.instanceMatrix.needsUpdate = true; }
    if (cMx >= 0 && caps.instanceColor) { caps.instanceColor.addUpdateRange(cMn * 3, (cMx - cMn + 1) * 3); caps.instanceColor.needsUpdate = true; }

    // спицы и кисти: движение из гармоник петли 1.35 с, скорость и ускорение непрерывны
    const C = S.C, nA = state.needleA, nB = state.needleB;
    const t = state.loopT, ang = WR0 * t;
    const rRaw = 0.5 * Math.cos(ang - WR0 * 0.42) + 0.035 * Math.cos(2 * (ang - WR0 * 0.36) + 0.5) + 0.010 * Math.cos(3 * (ang - WR0 * 0.30) + 1.1);
    const harm = 0.030 * Math.sin(T * (2 * PI / 5.4)) + 0.012 * Math.sin(T * (2 * PI / 2.03) + 1.1);
    const aB = Td * ((rRaw - RAF.mid) / RAF.span + harm);
    const aA = Td * (0.18 * (0.5 * Math.cos(ang - WR0 * 0.86) + 0.03 * Math.cos(2 * (ang - WR0 * 0.80) + 0.3)) + 0.018 * Math.cos(ang - WR0 * 0.10) + 0.012 * Math.sin(T * (2 * PI / 4.6) + 0.4));
    const thB = 0.085 * Math.cos(ang - WR0 * 0.38) + 0.012 * Math.cos(2 * (ang - WR0 * 0.35) + 0.7) + 0.014 * Math.sin(T * (2 * PI / 4.3) + 0.7);
    const phB = 0.036 * Math.cos(ang - WR0 * 0.42);
    const thA = 0.045 * Math.cos(ang - WR0 * 0.74) + 0.008 * Math.cos(2 * (ang - WR0 * 0.70) + 0.2) + 0.010 * Math.sin(T * (2 * PI / 3.7));
    const wrapP = 0.012 * Math.cos(ang - WR0 * 0.42) + 0.008 * Math.cos(2 * ang + 0.6);
    const wrapZ = 0.009 * Math.cos(ang - WR0 * 0.42 + 0.5) + 0.006 * Math.cos(2 * ang + 1.4);
    // направления спиц: базовые, повёрнутые вокруг осей z и x; пересечение всегда в точке C
    dA.copy(DA0); dB.copy(DB0);
    rotZD(dA, thA); rotZD(dB, thB); rotXD(dB, phB);
    const sGrip = 0.672, tipL = TIP, handL = 1.224;
    gA.copy(C).addScaledVector(dA, -(sGrip - aA)); // точка на оси спицы A под кистью
    gB.copy(C).addScaledVector(dB, -(sGrip - aB));
    // обвод нити: кисть правой руки чуть смещается с оси спицы (не больше 0.03)
    perpB.set(-dB.y, dB.x, 0).normalize();
    handA.copy(gA); handB.copy(gB).addScaledVector(perpB, wrapP).addScaledVector(AXIS_Z, wrapZ);
    // спицы на сцену: ручка, направление
    nA.position.copy(C).addScaledVector(dA, -(handL - aA)); nA.quaternion.setFromUnitVectors(AXIS_Y, dA);
    nB.position.copy(C).addScaledVector(dB, -(handL - aB)); nB.quaternion.setFromUnitVectors(AXIS_Y, dB);
    // кончики и рабочая точка нити
    tipA.copy(C).addScaledVector(dA, tipL + aA); tipB.copy(C).addScaledVector(dB, tipL + aB);
    workP.copy(C).addScaledVector(dB, 0.18 + aB).addScaledVector(perpB, 0.024).addScaledVector(AXIS_Z, 0.02);
    // корпус: дыхание, кивок с запаздыванием 100 мс, отклик на нажатия
    const bounce = pulses(BOUNCE_KEY, state.bounceClicks, T);
    while (state.bounceClicks.length && T - state.bounceClicks[0] > 1.2) state.bounceClicks.shift();
    bodyApply(T, lift, bounce);
    // кисти на спицах: правая держит спицу B всё время, левая на старте поправляет чашку и опускается к спице A
    const arms = hero.arms, g = arms.grow.x;
    const cupWorld = state.hp.cups.localToWorld(tV.set(1.24, 0.72, 0.04));
    t1.copy(handA).add(O).lerp(cupWorld, kl); // kl=1: рука на чашке, kl=0: на спице (cupWorld уже в мировых осях)
    arms.left.aim(t1); arms.left.sag = 0.05; arms.left.place(g);
    t1.copy(handB).add(O);
    arms.right.aim(t1); arms.right.sag = 0.05; arms.right.place(g);
    // клубок и нить: от клубка через правую кисть к рабочей петле
    const bt = S.ball.group.position, rt = arms.right;
    ballTop.set(bt.x, DECK_Y + 0.372 + 0.02 * roll, bt.z);
    midCtrl.copy(rt.hand.getWorldPosition(t1));
    midCtrl.x -= O.x; midCtrl.y -= O.y; midCtrl.z -= O.z; // обратно в локальные координаты мира
    midCtrl.x = lerp(midCtrl.x, ballTop.x, 0.35); midCtrl.z += 0.06; midCtrl.y += 0.16;
    updateTube(S.ball.threadGeo, ballTop, midCtrl, workP, 0.016);
  }

  /* ---------- разбор нажатий ---------- */
  function startGlance(kind, dur) { state.glance = { kind, until: T + dur }; }
  function poke(name, x) {
    if (!world.active || !name) return false;
    const S = state.active, n = +(/\d+$/.exec(name)?.[0] ?? -1), kind = name.replace(/\d+$/, ''), k = Math.sign(x || 1);
    if (kind === 'radio') { pressButton(S, S.buttonCount % 4, false); sound('R09', { m: 'M2', gain: 0.42, rate: 0.88, pan: -0.3 }); return true; }
    if (kind === 'button') { pressButton(S, n < 0 ? 0 : (n % 4), false); return true; }
    if (kind === 'peg') {
      let p = n >= 0 ? S.pegs.map[n] : null;
      if (!p) p = S.anchor;
      S.press.push({ k: p.k, t0: T }); S.waves.push({ x: p.x, z: p.z, t0: T + WAVE_AT, pegs: waveNear(S, p), hit: 0 });
      const pan = pegPan(S, p), rate = 1.1 - 0.1 * p.s;
      sound('R09', { m: 'M1', gain: 0.68, rate, pan });
      sound('R29', { gain: 0.52, rate: rate + 0.04, pan });
      return true;
    }
    if (kind === 'headphones') {
      S.hpClicks.push(T); sound('R12', { gain: 0.62, rate: 0.94 });
      later(T + 0.04, () => startGlance('viewer', 0.85));
      later(T + 0.12, () => { S.rockPress.push(T); sound('R09', { m: 'M2', gain: 0.42, rate: 0.9, pan: -0.3 }); });
      return true;
    }
    if (kind === 'scarf') { S.scarfClicks.push(T); if (S.scarfClicks.length > 4) S.scarfClicks.shift(); sound('R12', { gain: 0.58, rate: 0.9 }); return true; }
    if (kind === 'ball') { S.rollClicks.push(T); if (S.rollClicks.length > 3) S.rollClicks.shift(); sound('R07', { gain: 0.42, rate: 1.18 }); return true; }
    return false;
  }

  /* ---------- подбор под курсором ---------- */
  function hookPick(test, boxed) {
    const S = state.active; if (!S) return;
    for (let i = 0; i < S.radio.buttons.length; i++) boxed('button' + i, S.radio.buttons[i].group);
    boxed('radio', S.radio.body);
    // шарф: несколько сфер вдоль ленты
    for (let i = 6; i < 58; i += 8) { const k = i * 3; test('scarf', tV.set(S.scarf.base[k] + O.x, S.scarf.base[k + 1] + O.y, S.scarf.base[k + 2] + O.z), 0.34); }
    test('ball', tV.copy(S.ball.group.position).add(O).setY(DECK_Y + S.ball.R + O.y), 0.26);
    // наушники: чашки по бокам головы
    for (const c of state.hp.probes) { state.hp.cups.localToWorld(tV.copy(c)); test('headphones', tV, 0.46); }
    // колышки: шары вокруг шляпок, точный выбор клетки — в обёртке pick
    for (const p of S.pegs.list) { const k = p.k; test('peg' + p.id, tV.set(p.x + O.x, DECK_Y - 0.01 + state.liftBuf[k] * STEM_H + O.y, p.z + O.z), 0.22); }
  }
  const rayP = new THREE.Raycaster(), nv2 = new THREE.Vector2(), wv = V();
  function exactPeg(x, y) {
    const S = state.active; if (!S) return null;
    stage.camera.updateMatrixWorld(); rayP.setFromCamera(nv2.set(x, y), stage.camera);
    const o = rayP.ray.origin, d = rayP.ray.direction; let best = null, bestD = 0.225 * 0.225;
    if (d.y < -0.05) { // луч сверху: пересекаем плоскость середины шляпки каждого колышка
      for (const p of S.pegs.list) {
        const k = p.k, ymid = DECK_Y + CAP_TOP - CAP_H * 0.5 + state.liftBuf[k] * STEM_H + O.y, tt = (ymid - o.y) / d.y; if (tt <= 0) continue;
        const hx2 = o.x + d.x * tt - O.x - p.x, hz2 = o.z + d.z * tt - O.z - p.z, dd = hx2 * hx2 + hz2 * hz2;
        if (dd < bestD) { bestD = dd; best = p; }
      }
      if (best) return 'peg' + best.id;
    }
    if (Math.abs(d.y) > 1e-4) {
      const tt = (DECK_Y + 0.05 + O.y - o.y) / d.y; if (tt > 0) {
        const hx2 = o.x + d.x * tt - O.x, hz2 = o.z + d.z * tt - O.z; let near = null, nd = 0.31 * 0.31;
        for (const p of S.pegs.list) { const dd = (p.x - hx2) ** 2 + (p.z - hz2) ** 2; if (dd < nd) { nd = dd; near = p; } }
        if (near) return 'peg' + near.id;
      }
    }
    return null;
  }

  /* ---------- пробы ---------- */
  const colTmp = new THREE.Color();
  const dA = V(), dB = V(), gA = V(), gB = V(), handA = V(), handB = V(), perpB = V(), tipA = V(), tipB = V(), workP = V(), t1 = V(), t2 = V(), ballTop = V(), midCtrl = V();
  const AXIS_Y = V(0, 1, 0), AXIS_Z = V(0, 0, 1), DA0 = V(-0.78, 0.60, 0.12).normalize(), DB0 = V(0.78, 0.60, 0.12).normalize();
  function rotZD(v, a) { const c = Math.cos(a), s = Math.sin(a), x = v.x * c - v.y * s, y = v.x * s + v.y * c; v.x = x; v.y = y; }
  function rotXD(v, a) { const c = Math.cos(a), s = Math.sin(a), y = v.y * c - v.z * s, z = v.y * s + v.z * c; v.y = y; v.z = z; }
  function probes(off) {
    const S = state.active, o = {}; if (!S) return o;
    const w = (p) => { const a = off(p); return [a[0], a[1], a[2]]; };
    const tmp = V();
    // радио
    tmp.set(S.cfg.radio.x, S.radio.hc * S.cfg.radio.s + S.cfg.radio.y, S.cfg.radio.z);
    o['радио'] = w(tmp);
    for (let i = 0; i < 4; i++) {
      const c = S.probePegs[i] ?? S.probePegs[0];
      tmp.set(c.x, PEG_REST + state.liftBuf[c.k] * STEM_H + STEM_H + CAP_H, c.z); o['колышек ' + (i + 1)] = w(tmp);
    }
    o['спица A кончик'] = w(tipA); o['спица B кончик'] = w(tipB);
    o['спица A ручка'] = w(state.needleA.position); o['спица B ручка'] = w(state.needleB.position);
    o['хват A'] = w(gA); o['хват B'] = w(gB);
    // конец шарфа: нижняя точка ленты
    const sc = S.scarf, k = (SC_N - 1) * SC_M * 3 + (SC_M >> 1) * 3, P = sc.geo.attributes.position.array;
    tmp.set(P[k], P[k + 1], P[k + 2]); o['шарф конец'] = w(tmp);
    // наушники
    o['наушники левая'] = w(state.hp.cups.localToWorld(tmp.copy(state.hp.probes[1])));
    o['наушники правая'] = w(state.hp.cups.localToWorld(tmp.copy(state.hp.probes[0])));
    tmp.set(S.ball.group.position.x, DECK_Y + S.ball.R * 0.97, S.ball.group.position.z); o['клубок'] = w(tmp);
    return o;
  }

  // обёртки: точный выбор колышка и своя реакция героя на нажатие (без резкого пружинного толчка)
  const basePick = world.pick, basePoke = world.poke;
  world.debug.cur = () => state.active; world.debug.now = () => T;
  world.pick = (x, y) => {
    const r = basePick(x, y); if (!world.active) return r;
    if (r && !String(r).startsWith('peg')) return r;
    const e = exactPeg(x, y); return e ?? r;
  };
  world.poke = (name, x = 0) => {
    if (!world.active || !name) return false;
    if (name === 'hero') {
      state.bounceClicks.push(T); if (state.bounceClicks.length > 3) state.bounceClicks.shift();
      sound('R07', { gain: 0.9, rate: 0.85 });
      startGlance('viewer', 1.2); return true;
    }
    return basePoke(name, x);
  };
  return world;
}
