// Действующие лица и общая обстановка: герой, кот, комната одного цвета, планшет со снимком проекта.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, mesh, range, vinyl } from './lib.js';
import { gloss } from './light.js';

export const RED = '#e03c1c';
export const INK = '#17171c';
export const PAPER = '#fbf8f2';
export const H = Math.PI / 2;
const WHITE = vinyl({ color: '#f7f5f1' });
const BLACK = vinyl({ color: '#121216', roughness: 0.22 });

export function makeHero(models) {
  const hero = models.Hero.clone(true);
  hero.traverse((o) => { if (o.isMesh) { o.material = /Eye|Mouth/.test(o.name) ? BLACK : WHITE; o.castShadow = o.receiveShadow = true; } });
  const g = (n) => hero.getObjectByName(n);
  const parts = { root: hero, head: g('HeroHead'), skull: g('HeroSkull'), eyes: [g('HeroEyeL'), g('HeroEyeR')], arms: { L: [g('HeroArmL'), g('HeroForeL')], R: [g('HeroArmR'), g('HeroForeR')] } };
  parts.arms.L[0].visible = parts.arms.R[0].visible = false;
  parts.blink = (time, squint = 0) => {
    const t = time % 4.2;
    const k = Math.min(t < 0.16 ? Math.abs(t / 0.08 - 1) : 1, 1 - squint * 0.85);
    for (const e of parts.eyes) e.scale.y = Math.max(0.08, k);
  };
  return parts;
}

/** Ставит кисть руки в точку сцены: плечо, локоть и кисть по двум отрезкам. bend: куда смотрит локоть. */
const DOWN = new THREE.Vector3(0, -1, 0);
export function reach(hero, side, target, bend) {
  const [arm, fore] = hero.arms[side];
  arm.visible = true;
  hero.root.updateWorldMatrix(true, true);
  const to = hero.root.worldToLocal(target.clone()).sub(arm.position);
  const L = 0.4;
  const d = Math.min(to.length(), 2 * L - 0.005);
  to.normalize();
  const side1 = bend.clone().addScaledVector(to, -bend.dot(to)).normalize();
  const elbow = to.clone().multiplyScalar(d / 2).addScaledVector(side1, Math.sqrt(L * L - (d * d) / 4));
  arm.quaternion.setFromUnitVectors(DOWN, elbow.clone().normalize());
  const f = new THREE.Quaternion().setFromUnitVectors(DOWN, to.multiplyScalar(d).sub(elbow).normalize());
  fore.quaternion.copy(arm.quaternion).invert().multiply(f);
}

const wet = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, ...o });
const CAT = {
  CatFur: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.72, sheen: 0.7, sheenRoughness: 0.45, sheenColor: '#ffe6c8' }),
  CatInk: wet({ color: '#060608' }),
  CatIris: wet({ color: '#4aa0ff', emissive: '#1f6fd6', emissiveIntensity: 0.3 }),
  CatRing: wet({ color: '#123a80' }),
  CatShine: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
  CatLid: new THREE.MeshPhysicalMaterial({ color: '#46302a', roughness: 0.7, sheen: 0.5, sheenColor: '#caa58c' }),
  CatNose: wet({ color: '#1d1214', roughness: 0.3 }),
};
/**
 * Лапа со скелетом: бедро, колено, стопа. Исходная сетка стоит на нуле и цельная,
 * поэтому делим её по высоте на три части с мягкими стыками.
 */
const [HIP, KNEE, ANKLE] = [0.52, 0.31, 0.1];
function rigLeg(leg) {
  const g = leg.geometry.clone();
  const p = g.attributes.position;
  const index = new Uint16Array(p.count * 4);
  const weight = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const y0 = p.getY(i);
    const y = y0 > ANKLE ? ANKLE + (y0 - ANKLE) * 1.36 : y0; // чуть длиннее, иначе шаг прячется под мехом
    p.setY(i, y);
    const up = range(y, KNEE - 0.08, KNEE + 0.08);
    const foot = 1 - range(y, ANKLE - 0.03, ANKLE + 0.09);
    index.set([0, 1, 2, 0], i * 4);
    weight.set([up, (1 - up) * (1 - foot), (1 - up) * foot, 0], i * 4);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  const m = new THREE.SkinnedMesh(g, leg.material);
  const bones = [HIP, KNEE, ANKLE].map((y) => { const b = new THREE.Bone(); b.position.y = y; m.add(b); return b; });
  m.position.copy(leg.position);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  leg.parent.add(m);
  leg.removeFromParent();
  m.updateMatrixWorld(true);
  m.bind(new THREE.Skeleton(bones), m.matrixWorld);
  return { m, bones };
}

