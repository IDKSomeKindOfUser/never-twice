// Мир «Finish»: бельевая верёвка с конвертами, почтовый ящик, фигурка с красным конвертом.
// Вид, материалы и модели взяты из одобренного макета острова finish-b; собран через makeWorld.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Soft, Glide, seeded } from './hero.js';
import { Spring, clamp, lerp, ss, minJerk, uprightTablet, tabletFrame } from './motion.js';
import { breath } from './breath.js';
import { makeWorld } from './world.js';
import { sfx } from './sound.js';
import { lang, t } from './lang.js';
import { ruFelt } from './ru-title.js';
import {
  mat, felt, wood, ivory, oak, walnut, group, mesh, box, cord, sew, shade, word as glyphWord,
} from '../islands/common.js';
import { hem } from '../islands/chore-a.js';
import delaUrl from './assets/ui-dela.woff2';
import delaRuUrl from './assets/ui-dela-ru.woff2';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const LAW = Math.atan(0.042);
const PEEK_IN = -0.34, PEEK_OUT = 0.26; // середина листа от края щели: спрятан и выдвинут

/* ---------- материалы и детали из одобренного макета ---------- */
const red = felt('#b62623'), golden = felt('#ffbd3e'), cream = felt('#fff2d6');
const sea = felt('#16766f'), navy = felt('#28375b'), blue = felt('#23769f');
const pine = wood('#efad65'), ropeM = mat('#edcd93'), dark = mat('#342133');
const brass = mat('#edaf4e', 0.35, 1), fold = mat('#e6b778'), titleCream = felt('#fff5d9');

const high = (x) => 5.672 + 0.021 * x * x;

/* Детали с числом сегментов, зависящим от phone. */
function buildKit(phone) {
  const k = phone ? 0.5 : 1;
  const seg = (n) => Math.max(8, Math.round(n * k));
  return {
    cyl(p, m, x, y, z, r, h, top = r) { return mesh(p, new THREE.CylinderGeometry(top, r, h, seg(64)), m, x, y, z); },
    ball(p, m, x, y, z, a) { return mesh(p, new THREE.SphereGeometry(1, seg(36), seg(22)), m, x, y, z).scale.setScalar(a); },
    disk(p, m, x, y, z, r, h) { const o = mesh(p, new THREE.CylinderGeometry(r, r, h, seg(64)), m, x, y, z); o.rotation.x = PI / 2; return o; },
    ring(p, m, x, y, z, r, t, flat = false) { const o = mesh(p, new THREE.TorusGeometry(r, t, phone ? 6 : 8, phone ? 24 : 40), m, x, y, z); o.castShadow = false; if (flat) o.rotation.x = PI / 2; return o; },
    cut(p, m, pts, depth, bevel = 0.025) {
      const s = new THREE.Shape(pts.map((a) => new THREE.Vector2(a[0], a[1])));
      return mesh(p, new THREE.ExtrudeGeometry(s, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: phone ? 1 : 3 }), m);
    },
  };
}

/* ---------- слияние неподвижных деталей по материалам ---------- */
function noCast(groupObj, mats) {
  for (const c of groupObj.children) if (c.isMesh && mats.includes(c.material)) c.castShadow = false;
}
async function bake(groupObj, cast = true) {
  await breath();
  const inv = new THREE.Matrix4(), buckets = new Map(), rm = [];
  const walk = async (o, m) => {
    for (const c of o.children) {
      c.updateMatrix(); const mm = new THREE.Matrix4().multiplyMatrices(m, c.matrix);
      if (c.isInstancedMesh) continue;
      if (c.isMesh && c.material && !c.material.transparent && !Array.isArray(c.material)) {
        const g = c.geometry.clone().applyMatrix4(mm), key = c.material.uuid + (g.index ? 'i' : 'n');
        if (!buckets.has(key)) buckets.set(key, { mat: c.material, list: [], cast: c.castShadow });
        buckets.get(key).list.push(g); rm.push(c);
        await breath();
      } else if (c.isGroup) { await walk(c, mm); await breath(); }
    }
  };
  await walk(groupObj, inv);
  for (const c of rm) c.parent.remove(c);
  for (const b of buckets.values()) {
    await breath();
    const merged = b.list.length === 1 ? b.list[0] : mergeGeometries(b.list, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, b.mat); m.castShadow = cast && b.cast; m.receiveShadow = true; groupObj.add(m);
  }
}

/* ---------- бельевая верёвка, прищепки и конверты ---------- */
async function clip(g, kit, x, a, zF) {
  const cg = group(g, x, 0.058, 0), thF = 0.06, thB = 0.04, zB = -0.314;
  cg.rotation.z = a;
  // Губки обнимают конверт с клапаном и верёвку: передняя перед лицом, задняя за верёвкой.
  box(cg, pine, 0, 0, zF, 0.144, 0.638, 0.122, 0.031).rotation.x = thF;
  box(cg, pine, 0, 0, zB, 0.144, 0.638, 0.122, 0.031).rotation.x = -thB;
  const outer = zF + 0.016 * Math.sin(thF) + 0.061 * Math.cos(thF);
  kit.disk(cg, brass, 0, 0.016, outer + 0.0135, 0.078, 0.059);
  kit.disk(cg, walnut, 0, 0.016, outer + 0.0135 + 0.035, 0.033, 0.019);
  await bake(cg, false);
  return cg;
}
async function envelope(g, kit, name, color, lab) {
  box(g, color, 0, 0, 0, 2.739, 1.863, 0.201, 0.098);
  hem(g, cream, 2.514, 1.634, 0.104, 0.014, 0.112);
  for (const s of [-1, 1]) sew(g, cream, [[s * 1.193, -0.739, 0.113], [s * 0.98, -0.555, 0.113]], 0.013, 0.11);
  const flap = [[-1.312, 0.832], [1.312, 0.832], [1.28, 0.656], [0.124, 0.061], [-0.124, 0.061], [-1.28, 0.656]];
  kit.cut(g, color, flap, 0.043, 0.038).position.z = 0.135;
  sew(g, cream, [[-1.233, 0.72, 0.217], [0, 0.104, 0.217], [1.233, 0.72, 0.217]], 0.015, 0.107);
  kit.disk(g, golden, 0, 0.158, 0.241, 0.168, 0.085);
  kit.ring(g, brass, 0, 0.158, 0.289, 0.138, 0.017);
  for (const s of [-1, 1]) kit.disk(g, dark, s * 0.048, 0.159, 0.287, 0.024, 0.01);
  await breath();
  await label(g, lab, name, 0, -0.37, 0.126, 2.4, 0.9, 'envelope');
  await breath();
  await bake(g); noCast(g, [brass, dark, golden]);
  for (const c of g.children) if (c.isMesh && c.material === color && !c.geometry.index) c.castShadow = false;
}
async function resume(g, kit, lab) {
  const sheet = [[-1.201, 0.025], [1.201, 0.025], [1.201, -1.471], [0.666, -2.006], [-1.201, -2.006]];
  kit.cut(g, ivory, sheet, 0.073).position.z = -0.026;
  kit.cut(g, fold, [[0.666, -2.006], [0.666, -1.471], [1.201, -1.471]], 0.031, 0.016).position.z = 0.074;
  box(g, brass, 0, -0.358, 0.079, 1.817, 0.047, 0.019);
  await breath();
  await label(g, lab, t('Resume'), 0, -0.81, 0.093, 2.5, 1.09375, 'paper');
  for (let i = 0; i < 3; i++) box(g, sea, -0.139 - 0.093 * i, -1.258 - 0.17 * i, 0.08, 1.596 - 0.186 * i, 0.041, 0.023);
  await breath();
  await bake(g); noCast(g, [brass, fold]);
}

