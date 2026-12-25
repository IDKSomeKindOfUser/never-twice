// Страница проверки интерфейса: тёмно-коричневый фон и служебные кнопки экранов.
import { makeUI } from './ui.js';
import { makeMusic } from './music.js';

const style = document.createElement('style');
style.textContent = `
html,body{margin:0;height:100%;background:#2a1a10;overflow:hidden}
canvas{display:none}
nav.ui-dev{position:fixed;left:8px;top:calc(8px + env(safe-area-inset-top));bottom:auto;z-index:1;display:flex;flex-wrap:wrap;gap:6px;max-width:calc(100vw - 16px);font:600 13px/1 system-ui,sans-serif}
nav.ui-dev button{font:600 13px/1 system-ui,sans-serif;padding:9px 12px;border:0;border-radius:8px;background:#3d281a;color:#f1e2c4;cursor:pointer}
nav.ui-dev button:hover{background:#523623}
nav.ui-dev button:focus-visible{outline:2px solid #f0b429;outline-offset:2px}
`;
document.head.appendChild(style);

const ui = makeUI({ mount: document.body });
const music = makeMusic({ base: '../music/' });
const events = [];
window.uiEvents = events;

// Страница ведёт себя как ведущий: события слоя переключают экраны.
ui.on('start', () => { events.push({ type: 'start' }); ui.setScreen('board'); music.scene('board'); });
ui.on('roll', () => { events.push({ type: 'roll' }); ui.roll([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]); });
ui.on('go', (id) => { events.push({ type: 'go', id }); ui.openProject(id); music.scene(id); });
ui.on('skip', () => { events.push({ type: 'skip' }); ui.setBusy(false); ui.say('Move skipped.'); });
ui.on('exit', () => { events.push({ type: 'exit' }); });
ui.on('rules', () => { events.push({ type: 'rules' }); });
ui.on('sound', (on) => { events.push({ type: 'sound', on }); if (on !== music.on) music.toggle(); });

const bar = document.querySelector('nav');
if (bar) {
  bar.classList.add('ui-dev');
  bar.textContent = '';
  const add = (label, act, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.dataset.dev = act; b.addEventListener('click', fn);
    bar.append(b);
  };
  add('Box', 'box', () => { ui.setScreen('box'); music.scene('board'); });
  add('Board', 'board', () => { ui.setScreen('board'); music.scene('board'); });
  add('Inside', 'inside', () => { ui.openProject('prepka'); music.scene('prepka'); });
  add('Busy', 'busy', () => ui.setBusy(ui.root.dataset.busy !== '1'));
  add('Roll', 'roll', () => ui.roll([2, 5]));
}

window.part = {
  ui, music, events, ready: true,
  scenes: {
    box: { dur: 0.4, start: () => ui.setScreen('box') },
    board: { dur: 0.4, start: () => ui.setScreen('board') },
    prepka: { dur: 0.4, start: () => ui.openProject('prepka') },
    remotable: { dur: 0.4, start: () => ui.openProject('remotable') },
    'na-sluh': { dur: 0.4, start: () => ui.openProject('na-sluh') },
    rules: { dur: 0.4, start: () => ui.openRules() },
  },
  probes: () => ({}),
  step() {},
  render() {},
};
document.body.classList.add('ready');
