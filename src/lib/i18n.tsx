import { useSyncExternalStore } from 'react';

/**
 * Interface language. Only the UI is translated: questions, answers, category names,
 * set titles and player names are shown exactly as they were typed.
 * Each browser keeps its own choice, so the host and every player can pick their own.
 */
export type Lang = 'uk' | 'en';
export const LANGS: { id: Lang; short: string; name: string }[] = [
  { id: 'uk', short: 'Укр', name: 'Українська' },
  { id: 'en', short: 'Eng', name: 'English' },
];

const STORAGE_KEY = 'svoya-gra:lang';

/** Ukrainian noun forms by number: 1 питання, 2 питання, 5 питань. */
function ukPlural(n: number, one: string, few: string, many: string): string {
  const rule = new Intl.PluralRules('uk').select(n);
  return rule === 'one' ? one : rule === 'few' ? few : rule === 'many' ? many : few;
}

const uk = {
  locale: 'uk-UA',
  app: {
    brand: 'Своя гра',
    navCreate: 'Створення',
    navPlay: 'Гра',
    langLabel: 'Мова інтерфейсу',
    connecting: 'Підключення…',
    authDisabled: 'Анонімний вхід вимкнено. Увімкніть його у Firebase: Authentication → Sign-in method → Anonymous.',
    authFailed: (m: string) => `Не вдалося увійти: ${m}`,
    missingConfigTitle: 'Firebase ще не налаштовано',
    missingConfigBody: (
      <>
        Додаток не знайшов налаштувань Firebase. Локально створіть файл <code>.env.local</code> (див.{' '}
        <code>.env.example</code>), а на Vercel додайте змінні <code>VITE_FIREBASE_…</code> у Settings → Environment
        Variables і зробіть Redeploy.
      </>
    ),
    missingConfigHint: 'Покрокова інструкція: README.md, кроки 1–4.',
  },
  common: {
    loading: 'Завантаження…',
    error: (m: string) => `Помилка: ${m}`,
    round: (n: number) => `Раунд ${n}`,
    room: 'Кімната:',
    seconds: 'с',
    copy: 'Копіювати',
    gets: (name: string, value: number | undefined) => (
      <>
        {name} отримує <strong>+{value}</strong>
      </>
    ),
  },
  home: {
    lede: 'Вікторина для компанії: ведучий показує табло на великому екрані, гравці тиснуть кнопку на телефонах.',
    hostTitle: 'Я ведучий',
    hostText: 'Створюйте питання та проводьте гру',
    playerTitle: 'Я гравець',
    playerText: 'Введіть код кімнати та тисніть кнопку',
  },
  account: {
    lede: 'Зараз набори збережено лише в цьому браузері. Увійдіть через Google, щоб вони зберігалися у вашому акаунті й відкривалися на будь-якому комп’ютері.',
    signIn: 'Увійти через Google',
    signingIn: 'Вхід…',
    signedInAs: 'Ви увійшли як',
    signOut: 'Вийти',
    signOutConfirm: 'Вийти з акаунта? Набори залишаться в акаунті: увійдіть знову, щоб їх побачити.',
    copied: (n: number) => `Набори з цього браузера (${n}) додано до вашого акаунта.`,
    disabled: 'Вхід через Google вимкнено. Увімкніть його у Firebase: Authentication → Sign-in method → Google (README, крок 2).',
    domain: (host: string) => `Firebase не дозволяє вхід з адреси ${host}. Додайте її у Firebase: Authentication → Settings → Authorized domains (README, крок 2).`,
    popupBlocked: 'Браузер заблокував вікно входу. Дозвольте спливні вікна для цього сайту й спробуйте ще раз.',
    failed: (m: string) => `Не вдалося увійти: ${m}`,
  },
  sets: {
    title: 'Мої набори питань',
    newSet: '+ Новий набір',
    demo: 'Демо-набір',
    import: 'Імпорт .json',
    createFailed: (m: string) => `Не вдалося створити: ${m}`,
    importFailed: 'Не вдалося прочитати файл. Потрібен .json, експортований з цієї гри.',
    dbError: (m: string) => `Помилка доступу до бази: ${m}. Перевірте правила бази (README, крок 3).`,
    empty: 'У вас ще немає наборів. Створіть новий або додайте «Демо-набір», щоб одразу спробувати гру.',
    rounds: (n: number): string => (n === 2 ? '2 раунди' : '1 раунд'),
    filled: (done: number, total: number) => `Заповнено ${done} з ${total}`,
    edited: (date: string) => `Змінено ${date}`,
    edit: 'Редагувати',
    play: 'Грати',
    export: 'Експорт',
    exportFailed: (m: string) => `Не вдалося експортувати: ${m}`,
    delete: 'Видалити',
    deleteConfirm: (title: string) => `Видалити «${title}»?`,
    tip: 'Порада: «Експорт» зберігає набір у файл .json, щоб мати резервну копію або поділитися ним.',
    // Starting text for new sets. Once created, it is content and stays as typed.
    newSetTitle: 'Новий набір',
    categoryN: (n: number) => `Категорія ${n}`,
  },
  editor: {
    back: '← Назад',
    notFound: 'Набір не знайдено.',
    backLink: 'Назад',
    filledCount: (done: number, total: number) => `${done} / ${total} питань заповнено`,
    saving: 'Збереження…',
    save: 'Зберегти',
    saved: 'Збережено ✓',
    saveFailed: (m: string) => `Не вдалося зберегти: ${m}`,
    leaveConfirm: 'Є незбережені зміни. Вийти без збереження?',
    setTitle: 'Назва набору',
    addRound2: '+ Додати 2-й раунд',
    deleteRound2: 'Видалити 2-й раунд',
    deleteRound2Confirm: 'Видалити 2-й раунд з усіма його питаннями?',
    categoryName: (round: number, cat: number) => `Раунд ${round}, назва категорії ${cat}`,
    question: 'Питання',
    answer: 'Відповідь',
    dragTitle: 'Перетягніть, щоб змінити вартість питання',
    moveUp: 'Вище (дешевше)',
    moveDown: 'Нижче (дорожче)',
    help: (
      <>
        Щоб змінити вартість питання, перетягніть його за ⠿ або натисніть ▲ ▼. Порожні питання просто не з’являться на
        табло. Фото зменшуються автоматично. Відео додавайте посиланням (YouTube, можна з часом початку, напр.{' '}
        <code>?t=45</code>, або пряме посилання на .mp4).
      </>
    ),
  },
  media: {
    notPhoto: 'Це не фото. Відео додавайте через «Посилання» (YouTube або пряме посилання на файл).',
    tooBig: (mb: number) => `Файл завеликий (більше ${mb} МБ).`,
    uploadFailed: (m: string) => `Не вдалося завантажити: ${m}`,
    needHttps: 'Вставте повне посилання, що починається з https://',
    remove: (kind: 'image' | 'video') => `✕ Прибрати ${kind === 'video' ? 'відео' : 'фото'}`,
    photo: '📷 Фото',
    link: '🔗 Посилання',
    linkPlaceholder: 'https://youtu.be/… або посилання на фото/відео',
    add: 'Додати',
  },
  board: {
    played: 'зіграно',
    noQuestion: 'немає питання',
  },
  scores: {
    none: 'Поки що немає гравців…',
    online: 'онлайн',
    offline: 'офлайн',
    you: ' (ви)',
    editScore: 'Змінити рахунок',
    kick: 'Видалити гравця',
  },
  timer: {
    buzz: 'Час на кнопку',
    answer: 'Час на відповідь',
  },
  join: {
    title: 'Приєднатися до гри',
    code: 'Код кімнати',
    name: 'Ваше ім’я',
    namePlaceholder: 'Наприклад, Оля',
    avatar: 'Оберіть аватар',
    missing: 'Введіть код кімнати та своє ім’я',
    failed: (m: string) => `Не вдалося під’єднатися: ${m}`,
    joining: 'Під’єднання…',
    enter: 'Увійти',
    roomNotFound: 'Кімнату з таким кодом не знайдено',
    ownRoom: 'Це ваша власна кімната — відкрийте її як ведучий або в іншому браузері',
  },
  player: {
    closed: (code: string) => `Кімнату ${code} закрито або не знайдено.`,
    otherRoom: 'Інша кімната',
    notMember: 'Ви не в цій кімнаті (можливо, ведучий вас видалив).',
    rejoin: 'Приєднатися знову',
    inGame: (name: string) => `Ви в грі, ${name}!`,
    waitingStart: 'Чекаємо, поки ведучий почне гру…',
    hostPicking: 'Ведучий обирає питання…',
    scores: 'Рахунок',
    buzzWait: 'Зачекайте…',
    buzzAlready: 'Ви вже відповідали',
    buzzLate: 'Хтось був швидшим',
    buzzSent: 'Натиснуто!',
    buzzNow: 'ТИСНИ!',
    youAnswer: 'Ви відповідаєте!',
    otherAnswers: (name: string) => `Відповідає ${name}`,
  },
  host: {
    noRemoteAccess: 'Немає доступу до пульта',
    rescan: 'Відскануйте QR-код ще раз з екрана ведучого (кнопка «📱 Пульт на телефоні»).',
    roomNotFound: (code: string) => `Кімнату ${code} не знайдено.`,
    newGame: 'Нова гра',
    notHost: 'Ви не ведучий цієї кімнати.',
    newScore: (name: string) => `Новий рахунок для ${name}:`,
    kickConfirm: (name: string) => `Видалити гравця ${name}?`,
    endConfirm: 'Завершити гру й показати підсумки?',
    closeConfirm: 'Закрити кімнату? Гравці більше не зможуть до неї під’єднатися.',
    remaining: (n: number) => `Залишилось питань у раунді: ${n}`,
    round2Confirm: (n: number) =>
      `У раунді ще ${n} ${ukPlural(n, 'питання', 'питання', 'питань')}. Перейти до раунду 2?`,
    startRound2: '▶ Раунд 2',
    endGame: 'Завершити гру',
    panelTitle: '🎛 Пульт ведучого',
    answerPanelOnly: 'Відповідь (лише в пульті):',
    openBuzzers: 'Відкрити кнопки',
    startTimer: '⏱ Запустити таймер',
    canBuzzNow: 'Гравці вже можуть тиснути кнопку. Відлік почнеться, коли натиснете «Запустити таймер».',
    showAnswer: 'Показати відповідь',
    waitingBuzz: 'Чекаємо, хто натисне першим…',
    nobodyKnows: 'Ніхто не знає — показати відповідь',
    answering: (name: string) => `Відповідає: ${name}`,
    correct: (v: number | undefined) => `+ Правильно (+${v})`,
    wrong: (v: number | undefined) => `− Неправильно (−${v})`,
    timeUp: 'Час вийшов.',
    answerTimeUp: 'Час вийшов! Зарахуйте відповідь або позначте як неправильну.',
    toBoard: 'До табло',
    players: 'Гравці',
    editHint: 'Натисніть на рахунок, щоб виправити його вручну.',
    closeRoom: 'Закрити кімнату',
    results: 'Підсумки',
    remoteTitle: '🎛 Пульт ведучого',
    remoteHint: 'Тут видно відповіді. Цей екран можна показувати гравцям: відповідей на ньому немає.',
    remoteWindow: '🪟 Відкрити в окремому вікні',
    remotePhone: '📱 Пульт на телефоні',
    hideQr: 'Сховати QR-код',
    qrWarn: '⚠ Не показуйте цей код гравцям — він відкриває відповіді. Сховайте його перед трансляцією.',
    scanPhone: 'Відскануйте камерою телефона.',
    copyLink: 'Копіювати посилання',
    lobbyCode: (rounds: number) => `Код кімнати${rounds > 1 ? ', гра на 2 раунди' : ''}`,
    lobbyCodeAria: (code: string) => `Код кімнати ${code}`,
    lobbyHow: (site: string) => (
      <>
        Відкрийте <strong>{site}</strong> на телефоні, натисніть «Я гравець» і введіть код.
      </>
    ),
    qrAlt: 'QR-код для входу в кімнату',
    qrCaption: 'Або відскануйте камерою',
    start: 'Почати гру',
    startHint: 'Кнопка стане активною, щойно приєднається перший гравець.',
    noFreeCode: 'Не вдалося знайти вільний код кімнати, спробуйте ще раз',
  },
  setup: {
    title: 'Нова гра',
    unfinished: (code: string) => (
      <>
        У вас є незавершена кімната <strong>{code}</strong>.
      </>
    ),
    resume: 'Повернутися',
    needSet: (
      <>
        Спершу створіть набір питань у розділі <a href="#/host">Створення</a>.
      </>
    ),
    setLabel: 'Набір питань',
    setOption: (title: string, twoRounds: boolean, done: number, total: number) =>
      `${title} (${twoRounds ? '2 раунди, ' : ''}${done}/${total})`,
    roundsLabel: 'Скільки раундів грати',
    rounds2: '2 раунди (у 2-му — подвійні бали)',
    rounds1: 'Лише 1-й раунд',
    buzzSeconds: 'Час на натискання кнопки, с',
    answerSeconds: 'Час на відповідь, с',
    creating: 'Створення…',
    create: 'Створити кімнату',
    createFailed: (m: string) => `Не вдалося створити кімнату: ${m}`,
  },
};

