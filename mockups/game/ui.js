// DOM-слой интерфейса игры «Never Twice»: экраны, меню проектов, панель проекта, лист правил.
// Тексты взяты из mockups/content.md, mockups/landing-f.html и .work/game/art.mjs.
import css from './ui.css.js';
import { TRACKS } from './music.js';
import { RECORDINGS, sfx } from './sound.js';
import { lang, localize, t } from './lang.js';

// Контакты: одно место на всю игру. Папка с резюме лежит рядом с готовой страницей, у страниц parts/ на уровень выше.
const EMAIL = 'alisherhodjaev7@gmail.com';
const LINKS = {
  telegram: { label: 'Telegram', url: 'https://t.me/Akuma_ali' },
  email: { label: 'Email', url: `mailto:${EMAIL}` },
  github: { label: 'GitHub', url: 'https://github.com/IDKSomeKindOfUser' },
  resume: { label: 'Résumé', url: `${location.pathname.includes('/parts/') ? '../' : ''}resume/Alisher-Khodzhaev.pdf` },
};
const out = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;

// Цвета островов из cells.js (там же исходные числа). Тексты карточек островов без проектов утверждены.
const ISLAND_CARDS = {
  stack: {
    id: 'stack', name: 'Stack', lead: 'What I work with.',
    text: 'TypeScript, React, Next.js, Node.js, Python, PostgreSQL, Supabase, PHP. Touch a thing on the line.',
  },
  night: {
    id: 'night', name: 'Up late since 2018',
    text: 'In 2018 I saw how real programmers work, and I wanted to do that too. So I started staying up at night, chasing bugs in my first projects.',
    more: 'There are three on this screen. Grab the flashlight.',
  },
  bishkek: {
    id: 'bishkek', name: 'Bishkek',
    text: "I'm Alisher, 23, a full-stack developer from Bishkek, Kyrgyzstan. The top clock shows my time, the bottom one yours.",
    links: [['telegram', 'Write to me on Telegram']],
  },
  chore: {
    id: 'chore', name: 'Chore', lead: 'Apps nobody has built yet.',
    text: 'Every thing on these shelves is an idea. Touch one.',
    links: [['telegram', 'Send me your chore']],
  },
  finish: {
    id: 'finish', name: 'Finish', lead: 'You made it. The box can stay open for a while.',
    text: "I'm Alisher, 23, a full-stack developer from Bishkek. When a chore annoys me twice, I build an app for it. Three of those apps are on this board, and I use them myself.",
    links: [['telegram'], ['email'], ['github'], ['resume']], note: EMAIL, again: true,
    faq: [
      ['Is the cat real?', 'The model is. Guillaume Bolis made it in 3D from a real cat, Fripouille. The walking and the bad attitude were added here.'],
      ['What is all this made of?', 'JavaScript and three.js. The felt, the wood and the hands are 3D models that run in your browser.'],
      ['Can I open the projects?', () => `${t('Yes, all three are live:')} ${ORDER.map((id) => out(PROJECTS[id].url, t(PROJECTS[id].name))).join(', ')}.`],
      ['Can I see the code?', () => `${t("It's on")} ${out(LINKS.github.url, 'GitHub')}.`],
      ['I have a chore for you.', () => `${t('Good. Tell me what annoys you,')} ${out(LINKS.telegram.url, 'Telegram')} ${t('is the fastest way.')}`.trim().replace(/a>$/, 'a>.')],
      ['Why "Never Twice"?', 'Because the second time I do a boring thing, I start writing code.'],
    ],
  },
};

// Иконки — один набор в духе игры: фетровая заплатка со стежками и нитяные штрихи со скруглёнными концами.
const ICON = (bg, stitch, fg, body) => `<svg class="nt-ic" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="${bg}"/><rect x="4.2" y="4.2" width="15.6" height="15.6" rx="4" fill="none" stroke="${stitch}" stroke-width="1.2" stroke-dasharray="2.1 2.4" stroke-linecap="round"/><g fill="none" stroke="${fg}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
const CREAM = '#fff6e0', INK = '#1d120b';
const ICONS = {
  sound: ICON('#0b6b4a', 'rgba(255,246,224,.7)', CREAM,
    '<path d="M7.6 10.1h2.3l3.1-2.7v9.2l-3.1-2.7H7.6z"/><g class="nt-snd-on"><path d="M15.4 9.4a3.9 3.9 0 0 1 0 5.2"/></g><g class="nt-snd-off"><path d="M15.2 8.8l4.2 6.4"/></g>'),
  fullscreen: ICON('#1f4fc9', 'rgba(255,246,224,.7)', CREAM,
    '<g class="nt-fs-enter"><path d="M9.2 5.4H6.9A1.5 1.5 0 0 0 5.4 6.9v2.3M14.8 5.4h2.3a1.5 1.5 0 0 1 1.5 1.5v2.3M9.2 18.6H6.9a1.5 1.5 0 0 1-1.5-1.5v-2.3M14.8 18.6h2.3a1.5 1.5 0 0 0 1.5-1.5v-2.3"/></g><g class="nt-fs-exit"><path d="M5.4 9.2h2.3a1.5 1.5 0 0 0 1.5-1.5V5.4M18.6 9.2h-2.3a1.5 1.5 0 0 1-1.5-1.5V5.4M5.4 14.8h2.3a1.5 1.5 0 0 1 1.5 1.5v2.3M18.6 14.8h-2.3a1.5 1.5 0 0 0-1.5 1.5v2.3"/></g>'),
  close: ICON('#cf2f17', 'rgba(255,246,224,.7)', CREAM, '<path d="M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8"/>'),
  rules: ICON('#f0b429', 'rgba(29,18,11,.55)', INK,
    '<path d="M7 5.6h10a1.4 1.4 0 0 1 1.4 1.4v10a1.4 1.4 0 0 1-1.4 1.4H7A1.4 1.4 0 0 1 5.6 17V7A1.4 1.4 0 0 1 7 5.6z"/><path d="M8.8 9.2h6.4M8.8 12h6.4M8.8 14.8h3.8"/>'),
  roll: ICON('#cf2f17', 'rgba(255,246,224,.7)', CREAM,
    '<rect x="6.4" y="6.4" width="11.2" height="11.2" rx="2.6"/><g fill="' + CREAM + '" stroke="none"><circle cx="9.4" cy="9.4" r="1.15"/><circle cx="12" cy="12" r="1.15"/><circle cx="14.6" cy="14.6" r="1.15"/></g>'),
};

const works = (list) => list.map((t) => `<li><a href="${t.url}" target="_blank" rel="noopener noreferrer">${t.title}</a> — ${t.author}</li>`).join('');
const CREDITS = `<details class="nt-credits">
  <summary>Credits</summary>
  <div class="nt-credits-body">
  <p>Cat model: <a href="https://sketchfab.com/3d-models/0ab14bf98e754f8d90fe1bf1c84ca66c" target="_blank" rel="noopener noreferrer">3d modelling my cat: Fripouille</a> by guillaume.bolis, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>, modified.</p>
  <p>Hands: <a href="https://sketchfab.com/3d-models/first-person-hands-rigged-547a45535f0c4fe787948f7a7a6a88db" target="_blank" rel="noopener noreferrer">First Person hands rigged</a> by davidfischer, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>, modified.</p>
  <p>Textures from <a href="https://polyhaven.com/license" target="_blank" rel="noopener noreferrer">Poly Haven</a>, CC0.</p>
  <p>Music, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>:</p>
  <ul>${works(Object.values(TRACKS))}</ul>
  <p>Sounds from Freesound, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>, trimmed:</p>
  <ul>${works(RECORDINGS)}</ul>
  </div>
