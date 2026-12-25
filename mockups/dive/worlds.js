// День, часть первая: утро с делами и три проекта. Каждый мир лежит внутри предмета из предыдущего.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { H, makeHero, PAPER, reach, RED, room, slab } from './cast.js';
import { makeChores } from './chores.js';
import { dream, morning, mountains, night, workshop } from './life.js';
import { glow, hiddenMirror } from './light.js';
import { clamp, fuse, mesh, portal, range, V, vinyl, words } from './lib.js';

/* ---------- 0. Снаружи: дела валятся на голову, голова открывается ---------- */
const CUT = 1.1; // высота разреза в координатах черепа
async function outside({ env, models, phone }) {
  const { scene } = room(env, { bg: '#e6e3de', hemi: 1.0, mirror: phone ? null : { power: 0.3, blur: 0.014 } });
  const hero = makeHero(models);
  scene.add(hero.root);

  // Макушка мягко раскрывается сверху вниз: срез идёт от верхней точки до CUT, в нём окно в следующий мир.
  const cut = { value: 2 };
  const shell = vinyl({ color: '#f7f5f1', side: THREE.DoubleSide });
  shell.onBeforeCompile = (s) => {
    s.uniforms.uCut = cut;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCut; varying float vCut;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vCut > uCut) discard;');
  };
  hero.skull.material = shell;
  const wide = (y) => Math.sqrt(Math.max(0, 1 - ((y - 0.7) / 0.78) ** 2)); // череп: эллипсоид 0.90 x 0.78 x 0.85
  const lip = mesh(new THREE.TorusGeometry(1, 0.045, 20, 96), vinyl({ color: '#f7f5f1' }), false);
  lip.rotation.x = H;
  const door = portal(new THREE.CircleGeometry(1, 72), { rim: RED });
  door.rotation.x = -H;
  const inside = new THREE.Mesh(door.geometry, new THREE.MeshBasicMaterial({ color: RED, toneMapped: false }));
  inside.rotation.x = -H;
  hero.head.add(lip, door, inside);
  const gape = (open) => {
    const y = 1.479 - (1.479 - CUT) * open;
    const k = wide(y);
    cut.value = open > 0.001 ? y : 2;
    lip.visible = inside.visible = open > 0.001;
    lip.position.y = y; lip.scale.set(0.9 * k, 0.85 * k, 0.35 + 0.65 * open);
    door.position.y = y - 0.01; inside.position.y = y - 0.02;
    door.scale.set(0.9 * k, 0.85 * k, 1); inside.scale.copy(door.scale);
  };

  const title = phone ? words(['If a chore', 'annoys me', 'twice, it', 'becomes', 'an app.'], { h: 0.6, color: '#1b1512' }) : words(['If a chore', 'annoys me twice,', 'it becomes an app.'], { h: 0.66, color: '#1b1512' });
  title.position.set(0, phone ? 3.8 : 3.2, -1.95);
  scene.add(title);

  const chores = await makeChores(scene, phone ? 24 : 40);
  let squash = 0;
  let vel = 0;
  let hurt = 0;
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(V(0, 0, 1), -0.75);
  const point = V();
  return {
    scene, tone: '#1b1512', bg: '#e6e3de', door, from: 0.5, pose: () => gape(1),
    keys: phone
      ? [[-0.4, 0, 1.75, 17.5, 0, 1.95, 0], [0, 0, 1.75, 15.5, 0, 1.95, 0], [0.22, 0, 1.75, 15, 0, 1.95, 0], [0.42, 0, 5.8, 11, 0, 1.7, 0], [0.64, 0, 7.2, 3.6, 0, 1.6, 0]]
      : [[-0.4, 0, 1.7, 11, 0, 2.0, 0], [0, 0, 1.7, 9.1, 0, 2.0, 0], [0.22, 0, 1.7, 8.8, 0, 2.0, 0], [0.42, 0, 4.6, 7, 0, 1.7, 0], [0.64, 0, 5.6, 2.6, 0, 1.6, 0]],
    normal: V(0, 1, 0.2),
    enter() { chores.rain(); },
    settle() { chores.settle(); },
    poke(camera, ptr) { ray.setFromCamera({ x: ptr.x, y: -ptr.y }, camera); if (ray.ray.intersectPlane(plane, point)) { chores.poke(point); if (point.distanceTo(V(0, 1.2, 0.75)) < 1) vel -= 5; } },
    tick({ u, time, dt, pointer, camera }) {
      const open = range(u, 0.22, 0.4);
      gape(open);
      const free = 1 - open;
      ray.setFromCamera({ x: pointer.x, y: -pointer.y }, camera);
      const at = pointer.on && u < 0.35 && ray.ray.intersectPlane(plane, point) ? point : null;
      const hit = chores.step(dt, u, at);
      vel -= hit * 3.2; hurt = Math.max(hurt * Math.exp(-dt * 5), hit);
      vel += (-squash * 190 - vel * 9) * dt;
      squash = clamp(squash + vel * dt, -0.22, 0.22);
      hero.head.scale.set(1 - squash * 0.55, 1 + squash, 1 - squash * 0.55);
      hero.head.rotation.set((0.02 + pointer.y * 0.16) * free, pointer.x * 0.4 * free, Math.sin(time * 0.8) * 0.02 * free);
      hero.blink(time, clamp(hurt * 1.6));
    },
  };
}

