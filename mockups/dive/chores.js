// Бытовые дела: сыплются на героя, их можно толкать, потом голова их втягивает.
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, fuse, mesh, V, vinyl } from './lib.js';

const C = { red: '#e2401f', blue: '#1f55e0', yellow: '#ffc21c', green: '#12a06a', pink: '#ff9dbb', ink: '#17171c', white: '#fbf8f2', steel: '#b9c0ca' };
const box = (x, y, z, r = 0.04) => new RoundedBoxGeometry(x, y, z, 3, r);
const cyl = (r1, r2, h, n = 28) => new THREE.CylinderGeometry(r1, r2, h, n);
const ball = (r, sy = 1) => new THREE.SphereGeometry(r, 24, 16).scale(1, sy, 1);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 8, 20);
const ring = (r, t) => new THREE.TorusGeometry(r, t, 12, 32);
const H = Math.PI / 2;

// Форма столкновения: [вид, ...размеры].
const KINDS = [
  ['clock', () => [
    [cyl(0.3, 0.3, 0.16, 40), C.red, 0, 0, 0, H], [cyl(0.25, 0.25, 0.02, 40), C.white, 0, 0, 0.085, H],
    [box(0.03, 0.17, 0.02, 0.01), C.ink, 0, 0.07, 0.105], [box(0.03, 0.12, 0.02, 0.01), C.ink, 0.05, -0.02, 0.105, 0, 0, 1.2],
    [ball(0.1, 0.8), C.yellow, -0.17, 0.3, 0, 0, 0, 0.5], [ball(0.1, 0.8), C.yellow, 0.17, 0.3, 0, 0, 0, -0.5],
    [cap(0.03, 0.1), C.ink, -0.17, -0.3, 0, 0, 0, -0.4], [cap(0.03, 0.1), C.ink, 0.17, -0.3, 0, 0, 0, 0.4],
  ], ['box', 0.27, 0.33, 0.08]],
  ['sock', () => [
    [cap(0.13, 0.3), C.blue, 0, 0.12, 0], [cap(0.13, 0.22), C.blue, 0.13, -0.12, 0, 0, 0, H * 0.86],
    [cyl(0.15, 0.15, 0.1), C.white, 0, 0.32, 0], [ball(0.135), C.yellow, 0.27, -0.13, 0], [ball(0.137), C.yellow, 0, -0.08, 0],
  ], ['box', 0.2, 0.28, 0.09]],
  ['mug', () => [
    [new THREE.LatheGeometry([[0, -0.2], [0.17, -0.2], [0.19, -0.18], [0.2, 0.2], [0.18, 0.2], [0.17, -0.14], [0, -0.14]].map(([x, y]) => new THREE.Vector2(x, y)), 32), C.green],
    [ring(0.11, 0.032), C.green, 0.23, 0, 0], [cyl(0.177, 0.177, 0.01), '#5b2c14', 0, 0.12, 0],
  ], ['box', 0.19, 0.19, 0.19]],
  ['plate', () => [
    [new THREE.LatheGeometry([[0, -0.02], [0.2, -0.02], [0.34, 0.04], [0.35, 0.06], [0.2, 0.015], [0, 0.01]].map(([x, y]) => new THREE.Vector2(x, y)), 40), C.white],
    [ring(0.27, 0.012), C.blue, 0, 0.045, 0, H], [ball(0.07, 0.25), C.red, 0.06, 0.02, 0.03],
  ], ['box', 0.29, 0.045, 0.29]],
  ['bulb', () => [
    [ball(0.19), C.yellow, 0, 0.08, 0], [cyl(0.13, 0.085, 0.14), C.yellow, 0, -0.1, 0], [cyl(0.085, 0.085, 0.14), C.steel, 0, -0.22, 0],
    [ring(0.085, 0.014), C.steel, 0, -0.2, 0, H], [ring(0.085, 0.014), C.steel, 0, -0.25, 0, H], [ball(0.05, 0.6), C.ink, 0, -0.29, 0],
  ], ['capsule', 0.12, 0.15]],
  ['mail', () => [
    [box(0.56, 0.38, 0.05, 0.025), C.pink], [box(0.36, 0.022, 0.02, 0.008), C.ink, -0.13, 0.06, 0.028, 0, 0, -0.6], [box(0.36, 0.022, 0.02, 0.008), C.ink, 0.13, 0.06, 0.028, 0, 0, 0.6],
    [ball(0.055, 1), C.red, 0, -0.04, 0.01],
  ], ['box', 0.27, 0.18, 0.03]],
  ['roll', () => [
    [new THREE.LatheGeometry([[0.08, -0.2], [0.22, -0.2], [0.235, -0.18], [0.235, 0.18], [0.22, 0.2], [0.08, 0.2], [0.08, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 36), C.white],
    [cyl(0.085, 0.085, 0.38), '#c99a63'], [box(0.02, 0.38, 0.24, 0.008), C.white, 0.232, 0, 0.12],
  ], ['cyl', 0.2, 0.23]],
  ['sponge', () => [[box(0.46, 0.13, 0.28, 0.04), C.yellow, 0, 0.03, 0], [box(0.46, 0.08, 0.28, 0.03), C.green, 0, -0.07, 0]], ['box', 0.22, 0.09, 0.13]],
  ['remote', () => [
    [box(0.2, 0.62, 0.09, 0.05), C.ink], [cyl(0.035, 0.035, 0.03), C.red, -0.04, 0.23, 0.045, H], [cyl(0.065, 0.065, 0.03), C.steel, 0, 0.1, 0.045, H],
    ...[0, 1, 2, 3, 4, 5].map((i) => [cyl(0.02, 0.02, 0.03, 12), C.white, (i % 2 ? 1 : -1) * 0.04, -0.05 - Math.floor(i / 2) * 0.075, 0.045, H]),
  ], ['box', 0.1, 0.3, 0.05]],
];

/** Те же вещи по именам, для других сцен. */
export const choreShapes = () => Object.fromEntries(KINDS.map(([name, make]) => [name, fuse(make())]));

export async function makeChores(scene, count) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9, z: 0 });
  const fixed = (desc) => world.createCollider(desc.setRestitution(0.35).setFriction(0.8));
  fixed(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0));
  fixed(RAPIER.ColliderDesc.cylinder(0.36, 0.5).setTranslation(0, 0.36, 0));
  // Голова: шар и два поменьше по бокам, вместе близко к эллипсоиду.
  for (const x of [-0.13, 0.13]) fixed(RAPIER.ColliderDesc.ball(0.78).setTranslation(x, 1.2, 0).setRestitution(0.75));
  // Невидимая миска: дела не укатываются далеко и не летят в камеру.
  const WALLS = 10;
  for (let i = 0; i < WALLS; i++) {
    const a = (i / WALLS) * Math.PI * 2;
    fixed(RAPIER.ColliderDesc.cuboid(1.6, 6, 0.1).setTranslation(Math.sin(a) * 3.3, 6, Math.cos(a) * 1.5 - 0.15).setRotation(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(Math.sin(a) / 3.3, Math.cos(a) / 1.5))));
  }
  const hand = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -5, 0));
  world.createCollider(RAPIER.ColliderDesc.ball(0.38), hand);

  const material = vinyl({ vertexColors: true, side: THREE.DoubleSide });
  const geos = KINDS.map(([, make]) => fuse(make()));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const items = Array.from({ length: count }, (_, i) => {
    const k = i % KINDS.length;
    const [kind, a, b, c] = KINDS[k][2];
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(0.15).setAngularDamping(0.5));
    const S = 1.22;
    const shape = kind === 'box' ? RAPIER.ColliderDesc.roundCuboid(a * S - 0.02, b * S - 0.02, c * S - 0.02, 0.02) : kind === 'capsule' ? RAPIER.ColliderDesc.capsule(a * S, b * S) : RAPIER.ColliderDesc.cylinder(a * S, b * S);
    world.createCollider(shape.setRestitution(0.35).setFriction(0.6).setDensity(1), body);
    const m = mesh(geos[k], material);
    m.scale.setScalar(S);
    scene.add(m);
    return { m, body, S, state: 'out', at: 0.36 + rnd() * 0.17, t: 0, from: V(), spin: V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), vy: 0 };
  });
  const put = (it, p, v) => {
    it.state = 'out';
    it.m.visible = true;
    it.m.scale.setScalar(it.S);
    it.body.setEnabled(true);
    it.body.setTranslation(p, true);
    it.body.setLinvel(v, true);
    it.body.setAngvel({ x: rnd() * 6 - 3, y: rnd() * 6 - 3, z: rnd() * 6 - 3 }, true);
  };
  /** Новый дождь: дела начинают падать сверху по очереди. */
  const rain = () => items.forEach((it, i) => {
    const a = rnd() * Math.PI * 2;
    put(it, { x: Math.cos(a) * 1.9 * Math.sqrt(rnd()), y: 4.2 + i * 0.42, z: Math.sin(a) * 0.95 * Math.sqrt(rnd()) + 0.1 }, { x: 0, y: -1, z: 0 });
  });
  rain();

  const top = V(0, 1.45, 0);
  const mid = V();
  let rest = 0;
  return {
    rain,
    /** Для режима без анимации: куча сразу лежит. */
    settle() { for (let i = 0; i < 700; i++) world.step(); },
    /** Подбрасывает всё, что рядом с точкой. */
    poke(p) {
      for (const it of items) {
        if (it.state !== 'out') continue;
        const q = it.body.translation();
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < 1.5) it.body.setLinvel({ x: (q.x - p.x) * 3, y: 4.5 - d, z: rnd() - 0.5 }, true);
      }
    },
    /** Возвращает силу удара по голове за этот кадр. */
    step(dt, u, pointer) {
      const n = pointer ? pointer : V(0, -5, 0);
      hand.setNextKinematicTranslation(n);
      rest += Math.min(dt, 0.05);
      let hit = 0;
      while (rest >= 1 / 60) { world.step(); rest -= 1 / 60; }
      for (const it of items) {
        if (it.state === 'out' && u > it.at) {
          it.state = 'fly'; it.t = 0; it.from.copy(it.m.position); it.body.setEnabled(false);
        } else if (it.state !== 'out' && u < it.at - 0.03) {
          const a = rnd() * Math.PI * 2;
          put(it, { x: Math.cos(a) * 0.4, y: 2.5 + rnd(), z: Math.sin(a) * 0.35 }, { x: Math.cos(a) * 2.2, y: 3.5 + rnd() * 2, z: Math.sin(a) * 1.1 });
          hit = 1;
        }
        if (it.state === 'out') {
          const v = it.body.linvel();
          it.m.position.copy(it.body.translation());
          it.m.quaternion.copy(it.body.rotation());
          if (v.y - it.vy > 2.5 && Math.abs(it.m.position.x) < 1 && it.m.position.y > 1.5) hit = Math.max(hit, clamp((v.y - it.vy) / 8));
          it.vy = v.y;
        } else if (it.state === 'fly') {
          it.t = Math.min(1, it.t + dt / 0.95);
          const t = it.t * it.t * (3 - 2 * it.t);
          mid.set(it.from.x * 0.75, 3.1, it.from.z * 0.6 - 0.3);
          it.m.position.copy(it.from).multiplyScalar((1 - t) ** 2).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(top, t * t);
          it.m.rotateOnAxis(it.spin, dt * 7);
          it.m.scale.setScalar(it.S * (1 - 0.65 * t * t));
          if (it.t === 1) { it.state = 'in'; it.m.visible = false; hit = Math.max(hit, 0.25); }
        }
      }
      return hit;
    },
  };
}
