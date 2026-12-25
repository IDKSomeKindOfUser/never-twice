// День, часть вторая: мастерская, закат в горах, ночь с котом, сон кота и чистое утро.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { H, INK, makeCat, makeHero, PAPER, reach, RED, room } from './cast.js';
import { choreShapes } from './chores.js';
import { beam, glow, gloss, motes, soapFilm } from './light.js';
import { makeShelf } from './shelf.js';
import { clamp, fuse, mesh, portal, range, V, vinyl, words } from './lib.js';

const YEL = '#ffc21c';
const PINK = '#ff9dbb';
const BLUE = '#1c50dc';
const vc = () => vinyl({ vertexColors: true, side: THREE.DoubleSide });
const lathe = (pts, n = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const rbox = (x, y, z, r = 0.05) => new RoundedBoxGeometry(x, y, z, 4, r);

/** Кыргызский узор «рога барана» полосой: для юрты и ковра. */
function ornament({ bg, ink, repeat }) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 256, 128);
  x.strokeStyle = ink; x.lineWidth = 13; x.lineCap = 'round';
  for (const s of [-1, 1]) {
    x.beginPath(); x.moveTo(128, 104); x.lineTo(128, 66);
    x.bezierCurveTo(128 + s * 4, 20, 128 + s * 84, 14, 128 + s * 82, 58);
    x.bezierCurveTo(128 + s * 80, 92, 128 + s * 38, 88, 128 + s * 44, 58);
    x.stroke();
  }
  x.fillStyle = ink;
  for (const px of [0, 256]) { x.beginPath(); x.moveTo(px, 34); x.lineTo(px + 20, 64); x.lineTo(px, 94); x.lineTo(px - 20, 64); x.fill(); }
  x.fillRect(0, 0, 256, 7); x.fillRect(0, 121, 256, 7);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.repeat.x = repeat; t.anisotropy = 8;
  return t;
}

