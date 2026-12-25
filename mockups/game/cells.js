// Дорожка и острова поля, те же числа, что в .work/game/board.py. Меняет этот файл только ведущий.
import * as THREE from 'three';
const way = [[-12.6, 6.4], [-8, 6.9], [-3, 6.5], [2, 6.9], [7, 6.6], [11.4, 5.4], [12.5, 2.4], [9.6, 0.3], [4.8, 0.7], [0, 0.1], [-4.8, 0.6], [-9.6, 0.1], [-12.6, -2.1], [-12.2, -5], [-8.6, -6.3], [-3.6, -5.9], [1.2, -6.4], [6, -5.9], [9.4, -6.6]];
const line = [], at = (i) => way[Math.max(0, Math.min(way.length - 1, i))];
for (let i = 0; i < way.length - 1; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let j = 0; j < 40; j++) { const t = j / 40; line.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); } }
line.push(at(way.length - 1)); const S = [0]; for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
/** Точка дорожки на расстоянии s от начала: { x, z, dx, dz }. */
export function along(s) { s = Math.max(0, Math.min(S.at(-1), s)); let i = 1; while (i < S.length - 1 && S[i] < s) i++; const u = (s - S[i - 1]) / Math.max(1e-6, S[i] - S[i - 1]), a = line[i - 1], b = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }; }
export const COUNT = 28, STEP = S.at(-1) / COUNT, CELL_Y = 0.17, CELL_HALF = 1.05; // CELL_Y: верх клетки, цветные выше на 0.05
export const cells = Array.from({ length: COUNT }, (_, i) => { const p = along((i + 0.5) * STEP); return { i, pos: new THREE.Vector3(p.x, CELL_Y, p.z), dir: new THREE.Vector3(p.dx, 0, p.dz), island: null }; });
const near = (x, z) => cells.reduce((b, c) => (Math.hypot(c.pos.x - x, c.pos.z - z) < Math.hypot(b.pos.x - x, b.pos.z - z) ? c : b)).i;
export const islands = {
  prepka: { title: 'Prepka', color: '#cf2f17', x: -8.4, z: 3.6, rx: 4, rz: 1.75, cell: near(-8, 6.8) }, remotable: { title: 'Remotable', color: '#1f4fc9', x: 0, z: 3.7, rx: 3.9, rz: 1.75, cell: near(2, 6.9) }, nasluh: { title: 'Na sluh', color: '#f0b429', x: 7.8, z: 3.45, rx: 3, rz: 1.6, cell: near(12.4, 3) }, stack: { title: 'Stack', color: '#0b6b4a', x: 8.6, z: -2.9, rx: 3.9, rz: 1.8, cell: near(8, 0.4) },
  bishkek: { title: 'Bishkek', color: '#f2a48f', x: 0.4, z: -2.95, rx: 3.8, rz: 1.75, cell: near(-1.5, 0.2) }, night: { title: 'Night', color: '#262a5e', x: -7.6, z: -2.95, rx: 3.6, rz: 1.7, cell: near(-10.5, 0) }, chore: { title: 'Chore', color: '#a8492f', x: -3.6, z: -9.5, rx: 3.9, rz: 1.7, cell: near(-4, -6) }, finish: { title: 'Finish', color: '#cf2f17', x: 8.6, z: -9.8, rx: 3.6, rz: 1.6, cell: COUNT - 1 },
};
for (const [id, v] of Object.entries(islands)) cells[v.cell].island = id;
