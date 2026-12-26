// Геометрия поля для сайта: вместо чисел разности соседних, по столбцам. Размер тот же, а brotli на хостинге жмёт в полтора раза лучше.
// Обратимо байт в байт. Кодирует tools/game/site.mjs, разбирает board.js. Проверка: tools/game/check-delta.mjs.

/** n строк по k чисел. Вперёд: столбцы разностей подряд. Назад: снова строки. Переполнение типизированный массив заворачивает сам. */
function columns(v, k, back) {
  const src = v.slice(), n = v.length / k;
  for (let c = 0; c < k; c++) for (let i = 0, prev = 0; i < n; i++) {
    const row = i * k + c, col = c * n + i;
    if (back) { v[row] = src[col] + prev; prev = v[row]; } else { v[col] = src[row] - prev; prev = src[row]; }
  }
}
/** Треугольники: первая вершина от первой вершины прошлого, две другие от своей первой. */
function triangles(v, back) {
  for (let t = 0, prev = 0; t < v.length; t += 3) {
    const x = v[t], y = v[t + 1], z = v[t + 2];
    if (back) { v[t] = x + prev; prev = v[t]; v[t + 1] = y + prev; v[t + 2] = z + prev; } else { v[t] = x - prev; v[t + 1] = y - x; v[t + 2] = z - x; prev = x; }
  }
}
/** Файл поля: длина заголовка, JSON с местом каждого массива, сами массивы. back = разобрать обратно. */
export function delta(bytes, back = false) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  const at = (T, [off, count]) => new T(buf, base + off, count);
  for (const m of head.meshes) {
    columns(at(Uint16Array, m.pos), 3, back); columns(at(Uint8Array, m.nor), 3, back);
    if (m.uv) columns(at(Uint16Array, m.uv), 2, back);
    if (m.col) columns(at(Uint8Array, m.col), 3, back);
    triangles(at(m.wide ? Uint32Array : Uint16Array, m.idx), back);
  }
  return new Uint8Array(buf);
}
