// Карточки острова Chore и финальная сцена с коробкой: колода заданий и конфетти из фетра и бумаги.
// Время идёт только через update(dt); движение карточки и кисти задано дорожками по прогрессу.
import * as THREE from 'three';
import { Spring, clamp, lerp, minJerk, ss } from './motion.js';
import { Glide, aim, pinchPose } from './hands.js';
import { islands } from './cells.js';
import { TOP } from './stage.js';
import delaUrl from './assets/ui-dela.woff2';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const CHORE = islands.chore.color, INK = '#24150d', CREAM = '#f4e5c6';

/** Кубическая кривая через ключи [[время, [числа]], ...]: скорость непрерывна, на концах ноль. */
function curve(keys) {
  const T = keys.map((k) => k[0]), Y = keys.map((k) => k[1]), n = T.length, m = Y[0].length, D = Y.map(() => new Array(m).fill(0)), c = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) { const a = 1 / (T[i] - T[i - 1]), b = 1 / (T[i + 1] - T[i]), w = 2 * (a + b) - a * c[i - 1]; c[i] = b / w; for (let k = 0; k < m; k++) D[i][k] = (3 * ((Y[i][k] - Y[i - 1][k]) * a * a + (Y[i + 1][k] - Y[i][k]) * b * b) - a * D[i - 1][k]) / w; }
  for (let i = n - 2; i > 0; i--) for (let k = 0; k < m; k++) D[i][k] -= c[i] * D[i + 1][k];
  return (t, out) => { t = clamp(t, T[0], T[n - 1]); let i = 0; while (i < n - 2 && t > T[i + 1]) i++; const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u; for (let k = 0; k < m; k++) out[k] = Y[i][k] * (2 * u3 - 3 * u2 + 1) + D[i][k] * h * (u3 - 2 * u2 + u) + Y[i + 1][k] * (3 * u2 - 2 * u3) + D[i + 1][k] * h * (u3 - u2); return out; };
}

export const CARDS = [
  { title: 'Bag of bags', idea: 'An app that knows which bag you need. You still keep all the others.' },
  { title: 'The other sock', idea: 'One photo of a sock. It finds the match, or tells you to let go.' },
  { title: 'Whose turn is the trash?', idea: "It remembers who took it out last time. It doesn't take sides." },
  { title: 'The thirsty plant', idea: 'The plant texts you first. Politely, then less politely.' },
  { title: 'A present for mom', idea: 'All year it writes down what she liked. In March you just open the list.' },
  { title: 'Guest wifi password', idea: 'Guests scan the fridge magnet. Nobody reads out capital letters again.' },
  { title: 'Your chore here', idea: 'What do you do twice a week and hate?', blank: true },
];

const CW = 1024, CH = 1434, CARD_W = 1.86, CARD_H = 2.6, TAKE = 1.8, BACK = 1.3, CONTACT = 0.58, TUCK = 0.36;

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function grain(g, w, h, seed, alpha, light = false) {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 5200; i++) { const x = r() * w, y = r() * h, k = 1 + r() * 2; g.fillStyle = light ? `rgba(255,246,225,${alpha * (0.4 + r() * 0.6)})` : `rgba(60,32,14,${alpha * (0.3 + r() * 0.7)})`; g.fillRect(x, y, k, k * (0.7 + r())); }
  for (let i = 0; i < 380; i++) { const x = r() * w, y = r() * h, l = 8 + r() * 24; g.strokeStyle = light ? `rgba(255,245,220,${alpha * 0.7})` : `rgba(80,45,20,${alpha * 0.5})`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r() - 0.5) * 2); g.stroke(); }
}

function wrapLines(g, text, maxW) {
  const words = text.split(' '), lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width <= maxW || !line) line = t; else { lines.push(line); line = w; } }
  if (line) lines.push(line); return lines;
}

const FAM = '"Dela Card", "Arial Black", sans-serif';

