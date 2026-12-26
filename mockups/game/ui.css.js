// Стили слоя интерфейса. Шрифт Dela Gothic One (латинский сабсет) встроен сборкой как dataurl.
import font from './assets/ui-dela.woff2';
import fontRu from './assets/ui-dela-ru.woff2';

export default `
@font-face{font-family:"Dela";src:url("${font}") format("woff2");font-weight:400;font-style:normal;font-display:block}
@font-face{font-family:"Dela";src:url("${fontRu}") format("woff2");font-weight:400;font-style:normal;font-display:block;unicode-range:U+0400-04FF,U+AB,U+BB,U+2014}

/* Корень слоя: прозрачен для мыши, кнопки ловят нажатия сами. */
.nt-ui{--paper:#f1e2c4;--paper-hi:#fff6e0;--ink:#1d120b;--ink-soft:#5a4130;--red:#cf2f17;--blue:#1f4fc9;--green:#0b6b4a;--yellow:#f0b429;--red-edge:#8b1b0a;--blue-edge:#123589;--green-edge:#064530;--yellow-edge:#a67610;--paper-edge:#bfa87c;--ink-edge:#000;--head:"Dela","Arial Black",Impact,sans-serif;--body:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;--serif:Georgia,"Book Antiqua",Palatino,serif;--ease-out:cubic-bezier(.16,.8,.3,1);--ease-in:cubic-bezier(.45,0,.9,.6);--t-in:220ms;--t-out:140ms;--ring:#f0b429;
 position:fixed;left:0;top:0;width:100%;height:100vh;height:100dvh;z-index:20;pointer-events:none;color:var(--ink);font:400 16px/1.5 var(--body);-webkit-tap-highlight-color:transparent;text-rendering:optimizeLegibility}
.nt-ui *,.nt-ui *::before,.nt-ui *::after{box-sizing:border-box}
.nt-ui [inert]{pointer-events:none}
.nt-ui [hidden]{display:none!important}
.nt-ui h1,.nt-ui h2,.nt-ui h3{font-family:var(--head);font-weight:400;letter-spacing:0;margin:0}
.nt-ui p{margin:0}

/* Жетоны-кнопки: плотный цвет, тёмный нижний край 2px, радиус 10px, высота от 48px. */
.nt-ui .tok{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:48px;padding:0 18px;border:0;border-radius:10px;font:400 15px/1.15 var(--head);color:var(--tok-fg,var(--ink));background:var(--tok-bg,var(--paper));box-shadow:0 2px 0 var(--tok-edge,var(--paper-edge));cursor:pointer;text-decoration:none;text-align:center;white-space:nowrap;pointer-events:auto;touch-action:manipulation;user-select:none;-webkit-user-select:none;transition:transform 120ms var(--ease-out),box-shadow 120ms var(--ease-out)}
.nt-ui .tok:hover{transform:translateY(-1px);box-shadow:0 3px 0 var(--tok-edge,var(--paper-edge))}
.nt-ui .tok:active{transform:translateY(1px);box-shadow:0 1px 0 var(--tok-edge,var(--paper-edge))}
.nt-ui .tok:focus-visible{outline:3px solid var(--ring);outline-offset:3px;box-shadow:0 0 0 7px var(--ink),0 2px 0 var(--tok-edge,var(--paper-edge))}
.nt-ui .tok-red{--tok-bg:var(--red);--tok-fg:var(--paper-hi);--tok-edge:var(--red-edge)}
.nt-ui .tok-blue{--tok-bg:var(--blue);--tok-fg:var(--paper-hi);--tok-edge:var(--blue-edge)}
.nt-ui .tok-green{--tok-bg:var(--green);--tok-fg:var(--paper-hi);--tok-edge:var(--green-edge)}
.nt-ui .tok-yellow{--tok-bg:var(--yellow);--tok-fg:var(--ink);--tok-edge:var(--yellow-edge)}
.nt-ui .tok-paper{--tok-bg:var(--paper);--tok-fg:var(--ink);--tok-edge:var(--paper-edge)}
.nt-ui .tok-ink{--tok-bg:var(--ink);--tok-fg:var(--paper);--tok-edge:var(--ink-edge)}
/* Фишки меню из дерева и фетра: стежок по краю, радиус и нижний край жетона прежние. */
.nt-ui .nt-open,.nt-ui .nt-roll,.nt-ui .nt-projects,.nt-ui .nt-rules-btn,.nt-ui .nt-open-link,.nt-ui .nt-back{position:relative;gap:8px}
.nt-ui .nt-roll{--tok-bg:#8a4f24;--tok-fg:#fff6e0;--tok-edge:#4a2810}
.nt-ui .nt-projects{--tok-bg:#f1e2c4;--tok-fg:#1d120b;--tok-edge:#bfa87c}
.nt-ui .nt-rules-btn{--tok-bg:#f0b429;--tok-fg:#1d120b;--tok-edge:#a67610}
.nt-ui .nt-open{--tok-bg:#cf2f17;--tok-fg:#fff6e0;--tok-edge:#8b1b0a}
.nt-ui .nt-open::after,.nt-ui .nt-roll::after,.nt-ui .nt-projects::after,.nt-ui .nt-rules-btn::after,.nt-ui .nt-open-link::after,.nt-ui .nt-back::after{content:"";position:absolute;inset:4px;border:1.5px dashed rgba(255,246,224,.42);border-radius:6px;pointer-events:none}
.nt-ui .nt-projects::after,.nt-ui .nt-rules-btn::after,.nt-ui .nt-card[data-project="na-sluh"] .nt-back::after{border-color:rgba(29,18,11,.32)}
.nt-ui .tok .nt-ic{flex:none;display:block;width:24px;height:24px}
.nt-ui .nt-close .nt-ic{width:20px;height:20px}

/* Угловые кнопки: звук и полный экран. Стоят рядом с корнем, видны на всех экранах. */
.nt-corner{position:fixed;top:calc(10px + env(safe-area-inset-top));right:calc(10px + env(safe-area-inset-right));z-index:30;display:flex;gap:6px;pointer-events:none}
.nt-corner [hidden]{display:none!important}
.nt-cbtn,.nt-lang{appearance:none;-webkit-appearance:none;pointer-events:auto;position:relative;width:46px;height:46px;min-width:46px;min-height:46px;padding:0;border:0;border-radius:12px;background:#8a4f24;color:#fff6e0;box-shadow:0 2px 0 #4a2810,inset 0 0 0 2px rgba(255,246,224,.12);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;transition:transform 120ms cubic-bezier(.16,.8,.3,1),box-shadow 120ms cubic-bezier(.16,.8,.3,1)}
.nt-cbtn::after,.nt-lang::after{content:"";position:absolute;inset:4px;border:1.5px dashed rgba(255,246,224,.4);border-radius:8px;pointer-events:none}
.nt-cbtn:hover,.nt-lang:hover{transform:translateY(-1px);box-shadow:0 3px 0 #4a2810,inset 0 0 0 2px rgba(255,246,224,.12)}
.nt-cbtn:active,.nt-lang:active{transform:translateY(1px);box-shadow:0 1px 0 #4a2810}
.nt-cbtn:focus-visible,.nt-lang:focus-visible{outline:3px solid #f0b429;outline-offset:3px;box-shadow:0 0 0 7px #1d120b,0 2px 0 #4a2810}
.nt-lang{display:grid;place-content:center;box-sizing:border-box;font:400 14px/1 "Dela",sans-serif;letter-spacing:.02em;text-decoration:none}
.nt-cbtn .nt-ic{display:block;width:32px;height:32px}
.nt-cbtn[aria-pressed="false"] .nt-snd-on{display:none}
.nt-cbtn[aria-pressed="true"] .nt-snd-off{display:none}
.nt-cbtn[aria-pressed="false"] .nt-fs-exit{display:none}
.nt-cbtn[aria-pressed="true"] .nt-fs-enter{display:none}

/* Озвучка ходов и кубиков для читалок. */
.nt-live{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0}
/* Та же строка на экране: бумажная плашка под угловыми кнопками. */
.nt-toast{position:absolute;left:0;right:0;top:calc(68px + env(safe-area-inset-top));z-index:8;width:max-content;max-width:calc(100vw - 24px);margin:0 auto;padding:10px 16px;background:var(--paper-hi);color:var(--ink);border:2px solid var(--ink);border-radius:12px;box-shadow:0 3px 0 rgba(0,0,0,.42);font:400 15px/1.25 var(--head);text-align:center;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity var(--t-out) var(--ease-in),transform var(--t-out) var(--ease-in)}
.nt-toast::after{content:"";position:absolute;inset:4px;border:1.5px dashed rgba(29,18,11,.28);border-radius:6px;pointer-events:none}
.nt-toast.is-on{opacity:1;transform:none;transition:opacity 180ms var(--ease-out),transform 180ms var(--ease-out)}

/* Экраны: появление 220 мс, уход 140 мс, только прозрачность и сдвиг. */
.nt-screen{position:absolute;inset:0;pointer-events:none;opacity:0;transform:translateY(14px);transition:opacity var(--t-out) var(--ease-in),transform var(--t-out) var(--ease-in)}
.nt-screen.is-on{opacity:1;transform:none;transition:opacity var(--t-in) var(--ease-out),transform var(--t-in) var(--ease-out)}

/* Нижняя безопасная зона: закрытая коробка. */
.nt-dock{position:absolute;left:0;right:0;bottom:calc(18px + env(safe-area-inset-bottom));display:flex;justify-content:center;padding-left:calc(14px + env(safe-area-inset-left));padding-right:calc(14px + env(safe-area-inset-right));pointer-events:none}
.nt-ui .nt-open{min-height:56px;padding:0 28px;font-size:18px;max-width:100%}

/* Нижняя панель поля. */
.nt-bar{position:absolute;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));width:min(720px,calc(100vw - 20px));transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:10px;pointer-events:none}
.nt-dice{display:none;gap:10px;align-items:center;justify-content:center;pointer-events:none}
.nt-bar.has-dice .nt-dice{display:flex}
.nt-die{width:42px;height:42px;padding:6px;border-radius:10px;background:var(--paper-hi);border:2px solid var(--ink);box-shadow:0 2px 0 rgba(0,0,0,.45);display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);gap:2px;animation:nt-die-in 200ms var(--ease-out) both}
.nt-die i{display:block;border-radius:50%}
.nt-die i.on{background:var(--ink)}
.nt-bar.has-dice .nt-die:nth-child(2){animation-delay:40ms}
@keyframes nt-die-in{from{opacity:0;transform:scale(.8) translateY(6px)}to{opacity:1;transform:none}}
.nt-row{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;pointer-events:none}
.nt-row>*{pointer-events:auto}
.nt-ui .nt-roll{min-height:54px;padding:0 24px;font-size:17px}

/* Меню островов раскрывается вверх над кнопкой. */
.nt-menu-wrap{position:relative;display:flex}
.nt-menu{position:absolute;left:0;bottom:calc(100% + 10px);min-width:216px;max-height:calc(100dvh - 120px);overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:4px;padding:8px;background:var(--paper);border:2px solid var(--ink);border-radius:12px;box-shadow:0 4px 0 rgba(0,0,0,.42);opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity 120ms var(--ease-in),transform 120ms var(--ease-in);z-index:5}
.nt-bar:has(.nt-menu.is-on){z-index:9}
.nt-menu.is-on{opacity:1;transform:none;pointer-events:auto;transition:opacity 180ms var(--ease-out),transform 180ms var(--ease-out)}
.nt-menu-head{flex:none;padding:6px 12px 2px;font:700 11px/1.2 var(--body);letter-spacing:.05em;color:var(--ink-soft);pointer-events:none;user-select:none;-webkit-user-select:none}
.nt-menu-head:first-child{padding-top:2px}
.nt-menu-head:not(:first-child){margin-top:2px;padding-top:8px;border-top:1px dashed var(--paper-edge)}
.nt-ui .nt-mi{appearance:none;-webkit-appearance:none;flex:none;display:flex;align-items:center;width:100%;min-height:46px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:var(--ink);font:600 15px/1.2 var(--body);text-align:left;cursor:pointer;pointer-events:auto;transition:background 120ms var(--ease-out),color 120ms var(--ease-out)}
.nt-ui .nt-mi:hover{background:var(--ink);color:var(--paper)}
.nt-ui .nt-mi:focus-visible{outline:3px solid var(--ring);outline-offset:2px;box-shadow:0 0 0 7px var(--ink);background:var(--ink);color:var(--paper)}

/* Пропуск показывается только во время занятости; стоит слева от угловых кнопок. */
.nt-ui .nt-skip{position:absolute;top:calc(12px + env(safe-area-inset-top));right:calc(168px + env(safe-area-inset-right));z-index:6;pointer-events:none;opacity:0;transform:translateY(-8px);transition:opacity var(--t-out) var(--ease-in),transform var(--t-out) var(--ease-in)}
.nt-ui .nt-skip.is-on{pointer-events:auto;opacity:1;transform:none;transition:opacity 200ms var(--ease-out),transform 200ms var(--ease-out)}
/* Листок правил в руках: кнопки поля убраны, «Put it back» стоит сбоку от листка. */
.nt-bar{transition:opacity 180ms var(--ease-out)}
.nt-ui.is-holding .nt-bar,.nt-ui.is-diving .nt-bar{opacity:0;visibility:hidden;transition:opacity 180ms var(--ease-out),visibility 0s 180ms}
.nt-ui.is-holding .nt-skip{min-height:52px;padding:0 22px;font-size:17px}
@media (max-width:420px){.nt-ui.is-holding .nt-skip{padding:0 12px;font-size:15px}}

/* Клавиатурные списки: скрыты, пока на них нет фокуса; кнопка в стиле жетонов. */
.nt-keys{position:fixed;left:calc(12px + env(safe-area-inset-left));top:calc(12px + env(safe-area-inset-top));z-index:26;max-width:calc(100vw - 24px);pointer-events:none}
.nt-keys-go,.nt-keys-poke{display:flex;flex-direction:column;align-items:flex-start;gap:6px;pointer-events:none}
.nt-keys [hidden]{display:none!important}
.nt-ui .nt-key{position:absolute;left:0;top:0;width:1px;height:1px;min-height:0;padding:0;margin:-1px;border:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;opacity:0;pointer-events:none}
.nt-ui .nt-key:focus{position:relative;width:auto;height:auto;min-height:48px;margin:0;padding:9px 16px;overflow:visible;clip:auto;clip-path:none;white-space:normal;opacity:1;pointer-events:auto;outline:3px solid var(--ring);outline-offset:3px;box-shadow:0 0 0 7px var(--ink),0 2px 0 var(--tok-edge,var(--paper-edge))}
@media (max-width:560px){.nt-keys{top:calc(70px + env(safe-area-inset-top))}}

/* Панель проекта: на компьютере карточка в правой трети. */
.nt-panel{position:absolute;top:0;right:0;bottom:0;width:min(400px,33.333vw);padding:20px 20px 20px 0;display:flex;align-items:center;justify-content:flex-end;pointer-events:none;z-index:3}
.nt-card{pointer-events:none;width:100%;max-height:100%;overflow-y:auto;overscroll-behavior:contain;background:var(--paper);color:var(--ink);border:2px solid var(--ink);border-top:6px solid var(--accent,var(--red));border-radius:14px;padding:20px 20px 22px;box-shadow:0 4px 0 rgba(0,0,0,.42);opacity:0;transform:translateX(36px);transition:opacity 150ms var(--ease-in),transform 150ms var(--ease-in);outline:none}
.nt-panel.is-on .nt-card{pointer-events:auto;opacity:1;transform:none;transition:opacity 230ms var(--ease-out),transform 230ms var(--ease-out)}
.nt-ui .nt-name{font-size:clamp(26px,2.6vw,34px);line-height:1.05;color:var(--accent,var(--red));margin-bottom:8px;outline:none}
.nt-ui .nt-lead{font:700 19px/1.28 var(--body);letter-spacing:-.01em}
.nt-ui .nt-what{font:700 14px/1.2 var(--body);color:var(--ink-soft);margin-top:16px}
.nt-ui .nt-what-text{margin-top:4px;font:400 16px/1.5 var(--body)}
.nt-ui .nt-what[hidden]+.nt-what-text{margin-top:0}
.nt-ui .nt-lead:not([hidden])~.nt-what[hidden]+.nt-what-text{margin-top:8px}
.nt-ui .nt-text2{margin-top:10px;font:400 16px/1.5 var(--body)}
.nt-ui .nt-note{min-height:1.5em;margin-top:10px;font:700 16px/1.5 var(--body);color:var(--ink)}
.nt-actions{display:flex;flex-direction:column;gap:10px;margin-top:18px}
.nt-ui .nt-actions .tok{width:100%;white-space:normal;padding:8px 12px;font-size:14px;min-height:48px}
.nt-links{display:grid;grid-template-columns:1fr;gap:10px;margin-top:14px}
.nt-ui .nt-links .tok{position:relative;white-space:normal;padding:8px 12px;font-size:14px}
.nt-ui .nt-links .tok::after,.nt-ui .nt-again::after{content:"";position:absolute;inset:4px;border:1.5px dashed rgba(255,246,224,.42);border-radius:6px;pointer-events:none}
.nt-ui .nt-again{position:relative}
.nt-ui .nt-again::after{border-color:rgba(29,18,11,.32)}
.nt-ui .nt-link{--tok-bg:var(--blue);--tok-fg:var(--paper-hi);--tok-edge:var(--blue-edge)}
/* Финиш: контакты стоят сразу под заголовком, на телефоне они видны без прокрутки. */
.nt-card[data-project="finish"]{display:flex;flex-direction:column}
.nt-card[data-project="finish"]>*{flex:none;order:3}
.nt-card[data-project="finish"] .nt-name{order:0}
.nt-card[data-project="finish"] .nt-lead,.nt-card[data-project="finish"] .nt-links{order:1}
.nt-card[data-project="finish"] .nt-note{order:2;overflow-wrap:anywhere}
.nt-card[data-project="finish"] .nt-links{grid-template-columns:1fr 1fr}
.nt-ui .nt-link[data-contact="github"]{--tok-bg:#262a5e;--tok-edge:#12143a}
.nt-ui .nt-link[data-contact="email"]{--tok-bg:var(--red);--tok-edge:var(--red-edge)}
.nt-ui .nt-link[data-contact="resume"]{--tok-bg:var(--green);--tok-edge:var(--green-edge)}
/* Шутка с полки занимает до трёх строк: место под неё держится заранее, карточка не прыгает. */
.nt-card[data-project="chore"] .nt-note{min-height:4.5em}
.nt-faq{margin-top:18px;padding-top:14px;border-top:2px dashed var(--paper-edge)}
.nt-ui .nt-faq h3{font-size:18px;line-height:1.1;margin-bottom:4px}
.nt-faq summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:10px;min-height:44px;border-radius:6px;font:700 16px/1.3 var(--body)}
.nt-faq summary::-webkit-details-marker{display:none}
.nt-faq summary::before{content:"";flex:none;width:8px;height:8px;margin-left:2px;border-right:2px solid var(--ink);border-bottom:2px solid var(--ink);transform:rotate(-45deg);transition:transform 420ms cubic-bezier(.45,0,.25,1)}
.nt-faq details[open] summary::before{transform:rotate(45deg)}
.nt-faq summary:focus-visible,.nt-faq a:focus-visible{outline:3px solid var(--ring);outline-offset:-1px;box-shadow:0 0 0 2px var(--ink)}
.nt-faq details p{padding:0 0 10px 20px;font:400 16px/1.5 var(--body)}
.nt-faq a{padding:2px 0;color:var(--ink);text-decoration:underline;text-underline-offset:2px}
.nt-card[data-project="prepka"]{--accent:#cf2f17}
.nt-card[data-project="remotable"]{--accent:#1f4fc9}
.nt-card[data-project="na-sluh"]{--accent:#946508}
.nt-card[data-project="stack"]{--accent:#0b6b4a}
.nt-card[data-project="night"]{--accent:#262a5e}
.nt-card[data-project="bishkek"]{--accent:#f2a48f}
.nt-card[data-project="bishkek"] .nt-name{color:var(--ink)}
.nt-card[data-project="chore"]{--accent:#a8492f}
.nt-card[data-project="finish"]{--accent:#cf2f17}
.nt-card[data-project="chore"] .nt-back{--tok-bg:#a8492f;--tok-fg:#fff6e0;--tok-edge:#6a2a18}
.nt-card[data-project="finish"] .nt-back{--tok-bg:#1d120b;--tok-fg:#fff6e0;--tok-edge:#000}
/* Внутри острова его кнопка окрашена в цвет острова; текст держит контраст не ниже 4.5:1. */
.nt-card[data-project="stack"] .nt-back{--tok-bg:#0b6b4a;--tok-fg:#fff6e0;--tok-edge:#064530}
.nt-card[data-project="night"] .nt-back{--tok-bg:#262a5e;--tok-fg:#fff6e0;--tok-edge:#12143a}
.nt-card[data-project="bishkek"] .nt-back{--tok-bg:#f2a48f;--tok-fg:#1d120b;--tok-edge:#a85a45}
.nt-card[data-project="prepka"] .nt-back{--tok-bg:#cf2f17;--tok-fg:#fff6e0;--tok-edge:#8b1b0a}
.nt-card[data-project="remotable"] .nt-back{--tok-bg:#1f4fc9;--tok-fg:#fff6e0;--tok-edge:#123589}
.nt-card[data-project="na-sluh"] .nt-back{--tok-bg:#f0b429;--tok-fg:#1d120b;--tok-edge:#a67610}

/* Лист правил: бумажный диалог, прокрутка внутри. */
.nt-rules{position:absolute;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;padding:calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left));pointer-events:none;opacity:0;transition:opacity var(--t-out) var(--ease-in)}
.nt-rules.is-on{opacity:1;transition:opacity var(--t-in) var(--ease-out)}
.nt-backdrop{position:absolute;inset:0;background:rgba(29,18,11,.62);pointer-events:none}
.nt-rules.is-on .nt-backdrop{pointer-events:auto}
.nt-sheet{position:relative;width:min(760px,100%);max-height:100%;display:flex;flex-direction:column;background:var(--paper);color:var(--ink);border:2px solid var(--ink);border-radius:14px;box-shadow:0 5px 0 rgba(0,0,0,.42);pointer-events:none;opacity:0;transform:translateY(18px);overflow:hidden;outline:none;transition:opacity 140ms var(--ease-in),transform 140ms var(--ease-in)}
.nt-rules.is-on .nt-sheet{pointer-events:auto;opacity:1;transform:none;transition:opacity 240ms var(--ease-out),transform 240ms var(--ease-out)}
.nt-sheet-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:22px 24px 16px;border-bottom:3px solid var(--ink)}
.nt-ui .nt-sheet-head h1{font-size:clamp(30px,4.6vw,56px);line-height:1;color:var(--red);outline:none}
.nt-ui .nt-sheet-head .tok{flex:none;min-height:46px;padding:0 16px;font-size:14px}
.nt-sheet-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scroll-padding:14px 0;padding:18px 24px 26px}
.nt-ui .nt-intro{font:700 17px/1.45 var(--body)}
.nt-rules-grid{display:grid;grid-template-columns:1fr 1fr;gap:22px 32px;margin-top:16px;padding-top:18px;border-top:3px solid var(--ink)}
.nt-ui .nt-sheet h2{font-size:24px;line-height:1.1;color:var(--red);margin-bottom:8px}
.nt-ui .nt-sheet section p,.nt-ui .nt-sheet section li{font:400 17px/1.45 var(--serif)}
.nt-islands{list-style:none;display:flex;flex-wrap:wrap;gap:8px 18px;margin:10px 0 0;padding:0}
.nt-ui .nt-islands li{display:inline-flex;align-items:center;gap:8px;font:700 16px/1.2 var(--body)}
.nt-islands li::before{content:"";display:block;width:12px;height:12px;border-radius:3px;background:var(--dot);border:1.5px solid var(--ink)}
.nt-boxlist{margin:0;padding:0 0 0 20px}
.nt-win{margin-top:22px;padding-top:18px;border-top:3px solid var(--ink)}
.nt-credits{margin-top:20px;padding-top:12px;border-top:2px dashed var(--paper-edge);font:400 12px/1.5 var(--body);color:var(--ink-soft)}
.nt-credits summary{cursor:pointer;list-style:none;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 4px;border-radius:6px;font:700 13px/1.2 var(--body);color:var(--ink)}
.nt-credits summary::-webkit-details-marker{display:none}
.nt-credits summary::before{content:"";width:8px;height:8px;border-right:2px solid var(--ink);border-bottom:2px solid var(--ink);transform:rotate(-45deg);transition:transform 420ms cubic-bezier(.45,0,.25,1)}
.nt-credits[open] summary::before{transform:rotate(45deg)}
.nt-credits:not([open]) .nt-credits-body{display:none}
/* Раскрытие списков: высота едет от нуля до содержимого и обратно, текст проявляется.
   Открытие и закрытие идут одной кривой с мягким стартом, чтобы при смене вопроса карточка не дёргалась.
   Браузеры без interpolate-size и ::details-content просто открывают список сразу. */
@supports (interpolate-size: allow-keywords){
 .nt-ui{interpolate-size:allow-keywords}
 .nt-faq details::details-content,.nt-credits::details-content{height:0;overflow:clip;opacity:0;transition:height 420ms cubic-bezier(.45,0,.25,1),opacity 420ms cubic-bezier(.45,0,.25,1),content-visibility 420ms allow-discrete}
 .nt-credits .nt-credits-body{transition:display 420ms allow-discrete}
 .nt-faq details[open]::details-content,.nt-credits[open]::details-content{height:auto;opacity:1}
}
.nt-credits summary:focus-visible{outline:3px solid var(--ring);outline-offset:2px;box-shadow:0 0 0 6px var(--ink)}
.nt-credits p{margin:6px 0 0}
.nt-credits ul{margin:4px 0 0;padding:0 0 0 16px}
.nt-credits li{margin:2px 0}
.nt-credits a{padding:4px 0;color:var(--ink);text-decoration:underline;text-underline-offset:2px}
.nt-credits a:hover{color:var(--red)}
.nt-credits a:focus-visible{outline:2px solid var(--ring);outline-offset:2px}

/* Высокая карточка финиша не заходит под угловые кнопки; на низком широком экране так же стоят все острова. */
@media (min-width:761px){
 .nt-card[data-project="finish"]{max-height:calc(100% - 46px);margin-top:46px}
 .nt-faq summary{min-height:38px}
}
@media (min-width:761px) and (max-height:560px){
 .nt-card{max-height:calc(100% - 46px);margin-top:46px}
}

/* Узкий экран: панель проекта становится нижним листом не выше 46dvh. */
@media (max-width:760px){
 .nt-panel{top:auto;left:0;right:0;bottom:0;width:auto;padding:0;align-items:flex-end;justify-content:stretch}
 .nt-card{max-height:46vh;max-height:46dvh;border-radius:16px 16px 0 0;border-bottom:0;padding:16px calc(16px + env(safe-area-inset-right)) calc(16px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left));transform:translateY(100%);transition:opacity 150ms var(--ease-in),transform 150ms var(--ease-in)}
 .nt-panel.is-on .nt-card{transform:none;opacity:1;transition:opacity 230ms var(--ease-out),transform 230ms var(--ease-out)}
 .nt-sheet-head{padding:16px 16px 12px}
 .nt-sheet-body{padding:14px 16px calc(18px + env(safe-area-inset-bottom))}
}

/* Планшет стоймя: карточка снизу по центру, шириной до 600 px, с отступом от нижнего края. */
@media (min-width:600px) and (orientation:portrait){
 .nt-panel{top:auto;left:0;right:0;bottom:0;width:auto;padding:0 20px calc(16px + env(safe-area-inset-bottom));align-items:flex-end;justify-content:center;pointer-events:none}
 .nt-card{width:min(600px,100%);max-height:38vh;max-height:38dvh;border-radius:14px;border-bottom:2px solid var(--ink);padding:20px 20px 22px;transform:translateY(24px)}
 .nt-panel.is-on .nt-card{transform:none}
 .nt-card[data-project="finish"]{max-height:38vh;max-height:38dvh;margin-top:0}
}
@media (max-width:640px){
 .nt-rules-grid{grid-template-columns:1fr;gap:18px}
}
@media (max-width:1030px){
 .nt-sheet-head{padding-right:calc(16px + 156px + env(safe-area-inset-right))}
}
@media (max-width:560px){
 .nt-rules{align-items:flex-start;padding-top:calc(66px + env(safe-area-inset-top))}
 .nt-sheet-head{gap:10px;padding:16px 16px 12px}
 .nt-ui .nt-sheet-head h1{flex:1 1 auto;min-width:0;max-width:none;font-size:27px}
 .nt-ui .nt-sheet-head .nt-close{align-self:center;padding:0 12px}
}
@media (max-width:360px){
 .nt-ui .nt-sheet-head h1{font-size:23px}
}
@media (max-width:560px){
 .nt-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
 .nt-ui .nt-roll{grid-column:1/-1;width:100%}
 .nt-menu-wrap{width:100%}
 /* меню открывается над кнопкой броска, а не поверх неё */
 .nt-menu{bottom:calc(100% + 74px);max-height:calc(100dvh - 196px)}
 .nt-ui .nt-menu-wrap>.tok,.nt-ui .nt-rules-btn{width:100%;padding:0 10px}
}

/* Без движения: только прозрачность. */
/* низкий экран: все восемь островов видны без прокрутки, «Финиш» с контактами не прячется */
@media (max-height:700px){
 .nt-menu{gap:0;padding:6px}
 .nt-mi{min-height:36px}
}
@media (max-height:500px){
 .nt-menu{display:block;columns:2;width:400px;max-width:calc(100vw - 20px)}
 .nt-menu-head{break-after:avoid}
}
/* Уже 300 px бывает только при увеличении страницы (телефон на 200%): кнопки и пункты встают в столбец и переносятся. */
@media (max-width:300px){
 .nt-row{grid-template-columns:minmax(0,1fr)}
 .nt-ui .nt-row .tok{white-space:normal;padding:6px 10px}
 .nt-menu{display:flex;columns:auto;width:auto;right:0;min-width:0;max-width:none}
 .nt-toast{top:calc(118px + env(safe-area-inset-top))}
 .nt-ui .nt-open{white-space:normal;padding:6px 12px}
 .nt-ui .nt-name{font-size:21px}
 .nt-card[data-project="finish"] .nt-links{grid-template-columns:1fr}
 .nt-sheet-head{flex-wrap:wrap}
 .nt-ui .nt-sheet-head h1{flex-basis:100%}
 .nt-ui .nt-sheet h2{font-size:19px}
}
@media (prefers-reduced-motion:reduce){
 .nt-screen,.nt-menu,.nt-panel .nt-card,.nt-rules,.nt-sheet,.nt-skip,.nt-toast{transition-property:opacity!important;transition-duration:180ms!important;transform:none!important}
 .nt-die{animation:none!important}
 .nt-cbtn,.nt-lang{transition:none!important}
 .nt-faq summary::before,.nt-credits summary::before{transition:none!important}
 .nt-faq details::details-content,.nt-credits::details-content,.nt-credits .nt-credits-body{transition:none!important}
}

/* Телефон боком: низкий широкий экран. Кнопки поля — тонкий ряд слева вверху, меню островов — строка внизу
   (при нехватке ширины переносится на две); камера поля держит поле, лист правил и кубики между ними (stage.js). */
@media (max-height:520px) and (min-aspect-ratio:16/10){
 .nt-bar{left:calc(4px + env(safe-area-inset-left));right:auto;top:calc(4px + env(safe-area-inset-top));bottom:auto;width:auto;transform:none;flex-direction:row;justify-content:flex-start;align-items:center;gap:clamp(4px,calc(1.64vw - 5.3px),8px)}
 .nt-dice{gap:clamp(2px,calc(1.64vw - 7.3px),6px)}
 .nt-die{width:clamp(24px,calc(4.92vw - 4px),36px);height:clamp(24px,calc(4.92vw - 4px),36px);padding:clamp(4px,calc(0.6vw),5px);border-radius:8px}
 .nt-row{display:flex;width:auto;flex:0 0 auto;gap:clamp(4px,calc(1.64vw - 5.3px),8px)}
 .nt-ui .nt-row .tok,.nt-ui .nt-roll{width:auto;min-height:46px;height:46px;padding:0 clamp(5px,calc(3.7vw - 16px),14px);font-size:clamp(12px,calc(1.23vw + 5px),15px)}
 .nt-ui .nt-roll{padding:0 clamp(5px,calc(4.5vw - 20.5px),16px);font-size:clamp(13px,calc(1.23vw + 6px),16px)}
 .nt-ui .nt-row .tok .nt-ic{width:clamp(16px,calc(2.46vw + 2px),22px);height:clamp(16px,calc(2.46vw + 2px),22px)}
 .nt-ui .nt-menu-wrap{width:auto}
 .nt-ui .nt-menu-wrap>.tok,.nt-ui .nt-rules-btn{width:auto;padding:0 clamp(5px,calc(3.7vw - 16px),14px)}
 .nt-ui .nt-menu{position:fixed;left:calc(4px + env(safe-area-inset-left));right:calc(4px + env(safe-area-inset-right));bottom:calc(4px + env(safe-area-inset-bottom));width:auto;min-width:0;max-width:none;height:auto;max-height:none;overflow:visible;display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px;padding:2px 4px;border-radius:12px;transform:translateY(4px)}
 .nt-ui .nt-menu.is-on{transform:none}
 .nt-ui .nt-menu-head{flex:none;margin:0;padding:0 3px;border:0;font-size:9px;line-height:1.1;white-space:nowrap}
 .nt-ui .nt-menu-head:first-child{padding-top:0}
 .nt-ui .nt-menu-head:not(:first-child){margin-top:0;padding-top:0;border-top:0}
 .nt-ui .nt-menu .nt-mi{flex:0 0 auto;width:auto;min-height:44px;height:44px;padding:0 5px;font-size:13px;white-space:nowrap}
}
`;
