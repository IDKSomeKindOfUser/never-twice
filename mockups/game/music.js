// Музыка Never Twice: спокойный джаз на поле по очереди и свой трек у каждого острова.
// До первого нажатия ничего не создаётся и не загружается. Только HTMLAudioElement, без fetch и AudioContext,
// поэтому работает и с file://. Кроссфейд 1,8 с равной мощности: уходящий голос cos, приходящий sin.
const FADE = 1.8;
const STORE_KEY = 'nt-music';

export const TRACKS = {
  'cool-vibes': { file: 'cool-vibes.mp3', title: 'Cool Vibes', author: 'Kevin MacLeod', url: 'https://incompetech.com/music/royalty-free/' },
  'lobby-time': { file: 'lobby-time.mp3', title: 'Lobby Time', author: 'Kevin MacLeod', url: 'https://incompetech.com/music/royalty-free/' },
  'bossa-antigua': { file: 'bossa-antigua.mp3', title: 'Bossa Antigua', author: 'Kevin MacLeod', url: 'https://incompetech.com/music/royalty-free/' },
  'relaxing-lounge-jazz': { file: 'relaxing-lounge-jazz.mp3', title: 'Relaxing Lounge Jazz', author: 'AurosonMusic', url: 'https://freemusicarchive.org/music/aurosonmusic/single/relaxing-lounge-jazz-background-music/' },
  'ocean': { file: 'ocean.mp3', title: 'Ocean', author: 'Lucien Kemper', url: 'https://freemusicarchive.org/music/lucien-kemper/single/ocean-1/' },
  'fragile': { file: 'fragile.mp3', title: 'Fragile', author: 'Lucien Kemper', url: 'https://freemusicarchive.org/music/lucien-kemper/single/fragile-1/' },
  'soft-stillness': { file: 'soft-stillness.mp3', title: 'Soft Stillness', author: 'Matthew C. Wright', url: 'https://freemusicarchive.org/music/matthew-c-wright/soothing-piano-deep-winter/relaxing-royalty-free-piano-soft-stillness/' },
  'in-the-forest': { file: 'in-the-forest.mp3', title: 'In The Forest', author: 'Cael Forrest', url: 'https://freemusicarchive.org/music/cael-forrest/in-the-forrest/in-the-forest/' },
};

// Спокойный джаз поля: от медленного трио к более заметному ритму.
export const BOARD_JAZZ = ['cool-vibes', 'lobby-time', 'bossa-antigua', 'relaxing-lounge-jazz', 'ocean', 'fragile'];

// Настроение с страницы listen: у каждого острова свой трек, он зациклен.
const ISLAND_TRACK = {
  prepka: 'lobby-time',          // вибрафон и пианино, бодрее — готовка на неделю
  remotable: 'ocean',            // электропианино, гитара, барабаны — простор и поиск
  nasluh: 'relaxing-lounge-jazz', // саксофон, контрабас, пианино — слушать
  stack: 'fragile',              // джазовое пианино, ритм заметнее — ровная работа
  night: 'soft-stillness',       // тихое — ночь и баги
  bishkek: 'in-the-forest',      // гитара и фолк — дом
  chore: 'bossa-antigua',        // лёгкая босса — домашние дела
  finish: 'cool-vibes',          // первый трек поля — круг замкнулся
};

