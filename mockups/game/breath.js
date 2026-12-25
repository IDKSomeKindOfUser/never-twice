// Дыхание: долгая подготовка идёт кусками, между кусками браузер рисует кадр.
// pace.budget — сколько миллисекунд подряд можно занимать. Infinity: без остановок, как при загрузке.
export const pace = { budget: Infinity };
let from = 0;
/** Ждёт кадр и продолжает сразу после его отрисовки. В скрытой вкладке кадров нет, там продолжает таймер. */
const frame = () => new Promise((go) => {
  const end = () => { if (!go) return; clearTimeout(timer); port1.close(); from = performance.now(); go(); go = null; };
  const { port1, port2 } = new MessageChannel(); port1.onmessage = end;
  const timer = setTimeout(end, 120); requestAnimationFrame(() => port2.postMessage(0));
});
/** Место, где подготовку можно прервать: `await breath()`. Пока время куска не вышло, ничего не ждёт. */
export const breath = () => (performance.now() - from < pace.budget ? undefined : frame());