/* ---------- 4. Мастерская: дела входят, приложения выходят ---------- */
export function workshop({ env, models, phone }) {
  const GREEN = '#0b7a52';
  const { scene } = room(env, { bg: GREEN, ground: '#075c3d', hemi: 1.0, shadow: 0.3, span: 7, mirror: phone ? null : { power: 0.4 } });
  const g = new THREE.Group();
  g.scale.setScalar(phone ? 0.76 : 0.92);
  scene.add(g);
  const L = phone ? 1.5 : 3.1;
  const BY = 1.9;
  const EDGE = 1.15;

  // Машина с круглым окном, за которым крутятся дела.
  const machine = new THREE.Group();
  machine.add(mesh(rbox(2.3, 2.7, 1.8, 0.28), vinyl({ color: PAPER })));
  machine.children[0].position.y = 1.45;
  const ring = mesh(lathe([[0.72, -0.12], [0.72, 0.2], [0.78, 0.27], [0.92, 0.24], [0.97, 0.1], [0.97, -0.12]], 80).rotateX(H), vinyl({ color: YEL, side: THREE.DoubleSide }));
  ring.position.set(0, 1.28, 0.92);
  const dark = new THREE.Mesh(new THREE.CircleGeometry(0.74, 64), new THREE.MeshBasicMaterial({ color: '#06281c' }));
  dark.position.set(0, 1.28, 0.915);
  const door = portal(new THREE.CircleGeometry(0.73, 72), { rim: '#ffd9c9' });
  door.position.set(0, 1.28, 1.1);
  // Стекло дверцы: выпуклое, ловит блики студии.
  const pane = new THREE.Mesh(new THREE.SphereGeometry(1.1, 48, 24, 0, Math.PI * 2, 0, 0.72).rotateX(H).translate(0, 0, -0.82), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 3, depthWrite: false }));
  pane.position.set(0, 1.28, 1.06); pane.renderOrder = 4;
  machine.add(pane);
  const shapes = choreShapes();
  const names = Object.keys(shapes);
  const paint = vc();
  const drum = ['sock', 'mug', 'plate', 'bulb'].map((n) => { const m = mesh(shapes[n], paint, false); m.scale.setScalar(0.62); m.scale.z = 0.25; machine.add(m); return m; });
  const funnel = mesh(lathe([[0.22, 0], [0.26, 0.12], [0.64, 0.5], [0.7, 0.52], [0.7, 0.58], [0.6, 0.57], [0.18, 0.06]]), vinyl({ color: PINK, side: THREE.DoubleSide }));
  funnel.position.set(-0.72, 2.76, 0.1); funnel.scale.setScalar(0.88);
  const knobs = mesh(fuse([
    [new THREE.CylinderGeometry(0.1, 0.1, 0.1, 28), RED, 0.78, 2.48, 0.93, H], [new THREE.CylinderGeometry(0.1, 0.1, 0.1, 28), BLUE, 0.48, 2.48, 0.93, H],
    [rbox(0.7, 0.14, 0.06, 0.03), INK, -0.6, 2.48, 0.91],
  ]), vc());
  const bar = mesh(rbox(1, 0.07, 0.03, 0.015).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: '#7dffb5', toneMapped: false }), false);
  bar.position.set(-0.91, 2.48, 0.945);
  machine.add(ring, dark, door, funnel, knobs, bar);
  g.add(machine);

  // Ленты стоят на стопках технологий: стек в прямом смысле держит работу.
  const cleats = [];
  const stack = [['Next.js', 'TypeScript', 'React', 'Node.js'], ['Python', 'Docker', 'PostgreSQL', 'Supabase']];
  const looks = [[PAPER, INK], [YEL, INK], [BLUE, '#fff'], [PINK, INK]];
  const blocks = [];
  for (const [k, s] of [[0, -1], [1, 1]]) {
    const cx = s * (EDGE + L / 2);
    const belt = mesh(rbox(L, 0.2, 0.95, 0.09), vinyl({ color: INK }));
    belt.position.set(cx, BY, 0);
    g.add(belt);
    const n = Math.round(L / 0.45);
    for (let i = 0; i < n; i++) { const c = mesh(rbox(0.06, 0.03, 0.86, 0.012), vinyl({ color: '#4a4c57' }), false); c.userData = { cx, off: (i / n) * L }; cleats.push(c); g.add(c); }
    stack[k].forEach((name, i) => {
      const w = phone ? 1.42 : 2.05;
      const b = mesh(rbox(w, 0.43, 0.9, 0.08), vinyl({ color: looks[(i + k * 2) % 4][0] }));
      const t = words([name], { h: phone ? 0.24 : 0.3, color: looks[(i + k * 2) % 4][1] });
      t.renderOrder = 1; t.position.set(0, 0.0, 0.456);
      b.add(t);
      b.position.set(cx + Math.sin(i * 4 + k) * 0.06, 0.225 + i * 0.44, 0);
      b.userData = { ry: Math.sin(i * 7 + k * 3) * 0.05, i, k };
      blocks.push(b); g.add(b);
    });
  }

  const hero = makeHero(models);
  hero.root.position.set(0.78, 1.95, -0.85);
  const hat = mesh(fuse([[new THREE.SphereGeometry(0.76, 48, 20, 0, 7, 0, H).scale(1, 0.72, 0.98), YEL], [new THREE.CylinderGeometry(0.92, 0.95, 0.06, 48), YEL, 0, 0.02, 0.06], [new THREE.CapsuleGeometry(0.06, 0.9, 8, 16), YEL, 0, 0.5, 0, H]]), vc());
  hat.position.set(0, 1.08, -0.03); hat.rotation.x = -0.08;
  hero.head.add(hat);
  g.add(hero.root);

  // Входят дела, выходят плитки приложений.
  const inbox = Array.from({ length: phone ? 4 : 6 }, (_, i) => { const m = mesh(shapes[names[(i * 2 + 1) % names.length]], paint); g.add(m); return m; });
  const icon = (bg, parts) => fuse([[rbox(0.72, 0.72, 0.16, 0.075), bg], ...parts]);
  const apps = [
    icon(RED, [[new THREE.CylinderGeometry(0.19, 0.17, 0.2, 32), PAPER, 0, -0.06, 0.04], [new THREE.TorusGeometry(0.2, 0.03, 12, 40), INK, 0, 0.05, 0.04, H], [new THREE.SphereGeometry(0.05, 16, 12), YEL, -0.05, 0.16, 0.08], [new THREE.SphereGeometry(0.05, 16, 12), '#27a85f', 0.07, 0.19, 0.08]]),
    icon(BLUE, [[rbox(0.3, 0.46, 0.06, 0.02), PAPER, 0, 0, 0.08], [rbox(0.22, 0.38, 0.06, 0.02), YEL, 0, -0.01, 0.1], [new THREE.SphereGeometry(0.025, 12, 10), INK, 0.07, -0.02, 0.135]]),
    icon(YEL, [[new THREE.TorusGeometry(0.2, 0.035, 12, 40, Math.PI), INK, 0, 0, 0.09], [new THREE.CapsuleGeometry(0.06, 0.1, 6, 16), RED, -0.2, -0.05, 0.09], [new THREE.CapsuleGeometry(0.06, 0.1, 6, 16), RED, 0.2, -0.05, 0.09]]),
  ];
  const outbox = Array.from({ length: phone ? 3 : 5 }, (_, i) => { const m = mesh(apps[i % 3], paint); g.add(m); return m; });

  const word = phone ? words(['Chores in,', 'apps out.'], { h: 0.72, color: '#fff' }) : words(['Chores in, apps out.'], { h: 0.82, color: '#fff' });
  word.position.set(0, phone ? 4.5 : 4.12, -2);
  scene.add(word);
  let kick = 0;
  let run = 0;
  return {
    scene, tone: '#ffffff', bg: GREEN, door, from: 0.58, normal: V(0, 0.02, 1),
    keys: phone
      ? [[-0.45, 0, 2, 27, 0, 1.6, 0], [0, 0, 2.6, 21, 0, 1.9, 0], [0.24, 0, 2.9, 18, 0, 2.05, 0], [0.56, 0, 2.7, 17.6, 0, 2.05, 0], [0.82, 0, 1.3, 5, 0, 1, 0]]
      : [[-0.45, 0, 2, 20, 0, 1.6, 0], [0, 0, 2.8, 15, 0, 2, 0], [0.24, 0, 2.8, 12.6, 0, 1.8, 0], [0.56, 0, 2.6, 12.2, 0, 1.8, 0], [0.82, 0, 1.5, 4.2, 0, 1.3, 0]],
    poke() { kick = 1; },
    tick({ u, time, dt, pointer }) {
      pane.material.opacity = 0.16 * (1 - range(u, 0.5, 0.6)); pane.visible = u < 0.6;
      kick *= Math.exp(-dt * 1.6);
      run += dt * (1 + kick * 3);
      const hum = 0.006 + kick * 0.03;
      machine.position.set(Math.sin(time * 41) * hum, 0, 0);
      machine.scale.y = 1 + Math.sin(time * 23) * hum * 0.6;
      drum.forEach((m, i) => { const a = -run * 2.4 + (i * Math.PI) / 2; m.position.set(Math.cos(a) * 0.36, 1.28 + Math.sin(a) * 0.36, 0.99); m.rotation.z = a * 1.4; });
      bar.scale.x = 0.62 * ((run / 1.6) % 1) + 0.001;
      cleats.forEach((c) => { const x = (c.userData.off + run * 0.55) % L; c.position.set(c.userData.cx - L / 2 + x, BY + 0.105, 0); c.visible = x > 0.06 && x < L - 0.06; });
      const T = L / 0.55;
      const HOP = 1.1;
      inbox.forEach((m, i) => {
        const all = T + HOP;
        const t = (run + (i * all) / inbox.length) % all;
        const x0 = -EDGE - L;
        if (t < T) { m.position.set(x0 + t * 0.55, BY + 0.45, 0.05); m.rotation.set(0.2, 0.5 + i, 0); m.scale.setScalar(Math.min(1, t * 2.2)); }
        else { const k = (t - T) / HOP; m.position.set(-EDGE + (EDGE - 0.72) * k, BY + 0.45 + k * 4.6 - k * k * 4.1, 0.05 + 0.05 * k); m.rotation.set(0.2 + k * 3, 0.5 + i, k * 4); m.scale.setScalar(1 - 0.55 * range(k, 0.55, 1)); m.visible = k < 0.96; }
        if (t < T) m.visible = true;
      });
      outbox.forEach((m, i) => {
        const all = T + 1.3;
        const t = (run + (i * all) / outbox.length) % all;
        if (t < T) { m.position.set(EDGE - 0.2 + t * 0.55, BY + 0.48, 0.05); m.rotation.set(-0.12, -0.18, Math.sin(t * 6) * 0.03); m.scale.setScalar(1); }
        else { const k = (t - T) / 1.3; m.position.set(EDGE + L - 0.2 + k * 0.5, BY + 0.48 + k * k * 6, 0.05); m.rotation.set(-0.12, -0.18 + k * 5, 0); m.scale.setScalar(1 - 0.4 * k); }
      });
      blocks.forEach((b) => { b.rotation.y = b.userData.ry + Math.sin(time * 30 + b.userData.i) * hum * 0.4 + pointer.x * 0.05; });
      hero.blink(time + 0.4, kick * 0.5);
      hero.head.rotation.set(0.12 + pointer.y * 0.1, pointer.x * 0.35 + Math.sin(time * 0.7) * 0.25, Math.sin(time * 1.6) * 0.03);
    },
  };
}