export type Messages = typeof uk;

const en: Messages = {
  locale: 'en-GB',
  app: {
    brand: 'Svoya Gra',
    navCreate: 'Create',
    navPlay: 'Play',
    langLabel: 'Interface language',
    connecting: 'Connecting…',
    authDisabled: 'Anonymous sign-in is turned off. Turn it on in Firebase: Authentication → Sign-in method → Anonymous.',
    authFailed: (m) => `Couldn’t sign in: ${m}`,
    missingConfigTitle: 'Firebase isn’t set up yet',
    missingConfigBody: (
      <>
        The app couldn’t find the Firebase settings. On your computer, create a <code>.env.local</code> file (see{' '}
        <code>.env.example</code>). On Vercel, add the <code>VITE_FIREBASE_…</code> variables in Settings → Environment
        Variables, then Redeploy.
      </>
    ),
    missingConfigHint: 'Step-by-step guide: README.md, steps 1–4.',
  },
  common: {
    loading: 'Loading…',
    error: (m) => `Error: ${m}`,
    round: (n) => `Round ${n}`,
    room: 'Room:',
    seconds: 's',
    copy: 'Copy',
    gets: (name, value) => (
      <>
        {name} gets <strong>+{value}</strong>
      </>
    ),
  },
  home: {
    lede: 'A quiz game for groups: the host shows the board on a big screen, and players buzz in from their phones.',
    hostTitle: 'I’m the host',
    hostText: 'Write questions and run the game',
    playerTitle: 'I’m a player',
    playerText: 'Enter the room code and hit the buzzer',
  },
  account: {
    lede: 'Right now your sets are saved only in this browser. Sign in with Google to keep them in your account and open them on any computer.',
    signIn: 'Sign in with Google',
    signingIn: 'Signing in…',
    signedInAs: 'Signed in as',
    signOut: 'Sign out',
    signOutConfirm: 'Sign out? Your sets stay in your account: sign in again to see them.',
    copied: (n) => `Your sets from this browser (${n}) were added to your account.`,
    disabled: 'Google sign-in is turned off. Turn it on in Firebase: Authentication → Sign-in method → Google (README, step 2).',
    domain: (host) => `Firebase doesn’t allow sign-in from ${host}. Add it in Firebase: Authentication → Settings → Authorized domains (README, step 2).`,
    popupBlocked: 'The browser blocked the sign-in window. Allow pop-ups for this site and try again.',
    failed: (m) => `Couldn’t sign in: ${m}`,
  },
  sets: {
    title: 'My question sets',
    newSet: '+ New set',
    demo: 'Demo set',
    import: 'Import .json',
    createFailed: (m) => `Couldn’t create the set: ${m}`,
    importFailed: 'Couldn’t read the file. Use a .json file exported from this game.',
    dbError: (m) => `Can’t access the database: ${m}. Check the database rules (README, step 3).`,
    empty: 'You don’t have any sets yet. Create a new one, or add the demo set to try the game right away.',
    rounds: (n) => (n === 2 ? '2 rounds' : '1 round'),
    filled: (done, total) => `${done} of ${total} filled`,
    edited: (date) => `Edited ${date}`,
    edit: 'Edit',
    play: 'Play',
    export: 'Export',
    exportFailed: (m) => `Couldn’t export: ${m}`,
    delete: 'Delete',
    deleteConfirm: (title) => `Delete “${title}”?`,
    tip: 'Tip: Export saves a set as a .json file, to keep a backup or share it.',
    newSetTitle: 'New set',
    categoryN: (n) => `Category ${n}`,
  },
  editor: {
    back: '← Back',
    notFound: 'Set not found.',
    backLink: 'Back',
    filledCount: (done, total) => `${done} / ${total} questions filled`,
    saving: 'Saving…',
    save: 'Save',
    saved: 'Saved ✓',
    saveFailed: (m) => `Couldn’t save: ${m}`,
    leaveConfirm: 'You have unsaved changes. Leave without saving?',
    setTitle: 'Set name',
    addRound2: '+ Add round 2',
    deleteRound2: 'Delete round 2',
    deleteRound2Confirm: 'Delete round 2 and all its questions?',
    categoryName: (round, cat) => `Round ${round}, category ${cat} name`,
    question: 'Question',
    answer: 'Answer',
    dragTitle: 'Drag to change the question’s value',
    moveUp: 'Up (lower value)',
    moveDown: 'Down (higher value)',
    help: (
      <>
        To change a question’s value, drag it by ⠿ or click ▲ ▼. Empty questions simply don’t appear on the board.
        Photos are shrunk automatically. Add videos as a link (YouTube, optionally with a start time like{' '}
        <code>?t=45</code>, or a direct link to an .mp4 file).
      </>
    ),
  },
  media: {
    notPhoto: 'This isn’t a photo. Add videos with “Link” (YouTube or a direct link to the file).',
    tooBig: (mb) => `The file is too large (over ${mb} MB).`,
    uploadFailed: (m) => `Couldn’t upload: ${m}`,
    needHttps: 'Paste a full link that starts with https://',
    remove: (kind) => `✕ Remove ${kind === 'video' ? 'video' : 'photo'}`,
    photo: '📷 Photo',
    link: '🔗 Link',
    linkPlaceholder: 'https://youtu.be/… or a link to a photo or video',
    add: 'Add',
  },
  board: {
    played: 'played',
    noQuestion: 'no question',
  },
  scores: {
    none: 'No players yet…',
    online: 'online',
    offline: 'offline',
    you: ' (you)',
    editScore: 'Edit score',
    kick: 'Remove player',
  },
  timer: {
    buzz: 'Time to buzz',
    answer: 'Time to answer',
  },
  join: {
    title: 'Join a game',
    code: 'Room code',
    name: 'Your name',
    namePlaceholder: 'For example, Alex',
    avatar: 'Choose your avatar',
    missing: 'Enter the room code and your name',
    failed: (m) => `Couldn’t join: ${m}`,
    joining: 'Joining…',
    enter: 'Join',
    roomNotFound: 'There’s no room with this code',
    ownRoom: 'This is your own room. Open it as the host, or join from another browser.',
  },
  player: {
    closed: (code) => `Room ${code} is closed or doesn’t exist.`,
    otherRoom: 'Join another room',
    notMember: 'You’re not in this room (the host may have removed you).',
    rejoin: 'Join again',
    inGame: (name) => `You’re in, ${name}!`,
    waitingStart: 'Waiting for the host to start the game…',
    hostPicking: 'The host is picking a question…',
    scores: 'Scores',
    buzzWait: 'Wait…',
    buzzAlready: 'You’ve already answered',
    buzzLate: 'Someone was faster',
    buzzSent: 'Buzzed!',
    buzzNow: 'BUZZ!',
    youAnswer: 'You’re answering!',
    otherAnswers: (name) => `${name} is answering`,
  },
  host: {
    noRemoteAccess: 'No access to the remote',
    rescan: 'Scan the QR code again from the host screen (the “📱 Remote on your phone” button).',
    roomNotFound: (code) => `Room ${code} not found.`,
    newGame: 'New game',
    notHost: 'You’re not the host of this room.',
    newScore: (name) => `New score for ${name}:`,
    kickConfirm: (name) => `Remove ${name} from the game?`,
    endConfirm: 'End the game and show the results?',
    closeConfirm: 'Close the room? Players won’t be able to join it any more.',
    remaining: (n) => `Questions left in this round: ${n}`,
    round2Confirm: (n) => `${n} ${n === 1 ? 'question is' : 'questions are'} still left in this round. Go to round 2?`,
    startRound2: '▶ Round 2',
    endGame: 'End game',
    panelTitle: '🎛 Host remote',
    answerPanelOnly: 'Answer (only on the remote):',
    openBuzzers: 'Open buzzers',
    startTimer: '⏱ Start timer',
    canBuzzNow: 'Players can buzz already. The countdown starts when you press «Start timer».',
    showAnswer: 'Show answer',
    waitingBuzz: 'Waiting for the first buzz…',
    nobodyKnows: 'Nobody knows: show the answer',
    answering: (name) => `Answering: ${name}`,
    correct: (v) => `+ Correct (+${v})`,
    wrong: (v) => `− Wrong (−${v})`,
    timeUp: 'Time’s up.',
    answerTimeUp: 'Time’s up! Accept the answer or mark it wrong.',
    toBoard: 'Back to board',
    players: 'Players',
    editHint: 'Click a score to correct it by hand.',
    closeRoom: 'Close room',
    results: 'Results',
    remoteTitle: '🎛 Host remote',
    remoteHint: 'The remote shows the answers. This screen is safe to show players: it has no answers.',
    remoteWindow: '🪟 Open in a separate window',
    remotePhone: '📱 Remote on your phone',
    hideQr: 'Hide QR code',
    qrWarn: '⚠ Don’t let players see this code: it unlocks the answers. Hide it before you share your screen.',
    scanPhone: 'Scan it with your phone camera.',
    copyLink: 'Copy link',
    lobbyCode: (rounds) => `Room code${rounds > 1 ? ', 2-round game' : ''}`,
    lobbyCodeAria: (code) => `Room code ${code}`,
    lobbyHow: (site) => (
      <>
        Open <strong>{site}</strong> on your phone, tap “I’m a player” and enter the code.
      </>
    ),
    qrAlt: 'QR code to join the room',
    qrCaption: 'Or scan it with your camera',
    start: 'Start game',
    startHint: 'The button turns on as soon as the first player joins.',
    noFreeCode: 'Couldn’t find a free room code. Try again.',
  },
  setup: {
    title: 'New game',
    unfinished: (code) => (
      <>
        You have an unfinished room, <strong>{code}</strong>.
      </>
    ),
    resume: 'Go back to it',
    needSet: (
      <>
        First create a question set in <a href="#/host">Create</a>.
      </>
    ),
    setLabel: 'Question set',
    setOption: (title, twoRounds, done, total) => `${title} (${twoRounds ? '2 rounds, ' : ''}${done}/${total})`,
    roundsLabel: 'Rounds to play',
    rounds2: '2 rounds (double points in round 2)',
    rounds1: 'Round 1 only',
    buzzSeconds: 'Time to buzz, s',
    answerSeconds: 'Time to answer, s',
    creating: 'Creating…',
    create: 'Create room',
    createFailed: (m) => `Couldn’t create the room: ${m}`,
  },
};

const dictionaries: Record<Lang, Messages> = { uk, en };

function initialLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'uk';
  } catch {
    return 'uk';
  }
}

let current: Lang = initialLang();
const listeners = new Set<() => void>();

function applyToDocument() {
  document.documentElement.lang = current;
  document.title = dictionaries[current].app.brand;
}
applyToDocument();

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang) {
  if (lang === current) return;
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // private mode: the choice just isn't remembered
  }
  applyToDocument();
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Current interface language; re-renders the component when it changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang);
}

/** Interface texts in the current language; re-renders the component when it changes. */
export function useT(): Messages {
  return dictionaries[useLang()];
}

/** Interface texts outside React components (error messages, defaults for new sets). */
export function msg(): Messages {
  return dictionaries[current];
}
