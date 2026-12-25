// Общие детали: плавные дорожки, порталы, надписи внутри сцены, слитые модели.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const range = (x, a, b) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const TAN = Math.tan((14 * Math.PI) / 180); // половина вертикального угла камеры

/** Монотонная кубическая дорожка: keys = [[u, ...числа]]. На повторах стоит, не проскакивает. */
export function track(keys) {
  const n = keys.length;
  const dims = keys[0].length - 1;
  const slope = [];
  for (let d = 1; d <= dims; d++) {
    const s = [];
    for (let i = 0; i < n - 1; i++) s.push((keys[i + 1][d] - keys[i][d]) / (keys[i + 1][0] - keys[i][0]));
    slope.push(keys.map((_, i) => {
      if (i === 0) return s[0];
      if (i === n - 1) return s[n - 2];
      return s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i]);
    }));
  }
  return (u) => {
    let i = 0;
    while (i < n - 2 && u > keys[i + 1][0]) i++;
    const [a, b] = [keys[i], keys[i + 1]];
    const h = b[0] - a[0];
    const t = clamp((u - a[0]) / h);
    const [t2, t3] = [t * t, t * t * t];
    return slope.map((m, d) => (2 * t3 - 3 * t2 + 1) * a[d + 1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * b[d + 1] + (t3 - t2) * h * m[i + 1]);
  };
}

/** Окно в следующий мир: показывает его снимок в экранных координатах, поэтому переход бесшовный. */
export const portalUniforms = { map: { value: null }, res: { value: new THREE.Vector2(1, 1) }, time: { value: 0 } };
export function portal(geometry, { rim = '#ffffff', wobble = 0 } = {}) {
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { ...portalUniforms, open: { value: 0 }, wob: { value: wobble }, rim: { value: new THREE.Color(rim) } },
    transparent: true,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform vec2 res; uniform float open, wob, time; uniform vec3 rim; varying vec2 vUv;
      void main(){
        vec2 q = vUv - .5; float r = length(q) * 2., a = atan(q.y, q.x);
        float edge = open * 1.75 + wob * .09 * sin(a * 5. + time * 2.) * (1. - open);
        float k = 1. - smoothstep(edge - .02, edge, r);
        vec2 p = gl_FragCoord.xy / res;
        p += wob * (1. - open) * .04 * vec2(sin(r * 22. - time * 5.), cos(r * 19. - time * 5.));
        vec3 c = texture2D(map, p).rgb;
        c = mix(rim, c, smoothstep(edge, edge - .07, r));
        gl_FragColor = vec4(c, k);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 5;
  mesh.visible = false;
  return mesh;
}

/** Надпись, которая стоит внутри сцены: предметы проходят перед ней и за ней. h: высота строки. */
export function words(lines, { h = 1, color = '#fff', align = 'center', lead = 0.98, weight = 800 } = {}) {
  const px = 300;
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  const font = `${weight} ${px}px Figtree, "Segoe UI", sans-serif`;
  const set = () => { x.font = font; x.letterSpacing = `${-px * 0.04}px`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'alphabetic'; };
  set();
  const w = Math.max(...lines.map((l) => x.measureText(l).width)) + px * 0.3;
  const step = px * lead;
  c.width = Math.ceil(w);
  c.height = Math.ceil(step * lines.length + px * 0.3);
  set();
  lines.forEach((l, i) => x.fillText(l, align === 'center' ? c.width / 2 : px * 0.1, px * 0.84 + i * step));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const k = h / px;
  const g = new THREE.PlaneGeometry(c.width * k, c.height * k);
  if (align === 'left') g.translate((c.width * k) / 2, 0, 0);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false, fog: false }));
  m.renderOrder = -1;
  return m;
}

/** Сливает детали [геометрия, цвет, x, y, z, rx, ry, rz] в одну сетку с цветом по вершинам. */
export function fuse(parts) {
  const e = new THREE.Euler();
  return mergeGeometries(parts.map(([geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e.set(rx, ry, rz)).setPosition(x, y, z));
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  }));
}

export const vinyl = (o = {}) => new THREE.MeshPhysicalMaterial({ roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.14, ...o });
export function mesh(geometry, material, cast = true) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