/* ---------- 5. Закат: Бишкек, горы и юрта ---------- */
export function mountains({ env, models, phone }) {
  const SKY = '#ffb59e';
  const { scene } = room(env, { bg: SKY, sky: '#ffd9cf', ground: '#c79ab8', hemi: 1.35, sun: 2.9, sunColor: '#ffd2a0', sunAt: [-7, 4.2, 4], floor: false, span: 7, envPower: 0.3 });
  scene.fog = new THREE.Fog(SKY, phone ? 30 : 24, phone ? 74 : 62);
  const field = new THREE.Mesh(new THREE.CircleGeometry(70, 64).rotateX(-H), new THREE.MeshStandardMaterial({ color: '#f7ece8', roughness: 1 }));
  field.receiveShadow = true;
  scene.add(field);

  // Замёрзшее озерцо: в нём стоят герой, юрта и вершины.
  const pondGeo = new THREE.CircleGeometry(1, 72);
  const [px, pz, pw, pd] = phone ? [0, 3.2, 2.4, 1.5] : [0.3, 3.25, 5.2, 1.5];
  const ice = new THREE.Mesh(pondGeo, new THREE.MeshPhysicalMaterial({ color: '#e7b9bd', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }));
  ice.rotation.x = -H; ice.position.set(px, 0.006, pz); ice.scale.set(pw, pd, 1); ice.receiveShadow = true;
  scene.add(ice);
  if (!phone) { const m = gloss({ geometry: pondGeo, power: 0.95, blur: 0.004, reach: 30 }); m.position.set(px, 0.012, pz); m.scale.set(pw, pd, 1); scene.userData.hide.push(ice, field); scene.add(m); }
  const snowfall = motes({ n: phone ? 50 : 110, box: [16, 8, 12], at: [0, 3.6, 1], size: 0.09, opacity: 0.85, fall: 0.35 });
  const wingGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.13, 0, 0, -0.13, 0.36, 0.12, 0.08, 0.36, 0.12, 0.08, 0, 0, -0.13, 0.36, 0.12, -0.08, 0.36, 0.12, 0.08, 0.36, 0.12, -0.08, 0.85, 0.02, -0.16], 3));
  const birds = Array.from({ length: 5 }, () => { const b = new THREE.Group(); b.w = [1, -1].map((s) => { const m = new THREE.Mesh(wingGeo, new THREE.MeshBasicMaterial({ color: '#4a2438', side: THREE.DoubleSide })); m.scale.x = s; b.add(m); return m; }); scene.add(b); return b; });
  scene.add(snowfall);

  const peaks = [[-17, -22, 7.2, 9], [-9, -25, 5.6, 8], [-2.5, -29, 5.2, 8], [5, -26, 5.4, 8], [12, -23, 6.6, 8.5], [20, -26, 8, 10], [-24, -28, 8.4, 11], [-12.5, -16, 3, 5.5], [9, -16, 2.5, 5], [16, -17, 3.4, 6], [-5, -19, 2.3, 5.5]];
  const geo = new THREE.PlaneGeometry(78, 34, 330, 150).rotateX(-H).translate(0, 0, -23);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const [rock, shade, snow] = ['#7a6fa6', '#9c86b6', '#fffaf6'].map((c) => new THREE.Color(c));
  const c0 = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    let y = -0.12;
    let best = 1;
    let rib = 0;
    peaks.forEach(([px, pz, h, r], k) => {
      const a = Math.atan2(z - pz, x - px);
      const ribs = 0.13 * Math.sin(a * 5 + k * 2) + 0.07 * Math.sin(a * 11 + k * 5) + 0.03 * Math.sin(a * 23 + k);
      const d = Math.hypot(x - px, z - pz) / (r * (1 + ribs));
      const v = h * Math.max(0, 1 - d) ** 1.25;
      if (v > y) { y = v; best = d; rib = ribs; }
    });
    p.setY(i, y);
    const line = 0.42 + rib * 1.1 + 0.05 * Math.sin(x * 3 + z * 2);
    const k = clamp((line - best) / 0.035 + 0.5);
    c0.copy(shade).lerp(rock, clamp(y / 3)).lerp(snow, Math.max(k, clamp(1 - y / 0.35)));
    c0.toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));

  // Юрта: войлок, пояс с узором, дверь и тюндюк, через который уходит камера.
  const yurt = new THREE.Group();
  const felt = new THREE.MeshPhysicalMaterial({ color: '#fdf7ec', roughness: 0.85, sheen: 0.5, sheenColor: '#ffe6cf' });
  yurt.add(mesh(lathe([[1.56, 0], [1.6, 0.06], [1.58, 1.3], [1.6, 1.36], [1.5, 1.46], [1.05, 2.02], [0.56, 2.34], [0.46, 2.38]], 96), felt));
  const band = (y, h, r, bg, ink, n) => { const m = mesh(new THREE.CylinderGeometry(r, r, h, 96, 1, true), new THREE.MeshStandardMaterial({ map: ornament({ bg, ink, repeat: n }), roughness: 0.8 })); m.position.y = y; yurt.add(m); };
  band(1.1, 0.36, 1.612, RED, '#fff4e2', 14);
  band(0.1, 0.2, 1.615, '#223a8c', '#ffd27a', 24);
  const cords = [];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; cords.push([new THREE.CapsuleGeometry(0.016, 1.16, 4, 8).rotateZ(0.86).translate(1.06, 1.94, 0).rotateY(a), RED]); }
  yurt.add(mesh(fuse(cords), vc(), false));
  yurt.add(mesh(fuse([
    [rbox(1.0, 1.42, 0.16, 0.05), '#8d3a1c', 0, 0.71, 1.53], [rbox(0.8, 1.24, 0.12, 0.03), RED, 0, 0.66, 1.58],
    [rbox(0.03, 1.2, 0.05, 0.01), '#8d3a1c', 0, 0.66, 1.64], ...[-0.2, 0.2].flatMap((x) => [0.36, 0.95].map((y) => [new THREE.CylinderGeometry(0.11, 0.11, 0.04, 4), YEL, x, y, 1.645, H])),
  ]), vc()));
  yurt.position.set(phone ? 0.55 : 2.75, 0, phone ? -1.6 : -0.9);
  yurt.rotation.y = phone ? -0.1 : -0.34;
  const rim = mesh(new THREE.TorusGeometry(0.47, 0.06, 16, 64).rotateX(H), vinyl({ color: RED }));
  rim.position.y = 2.39;
  const hatch = new THREE.Group();
  hatch.position.set(0, 2.42, -0.47);
  const slats = [];
  for (const turn of [0, H]) for (const o of [-0.13, 0, 0.13]) slats.push([new THREE.TorusGeometry(0.5, 0.024, 10, 32, Math.PI * 0.62).rotateZ(Math.PI * 0.19).scale(1, 0.62, 1).translate(0, -0.16, o).rotateY(turn), '#b0522a']);
  const cross = mesh(fuse(slats), vc());
  cross.position.z = 0.47;
  hatch.add(cross);
  const door = portal(new THREE.CircleGeometry(0.44, 64), { rim: '#ffcf8a' });
  door.rotation.x = -H; door.position.y = 2.4;
  const hole = new THREE.Mesh(door.geometry, new THREE.MeshBasicMaterial({ color: '#2a1620' }));
  hole.rotation.x = -H; hole.position.y = 2.39;
  yurt.add(rim, hatch, door, hole);
  scene.add(yurt);

  const hero = makeHero(models);
  hero.root.position.set(phone ? -0.95 : -1.15, 0, phone ? 0.9 : 0.6);
  hero.root.rotation.y = 0.2;
  // Калпак: белый войлок и чёрный отворот.
  const kalpak = new THREE.Group();
  kalpak.add(mesh(lathe([[0.8, 0], [0.74, 0.12], [0.56, 0.52], [0.3, 0.92], [0.1, 1.12], [0, 1.15]], 4 * 16), felt));
  kalpak.add(mesh(lathe([[0.79, -0.02], [0.9, 0.0], [0.98, 0.2], [0.94, 0.24], [0.88, 0.2], [0.8, 0.08]]), vinyl({ color: INK, side: THREE.DoubleSide, roughness: 0.7, clearcoat: 0.1 })));
  kalpak.add(mesh(fuse([[new THREE.SphereGeometry(0.06, 16, 12), INK, 0, 1.18, 0], ...[0, 1, 2, 3].map((i) => [new THREE.CapsuleGeometry(0.014, 1.0, 4, 8).rotateZ(0.62).translate(0.42, 0.66, 0).rotateY((i * Math.PI) / 2 + Math.PI / 4), INK])]), vc()));
  kalpak.position.set(0, 1.04, -0.04); kalpak.rotation.x = -0.1;
  hero.head.add(kalpak);
  const cat = makeCat(models);
  cat.root.scale.setScalar(phone ? 0.72 : 0.85);
  scene.add(hero.root, cat.root);

  const puff = fuse([[new THREE.SphereGeometry(0.8, 28, 18), '#fff', 0, 0, 0], [new THREE.SphereGeometry(0.58, 24, 16), '#fff', 0.85, -0.12, 0], [new THREE.SphereGeometry(0.5, 24, 16), '#fff', -0.8, -0.16, 0.1], [new THREE.SphereGeometry(0.4, 24, 16), '#fff', 1.45, -0.26, 0]]);
  const clouds = Array.from({ length: 5 }, (_, i) => { const m = new THREE.Mesh(puff, new THREE.MeshStandardMaterial({ color: '#fff1ea', emissive: '#ffb59e', emissiveIntensity: 0.32, roughness: 1 })); m.scale.set(1 + (i % 3) * 0.3, 0.6, 0.7); scene.add(m); return m; });

  const word = words(['Bishkek'], { h: phone ? 1.25 : 2.0, color: '#2a1420' });
  word.position.set(0, phone ? 4.7 : 4.0, -4.2);
  scene.add(word);
  const y0 = yurt.position;
  let hop = 0;
  return {
    scene, tone: '#2a1420', bg: SKY, door, from: 0.62, normal: V(0, 1, 0.18),
    keys: phone
      ? [[-0.45, 0, 2.2, 30, 0, 2, 0], [0, 0, 2.6, 23, 0, 2.3, 0], [0.24, 0, 2.8, 18.6, 0, 2.3, 0], [0.54, 0, 2.7, 18, 0, 2.3, 0], [0.7, 0.4, 9, 10, y0.x, 2, y0.z], [0.84, y0.x, 9, 1.2, y0.x, 2.2, y0.z]]
      : [[-0.45, 0, 2, 21, 0, 2, 0], [0, 0, 2.7, 16, 0, 2.0, 0], [0.24, 0, 2.9, 13, 0, 1.85, 0], [0.54, 0, 2.8, 12.6, 0, 1.85, 0], [0.7, 1.4, 7.6, 8, y0.x, 2, y0.z], [0.84, y0.x, 7.6, 1.4, y0.x, 2.2, y0.z]],
    poke() { hop = 1; },
    tick({ u, time, dt, pointer }) {
      hop *= Math.exp(-dt * 2.2);
      hatch.rotation.x = -range(u, 0.54, 0.68) * 2.2;
      snowfall.drift(time);
      birds.forEach((b, i) => {
        // Клин летит через всё небо: вожак впереди, остальные по двое сзади.
        const row = Math.ceil(i / 2);
        const span = phone ? 16 : 30;
        const x = ((time * 0.8 + span * 0.42) % span) - span / 2;
        b.position.set(x - row * 1.05, (phone ? 3.6 : 2.75) + (i % 2 ? 0.25 : -0.2) * row + Math.sin(time * 0.6 + i) * 0.08, -9);
        b.rotation.set(0.45, 0.75, -0.12, 'YXZ');
        const flap = Math.sin(time * 7 + i * 1.9) * 0.5 * (0.4 + 0.6 * Math.max(0, Math.sin(time * 0.8 + i)));
        b.w[0].rotation.z = 0.12 + flap; b.w[1].rotation.z = -0.12 - flap;
      });
      cat.root.position.set(phone ? 0.85 : 0.75, Math.abs(Math.sin(time * 9)) * hop * 0.5, phone ? 1.7 : 1.5);
      cat.root.rotation.y = phone ? -0.6 : -0.7;
      cat.act({ time, lids: 0.3, look: pointer });
      cat.head.rotation.set(pointer.y * 0.15, 0.4 + pointer.x * 0.4, 0);
      hero.blink(time + 2.2);
      hero.head.rotation.set(pointer.y * 0.12, pointer.x * 0.35 + Math.sin(time * 0.5) * 0.12, Math.sin(time * 0.8) * 0.02);
      clouds.forEach((m, i) => { m.position.set(((i * 9.7 + time * 0.35) % 44) - 22, (phone ? 6.2 : 4.9) + (i % 3) * 0.75, -15 - (i % 2) * 4); });
    },
  };
}

