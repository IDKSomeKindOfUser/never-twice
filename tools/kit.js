// Общий набор для макетов: библиотеки, модели, чернильный контур.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import modelsUrl from '../mockups/shared/models-a-e.glb';
import naSluh from '../mockups/shared/na-sluh.jpg';
import prepka from '../mockups/shared/prepka.jpg';
import remotable from '../mockups/shared/remotable.jpg';

gsap.registerPlugin(ScrollTrigger);

/** Загружает модели. Возвращает { Hero, Cat, Pot, Spoon, Tomato, Laptop }, каждая в начале координат. */
async function loadModels() {
  const { scene } = await new GLTFLoader().loadAsync(modelsUrl);
  const out = {};
  for (const root of [...scene.children]) {
    root.removeFromParent();
    root.position.set(0, 0, 0);
    root.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    out[root.name] = root;
  }
  return out;
}

/** Добавляет контур: вывернутая копия сетки, раздутая по нормали. width в долях высоты экрана. */
function addOutline(root, { color = 0x111116, width = 0.006, skip = /Eye|Mouth|Whisker|Nose|Iris|Pupil|Rim|Glint|Soup|Screen|Keys/ } = {}) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { c: { value: new THREE.Color(color) }, w: { value: width } },
    vertexShader: `uniform float w; void main(){
      vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.);
      vec3 n = normalize(normalMatrix * normal);
      vec2 d = normalize((projectionMatrix * vec4(n,0.)).xy + 1e-5);
      d.x *= projectionMatrix[0][0] / projectionMatrix[1][1];
      p.xy += d * w * 2. * p.w; p.z += .0004 * p.w; gl_Position = p; }`,
    fragmentShader: `uniform vec3 c; void main(){ gl_FragColor = vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  });
  const meshes = [];
  root.traverse((o) => {
    if (o.isMesh && !skip.test(o.name)) meshes.push(o);
  });
  for (const m of meshes) {
    const line = new THREE.Mesh(m.geometry, material);
    line.name = `${m.name}Outline`;
    m.add(line);
  }
  return material;
}

window.KIT = { THREE, gsap, ScrollTrigger, Lenis, RoomEnvironment, RoundedBoxGeometry, loadModels, addOutline, shots: { prepka, remotable, naSluh } };