/* ---------- надписи: шрифт сайта, войлочные буквы на конвертах и чернила на листке ---------- */
const POST_FONT = 'Dela Post', POST_FONT_RU = 'Dela Post Ru';
const FALLBACK_FONT = '"Arial Black", Impact, sans-serif';
const LABEL_CREAM = '#fff6dc', LABEL_EDGE = '#b6824b', PAPER_INK = '#3b2840';
let postFont = null;
/** Грузит латинский и кириллический сабсеты Dela Gothic One; если не вышло, остаётся жирный запасной шрифт. */
function loadPostFont() {
  if (postFont) return postFont;
  const face = (family, url) => new FontFace(family, `url(${url})`).load();
  postFont = Promise.allSettled([face(POST_FONT, delaUrl), face(POST_FONT_RU, delaRuUrl)])
    .then((list) => { for (const r of list) if (r.status === 'fulfilled') document.fonts.add(r.value); });
  return postFont;
}
function drawLabel(cv, text, kind) {
  const W = cv.width, H = cv.height, g = cv.getContext('2d'), paper = kind === 'paper';
  g.clearRect(0, 0, W, H);
  const F = paper ? 176 : 150, tr = F * (paper ? 0.012 : 0.03), Y = paper ? 290 : 235;
  const family = /[\u0400-\u04FF]/.test(text) ? POST_FONT_RU : POST_FONT;
  const setFont = (c) => { c.font = `400 ${F}px "${family}", ${FALLBACK_FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; };
  setFont(g);
  const chars = Array.from(text), widths = chars.map((ch) => g.measureText(ch === 'é' ? 'e' : ch).width);
  let x = (W - widths.reduce((a, b) => a + b, 0) - tr * (chars.length - 1)) / 2;
  const xs = widths.map((w) => { const p = x; x += w + tr; return p; });
  if (paper) { // в латинском сабсете нет «é»: пишем «e» и ставим акут сами
    g.fillStyle = PAPER_INK;
    chars.forEach((ch, i) => {
      g.fillText(ch === 'é' ? 'e' : ch, xs[i], Y); if (ch !== 'é') return;
      const top = Y - g.measureText('e').actualBoundingBoxAscent - F * 0.05, c = xs[i] + widths[i] / 2;
      g.beginPath(); g.moveTo(c - F * 0.1, top); g.lineTo(c + F * 0.05, top); g.lineTo(c + F * 0.2, top - F * 0.17); g.lineTo(c - F * 0.01, top - F * 0.17); g.fill();
    });
    return;
  }
  const paint = (c, color, dy = 0) => { setFont(c); c.fillStyle = color; chars.forEach((ch, i) => c.fillText(ch, xs[i], Y + dy)); };
  const off = (fn) => { const c = document.createElement('canvas'); c.width = W; c.height = H; fn(c.getContext('2d')); return c; };
  // Нижний более тёмный край: та же надпись чуть ниже.
  paint(g, LABEL_EDGE, 6); paint(g, LABEL_EDGE, 5); paint(g, LABEL_CREAM);
  // Лёгкое зерно войлока внутри букв.
  const glyph = off((c) => paint(c, '#000'));
  g.drawImage(off((c) => {
    let s = 4711; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 5200; i++) {
      c.fillStyle = `rgba(${rnd() < 0.55 ? '120,82,44' : '255,253,242'},${(0.04 + rnd() * 0.08).toFixed(3)})`;
      c.beginPath(); c.arc(rnd() * W, rnd() * H, 0.6 + rnd() * 1.4, 0, 7); c.fill();
    }
    c.globalCompositeOperation = 'destination-in'; c.drawImage(glyph, 0, 0);
  }), 0, 0);
}
async function label(g, lab, text, x, y, z, width, height, kind) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = kind === 'paper' ? 448 : 384;
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = lab.aniso; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter;
  const draw = () => { drawLabel(cv, text, kind); map.needsUpdate = true; };
  await breath();
  draw(); lab.list.push({ draw, map });
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  const o = mesh(g, new THREE.PlaneGeometry(width, height), material, x, y, z);
  o.castShadow = o.receiveShadow = false; o.name = text;
}

/* ---------- заголовок из войлочных букв как в макете ---------- */
async function buildTitle(parent, phone, name, thread) {
  if (lang === 'ru') { await breath(); const p = ruFelt(parent, name, titleCream, 0, 0, 0, phone ? 6.83 : 7.44, 1.62, thread); await bake(p); return p; }
  const w = 3.595, k = (phone ? 6.83 : 7.44) / w, patch = group(parent, 0, 0, 0);
  const outline = [[0.04, 0], [0.04, 0.737], [0.759, 0.737], [0.759, 0.543], [0.294, 0.543], [0.294, 0.442],
    [0.698, 0.442], [0.698, 0.251], [0.294, 0.251], [0.294, 0]];
  const first = outline.map(([x, y]) => [(x - w / 2) * k, (y - 0.41) * k]);
  cutP(patch, titleCream, first, 0.14);
  sew(patch, thread, first.map(([x, y]) => [x, y, 0.165]), 0.016, 0.19, true, -0.09);
  const rest = 2.795;
  await breath();
  glyphWord(patch, name.slice(1), titleCream, (w - rest) * k / 2, 0, 0, rest * k, 2.4, thread);
  await breath();
  await bake(patch);
  return patch;
}
function cutP(p, m, pts, depth) {
  const s = new THREE.Shape(pts.map((a) => new THREE.Vector2(a[0], a[1])));
  return mesh(p, new THREE.ExtrudeGeometry(s, { depth, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 }), m);
}

/* ---------- данные сцены ---------- */
const ITEMS = [
  { name: 'telegram', x: -2.987, color: blue, label: 'Telegram' },
  { name: 'github', x: 0, color: navy, label: 'GitHub' },
  { name: 'resume', x: 2.984, color: null, label: 'Resume' },
];
const LINKS = { telegram: 'telegram', github: 'github', resume: 'resume', email: 'email' };
const DROP0 = 1.3, FLAG_DOWN = -1.25;

export async function makePost({ stage, phone = stage.phone, hero }) {
  await breath();
  const rnd = seeded(47), kit = buildKit(phone);
  const lab = { list: [], aniso: Math.min(8, stage.renderer.capabilities.getMaxAnisotropy()) }, fontReady = loadPostFont();
  let world = null, rootRef = null;
  const S = {
    T: 0, mode: 'board', started: false, done: false, leaving: false, idle: false, nextIdle: 0, lastAct: '', act: null, poll: 0, peek: 0, nextPeek: 0,
    width: 1, heroX: 1.697, heroZ: 1.354, heroS: 1.5, heroYaw: -0.124,
    heroDx: new Glide(0), lean: new Glide(0), hop: new Glide(0), tapArm: new Glide(0), reachL: new Glide(0), reachR: new Glide(0),
    lift: new Spring(0, 0.85, 0.56), out: new Glide(0), str: new Glide(0), strTilt: new Soft(0, 0.5, 0.35),
    flag: new Spring(FLAG_DOWN, 0.86, 0.3), flap: new Spring(0, 0.4, 0.28), shX: new Soft(0, 0.4, 0.3), shZ: new Soft(0, 0.42, 0.26), shY: new Soft(0, 0.36, 0.32),
    peekOut: 0, peekT: -1, peekWait: 0,
  };
  const ev = [];
  const at = (t, f) => ev.push([t, f]);
  const clearEv = () => { ev.length = 0; };
  let items = [], art = null, mailG = null, flapG = null, flagG = null, peekG = null, titleW = null, titleP = null, rope = null, mail = null, tapWorld = V(), artS = 1;
  const ROPE_N = phone ? 18 : 30;
  const ropeM4 = new THREE.Matrix4(), ropeQ = new THREE.Quaternion(), ropeP = V(), ropeS = V(), ropeDir = V(), Y_AXIS = V(0, 1, 0);
  const tV = V(), tV2 = V(), tV3 = V(), tQ = new THREE.Quaternion(), tQ2 = new THREE.Quaternion(), tE = new THREE.Euler(), heroQ = new THREE.Quaternion();
  const gripL = V(), gripR = V(), handT = V(), mailLocalQ = new THREE.Quaternion();
  // Письмо в осях героя. Сначала стоит на полу, прислонённое к нему, потом его держат на весу. Между лицом и письмом всегда есть зазор.
  const MAIL_P = V(-0.02, 0.69, 1.0), MAIL_R = { x: -0.05, y: 0, z: -0.055 }, MAIL_STAND = { y: 0.64, z: 1.14, x: -0.28, rz: -0.02 };
  // Ладонь прижата к боковому ребру, палец выходит на переднюю сторону.
  const GRIP = V(1.63, 0.28, -0.17), THUMB = 0.6;
  let heroSkull = null;
  const KNOCK = V(1.66, 1.32, 0.5);

  /* ---------- сборка сцены в хуке build ---------- */
  const hooks = {
    async build(kitArg) {
      await breath();
      rootRef = kitArg.root;
      art = group(rootRef, 0, 0, 0);
      await breath();

      // Стойки и верёвка.
      const st = group(art, 0, 0, 0);
      for (const x of [-4.791, 4.791]) {
        shade(st, x, -0.694, 1.311, 1.36);
        kit.cyl(st, walnut, x, 0.132, -0.694, 0.383, 0.264, 0.326);
        kit.cyl(st, oak, x, 3.287, -0.694, 0.147, 6.189);
        kit.ball(st, brass, x, 6.435, -0.694, 0.214);
        for (const y of [-0.074, 0, 0.074]) kit.ring(st, ropeM, x, high(x) + y, -0.694, 0.162, 0.04, true);
        for (const y of [0.316, 6.257]) kit.ring(st, brass, x, y, -0.694, 0.162, 0.037, true);
      }
      await breath();
      await bake(st); noCast(st, [ropeM]); art.add(st);
      await breath();

      rope = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.043, 0.043, 1, phone ? 6 : 8, 1, true), ropeM, ROPE_N);
      rope.castShadow = true; rope.receiveShadow = true; rope.frustumCulled = false; art.add(rope);
      await breath();

      // Почтовый ящик: неподвижная часть, створка, флажок и выглядывающий конвертик.
      mailG = group(art, -2.797, 0, 0.448); mailG.rotation.y = 0.134;
      const ms = group(mailG, 0, 0, 0);
      shade(ms, 0, 0, 4.55, 2.686, 0.484);
      box(ms, walnut, 0, 0.141, 0, 1.992, 0.282, 1.531, 0.116);
      box(ms, oak, 0, 0.746, 0, 0.66, 1.179, 0.703, 0.066);
      await breath();
      for (const s of [-1, 1]) {
        box(ms, walnut, s * 0.503, 0.961, 0, 0.159, 0.921, 0.514).rotation.z = -s * 0.719;
        box(ms, brass, 0, 0.761 + s * 0.323, 0, 0.719, 0.115, 0.76);
      }
      await breath();
      box(ms, walnut, 0, 1.312, 0, 3.288, 0.216, 1.917, 0.076);
      box(ms, oak, 0, 2.327, 0, 3.041, 1.836, 1.704, 0.135);
      box(ms, sea, 0, 2.315, 0.897, 2.811, 1.657, 0.124, 0.059);
      box(ms, dark, 0, 2.707, 1.023, 1.992, 0.167, 0.028);
      for (const s of [-1, 1]) for (const y of [1.667, 2.982]) kit.disk(ms, brass, s * 1.246, y, 0.976, 0.049, 0.042);
      kit.ring(ms, brass, -0.126, 2.026, 1.023, 0.302, 0.062);
      cord(ms, brass, [[-0.669, 2.186, 1.038], [-0.496, 2.197, 1.039], [0.124, 1.884, 1.044], [0.432, 2.041, 1.044]], 0.059);
      kit.cut(ms, brass, [[0.314, 1.922], [0.654, 1.895], [0.509, 2.321], [0.301, 2.073]], 0.092).position.z = 0.987;
      box(ms, walnut, 0, 3.303, 0, 3.38, 0.211, 1.994, 0.095);
      box(ms, pine, 0, 3.439, 0, 3.511, 0.113, 2.073, 0.055);
      kit.disk(ms, walnut, 1.554, 2.614, 0, 0.21, 0.152).rotation.y = PI / 2;
      await breath();
      await bake(ms); noCast(ms, [brass, dark]);
      await breath();
      flapG = group(mailG, 0, 2.921, 0.986);
      box(flapG, brass, 0, -0.184, 0, 2.25, 0.368, 0.076, 0.02).castShadow = false;
      flagG = group(mailG, 1.554, 2.614, 0);
      box(flagG, brass, 0.108, 0.439, 0, 0.102, 0.975, 0.124);
      box(flagG, golden, 0.41, 0.742, 0, 0.692, 0.424, 0.149);
      await bake(flagG); noCast(flagG, [brass]);
      // Конвертик: петля peekG у края щели, внутри него лист плашмя, клапаном в ящик. Всё, что за щелью, закрывает сам ящик.
      peekG = group(mailG, 0, 2.707, 1.03); peekG.visible = false;
      const card = group(peekG, 0, 0, PEEK_IN); card.rotation.x = -PI / 2;
      box(card, cream, 0, 0, 0, 0.94, 0.54, 0.04, 0.02);
      kit.cut(card, cream, [[-0.455, 0.265], [0.455, 0.265], [0.0, -0.06]], 0.03, 0.02).position.z = 0.03;
      kit.disk(card, golden, 0, 0.01, 0.07, 0.065, 0.03);
      peekG.traverse((c) => { if (c.isMesh) c.castShadow = false; });

      // Конверты на верёвке.
      await breath();
      items = [];
      for (const it of ITEMS) {
        const g = group(art, it.x, high(it.x), -0.402); g.rotation.z = Math.atan(0.042 * it.x);
        const body = group(g, 0, 0, 0);
        if (it.name === 'resume') await resume(body, kit, lab); else await envelope(group(body, 0, -0.923, 0), kit, it.label, it.color, lab);
        // Толстый конверт с клапаном выступает дальше тонкого листа резюме.
        const zF = it.name === 'resume' ? 0.195 : 0.318;
        const pegs = [await clip(body, kit, -0.809, -0.14, zF), await clip(body, kit, 0.78, 0.079, zF)];
        items.push({
          ...it, g, body, pegs,
          drop: new Spring(DROP0, 0.62, 0.58), swing: new Soft(0, 0.85, 0.14), tilt: new Soft(0, 0.5, 0.3),
          clipS: new Soft(0, 0.42, 0.28), sag: new Soft(0, 0.55, 0.4), lag: new Soft(0, 0.45, 0.32),
        });
        await breath();
      }

      // Красный конверт в руках героя.
      await breath();
      mail = group(rootRef, 0, 0, 0);
      mail.name = 'email';
      await envelope(mail, kit, t('Email'), red, lab);
      await breath();

      // Заголовок.
      titleW = await buildTitle(rootRef, false, 'Finish', red);
      await breath();
      titleP = await buildTitle(rootRef, true, 'Finish', red);
      await breath();

      return { debug: { items, art, mail, mailG, flapG, flagG, peekG, titleW, titleP, S, rope, tapWorld } };
    },

    layout() { applyLayout(); },

    swapped(inside) {
      if (!heroSkull) heroSkull = hero.head.children.find((c) => c.isMesh && c.material === hero.materials.wool && c.geometry.attributes.position.count > 12000) ?? null;
      if (heroSkull) heroSkull.castShadow = !inside;
      if (!inside) { hero.arms.left.hand.rotation.y = hero.arms.right.hand.rotation.y = 0; return; }
      applyLayout(); resetVisit();
      hero.look(0, -0.08, 0.4);
      if (S.pendingIntro) { for (const [t, f] of S.pendingIntro) at(S.T + t, f); S.pendingIntro = null; }
    },

    ambient: () => [sfx.loop('R26', { gain: 0.18, rate: 0.94 })],

    intro() {
      if (world && world.active) { // вернулись посреди выхода: продолжаем с текущего места
        S.leaving = false; S.idle = true; clearEv();
        hero.arms.show(0.5); S.reachL.to(1, 0.4); S.reachR.to(1, 0.4); S.lift.to(1, 0.55);
        S.heroDx.to(0, 0.35); S.tapArm.to(0, 0.25);
        at(S.T + 0.35, () => { if (!S.act) hero.look(0.04, 0.1, 0.6); });
        S.nextIdle = S.T + 14 + rnd() * 8;
        return [[0.05, () => { S.str.to(0, 0.4); }]];
      }
      S.pendingIntro = introEvents();
      return [];
    },

    outro() {
      S.leaving = true; S.idle = false; S.act = null; S.poll = 0; clearEv();
      // Недоделанный вход мягко доводим: конверты опускаются, флажок встаёт, письмо герой ставит обратно на пол: руки сейчас исчезнут.
      for (const it of items) { it.drop.to(0, 0.42); it.swing.to(0, 0.6); it.clipS.to(0, 0.4); it.tilt.to(0, 0.4); }
      S.flag.to(0, 0.7); S.lift.to(0, 0.6); S.tapArm.to(0, 0.25); S.heroDx.to(0, 0.3);
      S.out.to(0, 0.4); S.str.to(0, 0.35); S.lean.to(0, 0.4); S.hop.to(0, 0.4);
      return [[0.05, () => hero.look(0.2, 0.2, 0.6)]];
    },

    finish() {
      if (!world || !world.active) { S.done = false; S.idle = false; S.act = null; return; }
      if (world.mode === 'enter' || world.mode === 'in') finishIntroState();
    },

    live(dt) { step(dt); },
    poke(name, x = 0) { return doPoke(name, x); },
    pick(test, boxed) {
      if (!art) return;
      boxed('telegram', items[0].g); boxed('github', items[1].g); boxed('resume', items[2].g);
      boxed('email', mail);
      boxed('flag', flagG);
      boxed('mailbox', mailG);
    },
    probes() {
      const o = {};
      if (!world || !world.active) return o;
      for (const it of items) {
        it.g.updateWorldMatrix(true, false);
        o[it.name] = it.g.localToWorld(tV.set(0, -1.5, 0)).toArray();
      }
      mail.updateWorldMatrix(true, false);
      o.email = mail.localToWorld(tV.set(0, -0.3, 0)).toArray();
      flagG.updateWorldMatrix(true, false);
      o['флажок'] = flagG.localToWorld(tV.set(0.41, 0.742, 0)).toArray();
      return o;
    },
  };

  await breath();
  const worldApi = await makeWorld({
    stage, phone, hero, island: 'finish', seed: 23, felt: '#cf2f17', wallFelt: '#cf2f17', veil: [0.93, 0.25, 0.14],
    joint: { at: [8.6, 1.2, -9.0], to: [8.45, 0.2, -10.15] },
    heroPlace: { pos: [1.697, 0, 1.354], s: 1.5 },
    view: (aspect) => aspect > 0.9 ? { at: [2.66, 4.35, 35], to: [2.66, 4.35, 0], fov: 16.9 } : uprightTablet() ? tabletFrame({ at: [0, 0.32, 35], to: [0, 0.32, 0], fov: 23.4 }, [12, 84, 352, 425], innerHeight * 0.62 - 38) : { at: [0, 0.32, 35], to: [0, 0.32, 0], fov: 23.4 },
    shot: BLANK,
    hooks,
  });
  world = worldApi;
  // Надписи перерисовываются готовым шрифтом до первого кадра мира: warm() ждёт ready.
  worldApi.ready = Promise.all([worldApi.ready, fontReady.then(async () => { for (const l of lab.list) { await breath(); l.draw(); } })]);

  /* ---------- раскладка и кадр ---------- */
  function hideScreen() {
    for (const c of rootRef.children) if (c.isGroup && c.children.length === 1 && c.children[0].isGroup) {
      c.visible = false; c.scale.setScalar(0.0001); c.position.x = 600; c.position.z = 600;
    }
  }
  function applyLayout() {
    const d = stage.camera.aspect > 0.9;
    artS = d ? 1 : 0.62;
    art.scale.setScalar(artS); art.position.set(0, 0, 0);
    titleW.visible = d; titleP.visible = !d;
    if (d) { titleW.position.set(0.0, 7.38, -0.5); titleW.scale.setScalar(1); }
    else { titleP.position.set(0, 5.5, -0.5); titleP.scale.setScalar(0.74); }
    S.width = artS;
    const hx = S.heroX * artS, hz = S.heroZ * artS, hs = S.heroS * artS;
    if (hero.root.parent === rootRef) {
      hero.root.position.set(hx + S.heroDx.x, 0, hz);
      hero.root.rotation.set(0, S.heroYaw, 0);
      hero.root.scale.setScalar(hs);
    }
    art.updateMatrixWorld(true);
    tapWorld.copy(KNOCK); mailG.localToWorld(tapWorld);
    hideScreen();
  }

  /* ---------- сброс и события входа ---------- */
  function resetVisit() {
    clearEv(); S.act = null; S.poll = 0; S.idle = false; S.done = false; S.leaving = false;
    S.heroDx.set(0); S.lean.set(0); S.hop.set(0); S.tapArm.set(0); S.reachL.set(0); S.reachR.set(0);
    S.lift.set(0); S.out.set(0); S.str.set(0); S.strTilt.set(0);
    S.flag.set(FLAG_DOWN); S.flap.set(0); S.shX.set(0); S.shZ.set(0); S.shY.set(0);
    S.peekOut = 0; S.peekT = -1; S.nextPeek = 0;
    for (const it of items) { it.drop.set(DROP0); it.swing.set(0); it.tilt.set(0); it.clipS.set(0); it.sag.set(0); it.lag.set(0); }
    if (peekG) peekG.visible = false;
    applyLayout();
  }
  function finishIntroState() {
    clearEv();
    for (const it of items) { it.drop.set(0); it.swing.set(0); it.tilt.set(0); it.clipS.set(0); it.sag.set(0); it.lag.set(0); }
    S.flag.to(0, 0.3); S.flag.set(0);
    S.lift.to(1, 0.3); S.lift.set(1);
    S.reachL.set(1); S.reachR.set(1); S.out.set(0); S.str.set(0); S.strTilt.set(0);
    S.heroDx.set(0); S.tapArm.set(0); S.lean.set(0); S.hop.set(0); S.shX.set(0); S.shZ.set(0); S.shY.set(0); S.flap.set(0);
    S.peekOut = 0; S.peekT = -1;
    hero.arms.show(0.01); hero.arms.finish(); hero.look(0.04, 0.1, 0.2);
    S.idle = true; S.done = true; S.nextIdle = S.T + 20 + rnd() * 15; S.nextPeek = S.T + 8 + rnd() * 6;
  }
  function kickSag(it, v) {
    it.sag.kick(v);
    for (const o of items) if (o !== it) {
      const f = Math.exp(-Math.abs(o.x - it.x) / 2.8);
      o.swing.kick(0.62 * f * Math.sign(v) * Math.abs(v));
      o.sag.kick(0.3 * f * Math.abs(v));
    }
  }
  function bounce(h = 0.12, up = 0.46, down = 0.7) {
    S.hop.to(h, up).then((ok) => {
      if (ok && S.hop.goal > 0.001) S.hop.to(0, down).then((land) => {
        if (land) sfx.play('R17', { gain: clamp(0.32 + h * 2.2, 0.4, 0.85), rate: clamp(1.2 - h * 0.9, 0.9, 1.18) });
      });
    });
  }
  function emailOut() {
    const base = Math.max(0, S.out.x, S.out.v * 0.1);
    const goal = Math.min(1.05, base + 0.58);
    sfx.play('R13', { gain: clamp(0.36 + (goal - base) * 0.72, 0.35, 0.8), rate: 0.96 });
    sfx.play('R07', { gain: 0.45, rate: 1.06 });
    S.out.to(goal, 0.56).then((ok) => { if (ok && S.out.goal > 0.01) S.out.to(0, 0.95); });
    bounce(0.14, 0.3, 0.42); // шаг вперёд вместе с письмом
  }
  function introEvents() {
    const list = [];
    list.push([0.02, () => { hero.arms.show(0.58); S.reachL.to(1, 0.5); S.reachR.to(1, 0.5); }]);
    const drop = (i, t) => {
      const it = items[i];
      list.push([t, () => { it.drop.to(0, 0.6); }]);
      list.push([t + 0.42, () => {
        kickSag(it, 1.5); it.clipS.kick(5.5); it.swing.kick(0.85); it.tilt.kick(0.5);
        sfx.play('R14', { gain: 0.78, rate: it.name === 'resume' ? 1.14 : 0.96 });
        sfx.play('R10', { gain: 0.35, rate: 1.18 });
      }]);
    };
    drop(0, 0.12); drop(1, 0.42); drop(2, 0.72);
    list.push([0.32, () => { S.flag.to(0, 0.8); sfx.play('R34', { gain: 0.46, rate: 1.12, pan: -0.25 }); }]);
    list.push([0.7, () => { hero.kick(0.7); }]); // присел перед подъёмом: у письма есть вес
    list.push([0.84, () => { S.lift.to(1, 0.86); }]);
    list.push([0.9, () => { if (!S.act) hero.look(0.05, 0.1, 0.62); }]); // голова поднимается вместе с письмом
    list.push([1.76, () => { bounce(0.08, 0.42, 0.6); }]);
    list.push([2.3, () => {
      if (S.leaving) return;
      S.idle = true; S.done = true; S.nextIdle = S.T + 20 + rnd() * 15; S.nextPeek = S.T + 7 + rnd() * 6;
    }]);
    return list;
  }

  /* ---------- нажатия ---------- */
  function pokeItem(i, x) {
    const it = items[i], k = Math.sign(x || 1), sw = k * 1.65 + 0.3 * rnd(), v = Math.abs(sw), paper = it.name === 'resume';
    it.swing.kick(sw);
    it.tilt.kick(-k * 0.45 + (rnd() - 0.5) * 0.3);
    it.clipS.kick(k * 1.2);
    kickSag(it, 1.15);
    sfx.play('R14', { gain: clamp(0.4 + v * 0.26, 0.45, 0.92), rate: paper ? 1.14 : 0.96 });
    sfx.play('R10', { gain: clamp(0.22 + v * 0.11, 0.28, 0.42), rate: 1.18 });
  }
  function pokeMail(k) {
    S.shX.kick(k * 0.55); S.shZ.kick(-k * 0.75); S.shY.kick(1.2);
    const fv = 9.5 + 2 * rnd(); S.flap.kick(fv);
    sfx.play('R37', { gain: clamp(0.45 + fv * 0.05, 0.55, 1), rate: 0.94, pan: -0.25 });
    if (S.peekT < 0 && S.idle) startPeek(0.6);
  }
  function doPoke(name, x = 0) {
    if (!world || !world.active || !name) return false;
    if (name === 'telegram' || name === 'github' || name === 'resume') {
      pokeItem(items.findIndex((it) => it.name === name), x);
      if (S.act && S.act.kind === name) { /* нажатие во время действия только добавляет сил */ }
      return LINKS[name];
    }
    if (name === 'email') { emailOut(); if (S.act && S.act.kind === 'straighten') endAct(false); return 'email'; }
    if (name === 'mailbox') { pokeMail(x); return true; }
    if (name === 'flag') { S.flag.kick(Math.sign(x || 1) * 2.6); sfx.play('R34', { gain: 0.58, rate: 1.14, pan: -0.25 }); return true; }
    if (name === 'hero') {
      bounce(0.2, 0.48, 0.72);
      sfx.play('R07', { gain: 0.9, rate: 0.85 }); // как общий poke hero в world.js
      if (S.act) endAct(false);
      S.idle = true; hero.look(0.05, 0.04, 0.6); S.nextIdle = Math.max(S.nextIdle, S.T + 12);
      return true;
    }
    return false;
  }

  /* ---------- маленький конверт в прорези ---------- */
  // delay: после нажатия пластина сперва отхлопывает, потом из щели выезжает письмо.
  function startPeek(delay = 0) { S.peekT = 0; S.peekWait = delay; S.nextPeek = S.T + 11 + rnd() * 10; }
  function stepPeek(dt) {
    if (S.peekT < 0) return;
    const wait = S.peekWait, dur = 3.3, prev = S.peekT - wait; S.peekT += dt; const t = S.peekT - wait;
    if (t >= dur) { S.peekT = -1; S.peekOut = 0; peekG.visible = false; return; }
    const u = t / dur, out = minJerk(clamp(u / 0.3, 0, 1)) - minJerk(clamp((u - 0.62) / 0.34, 0, 1));
    S.peekOut = out;
    peekG.visible = out > 0.003;
    if (prev <= 0 && t > 0) sfx.play('R13', { gain: 0.42, rate: 1.04, pan: -0.25 });
    if (prev < dur * 0.62 && t >= dur * 0.62) sfx.play('R13', { gain: 0.36, rate: 0.94, pan: -0.25 });
    if (peekG.visible) { // сначала выезжает плашмя, потом под своим весом свешивается лицом к зрителю
      peekG.children[0].position.z = lerp(PEEK_IN, PEEK_OUT, out);
      const hang = minJerk(clamp((out - 0.3) / 0.7, 0, 1)), sway = 0.09 * Math.sin((t - 0.8) * 9) * Math.exp(-3 * Math.max(0, t - 0.8)) * (t > 0.8 ? 1 : 0);
      peekG.rotation.x = (1.05 + sway) * hang;
    }
  }

  /* ---------- действия героя в покое ---------- */
  function startAct(kind) {
    const boxX = -1.05 * artS, hx = S.heroX * artS, act = { kind, t: 0 };
    S.act = act;
    const now = () => (S.act === act ? 1 : 0);
    const lookBox = () => hero.look(clamp(Math.atan2(boxX - (hx + S.heroDx.x), 4.6), -0.9, 0.9), 0.05, 0.75);
    const lookLine = () => hero.look(clamp(Math.atan2(-hx - S.heroDx.x, 5.0), -0.7, 0.7), 0.44, 0.8);
    const lookYou = () => hero.look(0.04, 0.1, 0.7);
    if (kind === 'mailbox') { lookBox(); }
    else if (kind === 'line') { lookLine(); }
    else if (kind === 'straighten') {
      hero.look(0.0, 0.0, 0.55); S.str.to(1, 0.55); S.strTilt.kick(0.9);
      sfx.play('R13', { gain: 0.46, rate: 1.06 });
      at(S.T + 0.95, () => { if (!now()) return; S.strTilt.kick(-0.7); S.strTilt.kick(0.35); sfx.play('R14', { gain: 0.52, rate: 1.1 }); });
      at(S.T + 1.35, () => { if (!now()) return; S.str.to(0, 0.6); sfx.play('R13', { gain: 0.4, rate: 0.95 }); });
      at(S.T + 2.0, () => { if (!S.leaving) lookYou(); });
    } else if (kind === 'tap') {
      S.heroDx.to(-1.2 * artS, 0.9); S.lean.to(-0.05, 0.6); bounce(0.07, 0.42, 0.6);
      at(S.T + 0.28, () => { if (now()) lookBox(); });
      at(S.T + 0.72, () => { if (now()) S.tapArm.to(1, 0.46); });
      at(S.T + 1.15, () => {
        if (!now()) return;
        S.flap.kick(7.5); S.shZ.kick(0.42); S.shX.kick(0.25); S.shY.kick(0.9); bounce(0.06, 0.4, 0.55);
        sfx.play('R37', { gain: 0.52, rate: 1.06, pan: -0.25 });
      });
      at(S.T + 1.36, () => { if (now()) S.tapArm.to(0, 0.46); });
      at(S.T + 1.74, () => { if (!now()) return; S.heroDx.to(0, 0.9); S.lean.to(0, 0.6); bounce(0.05, 0.42, 0.6); });
      at(S.T + 2.45, () => { if (!S.leaving) lookYou(); });
    }
    S.nextIdle = S.T + (kind === 'tap' ? 3.2 : 2.3) + 20 + rnd() * 15;
  }
  function endAct(softLook) {
    if (!S.act) return;
    if (S.act.kind === 'straighten') S.str.to(0, 0.45);
    if (S.act.kind === 'tap') { S.tapArm.to(0, 0.5); S.heroDx.to(0, 0.6); S.lean.to(0, 0.5); }
    if (softLook) hero.look(0.04, 0.1, 0.6);
    S.act = null;
  }
  function stepAct(dt) {
    if (!S.idle || S.leaving || !S.done) return;
    if (S.act) {
      S.act.t += dt;
      const a = S.act, t = a.t;
      const need = a.kind === 'tap' ? 3.4 : a.kind === 'straighten' ? 2.25 : 2.05;
      if (t >= need) { S.act = null; if (S.idle && !S.leaving) hero.look(0.04, 0.1, 0.65); }
      return;
    }
    if (S.T >= S.nextIdle) {
      const names = ['mailbox', 'straighten', 'line', 'tap'].filter((n) => n !== S.lastAct);
      const kind = names[Math.floor(rnd() * names.length) % names.length];
      S.lastAct = kind; startAct(kind);
    }
  }

  /* ---------- покадровая жизнь ---------- */
  const kern = (d) => { const u = d / 2.5; return Math.abs(u) >= 1 ? 0 : (1 - u * u) * (1 - u * u); };
  const kernD = (d) => { const u = d / 2.5; return Math.abs(u) >= 1 ? 0 : -4 * d / 6.25 * (1 - u * u); };
  const draught = (t, x) => 0.052 * Math.sin(t * 0.83 + x * 0.4) + 0.026 * Math.sin(t * 1.71 + x * 0.93 + 1.1) + 0.012 * Math.sin(t * 2.9 + x * 0.3);

  function step(dt) {
    S.T += dt; const T = S.T;
    for (let i = 0; i < ev.length;) { if (ev[i][0] <= T) { const e = ev.splice(i, 1)[0]; e[1](); } else i++; }
    stepAct(dt);
    stepPeek(dt);

    // Пружины героя и конверта.
    S.lift.update(dt); S.out.update(dt); S.str.update(dt); S.strTilt.update(dt);
    S.heroDx.update(dt); S.lean.update(dt); S.hop.update(dt); S.tapArm.update(dt);
    S.reachL.update(dt); S.reachR.update(dt);
    S.flag.update(dt); S.flap.update(dt); S.shX.update(dt); S.shZ.update(dt); S.shY.update(dt);

    // Герой: положение в корне мира.
    const hx = S.heroX * artS + S.heroDx.x, hs = S.heroS * artS, hz = S.heroZ * artS + 0.4 * S.out.x * hs; // конверт показывает всем телом, не одними руками
    hero.root.position.set(hx, Math.max(0, S.hop.x), hz);
    hero.root.rotation.set(0, S.heroYaw, S.lean.x);
    hero.root.updateMatrixWorld(true);
    const breath = 0.007 * Math.sin(T * 1.36) + 0.003 * Math.sin(T * 3.7 + 1);
    hero.squash(breath + 0.016 * clamp(S.hop.x * 3, -1, 1));
    heroQ.copy(hero.root.quaternion);

    // Красный конверт: местная поза в системе героя.
    const u = S.lift.x, o = S.out.x, st = S.str.x;
    const tk0 = clamp(S.tapArm.x, 0, 1), nod = hero.head.rotation.x, yieldZ = 0.42 * (nod + Math.hypot(nod, 0.1)); // наклонил голову: отвёл письмо от лица
    const lpX = MAIL_P.x + 0.05 * st - 0.03 * o + 0.06 * tk0;
    const lpY = lerp(MAIL_STAND.y, MAIL_P.y, u) + 0.03 * o + 0.04 * st - 0.8 * S.lean.x; // герой накренился: угол письма не должен чиркнуть по полу
    const lpZ = lerp(MAIL_STAND.z, MAIL_P.z, u) + 0.08 * o + yieldZ;
    const rx = lerp(MAIL_STAND.x, MAIL_R.x, u) - 0.1 * o;
    const rz = lerp(MAIL_STAND.rz, MAIL_R.z, u) + 0.1 * st + 0.07 * o + 0.05 * clamp(S.strTilt.x, -0.6, 0.6) + 0.1 * tk0; // без правой руки свободный край проседает
    tE.set(rx, MAIL_R.y, rz, 'XYZ'); mailLocalQ.setFromEuler(tE);
    tV.set(lpX, lpY, lpZ).multiplyScalar(hs).applyQuaternion(heroQ).add(hero.root.position);
    mail.position.copy(tV);
    mail.quaternion.copy(heroQ).multiply(mailLocalQ);
    mail.scale.setScalar(artS);
    mail.updateMatrixWorld(true);

    // Кисти точно на боках конверта; правая рука на время стука уходит к ящику.
    gripL.copy(GRIP); mail.localToWorld(gripL);
    gripR.set(-GRIP.x, GRIP.y, GRIP.z); mail.localToWorld(gripR);
    const tk = clamp(S.tapArm.x, 0, 1), tks = ss(tk, 0, 1);
    handT.lerpVectors(gripR, tapWorld, tks);
    if (tks > 0.001) handT.y += 0.12 * Math.sin(PI * tks);
    const gl = clamp(S.reachL.x, 0, 1), gr = clamp(S.reachR.x, 0, 1), grow = hero.arms.grow.x;
    hero.arms.left.aim(gripL); hero.arms.left.target.lerp(hero.arms.left.rest, 1 - gl);
    hero.arms.left.sag = lerp(0.16, 0.05, gl); hero.arms.left.place(grow);
    hero.arms.right.aim(handT); hero.arms.right.target.lerp(hero.arms.right.rest, 1 - gr);
    hero.arms.right.sag = lerp(0.16, 0.05, gr); hero.arms.right.place(grow);
    hero.arms.left.hand.rotation.y = THUMB * gl; hero.arms.right.hand.rotation.y = -THUMB * gr * (1 - tks);

    // Верёвка, конверты и прищепки.
    for (const it of items) {
      it.drop.update(dt); it.swing.update(dt); it.tilt.update(dt); it.clipS.update(dt); it.sag.update(dt);
      it.swing.goal = draught(T, it.x);
      it.tilt.goal = 0.55 * draught(T - 0.12, it.x * 0.7 + 2.1);
      it.lag.goal = -0.3 * it.swing.x + 2.1 * draught(T - 0.32, it.x * 0.7 + 0.6);
      it.lag.update(dt);
    }
    let slope;
    for (const it of items) {
      let y = high(it.x); slope = 0.042 * it.x;
      for (const o2 of items) { const d = it.x - o2.x; y -= o2.sag.x * kern(d); slope -= o2.sag.x * kernD(d); }
      // Пока конверт летит к верёвке (drop ещё велик), не наклоняем его: иначе верёвка задевает спинку.
      const hang = clamp(1 - it.drop.x / 0.2, 0, 1);
      it.g.position.set(it.x, y + it.drop.x, -0.402 - 0.05 * clamp(it.swing.x, -1, 1) * 0.3);
      it.g.rotation.set(it.tilt.x * hang, 0, Math.atan(slope) + it.swing.x);
      it.body.rotation.z = it.lag.x;
      const wob = clamp(it.clipS.x * 0.075, -0.025, 0.025);
      it.pegs[0].rotation.x = wob; it.pegs[1].rotation.x = wob * 0.9;
    }
    for (let i = 0; i < ROPE_N; i++) {
      const x0 = -4.791 + (i / ROPE_N) * 9.582, x1 = -4.791 + ((i + 1) / ROPE_N) * 9.582;
      ropeP.set((x0 + x1) * 0.5, 0, -0.575);
      let ya = high(x0), yb = high(x1);
      for (const it of items) { ya -= it.sag.x * kern(x0 - it.x); yb -= it.sag.x * kern(x1 - it.x); }
      ropeP.y = (ya + yb) * 0.5;
      ropeDir.set(x1 - x0, yb - ya, 0); const len = ropeDir.length();
      ropeQ.setFromUnitVectors(Y_AXIS, ropeDir.normalize());
      ropeS.set(1, len * 1.05, 1);
      ropeM4.compose(ropeP, ropeQ, ropeS); rope.setMatrixAt(i, ropeM4);
    }
    rope.instanceMatrix.needsUpdate = true;

    // Ящик: створка, дрожь, флажок, конвертик.
    flapG.rotation.x = -clamp(S.flap.x, -1.2, 0.9) * (1 - clamp(S.peekOut * 6, 0, 1)); // пока письмо в щели, пластина закрыта
    mailG.rotation.set(S.shX.x, 0.134 + S.shY.x * 0.02, S.shZ.x);
    mailG.position.y = 0 + Math.abs(S.shY.x) * 0.015;
    flagG.rotation.z = clamp(S.flag.x, FLAG_DOWN - 0.1, 0.75);
  }

  /* ---------- обёртки и якоря ---------- */
  const anchors = () => {
    const res = {}, cam = stage.camera, box3 = new THREE.Box3(), p = V();
    cam.updateMatrixWorld(); if (cam.parent) cam.parent.updateMatrixWorld();
    const W = innerWidth, H = innerHeight;
    const rect = (o) => {
      box3.setFromObject(o); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, ok = false;
      if (!box3.isEmpty()) for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? box3.max.x : box3.min.x, i & 2 ? box3.max.y : box3.min.y, i & 4 ? box3.max.z : box3.min.z).project(cam);
        if (!isFinite(p.x) || !isFinite(p.y)) continue; ok = true;
        const sx = (p.x * 0.5 + 0.5) * W, sy = (1 - (p.y * 0.5 + 0.5)) * H;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      return ok ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 };
    };
    for (const it of items) res[it.name] = rect(it.g);
    res.email = rect(mail);
    return res;
  };
  const basePick = world.pick, basePoke = world.poke;
  worldApi.pick = (x, y) => { const n = basePick(x, y); return n === 'screen' ? null : n; };
  worldApi.poke = (name, x = 0) => {
    if (!worldApi.active || !name) return undefined;
    if (name === 'telegram' || name === 'github' || name === 'resume' || name === 'email') { doPoke(name, x); return name; }
    if (name === 'mailbox' || name === 'flag' || name === 'hero') { doPoke(name, x); return undefined; }
    return undefined;
  };
  worldApi.anchors = anchors;
  worldApi.world = worldApi;
  return worldApi;
}