function drawFace(cv, c, idx) {
  const g = cv.getContext('2d'), W = CW, H = CH;
  g.clearRect(0, 0, W, H); g.save(); roundRect(g, 0, 0, W, H, 40); g.clip(); g.fillStyle = CREAM; g.fillRect(0, 0, W, H); grain(g, W, H, 17 + idx * 13, 0.055);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(70,30,10,0.2)'; g.lineWidth = 7; g.setLineDash([23, 16]); roundRect(g, 58, 60, W - 116, H - 116, 32); g.stroke();
  g.strokeStyle = CHORE; roundRect(g, 55, 57, W - 110, H - 110, 32); g.stroke(); g.restore();
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#8f3a22'; g.font = `400 46px ${FAM}`; g.fillText('Chore', 116, 150);
  g.fillStyle = '#5a2c1c'; g.textAlign = 'center'; g.font = `400 36px ${FAM}`; g.fillText(`${idx + 1} of 7`, W / 2, 1344);
  const left = 122, maxW = W - left * 2, top = 212, bottom = 1262, area = bottom - top;
  let ts = 112, tLines = [];
  for (; ts >= 58; ts -= 3) { g.font = `400 ${ts}px ${FAM}`; tLines = wrapLines(g, c.title, maxW); if (tLines.length <= 3 && tLines.every((l) => g.measureText(l).width <= maxW)) break; }
  const tLH = ts * 1.08, extra = c.blank ? 3 * 112 + 24 : 0; let bs = 60, bLines = [], bLH = 0;
  for (; bs >= 30; bs -= 2) { g.font = `400 ${bs}px Georgia, "Times New Roman", serif`; bLines = wrapLines(g, c.idea, maxW); bLH = bs * 1.34; if (tLines.length * tLH + 44 + bLines.length * bLH + extra <= area - 12) break; }
  const total = tLines.length * tLH + 44 + bLines.length * bLH + extra, y0 = top + Math.max(0, (area - total) * 0.38);
  g.textAlign = 'left'; g.fillStyle = INK; g.font = `400 ${ts}px ${FAM}`;
  tLines.forEach((l, i) => g.fillText(l, left, y0 + ts * 0.86 + i * tLH));
  let y = y0 + tLines.length * tLH + 44; g.font = `400 ${bs}px Georgia, "Times New Roman", serif`;
  bLines.forEach((l, i) => g.fillText(l, left, y + bs * 0.86 + i * bLH));
  y += bLines.length * bLH;
  if (c.blank) { g.save(); g.strokeStyle = CHORE; g.lineWidth = 5; g.lineCap = 'round'; g.setLineDash([18, 14]); for (let k = 0; k < 3; k++) { const ly = y + 86 + k * 112; g.beginPath(); g.moveTo(left, ly); g.lineTo(W - left, ly); g.stroke(); } g.restore(); }
  g.restore();
}

function drawBackCanvas(cv) {
  const g = cv.getContext('2d'), W = CW, H = CH;
  g.clearRect(0, 0, W, H); g.save(); roundRect(g, 0, 0, W, H, 40); g.clip(); g.fillStyle = CHORE; g.fillRect(0, 0, W, H); grain(g, W, H, 91, 0.085, true);
  g.save(); g.strokeStyle = 'rgba(40,14,8,0.28)'; g.lineWidth = 7; g.setLineDash([23, 16]); g.lineCap = 'round'; roundRect(g, 58, 60, W - 116, H - 116, 32); g.stroke();
  g.strokeStyle = CREAM; roundRect(g, 55, 57, W - 110, H - 110, 32); g.stroke(); g.restore();
  g.save(); g.translate(W / 2, H / 2 - 20); g.rotate(0.1); g.lineCap = 'round'; g.lineJoin = 'round';
  const S = 330, x = -S, y = -S, w = S * 2, h = S * 2, r = 46;
  g.strokeStyle = 'rgba(40,14,8,0.3)'; g.lineWidth = 12; g.setLineDash([24, 17]); roundRect(g, x + 5, y + 6, w, h, r); g.stroke();
  g.strokeStyle = CREAM; roundRect(g, x, y, w, h, r); g.stroke();
  const pip = (px, py) => { g.beginPath(); g.arc(px, py, 27, 0, TAU); g.fillStyle = 'rgba(40,14,8,0.22)'; g.fill(); g.beginPath(); g.arc(px, py - 3, 27, 0, TAU); g.strokeStyle = CREAM; g.lineWidth = 9; g.setLineDash([12, 9]); g.stroke(); };
  for (const [a, b] of [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]) pip(a * 150, b * 150);
  g.restore(); g.restore();
}