</details>`;

export const PROJECTS = {
  prepka: {
    id: 'prepka', name: 'Prepka', color: 'red',
    lead: 'Plan meals for the week.',
    what: 'A weekly menu, a shopping list and a cooking plan around your calories and budget.',
    label: 'Open Prepka', url: 'https://meal-prep-orpin-one.vercel.app',
  },
  remotable: {
    id: 'remotable', name: 'Remotable', color: 'blue',
    lead: 'Find a remote job.',
    what: 'Tech jobs from ten sources in one list, checked against your stack.',
    label: 'Open Remotable', url: 'https://remotable-beta.vercel.app',
  },
  'na-sluh': {
    id: 'na-sluh', name: 'Na sluh', color: 'yellow',
    lead: 'Pick a podcast.',
    what: 'Four questions, three things to listen to while your hands are busy. In Russian.',
    label: 'Open Na sluh', url: 'https://na-sluh.vercel.app',
  },
};
const ORDER = ['prepka', 'remotable', 'na-sluh'];
// Точки на гранях кубика: номера клеток сетки 3 на 3.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function normId(id) {
  const k = String(id ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return k === 'nasluh' ? 'na-sluh' : k;
}

const TEMPLATE = `
<div class="nt-live" role="status" aria-live="polite" aria-atomic="true"></div>
<div class="nt-toast" aria-hidden="true"></div>
<section class="nt-screen nt-box is-on" data-screen="box" aria-label="Closed box">
  <div class="nt-dock"><button class="tok tok-red nt-open" type="button" data-act="start">Open the box</button></div>
</section>
<section class="nt-screen nt-board" data-screen="board" aria-label="Board" inert>
  <div class="nt-bar">
    <div class="nt-dice" aria-hidden="true"></div>
    <div class="nt-row">
      <button class="tok tok-red nt-roll" type="button" data-act="roll">${ICONS.roll}<span>Roll the dice</span></button>
      <div class="nt-menu-wrap">
        <button class="tok tok-paper nt-projects" type="button" data-act="projects" aria-haspopup="menu" aria-expanded="false" aria-controls="nt-menu">Islands</button>
        <div class="nt-menu" id="nt-menu" role="menu" aria-label="Islands" inert>
          <div class="nt-menu-head" role="presentation">Projects</div>
          <button class="nt-mi" type="button" role="menuitem" tabindex="-1" data-go="prepka">Prepka</button>
          <button class="nt-mi" type="button" role="menuitem" tabindex="-1" data-go="remotable">Remotable</button>
          <button class="nt-mi" type="button" role="menuitem" tabindex="-1" data-go="na-sluh">Na sluh</button>
          <div class="nt-menu-head" role="presentation">About me</div>
          <button class="nt-mi" type="button" role="menuitem" tabindex="-1" data-go="stack">Stack</button>
          <button class="nt-mi" type="button" role="menuitem" tabindex="-1" data-go="night">Night</button>
          <button class="nt-mi" type="button" role="menuitem" tabindex="-1" data-go="bishkek">Bishkek</button>
          <div class="nt-menu-head" role="presentation">Final</div>
          <button class="nt-mi" type="button" role="menuitem" tabindex="-1" data-go="chore">Chore</button>
          <button class="nt-mi" type="button" role="menuitem" tabindex="-1" data-go="finish">Finish: resume, contacts</button>
        </div>
      </div>
      <button class="tok tok-paper nt-rules-btn" type="button" data-act="rules">${ICONS.rules}<span>Rules</span></button>
    </div>
  </div>
