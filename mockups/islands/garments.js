// Мягкие вещи для верёвки: ткань со складками вместо плоских вырезок.
import { T, pi, mat, felt, oak, brass, ivory, group, mesh, box, ball, disk, cord, sew, word } from './common.js';
import { seeded } from '../game/hero.js';

const cream = felt('#fff5d8'), navy = felt('#172946'), red = felt('#db462f');
const rope = mat('#dec395');

// Точка [x, y, 1] — угол, остальные точки соединяет плавная кривая.
function outline(points) {
  const first = points.findIndex(a => a[2]);
  const run = (list, loop) => list.length < 3 && !loop ? [list[0]] : new T.CatmullRomCurve3(
    list.map(([x, y]) => new T.Vector3(x, y, 0)), loop, 'centripetal')
    .getPoints(list.length * 9).slice(0, -1).map(a => [a.x, a.y]);
  if (first < 0) return run(points, true);
  const turn = [...points.slice(first), ...points.slice(0, first + 1)], out = [];
  let from = 0;
  for (let i = 1; i < turn.length; i++) if (turn[i][2]) {
    out.push(...run(turn.slice(from, i + 1), false));
    from = i;
  }
  return out.map(([x, y]) => [x, y]);
}
const mirror = points => points.map(([x, y, c]) => [-x, y, c]).reverse();
const both = half => [...half, ...mirror(half)];

// Ближайшая точка контура и расстояние до него: внутри плюс, снаружи минус.
function nearest(loop, x, y) {
  let best = Infinity, px = x, py = y, inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [ax, ay] = loop[j], [bx, by] = loop[i], dx = bx - ax, dy = by - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const qx = ax + dx * t, qy = ay + dy * t, d = (x - qx) ** 2 + (y - qy) ** 2;
    if (d < best) [best, px, py] = [d, qx, qy];
    if ((ay > y) !== (by > y) && x < dx * (y - ay) / dy + ax) inside = !inside;
  }
  return [Math.sqrt(best) * (inside ? 1 : -1), px, py];
}

/** Кусок ткани. over — ткань, поверх которой он нашит: повторяет её складки и край. */
function cloth(parent, m, points, { puff = 0.07, r = 0.11, fold = () => 0, step = 0.032, z = 0, over } = {}) {
  const loop = outline(points);
  const near = (x, y) => {
    const own = nearest(loop, x, y);
    if (!over) return own;
    const base = over.near(x, y);
    return base[0] < own[0] ? base : own;
  };
  const round = d => Math.sqrt(1 - (1 - Math.min(1, Math.max(0, d) / r)) ** 2);
  const under = over ? (x, y) => over.surf(x, y) + fold(x, y) : fold;
  const surf = (x, y) => under(x, y) + puff * round(near(x, y)[0]) + z;
  const xs = loop.map(a => a[0]), ys = loop.map(a => a[1]);
  const left = Math.min(...xs) - step, low = Math.min(...ys) - step;
  const cols = Math.ceil((Math.max(...xs) + step - left) / step) + 1;
  const rows = Math.ceil((Math.max(...ys) + step - low) / step) + 1;
  const grid = [], pos = [], uv = [], index = [], front = [], back = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) grid.push(near(left + i * step, low + j * step));
  const add = (x, y, h) => { pos.push(x, y, h); uv.push(x * 0.6, y * 0.6); return pos.length / 3 - 1; };
  const vertex = n => {
    if (front[n] !== undefined) return;
    const [d, qx, qy] = grid[n], x = d > 0 ? left + n % cols * step : qx, y = d > 0 ? low + Math.floor(n / cols) * step : qy;
    const h = under(x, y) + z, up = d > 0 ? puff * round(d) : 0;
    front[n] = add(x, y, h + up);
    back[n] = d > 0 ? add(x, y, h - up * (over ? 0 : 1)) : front[n];
  };
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    for (const tri of [[a, b, d], [a, d, c]]) {
      if (!tri.some(n => grid[n][0] > 0)) continue;
      tri.forEach(vertex);
      index.push(...tri.map(n => front[n]), ...tri.map(n => back[n]).reverse());
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  mesh(parent, geo, m);
  return { near, surf };
}
const onto = (piece, points, lift = 0.008) => points.map(([x, y]) => [x, y, piece.surf(x, y) + lift]);
function curve(points, n = 24) {
  return new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, y, 0))).getPoints(n).map(a => [a.x, a.y]);
}
const seam = (g, piece, points, m = ivory, r = 0.0105) => sew(g, m, onto(piece, curve(points)), r, 0.085);
// Надпись ложится на складки: каждая точка букв поднимается вместе с тканью.
function label(g, piece, text, m, x, y, width, height = 0.4) {
  const w = word(g, text, m, x, y, 0, width, height);
  w.traverse(o => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + piece.surf(x + p.getX(i), y + p.getY(i)) + 0.004);
    p.needsUpdate = true;
  });
}
// Складки расходятся от прищепок и растут к подолу.
const drape = (pins, length, power = 0.03, phase = 0) => (x, y) => {
  const t = Math.min(1, Math.max(0, -y / length));
  let z = power * t * Math.sin(x * 7.3 + phase + y * 0.6) + power * 0.5 * t * Math.sin(x * 13 - y + phase * 2);
  for (const p of pins) z += 0.05 * Math.exp(-(((x - p) / (0.07 + t * 0.32)) ** 2)) * Math.exp(-t * 4.5);
  return z;
};
const knit = (gap, size) => x => size * Math.abs(Math.cos(x * pi / gap));

