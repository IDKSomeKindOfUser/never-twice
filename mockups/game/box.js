// Коробка игры: лоток, крышка и сцена открытия руками. Вся сцена это функция одного указателя p (секунды сцены),
// поэтому открытие можно развернуть в закрытие на полпути: указатель плавно тормозит и едет обратно.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { track, minJerk, ss, lerp, clamp } from './motion.js';
import { lang } from './lang.js';
import { TOP, BOX } from './stage.js';
import { sfx } from './sound.js';
import { aim, HAND, POSES, LAG, pack, Glide } from './hands.js';
import topUrl from './assets/box-top.jpg';
import frontUrl from './assets/box-front.jpg';
import sideUrl from './assets/box-side.jpg';

const V3 = THREE.Vector3, Q = THREE.Quaternion, V = (x, y, z) => new V3(x, y, z);
const { w: BW, h: BH, d: BD, lid: LH, wall: T } = BOX;
const REST = TOP + BH - 2.1 + 0.25; // высота середины закрытой крышки
/* Времена сцены, секунды */
export const OPEN = { touch: 1.02, lift: 1.2, toCam: [2.62, 3.36], cover: 3.42, away: [3.46, 4.45], end: 4.48 };
const HANDS_IN = 0.35; // p, когда руки входят в кадр
const D = 0.34 * HAND, GRIP_Y = 0.85, GRIP_Z = 5.6; // запястье: отступ от стенки, выше середины крышки, ближе к зрителю

const PX = track([[0, 0], [1.2, 0], [1.48, 0.1], [1.75, -0.06], [2.05, 0], [OPEN.end, 0]]);
const PY = track([[0, 0], [OPEN.lift, 0], [1.46, 0.3], [1.64, 0.5], [1.98, 4.4], [2.35, 10.2], [2.75, 12.7], [3.3, 13.4], [OPEN.end, 13.6]]);
const PZ = track([[0, 0], [1.75, 0], [2.3, -3.4], [2.75, -5], [OPEN.end, -5]]);
const RX = track([[0, 0], [1.2, 0], [1.5, 0.028], [1.7, 0.012], [1.95, 0.06], [2.4, 0.5], [2.8, 0.68], [OPEN.end, 0.7]]);
const RZ = track([[0, 0], [1.2, 0], [1.46, 0.026], [1.7, -0.016], [2.1, 0.02], [2.6, 0], [OPEN.end, 0]]);
const u01 = (p, [a, b]) => minJerk((p - a) / (b - a));

