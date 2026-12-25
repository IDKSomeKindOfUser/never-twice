// Общая механика вариантов d и e: сцена, прокрутка, позы героев. Внешний вид задаёт каждая страница.
(() => {
  const { THREE } = KIT;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ease = (t) => t * t * (3 - 2 * t);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const range = (x, a, b) => ease(clamp((x - a) / (b - a)));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pointer = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  });

  // Прокрутка в экранах -> шаг истории: 0 спина, 1 лицо, 2 Prepka, 3 ночь.
  const KEYS = [[0, 0], [0.9, 1], [1.5, 1], [2.5, 2], [3.6, 2], [4.6, 3]];
  function storyAt(screens) {
    for (let i = 1; i < KEYS.length; i++) {
      const [a, sa] = KEYS[i - 1];
      const [b, sb] = KEYS[i];
      if (screens <= b) return sa + (sb - sa) * ease(clamp((screens - a) / (b - a)));
    }
    return 3;
  }

  function pose(hero, o = {}) {
    const g = (n) => hero.getObjectByName(n);
    for (const side of ['L', 'R']) {
      const a = o[side];
      const arm = g(`HeroArm${side}`);
      arm.visible = !!a;
      if (!a) continue;
      arm.rotation.set(...a[0]);
      g(`HeroFore${side}`).rotation.set(...a[1]);
    }
    return hero;
  }

  /** Ставит ложку: черпак в точке bowl, ручка идёт через ладонь. */
  const up = V(0, 1, 0);
  const hand = V(0, 0, 0);
  function holdSpoon(spoon, hero, side, bowl) {
    hero.updateWorldMatrix(true, true);
    hero.getObjectByName(`HeroFore${side}`).localToWorld(hand.set(0, -0.4, 0));
    spoon.position.copy(bowl);
    spoon.quaternion.setFromUnitVectors(up, hand.clone().sub(bowl).normalize());
  }

  function codeTexture(colors) {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 400;
    const x = c.getContext('2d');
    x.fillStyle = colors[0];
    x.fillRect(0, 0, 640, 400);
    const rows = [[0, 90, 150], [1, 60, 200, 80], [2, 140, 90], [2, 70, 180, 60], [2, 200], [1, 50], [0, 30], [0, 110, 120], [1, 160, 90, 110], [1, 80, 60]];
    rows.forEach(([indent, ...w], r) => {
      let px = 40 + indent * 38;
      w.forEach((n, i) => {
        x.fillStyle = colors[1 + ((r + i) % (colors.length - 1))];
        x.beginPath();
        x.roundRect(px, 34 + r * 34, n, 13, 6);
        x.fill();
        px += n + 16;
      });
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function lightScreen(laptop, colors, size = [1.18, 0.71]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ map: codeTexture(colors), toneMapped: false }));
    m.position.set(0, 0.43, 0.031);
    m.name = 'ScreenCode';
    laptop.getObjectByName('LaptopLid').add(m);
  }

  function start({ canvas, setup }) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      document.documentElement.classList.add('no-3d');
      return;
    }
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NoToneMapping;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 80);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new KIT.RoomEnvironment(), 0.04).texture;

    let phone = false;
    const resize = () => {
      phone = innerWidth < 760;
      renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
      renderer.setSize(innerWidth, innerHeight, false);
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    };
    addEventListener('resize', resize);
    resize();

    KIT.loadModels().then((models) => {
      const { views, tick } = setup({ scene, camera, renderer, models });
      const pins = document.querySelectorAll('section:not(:last-of-type) > .pin');
      let s = null;
      const pos = V(0, 0, 0);
      const target = V(0, 0, 0);
      const frame = (ms) => {
        const goal = storyAt(scrollY / innerHeight);
        s = s === null || still ? (still ? Math.max(1, Math.round(goal)) : goal) : s + (goal - s) * 0.12;
        const i = Math.min(2, Math.floor(s));
        const t = s - i;
        const list = views[phone ? 'phone' : 'wide'];
        const [a, b] = [list[i], list[i + 1]];
        pos.lerpVectors(a.pos, b.pos, t);
        target.lerpVectors(a.at, b.at, t);
        camera.position.copy(pos);
        if (!still) {
          camera.position.x += pointer.x * 0.12;
          camera.position.y -= pointer.y * 0.06;
        }
        camera.lookAt(target);
        const sx = a.shift[0] + (b.shift[0] - a.shift[0]) * t;
        const sy = a.shift[1] + (b.shift[1] - a.shift[1]) * t;
        camera.setViewOffset(innerWidth, innerHeight, -sx * innerWidth, -sy * innerHeight, innerWidth, innerHeight);
        tick({ s, time: still ? 0 : ms / 1000, pointer: still ? { x: 0, y: 0 } : pointer, phone });
        // Уходящий текст гаснет, чтобы не ехать поверх героя.
        for (const p of pins) p.style.opacity = clamp((p.parentElement.getBoundingClientRect().bottom / innerHeight - 0.62) / 0.3);
        renderer.render(scene, camera);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      document.documentElement.classList.add('ready');
    });
  }

  function blink(hero, time) {
    const t = time % 4.2;
    const k = t < 0.16 ? Math.abs(t / 0.08 - 1) : 1;
    for (const n of ['HeroEyeL', 'HeroEyeR']) hero.getObjectByName(n).scale.y = Math.max(0.08, k);
  }

  window.STAGE = { V, ease, clamp, range, pose, holdSpoon, lightScreen, blink, start };
})();
