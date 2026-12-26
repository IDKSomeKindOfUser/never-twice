// Язык игры. Английский по умолчанию, русский через ?lang=ru или кнопку в углу. Ключ словаря — сам английский текст.
// Названия Never Twice, Prepka, Remotable и Na sluh не переводятся.
let picked = new URLSearchParams(location.search).get('lang');
try { picked ??= localStorage.getItem('nt-lang'); } catch {}
export const lang = picked === 'ru' ? 'ru' : 'en';
const RU = {
  // коробка и поле
  'Open the box': 'Открыть коробку', 'Closed box': 'Закрытая коробка', Board: 'Поле', 'Roll the dice': 'Бросить кубики', Islands: 'Острова', Projects: 'Проекты', 'About me': 'Обо мне', Final: 'Финальные', 'Finish: resume, contacts': 'Финиш: резюме, контакты', Rules: 'Правила', Skip: 'Пропустить', 'Put it back': 'Положить обратно', 'Go to': 'Перейти:',
  'An empty space. Roll again.': 'Пустая клетка. Бросайте ещё раз.', 'One moment, still sewing.': 'Секунду, ещё пришиваем.', 'The rules sheet is in your hands. Press Escape to put it back.': 'Лист правил у вас в руках. Чтобы положить его обратно, нажмите Escape.',
  'You landed on': 'Вы на острове', Rolled: 'Выпало', and: 'и', 'Turn sound on': 'Включить звук', 'Turn sound off': 'Выключить звук', 'Enter full screen': 'Во весь экран', 'Exit full screen': 'Выйти из полного экрана',
  // названия островов
  Stack: 'Стек', Night: 'Ночь', Bishkek: 'Бишкек', Chore: 'Рутина', Finish: 'Финиш',
  // карточки проектов
  'What it does': 'Что умеет', 'Back to the board': 'Вернуться на поле', 'Any questions?': 'Остались вопросы?', 'Play again': 'Сыграть ещё раз',
  'Plan meals for the week.': 'Меню на неделю.', 'A weekly menu, a shopping list and a cooking plan around your calories and budget.': 'Собирает меню на неделю, список покупок и план готовки под ваши калории и бюджет.', 'Open Prepka': 'Открыть Prepka',
  'Find a remote job.': 'Поиск удалённой работы.', 'Tech jobs from ten sources in one list, checked against your stack.': 'Вакансии в IT из десяти источников в одном списке, с проверкой под ваш стек.', 'Open Remotable': 'Открыть Remotable',
  'Pick a podcast.': 'Подбор подкастов.', 'Four questions, three things to listen to while your hands are busy. In Russian.': 'Четыре вопроса, и вот три выпуска, которые можно слушать, пока заняты руки.', 'Open Na sluh': 'Открыть Na sluh',
  // острова без проектов
  'What I work with.': 'С чем я работаю.', 'TypeScript, React, Next.js, Node.js, Python, PostgreSQL, Supabase, PHP. Touch a thing on the line.': 'TypeScript, React, Next.js, Node.js, Python, PostgreSQL, Supabase, PHP. Потрогайте вещи на верёвке.',
  'Up late since 2018': 'Не сплю с 2018 года', 'In 2018 I saw how real programmers work, and I wanted to do that too. So I started staying up at night, chasing bugs in my first projects.': 'В 2018 году мне довелось увидеть, как работают настоящие программисты, и захотелось так же. С тех пор сижу по ночам и ловлю баги, начиная с самых первых проектов.', 'There are three on this screen. Grab the flashlight.': 'Здесь их три. Берите фонарик.',
  'of 3 bugs caught.': 'из 3 багов поймано.', 'All three caught. Good night.': 'Все три пойманы. Спокойной ночи.',
  "I'm Alisher, 23, a full-stack developer from Bishkek, Kyrgyzstan. The top clock shows my time, the bottom one yours.": 'Я Алишер, мне 23, я фулстек-разработчик из Бишкека. Верхние часы показывают моё время, нижние — ваше.', 'Write to me on Telegram': 'Написать мне в Telegram',
  'Apps nobody has built yet.': 'Приложения, которых пока нет.', 'Every thing on these shelves is an idea. Touch one.': 'Каждая вещь на этих полках — идея. Потрогайте любую.', 'Send me your chore': 'Рассказать о своей рутине',
  'You made it. The box can stay open for a while.': 'Вы дошли. Коробку можно пока не закрывать.', "I'm Alisher, 23, a full-stack developer from Bishkek. When a chore annoys me twice, I build an app for it. Three of those apps are on this board, and I use them myself.": 'Я Алишер, мне 23, я фулстек-разработчик из Бишкека. Если рутина надоела мне дважды, я пишу для неё приложение. Три таких приложения стоят на этом поле, и я ими пользуюсь.',
  Email: 'Почта', 'Resume': 'Резюме', copied: 'адрес скопирован',
  'Is the cat real?': 'Кот настоящий?', 'The model is. Guillaume Bolis made it in 3D from a real cat, Fripouille. The walking and the bad attitude were added here.': 'Модель сделана с настоящего кота по имени Fripouille, автор модели — Guillaume Bolis. Походка и скверный характер появились уже здесь.',
  'What is all this made of?': 'Из чего всё это сделано?', 'JavaScript and three.js. The felt, the wood and the hands are 3D models that run in your browser.': 'JavaScript и three.js. Фетр, дерево и руки — это 3D-модели, они работают прямо в вашем браузере.',
  'Can I open the projects?': 'Проекты можно открыть?', 'Yes, all three are live:': 'Да, все три работают:', 'Can I see the code?': 'А код посмотреть?', "It's on": 'Он лежит на',
  'I have a chore for you.': 'У меня есть для вас рутина.', 'Good. Tell me what annoys you,': 'Отлично. Расскажите, что надоело. Быстрее всего через', 'is the fastest way.': '', 'Why "Never Twice"?': 'Почему Never Twice?', 'Because the second time I do a boring thing, I start writing code.': 'Never twice значит «никогда дважды». На втором разе скучного дела я сажусь писать код.',
  // идеи на полках Chore
  'An app that knows which bag you need. You still keep all the others.': 'Приложение знает, какой пакет вам нужен. Остальные вы всё равно храните.',
  'One photo of a sock. It finds the match, or tells you to let go.': 'Одно фото носка. Приложение найдёт пару или скажет, что пора отпустить.',
  "It remembers who took it out last time. It doesn't take sides.": 'Помнит, кто выносил в прошлый раз. Ничью сторону не занимает.',
  'The plant texts you first. Politely, then less politely.': 'Цветок пишет вам первым. Сначала вежливо, потом уже не очень.',
  'All year it writes down what she liked. In March you just open the list.': 'Весь год записывает, что ей понравилось. В марте остаётся открыть список.',
  'Guests scan the fridge magnet. Nobody reads out capital letters again.': 'Гости сканируют магнит на холодильнике. Больше никто не диктует «с большой буквы».',
  'What do you do twice a week and hate?': 'Что вы делаете два раза в неделю и терпеть не можете?',
  // клавиатурные кнопки вещей в мирах
  'Stir the pot': 'Помешать в кастрюле', 'Touch the soup': 'Потрогать суп', 'Toss the hat': 'Подбросить колпак', 'Tap the screen': 'Нажать на экран', 'Flip a vegetable': 'Подбросить овощ', 'Shake the letters': 'Встряхнуть буквы', 'Touch the hero': 'Тронуть героя',
  'Lift the waves': 'Приподнять волны', 'Open a door': 'Открыть дверь', 'Rock the boat': 'Покачать лодку', 'Tap the laptop': 'Нажать на ноутбук',
  'Press a radio button': 'Нажать кнопку радио', 'Nudge a peg': 'Тронуть колышек', 'Adjust the headphones': 'Поправить наушники', 'Touch the scarf': 'Тронуть шарф', 'Roll the yarn ball': 'Толкнуть клубок',
  'Tug a thing on the line': 'Дёрнуть вещь на верёвке', 'Spin the washer': 'Крутнуть барабан',
  'Catch a bug': 'Поймать баг', 'Tap the jar': 'Стукнуть по банке', 'Switch the lamp': 'Качнуть лампу', 'Wake the hero': 'Разбудить героя',
  'Rock the clock': 'Качнуть часы', 'Open the yurt': 'Открыть юрту', 'Nudge a mountain': 'Толкнуть гору', 'Touch the cloud': 'Тронуть облако',
  'Shake the bag': 'Тряхнуть сумку', 'Blink the router': 'Мигнуть роутеру', 'Swing the sock': 'Качнуть носок', 'Step on the bin': 'Нажать на педаль', 'Nudge the gift': 'Толкнуть подарок', 'Touch the plant': 'Тронуть растение', 'Pour from the can': 'Плеснуть из лейки',
  'Open Telegram': 'Открыть Telegram', 'Open GitHub': 'Открыть GitHub', 'Open the résumé': 'Открыть резюме', 'Send an email': 'Написать письмо', 'Tap the mailbox': 'Стукнуть по ящику', 'Raise the flag': 'Поднять флажок',
  // правила
  'How to play': 'Как играть', Close: 'Закрыть', 'A game about chores you do only once.': 'Игра о рутине, которую делают только один раз.', '1 player, 5 minutes': '1 игрок, 5 минут',
  '1. Roll': '1. Бросайте', 'Throw both dice and move your figure along the path. In a hurry? Tap any island and go straight to it.': 'Киньте оба кубика и ведите фигурку по дорожке. Спешите? Нажмите на любой остров и сразу попадёте туда.',
  '2. Land': '2. Заходите', 'Stop on an island and look inside. Three of them are finished projects:': 'Остановитесь на острове и загляните внутрь. Три из них — готовые проекты:',
  '3. Mind the cat': '3. Осторожно, кот', 'The cat may lie down on any field. Do not argue. Pet the cat, and it will leave when it is ready.': 'Кот может лечь на любую клетку. Не спорьте. Погладьте его, и он уйдёт, когда сам решит.',
  'In the box': 'В коробке', '1 board, 28 spaces': '1 поле, 28 клеток', '8 islands': '8 островов', '2 wooden dice': '2 деревянных кубика', '1 figure with button eyes': '1 фигурка с глазами-пуговицами', '1 deck of Chore cards': '1 колода карточек «Рутина»', '1 spool of red thread': '1 катушка красных ниток', '1 cat (not included, came by itself)': '1 кот (в набор не входит, пришёл сам)',
  'How to win': 'Как выиграть', 'Reach Finish and write to Alisher.': 'Дойдите до финиша и напишите Алишеру.',
  Credits: 'Авторы', 'Cat model:': 'Модель кота:', 'by guillaume.bolis,': ', guillaume.bolis,', ', modified.': ', с изменениями.', 'Hands:': 'Руки:', 'by davidfischer,': ', davidfischer,', 'Textures from': 'Текстуры:', 'Music,': 'Музыка,', 'Sounds from Freesound,': 'Звуки с Freesound,', ', trimmed:': ', обрезаны:',
};
export const missing = new Set();
/** Перевод по английскому тексту. Нет перевода — остаётся английский, ключ попадает в missing. */
export const t = (en) => { if (lang === 'en' || !en) return en; if (en in RU) return RU[en]; missing.add(en); return en; };
/** Переводит готовую разметку: тексты и подписи aria-label. Пробелы вокруг текста сохраняются. */
export function localize(root) {
  if (lang === 'en') return root;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, s = n.data.trim(); if (s in RU) n.data = n.data.replace(s, () => RU[s]); }
  for (const e of root.querySelectorAll('[aria-label]')) { const s = e.getAttribute('aria-label'); if (s in RU) e.setAttribute('aria-label', RU[s]); }
  return root;
}