export async function makeBox({ stage, phone = stage.phone, onCover = null, views = ['box', 'open', 'board'] } = {}) {
  // Русские картинки грузятся только для ru; английский путь берёт прежние файлы без лишней работы.
  const urls = lang === 'ru' ? await Promise.all([
    import('./assets/box-top-ru.jpg').then((m) => m.default),
    import('./assets/box-front-ru.jpg').then((m) => m.default),
    import('./assets/box-side-ru.jpg').then((m) => m.default),
  ]) : [topUrl, frontUrl, sideUrl];
  const ld = new THREE.TextureLoader(), maps = await Promise.all(urls.map((u) => ld.loadAsync(u))); maps.forEach((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; });
  const root = new THREE.Group(), lid = new THREE.Group(), tray = new THREE.Group(), inside = new THREE.Group(); root.name = 'коробка'; root.add(tray, lid); tray.add(inside);
  // мелкое зерно картона, чтобы бумага не выглядела пластиком
  const N = 128, gd = new Uint8Array(N * N * 4); let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); for (let i = 0; i < N * N; i++) { const v = 110 + rnd() * 60; gd.set([v, v, v, 255], i * 4); }
  const grain = new THREE.DataTexture(gd, N, N); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(9, 6); grain.magFilter = THREE.LinearFilter; grain.minFilter = THREE.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.needsUpdate = true;
  const mat = (color, rough, map = null) => new THREE.MeshStandardMaterial({ color, roughness: rough, map, bumpMap: phone ? null : grain, bumpScale: 0.35 });
  const card = mat('#e7d9bf', 0.85), red = mat('#c9452b', 0.78), felt = mat('#5f9455', 1);
  const slab = (g, m, w, h, d, x, y, z, r = 0.07) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const sheet = (m, w, h, pos, rot) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat('#ffffff', 0.62, m)); o.position.set(...pos); o.rotation.set(...rot); o.receiveShadow = true; lid.add(o); };
  slab(lid, card, BW, T, BD, 0, LH / 2, 0); for (const s of [1, -1]) { slab(lid, card, BW, LH, T, 0, 0, s * (BD / 2 - T / 2)); slab(lid, card, T, LH, BD, s * (BW / 2 - T / 2), 0, 0); }
  const e = 0.02, H2 = Math.PI / 2; sheet(maps[0], BW - 0.1, BD - 0.1, [0, LH / 2 + T / 2 + e, 0], [-H2, 0, 0]);
  sheet(maps[1], BW - 0.1, LH + 0.1, [0, 0.07, BD / 2 + e], [0, 0, 0]); sheet(maps[2], BD - 0.1, LH + 0.1, [BW / 2 + e, 0.07, 0], [0, H2, 0]); sheet(maps[2], BD - 0.1, LH + 0.1, [-BW / 2 - e, 0.07, 0], [0, -H2, 0]); 
  const back = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.1, LH + 0.1), mat('#b02a12', 0.62)); back.position.set(0, 0.07, -BD / 2 - e); back.rotation.y = Math.PI; lid.add(back);
  const w = BW - 0.9, d = BD - 0.9; slab(tray, red, w, T, d, 0, TOP + T / 2, 0, 0.05); for (const s of [1, -1]) { slab(tray, red, w, BH, T, 0, TOP + BH / 2, s * d / 2, 0.05); slab(tray, red, T, BH, d, s * w / 2, TOP + BH / 2, 0, 0.05); }
  slab(tray, felt, w - T, 0.5, d - T, 0, 2.45, 0, 0.05).castShadow = false; // зелёное дно, верх на 2.7
  /* ---- движение как функция указателя ---- */
  const view = (n) => { const v = stage.view(n), k = phone && n === 'open' ? 1.1 : 1; return { at: V(...v.at).sub(V(...v.to)).multiplyScalar(k).add(V(...v.to)), to: V(...v.to), fov: v.fov }; };
  const cam = { at: V(0, 0, 0), to: V(0, 0, 0), fov: 38, q: new Q() }, up = V(0, 1, 0), m4 = new THREE.Matrix4();
  let vs = views.map(view), aspect = 0;
  const camAt = (p) => {
    if (stage.camera.aspect !== aspect) { aspect = stage.camera.aspect; vs = views.map(view); }
    const a = u01(p, [1.0, 2.5]), b = u01(p, [2.75, 4.2]), [A, B, C] = vs; cam.at.lerpVectors(A.at, B.at, a).lerp(C.at, b); cam.to.lerpVectors(A.to, B.to, a).lerp(C.to, b); cam.fov = lerp(lerp(A.fov, B.fov, a), C.fov, b);
    cam.q.setFromRotationMatrix(m4.lookAt(cam.at, cam.to, up)); return cam;
  };
  const hov = new Glide([0]), eul = new THREE.Euler(), q2 = new Q(), v2 = V(0, 0, 0), L = { pos: V(0, 0, 0), quat: new Q() };
  const lidAt = (p, out = L) => {
    out.pos.set(PX(p), REST + PY(p) + hov.x[0] * 0.42, PZ(p)); out.quat.setFromEuler(eul.set(RX(p) + hov.x[0] * 0.022, 0, RZ(p)));
    const k = u01(p, OPEN.toCam); if (k <= 0) return out;
    // к камере: крышка встаёт лицом к зрителю на таком расстоянии, чтобы закрыть весь кадр с запасом
    const c = camAt(p), hh = 2 * Math.tan(THREE.MathUtils.degToRad(c.fov / 2)), dist = Math.min(BD / hh, BW / (hh * aspect), 26) * 0.74, x = u01(p, OPEN.away), half = hh * dist / 2;
    v2.set(-x * (half * aspect + BW / 2 + 17), -x * (half * 0.9 + 20) + 1.6 * Math.sin(Math.PI * x) ** 2, -dist - LH / 2 - x * 3).applyQuaternion(c.q).add(c.at);
    q2.setFromEuler(eul.set(H2 - 0.05 - x * 0.35, x * 0.35, 0)); eul.set(0, 0, x * 0.5); q2.premultiply(new Q().setFromEuler(eul)).premultiply(c.q);
    out.pos.lerp(v2, k); out.pos.y += 1.2 * Math.sin(Math.PI * k) ** 2; out.quat.slerp(q2, k); return out;
  };
  const HP = pack(POSES.lid), WIDE = pack({ ...POSES.open, thumb: [-0.05, 0, -0.15], live: 0.35 }), FAR = pack({ ...POSES.rest, live: 0.6 });
  const make = (side) => {
    const late = side > 0 ? 0 : 0.055, gp = V(side * (BW / 2 + e + D), GRIP_Y, GRIP_Z), gq = aim(V(0, -Math.sin(0.1), -Math.cos(0.1)), V(-side, 0, 0)), q0 = aim(V(-side * 0.35, 0.35, -1), V(-side * 0.75, -0.8, 0)), out = { pos: V(0, 0, 0), quat: new Q() }, L2 = { pos: V(0, 0, 0), quat: new Q() }, s = V(0, 0, 0), tilt = new Q();
    const at = (p) => {
      lidAt(p, L2); out.pos.copy(gp).applyQuaternion(L2.quat).add(L2.pos); out.quat.copy(L2.quat).multiply(gq); if (p >= OPEN.touch) return out;
      // вход: дуга снизу сбоку из-за нижнего края кадра, в конце ладонь подходит к стенке снаружи
      const c = vs[0], pitch = Math.atan2(c.at.y - c.to.y, c.at.z - c.to.z) + THREE.MathUtils.degToRad(c.fov / 2), u = clamp((p - late) / (OPEN.touch - 0.08 - late), 0, 1), k = minJerk(u), b = 64 * (u * (1 - u)) ** 3, gap = 1 - minJerk((p - 0.62 - late) / (OPEN.touch - 0.62 - late));
      s.set(side * 18.5, 2.8, c.at.z - (c.at.y - 13) / Math.tan(pitch) + 10); out.pos.x += side * 2.3 * gap; s.lerp(out.pos, k); s.x += side * 1.6 * b; s.y += 3.2 * b; out.pos.copy(s);
      tilt.copy(q0); out.quat.copy(tilt.slerp(out.quat, minJerk((p - late - 0.1) / 0.8))); return out;
    };
    const fing = (p, x) => { for (let i = 0; i < x.length; i++) { const a = minJerk((p - late - 0.1 - LAG[i] * 0.5) / 0.5), b = minJerk((p - late - (i > 7 && i < 11 ? 0.8 : 0.6) - LAG[i] * 0.45) / 0.32); x[i] = lerp(lerp(FAR[i], WIDE[i], a), HP[i], b); } return x; };
    return { at, fing, gp, x: new Array(HP.length).fill(0) };
  };
  const arms = { right: make(1), left: make(-1) };
  /* ---- указатель ---- */
  let p = 0, rate = new Glide([0]), dir = 0, done = null, hands = null, since = 0, hold = null;
  const place = () => { lidAt(p); lid.position.copy(L.pos); lid.quaternion.copy(L.quat); const past = p >= OPEN.cover; if (tray.visible === past) { tray.visible = !past; api.onCover?.(past); } lid.visible = p < OPEN.end; };
  const elb = V(0, 0, 0), eg = V(0, 0, 0);
  const fingers = () => { if (!hands) return; for (const n of ['right', 'left']) { const h = hands[n], A = arms[n]; A.fing(p, A.x); const k = hold ? ss(since, 0, 0.3) : 1; h.fing.set(hold ? A.x.map((v, i) => lerp(hold[n][i], v, k)) : A.x);
    // у самой камеры предплечье вытягивается вдоль кисти и наружу, чтобы рукав не резал край крышки
    const k2 = u01(p, [2.75, 3.4]); h.elbow = null; if (k2 > 0) { const o = A.at(p); h.elbowGoal(elb); eg.set(0, -22, -7).applyQuaternion(o.quat).add(o.pos); h.elbow = (A.elbow ??= V(0, 0, 0)).lerpVectors(elb, eg, k2); }
  } };
  const stop = (ok) => { const f = done; done = null; dir = 0; rate.set([0]); if (hands) { for (const n of ['right', 'left']) { hands[n].park(); } } hands = null; f?.(ok); };
  const go = (d, h) => {
    if (dir === d) return new Promise((r) => { const prev = done; done = (ok) => { prev?.(ok); r(ok); }; });
    if (!dir && p === (d > 0 ? OPEN.end : 0)) return Promise.resolve(true);
    const prev = done; done = null; const fresh = !dir; dir = d; hov.to([0], 0.45);
    if (fresh) { rate.set([d]); hands = h ?? null; since = 0; hold = null; if (hands) for (const n of ['right', 'left']) { const H = hands[n]; if (!H.root.visible || d < 0) { const o = arms[n].at(p); H.place(o.pos, o.quat); H.show(); } else (hold ??= {})[n] = [...H.fing.x]; if (hold && !hold[n]) hold[n] = [...arms[n].fing(p, arms[n].x)]; H.drive(() => arms[n].at(p)); }   if (hands && !hold) { fingers(); for (const n of ['right', 'left']) { const H = hands[n]; H.elb.set(H.elbowGoal(V(0, 0, 0)).sub(H.pos)); H.settle(0); } } } else rate.to([d], 0.45);
    prev?.(false); return new Promise((r) => { done = r; });
  };
  const api = {
    root, lid, tray, inside, onCover, duration: OPEN.end,
    /** Открыть руками. Обещание: true дошло до конца, false сцену развернули. */
    open: (h) => go(1, h), close: (h) => go(-1, h),
    /** Подсказка при наведении: крышка чуть приподнимается. */
    hover(on) { const g = on && !dir && p === 0 ? 1 : 0; if (g !== hov.goal[0]) hov.to([g], 0.46); },
    finish() { if (!dir) { hov.set([...hov.goal]); place(); return; } p = dir > 0 ? OPEN.end : 0; hov.set([0]); place(); stop(true); },
    /** Камера сцены: без аргумента для текущего момента, null вне сцены. */
    camera(t) { if (t === undefined && !dir) return null; const c = camAt(t ?? p); return { at: c.at.toArray(), to: c.to.toArray(), fov: c.fov }; },
    /** Вызывать раньше hands.update(dt): руки берут положение крышки этого же кадра. */
    update(dt) { hov.update(dt); let end = false; if (dir) { const p0 = p; since += dt; p = clamp(p + rate.update(dt)[0] * dt, 0, OPEN.end); if (dir > 0) { if (p0 < HANDS_IN && p >= HANDS_IN) sfx.play('R12', { gain: 0.45, rate: 1 }); if (p0 < OPEN.touch && p >= OPEN.touch) sfx.play('R04', { gain: 0.8, rate: 0.95 }); if (p0 < OPEN.lift && p >= OPEN.lift) sfx.play('R05', { gain: 0.75, rate: 1 }); if (p0 < OPEN.toCam[0] && p >= OPEN.toCam[0]) sfx.play('R06', { gain: 0.85, rate: 1 }); } end = p === (dir > 0 ? OPEN.end : 0) && rate.x[0] * dir > 0; } place(); fingers(); if (end) stop(true); },
    get time() { return p; }, get busy() { return dir !== 0; }, grips: arms,
    probes: () => (lid.visible ? { крышка: lid.position.toArray(), 'крышка.поворот': lid.quaternion.toArray() } : {}),
  };
  camAt(0); place(); return api;
}