/* ---------- 1. В голове: кухня, Prepka ---------- */
function kitchen({ env, models, shots, phone }) {
  const { scene } = room(env, { bg: RED, ground: '#c02c10', hemi: 1.1, shadow: 0.26, span: 6, mirror: phone ? null : { power: 0.42 } });
  const cook = makeHero(models);
  cook.root.position.set(0, 0.98, -2.25); // за кастрюлей, а не в ней
  cook.head.rotation.x = 0.26;
  const toque = mesh(fuse([
    [new THREE.CylinderGeometry(0.4, 0.38, 0.3, 48), PAPER, 0, 0.12, 0],
    ...[0, 1, 2, 3, 4, 5].map((i) => [new THREE.SphereGeometry(0.24, 28, 20), PAPER, Math.cos((i * Math.PI) / 3) * 0.26, 0.36, Math.sin((i * Math.PI) / 3) * 0.26]),
    [new THREE.SphereGeometry(0.33, 28, 20), PAPER, 0, 0.42, 0],
  ]), vinyl({ vertexColors: true }));
  toque.position.set(0.16, 1.37, -0.08); toque.rotation.z = -0.2; toque.scale.set(0.92, 0.72, 0.92);
  cook.head.add(toque);
  const stool = mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.95, 48), vinyl({ color: '#ffc21c' }));
  stool.position.set(0, 0.49, -2.25);
  const pot = models.Pot.clone(true);
  pot.scale.set(2.5, 2.1, 2.5);
  pot.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material = vinyl({ color: /Soup/.test(o.name) ? '#ff7a2f' : /Body/.test(o.name) ? '#fbf8f2' : '#17171c' }); } });
  pot.getObjectByName('PotSoup').visible = false;
  const soupY = 1.08;
  const soup = mesh(new THREE.CircleGeometry(1.36, 72), new THREE.MeshPhysicalMaterial({ color: '#ff8a1f', roughness: 0.16, clearcoat: 1 }), false);
  soup.rotation.x = -H; soup.position.y = soupY;
  const door = portal(new THREE.CircleGeometry(1.36, 72), { rim: '#ffb066', wobble: 1 });
  door.rotation.x = -H; door.position.y = soupY + 0.012;
  const spoon = mesh(fuse([[new THREE.CapsuleGeometry(0.052, 1.65, 8, 20), '#d99a56', 0, 0.98, 0], [new THREE.SphereGeometry(0.2, 32, 20).scale(1, 1.3, 0.42), '#d99a56']]), vinyl({ vertexColors: true, roughness: 0.55, clearcoat: 0.15 }));
  scene.add(cook.root, stool, pot, soup, door, spoon);

  // Пар над супом.
  const steam = Array.from({ length: phone ? 6 : 12 }, () => { const s = glow('#fff3e6', 1, 0.2, false); scene.add(s); return s; });
  const word = words(['Prepka'], { h: phone ? 1.35 : 2.3, color: '#fff' });
  word.position.set(0, phone ? 4.4 : 3.4, -3.2);
  scene.add(word);
  const tab = slab(shots.prepka, phone ? 1.6 : 2.5, '#fbf8f2');
  tab.position.set(phone ? 0.85 : 3.1, phone ? 0.68 : 0.9, phone ? 2.1 : 0.7); tab.rotation.set(-0.16, phone ? -0.2 : -0.42, 0);
  scene.add(tab);

  // Продукты падают в кастрюлю по кругу.
  const leaf = '#1d8f4e';
  const veg = vinyl({ vertexColors: true });
  const S = (r, y = 1) => new THREE.SphereGeometry(r, 24, 16).scale(1, y, 1);
  const goods = [
    [[S(0.26, 0.85), '#d9230f'], [new THREE.ConeGeometry(0.14, 0.07, 5), leaf, 0, 0.23, 0]],
    [[new THREE.ConeGeometry(0.13, 0.62, 24), '#ff8a1f', 0, 0, 0, Math.PI], [new THREE.ConeGeometry(0.09, 0.26, 7), leaf, 0, 0.42, 0]],
    [[new THREE.SphereGeometry(0.25, 28, 14, 0, 7, 0, H), '#f2d7b0', 0, 0.02, 0], [new THREE.CapsuleGeometry(0.085, 0.2, 6, 16), '#fff6e6', 0, -0.1, 0]],
    [[S(0.17), leaf, -0.12, 0.1, 0], [S(0.18), leaf, 0.12, 0.1, 0.02], [S(0.18), '#27a85f', 0, 0.2, 0], [new THREE.CylinderGeometry(0.07, 0.09, 0.26, 14), '#9ccf6b', 0, -0.08, 0]],
    [[S(0.24, 1.25), '#fbf8f2']],
  ].map((x) => fuse(x));
  const falling = Array.from({ length: 10 }, (_, i) => { const m = mesh(goods[i % 5], veg); m.scale.setScalar(1.35); scene.add(m); return m; });
  const splash = Array.from({ length: 14 }, () => { const m = mesh(new THREE.SphereGeometry(0.07, 14, 10), soup.material); scene.add(m); return m; });

  let hop = 0;
  const hand = V();
  const bowl = V();
  const upv = V(0, 1, 0);
  return {
    tab, url: 'https://meal-prep-orpin-one.vercel.app', scene, tone: '#ffffff', bg: RED, door, from: 0.6, normal: V(0, 1, 0.28),
    keys: phone
      ? [[-0.5, 0, 13, 6, 0, 0.5, 0.2], [0, 0, 10, 8, 0, 1.2, 0], [0.24, 0, 4.4, 18.5, 0, 1.95, 0], [0.56, 0, 4.2, 18, 0, 1.95, 0], [0.8, 0, 7.5, 6, 0, 1.2, 0]]
      : [[-0.5, 0, 12, 3.6, 0, 0.5, -0.2], [0, 0, 9, 6, 0, 1.2, 0], [0.24, 0, 3.7, 12.5, 0, 1.95, 0], [0.56, 0, 3.5, 12.1, 0, 1.95, 0], [0.8, 0, 7, 4.4, 0, 1.2, 0]],
    poke() { hop = 1; },
    tick({ u, time, dt, pointer }) {
      hop *= Math.exp(-dt * 3);
      const toss = Math.sin(Math.min(1, (1 - hop) * 1.25) * Math.PI) * (hop > 0.01 ? 1 : 0); // клик: колпак подпрыгивает
      toque.position.y = 1.37 + toss * 0.55; toque.rotation.y = toss * 2.4;
      steam.forEach((s, i) => {
        const k = (time * 0.16 + i / steam.length) % 1;
        s.position.set(Math.sin(i * 2.3) * 0.75 + Math.sin(time * 0.6 + i) * 0.2, soupY + 0.2 + k * 2.3, Math.cos(i * 3.1) * 0.5);
        s.scale.setScalar(0.7 + k * 1.5);
        s.material.opacity = 0.2 * Math.sin(k * Math.PI) * (1 - range(u, 0.5, 0.62));
      });
      const a = time * 1.3;
      const calm = 1 - range(u, 0.58, 0.72);
      cook.root.position.z = -2.25 - (1 - calm) * 1.5; // уступает дорогу камере
      stool.position.z = cook.root.position.z;
      cook.blink(time + 1.2);
      cook.head.rotation.z = Math.sin(a) * 0.05;
      cook.head.rotation.y = Math.sin(a + 0.6) * 0.1 + pointer.x * 0.3;
      const back = (1 - calm) * 1.5;
      hand.set(-0.46 + Math.cos(a) * 0.1, 1.84 + Math.sin(a) * 0.03, -1.5 + Math.sin(a) * 0.08 - back);
      reach(cook, 'R', hand, V(-1, -0.2, -0.2));
      reach(cook, 'L', V(0.62, 1.55, -1.52 - back), V(1, -0.1, -0.2));
      bowl.set(-0.15 + Math.cos(a) * 0.42, soupY - 0.12 + (1 - calm) * 0.75, -0.25 + Math.sin(a) * 0.3 - (1 - calm) * 1.4);
      spoon.position.copy(bowl);
      spoon.quaternion.setFromUnitVectors(upv, hand.clone().sub(bowl).normalize());
      let ring = 0;
      falling.forEach((m, i) => {
        const period = 9;
        const t = (time + (i * period) / 10) % period;
        const y = 9 - 1.5 * t - 0.42 * t * t;
        const x = Math.sin(i * 2.4) * 0.75;
        const z = 0.35 + Math.cos(i * 1.7) * 0.35;
        m.visible = y > soupY - 0.35 && calm > 0.02;
        m.position.set(x, y, z);
        m.rotation.set(t * 0.9 + i, t * 0.7, i);
        const land = (-1.5 + Math.sqrt(1.5 ** 2 + 4 * 0.42 * (9 - soupY))) / (2 * 0.42);
        const k = (t - land) / 0.85;
        if (k > 0 && k < 1) {
          ring = Math.max(ring, 1 - k);
          for (let d = 0; d < 7; d++) {
            const s = splash[(i % 2) * 7 + d];
            const b = (d / 7) * Math.PI * 2 + i;
            s.visible = calm > 0.5;
            const far = 0.2 + 0.25 * Math.abs(Math.sin(d * 5.3 + i));
            const jump = 1.1 + 1.2 * Math.abs(Math.sin(d * 3.1 + i * 2));
            s.position.set(x + Math.cos(b) * k * far, soupY + k * jump - k * k * jump * 1.1, z + Math.sin(b) * k * far);
            s.scale.setScalar((0.6 + 0.8 * Math.abs(Math.cos(d * 4.7 + i))) * (1 - k * 0.6));
          }
        } else if (k >= 1 && k < 1.3) for (let d = 0; d < 7; d++) splash[(i % 2) * 7 + d].visible = false;
      });
      pot.scale.set(2.5 + ring * 0.05, 2.1 - ring * 0.05, 2.5 + ring * 0.05);
      tab.position.y = (phone ? 0.78 : 1.0) + Math.sin(time * 1.1) * 0.04;
    },
  };
}