/* ---------- 6. Ночь в юрте: кот смотрит в экран ---------- */
export function night({ env, models, phone }) {
  const { scene } = room(env, { bg: '#0d101c', ground: '#1a1420', sky: '#8ea2ff', hemi: 0.42, sun: 0.4, shadow: 0.5, envPower: 0.3, dim: 0.22, torch: 9, mirror: phone ? null : { power: 0.5, reach: 9 } });
  const guy = makeHero(models);
  guy.root.position.set(-1.0, 0.04, -0.55);
  guy.root.rotation.y = 0.16;
  const cat = makeCat(models);
  cat.root.scale.setScalar(1.12); cat.root.position.set(1.15, 0.04, -0.8); cat.root.rotation.y = -0.5;

  // Решётка стен (кереге) и войлочный ковёр.
  const R = phone ? 4.6 : 5.6;
  const slat = rbox(0.09, 3.9, 0.04, 0.015);
  const n = 34;
  const wall = new THREE.InstancedMesh(slat, vinyl({ color: '#a5532b', roughness: 0.6, clearcoat: 0.1 }), n * 2);
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI + (((i % n) + 0.5) / n - 0.5) * Math.PI * 1.15;
    o.position.set(Math.sin(a) * R, 1.35, Math.cos(a) * R);
    o.rotation.set(0, a, i < n ? 0.62 : -0.62);
    o.updateMatrix();
    wall.setMatrixAt(i, o.matrix);
  }
  scene.add(wall);
  const rugR = phone ? 3.1 : 2.1;
  const rug = mesh(new THREE.CylinderGeometry(rugR, rugR, 0.06, 96), new THREE.MeshStandardMaterial({ color: '#a8281a', roughness: 0.95 }), false);
  scene.add(rug);
  for (const [r, h, bg, ink, k] of [[rugR * 0.95, rugR * 0.16, '#a8281a', '#f3d9a8', 18], [rugR * 0.68, rugR * 0.11, '#1f2f63', '#f3d9a8', 16]]) {
    const ringGeo = new THREE.RingGeometry(r - h, r, 96, 1);
    const [pos, uv] = [ringGeo.attributes.position, ringGeo.attributes.uv];
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (i % 97) / 96, i < 97 ? 0 : 1);
    const m = mesh(ringGeo, new THREE.MeshStandardMaterial({ map: ornament({ bg, ink, repeat: k }), roughness: 0.95 }), false);
    m.rotation.x = -H; m.position.y = 0.034 + 0.001 * (3 - r);
    scene.add(m);
  }

  const lap = models.Laptop.clone(true);
  lap.scale.setScalar(1.15); lap.position.set(0, 0.04, 1.0); lap.rotation.y = Math.PI;
  const paint = { LaptopShell: RED, LaptopBase: '#7d8396', LaptopKeys: '#1a1d29', LaptopLogo: PAPER };
  lap.traverse((x) => { if (paint[x.name]) x.material = vinyl({ color: paint[x.name] }); });
  const door = portal(new THREE.PlaneGeometry(1.19, 0.72), { rim: '#ffffff' });
  door.position.set(0, 0.43, 0.034);
  lap.getObjectByName('LaptopLid').add(door);
  const screen = new THREE.PointLight('#dfeaff', 9, 9, 1.4);
  screen.position.set(0.05, 0.9, 0.75);
  const lamp = new THREE.PointLight('#ffb870', 34, 14, 1.5);
  lamp.position.set(3.4, 3.0, 2.8);
  const lamp2 = new THREE.PointLight('#ff9d5c', 16, 9, 1.5);
  lamp2.position.set(-3.2, 2.2, -2.6);
  const rim = new THREE.DirectionalLight('#7f95ff', 1.5);
  rim.position.set(-4, 5, -5);
  scene.add(guy.root, cat.root, lap, screen, lamp, lamp2, rim);
  // Лунный столб из тюндюка, пылинки в нём, звёзды за решёткой, свечение экрана.
  const moon = beam('#9db4ff', 0.75, 2.5, 7, 0.34, 0.36);
  moon.position.set(0.1, 3.4, -0.7);
  const dust = motes({ n: phone ? 40 : 90, box: [3.6, 5, 3], at: [0.1, 2.4, -0.4], size: 0.045, color: '#c9d6ff', opacity: 0.8, add: true });
  const stars = motes({ n: 260, box: [26, 11, 1], at: [0, 5, -14], size: 0.32, color: '#dfe6ff', opacity: 1, fall: 0, add: true });
  const bright = motes({ n: 34, box: [25, 10, 1], at: [0.4, 5.2, -13.5], size: 0.95, color: '#ffffff', opacity: 1, fall: 0, add: true });
  const halo = glow('#bcd0ff', 3.6, 0.34);
  halo.position.set(0, 0.75, 0.55);
  const fire = glow('#ff9a4a', 5, 0.2);
  fire.position.set(phone ? 2.6 : 4.4, 2.6, -2.6);
  scene.add(moon, dust, stars, bright, halo, fire);
  let lit = 1;
  let want = 1;
  const title = words(phone ? ['My cat reviews', 'the code, I just', 'press the keys.'] : ['My cat reviews the code,', 'I just press the keys.'], { h: phone ? 0.52 : 0.74, color: '#fff3e0' });
  title.position.set(0, phone ? 4.05 : 3.55, -2.2);
  title.renderOrder = 2;
  scene.add(title);
  return {
    scene, tone: '#fff3e0', bg: '#0d101c', door, from: 0.56, normal: null, swap: 0.96,
    keys: phone
      ? [[-0.45, 0, 15, 8, 0, 0, -0.5], [0, 0, 8, 17, 0, 1.2, 0], [0.24, 0, 2.6, 17.4, 0, 2.0, 0], [0.5, 0, 2.5, 16.8, 0, 2.0, 0], [0.66, 13, 4, 2.5, 0.2, 1.0, 0.2], [0.82, 0.2, 5.2, -5, 0, 0.6, 1]]
      : [[-0.45, 0, 13, 5, 0, 0, -0.5], [0, 0, 7, 10.5, 0, 1.2, 0], [0.24, 0, 2.6, 10.8, 0, 1.9, 0], [0.5, 0, 2.4, 10.4, 0, 1.9, 0], [0.66, 7, 3, 1.6, 0.2, 1.0, 0.2], [0.82, 0.2, 4.4, -4.2, 0, 0.6, 1]],
    poke() { want = want ? 0 : 1; }, // клик гасит и зажигает лампу
    tick({ u, time, dt, pointer }) {
      lit += (want - lit) * Math.min(1, dt * 6);
      const flame = 0.92 + 0.08 * Math.sin(time * 9) * Math.sin(time * 5.3);
      lamp.intensity = 34 * lit * flame; lamp2.intensity = 16 * lit * flame; fire.material.opacity = 0.2 * lit * flame;
      const typed = 0.9 + 0.1 * Math.sin(time * 13) * Math.sin(time * 4.1);
      screen.intensity = 11 * typed; halo.material.opacity = 0.34 * typed * (1 - range(u, 0.5, 0.6));
      const hush = 1 - range(u, 0.5, 0.62);
      moon.material.uniforms.k.value = (0.34 + 0.3 * (1 - lit)) * hush; moon.visible = hush > 0.01;
      stars.material.opacity = hush; bright.material.opacity = hush * (0.85 + 0.15 * Math.sin(time * 1.7)); dust.drift(time); dust.material.opacity = 0.8 * hush;
      const part = range(u, 0.62, 0.84) * 0.5; // расступаются, пропуская камеру к экрану
      guy.root.position.x = -1.0 - part;
      cat.root.position.x = 1.15 + part * 1.3;
      const meet = range(u, 0.52, 0.64) * (1 - range(u, 0.7, 0.78));
      guy.blink(time + 0.7);
      guy.head.rotation.set(0.17, 0.15 + Math.sin(time * 0.45) * 0.1, 0);
      cat.head.rotation.set(0.1 + Math.sin(time * 0.7) * 0.04, 0.12 + Math.sin(time * 0.5) * 0.14 + pointer.x * 0.25 + meet * 1.0, Math.sin(time * 0.33) * 0.06);
      cat.act({ time, lids: 0.28, look: pointer, sway: 0.2 });
      title.material.opacity = 1 - range(u, 0.5, 0.58);
      wall.position.y = -5 * range(u, 0.5, 0.6); // камера обходит героев там, где стояла стена
    },
  };
}