export function makeCat(models) {
  const root = models.Cat.clone(true);
  root.traverse((o) => { if (o.isMesh) { o.material = CAT[o.material.name] ?? CAT.CatFur; o.castShadow = !/Whisk|Glint|Pupil|Iris/.test(o.name); o.receiveShadow = true; } });
  const g = (n) => root.getObjectByName(n);
  const cat = { root, head: g('CatHead'), tail: g('CatTail'), ears: [g('CatEarL'), g('CatEarR')] };
  const lids = [g('CatLidL'), g('CatLidR')];
  const balls = [g('CatBallL'), g('CatBallR')];
  const glints = ['L0', 'L1', 'R0', 'R1'].map((n) => g(`CatGlint${n}`));
  const ear0 = cat.ears.map((e) => e.rotation.z);

  // Туловище отдельно от лап: оно покачивается, а ступни стоят на земле.
  const legs = ['BL', 'FL', 'BR', 'FR'].map((n) => ({ ...rigLeg(g(`CatLeg${n}`)), front: n[0] === 'F' }));
  cat.legs = legs.map((l) => l.m);
  cat.trunk = new THREE.Group();
  for (const o of [g('CatBody'), cat.head, cat.tail]) cat.trunk.add(o);
  root.add(cat.trunk);
  const DUTY = 0.64; // доля шага, когда лапа стоит
  const LONG = 0.21;
  cat.STRIDE = 0.36 / DUTY; // путь за полный цикл: с такой скоростью должна ехать земля
  /**
   * Шаг: левая задняя, левая передняя, правая задняя, правая передняя. Три лапы почти всегда на земле.
   * phase: число пройденных циклов, amp: 0 стоит, 1 идёт.
   */
  cat.walk = (phase, amp = 1) => {
    const bob = Math.cos(phase * Math.PI * 4) * 0.016 * amp;
    cat.trunk.position.set(Math.sin(phase * Math.PI * 2) * 0.018 * amp, 0.07 + bob, 0);
    cat.trunk.rotation.set(Math.sin(phase * Math.PI * 4 + 0.9) * 0.014 * amp, Math.sin(phase * Math.PI * 2 + 0.6) * 0.035 * amp, Math.sin(phase * Math.PI * 2) * 0.028 * amp);
    legs.forEach(({ bones, front }, i) => {
      const t = (((phase - i * 0.25) % 1) + 1) % 1;
      let z; let y; let tip;
      if (t < DUTY) { const k = t / DUTY; z = 0.18 - 0.36 * k; tip = 0.6 * range(k, 0.72, 1); y = 0.17 * Math.sin(tip); }
      else { const k = (t - DUTY) / (1 - DUTY); z = -0.18 + 0.36 * range(k, 0, 1); y = 0.17 * Math.sin(0.6) * (1 - k) ** 2 + 0.13 * Math.sin(Math.PI * k); tip = 0.6 * (1 - k) + 0.55 * Math.sin(Math.PI * k) * (1 - k) - 0.22 * Math.sin(Math.PI * k) * k; }
      z *= amp; y *= amp; tip *= amp;
      // Две кости от бедра до щиколотки. Передняя лапа гнётся вперёд, задняя назад.
      const hy = HIP - 0.035 + bob;
      const dy = ANKLE + y - hy;
      const d = Math.min(Math.hypot(dy, z), 2 * LONG - 0.002);
      const aim = Math.atan2(-z, -dy);
      const bend = Math.acos(d / (2 * LONG)) * (front ? -1 : 1);
      const [a, b] = [aim + bend, aim - bend];
      bones[0].position.set(0, hy, 0); bones[0].rotation.x = a;
      bones[1].position.set(0, hy - Math.cos(a) * LONG, -Math.sin(a) * LONG); bones[1].rotation.x = b;
      bones[2].position.set(0, ANKLE + y, z); bones[2].rotation.x = tip;
    });
    return legs.map(({ m }, i) => ({ m, t: (((phase - i * 0.25) % 1) + 1) % 1 }));
  };
  cat.walk(0, 0);

  /** lids: 0 глаза распахнуты, 1 закрыты. look: куда смотрит. */
  cat.act = ({ time = 0, lids: l = 0.25, look = { x: 0, y: 0 }, sway = 0.24, wink = true }) => {
    const t = (time + 1.7) % 5.3;
    const shut = wink && t < 0.22 ? 1 - Math.abs(t / 0.11 - 1) : 0;
    const k = Math.max(l, shut);
    lids.forEach((x) => { x.rotation.x = -0.75 + k * 1.75; });
    glints.forEach((x) => { x.visible = k < 0.55; });
    balls.forEach((b) => b.rotation.set(clamp(look.y, -1, 1) * 0.16, clamp(look.x, -1, 1) * 0.2, 0));
    cat.tail.rotation.set(Math.sin(time * 1.1) * 0.08, 0, Math.sin(time * 1.4) * sway);
    const flick = Math.max(0, Math.sin(time * 0.9 + 1)) ** 40 * Math.sin(time * 40) * 0.12;
    cat.ears.forEach((e, i) => { e.rotation.z = ear0[i] + (i ? flick : 0); });
  };
  return cat;
}