function peg(g, x, y = 0) {
  const clip = group(g, x, 0.06 + y, 0.09);
  clip.rotation.z = x * 0.12;
  for (const s of [-1, 1]) box(clip, oak, 0, 0, s * 0.085, 0.102, 0.395, 0.074, 0.018).rotation.x = s * 0.12;
  disk(clip, brass, 0, -0.02, 0.13, 0.038, 0.018);
}
// Рукав висит от плеча, шов виден на стыке с телом.
function sleeve(g, m, s, points, cuff, phase) {
  const side = s < 0 ? points : mirror(points);
  const piece = cloth(g, m, side, { z: -0.035, puff: 0.09, r: 0.15,
    fold: (x, y) => 0.022 * Math.sin(y * 9 + x * 5 * s + phase) * Math.min(1, -y * 1.4) });
  if (cuff) cloth(g, m, s < 0 ? cuff : mirror(cuff), { z: 0.005, puff: 0.1, r: 0.07, step: 0.018, fold: knit(0.055, 0.018) });
  return piece;
}

const make = {
  React(g, m) {
    const pins = [-0.47, 0.47];
    for (const s of [-1, 1]) {
      const arm = sleeve(g, m, s, [[-0.42, -0.06, 1], [-0.62, -0.09], [-0.79, -0.27], [-0.95, -0.56, 1],
        [-0.8, -0.66], [-0.62, -0.72, 1], [-0.5, -0.5]], null, s);
      seam(g, arm, [[s * 0.895, -0.53], [s * 0.77, -0.605], [s * 0.645, -0.65]]);
    }
    cloth(g, felt('#a92f1f'), both([[-0.27, 0.0, 1], [-0.24, -0.2], [-0.1, -0.3]]), { z: -0.05, puff: 0.02 });
    const body = cloth(g, m, [...both([[-0.26, 0.015, 1], [-0.45, -0.03], [-0.64, -0.11, 1], [-0.6, -0.36], [-0.62, -0.68],
      [-0.63, -1.2], [-0.67, -1.6, 1], [-0.34, -1.66]]), [0.17, -0.17], [0, -0.23], [-0.17, -0.17]],
    { fold: drape(pins, 1.65, 0.034, 0.6) });
    cord(g, cream, onto(body, curve([[-0.265, 0], [-0.18, -0.175], [0, -0.24], [0.18, -0.175], [0.265, 0]]), 0.015), 0.036);
    seam(g, body, [[-0.63, -1.53], [0, -1.58], [0.63, -1.53]]);
    label(g, body, 'React', cream, 0, -0.78, 1.04);
    return pins;
  },
  TypeScript(g, m) {
    const pins = [-0.6, 0.6];
    for (const s of [-1, 1]) sleeve(g, m, s, [[-0.5, -0.06, 1], [-0.75, -0.1], [-0.93, -0.32], [-1.03, -0.8],
      [-1.09, -1.3, 1], [-0.96, -1.35], [-0.83, -1.33, 1], [-0.8, -0.95], [-0.72, -0.6]],
    [[-1.085, -1.27, 1], [-1.09, -1.47], [-1.07, -1.53, 1], [-0.86, -1.555, 1], [-0.835, -1.49], [-0.84, -1.3, 1]], s * 2);
    cloth(g, felt('#1a4274'), both([[-0.29, 0.0, 1], [-0.26, -0.2], [-0.1, -0.3]]), { z: -0.05, puff: 0.02 });
    const body = cloth(g, m, [...both([[-0.28, 0.015, 1], [-0.52, -0.03], [-0.77, -0.12, 1], [-0.73, -0.4], [-0.75, -0.8],
      [-0.77, -1.2], [-0.74, -1.5, 1]]), [0.18, -0.15], [0, -0.21], [-0.18, -0.15]],
    { puff: 0.09, r: 0.15, fold: drape(pins, 1.6, 0.036, 2) });
    cloth(g, m, both([[-0.755, -1.45, 1], [-0.74, -1.58], [-0.71, -1.65, 1]]), { puff: 0.1, r: 0.07, step: 0.018,
      fold: (x, y) => drape(pins, 1.6, 0.036, 2)(x, y) + knit(0.058, 0.02)(x) });
    cord(g, m, onto(body, curve([[-0.29, 0], [-0.19, -0.155], [0, -0.22], [0.19, -0.155], [0.29, 0]]), 0.012), 0.05);
    label(g, body, 'TypeScript', cream, 0, -0.76, 1.3);
    return pins;
  },
  'Next.js'(g, m) {
    const pins = [-0.5, 0.5], inner = felt('#0d1830'), rim = felt('#22385f');
    cloth(g, m, both([[-0.4, -0.1, 1], [-0.45, 0.12], [-0.34, 0.36], [-0.12, 0.47]]), { z: -0.13, puff: 0.13, r: 0.26 });
    cloth(g, inner, both([[-0.06, -0.4, 1], [-0.27, -0.14], [-0.31, 0.08], [-0.22, 0.26], [-0.07, 0.33]]), { z: 0.005, puff: 0.012 });
    for (const s of [-1, 1]) sleeve(g, m, s, [[-0.4, -0.06, 1], [-0.62, -0.11], [-0.77, -0.32], [-0.84, -0.8],
      [-0.89, -1.27, 1], [-0.77, -1.32], [-0.64, -1.3, 1], [-0.62, -0.95], [-0.58, -0.6]],
    [[-0.885, -1.24, 1], [-0.89, -1.42], [-0.87, -1.48, 1], [-0.67, -1.5, 1], [-0.645, -1.44], [-0.645, -1.27, 1]], s * 3);
    const fold = drape(pins, 1.65, 0.03, 4);
    const body = cloth(g, m, [...both([[-0.3, 0.0, 1], [-0.45, -0.04], [-0.63, -0.12, 1], [-0.59, -0.4], [-0.61, -0.8],
      [-0.63, -1.2], [-0.6, -1.5, 1]]), [0.17, -0.18], [0, -0.3], [-0.17, -0.18]], { puff: 0.09, r: 0.15, fold });
    cloth(g, m, both([[-0.615, -1.45, 1], [-0.6, -1.59], [-0.57, -1.65, 1]]), { puff: 0.1, r: 0.07, step: 0.018,
      fold: (x, y) => fold(x, y) + knit(0.058, 0.02)(x) });
    cord(g, rim, [[-0.02, -0.29, 0.13], [-0.2, -0.15, 0.13], [-0.32, 0.06, 0.08], [-0.24, 0.27, 0.05], [0, 0.36, 0.04],
      [0.24, 0.27, 0.05], [0.32, 0.06, 0.08], [0.2, -0.15, 0.13], [0.02, -0.29, 0.13]], 0.045);
    for (const s of [-1, 1]) {
      const end = [s * 0.17, -0.56 - s * 0.03];
      cord(g, cream, onto(body, curve([[s * 0.09, -0.27], [s * 0.14, -0.4], end], 10), 0.014), 0.017);
      ball(g, brass, end[0], end[1] - 0.03, body.surf(...end) + 0.015, 0.023, 0.045, 0.023);
    }
    const pocket = cloth(g, m, both([[-0.27, -1.08, 1], [-0.44, -1.38, 1], [-0.43, -1.45, 1]]), { over: body, puff: 0.035, r: 0.05 });
    for (const s of [-1, 1]) seam(g, pocket, [[s * 0.25, -1.12], [s * 0.33, -1.25], [s * 0.405, -1.38]], rope);
    label(g, body, 'Next.js', cream, 0, -0.84, 0.98);
    return pins;
  },
  PostgreSQL(g, m) {
    const pins = [-0.62, 0.62], fold = drape(pins, 2, 0.035, 1), light = felt('#8fbcd6'), thread = mat('#eeb457');
    cloth(g, felt('#1f4f70'), both([[-0.78, 0.02, 1], [-0.76, -0.12, 1]]), { z: -0.07, puff: 0.03 });
    // Штанины отдельными кусками: между ними живая щель, у паха мягкий заход.
    const legs = [-1, 1].map(s => {
      const half = [[-0.02, -0.12, 1], [-0.8, -0.1, 1], [-0.91, -0.5], [-0.96, -1.0], [-0.99, -1.84, 1], [-0.6, -1.88],
        [-0.17, -1.85, 1], [-0.1, -1.35], [0.015, -0.93, 1]];
      const leg = cloth(g, m, s < 0 ? half : mirror(half), { puff: 0.1, r: 0.2, z: s * 0.006, fold });
      const cuff = [[-1.02, -1.7, 1], [-0.6, -1.735], [-0.12, -1.71, 1], [-0.13, -1.91, 1], [-0.6, -1.94], [-1.035, -1.9, 1]];
      cloth(g, light, s < 0 ? cuff : mirror(cuff), { puff: 0.135, r: 0.06, z: 0.012, fold });
      return leg;
    });
    const hips = { near: (x, y) => legs[x < 0 ? 0 : 1].near(x, y),
      surf: (x, y) => fold(x, y) + 0.1 };
    const band = cloth(g, m, both([[-0.8, 0.02, 1], [-0.825, -0.17, 1], [-0.4, -0.195]]), { puff: 0.125, r: 0.05, fold });
    for (const y of [-0.025, -0.145]) seam(g, band, [[-0.77, y], [0, y - 0.015], [0.77, y]], thread, 0.008);
    for (const s of [-1, 1]) {
      seam(g, hips, [[s * 0.42, -0.21], [s * 0.52, -0.4], [s * 0.84, -0.46]], thread);
      box(g, m, s * 0.4, -0.085, band.surf(s * 0.4, -0.085) + 0.012, 0.07, 0.25, 0.04, 0.015);
      ball(g, brass, s * 0.8, -0.43, hips.surf(s * 0.8, -0.43) + 0.005, 0.022, 0.022, 0.014);
    }
    seam(g, hips, [[0.13, -0.22], [0.13, -0.42], [0.02, -0.52]], thread);
    disk(g, brass, 0, -0.085, band.surf(0, -0.085) + 0.012, 0.062, 0.035);
    label(g, hips, 'PostgreSQL', cream, 0, -0.71, 1.62);
    return pins;
  },
  Docker(g, m) {
    // Пара носков: второй выглядывает из-за первого.
    const leg = [[-0.36, 0, 1], [-0.37, -0.5], [-0.38, -0.95], [-0.42, -1.16], [-0.62, -1.31], [-0.83, -1.44], [-0.95, -1.62],
      [-0.9, -1.8], [-0.72, -1.88], [-0.4, -1.83], [-0.05, -1.75], [0.27, -1.68], [0.47, -1.52], [0.53, -1.27], [0.5, -0.95],
      [0.51, -0.5], [0.51, 0, 1]];
    const sock = (p, front) => {
      const body = cloth(p, m, leg, { puff: 0.13, r: 0.26, step: 0.026, fold: (x, y) =>
        0.018 * Math.sin(y * 11 + x * 3) * Math.exp(-(((y + 1.12) / 0.34) ** 2)) + 0.012 * Math.sin(x * 9 + y * 2) });
      const patch = (color, points) => cloth(p, color, points, { over: body, puff: 0.022, r: 0.03, step: 0.02 });
      const toe = patch(red, [[-0.62, -1.2, 1], [-1.2, -1.2, 1], [-1.2, -2.1, 1], [-0.52, -2.1, 1], [-0.6, -1.85], [-0.7, -1.6], [-0.7, -1.4]]);
      const heel = patch(red, [[0.7, -1.02, 1], [0.42, -1.1], [0.2, -1.34], [0.08, -1.6], [0.06, -2, 1], [0.7, -2, 1]]);
      for (const y of [-0.41, -0.53]) patch(y < -0.5 ? cream : red, [[-0.6, y, 1], [0.7, y, 1], [0.7, y - 0.075, 1], [-0.6, y - 0.075, 1]]);
      cloth(p, cream, [[-0.395, 0.03, 1], [-0.405, -0.3, 1], [0.08, -0.325], [0.55, -0.3, 1], [0.54, 0.03, 1]],
        { puff: 0.15, r: 0.09, step: 0.016, fold: knit(0.062, 0.026) });
      if (!front) return;
      seam(p, toe, [[-0.655, -1.39], [-0.655, -1.6], [-0.56, -1.82]], navy);
      seam(p, heel, [[0.42, -1.16], [0.25, -1.36], [0.14, -1.62]], navy);
      label(p, body, 'Docker', navy, 0.07, -0.79, 0.8);
    };
    const rear = group(g, 0.1, 0, -0.2);
    rear.rotation.z = 0.07;
    sock(rear, false);
    sock(g, true);
    return [-0.13, 0.31];
  },
  Supabase(g, m) {
    const pins = [-0.45, 0.45], fold = drape(pins, 1.3, 0.036, 3);
    const legs = [-1, 1].map(s => {
      const half = [[-0.02, -0.12, 1], [-0.68, -0.1, 1], [-0.79, -0.45], [-0.88, -0.85], [-0.95, -1.17, 1], [-0.55, -1.27],
        [-0.13, -1.25, 1], [-0.07, -1.05], [0.015, -0.86, 1]];
      const leg = cloth(g, m, s < 0 ? half : mirror(half), { puff: 0.1, r: 0.18, z: s * 0.006, fold });
      const trim = [[-1.1, -1.075, 1], [-0.55, -1.165], [-0.0, -1.15, 1], [0, -1.4, 1], [-1.1, -1.4, 1]];
      cloth(g, cream, s < 0 ? trim : mirror(trim), { over: leg, puff: 0.02, r: 0.03, step: 0.02 });
      const side = [[-0.6, 0, 1], [-0.72, -0.45], [-0.82, -0.85], [-0.88, -1.13, 1], [-1.2, -1.1, 1], [-1.2, 0, 1]];
      cloth(g, cream, s < 0 ? side : mirror(side), { over: leg, puff: 0.018, r: 0.03, step: 0.02 });
      return leg;
    });
    const hips = { near: (x, y) => legs[x < 0 ? 0 : 1].near(x, y), surf: (x, y) => fold(x, y) + 0.1 };
    const band = cloth(g, m, both([[-0.67, 0.03, 1], [-0.7, -0.19, 1], [-0.35, -0.215]]), { puff: 0.13, r: 0.08, step: 0.018,
      fold: (x, y) => fold(x, y) + knit(0.075, 0.024)(x) });
    for (const s of [-1, 1]) {
      const end = [s * 0.13, -0.42 + s * 0.03];
      cord(g, cream, onto(band, [[s * 0.03, -0.1]], 0.02).concat(onto(hips, [[s * 0.1, -0.26], end], 0.03)), 0.017);
      ball(g, cream, ...onto(hips, [end], 0.03)[0], 0.03);
    }
    label(g, hips, 'Supabase', navy, 0, -0.64, 1.26);
    return pins;
  },
  Python(g, m) {
    // Шарф перекинут через верёвку: передний конец короче заднего.
    const stripe = felt('#245998'), end = (p, width, length, phase) => {
      const a = width / 2, wave = (x, y) => 0.035 * Math.sin(x * 5 + phase) * Math.min(1, -y) + knit(0.085, 0.02)(x);
      const panel = cloth(p, m, [[-a, 0.05, 1], [-a - 0.02, -length * 0.5], [-a + 0.01, -length, 1], [0, -length - 0.02],
        [a - 0.01, -length, 1], [a + 0.02, -length * 0.5], [a, 0.05, 1]], { puff: 0.1, r: 0.12, step: 0.021, fold: wave });
      for (const y of [length - 0.36, length - 0.2]) cloth(p, stripe, [[-1, -y, 1], [1, -y, 1], [1, -y - 0.09, 1], [-1, -y - 0.09, 1]],
        { over: panel, puff: 0.014, r: 0.02, step: 0.021 });
      for (let i = 0; i < 11; i++) {
        const x = (i / 10 - 0.5) * (width - 0.1), sway = 0.03 * Math.sin(i * 2.4 + phase);
        cord(p, i % 2 ? rope : m, [[x, -length + 0.03, 0.03], [x + sway * 0.4, -length - 0.1, 0.05], [x + sway, -length - 0.23, 0.02]], 0.024);
      }
    };
    const rear = group(g, 0.17, 0, -0.17);
    rear.rotation.z = 0.06;
    end(rear, 1.3, 1.36, 2);
    end(g, 1.34, 1.02, 0);
    label(g, { surf: (x, y) => 0.13 + 0.035 * Math.sin(x * 5) * Math.min(1, -y) }, 'Python', navy, 0, -0.38, 1.12);
    return [-0.42, 0.42];
  },
  'Node.js'(g, m) {
    cloth(g, m, both([[-0.79, -1.3, 1], [-0.78, -0.95], [-0.64, -0.58], [-0.36, -0.33], [-0.1, -0.25]]), { puff: 0.24, r: 0.55, step: 0.024,
      fold: (x, y) => 0.036 * Math.abs(Math.cos(x / Math.sqrt(Math.max(0.03, 1 - ((y + 1.2) / 1.05) ** 2)) * 13)) });
    const cuff = cloth(g, m, both([[-0.83, -1.12, 1], [-0.86, -1.36], [-0.82, -1.64, 1], [-0.4, -1.7]]), { puff: 0.3, r: 0.16, step: 0.02,
      fold: knit(0.082, 0.024) });
    const base = { surf: (x, y) => cuff.surf(x, y) - knit(0.082, 0.024)(x) + 0.026 };
    label(g, base, 'Node.js', cream, 0, -1.4, 1.3);
    // Помпон из отдельных ниток.
    const tuft = new T.InstancedMesh(new T.CapsuleGeometry(0.02, 0.12, 2, 5), cream, 420), o = new T.Object3D(), rnd = seeded(9);
    for (let i = 0; i < 420; i++) {
      const y = 1 - 2 * (i + 0.5) / 420, a = i * 2.39996, q = Math.sqrt(1 - y * y);
      const d = new T.Vector3(q * Math.cos(a), y, q * Math.sin(a)), l = 0.145 + rnd() * 0.035;
      o.position.copy(d).multiplyScalar(l).add(new T.Vector3(0, -0.13, 0.04));
      o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.add(new T.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.7)).normalize());
      o.updateMatrix();
      tuft.setMatrixAt(i, o.matrix);
    }
    tuft.castShadow = tuft.receiveShadow = true;
    g.add(tuft);
    ball(g, cream, 0, -0.13, 0.04, 0.15);
    return [0];
  },
};
const widths = { React: 1.802, TypeScript: 2.328, 'Next.js': 1.859, PostgreSQL: 2.2, Docker: 1.442, Supabase: 1.948, Python: 1.742, 'Node.js': 1.738 };

export function garment(parent, name, m, x, y, w, tilt) {
  const g = group(parent, x, y, 0.23);
  g.rotation.z = tilt;
  g.scale.setScalar(Math.min(1.2, w / widths[name]));
  for (const at of make[name](g, m)) peg(g, at);
}
