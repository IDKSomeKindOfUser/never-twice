// Звуки игры: одна точка входа для поля, миров и кнопок. Номера R01…R37 описаны в tools/game/check-sfx.mjs.
// Записи вшиты в сборку, поэтому игра звучит и при открытии с диска. Номер без записи молчит.
import { makeSfx } from './sfx.js';
import r01_1 from './sounds/r01-1.mp3';
import r02_1 from './sounds/r02-1.mp3';
import r02_2 from './sounds/r02-2.mp3';
import r03_1 from './sounds/r03-1.mp3';
import r04_1 from './sounds/r04-1.mp3';
import r04_2 from './sounds/r04-2.mp3';
import r05_1 from './sounds/r05-1.mp3';
import r06_1 from './sounds/r06-1.mp3';
import r06_2 from './sounds/r06-2.mp3';
import r07_1 from './sounds/r07-1.mp3';
import r08_1 from './sounds/r08-1.mp3';
import r08_2 from './sounds/r08-2.mp3';
import r09_m1_1 from './sounds/r09-m1-1.mp3';
import r09_m2_1 from './sounds/r09-m2-1.mp3';
import r09_m2_2 from './sounds/r09-m2-2.mp3';
import r09_m2_3 from './sounds/r09-m2-3.mp3';
import r09_m3_1 from './sounds/r09-m3-1.mp3';
import r09_m3_2 from './sounds/r09-m3-2.mp3';
import r09_m4_1 from './sounds/r09-m4-1.mp3';
import r09_m5_1 from './sounds/r09-m5-1.mp3';
import r09_m6_1 from './sounds/r09-m6-1.mp3';
import r10_1 from './sounds/r10-1.mp3';
import r11_1 from './sounds/r11-1.mp3';
import r11_2 from './sounds/r11-2.mp3';
import r12_1 from './sounds/r12-1.mp3';
import r12_2 from './sounds/r12-2.mp3';
import r12_3 from './sounds/r12-3.mp3';
import r12_4 from './sounds/r12-4.mp3';
import r12_m7_1 from './sounds/r12-m7-1.mp3';
import r12_m7_2 from './sounds/r12-m7-2.mp3';
import r12_m7_3 from './sounds/r12-m7-3.mp3';
import r13_1 from './sounds/r13-1.mp3';
import r13_2 from './sounds/r13-2.mp3';
import r13_3 from './sounds/r13-3.mp3';
import r13_4 from './sounds/r13-4.mp3';
import r14_1 from './sounds/r14-1.mp3';
import r14_2 from './sounds/r14-2.mp3';
import r14_3 from './sounds/r14-3.mp3';
import r14_4 from './sounds/r14-4.mp3';
import r15_1 from './sounds/r15-1.mp3';
import r15_2 from './sounds/r15-2.mp3';
import r16_1 from './sounds/r16-1.mp3';
import r16_2 from './sounds/r16-2.mp3';
import r16_3 from './sounds/r16-3.mp3';
import r16_4 from './sounds/r16-4.mp3';
import r16_5 from './sounds/r16-5.mp3';
import r16_6 from './sounds/r16-6.mp3';
import r17_1 from './sounds/r17-1.mp3';
import r18_1 from './sounds/r18-1.mp3';
import r19_1 from './sounds/r19-1.mp3';
import r19_2 from './sounds/r19-2.mp3';
import r19_3 from './sounds/r19-3.mp3';
import r19_4 from './sounds/r19-4.mp3';
import r20_1 from './sounds/r20-1.mp3';
import r21_1 from './sounds/r21-1.mp3';
import r22_1 from './sounds/r22-1.mp3';
import r23_1 from './sounds/r23-1.mp3';
import r24_1 from './sounds/r24-1.mp3';
import r25_1 from './sounds/r25-1.mp3';
import r26_1 from './sounds/r26-1.mp3';
import r27_1 from './sounds/r27-1.mp3';
import r28_1 from './sounds/r28-1.mp3';
import r29_1 from './sounds/r29-1.mp3';
import r29_2 from './sounds/r29-2.mp3';
import r29_3 from './sounds/r29-3.mp3';
import r29_4 from './sounds/r29-4.mp3';
import r30_1 from './sounds/r30-1.mp3';
import r31_1 from './sounds/r31-1.mp3';
import r31_2 from './sounds/r31-2.mp3';
import r32_1 from './sounds/r32-1.mp3';
import r32_2 from './sounds/r32-2.mp3';
import r32_3 from './sounds/r32-3.mp3';
import r33_1 from './sounds/r33-1.mp3';
import r34_1 from './sounds/r34-1.mp3';
import r35_1 from './sounds/r35-1.mp3';
import r36_1 from './sounds/r36-1.mp3';
import r36_2 from './sounds/r36-2.mp3';
import r37_1 from './sounds/r37-1.mp3';
import r37_2 from './sounds/r37-2.mp3';
import r37_3 from './sounds/r37-3.mp3';

const files = {
  R01: [r01_1],
  R02: [r02_1, r02_2],
  R03: [r03_1],
  R04: [r04_1, r04_2],
  R05: [r05_1],
  R06: [r06_1, r06_2],
  R07: [r07_1],
  R08: [r08_1, r08_2],
  'R09:M1': [r09_m1_1],
  'R09:M2': [r09_m2_1, r09_m2_2, r09_m2_3],
  'R09:M3': [r09_m3_1, r09_m3_2],
  'R09:M4': [r09_m4_1],
  'R09:M5': [r09_m5_1],
  'R09:M6': [r09_m6_1],
  R10: [r10_1],
  R11: [r11_1, r11_2],
  R12: [r12_1, r12_2, r12_3, r12_4],
  'R12:M7': [r12_m7_1, r12_m7_2, r12_m7_3],
  R13: [r13_1, r13_2, r13_3, r13_4],
  R14: [r14_1, r14_2, r14_3, r14_4],
  R15: [r15_1, r15_2],
  R16: [r16_1, r16_2, r16_3, r16_4, r16_5, r16_6],
  R17: [r17_1],
  R18: [r18_1],
  R19: [r19_1, r19_2, r19_3, r19_4],
  R20: [r20_1],
  R21: [r21_1],
  R22: [r22_1],
  R23: [r23_1],
  R24: [r24_1],
  R25: [r25_1],
  R26: [r26_1],
  R27: [r27_1],
  R28: [r28_1],
  R29: [r29_1, r29_2, r29_3, r29_4],
  R30: [r30_1],
  R31: [r31_1, r31_2],
  R32: [r32_1, r32_2, r32_3],
  R33: [r33_1],
  R34: [r34_1],
  R35: [r35_1],
  R36: [r36_1, r36_2],
  R37: [r37_1, r37_2, r37_3],
};
// Длина повтора в секундах. По краям файла запас 0,15 с, чтобы не было щелчка на стыке.
const loops = { R18: 9.0, R20: 10.0, R21: 4.0, R23: 2.1, R25: 11.0, R26: 11.0, R28: 2.4, R30: 2.7 };
const engine = makeSfx({ files, loops, context: () => new AudioContext(), fetchData: async (bytes) => bytes.slice().buffer });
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