/* ---------- 2. На дне кастрюли море и двери: Remotable ---------- */
function sea({ env, models, shots, phone }) {
  const BLUE = '#1c50dc';
  const { scene } = room(env, { bg: BLUE, ground: '#1238a8', hemi: 1.3, floor: false, span: 9, sunAt: [-5, 8, 5] });
  const mir = phone ? null : hiddenMirror();
  if (mir) scene.add(mir);
  const cursor = { value: new THREE.Vector3(0, 0, 0) }; // x, z, сила волны под курсором
  const drop = { value: new THREE.Vector3(0, 0, 99) }; // x, z, время с нажатия
  scene.fog = new THREE.Fog(BLUE, phone ? 22 : 16, phone ? 46 : 38);
  const wave = (x, z, t) => 0.1 * Math.sin(x * 0.9 + t * 1.2) + 0.08 * Math.sin(z * 1.3 - t) + 0.05 * Math.sin((x + z) * 1.9 + t * 1.7);
  const water = new THREE.MeshPhysicalMaterial({ color: '#0f3dbd', roughness: 0.22, clearcoat: 0.5, clearcoatRoughness: 0.1, envMapIntensity: 0.6 });
  const T = { value: 0 };
  water.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: T, uCur: cursor, uDrop: drop, ...(mir ? { tMir: mir.material.uniforms.tDiffuse, uMir: mir.material.uniforms.textureMatrix } : {}) });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT; uniform vec3 uCur, uDrop; varying vec2 vAt;
      ${mir ? 'uniform mat4 uMir; varying vec4 vMir;' : ''}
      float wv(vec2 p){
        float d = distance(p, uCur.xy), e = distance(p, uDrop.xy);
        return .1*sin(p.x*.9+uT*1.2)+.08*sin(p.y*1.3-uT)+.05*sin((p.x+p.y)*1.9+uT*1.7)
          + uCur.z*.09*sin(d*5.-uT*6.)*exp(-d*1.1) + .22*sin((e-uDrop.z*2.6)*4.)*exp(-abs(e-uDrop.z*2.6)*1.6)*exp(-uDrop.z*1.1); }`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(vec3(-(wv(position.xz+vec2(.05,0.))-wv(position.xz))/.05, 1., -(wv(position.xz+vec2(0.,.05))-wv(position.xz))/.05));`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; transformed.y += wv(position.xz); vAt = position.xz; ${mir ? 'vMir = uMir * vec4(position.x, -position.z, 0., 1.);' : ''}`);
    // Вода отражает двери и плот; рябь ломает отражение.
    if (mir) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tMir; uniform float uT; varying vec4 vMir; varying vec2 vAt;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        vec2 rip = vec2(sin(vAt.x*3.1+uT*1.9)+sin(vAt.y*5.3-uT*2.3+vAt.x), sin(vAt.y*4.3+uT*1.6)+sin(vAt.x*6.1+vAt.y*2.-uT*2.));
        vec2 mp = vMir.xy / vMir.w + rip * vec2(.0035, .006) + (normal.xy - vec2(0., .97)) * .05;
        vec4 mr = texture2D(tMir, mp) * .4 + texture2D(tMir, mp + vec2(0., .006)) * .3 + texture2D(tMir, mp - vec2(0., .006)) * .3;
        float graze = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 1.6);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mr.rgb / max(mr.a, .001), mr.a * mix(.15, .72, graze));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.05, .19, .66), .85 * smoothstep(-1.4, 1.6, vAt.y)); // вблизи вода тёмная: на ней текст`);
  };
  const plane = mesh(new THREE.PlaneGeometry(70, 60, 240, 200).rotateX(-H).translate(0, 0, -10), water, false);
  plane.frustumCulled = false;
  scene.userData.hide.push(plane);
  scene.add(plane);

  // Герой в надувном круге, ноутбук на своём.
  const raft = new THREE.Group();
  const stripes = Array.from({ length: 8 }, (_, i) => [new THREE.TorusGeometry(0.82, 0.29, 20, 12, Math.PI / 4), i % 2 ? '#fbf8f2' : RED, 0, 0, 0, H, 0, (i * Math.PI) / 4]);
  raft.add(mesh(fuse(stripes), vinyl({ vertexColors: true })));
  const guy = makeHero(models);
  guy.root.position.y = -0.42;
  guy.head.rotation.x = 0.12;
  raft.add(guy.root);
  const desk = new THREE.Group();
  desk.add(mesh(new THREE.TorusGeometry(0.5, 0.2, 18, 48).rotateX(H), vinyl({ color: '#ffc21c' })));
  const top = mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.08, 40), vinyl({ color: '#fbf8f2' }));
  top.position.y = 0.14;
  const lap = models.Laptop.clone(true);
  lap.scale.setScalar(0.82); lap.position.y = 0.18; lap.rotation.y = Math.PI;
  desk.add(top, lap);
  scene.add(raft, desk);

  // Двери стоят в воде до самого горизонта. Нужная открыта.
  const W = 1.5;
  const HH = 3;
  const frameGeo = fuse([
    [new RoundedBoxGeometry(0.16, HH + 0.16, 0.24, 3, 0.05), '#fbf8f2', -W / 2 - 0.06, HH / 2, 0], [new RoundedBoxGeometry(0.16, HH + 0.16, 0.24, 3, 0.05), '#fbf8f2', W / 2 + 0.06, HH / 2, 0],
    [new RoundedBoxGeometry(W + 0.28, 0.16, 0.24, 3, 0.05), '#fbf8f2', 0, HH + 0.04, 0],
  ]);
  const leafGeo = (color) => fuse([
    [new RoundedBoxGeometry(W - 0.02, HH - 0.02, 0.1, 3, 0.03), color, W / 2, HH / 2, 0],
    [new RoundedBoxGeometry(W * 0.62, HH * 0.36, 0.05, 3, 0.02), color, W / 2, HH * 0.72, 0.045], [new RoundedBoxGeometry(W * 0.62, HH * 0.3, 0.05, 3, 0.02), color, W / 2, HH * 0.29, 0.045],
    [new THREE.SphereGeometry(0.075, 18, 14), '#17171c', W * 0.88, HH * 0.48, 0.12],
  ]);
  const vc = vinyl({ vertexColors: true });
  const spots = [];
  for (let r = 0; r < 8; r++) for (let c = -6; c <= 6; c++) {
    const x = c * 3.3 + (r % 2) * 1.65;
    const z = -4.2 - r * 3.1;
    if (r === 0 && Math.abs(x) < 2.5) continue;
    spots.push([x, z, Math.sin(c * 5 + r * 3) * 0.28]);
  }
  const colors = ['#fbf8f2', '#ffc21c', RED, '#ff9dbb'];
  const o = new THREE.Object3D();
  const sets = [[frameGeo, spots]];
  colors.forEach((c, i) => sets.push([leafGeo(c).translate(-W / 2, 0, 0), spots.filter((_, j) => (j * 7 + (j >> 2)) % 4 === i)]));
  for (const [g, list] of sets) {
    const im = new THREE.InstancedMesh(g, vc, list.length);
    list.forEach(([x, z, ry], i) => { o.position.set(x, -0.35, z); o.rotation.set(0, ry, Math.sin(x * 3 + z) * 0.03); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = im.receiveShadow = true;
    scene.add(im);
  }
  const main = new THREE.Group();
  main.position.set(phone ? 1.0 : 3.15, 0.02, phone ? -2.2 : -1.1);
  main.rotation.y = phone ? -0.1 : -0.3;
  const hinge = new THREE.Group();
  hinge.position.set(-W / 2, 0, 0);
  hinge.add(mesh(leafGeo('#ffc21c'), vc));
  const door = portal(new THREE.PlaneGeometry(W, HH), { rim: '#ffc21c' });
  door.position.set(0, HH / 2, -0.02);
  main.add(mesh(frameGeo, vc), hinge, door);
  scene.add(main);

  const word = words(['Remotable'], { h: phone ? 0.98 : 1.6, color: '#fff' });
  word.position.set(0, phone ? 4.6 : 3.95, -3.3);
  scene.add(word);
  const tab = slab(shots.remotable, phone ? 1.5 : 2.3, '#fbf8f2');
  scene.add(tab);

  const dir = V(Math.sin(main.rotation.y), 0.04, Math.cos(main.rotation.y));
  const hx = phone ? -0.75 : -0.6;
  const ray = new THREE.Raycaster();
  const level = new THREE.Plane(V(0, 1, 0), 0);
  const spot = V();
  let rock = 0;
  return {
    tab, url: 'https://remotable-beta.vercel.app', scene, tone: '#ffffff', bg: BLUE, door, from: 0.56, normal: dir,
    keys: phone
      ? [[-0.45, 0, 15, 9, 0, 0, 0], [0, 0, 11, 13, 0, 1, 0], [0.24, 0, 3, 18.5, 0, 1.95, 0], [0.56, 0, 2.8, 18, 0, 1.95, 0], [0.78, 1.0, 1.9, 6.5, 1.0, 1.5, -2.2]]
      : [[-0.45, 0, 14, 7, 0, 0, 0], [0, 0, 9, 11, 0, 1, 0], [0.24, 0, 2.6, 12.6, 0, 1.95, 0], [0.56, 0, 2.4, 12.2, 0, 1.95, 0], [0.78, 1.7, 2, 6, 3.0, 1.5, -1.1]],
    poke(camera, ptr) { ray.setFromCamera({ x: ptr.x, y: -ptr.y }, camera); if (ray.ray.intersectPlane(level, spot)) { drop.value.set(spot.x, spot.z, 0); rock = 1; } },
    tick({ u, time, dt, pointer, camera }) {
      T.value = time;
      drop.value.z += dt; rock *= Math.exp(-dt * 1.3);
      const wet = pointer.on && u > 0.1 && u < 0.55;
      if (wet) { ray.setFromCamera({ x: pointer.x, y: -pointer.y }, camera); if (ray.ray.intersectPlane(level, spot) && spot.z > -12) { cursor.value.x = spot.x; cursor.value.y = spot.z; } }
      cursor.value.z += ((wet ? 1 : 0) - cursor.value.z) * Math.min(1, dt * 3);
      const y = wave(hx, 0.2, time);
      raft.position.set(hx, y + 0.12, 0.2);
      raft.rotation.set(Math.sin(time * 0.9) * 0.05 + Math.sin(time * 6) * rock * 0.12, 0.15, Math.sin(time * 1.2) * 0.07 + Math.cos(time * 5) * rock * 0.14);
      const dx = hx + 0.45;
      desk.position.set(dx, wave(dx, 1.9, time) + 0.06, 1.95);
      desk.rotation.set(Math.sin(time * 1.1) * 0.05, 0.18, Math.cos(time) * 0.05);
      const tx = phone ? -0.95 : -3.45;
      const tz = phone ? -1 : -0.6;
      tab.position.set(tx, wave(tx, tz, time) + (phone ? 2.75 : 1.15), tz);
      tab.rotation.set(-0.15, phone ? 0.15 : 0.36, Math.sin(time * 0.9) * 0.03);
      guy.blink(time + 2);
      guy.head.rotation.y = 0.15 + range(u, 0.5, 0.62) * 0.75;
      hinge.rotation.y = -(0.14 + Math.sin(time * 1.3) * 0.05) - range(u, 0.52, 0.72) * 1.7;
    },
  };
}

/* ---------- 3. За дверью комната, которая звучит: Na sluh ---------- */
function sound({ env, models, shots, phone }) {
  const YEL = '#ffc21c';
  const { scene } = room(env, { bg: YEL, ground: '#f0a400', hemi: 1.1, sun: 2.6, shadow: 0, span: 9, sunAt: [-6, 7, 5] });
  scene.fog = new THREE.Fog(YEL, phone ? 21 : 15, phone ? 37 : 30);
  const STEP = 0.52;
  const nx = phone ? 23 : 49;
  const nz = 35;
  const bars = new THREE.InstancedMesh(new RoundedBoxGeometry(0.44, 3, 0.44, 3, 0.1).translate(0, -1.5, 0), vinyl({ color: '#fff' }), nx * nz);
  bars.castShadow = bars.receiveShadow = true;
  bars.frustumCulled = false;
  const o = new THREE.Object3D();
  const lo = new THREE.Color('#f7a800');
  const hi = new THREE.Color('#fffdf4');
  const c = new THREE.Color();
  scene.add(bars);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 60).rotateX(-H).translate(0, -0.06, 0), new THREE.MeshBasicMaterial({ color: YEL, toneMapped: false }));
  scene.add(ground);

  const guy = makeHero(models);
  const cans = new THREE.Group();
  const band = mesh(new THREE.TorusGeometry(0.99, 0.075, 16, 60, Math.PI), vinyl({ color: '#17171c' }));
  band.position.y = 0.72; band.scale.y = 0.86;
  cans.add(band);
  const cup = fuse([
    [new THREE.CylinderGeometry(0.36, 0.4, 0.2, 48), RED, 0, 0.1, 0], [new THREE.TorusGeometry(0.33, 0.1, 16, 48), '#17171c', 0, -0.04, 0, H], [new THREE.TorusGeometry(0.33, 0.045, 14, 48), '#fbf8f2', 0, 0.2, 0, H],
  ]);
  for (const s of [-1, 1]) { const m = mesh(cup, vinyl({ vertexColors: true })); m.rotation.z = -s * H; m.position.set(s * 0.94, 0.68, 0); cans.add(m); }
  const door = portal(new THREE.CircleGeometry(0.3, 64), { rim: '#fbf8f2' });
  door.rotation.y = H;
  door.position.set(1.155, 0.68, 0);
  cans.add(door);
  guy.head.add(cans);
  scene.add(guy.root);

  const word = words(['Na sluh'], { h: phone ? 1.3 : 2.1, color: '#1b1512' });
  word.position.set(0, phone ? 4.6 : 3.5, -3.4);
  scene.add(word);
  const tab = slab(shots.naSluh, phone ? 1.6 : 2.2, '#17171c');
  tab.position.set(phone ? 0 : -3.2, 0, phone ? -0.8 : 0.4); tab.rotation.set(-0.06, phone ? 0 : 0.38, 0);
  scene.add(tab);
  const ray = new THREE.Raycaster();
  const level = new THREE.Plane(V(0, 1, 0), 0);
  const spot = V(0, 0, 99);
  const hit = V(0, 0, 0);
  let since = 9;
  let near = 0;
  return {
    tab, url: 'https://na-sluh.vercel.app', scene, tone: '#1b1512', bg: YEL, door, from: 0.62, normal: V(1, 0.03, 0.05),
    keys: phone
      ? [[-0.4, 0, 3, 26, 0, 1.8, 0], [0, 0, 3.4, 21, 0, 2, 0], [0.24, 0, 3.4, 17.8, 0, 2.2, 0], [0.54, 0, 3.2, 17.4, 0, 2.2, 0], [0.8, 6, 2, 3.5, 0.6, 1.2, 0]]
      : [[-0.4, 0, 2.4, 19, 0, 1.6, 0], [0, 0, 3, 15.5, 0, 1.8, 0], [0.24, 0, 3.4, 12.2, 0, 1.95, 0], [0.54, 0, 3.2, 11.8, 0, 1.95, 0], [0.8, 5.4, 2, 3.2, 0.6, 1.2, 0]],
    poke(camera, ptr) { ray.setFromCamera({ x: ptr.x, y: -ptr.y }, camera); if (ray.ray.intersectPlane(level, hit)) since = 0; },
    tick({ u, time, dt, pointer, camera }) {
      since += dt;
      const over = pointer.on && u > 0.1 && u < 0.6;
      if (over) { ray.setFromCamera({ x: pointer.x, y: -pointer.y }, camera); ray.ray.intersectPlane(level, spot); }
      near += ((over ? 1 : 0) - near) * Math.min(1, dt * 4);
      const beat = Math.pow(1 - ((time * 1.75) % 1), 2.2);
      const deep = range(u, 0.6, 0.8);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = (i - (nx - 1) / 2) * STEP;
        const z = (j - 24) * STEP;
        const r = Math.hypot(x, z);
        const w = Math.max(0, Math.sin(r * 1.35 - time * 5.5)) ** 2;
        const edge = clamp((r - 1.0) / 1.6);
        const clear = range(z, -1.6, 0.4) * range(Math.abs(x), phone ? 0.9 : 1.5, phone ? 1.6 : 2.6) + range(z, 1.0, 2.2); // здесь кубики уходят под пол
        const front = 1 - clamp(clear);
        const dp = Math.hypot(x - spot.x, z - spot.z);
        const dh = Math.abs(Math.hypot(x - hit.x, z - hit.z) - since * 5);
        const push = near * 0.75 * Math.exp(-dp * dp * 0.7) + 1.5 * Math.exp(-dh * dh * 1.4 - since * 1.1); // кубики тянутся к курсору, нажатие пускает волну
        const y = (push + w * 0.62 + 0.28 * Math.max(0, Math.sin(x * 1.7 + time * 2.1) * Math.sin(z * 1.3 - time * 1.4))) * edge * front * (1 - deep * 0.5);
        o.position.set(x, y - (1 - front) * 0.4, z);
        o.updateMatrix();
        const n = i * nz + j;
        bars.setMatrixAt(n, o.matrix);
        bars.setColorAt(n, c.copy(lo).lerp(hi, clamp(y * 1.35) * front));
      }
      bars.instanceMatrix.needsUpdate = true;
      bars.instanceColor.needsUpdate = true;
      guy.root.position.y = beat * 0.07;
      guy.head.rotation.set(beat * 0.1 * (1 - deep), 0, Math.sin(time * 5.5) * 0.06 * (1 - deep));
      guy.head.scale.set(1 + beat * 0.02, 1 - beat * 0.03, 1 + beat * 0.02);
      guy.blink(0, 0.85 * (1 - deep));
      tab.position.y = (phone ? 3.1 : 1.6) + beat * 0.05;
    },
  };
}

export async function makeWorlds(ctx) {
  return [await outside(ctx), kitchen(ctx), sea(ctx), sound(ctx), workshop(ctx), mountains(ctx), night(ctx), dream(ctx), morning(ctx)];
}
