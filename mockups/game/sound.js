// Звуки игры: одна точка входа для поля, миров и кнопок. Номера R01…R37 описаны в tools/game/check-sfx.mjs.
// В сборке для диска записи вшиты, на сайте лежат рядом файлами. Номер без записи молчит.
import { makeSfx } from './sfx.js';
import { bytes } from './bytes.js';

const files = {}; // наполняется при первом включении звука
// Длина повтора в секундах. По краям файла запас 0,15 с, чтобы не было щелчка на стыке.
const loops = { R18: 9.0, R20: 10.0, R21: 4.0, R23: 2.1, R25: 11.0, R26: 11.0, R28: 2.4, R30: 2.7 };
const engine = makeSfx({ files: async () => Object.assign(files, (await import('./sound-files.js')).files), loops, context: () => new AudioContext(), fetchData: async (x) => (await bytes(x)).slice().buffer });
let still = false;
// Поправка громкости записи, выбранной на слух: перелёт камеры в игре звучал слишком громко.
const trim = { R03: 0.4 };

// Записи с условием указать автора, остальные CC0.
export const RECORDINGS = [
  { title: 'calm seawaves', author: 'Eelke', url: 'https://freesound.org/people/Eelke/sounds/462592/' },
  { title: 'gentle breeze 3', author: 'DC2014', url: 'https://freesound.org/people/DC2014/sounds/231406/' },
  { title: 'Heartbeat', author: 'nhaudio', url: 'https://freesound.org/people/nhaudio/sounds/185067/' },
  { title: 'Buzzing fly', author: 'SpinOpel', url: 'https://freesound.org/people/SpinOpel/sounds/817718/' },
  { title: 'Fast Ticking Slowing Down', author: 'PatrickLieberkind', url: 'https://freesound.org/people/PatrickLieberkind/sounds/212971/' },
  { title: 'Tapping Wood 3', author: 'F.M.Audio', url: 'https://freesound.org/people/F.M.Audio/sounds/617054/' },
  { title: 'Wooden Door Knock', author: 'djmawson', url: 'https://freesound.org/people/djmawson/sounds/622229/' },
  { title: 'Astrarium_Metal_OneShot_012', author: 'AstrariumRecords', url: 'https://freesound.org/people/AstrariumRecords/sounds/884876/' },
  { title: 'Plastic Tap', author: 'Cpfcfan10', url: 'https://freesound.org/people/Cpfcfan10/sounds/846553/' },
  { title: 'Swoosh Long', author: 'AleXZavesa', url: 'https://freesound.org/people/AleXZavesa/sounds/854088/' },
  { title: 'SqueakyDoor 15', author: 'Department64', url: 'https://freesound.org/people/Department64/sounds/661760/' },
  { title: 'Cloth Rubbing 1', author: 'CUDenverSound', url: 'https://freesound.org/people/CUDenverSound/sounds/486924/' },
  { title: 'Cushion pat', author: 'DJ Burnham', url: 'https://freesound.org/people/DJ%20Burnham/sounds/76778/' },
];

export const sfx = {
  tap: null, // проверка подставляет сюда функцию и видит каждый вызов
  enable: engine.enable, disable: engine.disable, hidden: engine.hidden,
  /** Одиночный звук в кадр касания. o: { gain, rate, pan, delay, m }. m: материал M1…M7; есть запись «номер:материал», звучит она. */
  play(id, o = {}) { if (still) return; sfx.tap?.('play', id, o.gain ?? 1, o.delay ?? 0); const own = o.m && `${id}:${o.m}`;
    // Запись своего материала выбрана на слух, поэтому высоту, заданную ради различия вещей, ослабляем вчетверо.
    if (files[own]) engine.play(own, { ...o, rate: 1 + ((o.rate ?? 1) - 1) / 4 }); else engine.play(id, trim[id] ? { ...o, gain: (o.gain ?? 1) * trim[id] } : o); },
  /** Длящийся звук. Возвращает { set(gain, rate), stop(время затухания) }. Остановить обязан тот, кто запустил. */
  loop(id, o = {}) {
    const l = engine.loop(id, o); let live = true; sfx.tap?.('loop', id, o.gain ?? 1, 0);
    return { set: l.set, stop(time) { if (!live) return; live = false; sfx.tap?.('stop', id, 0, 0); l.stop(time); } };
  },
  /** Пропуск хода: всё доигрывается за один кадр, поэтому одиночные звуки молчат. */
  skip(f) { still = true; try { f(); } finally { still = false; } engine.hush(); },
};