function normScene(name) {
  const k = String(name ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (k === 'na-sluh' || k === 'nasluh') return 'nasluh';
  return ISLAND_TRACK[k] ? k : 'board';
}

export function makeMusic({ base = 'music/' } = {}) {
  if (!base.endsWith('/')) base += '/';
  const read = () => { try { return localStorage.getItem(STORE_KEY); } catch { return null; } };
  const write = (v) => { try { localStorage.setItem(STORE_KEY, v); } catch { /* хранилище недоступно: играем без него */ } };
  let pref = read(); // по умолчанию звук включён, но играть браузер даёт только после нажатия
  if (pref !== 'off') pref = 'on';
  let on = false;
  let sceneName = 'board';
  let voices = null;
  let active = null, leaving = null, fade = null;
  let boardIdx = 0, context = null, failures = 0, hiddenPaused = false;

  function hardStop(v) {
    if (!v) return;
    try { v.el.pause(); v.el.currentTime = 0; } catch { /* ещё не загружен */ }
    v.el.volume = 0;
    v.track = null;
  }

  function makeVoice() {
    const el = new Audio();
    el.preload = 'auto';
    el.volume = 0;
    const v = { el, track: null };
    el.addEventListener('ended', () => { if (v === active && !el.loop) nextTrack(); });
    el.addEventListener('error', () => { if (v === active && on) skipFailed(v); });
    el.addEventListener('playing', () => { failures = 0; });
    return v;
  }

  function ensure() {
    if (!voices) voices = [makeVoice(), makeVoice()];
  }

  function stopFade() {
    if (!fade) return;
    if (fade.raf) cancelAnimationFrame(fade.raf);
    fade = null;
  }

  function finishFade() {
    if (!fade) return;
    const { from, to, raf } = fade;
    if (raf) cancelAnimationFrame(raf);
    fade = null;
    to.el.volume = 1;
    if (from && from !== to) {
      from.el.pause();
      try { from.el.currentTime = 0; } catch { /* пусто */ }
      from.el.volume = 0;
      if (leaving === from) leaving = null;
    }
  }

  function startFade(from, to, dur) {
    const t0 = performance.now();
    fade = { from, to, t0, dur, raf: 0 };
    const step = () => {
      if (!fade) return;
      const p = Math.min(1, (performance.now() - t0) / (dur * 1000));
      const a = p * Math.PI / 2;
      to.el.volume = Math.min(1, Math.sin(a));
      if (from && from !== to) from.el.volume = Math.max(0, Math.cos(a));
      if (p >= 1) { finishFade(); return; }
      fade.raf = requestAnimationFrame(step);
    };
    fade.raf = requestAnimationFrame(step);
  }

  function play(trackId, { list, idx, loop, key }) {
    ensure();
    const id = TRACKS[trackId] ? trackId : null;
    if (!id) return;
    if (active && active.track === id && !active.el.paused && !active.el.ended) {
      context = { key, list, idx, loop: !!loop };
      active.el.loop = !!loop;
      return;
    }
    stopFade();
    let incoming = voices.find((v) => v !== active) || voices[0];
    if (leaving && incoming === leaving) { hardStop(leaving); leaving = null; }
    const prev = active && active !== incoming ? active : null;
    leaving = prev;
    active = incoming;
    context = { key, list: list.slice(), idx, loop: !!loop };
    incoming.track = id;
    incoming.el.loop = !!loop;
    incoming.el.src = base + TRACKS[id].file;
    incoming.el.volume = 0;
    try { incoming.el.currentTime = 0; } catch { /* пусто */ }
    const p = incoming.el.play();
    if (p && typeof p.catch === 'function') p.catch((err) => { if (!err || err.name !== 'AbortError') failPlayback(incoming); });
    startFade(prev, incoming, FADE);
  }

  function startScene(name) {
    const n = normScene(name);
    if (ISLAND_TRACK[n]) {
      const id = ISLAND_TRACK[n];
      play(id, { list: [id], idx: 0, loop: true, key: n });
    } else {
      const idx = boardIdx % BOARD_JAZZ.length;
      play(BOARD_JAZZ[idx], { list: BOARD_JAZZ, idx, loop: false, key: 'board' });
    }
  }

  function nextTrack() {
    if (!on || !context || context.key !== 'board') return;
    const n = context.list.length;
    const idx = (context.idx + 1) % n;
    boardIdx = idx;
    play(context.list[idx], { list: context.list, idx, loop: false, key: 'board' });
  }

  function skipFailed(v) {
    if (!on || v !== active) return;
    if (++failures > 7) { stopAll(); return; }
    const ctx = context;
    if (ctx && ctx.key !== 'board') {
      // Трек острова не открылся: тихо переходим на джаз поля.
      context = { key: 'board', list: BOARD_JAZZ, idx: 0, loop: false };
      play(BOARD_JAZZ[0], { list: BOARD_JAZZ, idx: 0, loop: false, key: 'board' });
      return;
    }
    const list = ctx ? ctx.list : BOARD_JAZZ;
    const idx = ctx ? ctx.idx + 1 : 0;
    if (idx < list.length) play(list[idx], { list, idx, loop: false, key: 'board' });
    else { context = { key: 'board', list: BOARD_JAZZ, idx: 0, loop: false }; play(BOARD_JAZZ[0], { list: BOARD_JAZZ, idx: 0, loop: false, key: 'board' }); }
  }

  function stopAll() {
    stopFade();
    if (voices) for (const v of voices) hardStop(v);
    active = null; leaving = null; context = null; hiddenPaused = false;
  }

  // Отказ запуска звука гасит его и сообщает слою интерфейса, чтобы кнопка показала выключенное состояние.
  function failPlayback(v) {
    if (!on || v !== active) return;
    on = false; pref = 'off'; write(pref); stopAll();
    document.dispatchEvent(new CustomEvent('nt-music', { detail: false }));
  }

  function toggle() {
    on = !on;
    pref = on ? 'on' : 'off';
    write(pref);
    if (on) { failures = 0; boardIdx = boardIdx % BOARD_JAZZ.length; startScene(sceneName); }
    else stopAll();
    return on;
  }

  function scene(name) {
    const n = normScene(name);
    if (n === sceneName) {
      if (on && (!active || active.el.paused)) startScene(n);
      return;
    }
    sceneName = n;
    if (on) startScene(n);
  }

  function onVisibility() {
    if (!on) return;
    if (document.hidden) {
      if (fade) finishFade();
      if (active && !active.el.paused) { active.el.pause(); hiddenPaused = true; }
      if (leaving) leaving.el.pause();
    } else if (hiddenPaused) {
      hiddenPaused = false;
      const v = active;
      if (v && v.el.paused && v.el.src) {
        const p = v.el.play();
        if (p && typeof p.catch === 'function') p.catch((err) => { if (!err || err.name !== 'AbortError') failPlayback(v); });
      }
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  function destroy() {
    document.removeEventListener('visibilitychange', onVisibility);
    stopAll();
  }

  return { toggle, get on() { return on; }, get wanted() { return pref === 'on'; }, scene, destroy };
}
