// Вещи на последней сцене: каждая ведёт в свой раздел дня.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { choreShapes } from './chores.js';
import { fuse, mesh, vinyl } from './lib.js';

const [RED, YEL, BLUE, INK, PAPER, PINK, H] = ['#e03c1c', '#ffc21c', '#1c50dc', '#17171c', '#fbf8f2', '#ff9dbb', Math.PI / 2];
const box = (x, y, z, r = 0.03) => new RoundedBoxGeometry(x, y, z, 4, r);
const cyl = (a, b, h, n = 40) => new THREE.CylinderGeometry(a, b, h, n);

export function makeShelf(models) {
  const shapes = choreShapes();
  const paint = vinyl({ vertexColors: true, side: THREE.DoubleSide });
  const one = (parts) => { const g = new THREE.Group(); g.add(mesh(fuse(parts), paint)); return g; };
  const put = (g, name, x, y, z, rx, ry, rz, s = 1) => { const m = mesh(shapes[name], paint); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.setScalar(s); g.add(m); };

  const mess = new THREE.Group();
  put(mess, 'roll', -0.17, 0.2, -0.05, 0, 0.4, 0); put(mess, 'mug', 0.22, 0.2, 0, 0, -0.5, 0); put(mess, 'sock', 0, 0.52, 0.02, 0.1, 0.2, 1.35, 0.95);

  const pot = new THREE.Group();
  const p = models.Pot.clone(true);
  p.position.set(0, 0, 0);
  p.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material = vinyl({ color: /Soup/.test(o.name) ? '#ff7a2f' : /Body/.test(o.name) ? RED : INK }); } });
  p.scale.setScalar(0.66);
  pot.add(p);

  const door = one([
    [box(0.07, 0.92, 0.12, 0.02), PAPER, -0.29, 0.46, 0], [box(0.07, 0.92, 0.12, 0.02), PAPER, 0.29, 0.46, 0], [box(0.65, 0.07, 0.12, 0.02), PAPER, 0, 0.9, 0], [box(0.52, 0.86, 0.02, 0.008), BLUE, 0, 0.44, -0.04],
  ]);
  const leaf = mesh(fuse([[box(0.5, 0.84, 0.05, 0.02), YEL, 0.25, 0.43, 0], [box(0.3, 0.3, 0.03, 0.01), YEL, 0.25, 0.62, 0.02], [box(0.3, 0.24, 0.03, 0.01), YEL, 0.25, 0.24, 0.02], [new THREE.SphereGeometry(0.03, 16, 12), INK, 0.43, 0.42, 0.045]]), paint);
  leaf.position.set(-0.25, 0, 0.03); leaf.rotation.y = -0.55;
  door.add(leaf);

  const ears = one([
    [new THREE.TorusGeometry(0.3, 0.035, 14, 48, Math.PI), INK, 0, 0.42, 0],
    ...[-1, 1].flatMap((s) => [[cyl(0.17, 0.17, 0.1), RED, s * 0.32, 0.26, 0, 0, 0, H], [new THREE.TorusGeometry(0.14, 0.05, 12, 36), INK, s * 0.25, 0.26, 0, 0, H], [box(0.05, 0.2, 0.06, 0.02), INK, s * 0.3, 0.42, 0]]),
  ]);

  const washer = one([
    [box(0.68, 0.8, 0.52, 0.08), PAPER, 0, 0.42, 0], [new THREE.TorusGeometry(0.21, 0.045, 16, 48), YEL, 0, 0.36, 0.27], [cyl(0.2, 0.2, 0.02), '#0b7a52', 0, 0.36, 0.262, H],
    [new THREE.SphereGeometry(0.06, 16, 12).scale(1, 1, 0.4), YEL, -0.06, 0.33, 0.28], [new THREE.SphereGeometry(0.06, 16, 12).scale(1, 1, 0.4), PINK, 0.07, 0.38, 0.28],
    [box(0.22, 0.05, 0.03, 0.01), INK, -0.17, 0.71, 0.255], [cyl(0.03, 0.03, 0.04), RED, 0.23, 0.71, 0.26, H], [cyl(0.03, 0.03, 0.04), BLUE, 0.14, 0.71, 0.26, H],
  ]);

  const roof = new THREE.LatheGeometry([[0.44, 0], [0.45, 0.36], [0.46, 0.39], [0.3, 0.58], [0.15, 0.68], [0.13, 0.69]].map(([x, y]) => new THREE.Vector2(x, y)), 64);
  const yurt = one([
    [roof, PAPER], [cyl(0.462, 0.462, 0.1, 64), RED, 0, 0.32, 0], [cyl(0.455, 0.455, 0.05, 64), BLUE, 0, 0.04, 0], [new THREE.TorusGeometry(0.135, 0.025, 12, 40), RED, 0, 0.69, 0, H],
    [box(0.24, 0.35, 0.06, 0.015), RED, 0, 0.18, 0.45], ...[0.1, 0.25].map((y) => [cyl(0.04, 0.04, 0.02, 4), YEL, 0, y, 0.485, H]),
    ...Array.from({ length: 14 }, (_, i) => [new THREE.CapsuleGeometry(0.007, 0.32, 4, 8).rotateZ(0.9).translate(0.3, 0.55, 0).rotateY((i / 14) * Math.PI * 2), RED]),
  ]);

  const laptop = new THREE.Group();
  const l = models.Laptop.clone(true);
  l.position.set(0, 0, 0);
  const skin = { LaptopShell: RED, LaptopBase: '#8b90a0', LaptopKeys: '#1a1d29', LaptopLogo: PAPER };
  l.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material = o.name === 'LaptopScreen' ? new THREE.MeshBasicMaterial({ color: '#141a33' }) : vinyl({ color: skin[o.name] ?? INK }); } });
  // На экране строчки кода.
  const code = [[0.34, YEL], [0.5, '#7dffb5'], [0.22, PINK], [0.42, '#8fb4ff'], [0.3, '#7dffb5']].map(([w, c], i) => [box(w, 0.05, 0.006, 0.002), c, -0.42 + w / 2 + (i % 3) * 0.08, 0.66 - i * 0.115, 0.03]);
  l.getObjectByName('LaptopLid').add(new THREE.Mesh(fuse(code), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  l.scale.setScalar(0.62);
  laptop.add(l);

  const clock = new THREE.Group();
  put(clock, 'clock', 0, 0.4, 0, 0, 0, 0, 1.12);

  return [['#top', mess], ['#prepka', pot], ['#remotable', door], ['#na-sluh', ears], ['#workshop', washer], ['#bishkek', yurt], ['#night', laptop], ['#dream', clock]]
    .map(([hash, g]) => { const b = new THREE.Box3().setFromObject(g); return { hash, g, w: b.max.x - b.min.x, h: b.max.y, hot: 0, hover: false }; });
}