/* ---------- 7. Сон кота: облака и жуки ---------- */
export function dream({ env, models, phone }) {
  const SKY = '#ff9fc0';
  const { scene } = room(env, { bg: SKY, sky: '#fff0f6', ground: '#ff86b0', hemi: 1.5, sun: 2.3, floor: false, span: 7, envPower: 0.4 });
  scene.fog = new THREE.Fog(SKY, phone ? 19 : 13, phone ? 40 : 30);
  const N = 210;
  const clouds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshStandardMaterial({ color: '#fff7fb', roughness: 1 }), N);
  clouds.receiveShadow = true; clouds.frustumCulled = false;
  scene.add(clouds);
  const fluff = Array.from({ length: N }, (_, i) => { const a = Math.sin(i * 127.1) * 43758.5; const b = Math.sin(i * 311.7) * 24634.6; const f = (v) => v - Math.floor(v); return { x: f(a) * 28, z: f(b) * 34, s: 0.7 + f(a * 7) * 0.9, y: f(b * 5) }; });

  const S = phone ? 1.35 : 1.6;
  const cat = makeCat(models);
  cat.root.scale.setScalar(S);
  cat.root.rotation.y = phone ? 0.55 : 0.72;
  const rider = makeHero(models);
  rider.root.scale.setScalar(0.36);
  cat.head.add(rider.root); // утром будет наоборот: кот на голове у героя
  rider.root.position.set(0, 0.5, -0.04);
  scene.add(cat.root);

  // Будильник: за циферблатом следующее утро.
  const clock = mesh(choreShapes().clock, vc());
  const K = phone ? 2.5 : 4.1;
  clock.scale.setScalar(K);
  const door = portal(new THREE.CircleGeometry(0.25, 72), { rim: PAPER });
  door.position.z = 0.125;
  clock.add(door);
  clock.position.set(phone ? 0.95 : 3.25, phone ? 0.85 : 1.55, phone ? 2.2 : -0.6);
  clock.rotation.y = phone ? -0.2 : -0.35;
  scene.add(clock);
  const dir = V(Math.sin(clock.rotation.y), 0, Math.cos(clock.rotation.y));
  const base = clock.position.clone();

  // Мыльные пузыри и облачка под лапами.
  const soap = soapFilm();
  const bubbles = Array.from({ length: phone ? 6 : 13 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.16 + (i % 4) * 0.09, 32, 24), soap); scene.add(m); return m; });
  const puffs = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), clouds.material); m.receiveShadow = true; m.visible = false; scene.add(m); return { m, t: 9 }; });
  let puffAt = 0;
  const paw = V();
  const down = [false, false, false, false];
  const HEAD = cat.root.rotation.y;
  const PACE = 1.05; // циклов шага в секунду
  const speed = cat.STRIDE * PACE * S; // земля едет ровно с той скоростью, с какой лапа отходит назад
  const [gx, gz] = [-Math.sin(HEAD) * speed, -Math.cos(HEAD) * speed];
  const [faceAt, riderAt, off] = [V(), V(), V()];

  // Жуки. Нажатие ловит жука, кот следит за ближайшим к курсору.
  const bugGeo = fuse([
    [new THREE.SphereGeometry(0.17, 24, 16).scale(1, 0.8, 1.25), '#7ad957'], [new THREE.SphereGeometry(0.1, 20, 14), INK, 0, 0.0, 0.2], [new THREE.CapsuleGeometry(0.008, 0.36, 4, 8), INK, 0, 0.135, 0, H],
    ...[-1, 1].flatMap((s) => [[new THREE.SphereGeometry(0.035, 12, 10), '#fff', s * 0.05, 0.05, 0.27], [new THREE.SphereGeometry(0.03, 12, 10), INK, s * 0.09, 0.1, -0.02], [new THREE.CapsuleGeometry(0.01, 0.12, 4, 8), INK, s * 0.06, 0.12, 0.26, 0.5, 0, -s * 0.5],
      ...[-0.1, 0.02, 0.13].map((z) => [new THREE.CapsuleGeometry(0.014, 0.14, 4, 8), INK, s * 0.19, -0.07, z, 0, 0, s * 0.8])]),
  ]);
  const wing = new THREE.SphereGeometry(0.2, 16, 10).scale(1, 0.08, 0.5).translate(0.2, 0, 0);
  const glass = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, roughness: 0.2 });
  // Надкрылья переливаются, как у бронзовки.
  const shellMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 480, envMapIntensity: 2 });
  const COUNT = phone ? 8 : 12;
  const bugs = Array.from({ length: COUNT }, (_, i) => {
    const m = mesh(bugGeo, shellMat);
    m.wings = [-1, 1].map((s) => { const w = new THREE.Mesh(wing, glass); w.position.set(s * 0.05, 0.13, -0.03); w.scale.x = s; m.add(w); return w; });
    m.scale.setScalar(phone ? 1.05 : 1.2);
    scene.add(m);
    return { m, i, dead: 0, at: V() };
  });
  const bits = Array.from({ length: 40 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: [YEL, '#7ad957', '#ffffff', BLUE][i % 4], roughness: 0.4 })); m.visible = false; scene.add(m); return { m, v: V(), t: 9 }; });
  const title = words(phone ? ['It catches', 'bugs even', 'in its sleep.'] : ['It catches bugs even in its sleep.'], { h: phone ? 0.68 : 0.66, color: '#3a0c22' });
  title.position.set(0, phone ? 4.95 : 4.4, -2.6);
  title.material.transparent = true;
  title.renderOrder = 5; // пузыри проплывают за буквами
  scene.add(title);

  const report = (left) => dispatchEvent(new CustomEvent('bugs', { detail: { left, total: COUNT } }));
  const left = () => bugs.filter((b) => !b.dead).length;
  let pounce = 0;
  let next = 0;
  const squash = (b) => {
    b.dead = 1e-3; pounce = 1;
    for (let k = 0; k < 10; k++) { const q = bits[next++ % bits.length]; q.t = 0; q.m.visible = true; q.m.position.copy(b.m.position); const a = (k / 10) * Math.PI * 2; q.v.set(Math.cos(a) * 2.2, 1.6 + Math.sin(a) * 2.2, Math.sin(k * 3) * 1.5); }
    report(left());
  };
  const ray = new THREE.Raycaster();
  const seen = V();
  const gaze = { x: 0, y: 0, tx: 0, ty: 0 };
  return {
    scene, tone: '#3a0c22', bg: SKY, door, from: 0.6, normal: dir,
    keys: phone
      ? [[-0.45, 0, 2, 28, 0, 1.6, 0], [0, 0, 2.6, 22, 0, 2, 0], [0.24, 0, 2.8, 18, 0, 2.1, 0], [0.56, 0, 2.8, 17.6, 0, 2.1, 0], [0.82, base.x + dir.x * 5, 1.4, base.z + dir.z * 5, base.x, base.y, base.z]]
      : [[-0.45, 0, 1.8, 19, 0, 1.6, 0], [0, 0, 2.6, 15, 0, 2, 0], [0.24, 0, 2.8, 12.4, 0, 2.1, 0], [0.56, 0, 2.8, 12, 0, 2.1, 0], [0.82, base.x + dir.x * 5, 1.8, base.z + dir.z * 5, base.x, base.y, base.z]],
    catch() { const b = bugs.find((x) => !x.dead); if (b) squash(b); },
    release() { bugs.forEach((b) => { b.dead = 0; }); report(COUNT); },
    count: () => report(left()),
    poke(camera, ptr) {
      let best = null;
      let d = phone ? 0.16 : 0.09;
      for (const b of bugs) { if (b.dead) continue; seen.copy(b.m.position).project(camera); const e = Math.hypot((seen.x - ptr.x) * camera.aspect, seen.y + ptr.y); if (e < d) { d = e; best = b; } }
      if (best) squash(best); else pounce = 1;
    },
    tick({ u, time, dt, pointer, camera }) {
      const o = new THREE.Object3D();
      fluff.forEach((f, i) => {
        const x = (((f.x + time * gx) % 28) + 28) % 28 - 14;
        const z = (((f.z + time * gz) % 34) + 34) % 34 - 26;
        const near = range(z, 3, 8) + 0.55 * (1 - range(Math.hypot(x - cat.root.position.x, z - cat.root.position.z), 0.8, 2.6)); // под котом облака ниже: видно лапы
        o.position.set(x, -1.15 - near * 0.8 + f.y * 0.35 + Math.sin(time * 0.6 + i) * 0.05, z);
        o.scale.set(f.s * 1.35, f.s * 0.72, f.s);
        o.updateMatrix();
        clouds.setMatrixAt(i, o.matrix);
      });
      clouds.instanceMatrix.needsUpdate = true;
      title.material.opacity = 1 - range(u, 0.5, 0.58); // иначе при подлёте к часам ложится на шапку
      title.visible = title.material.opacity > 0.01;
      pounce *= Math.exp(-dt * 3.2);
      const phase = time * PACE;
      const run = phase * Math.PI * 2;
      cat.root.position.set(phone ? -0.35 : -0.9, 0.12 + Math.sin(Math.min(1, pounce) * Math.PI) * 0.5, phone ? 0 : 0.2);
      cat.root.rotation.x = -pounce * 0.12;
      // Каждая лапа, вставая, проминает облачко, и оно уезжает назад вместе с землёй.
      cat.walk(phase).forEach(({ m, t }, i) => {
        const on = t < 0.6;
        if (on && !down[i]) {
          const q = puffs[puffAt++ % puffs.length];
          q.t = 0; q.m.visible = true;
          q.m.position.copy(cat.root.localToWorld(paw.set(m.position.x, 0, m.position.z + 0.2)));
        }
        down[i] = on;
      });
      for (const q of puffs) {
        q.t += dt;
        if (q.t > 1.9) { q.m.visible = false; continue; }
        const grow = range(q.t, -0.12, 0.12);
        const fade = 1 - range(q.t, 0.75, 1.9);
        q.m.position.x += gx * dt; q.m.position.z += gz * dt;
        q.m.scale.set(0.44 * fade * (0.6 + 0.4 * grow), 0.17 * fade, 0.4 * fade * (0.6 + 0.4 * grow));
        q.m.position.y = 0.12 - 0.15 * fade - range(q.t, 0.6, 1.9) * 0.15;
      }
      bubbles.forEach((m, i) => {
        const k = (time * (0.05 + (i % 3) * 0.012) + i * 0.137) % 1;
        m.position.set(((i * 2.37) % (phone ? 4 : 10)) - (phone ? 2 : 5) + Math.sin(time * 0.7 + i) * 0.3, -0.4 + k * 5.6, 0.6 - (i % 5) * 0.8);
        const w = Math.sin(time * 3 + i) * 0.05;
        m.scale.set(1 + w, 1 - w, 1).multiplyScalar(range(k, 0, 0.12) * (1 - range(k, 0.94, 1)));
      });
      cat.head.getWorldPosition(faceAt).add(V(0.25, 0.45, 0.4));
      rider.head.getWorldPosition(riderAt).add(V(0.1, 0.2, 0.2));
      rider.root.position.y = 0.5 + Math.sin(run * 2 + 1) * 0.012;
      rider.blink(time + 1);
      rider.head.rotation.z = Math.sin(run + 0.8) * 0.05;
      let look = null;
      let d = 9;
      for (const b of bugs) {
        const a = time * (0.35 + (b.i % 4) * 0.07) + b.i * 2.1;
        const rx = phone ? 1.55 : 2.7;
        b.at.set(Math.cos(a) * rx + (phone ? 0 : -0.85), 1.05 + ((b.i * 3) % 7) * 0.3 + Math.sin(a * 1.7 + b.i) * 0.45 + 7 * range(u, 0.56, 0.72), 2.2 + Math.sin(a) * 0.9); // к будильнику жуки улетают
        // Лица кота и героя жуки облетают: отводим их от отрезка между лицами так, как это видно из камеры.
        const eye = camera.position;
        const deep = (eye.z - b.at.z) / (eye.z - faceAt.z);
        off.copy(b.at).sub(eye).divideScalar(deep).add(eye);
        const sx = riderAt.x - faceAt.x; const sy = riderAt.y - faceAt.y;
        const k = clamp(((off.x - faceAt.x) * sx + (off.y - faceAt.y) * sy) / (sx * sx + sy * sy));
        const dx = off.x - faceAt.x - sx * k; const dy = off.y - faceAt.y - sy * k;
        const away = Math.max(0.05, Math.hypot(dx, dy));
        const push = ((Math.hypot(away, phone ? 0.85 : 1.05) - away) / away) * deep;
        b.at.x += dx * push; b.at.y += dy * push;
        if (phone) b.at.y = Math.min(b.at.y, 3.7 + 7 * range(u, 0.56, 0.72)); // не выше заголовка
        if (b.dead) { b.dead += dt; b.m.scale.setScalar(Math.max(0.001, 1 - b.dead * 6)); b.m.visible = b.dead < 0.16; continue; }
        b.m.visible = true;
        b.m.scale.setScalar(phone ? 1.05 : 1.2);
        b.m.rotation.set(0.35, Math.atan2(-Math.sin(a) * rx, Math.cos(a) * 0.9), Math.sin(time * 3 + b.i) * 0.2);
        b.m.position.copy(b.at);
        b.m.wings.forEach((w, k) => { w.rotation.z = (k ? 1 : -1) * (0.3 + Math.sin(time * 60 + b.i) * 0.55); });
        if (camera && pointer.on) { seen.copy(b.at).project(camera); const e = Math.hypot(seen.x - pointer.x, seen.y + pointer.y); if (e < d) { d = e; look = b; } }
      }
      look ??= bugs[Math.floor(time / 2.5) % COUNT];
      // Цель меняется скачком, а голова доворачивает плавно.
      const turn = 1 - Math.exp(-dt * 6);
      gaze.tx += (clamp((look.at.x - cat.root.position.x) / 4, -1, 1) - gaze.tx) * turn;
      gaze.ty += (clamp((2.0 - look.at.y) / 2, -1, 1) - gaze.ty) * turn;
      gaze.x += (gaze.tx - gaze.x) * turn;
      gaze.y += (gaze.ty - gaze.y) * turn;
      const { x: to, y: up } = gaze;
      cat.head.rotation.set(up * 0.3, to * 0.7 - 0.25, 0);
      cat.act({ time, lids: 0.05, look: { x: to, y: up }, sway: 0.4 });
      for (const b of bits) { if (b.t > 1) { b.m.visible = false; continue; } b.t += dt; b.v.y -= 7 * dt; b.m.position.addScaledVector(b.v, dt); b.m.scale.setScalar(1 - b.t); }
      const alarm = range(u, 0.46, 0.56) * (1 - range(u, 0.66, 0.74));
      clock.position.set(base.x, base.y + (1 - range(u, 0.6, 0.72)) * Math.sin(time * 1.3) * 0.08, base.z);
      clock.rotation.z = Math.sin(time * 48) * 0.05 * alarm;
    },
  };
}

