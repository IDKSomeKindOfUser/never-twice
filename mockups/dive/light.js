// Свет и воздух: студийные отражения, зеркальный пол, лучи, свечение, пар и пылинки.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/** Студия вокруг предметов: стены цвета мира и софтбоксы. От неё блики на лаке и цветной отсвет. */
export function studio(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const plane = new THREE.PlaneGeometry(1, 1);
  return (bg, dim = 1) => {
    const s = new THREE.Scene();
    const wall = new THREE.Color(bg).lerp(new THREE.Color('#ffffff'), 0.3 * dim);
    s.add(new THREE.Mesh(new THREE.BoxGeometry(12, 9, 12), new THREE.MeshBasicMaterial({ color: wall, side: THREE.BackSide })));
    const lamp = (w, h, x, y, z, k, tint = '#ffffff') => {
      const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(k * dim), side: THREE.DoubleSide }));
      m.scale.set(w, h, 1); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    };
    lamp(5, 2.6, -1.5, 4.2, 1.5, 9);
    lamp(1.5, 5, -5.6, 0.8, 2.2, 7, '#fff1dc');
    lamp(0.7, 5.5, 5.7, 0.6, 1.2, 8, '#e4ecff');
    lamp(3.5, 0.6, 1.5, 2.6, 5.7, 5);
    return pm.fromScene(s, 0.012).texture;
  };
}

/** Все зеркала страницы: их размер меняется вместе с окном. */
export const mirrors = [];
const reflect = (geometry, shader) => {
  const r = new Reflector(geometry, { shader, textureWidth: 4, textureHeight: 4, clipBias: 0.002, multisample: 4 });
  const draw = r.onBeforeRender;
  const old = new THREE.Color();
  // В зеркало идут только предметы на прозрачном фоне: пустой пол остаётся чистым.
  r.onBeforeRender = (renderer, scene, camera) => {
    const hide = (scene.userData.hide ?? []).map((o) => [o, o.visible]);
    for (const [o] of hide) o.visible = false;
    renderer.getClearColor(old);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    draw.call(r, renderer, scene, camera);
    renderer.setClearColor(old, alpha);
    for (const [o, v] of hide) o.visible = v;
  };
  mirrors.push(r);
  return r;
};

/** Лаковый пол: размытое отражение, сильнее под острым углом. */
export function gloss({ power = 0.42, blur = 0.012, reach = 13, geometry = new THREE.PlaneGeometry(60, 60) } = {}) {
  const r = reflect(geometry, {
    name: 'Gloss',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, power: { value: power }, blur: { value: blur }, reach: { value: reach } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vM; varying vec3 vW;
      void main(){ vM = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float power, blur, reach; varying vec4 vM; varying vec3 vW;
      void main(){
        vec2 p = vM.xy / vM.w; vec2 asp = vec2(float(textureSize(tDiffuse, 0).y) / float(textureSize(tDiffuse, 0).x), 1.);
        float turn = 6.2831 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        vec4 s = vec4(0.);
        for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996 + turn; s += texture2D(tDiffuse, p + asp * blur * sqrt((float(i) + .5) / 16.) * vec2(cos(a), sin(a))); }
        s /= 16.;
        float graze = pow(1. - abs(normalize(cameraPosition - vW).y), 2.);
        gl_FragColor = vec4(s.rgb / max(s.a, .001), s.a * power * mix(.25, 1., graze) * (1. - smoothstep(reach * .5, reach, length(vW.xz))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  r.material.transparent = true;
  r.material.depthWrite = false;
  r.rotation.x = -Math.PI / 2;
  r.position.y = 0.004;
  return r;
}

/** Невидимое зеркало на уровне воды: рисунок забирает материал воды. */
export function hiddenMirror() {
  const r = reflect(new THREE.PlaneGeometry(70, 60).translate(0, 10, 0), {
    name: 'Hidden',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }',
  });
  Object.assign(r.material, { colorWrite: false, depthWrite: false });
  r.renderOrder = -20;
  r.rotation.x = -Math.PI / 2;
  return r;
}

let soft;
const softMap = () => {
  if (soft) return soft;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 1], [0.25, 0.62], [0.55, 0.2], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  soft = new THREE.CanvasTexture(c);
  return soft;
};
/** Мягкое пятно света или облачко пара. */
export function glow(color, size, opacity = 0.5, add = true) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softMap(), color, opacity, transparent: true, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  s.scale.setScalar(size);
  return s;
}

/** Пылинки в воздухе: медленно плывут внутри коробки. */
export function motes({ n = 60, box = [9, 5, 5], at = [0, 2.5, 0], size = 0.05, color = '#ffffff', opacity = 0.7, fall = 0.05, add = false }) {
  const f = (i, k) => { const v = Math.sin(i * k) * 43758.5453; return v - Math.floor(v); };
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ map: softMap(), size, color, opacity, transparent: true, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  m.frustumCulled = false;
  m.position.set(...at);
  m.drift = (t) => {
    for (let i = 0; i < n; i++) {
      const y = f(i, 78.2) - (t * fall * (0.5 + f(i, 3.1))) / box[1];
      p[i * 3] = (f(i, 12.9) - 0.5) * box[0] + Math.sin(t * 0.4 + i) * 0.25;
      p[i * 3 + 1] = (y - Math.floor(y) - 0.5) * box[1];
      p[i * 3 + 2] = (f(i, 37.7) - 0.5) * box[2] + Math.cos(t * 0.3 + i * 2) * 0.25;
    }
    g.attributes.position.needsUpdate = true;
  };
  m.drift(0);
  return m;
}

/** Мыльный пузырь: прозрачная середина, радужный край и блик окна. */
export const soapFilm = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec3 vN, vP; void main(){ vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec3 vN, vP;
    void main(){
      vec3 n = normalize(vN), v = normalize(-vP);
      float rim = 1. - abs(dot(n, v));
      vec3 film = .62 + .38 * cos(6.2831 * (rim * 1.7 + n.y * .35 + vec3(0., .33, .67)));
      float spot = smoothstep(.965, .985, dot(n, normalize(vec3(-.5, .6, .75)))) + .5 * smoothstep(.985, .995, dot(n, normalize(vec3(.5, -.55, .7))));
      gl_FragColor = vec4(mix(film, vec3(1.), min(spot, 1.)), min(1., .07 + .85 * pow(rim, 2.2) + spot * .9));
      #include <colorspace_fragment>
    }`,
});

/** Столб света сверху вниз, тает к полу и к краям. top: до какой высоты (0..1) он виден целиком. */
export function beam(color, r0, r1, h, power = 0.3, top = 1) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 48, 1, true), new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: power }, top: { value: top } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vP; void main(){ vUv = uv; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 c; uniform float k, top; varying vec2 vUv; varying vec3 vN, vP; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vP))), 2.5); gl_FragColor = vec4(c, k * e * smoothstep(0., .75 * top, vUv.y) * (1. - smoothstep(top, top + .3, vUv.y))); }',
  }));
  return m;
}