/** Комната одного цвета: пол и воздух сливаются. */
export function room(env, { bg, sky = '#ffffff', ground = bg, hemi = 1.2, sun = 2.4, sunColor = '#fff3e2', sunAt = [-3, 6.5, 4.5], span = 5, shadow = 0.2, envPower = 0.45, floor = true, dim = 1, mirror = null, torch = 5 }) {
  const scene = new THREE.Scene();
  // Фон сеткой, а не цветом очистки: тогда он одинаков и напрямую, и через портал.
  const dome = new THREE.Mesh(new THREE.SphereGeometry(80, 24, 12), new THREE.MeshBasicMaterial({ color: bg, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  scene.userData.hide = [dome];
  scene.environment = env(bg, dim);
  scene.environmentIntensity = envPower;
  const key = new THREE.DirectionalLight(sunColor, sun);
  key.position.set(...sunAt);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 9;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: 40 });
  scene.add(key, new THREE.HemisphereLight(sky, ground, hemi));
  if (floor) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: shadow }));
    f.rotation.x = -H;
    f.receiveShadow = true;
    scene.add(f);
    if (mirror) scene.add(gloss(mirror));
  }
  // Солнце идёт по кругу вместе с прокруткой, тени поворачиваются. За курсором ходит мягкий огонёк.
  const lamp = new THREE.PointLight('#fff2dd', 0, 9, 1.4);
  scene.add(lamp);
  const from = key.position.clone();
  const UP = new THREE.Vector3(0, 1, 0);
  scene.userData.light = (u, look, dt) => {
    key.position.copy(from).applyAxisAngle(UP, (clamp(u, -0.4, 1) - 0.4) * 0.8);
    lamp.position.set(look.x * 4.6, 2 - look.y * 2.3, 2.9);
    lamp.intensity += ((look.on ? torch : 0) - lamp.intensity) * Math.min(1, dt * 4);
  };
  return { scene, key };
}

/** Толстый планшет со снимком настоящего приложения. По нажатию камера влетает в него. */
export function slab(url, w, frame) {
  const h = w * 0.625;
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(w + 0.12, h + 0.12, 0.09, 4, 0.045), vinyl({ color: frame })));
  const t = new THREE.TextureLoader().load(url, (tx) => {
    const a = tx.image.width / tx.image.height;
    if (a < 1.6) { tx.repeat.set(1, a / 1.6); tx.offset.y = 1 - a / 1.6; } else { tx.repeat.set(1.6 / a, 1); }
  });
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, fog: false }));
  s.position.z = 0.047;
  g.add(s);
  g.userData = { w, h };
  return g;
}
