// Звуки действий. До enable() ничего не создаёт и не скачивает.
// files: { id: [url, ...варианты] } или функция, которая их загрузит, context(): новый AudioContext, fetchData(url): Promise<ArrayBuffer>,
// loops: { id: длина повтора в секундах }, если у файла есть запас по краям; onDuck(level): во сколько раз приглушить музыку, 1 = как обычно.
const DUCK = 0.55, CUT = 0.05, GLIDE = 0.1, EDGE = 0.08;

// Громкость с плавными переходами. Текущее значение считаем сами: param.value во время перехода врёт в Firefox.
function fader(param, value, at) {
  let from = value, to = value, t0 = at, t1 = at;
  const now = (t) => t >= t1 ? to : t <= t0 ? from : from + (to - from) * (t - t0) / (t1 - t0);
  param.setValueAtTime(value, at);
  return (next, t, time) => {
    from = now(t); to = next; t0 = t; t1 = t + time;
    param.cancelScheduledValues(t);
    param.setValueAtTime(from, t);
    param.linearRampToValueAtTime(to, t1);
  };
}

export function makeSfx({ files, context, fetchData, random = Math.random, maxVoices = 12, loops: spans = {}, onDuck = () => {} }) {
  const buffers = {}, last = {}, voices = new Set(), loops = new Set();
  let ctx = null, loading = null, loaded = false, want = false, away = false, dead = false, ducked = false;

  const live = () => want && loaded && !dead;

  function duck() {
    const need = [...voices].some((v) => v.duck);
    if (need !== ducked) { ducked = need; onDuck(need ? DUCK : 1); }
  }

  async function load() {
    await Promise.all(Object.entries(typeof files === 'function' ? await files() : files).map(async ([id, urls]) => {
      const list = await Promise.all(urls.map(async (url) => {
        try { return await ctx.decodeAudioData(await fetchData(url)); } catch { return null; }
      }));
      buffers[id] = list.filter(Boolean);
    }));
    loaded = true;
  }

  function pick(id) {
    const all = Object.hasOwn(buffers, id) ? buffers[id] : [];
    const list = all.length > 1 ? all.filter((b) => b !== last[id]?.buffer) : all;
    return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  }

  function source(buffer, { gain, rate, pan = 0, loop = false, at }) {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer;
    src.loop = loop;
    src.playbackRate.value = rate;
    src.connect(g);
    let out = g;
    if (pan) { out = ctx.createStereoPanner(); out.pan.value = pan; g.connect(out); }
    out.connect(ctx.destination);
    return { src, fade: fader(g.gain, gain, at) };
  }

  function cut(v, at = ctx.currentTime, fade = CUT) {
    v.fade(0, at, fade);
    v.src.stop(at + fade);
  }

  function drop(v) {
    voices.delete(v);
    duck();
  }

  function hush() {
    for (const v of voices) cut(v);
    voices.clear();
    duck();
  }

  function play(id, { gain = 1, rate = 1, pan = 0, delay = 0, minGap = 0.04, duck: quiet = false } = {}) {
    if (!live() || away) return null;
    const at = ctx.currentTime + delay;
    if (last[id] && Math.abs(at - last[id].at) < minGap - 1e-6) return null;
    const buffer = pick(id);
    if (!buffer) return null;
    // Считаем только те звуки, что будут звучать в этот же момент: серию с задержками предел не режет.
    const same = [...voices].filter((v) => v.at <= at && v.end > at).sort((a, b) => a.at - b.at);
    for (const v of same.slice(0, Math.max(0, same.length - maxVoices + 1))) { cut(v, at); v.end = at; }
    const r = rate * (1 + (random() - 0.5) * 0.08);
    const v = source(buffer, { gain: gain * (1 + (random() - 0.5) * 0.2), rate: r, pan, at });
    v.at = at;
    v.end = at + buffer.duration / r;
    v.duck = quiet;
    v.src.onended = () => drop(v);
    v.src.start(at);
    voices.add(v);
    last[id] = { at, buffer };
    duck();
    return v;
  }

  function begin(l) {
    if (l.voice) return;
    const buffer = pick(l.id);
    if (!buffer) return;
    const at = ctx.currentTime;
    l.voice = source(buffer, { gain: 0, rate: l.rate, loop: true, at });
    l.voice.fade(l.gain, at, l.fade);
    const span = spans[l.id];
    if (span) { l.voice.src.loopStart = EDGE; l.voice.src.loopEnd = EDGE + span; l.voice.src.start(at, EDGE); } else l.voice.src.start(at);
  }

  function loop(id, { gain = 1, rate = 1, fade = 0.25 } = {}) {
    const l = { id, gain, rate, fade, voice: null };
    if (!dead) loops.add(l);
    if (live()) begin(l);
    return {
      set(nextGain = l.gain, nextRate = l.rate) {
        if (!loops.has(l)) return;
        if (l.voice && nextGain !== l.gain) l.voice.fade(nextGain, ctx.currentTime, GLIDE);
        if (l.voice && nextRate !== l.rate) l.voice.src.playbackRate.setTargetAtTime(nextRate, ctx.currentTime, GLIDE / 2);
        l.gain = nextGain;
        l.rate = nextRate;
      },
      stop(time = 0.25) {
        if (!loops.delete(l) || !l.voice) return;
        cut(l.voice, ctx.currentTime, time);
        l.voice = null;
      },
    };
  }

  async function enable() {
    if (dead) return;
    want = true;
    try {
      ctx ??= context();
      // Без жеста пользователя браузер держит resume() в ожидании, поэтому загрузка идёт рядом, а не после.
      const woke = away ? null : ctx.resume().catch(() => { want = false; });
      await (loading ??= load());
      if (woke && ctx.state !== 'running') await Promise.race([woke, new Promise((f) => setTimeout(f, 1000))]);
    } catch { want = false; }
    if (live()) loops.forEach(begin);
  }

  function disable() {
    want = false;
    if (!ctx || dead) return;
    hush();
    for (const l of loops) if (l.voice) { cut(l.voice); l.voice = null; }
    setTimeout(() => { if (!want && !dead) ctx.suspend().catch(() => {}); }, CUT * 1000 + 100);
  }

  function hidden(is) {
    away = is;
    if (!ctx || dead) return;
    if (is) ctx.suspend().catch(() => {});
    else if (want) ctx.resume().catch(() => {});
  }

  async function destroy() {
    if (dead) return;
    disable();
    dead = true;
    loops.clear();
    await ctx?.close().catch(() => {});
  }

  return { get on() { return want; }, enable, disable, play, loop, hush, hidden, destroy };
}