/* ---------- 8. Чистое утро: финал и футер ---------- */
export function morning({ env, models, phone }) {
  const { scene } = room(env, { bg: '#e6e3de', hemi: 1.0, span: 6, mirror: phone ? null : { power: 0.3, blur: 0.014 } });
  const hero = makeHero(models);
  const cat = makeCat(models);
  scene.add(hero.root);
  // Кот спит на голове: лапы подобраны, поэтому просто скрыты.
  cat.legs.forEach((l) => { l.visible = false; });
  cat.trunk.position.y = 0;
  cat.root.scale.setScalar(0.8);
  cat.root.position.set(0.02, 1.24, 0.02);
  cat.root.rotation.y = 0.95;
  hero.head.add(cat.root);

  // Вещи дня: каждая ведёт в свой раздел. На телефоне они стоят в тумбе под героем.
  const items = makeShelf(models);
  const K = phone ? 0.78 : 1.02;
  const DROP = 1.12; // высота тумбы
  const far = phone ? 18 * Math.max(1, innerWidth / innerHeight / 0.462) : 0; // низкий экран: отходим, чтобы вещи не легли на футер
  items.forEach((it, i) => {
    it.g.scale.setScalar(K);
    const s = i < 4 ? -1 : 1;
    if (phone) it.home = V(((i % 4) - 1.5) * 1.0, i < 4 ? 0 : 0.09 - DROP, 1.75);
    else it.home = V(s * (1.7 + (i < 4 ? 3 - i : i - 4) * 0.98), 0, 0.35);
    it.g.position.copy(it.home);
    it.turn = it.g.rotation.y = phone ? 0 : -s * 0.16;
    scene.add(it.g);
  });
  if (phone) {
    const wood = vinyl({ color: '#fbf8f2' });
    for (const [w, h, d, x, y, z] of [[4.1, 0.09, 1.5, 0, -0.045, 1.35], [4.1, 0.09, 1.5, 0, -DROP + 0.045, 1.35], [4.1, DROP, 0.08, 0, -DROP / 2, 0.64], ...[-2.01, -1, 0, 1, 2.01].map((x) => [0.08, DROP, 1.46, x, -DROP / 2, 1.35])]) {
      const m = mesh(rbox(w, h, d, 0.03), wood); m.position.set(x, y, z); scene.add(m);
    }
  }
  const title = phone ? words(['Got a chore?', 'Send it over.'], { h: 0.7, color: '#1b1512' }) : words(['Got a chore?', 'Send it over.'], { h: 0.8, color: '#1b1512' });
  title.position.set(0, phone ? 3.85 : 3.94, -2.1);
  scene.add(title);
  let wave = 9;
  let poked = 0;
  return {
    scene, tone: '#1b1512', bg: '#e6e3de', door: null, from: 9,
    keys: phone
      ? [[-0.45, 0, 2, 28, 0, 1.6, 0], [0, 0, 2.2, far + 4, 0, 1.4, 0], [0.5, 0, 2.4, far, 0, 0.88, 0], [1, 0, 2.4, far, 0, 0.88, 0]]
      : [[-0.45, 0, 2, 20, 0, 1.6, 0], [0, 0, 2.2, 15.5, 0, 1.7, 0], [0.5, 0, 2.4, 12.8, 0, 1.62, 0], [1, 0, 2.4, 12.8, 0, 1.62, 0]],
    enter() { wave = 0; },
    poke() { wave = 0; poked = 1; },
    items,
    tick({ time, dt, pointer, camera }) {
      wave += dt;
      poked *= Math.exp(-dt * 0.7);
      const fit = phone ? 1 : Math.min(1, (12.4 * 0.2493 * camera.aspect - 0.55) / 4.64); // на узком экране ряд сдвигается к герою
      items.forEach((it, i) => {
        const k = clamp((wave - 0.15 - (i % 4) * 0.11) / 0.55);
        it.hot += ((it.hover ? 1 : 0) - it.hot) * Math.min(1, dt * 10);
        it.g.position.set(it.home.x * fit, it.home.y + Math.sin(k * Math.PI) * (phone ? 0.12 : 0.4) + it.hot * (0.1 + Math.abs(Math.sin(time * 5)) * 0.07), it.home.z);
        it.g.rotation.y = it.turn + it.hot * Math.sin(time * 2.6) * 0.45;
        it.g.scale.setScalar(K * (1 + it.hot * 0.1) * (phone ? 1 : 0.55 + 0.45 * fit));
      });
      const breath = Math.sin(time * 1.5);
      cat.root.scale.set(0.8, 0.8 * (1 + breath * 0.02), 0.8);
      cat.act({ time, lids: 1 - range(poked, 0.35, 0.7) * 0.6, look: pointer, sway: 0.12, wink: false });
      cat.head.rotation.set(0.28 - poked * 0.25, -0.75 + pointer.x * 0.15 * poked, 0.12 * (1 - poked));
      cat.head.position.y = 0.72;
      hero.blink(time + 0.3);
      hero.head.rotation.set(0.02 + pointer.y * 0.06, pointer.x * 0.22, Math.sin(time * 0.8) * 0.012);
    },
  };
}