</section>
<div class="nt-panel" inert>
  <article class="nt-card" role="region" aria-labelledby="nt-card-title" tabindex="-1">
    <h2 class="nt-name" id="nt-card-title" tabindex="-1"></h2>
    <p class="nt-lead"></p>
    <h3 class="nt-what">What it does</h3>
    <p class="nt-what-text"></p>
    <p class="nt-text2" hidden></p>
    <p class="nt-note" aria-live="polite" hidden></p>
    <div class="nt-links" hidden></div>
    <section class="nt-faq" aria-labelledby="nt-faq-title" hidden><h3 id="nt-faq-title">Any questions?</h3><div class="nt-faq-list"></div></section>
    <div class="nt-actions">
      <a class="tok nt-open-link" href="#" target="_blank" rel="noopener noreferrer"></a>
      <button class="tok tok-paper nt-again" type="button" hidden>Play again</button>
      <button class="tok tok-ink nt-back" type="button">Back to the board</button>
    </div>
  </article>
</div>
<div class="nt-rules" inert>
  <div class="nt-backdrop" aria-hidden="true"></div>
  <div class="nt-sheet" role="dialog" aria-modal="true" aria-labelledby="nt-rules-title" tabindex="-1">
    <div class="nt-sheet-head">
      <h1 id="nt-rules-title" tabindex="-1">How to play</h1>
      <button class="tok tok-ink nt-close" type="button">${ICONS.close}<span>Close</span></button>
    </div>
    <div class="nt-sheet-body">
      <p class="nt-intro"><strong>Never Twice</strong><br>A game about chores you do only once.<br>1 player, 5 minutes</p>
      <div class="nt-rules-grid">
        <section>
          <h2>1. Roll</h2>
          <p>Throw both dice and move your figure along the path. In a hurry? Tap any island and go straight to it.</p>
        </section>
        <section>
          <h2>2. Land</h2>
          <p>Stop on an island and look inside. Three of them are finished projects:</p>
          <ul class="nt-islands">
            <li style="--dot:#cf2f17">Prepka</li>
            <li style="--dot:#1f4fc9">Remotable</li>
            <li style="--dot:#f0b429">Na sluh</li>
          </ul>
        </section>
        <section>
          <h2>3. Mind the cat</h2>
          <p>The cat may lie down on any field. Do not argue. Pet the cat, and it will leave when it is ready.</p>
        </section>
        <section>
          <h2>In the box</h2>
          <ul class="nt-boxlist">
            <li>1 board, 28 spaces</li>
            <li>8 islands</li>
            <li>2 wooden dice</li>
            <li>1 figure with button eyes</li>
            <li>1 deck of Chore cards</li>
            <li>1 spool of red thread</li>
            <li>1 cat (not included, came by itself)</li>
          </ul>
        </section>
      </div>
      <section class="nt-win">
        <h2>How to win</h2>
        <p>Reach Finish and write to Alisher.</p>
      </section>
      ${CREDITS}
    </div>
  </div>
