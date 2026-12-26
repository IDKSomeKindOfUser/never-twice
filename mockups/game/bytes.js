// Двоичный файл: в сборке для диска это уже готовые байты, на сайте адрес, который надо скачать.
export const bytes = async (x) => {
  if (typeof x !== 'string') return x;
  const r = await fetch(x); if (!r.ok) throw new Error(`${x}: ответ ${r.status}`); return new Uint8Array(await r.arrayBuffer());
};