function makeCardTextures(aniso) {
  const face = document.createElement('canvas'), back = document.createElement('canvas'); face.width = back.width = CW; face.height = back.height = CH;
  const tf = new THREE.CanvasTexture(face), tb = new THREE.CanvasTexture(back);
  for (const t of [tf, tb]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  const drawOne = (i) => { drawFace(face, CARDS[i], i); tf.needsUpdate = true; };
  const draw = () => { drawBackCanvas(back); tb.needsUpdate = true; };
  draw();
  return { face, back, tf, tb, draw, drawOne };
}

/* ====================================================================== карточки */

export function makeChore({ stage, phone = stage?.phone, hands, board, calm = false }) {
  const hand = hands.right, root = new THREE.Group(), card = new THREE.Group();
  const aniso = Math.min(phone ? 4 : 8, stage.renderer.capabilities.getMaxAnisotropy()), tex = makeCardTextures(aniso);
  let index = 0;
  const ready = (async () => {
    try { const ff = new FontFace('Dela Card', `url(${delaUrl})`); await ff.load(); document.fonts.add(ff); } catch (e) { /* остаётся запасной шрифт */ }
    tex.drawOne(index); tex.draw(); try { stage.renderer.initTexture(tex.tf); stage.renderer.initTexture(tex.tb); } catch (e) {}
    return true;
  })();
  const hull = (w, h, nx, ny) => { const g = new THREE.PlaneGeometry(w, h, nx, ny); g.userData.flat = g.attributes.position.array.slice(); return g; };
  const geoF = hull(CARD_W, CARD_H, 10, 14), geoB = hull(CARD_W, CARD_H, 10, 14);
  const matF = new THREE.MeshStandardMaterial({ map: tex.tf, roughness: 0.86, metalness: 0, alphaTest: 0.5, transparent: calm, opacity: calm ? 0 : 1 });
  const matB = new THREE.MeshStandardMaterial({ map: tex.tb, roughness: 0.9, metalness: 0, alphaTest: 0.5 });
  const meshF = new THREE.Mesh(geoF, matF), meshB = new THREE.Mesh(geoB, matB); meshB.rotation.y = Math.PI; meshB.position.z = -0.008;
  for (const m of [meshF, meshB]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
  card.add(meshF, meshB); card.name = 'карта'; root.add(card); root.name = 'chore';

  // верх колоды из board.js
  const deckTop = board?.props?.deck?.getObjectByName('deck.top') ?? null, deckHolder = board?.props?.deck ?? null;
  const deckPos = V(-1.895, 0.87, -9.698); let deckYaw = -0.12;
  function readDeck() {
    if (!deckTop) return; board.root.updateWorldMatrix(true, true); deckTop.getWorldPosition(deckPos); deckPos.y += 0.02;
    deckYaw = new THREE.Euler().setFromQuaternion(deckHolder.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
  }
  readDeck();
  const LY = { C: V(deckPos.x, deckPos.y, deckPos.z), Q: new THREE.Quaternion() }, qRx = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), qY = new THREE.Quaternion();
  const lay = () => { LY.C.set(deckPos.x, deckPos.y, deckPos.z); LY.Q.copy(qY.setFromAxisAngle(UP, deckYaw)).multiply(qRx); };
  lay();

  const GRIP = V(CARD_W / 2 - 0.05, -CARD_H / 2 + 0.07, 0.03), QHOLD = aim(V(-0.93, 0.28, 0.22), V(0.25, 0.08, 0.96)), QHOLD_I = QHOLD.clone().invert();
  const PB = pinchPose(1.0), POSE_PIN = { ...PB, curl: [PB.curl[0], PB.curl[1], [1.26, 1.4], [1.32, 1.46], [1.38, 1.5]], live: 0 }, POSE_OPEN = { name: 'open' };
  const READ = { C: V(), Q: new THREE.Quaternion(), G: V(), QH: new THREE.Quaternion() };
  function aimAtReader() {
    const v = stage.view('board'), from = V(...v.at), to = V(...v.to), dir = to.clone().sub(from).normalize();
    const tan = Math.tan(THREE.MathUtils.degToRad(v.fov / 2)) * 2, asp = stage.camera.aspect, dist = Math.max(CARD_H / (tan * 0.48), CARD_W / (tan * asp * 0.70));
    const upS = V(0, 1, 0).addScaledVector(dir, -dir.y).normalize(), n = dir.clone().negate();
    READ.C.copy(from).addScaledVector(dir, dist).addScaledVector(upS, 0.25);
    READ.Q.copy(aim(upS, n)); READ.G.copy(GRIP).applyQuaternion(READ.Q).add(READ.C); READ.QH.copy(READ.Q).multiply(QHOLD);
  }
  aimAtReader();

  const GLIE = V(), QHLIE = new THREE.Quaternion();
  const recalcLying = () => { lay(); GLIE.copy(GRIP).applyQuaternion(LY.Q).add(LY.C); QHLIE.copy(LY.Q).multiply(QHOLD); };
  recalcLying();
  const takePath = { pre: null, air: null }, backPath = { air: null, out: null }, pre0 = V();
  const o3 = [0, 0, 0];
  function plan() {
    recalcLying(); aimAtReader(); const G0 = GLIE, G1 = READ.G;
    const add = (p, x, y, z) => [p.x + x, p.y + y, p.z + z], mixp = (k, x, y, z) => [lerp(G0.x, G1.x, k) + x, lerp(G0.y, G1.y, k) + y, lerp(G0.z, G1.z, k) + z];
    pre0.set(...add(G0, 17, 8, 13));
    takePath.pre = curve([[0, pre0.toArray()], [0.26, add(G0, 3.4, 3.4, 4.2)], [CONTACT, G0.toArray()]]);
    takePath.air = curve([[CONTACT, G0.toArray()], [0.86, add(G0, 0.9, 3.6, 2.6)], [1.16, mixp(0.5, 1.6, 5.2, 3.2)], [1.46, mixp(0.9, 0.8, 1.6, 0.8)], [TAKE, G1.toArray()]]);
    const from = (k, x, y, z) => [lerp(G1.x, G0.x, k) + x, lerp(G1.y, G0.y, k) + y, lerp(G1.z, G0.z, k) + z];
    backPath.air = curve([[0, G1.toArray()], [0.24, from(0.3, 0.9, 3.2, 0.8)], [0.5, from(0.62, 1.3, 4.4, 2.2)], [0.74, add(G0, 1.1, 2.6, 0.9)], [0.9, G0.toArray()]]);
    backPath.out = curve([[0.9, G0.toArray()], [1.06, add(G0, 3.2, 3.0, 2.8)], [BACK, pre0.toArray()]]);
  }
  plan();

  const C = V(), Q = new THREE.Quaternion(), QH = new THREE.Quaternion(), QH2 = new THREE.Quaternion(), Qcard = new THREE.Quaternion(), qa = new THREE.Quaternion(), tmp = V(), HC = { pos: V(), quat: new THREE.Quaternion() }, out = { pos: V(), quat: new THREE.Quaternion() };
  let bend = -9, bendSide = -9, clock = 0, shape = null, lastIndex = -1;

  function setBend(g, sx) {
    const P = g.attributes.position, flat = g.userData.flat, w = CARD_W / 2, h = CARD_H / 2;
    for (let i = 0; i < P.count; i++) { const x = flat[i * 3], y = flat[i * 3 + 1], u = x / w, v = y / h; P.setZ(i, sx * (bend * (u * u * 0.75 + v * v * 0.35 - 0.35) + bendSide * u * v * 0.8)); }
    P.needsUpdate = true; g.computeVertexNormals();
  }
  function breatheOff(w) { return [0.05 * w * Math.sin(clock * 0.83 + 1), 0.09 * w * Math.sin(clock * 1.5)]; }
  const handTarget = () => { out.pos.copy(hand.wristFor(HC.pos, HC.quat, POSE_PIN)); out.quat.copy(HC.quat); };

  let path = 'take', fromTuck = false;
  /** Ставит карту и цель кисти для прогресса p текущей дорожки. */
  function pose(p) {
    let b = 0, bs = 0;
    if (path === 'take') {
      if (p < CONTACT) {
        const rise = fromTuck ? 1 - ss(p, 0, 0.22) : 0;
        C.copy(LY.C); C.y -= TUCK * rise; Q.copy(LY.Q); Qcard.copy(Q);
        takePath.pre(p, o3); HC.pos.set(o3[0], o3[1], o3[2]); HC.quat.copy(QHLIE);
      } else {
        takePath.air(p, o3); const kq = minJerk(clamp((p - CONTACT - 0.04) / (TAKE - CONTACT - 0.10), 0, 1));
        QH.slerpQuaternions(QHLIE, READ.QH, kq); QH.multiply(qa.setFromAxisAngle(tmp.set(0.2, 1, 0.15).normalize(), -0.22 * Math.sin(Math.PI * kq)));
        Qcard.copy(QH).multiply(QHOLD_I); C.set(o3[0], o3[1], o3[2]).addScaledVector(tmp.copy(GRIP).applyQuaternion(Qcard), -1);
        const w = ss(p, TAKE - 0.45, TAKE); if (w > 0 && !calm) { const [bx, by] = breatheOff(w); C.addScaledVector(tmp.set(1, 0, 0).applyQuaternion(READ.Q), bx).addScaledVector(tmp.set(0, 1, 0).applyQuaternion(READ.Q), by); }
        HC.pos.copy(C).addScaledVector(tmp.copy(GRIP).applyQuaternion(Qcard), 1); HC.quat.copy(QH);
        Q.copy(Qcard); b = 0.05 + 0.03 * Math.sin(Math.PI * kq); bs = 0.018 * Math.sin(clock * 2.1) * Math.sin(Math.PI * kq);
      }
    } else {
      if (p <= 0.9) {
        backPath.air(p, o3); const kq = minJerk(clamp(p / 0.9, 0, 1));
        QH.slerpQuaternions(READ.QH, QHLIE, kq); QH.multiply(qa.setFromAxisAngle(tmp.set(0.2, 1, 0.15).normalize(), -0.18 * Math.sin(Math.PI * kq)));
        Qcard.copy(QH).multiply(QHOLD_I); C.set(o3[0], o3[1], o3[2]).addScaledVector(tmp.copy(GRIP).applyQuaternion(Qcard), -1);
        if (p < 0.3 && !calm) { const w = 1 - ss(p, 0, 0.3), [bx, by] = breatheOff(w); C.addScaledVector(tmp.set(1, 0, 0).applyQuaternion(READ.Q), bx).addScaledVector(tmp.set(0, 1, 0).applyQuaternion(READ.Q), by); }
        HC.pos.copy(C).addScaledVector(tmp.copy(GRIP).applyQuaternion(Qcard), 1); HC.quat.copy(QH);
        Q.copy(Qcard); b = 0.05 * (1 - kq); bs = 0;
      } else {
        const tuck = ss(p, 0.92, BACK - 0.02);
        C.copy(LY.C); C.y -= TUCK * tuck; Q.copy(LY.Q); Qcard.copy(LY.Q);
        backPath.out(p, o3); HC.pos.set(o3[0], o3[1], o3[2]); QH.copy(QHLIE).multiply(qa.setFromAxisAngle(tmp.set(1, 0, 0), 0.28 * ss(p, 0.9, 1.08) * (1 - ss(p, 1.08, BACK)))); HC.quat.copy(QH);
        b = 0; bs = 0;
      }
    }
    card.position.copy(C); card.quaternion.copy(Q);
    if (lastIndex !== index) { lastIndex = index; tex.drawOne(index); }
    if (Math.abs(b - bend) + Math.abs(bs - bendSide) > 1e-4) { bend = b; bendSide = bs; setBend(geoF, 1); setBend(geoB, -1); }
    if (!calm) handTarget();
  }
  const setPose = (n, time = 0.22) => { if (shape !== n) { shape = n; hand.pose(n === 'pinch' ? { ...POSE_PIN, name: 'pinch' } : POSE_OPEN, time); } };

  const ST = { p: 0, dir: 0, done: null, held: false, handOn: false }, rate = new Glide([0]);
  let pending = -1, restTuck = false, takes = 0, calmK = calm ? 0 : 1, calmTarget = 0, calmDir = 0, calmDone = null;
  const limits = () => (path === 'back' ? BACK : TAKE);

  function endMove(ok) {
    const done = ST.done; ST.done = null; ST.dir = 0; rate.set([0]); done?.(ok);
  }
  function finishTake(ok) { // p === TAKE
    if (ST.handOn) hand.finish(); // сначала фиксируем кисть там, где она сейчас, потом меняем цель
    ST.p = TAKE; ST.held = true; restTuck = false; pose(TAKE);
    if (ST.handOn) { hand.drive(() => out); setPose('pinch', 0.01); }
    endMove(ok);
  }
  function finishLying(ok) { // take p === 0
    if (ST.handOn) hand.finish();
    ST.p = 0; ST.held = false; pose(0);
    if (ST.handOn) { hand.hide(); ST.handOn = false; }
    shape = null; endMove(ok);
  }
  function finishBack(ok) {
    if (ST.handOn) hand.finish();
    ST.p = BACK; ST.held = false; pose(BACK);
    if (ST.handOn) { hand.hide(); ST.handOn = false; }
    shape = null; pending = (index + 1) % CARDS.length; restTuck = true; endMove(ok);
  }
  function finishReadBack(ok) { // back p === 0
    if (ST.handOn) hand.finish();
    ST.p = 0; path = 'take'; pose(TAKE); ST.held = true;
    if (ST.handOn) hand.drive(() => out);
    endMove(ok);
  }

  function startTake() {
    if (pending >= 0) { index = pending; pending = -1; }
    fromTuck = restTuck; takes++;
    path = 'take'; ST.p = 0; ST.held = false; ST.handOn = true; shape = null;
    pose(0); hand.place(out.pos, out.quat); hand.show(); hand.drive(() => out); setPose('open', 0.2);
  }
  function calmGo(d) {
    if (ST.done && ST.dir === d) return Promise.resolve(true);
    if (d > 0) {
      if (calmTarget === 1 && !ST.done) return Promise.resolve(true);
      if (ST.done) { const old = ST.done; ST.done = null; old(false); }
      if (pending >= 0) { index = pending; pending = -1; }
      path = 'take'; ST.p = TAKE; ST.held = true; pose(TAKE);
    } else {
      if (calmTarget === 0 && !ST.done) return Promise.resolve(true);
      if (ST.done) { const old = ST.done; ST.done = null; old(false); }
      path = 'back'; ST.p = 0;
    }
    calmTarget = d > 0 ? 1 : 0; calmDir = d; ST.dir = d; ST.done = null;
    return new Promise((r) => { ST.done = r; });
  }
  function calmStep(dt) {
    clock += dt; const sp = dt / 0.28; calmK = clamp(calmK + Math.sign(calmTarget - calmK) * Math.min(Math.abs(calmTarget - calmK), sp), 0, 1);
    if (path === 'take') pose(TAKE); else pose(0);
    card.visible = calmK > 0.0005; matF.opacity = calmK;
    if (calmK === calmTarget && ST.dir) {
      const d = ST.dir; ST.dir = 0; const done = ST.done; ST.done = null;
      if (d > 0) { ST.held = true; restTuck = false; }
      else { ST.held = false; restTuck = true; pending = (index + 1) % CARDS.length; card.visible = false; path = 'take'; ST.p = 0; pose(0); }
      done?.(true);
    }
  }
  if (calm) { pose(TAKE); card.visible = false; matF.opacity = 0; } else pose(0);

  const corner = (sx, sy) => { tmp.set(sx * CARD_W / 2, sy * CARD_H / 2, 0).applyQuaternion(card.quaternion).add(card.position); return tmp.toArray(); };

  return {
    root, ready,
    take() {
      if (calm) return calmGo(1);
      const want = path === 'back' ? -1 : 1, sp = path === 'back' ? 1.24 : 1.16; // к глазам: по дорожке возврата это назад, к p = 0
      if (ST.dir) { // уже в движении: разворачиваем или продолжаем
        const old = ST.done; ST.done = null; const pr = new Promise((r) => { ST.done = r; }); ST.dir = want; rate.to([want * sp], 0.75); old?.(false); return pr;
      }
      if (path === 'take') {
        if (ST.p >= TAKE && ST.held) return Promise.resolve(true);
        const pr = new Promise((r) => { ST.done = r; });
        startTake(); ST.dir = 1; rate.to([1.16], 0.5);
        return pr;
      }
      // path === 'back' в покое: либо уже у глаз, либо карта убрана
      if (ST.p <= 0) { path = 'take'; ST.p = TAKE; finishTake(true); return Promise.resolve(true); }
      path = 'take'; ST.p = 0; // карта внутри стопки: начинаем новый подъём с той же точки
      const pr = new Promise((r) => { ST.done = r; });
      startTake(); ST.dir = 1; rate.to([1.16], 0.5);
      return pr;
    },
    back() {
      if (calm) return calmGo(-1);
      const want = path === 'take' ? -1 : 1, sp = path === 'back' ? 1.24 : 1.16; // на стол: по дорожке подъёма это назад, по дорожке возврата вперёд
      if (ST.dir) {
        const old = ST.done; ST.done = null; const pr = new Promise((r) => { ST.done = r; }); ST.dir = want; rate.to([want * sp], 0.75); old?.(false); return pr;
      }
      if (path === 'take') {
        if (ST.p <= 0) return Promise.resolve(true);
        path = 'back'; ST.p = 0; // из чтения переходим на дорожку возврата
      } else if (ST.p >= BACK) return Promise.resolve(true);
      const pr = new Promise((r) => { ST.done = r; });
      ST.dir = 1; pose(ST.p); rate.to([1.24], 0.5);
      return pr;
    },
    finish() {
      if (calm) { if (!ST.dir) return; calmK = calmTarget; const d = ST.dir, done = ST.done; ST.dir = 0; ST.done = null; if (d > 0) { ST.held = true; ST.p = TAKE; } else { ST.held = false; pending = (index + 1) % CARDS.length; restTuck = true; } card.visible = calmK > 0.0005; matF.opacity = calmK; done?.(true); return; }
      if (!ST.dir) return;
      const toEnd = ST.dir > 0; ST.p = toEnd ? limits() : 0; ST.dir = 0; rate.set([0]);
      if (path === 'take') { if (ST.p >= TAKE) { ST.dir = 1; finishTake(true); } else finishLying(true); }
      else { if (ST.p >= BACK) finishBack(true); else finishReadBack(true); }
    },
    resize() { plan(); if (path === 'take' && ST.p > 0 && ST.p <= TAKE) pose(ST.p); else if (ST.held) pose(TAKE); },
    update(dt) {
      if (calm) { calmStep(dt); return; }
      clock += dt;
      if (!ST.dir) { if (ST.handOn) pose(ST.p); return; }
      const r = rate.update(dt)[0], full = limits(), to = ST.dir > 0 ? full : 0;
      ST.p = clamp(ST.p + r * dt, 0, full); pose(ST.p);
      if (ST.handOn) setPose(path === 'take' ? (ST.p < 0.28 ? 'open' : 'pinch') : (ST.p < 0.88 ? 'pinch' : 'open'));
      if (ST.p === to && r * ST.dir > -1e-9) {
        if (ST.dir > 0) { if (to >= full) { path === 'take' ? finishTake(true) : finishBack(true); } }
        else { if (to <= 0) { path === 'take' ? finishLying(true) : finishReadBack(true); } }
      }
    },
    get out() { return ST.handOn || ST.held; },
    get card() { return index; },

    camera() { return stage.view('board'); },
    probes() {
      return {
        'карта': card.position.toArray(), 'карта.поворот': card.quaternion.toArray(),
        'карта.уг1': corner(-1, -1), 'карта.уг2': corner(1, -1), 'карта.уг3': corner(1, 1), 'карта.уг4': corner(-1, 1),
        'правая кисть': hand.node.position.toArray(), 'правая кисть.поворот': hand.node.quaternion.toArray(),
      };
    },
  };
}

/* ====================================================================== финал */

export function makeFinale({ stage, phone = stage?.phone, hero, board, calm = false }) {
  const scene = stage.scene, root = new THREE.Group(); root.name = 'finale'; scene.add(root);
  // коробка финиша: позиция из board.js, своя крышка с шарниром у дальнего края
  const boxPos = V(10.6, 0.19, -10.1); let boxYaw = -0.25;
  const fb = board?.props?.finishbox;
  if (fb) { board.root.updateWorldMatrix(true, true); fb.getWorldPosition(boxPos); boxYaw = new THREE.Euler().setFromQuaternion(fb.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y; }
  const hinge = new THREE.Group(); hinge.position.set(0, 0.58, -1.2); hinge.rotation.y = boxYaw; hinge.position.applyAxisAngle(UP, boxYaw).add(boxPos);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(3.78, 0.14, 2.62), new THREE.MeshStandardMaterial({ color: islands.finish.color, roughness: 0.82 }));
  lid.position.set(0, 0.04, 1.25); lid.castShadow = lid.receiveShadow = true; hinge.add(lid); root.add(hinge);
  const lidAngle = new Spring(0, 0.42, 1), lidKick = new Spring(0, 0.3, 0.5);

  const N = 24, palette = Object.values(islands).map((v) => v.color);
  const gGeo = new THREE.PlaneGeometry(0.72, 0.54, 1, 1), gMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, side: THREE.DoubleSide });
  const scraps = new THREE.InstancedMesh(gGeo, gMat, N); scraps.name = 'обрывки'; scraps.castShadow = scraps.receiveShadow = true; scraps.frustumCulled = false;
  const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), VX = new Float32Array(N), VY = new Float32Array(N), VZ = new Float32Array(N), RX = new Float32Array(N), RY = new Float32Array(N), RZ = new Float32Array(N), WX = new Float32Array(N), WY = new Float32Array(N), WZ = new Float32Array(N), PH = new Float32Array(N), SC = new Float32Array(N), LAND = new Float32Array(N), FLY = new Float32Array(N);
  let seed = 23; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) {
    const col = new THREE.Color(palette[i % palette.length]); scraps.setColorAt(i, col); SC[i] = 0.95 + rnd() * 0.65;
    const a = (i / N) * TAU + rnd() * 0.3, rad = 0.5 + rnd() * 0.9;
    RX[i] = rnd() * TAU; RY[i] = rnd() * TAU; RZ[i] = rnd() * TAU; WX[i] = (rnd() - 0.5) * 9; WY[i] = (rnd() - 0.5) * 6; WZ[i] = (rnd() - 0.5) * 8; PH[i] = rnd() * TAU; FLY[i] = 0;
    X[i] = boxPos.x + Math.cos(a) * rad; Z[i] = boxPos.z + Math.sin(a) * rad * 0.7 * 0.85; Y[i] = boxPos.y + 0.5;
  }
  scraps.instanceColor.needsUpdate = true; root.add(scraps);
  const M = new THREE.Matrix4(), qx = new THREE.Quaternion(), qy = new THREE.Quaternion(), qz = new THREE.Quaternion(), sv = V(), tv = V();
  const surfaceY = (x, z) => (x > -15.2 && x < 15.2 && z > -13.2 && z < 9 ? 0.2 : TOP + 0.02);
  const dispose = () => { for (let i = 0; i < N; i++) M.makeScale(0, 0, 0).setPosition(0, -99, 0), scraps.setMatrixAt(i, M); scraps.instanceMatrix.needsUpdate = true; };

  let state = 'idle', t = 0, stay = 0, fade = 0, done = null, landedAll = 0; const zero = () => { for (let i = 0; i < N; i++) { FLY[i] = 0; M.makeScale(0, 0, 0).setPosition(0, -99, 0); scraps.setMatrixAt(i, M); } scraps.instanceMatrix.needsUpdate = true; };
  zero();


  function launch() {
    state = 'play'; t = 0; stay = 0; fade = 0; landedAll = 0; lidAngle.to(0.62, 0.42); lidAngle.kick(0.9); lidKick.kick(0.6);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + (rnd() - 0.5) * 0.5, rad = 0.3 + rnd() * 0.85, sp = 3.6 + rnd() * 6.4;
      const cx = Math.cos(a), cz = Math.sin(a);
      X[i] = boxPos.x + cx * rad; Z[i] = boxPos.z + cz * rad * 0.72; Y[i] = boxPos.y + 0.55 + rnd() * 0.1;
      VX[i] = cx * sp * 0.95 + 0.8; VZ[i] = cz * sp * 0.78 + 2.2; VY[i] = 8.6 + rnd() * 4.4;
      WX[i] = (rnd() - 0.5) * 11; WY[i] = (rnd() - 0.5) * 7; WZ[i] = (rnd() - 0.5) * 10; PH[i] = rnd() * TAU; FLY[i] = 1; LAND[i] = 0;
      RX[i] = rnd() * TAU; RY[i] = rnd() * TAU; RZ[i] = rnd() * TAU;
    }
  }
  function finishAll() {
    lidAngle.to(0, 0.45); lidKick.set(0); dispose();
    for (let i = 0; i < N; i++) FLY[i] = 0;
    state = 'idle'; const d = done; done = null; d?.(true);
  }

  return {
    play() {
      if (state !== 'idle') { if (state === 'play') return Promise.resolve(false); }
      const pr = new Promise((r) => { done = r; });
      if (calm) { state = 'calm'; t = 0; lidAngle.to(0.5, 0.4); return pr; }
      launch(); return pr;
    },
    finish() { if (state === 'idle') return; finishAll(); },
    update(dt) {
      const la = clamp(lidAngle.update(dt) + lidKick.update(dt), 0, 1.2); hinge.rotation.x = -la;
      if (state === 'idle') return;
      if (state === 'calm') { t += dt; if (t > 0.4) { state = 'idle'; const d = done; done = null; d?.(true); } return; }
      t += dt; let landed = 0, moving = 0;
      for (let i = 0; i < N; i++) {
        if (!FLY[i]) { landed++; continue; }
        if (!LAND[i]) {
          moving++;
          // сопротивление воздуха и покачивание бумаги: вниз падает медленно, в стороны сносит волной
          const drag = 1.9, g = -9.2, k = 1 - Math.exp(-drag * dt);
          VX[i] += (Math.sin(t * 2.4 + PH[i]) * 2.2 - VX[i] * 0.5) * k; VZ[i] += (Math.sin(t * 1.9 + PH[i] * 1.7 + 1.3) * 2.0 + Math.cos(t * 2.1 + PH[i]) * 1.2 - VZ[i] * 0.5) * k;
          VY[i] += g * dt; VY[i] *= Math.exp(-0.55 * dt);
          X[i] += VX[i] * dt; Z[i] += VZ[i] * dt; Y[i] += VY[i] * dt;
          RX[i] += WX[i] * dt * (0.6 + 0.4 * Math.sin(t * 3 + PH[i])); RY[i] += WY[i] * dt; RZ[i] += (WZ[i] + Math.sin(t * 4.2 + PH[i]) * 3.4) * dt;
          const sy = surfaceY(X[i], Z[i]);
          if (Y[i] <= sy && VY[i] < 0) { Y[i] = sy; LAND[i] = 1; RX[i] = 0; RZ[i] = 0; RY[i] = (rnd() - 0.5) * 0.8; moving--; }
        } else landed++;
      }
      if (t > 1.2 && landed >= N && !stay) stay = 0.0001;
      let scale = 1;
      if (stay) { stay += dt; if (stay > 6) { fade += dt; scale = Math.max(0, 1 - fade / 0.75); } }
      for (let i = 0; i < N; i++) {
        if (!FLY[i]) continue;
        qx.setFromAxisAngle(tv.set(1, 0, 0), RX[i]); qy.setFromAxisAngle(tv.set(0, 1, 0), RY[i]); qz.setFromAxisAngle(tv.set(0, 0, 1), RZ[i]); qx.premultiply(qy).multiply(qz);
        M.compose(sv.set(X[i], Y[i], Z[i]), qx, tv.setScalar(SC[i] * scale)); scraps.setMatrixAt(i, M);
      }
      scraps.instanceMatrix.needsUpdate = true;
      if (scale <= 0 && fade > 0) { finishAll(); }
    },
    probes() {
      const o = {}; for (let i = 0; i < 6; i++) o['обрывок' + (i + 1)] = [X[i], Y[i], Z[i]];
      o['крышка'] = hinge.quaternion.toArray(); return o;
    },
    get busy() { return state !== 'idle'; },
  };
}