</div>
<button class="tok tok-yellow nt-skip" type="button" inert>Skip</button>
`;

export function makeUI({ mount = document.body } = {}) {
  let styleEl = document.getElementById('nt-ui-style'), ownStyle = false;
  if (!styleEl) {
    styleEl = document.createElement('style'); styleEl.id = 'nt-ui-style'; styleEl.textContent = css;
    document.head.appendChild(styleEl); ownStyle = true;
  }

  const root = document.createElement('div');
  root.className = 'nt-ui'; root.dataset.screen = 'box'; root.dataset.busy = '0';
  root.innerHTML = TEMPLATE; localize(root);
  mount.appendChild(root);

  // Клавиатурные наборы: острова поля и вещи текущего мира. Видны только по фокусу.
  const keysEl = document.createElement('div'); keysEl.className = 'nt-keys';
  const goEl = document.createElement('div'); goEl.className = 'nt-keys-go'; goEl.hidden = true; goEl.inert = true;
  const pokeEl = document.createElement('div'); pokeEl.className = 'nt-keys-poke'; pokeEl.hidden = true; pokeEl.inert = true;
  keysEl.append(goEl, pokeEl); root.append(keysEl);

  // Угловые кнопки живут рядом с корнем: видны на всех экранах, но не попадают в его порядок табуляции слоёв.
  const corner = document.createElement('div');
  corner.className = 'nt-corner';
  corner.innerHTML = `<button class="nt-cbtn nt-sound" type="button" aria-pressed="false" aria-label="Turn sound on">${ICONS.sound}</button><button class="nt-cbtn nt-full" type="button" aria-pressed="false" aria-label="Enter full screen">${ICONS.fullscreen}</button>`;
  // Язык: подпись на том языке, на который переключает. Страница открывается заново, выбор запоминается.
  const other = lang === 'ru' ? ['en', 'EN', 'English'] : ['ru', 'RU', 'Русский'];
  corner.insertAdjacentHTML('afterbegin', `<a class="nt-lang" lang="${other[0]}" hreflang="${other[0]}" href="?lang=${other[0]}" aria-label="${other[1]}, ${other[2]}">${other[1]}</a>`);
  corner.firstChild.addEventListener('click', () => { try { localStorage.setItem('nt-lang', other[0]); } catch {} });
  localize(corner);
  mount.appendChild(corner);

  const $ = (s) => root.querySelector(s);
  const liveEl = $('.nt-live'), toastEl = $('.nt-toast'), barEl = $('.nt-bar'), diceEl = $('.nt-dice');
  const openBtn = $('.nt-open'), rollBtn = $('.nt-roll'), projectsBtn = $('.nt-projects'), rulesBtn = $('.nt-rules-btn');
  const menuWrap = $('.nt-menu-wrap'), menuEl = $('.nt-menu'), menuItems = [...menuEl.querySelectorAll('.nt-mi')];
  const panelEl = $('.nt-panel'), cardEl = $('.nt-card'), nameEl = $('.nt-name'), leadEl = $('.nt-lead'), whatHead = $('.nt-what'), whatEl = $('.nt-what-text');
  const text2El = $('.nt-text2'), noteEl = $('.nt-note'), linksEl = $('.nt-links'), faqEl = $('.nt-faq'), faqList = $('.nt-faq-list'), againBtn = $('.nt-again');
  const linkEl = $('.nt-open-link'), backBtn = $('.nt-back');
  const rulesEl = $('.nt-rules'), sheetEl = $('.nt-sheet'), rulesTitle = $('#nt-rules-title'), closeBtn = $('.nt-close'), backdropEl = $('.nt-backdrop');
  const skipBtn = $('.nt-skip');
  const soundBtn = corner.querySelector('.nt-sound'), fullBtn = corner.querySelector('.nt-full');
  const screens = { box: $('.nt-screen[data-screen="box"]'), board: $('.nt-screen[data-screen="board"]') };

  // Пропуск встаёт в один ряд с угловыми кнопками: отступ считаем от их видимой ширины и высоты,
  // чтобы скрытая кнопка полного экрана не оставляла дыру, а центр совпадал с соседями.
  function placeSkip() {
    const c = corner.getBoundingClientRect(), r = root.getBoundingClientRect();
    if (!c.width || !c.height) return;
    const gap = parseFloat(getComputedStyle(corner).columnGap);
    skipBtn.style.right = `${(r.right - c.left + (Number.isFinite(gap) ? gap : 0)).toFixed(2)}px`;
    skipBtn.style.top = `${(c.top - r.top + (c.height - skipBtn.offsetHeight) / 2).toFixed(2)}px`;
  }
  const cornerRO = typeof ResizeObserver === 'function' ? new ResizeObserver(placeSkip) : null;
  if (cornerRO) { cornerRO.observe(corner); cornerRO.observe(skipBtn); }
  const cornerMO = new MutationObserver(placeSkip);
  cornerMO.observe(corner, { attributes: true, subtree: true, attributeFilter: ['hidden'], childList: true });
  addEventListener('resize', placeSkip);
  placeSkip();

  // Меню не вылезает за верх экрана и не заходит под угловые кнопки: лишнее прокручивается внутри.
  function placeMenu() {
    const r = menuEl.getBoundingClientRect(), c = corner.getBoundingClientRect(), rr = root.getBoundingClientRect();
    if (!r.width || !rr.height) return;
    const side = r.right > c.left && r.left < c.right && c.height;
    const topLimit = side ? Math.max(10, c.bottom - rr.top + 8) : 10;
    const below = Math.max(0, rr.bottom - r.bottom);
    menuEl.style.maxHeight = `${Math.max(96, Math.floor(rr.height - below - topLimit))}px`;
  }
  const barRO = typeof ResizeObserver === 'function' ? new ResizeObserver(placeMenu) : null;
  if (barRO) barRO.observe(barEl);
  const menuMO = new MutationObserver(placeMenu);
  menuMO.observe(barEl, { attributes: true, subtree: true, attributeFilter: ['class'] });
  addEventListener('resize', placeMenu);
  placeMenu();

  const handlers = new Map();
  let screen = 'box', project = null, menuOpen = false, rulesOpen = false, busy = false;
  let panelOpener = null, rulesOpener = null, liveTimer = 0, lastSaid = '';
  let soundOn = false, fullOn = false, noteText = '';
  let goDefs = [], goBtns = [], pokeDefs = [], pokeBtns = [], pokeBuilt = false, keyPending = null;
  let toastTimer = 0, toastClear = 0, panelPending = false;

  // История для острова, меню и правил: Back сначала закрывает верхний слой, а с поля уводит со страницы.
  const histOk = typeof history !== 'undefined' && typeof history.pushState === 'function' && typeof history.replaceState === 'function';
  const histKey = '__ntUi';
  let histSeq = 0, histEntries = [], histSuppress = 0;
  if (histOk) {
    try {
      const st = history.state;
      if (st && typeof st === 'object' && st[histKey]) history.replaceState({ ...st, [histKey]: 0, ntLayer: '' }, '');
    } catch {}
  }
  function histPush(layer) {
    if (!histOk) return;
    const token = ++histSeq;
    try {
      const base = history.state && typeof history.state === 'object' ? history.state : {};
      history.pushState({ ...base, [histKey]: token, ntLayer: layer }, '');
    } catch { return; }
    histEntries.push({ token, layer });
  }
  function histReplace(layer) {
    const top = histEntries[histEntries.length - 1];
    if (!histOk || !top) return;
    top.layer = layer;
    try {
      const base = history.state && typeof history.state === 'object' ? history.state : {};
      history.replaceState({ ...base, [histKey]: top.token, ntLayer: layer }, '');
    } catch {}
  }
  function histConsume(layer) {
    const top = histEntries[histEntries.length - 1];
    if (!histOk || !top || top.layer !== layer) return;
    histEntries.pop();
    histSuppress++;
    try { history.back(); } catch { histSuppress = Math.max(0, histSuppress - 1); }
  }
  function closeHistLayer(layer) {
    if (layer === 'rules') { if (rulesOpen) closeRules({ fromHistory: true }); }
    else if (layer === 'menu') { if (menuOpen) closeMenu({ focusBtn: true, fromHistory: true }); }
    else if (layer === 'panel') {
      if (screen === 'inside' || panelEl.classList.contains('is-on')) {
        panelPending = false;
        if (closeProject({ fromHistory: true })) emit('exit');
      } else if (panelPending) {
        panelPending = false;
        emit('exit');
      }
    }
  }
  function onPopState(e) {
    if (histSuppress > 0) { histSuppress--; return; }
    if (!histEntries.length) return;
    const st = e.state;
    const token = st && typeof st === 'object' ? st[histKey] : 0;
    let keep = 0;
    if (token) {
      const i = histEntries.findIndex((x) => x.token === token);
      if (i < 0) return;
      keep = i + 1;
    }
    const closing = histEntries.slice(keep).reverse();
    histEntries = histEntries.slice(0, keep);
    for (const ent of closing) closeHistLayer(ent.layer);
  }
  if (histOk) addEventListener('popstate', onPopState);

  function on(event, fn) {
    if (typeof fn !== 'function') throw new TypeError('on: нужна функция');
    let set = handlers.get(event);
    if (!set) handlers.set(event, (set = new Set()));
    set.add(fn);
    return () => set.delete(fn);
  }
  function emit(event, detail) {
    const set = handlers.get(event);
    if (set) for (const fn of [...set]) fn(detail);
  }
  // Элемент можно вернуть фокусом: он на странице, не внутри инертного блока и видим.
  const usable = (el) => !!el && el.isConnected && typeof el.focus === 'function' && !el.closest('[inert]') && el.getClientRects().length > 0;

  // Наборы кнопок для клавиатуры: у поля — острова, у мира — его вещи.
  function setGo(items) {
    goDefs = items || [];
    goEl.textContent = ''; goBtns = goDefs.map((it) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tok tok-paper nt-key'; b.dataset.go = it.id; b.textContent = it.label;
      b.addEventListener('click', () => emit('go', it.id));
      goEl.append(b); return b;
    });
    syncKeys();
  }
  function setPokes(items) {
    const next = items || [];
    const same = pokeDefs.length === next.length && next.every((it, i) => it.label === pokeDefs[i].label && it.names.length === pokeDefs[i].names.length && it.names.every((n, j) => n === pokeDefs[i].names[j]));
    if (same) return;
    if (pokeEl.contains(document.activeElement)) keyPending = { kind: 'poke', name: document.activeElement.dataset.poke };
    pokeDefs = next; pokeBuilt = false;
    syncKeys();
  }
  function syncKeys() {
    const wantGo = screen === 'board' && !busy && !holding && !rulesOpen && !menuOpen && goDefs.length > 0;
    const wantPoke = screen === 'inside' && !busy && !rulesOpen && panelEl.classList.contains('is-on') && pokeDefs.length > 0;
    const ae = document.activeElement, wasGo = !!ae && goEl.contains(ae), wasPoke = !!ae && pokeEl.contains(ae);
    if (goEl.hidden === wantGo) { goEl.hidden = !wantGo; goEl.inert = !wantGo; }
    for (const b of goBtns) b.disabled = !wantGo;
    if (!wantPoke) {
      if (pokeEl.childElementCount || !pokeEl.hidden) { pokeEl.hidden = true; pokeEl.inert = true; pokeEl.textContent = ''; pokeBtns = []; }
      pokeBuilt = false;
    } else {
      if (!pokeBuilt) {
        if (wasPoke && !keyPending) keyPending = { kind: 'poke', name: ae.dataset.poke };
        pokeEl.textContent = ''; pokeBtns = [];
        for (const it of pokeDefs) {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'tok tok-paper nt-key'; b.dataset.poke = it.names[0]; b.dataset.names = it.names.join(' '); b.textContent = it.label;
          b.addEventListener('click', () => { if (!b.disabled) emit('poke', it.names.slice()); });
          pokeEl.append(b); pokeBtns.push(b);
        }
        pokeBuilt = true;
      }
      if (pokeEl.hidden) { pokeEl.hidden = false; pokeEl.inert = false; }
    }
    if (wasGo && !wantGo) keyPending = 'auto';
    if (wasPoke && !wantPoke) keyPending = wantGo ? 'go' : 'auto';
    if (keyPending) {
      if (typeof keyPending === 'object' && wantPoke) {
        const b = pokeBtns.find((x) => x.dataset.poke === keyPending.name) || pokeBtns[0];
        keyPending = null; if (b) b.focus({ preventScroll: true });
      } else if ((keyPending === 'go' || keyPending === 'auto') && wantGo && goBtns[0]) {
        keyPending = null; goBtns[0].focus({ preventScroll: true });
      } else if (keyPending === 'auto' && wantPoke && pokeBtns[0]) {
        keyPending = null; pokeBtns[0].focus({ preventScroll: true });
      } else if (keyPending && (wasGo || wasPoke) && !wantGo && !wantPoke && usable(skipBtn)) {
        skipBtn.focus({ preventScroll: true });
      }
    }
  }

  function hideToast() {
    if (toastClear) { clearTimeout(toastClear); toastClear = 0; }
    if (!toastEl.classList.contains('is-on')) return;
    toastEl.classList.remove('is-on');
    toastClear = setTimeout(() => { toastClear = 0; if (!toastEl.classList.contains('is-on')) toastEl.textContent = ''; }, 200);
  }
  function showToast(text, ms = 2500) {
    if (!text) return;
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = 0; }
    if (toastClear) { clearTimeout(toastClear); toastClear = 0; }
    toastEl.textContent = text;
    if (!toastEl.classList.contains('is-on')) toastEl.classList.add('is-on');
    else { toastEl.classList.remove('is-on'); void toastEl.offsetWidth; toastEl.classList.add('is-on'); }
    toastTimer = setTimeout(() => { toastTimer = 0; hideToast(); }, ms);
  }
  function say(text, showMs = 0) {
    const line = String(text ?? '');
    if (liveTimer) { clearTimeout(liveTimer); liveTimer = 0; }
    if (line === lastSaid) {
      liveEl.textContent = '';
      liveTimer = setTimeout(() => { liveEl.textContent = line; liveTimer = 0; }, 50);
    } else liveEl.textContent = line;
    lastSaid = line;
    if (showMs > 0) showToast(line, showMs); else hideToast();
  }

  function roll(values) {
    const vals = (Array.isArray(values) ? values : [values]).map(Number).filter(Number.isFinite)
      .map((v) => Math.min(6, Math.max(1, Math.round(v))));
    if (!vals.length) return false;
    diceEl.innerHTML = vals.map((v) => {
      const on = PIPS[v] || [];
      let s = '<span class="nt-die" aria-hidden="true">';
      for (let i = 0; i < 9; i++) s += on.includes(i) ? '<i class="on"></i>' : '<i></i>';
      return s + '</span>';
    }).join('');
    barEl.classList.add('has-dice');
    say(`${t('Rolled')} ${vals.join(` ${t('and')} `)}.`);
    return true;
  }

  // Инертность всего, что за модальным листом правил, и скрытых экранов.
  function syncInert() {
    const modal = rulesOpen;
    for (const [k, el] of Object.entries(screens)) el.inert = modal || holding || k !== screen;
    panelEl.inert = modal || screen !== 'inside';
    menuEl.inert = !menuOpen;
    skipBtn.inert = !busy || modal;
    if (modal) { menuOpen = false; menuEl.classList.remove('is-on'); projectsBtn.setAttribute('aria-expanded', 'false'); }
    syncKeys();
  }

  // Листок в руках: кнопок поля нет, остаётся одна, которая кладёт его обратно. Фокус переходит на неё и потом возвращается.
  let holding = false, holdFrom = null;
  function setHolding(on) {
    if (holding === !!on) return; const now = document.activeElement;
    if (on) { holdFrom = root.contains(now) ? now : null; if (menuOpen) closeMenu(); holding = true; setBusy(true, 'Put it back'); root.classList.add('is-holding'); if (!rulesOpen) skipBtn.focus({ preventScroll: true }); return; }
    const mine = now === skipBtn || now === document.body; holding = false; root.classList.remove('is-holding'); setBusy(false);
    if (mine) (usable(holdFrom) ? holdFrom : rollBtn).focus({ preventScroll: true }); holdFrom = null;
  }

  // Камера ныряет в остров: кнопки поля уходят сразу, а не ждут карточку.
  function setDiving(on) { root.classList.toggle('is-diving', !!on); }

  function setBusy(v, label = 'Skip') {
    busy = !!v; if (busy) skipBtn.textContent = t(label);
    const hadFocus = document.activeElement === skipBtn;
    skipBtn.classList.toggle('is-on', busy);
    root.dataset.busy = busy ? '1' : '0';
    syncInert();
    if (!busy && hadFocus) {
      const cur = document.activeElement;
      if (cur === skipBtn || !usable(cur)) {
        const next = screen === 'box' ? openBtn : screen === 'board' ? rollBtn : (usable(backBtn) ? backBtn : nameEl);
        next.focus({ preventScroll: true });
      }
    }
  }

  function showScreen(name) {
    screen = name; root.dataset.screen = name;
    for (const [k, el] of Object.entries(screens)) el.classList.toggle('is-on', k === name);
    if (name !== 'inside') { panelEl.classList.remove('is-on'); setDiving(false); }
    syncInert();
  }

  function setScreen(name) {
    if (name === 'inside') return openProject(project ? project.id : 'prepka');
    if (name !== 'box' && name !== 'board') return false;
    if (rulesOpen) closeRules({ focusBack: false });
    const focusInRoot = root.contains(document.activeElement);
    panelOpener = null;
    showScreen(name);
    if (focusInRoot) {
      const cur = document.activeElement;
      const keep = usable(cur) && root.contains(cur) && cur !== document.body;
      if (!keep) {
        const target = name === 'box' ? openBtn : rollBtn;
        if (usable(target)) target.focus({ preventScroll: true });
      }
    }
    return true;
  }

  function openProject(id) {
    const key = normId(id);
    const p = PROJECTS[key] || ISLAND_CARDS[key];
    if (!p) return false;
    hideToast();
    let histOverlay = false;
    if (rulesOpen) {
      const top = histEntries[histEntries.length - 1];
      histOverlay = top?.layer === 'rules';
      closeRules({ focusBack: false, keepHistory: histOverlay });
    }
    const ae = document.activeElement;
    let opener = usable(ae) && root.contains(ae) ? ae : null;
    if (opener && menuEl.contains(opener)) opener = projectsBtn;
    panelOpener = opener || projectsBtn;
    if (menuOpen) {
      const top = histEntries[histEntries.length - 1];
      histOverlay = histOverlay || top?.layer === 'menu';
      closeMenu({ keepHistory: top?.layer === 'menu' });
    }
    project = p;
    const extra = !PROJECTS[key];
    cardEl.dataset.project = p.id;
    nameEl.textContent = t(p.name);
    if (extra) {
      leadEl.hidden = !p.lead; leadEl.textContent = t(p.lead) || '';
      whatHead.hidden = true;
      whatEl.textContent = t(p.text);
      text2El.hidden = !p.more; text2El.textContent = t(p.more) || '';
      noteText = p.note || ''; noteEl.textContent = noteText; noteEl.hidden = false;
      linkEl.hidden = true; linkEl.removeAttribute('href');
    } else {
      leadEl.hidden = false; leadEl.textContent = t(p.lead);
      whatHead.hidden = false;
      whatEl.textContent = t(p.what);
      text2El.hidden = true; text2El.textContent = '';
      noteEl.hidden = true; noteEl.textContent = '';
      linkEl.hidden = false;
      linkEl.textContent = t(p.label);
      linkEl.href = p.url;
      linkEl.className = `tok nt-open-link tok-${p.color}`;
    }
    linksEl.hidden = !p.links; againBtn.hidden = !p.again; faqEl.hidden = !p.faq; cardEl.scrollTop = 0;
    linksEl.innerHTML = (p.links || []).map(([k, text]) => `<a class="tok nt-link" data-contact="${k}" href="${LINKS[k].url}"${k === 'email' ? '' : ' target="_blank" rel="noopener noreferrer"'}>${t(text || LINKS[k].label)}</a>`).join('');
    faqList.innerHTML = (p.faq || []).map(([q, a]) => `<details name="nt-faq"><summary>${t(q)}</summary><p>${typeof a === 'function' ? a() : t(a)}</p></details>`).join('');
    showScreen('inside');
    panelPending = false;
    const top = histEntries[histEntries.length - 1];
    if (top?.layer === 'panel') { /* уже внутри */ }
    else if (histOverlay || top?.layer === 'menu' || top?.layer === 'rules') histReplace('panel');
    else histPush('panel');
    panelEl.classList.add('is-on'); sfx.play('R02', { gain: 0.6 });
    syncInert();
    nameEl.focus({ preventScroll: true });
    return true;
  }
  /** Вход в мир начался: Back с этого момента возвращает на поле, даже пока камера ещё летит. */
  function armProject() {
    if (screen === 'inside' || panelEl.classList.contains('is-on')) return;
    panelPending = true;
    const top = histEntries[histEntries.length - 1];
    if (top?.layer === 'panel') return;
    if (top?.layer === 'menu' || top?.layer === 'rules') histReplace('panel');
    else histPush('panel');
  }

  // Строка под текстом карточки острова: выбранная вещь в Stack, счётчик в Night.
  function setNote(text) {
    noteText = String(text ?? '');
    if (project && !PROJECTS[project.id]) { noteEl.textContent = noteText; noteEl.hidden = false; }
    return noteText;
  }

  // Письмо открывается почтовой программой, а адрес ещё и копируется: программы на компьютере может не быть.
  linksEl.addEventListener('click', (e) => {
    if (e.target.closest('a')?.dataset.contact !== 'email') return;
    navigator.clipboard?.writeText(EMAIL).then(() => setNote(`${EMAIL}, ${t('copied')}`), () => {});
  });
  /** Вещь в мире открывает тот же контакт, что и кнопка карточки. Вызывать из обработчика нажатия. */
  function contact(id) {
    const a = linksEl.querySelector(`[data-contact="${id}"]`);
    if (a) a.click();
    return !!a;
  }

  // Звук: кнопка только показывает состояние, событие sound уходит наружу.
  function setSound(v) {
    soundOn = !!v;
    soundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    soundBtn.setAttribute('aria-label', t(soundOn ? 'Turn sound off' : 'Turn sound on'));
    soundBtn.classList.toggle('is-on', soundOn);
    return soundOn;
  }
  soundBtn.addEventListener('click', () => { setSound(!soundOn); emit('sound', soundOn); });

  // Полный экран: кнопка следует за fullscreenchange, включая выход по Escape.
  const fsEl = document.documentElement;
  const fsOk = typeof fsEl.requestFullscreen === 'function';
  function paintFull() {
    fullBtn.setAttribute('aria-pressed', fullOn ? 'true' : 'false');
    fullBtn.setAttribute('aria-label', t(fullOn ? 'Exit full screen' : 'Enter full screen'));
    fullBtn.classList.toggle('is-on', fullOn);
  }
  function onFullscreenChange() { fullOn = !!document.fullscreenElement; paintFull(); }
  if (fsOk) {
    document.addEventListener('fullscreenchange', onFullscreenChange);
    fullBtn.addEventListener('click', () => {
      const req = document.fullscreenElement ? document.exitFullscreen() : fsEl.requestFullscreen();
      if (req && typeof req.catch === 'function') req.catch(() => {});
    });
  } else {
    fullBtn.hidden = true;
    fullBtn.setAttribute('aria-hidden', 'true');
  }
  paintFull();

  function closeProject({ focusBack = true, fromHistory = false } = {}) {
    if (screen !== 'inside' && !panelEl.classList.contains('is-on')) return false;
    const opener = panelOpener;
    panelPending = false;
    if (!fromHistory) histConsume('panel');
    panelEl.classList.remove('is-on');
    showScreen('board');
    panelOpener = null;
    if (focusBack) {
      const target = usable(opener) ? opener : (usable(rollBtn) ? rollBtn : projectsBtn);
      if (usable(target)) target.focus({ preventScroll: true });
    }
    return true;
  }

  function openRules() {
    if (rulesOpen) return false;
    let fromMenu = false;
    if (menuOpen) {
      const top = histEntries[histEntries.length - 1];
      fromMenu = top?.layer === 'menu';
      closeMenu({ keepHistory: fromMenu });
    }
    const ae = document.activeElement;
    rulesOpener = usable(ae) && root.contains(ae) && !panelEl.contains(ae) ? ae : rulesBtn;
    rulesOpen = true;
    rulesEl.classList.add('is-on'); sfx.play('R02', { gain: 0.8 });
    rulesEl.inert = false;
    const top = histEntries[histEntries.length - 1];
    if (top?.layer === 'rules') { /* уже верх */ }
    else if (fromMenu || top?.layer === 'menu') histReplace('rules');
    else histPush('rules');
    syncInert();
    rulesTitle.focus({ preventScroll: true });
    return true;
  }

  function closeRules({ focusBack = true, fromHistory = false, keepHistory = false } = {}) {
    if (!rulesOpen) return false;
    const opener = rulesOpener;
    rulesOpen = false;
    rulesEl.classList.remove('is-on'); rulesEl.inert = true;
    rulesOpener = null;
    if (!fromHistory && !keepHistory) histConsume('rules');
    syncInert();
    emit('rulesclose');
    if (focusBack) {
      const target = usable(opener) ? opener : (screen === 'board' ? rulesBtn : null);
      if (target) target.focus({ preventScroll: true });
    }
    return true;
  }

  function focusMenuItem(index) {
    const n = menuItems.length;
    if (!n) return;
    const el = menuItems[((index % n) + n) % n];
    el.focus({ preventScroll: true });
    if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }
  function openMenu(index = 0) {
    if (rulesOpen) return;
    if (menuOpen) { focusMenuItem(index); return; }
    menuOpen = true;
    menuEl.classList.add('is-on'); sfx.play('R02', { gain: 0.6, rate: 1.1 });
    projectsBtn.setAttribute('aria-expanded', 'true');
    placeMenu();
    histPush('menu');
    syncInert();
    focusMenuItem(index);
  }
  function closeMenu({ focusBtn = false, fromHistory = false, keepHistory = false } = {}) {
    if (!menuOpen) return;
    menuOpen = false;
    menuEl.classList.remove('is-on');
    projectsBtn.setAttribute('aria-expanded', 'false');
    if (!fromHistory && !keepHistory) histConsume('menu');
    syncInert();
    if (focusBtn) projectsBtn.focus({ preventScroll: true });
  }
  function chooseProject(id) {
    closeMenu({ focusBtn: true, keepHistory: true });
    emit('go', id);
  }
  function handleExit() {
    if (!closeProject()) return;
    emit('exit');
  }

  // Нажатия на кнопки.
  root.addEventListener('click', (e) => { const b = e.target.closest?.('button, a, summary'); if (b && !b.disabled) sfx.play('R01', { gain: 0.7 }); }, true); // раньше самих действий: переключатель звука ещё слышно
  openBtn.addEventListener('click', () => emit('start'));
  rollBtn.addEventListener('click', () => emit('roll'));
  rulesBtn.addEventListener('click', () => { openRules(); emit('rules'); });
  skipBtn.addEventListener('click', () => emit('skip'));
  backBtn.addEventListener('click', handleExit);
  againBtn.addEventListener('click', () => { if (closeProject()) emit('again'); });
  closeBtn.addEventListener('click', () => closeRules());
  backdropEl.addEventListener('click', () => closeRules());
  projectsBtn.addEventListener('click', () => { if (menuOpen) closeMenu({ focusBtn: true }); else openMenu(0); });
  projectsBtn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); openMenu(0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); openMenu(menuItems.length - 1); }
  });
  for (const item of menuItems) item.addEventListener('click', () => chooseProject(item.dataset.go));
  menuEl.addEventListener('keydown', (e) => {
    const n = menuItems.length, i = menuItems.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); focusMenuItem(i < 0 ? 0 : i + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusMenuItem(i < 0 ? n - 1 : i - 1); }
    else if (e.key === 'Home') { e.preventDefault(); focusMenuItem(0); }
    else if (e.key === 'End') { e.preventDefault(); focusMenuItem(n - 1); }
    else if (e.key === 'Tab') {
      e.preventDefault(); closeMenu();
      (e.shiftKey ? projectsBtn : rulesBtn).focus({ preventScroll: true });
    }
  });

  function onDocPointer(e) {
    if (menuOpen && !menuWrap.contains(e.target)) closeMenu();
  }
  function onDocKey(e) {
    if (e.key === 'Escape') {
      if (menuOpen) { e.preventDefault(); closeMenu({ focusBtn: true }); return; }
      if (rulesOpen) { e.preventDefault(); closeRules(); return; }
      if (screen === 'inside') { e.preventDefault(); handleExit(); }
      return;
    }
    if (rulesOpen && e.key === 'Tab') {
      e.preventDefault();
      // Ссылки внутри закрытого списка тоже имеют размеры из-за плавного раскрытия, но фокус туда не пускаем.
      const items = [...sheetEl.querySelectorAll('button, a[href], summary')].filter((el) => {
        const d = el.closest('details');
        const closedContent = !!d && !d.open && !(el.tagName === 'SUMMARY' && el.parentElement === d);
        return !closedContent && !el.closest('[hidden]') && !el.closest('[inert]') && el.getClientRects().length > 0;
      });
      const n = items.length;
      if (!n) return;
      const i = items.indexOf(document.activeElement);
      const next = e.shiftKey ? (i <= 0 ? n - 1 : i - 1) : (i < 0 || i >= n - 1 ? 0 : i + 1);
      items[next].focus({ preventScroll: true });
      items[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  document.addEventListener('pointerdown', onDocPointer);
  document.addEventListener('keydown', onDocKey);
  const onMusic = (e) => { if (typeof e.detail === 'boolean' && e.detail !== soundOn) setSound(e.detail); };
  document.addEventListener('nt-music', onMusic);

  function destroy() {
    document.removeEventListener('pointerdown', onDocPointer);
    document.removeEventListener('keydown', onDocKey);
    document.removeEventListener('nt-music', onMusic);
    if (histOk) removeEventListener('popstate', onPopState);
    if (fsOk) document.removeEventListener('fullscreenchange', onFullscreenChange);
    if (cornerRO) cornerRO.disconnect();
    cornerMO.disconnect();
    if (barRO) barRO.disconnect();
    menuMO.disconnect();
    removeEventListener('resize', placeSkip);
    removeEventListener('resize', placeMenu);
    corner.remove();
    if (liveTimer) { clearTimeout(liveTimer); liveTimer = 0; }
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = 0; }
    if (toastClear) { clearTimeout(toastClear); toastClear = 0; }
    handlers.clear();
    root.remove();
    if (ownStyle && !document.querySelector('.nt-ui')) styleEl.remove();
  }

  return { root, on, setScreen, setBusy, setHolding, setDiving, say, roll, openProject, armProject, closeProject, openRules, closeRules, setNote, contact, setSound, setGo, setPokes, destroy };
}
