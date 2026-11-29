'use strict';
/* ================= CollegeApps · логика приложения ================= */
const APP_VERSION = '2.1.0';

/* ---------- Утилиты ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const deep = o => JSON.parse(JSON.stringify(o));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9));
const pad = n => String(n).padStart(2, '0');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const plural = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  return n + ' ' + (m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many);
};
const ic = (name, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#${name}"/></svg>`;
function hi(text, q) {
  if (!q) return esc(text);
  const re = new RegExp('(' + escRe(q) + ')', 'ig');
  return String(text).split(re).map((part, i) => i % 2 ? '<mark>' + esc(part) + '</mark>' : esc(part)).join('');
}

/* ---------- Даты ---------- */
const DOW = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const DOW_FULL = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MON_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const sod = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = d => { const x = sod(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const fmtDate = d => d.getDate() + ' ' + MON[d.getMonth()];
const academicWeek = date => {
  const y = date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;
  return Math.round((mondayOf(date) - mondayOf(new Date(y, 8, 1))) / 6048e5) + 1;
};

/* ---------- Звонки и типы ---------- */
const BELLS = [
  { n: 1, s: '08:30', e: '10:00' }, { n: 2, s: '10:10', e: '11:40' },
  { n: 3, s: '12:10', e: '13:40' }, { n: 4, s: '13:50', e: '15:20' },
  { n: 5, s: '15:30', e: '17:00' }, { n: 6, s: '17:10', e: '18:40' },
  { n: 7, s: '18:50', e: '20:20' }
];
const toMin = t => { const [a, b] = t.split(':').map(Number); return a * 60 + b; };
BELLS.forEach(b => { b.sm = toMin(b.s); b.em = toMin(b.e); });

const TYPES = {
  lecture:  { label: 'Лекция',        icon: 'i-book' },
  practice: { label: 'Практика',      icon: 'i-pen' },
  lab:      { label: 'Лаб. работа',   icon: 'i-flask' },
  exam:     { label: 'Зачёт / экзамен', icon: 'i-alert' },
  other:    { label: 'Мероприятие',   icon: 'i-sparkle' }
};
const ACCENT_NAMES = { indigo: 'Индиго', ocean: 'Океан', sunset: 'Закат', lime: 'Лайм', magenta: 'Магента' };

/* ---------- Стартовое расписание ---------- */
function seedData() {
  const L = (n, subject, teacher, room, type = 'lecture', week = 0, sub = 0, note = '') =>
    ({ id: uid(), n, subject, teacher, room, type, week, sub, note });
  const g = days => { const o = {}; for (let d = 1; d <= 6; d++) o[d] = days[d] || []; return o; };
  return {
    groups: ['ИСП-21', 'ИСП-22', 'ИСП-23', 'ОИБ-21'],
    schedule: {
      'ИСП-21': g({
        1: [L(1, 'Математика', 'Иванова Н. П.', '305'), L(2, 'Разработка веб-приложений', 'Смирнов А. В.', '412', 'practice'), L(3, 'Базы данных', 'Ковалёв Д. И.', '412', 'lab', 0, 1), L(3, 'Базы данных', 'Ковалёв Д. И.', '414', 'lab', 0, 2), L(4, 'Английский язык', 'Орлова М. С.', '208', 'practice')],
        2: [L(1, 'Физическая культура', 'Сидоров П. Н.', 'Спортзал', 'practice'), L(2, 'Операционные системы', 'Гусев И. К.', '305'), L(3, 'Разработка мобильных приложений', 'Смирнов А. В.', '412', 'lab', 0, 1), L(3, 'Разработка мобильных приложений', 'Смирнов А. В.', '414', 'lab', 0, 2), L(4, 'История', 'Никитина Е. А.', '301', 'lecture', 1), L(4, 'Философия', 'Никитина Е. А.', '301', 'lecture', 2)],
        3: [L(1, 'Стандартизация и сертификация', 'Гусев И. К.', '305'), L(2, 'Базы данных', 'Ковалёв Д. И.', '412', 'practice'), L(3, 'Веб-дизайн', 'Смирнов А. В.', '412', 'lab', 0, 1), L(3, 'Веб-дизайн', 'Смирнов А. В.', '414', 'lab', 0, 2), L(4, 'Классный час', 'Никитина Е. А.', '301', 'other', 1, 0, 'Подведение итогов недели')],
        4: [L(1, 'Математика', 'Иванова Н. П.', '305', 'practice'), L(2, 'Компьютерные сети', 'Гусев И. К.', '305'), L(3, 'Компьютерные сети', 'Гусев И. К.', '410', 'lab', 0, 1), L(3, 'Компьютерные сети', 'Гусев И. К.', '412', 'lab', 0, 2), L(4, 'Физика', 'Петров В. А.', '307', 'lecture', 2)],
        5: [L(1, 'Английский язык', 'Орлова М. С.', '208', 'practice'), L(2, 'Разработка веб-приложений', 'Смирнов А. В.', '412'), L(3, 'Проектный практикум', 'Смирнов А. В.', '412', 'practice', 0, 0, 'Работа над курсовым проектом'), L(4, 'Физическая культура', 'Сидоров П. Н.', 'Спортзал', 'practice', 2)],
        6: [L(1, 'Олимпиадная математика', 'Иванова Н. П.', '305', 'other', 1, 0, 'Электив, по желанию'), L(2, 'Зачёт: Базы данных', 'Ковалёв Д. И.', '412', 'exam', 2, 0, 'Зачётная неделя')]
      }),
      'ИСП-22': g({
        1: [L(1, 'Информатика', 'Смирнов А. В.', '412'), L(2, 'Математика', 'Иванова Н. П.', '305', 'practice'), L(3, 'Основы алгоритмизации', 'Смирнов А. В.', '412', 'lab', 0, 1), L(3, 'Основы алгоритмизации', 'Смирнов А. В.', '414', 'lab', 0, 2)],
        2: [L(1, 'Английский язык', 'Орлова М. С.', '208', 'practice'), L(2, 'Физика', 'Петров В. А.', '307'), L(3, 'Физика', 'Петров В. А.', '309', 'lab', 0, 1), L(3, 'Физика', 'Петров В. А.', '309', 'lab', 0, 2), L(4, 'История', 'Никитина Е. А.', '301')],
        3: [L(1, 'Математика', 'Иванова Н. П.', '305'), L(2, 'Информатика', 'Смирнов А. В.', '412', 'practice'), L(3, 'Веб-разработка: HTML/CSS', 'Смирнов А. В.', '412', 'lab', 0, 1), L(3, 'Веб-разработка: HTML/CSS', 'Смирнов А. В.', '414', 'lab', 0, 2), L(4, 'Физическая культура', 'Сидоров П. Н.', 'Спортзал', 'practice')],
        4: [L(1, 'Русский язык', 'Соколова Т. И.', '204'), L(2, 'Литература', 'Соколова Т. И.', '204'), L(3, 'Основы алгоритмизации', 'Смирнов А. В.', '412', 'practice'), L(4, 'Классный час', 'Соколова Т. И.', '204', 'other', 2)],
        5: [L(1, 'Химия', 'Морозова Л. Д.', '303'), L(2, 'Химия', 'Морозова Л. Д.', '303', 'lab', 0, 1), L(2, 'Химия', 'Морозова Л. Д.', '303', 'lab', 0, 2), L(3, 'Английский язык', 'Орлова М. С.', '208', 'practice'), L(4, 'Обществознание', 'Никитина Е. А.', '301', 'lecture', 1)],
        6: [L(1, 'Кружок: спортивное программирование', 'Смирнов А. В.', '412', 'other', 0, 0, 'Подготовка к олимпиаде')]
      }),
      'ИСП-23': g({
        1: [L(1, 'Математика', 'Иванова Н. П.', '305'), L(2, 'Русский язык', 'Соколова Т. И.', '204'), L(3, 'Информатика', 'Ковалёв Д. И.', '410', 'practice'), L(4, 'Физическая культура', 'Сидоров П. Н.', 'Спортзал', 'practice')],
        2: [L(1, 'История', 'Никитина Е. А.', '301'), L(2, 'Математика', 'Иванова Н. П.', '305', 'practice'), L(3, 'Информатика', 'Ковалёв Д. И.', '410', 'lab', 0, 1), L(3, 'Информатика', 'Ковалёв Д. И.', '412', 'lab', 0, 2)],
        3: [L(1, 'Английский язык', 'Орлова М. С.', '208', 'practice'), L(2, 'Физика', 'Петров В. А.', '307'), L(3, 'Литература', 'Соколова Т. И.', '204'), L(4, 'ОБЖ', 'Сидоров П. Н.', '206', 'lecture', 1)],
        4: [L(1, 'Математика', 'Иванова Н. П.', '305'), L(2, 'Информатика', 'Ковалёв Д. И.', '410'), L(3, 'Химия', 'Морозова Л. Д.', '303', 'lab', 0, 1), L(3, 'Химия', 'Морозова Л. Д.', '303', 'lab', 0, 2)],
        5: [L(1, 'Биология', 'Морозова Л. Д.', '303'), L(2, 'Английский язык', 'Орлова М. С.', '208', 'practice'), L(3, 'Классный час', 'Никитина Е. А.', '301', 'other'), L(4, 'Физическая культура', 'Сидоров П. Н.', 'Спортзал', 'practice', 2)],
        6: []
      }),
      'ОИБ-21': g({
        1: [L(1, 'Криптография', 'Гусев И. К.', '408'), L(2, 'Защита информации', 'Гусев И. К.', '408', 'practice'), L(3, 'Программирование', 'Ковалёв Д. И.', '412', 'lab', 0, 1), L(3, 'Программирование', 'Ковалёв Д. И.', '414', 'lab', 0, 2)],
        2: [L(1, 'Правовое обеспечение ИБ', 'Никитина Е. А.', '301'), L(2, 'Математика', 'Иванова Н. П.', '305', 'practice'), L(3, 'Сетевая безопасность', 'Гусев И. К.', '410', 'lab', 0, 1), L(3, 'Сетевая безопасность', 'Гусев И. К.', '412', 'lab', 0, 2), L(4, 'Английский язык', 'Орлова М. С.', '208', 'practice')],
        3: [L(1, 'Криптография', 'Гусев И. К.', '408', 'lab', 0, 1), L(1, 'Криптография', 'Гусев И. К.', '408', 'lab', 0, 2), L(2, 'Операционные системы', 'Гусев И. К.', '305'), L(3, 'Базы данных', 'Ковалёв Д. И.', '412', 'practice')],
        4: [L(1, 'Физическая культура', 'Сидоров П. Н.', 'Спортзал', 'practice'), L(2, 'Защита информации', 'Гусев И. К.', '408'), L(3, 'Программирование', 'Ковалёв Д. И.', '412', 'practice'), L(4, 'Философия', 'Никитина Е. А.', '301', 'lecture', 2)],
        5: [L(1, 'Сетевая безопасность', 'Гусев И. К.', '410'), L(2, 'Криптография', 'Гусев И. К.', '408', 'practice'), L(3, 'Проектный практикум', 'Гусев И. К.', '408', 'practice', 0, 0, 'Аудит безопасности учебной сети'), L(4, 'История', 'Никитина Е. А.', '301', 'lecture', 1)],
        6: [L(1, 'Зачёт: Криптография', 'Гусев И. К.', '408', 'exam', 1)]
      })
    }
  };
}

/* ---------- Хранилище ---------- */
const LS_PREFS = 'collegeapps.prefs.v2', LS_DATA = 'collegeapps.data.v2';
const store = {
  get(k, f) { try { const v = localStorage.getItem(k); return v == null ? f : JSON.parse(v); } catch (e) { return f; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const DEFAULT_PREFS = { theme: 'auto', accent: 'indigo', parityMode: 'auto', density: 'cozy', group: null, typeFilter: 'all', subFilter: 'all', sort: 'time', views: [] };
let prefs = Object.assign({}, DEFAULT_PREFS, store.get(LS_PREFS, {}));
if (!TYPES[prefs.typeFilter] && prefs.typeFilter !== 'all') prefs.typeFilter = 'all';
if (!['all', '1', '2'].includes(String(prefs.subFilter))) prefs.subFilter = 'all';
if (!['time', 'subject', 'room'].includes(prefs.sort)) prefs.sort = 'time';
if (!Array.isArray(prefs.views)) prefs.views = [];

function normalizeData(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.groups) || !d.groups.length || typeof d.schedule !== 'object' || !d.schedule) return null;
  const groups = [...new Set(d.groups.map(g => String(g).trim().slice(0, 16)).filter(Boolean))].slice(0, 24);
  if (!groups.length) return null;
  const schedule = {};
  for (const g of groups) {
    schedule[g] = {};
    const src = d.schedule[g] || {};
    for (let day = 1; day <= 6; day++) {
      const arr = Array.isArray(src[day]) ? src[day] : [];
      schedule[g][day] = arr.filter(l => l && typeof l.subject === 'string' && l.subject.trim()).map(l => ({
        id: String(l.id || uid()),
        n: clamp(parseInt(l.n) || 1, 1, 7),
        subject: String(l.subject).slice(0, 120),
        teacher: String(l.teacher || '').slice(0, 80),
        room: String(l.room || '').slice(0, 24),
        type: TYPES[l.type] ? l.type : 'lecture',
        week: [0, 1, 2].includes(+l.week) ? +l.week : 0,
        sub: [0, 1, 2].includes(+l.sub) ? +l.sub : 0,
        note: String(l.note || '').slice(0, 300)
      }));
    }
  }
  return { groups, schedule };
}
let data = normalizeData(store.get(LS_DATA, null)) || seedData();
const saveData = () => store.set(LS_DATA, data);
const savePrefs = () => store.set(LS_PREFS, prefs);

/* ---------- Состояние ---------- */
const state = {
  group: data.groups.includes(prefs.group) ? prefs.group : data.groups[0],
  day: 1, weekOffset: 0, query: '',
  editMode: false, selection: new Set(), undo: [],
  drawer: null, lastNowKey: '', lastDate: sod(new Date()).toDateString(),
  flashId: null, editHintShown: false
};
function goToday() {
  const now = new Date();
  if (now.getDay() === 0) { state.weekOffset = 1; state.day = 1; }
  else { state.weekOffset = 0; state.day = now.getDay(); }
}
goToday();

/* ---------- Недели / выборки ---------- */
function parityFor(date) {
  const diff = Math.round((mondayOf(date) - mondayOf(new Date())) / 6048e5);
  let base;
  if (prefs.parityMode === 'odd') base = 1;
  else if (prefs.parityMode === 'even') base = 0;
  else base = academicWeek(new Date()) % 2 === 1 ? 1 : 0;
  return ((((base + diff) % 2) + 2) % 2) === 1 ? 1 : 2;
}
const viewedMonday = () => addDays(mondayOf(new Date()), state.weekOffset * 7);
const viewedDate = () => addDays(viewedMonday(), state.day - 1);
const isTodayView = () => state.weekOffset === 0 && sameDay(viewedDate(), new Date());
const lessonsFor = (group, day, par) => ((data.schedule[group] || {})[day] || []).filter(l => l.week === 0 || l.week === par);
const dayLessons = () => lessonsFor(state.group, state.day, parityFor(viewedDate())).slice().sort((a, b) => a.n - b.n || a.sub - b.sub);
const matchQ = (l, q) => (l.subject + ' ' + l.teacher + ' ' + l.room + ' ' + l.note).toLowerCase().includes(q);
const filtersActive = () => !!state.query || prefs.typeFilter !== 'all' || String(prefs.subFilter) !== 'all';

function visibleLessons() {
  let arr = dayLessons();
  const q = state.query.toLowerCase();
  if (q) arr = arr.filter(l => matchQ(l, q));
  if (prefs.typeFilter !== 'all') arr = arr.filter(l => l.type === prefs.typeFilter);
  if (String(prefs.subFilter) !== 'all') arr = arr.filter(l => l.sub === 0 || l.sub === +prefs.subFilter);
  const sort = state.editMode ? 'time' : prefs.sort;
  if (sort === 'subject') arr = arr.slice().sort((a, b) => a.subject.localeCompare(b.subject, 'ru') || a.n - b.n);
  else if (sort === 'room') arr = arr.slice().sort((a, b) => a.room.localeCompare(b.room, 'ru', { numeric: true }) || a.n - b.n);
  return arr;
}

/* ---------- «Сейчас» ---------- */
function nowInfo() {
  const t = new Date(), dow = t.getDay();
  if (dow === 0) return { kind: 'off' };
  const mins = t.getHours() * 60 + t.getMinutes() + t.getSeconds() / 60;
  const list = lessonsFor(state.group, dow, parityFor(t)).slice().sort((a, b) => a.n - b.n || a.sub - b.sub);
  if (!list.length) return { kind: 'none' };
  let next = null, prevEnd = null;
  for (const l of list) {
    const b = BELLS[l.n - 1];
    if (mins >= b.sm && mins < b.em) return { kind: 'live', l, remain: (b.em - mins) * 60, p: (mins - b.sm) / (b.em - b.sm) * 100 };
    if (b.sm > mins) { next = l; break; }
    prevEnd = b.em;
  }
  if (next) {
    const b = BELLS[next.n - 1];
    return { kind: prevEnd == null ? 'before' : 'break', next, remain: (b.sm - mins) * 60, p: prevEnd == null ? 0 : clamp((mins - prevEnd) / (b.sm - prevEnd) * 100, 0, 100) };
  }
  return { kind: 'done', p: 100 };
}
function fmtRemain(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? h + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
}

/* ---------- Рендер ---------- */
function renderGroupSelect() {
  $('#groupSelect').innerHTML = data.groups.map(g => `<option value="${esc(g)}" ${g === state.group ? 'selected' : ''}>${esc(g)}</option>`).join('');
}
function renderWeekChip() {
  const par = parityFor(new Date()), week = academicWeek(new Date());
  $('#weekChip').innerHTML = `<i class="dot ${par === 1 ? 'odd' : 'even'}"></i>${par === 1 ? 'Числитель' : 'Знаменатель'} · ${prefs.parityMode === 'auto' ? week + '-я нед.' : 'вручную'}`;
}
function renderWeekNav() {
  const m = viewedMonday(), sat = addDays(m, 5);
  $('#weekLabel').textContent = m.getMonth() === sat.getMonth()
    ? `${m.getDate()}–${sat.getDate()} ${MON_SHORT[m.getMonth()]}`
    : `${m.getDate()} ${MON_SHORT[m.getMonth()]} – ${sat.getDate()} ${MON_SHORT[sat.getMonth()]}`;
  $('#weekSub').textContent = state.weekOffset === 0 ? 'текущая неделя' : (state.weekOffset > 0 ? '+' + state.weekOffset + ' нед.' : state.weekOffset + ' нед.');
  const now = new Date();
  const atToday = now.getDay() === 0 ? (state.weekOffset === 1 && state.day === 1) : (state.weekOffset === 0 && state.day === now.getDay());
  $('#btnToday').classList.toggle('attn', !atToday);
}
function renderDays() {
  const m = viewedMonday(), now = new Date();
  $('#daysScroll').innerHTML = [1, 2, 3, 4, 5, 6].map(d => {
    const date = addDays(m, d - 1);
    const count = lessonsFor(state.group, d, parityFor(date)).length;
    const today = sameDay(date, now);
    return `<button class="day-tab ${state.day === d ? 'active' : ''} ${today ? 'today' : ''}" data-day="${d}" title="${plural(count, 'пара', 'пары', 'пар')}">
      <span class="dow">${DOW[d]}</span><span class="dnum">${date.getDate()}</span><span class="dcount">${count || '—'}</span></button>`;
  }).join('');
}
function renderDayHead() {
  const date = viewedDate(), par = parityFor(date);
  const all = dayLessons().length, vis = visibleLessons().length;
  $('#dayHead').innerHTML = `
    <h1>${DOW_FULL[state.day]}, ${fmtDate(date)}</h1>
    <span class="dh-chip par">${par === 1 ? 'числитель' : 'знаменатель'}</span>
    <span class="dh-chip">${plural(all, 'пара', 'пары', 'пар')}${filtersActive() && vis !== all ? ' · показано ' + vis : ''}</span>
    ${state.editMode ? `<button class="btn btn-primary sm" data-action="add-pair">${ic('i-plus')}Добавить пару</button>` : ''}`;
}
function itemHTML(l, i) {
  const b = BELLS[l.n - 1], t = TYPES[l.type], q = state.query;
  const sel = state.selection.has(l.id);
  let live = false, past = false, p = 0;
  if (isTodayView()) {
    const now = new Date(), mins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    live = mins >= b.sm && mins < b.em; past = mins >= b.em;
    p = clamp((mins - b.sm) / (b.em - b.sm) * 100, 0, 100);
  }
  const dragOK = state.editMode && !filtersActive();
  const par = parityFor(viewedDate());
  const nums = [...new Set(dayLessons().map(x => x.n))].sort((a, b2) => a - b2);
  const ni = nums.indexOf(l.n);
  return `<article class="item ${live ? 'is-live' : ''} ${past ? 'is-past' : ''} ${sel ? 'is-selected' : ''} ${state.flashId === l.id ? 'is-flash' : ''}" data-id="${l.id}" style="--i:${i};--tc:var(--t-${l.type})">
    <div class="rail"><span class="t-start">${b.s}</span><span class="t-end">${b.e}</span><i class="node"></i></div>
    <div class="card" role="button" tabindex="0" data-action="open" aria-label="${esc(l.subject)}">
      <label class="pick"><input type="checkbox" data-action="select" ${sel ? 'checked' : ''} aria-label="Выбрать пару"></label>
      <span class="grip" ${dragOK ? 'draggable="true"' : ''} data-action="grip" title="${dragOK ? 'Перетащи на другую пару — они поменяются местами' : 'Сбрось фильтры, чтобы менять порядок'}">${ic('i-grip')}</span>
      <div class="card-main">
        <div class="card-top">
          <span class="num">${l.n}-я пара</span>
          <span class="badge" style="--c:var(--t-${l.type})"><i></i>${t.label}</span>
          ${l.sub ? `<span class="mini-chip">подгр. ${l.sub}</span>` : ''}
          ${l.week ? `<span class="mini-chip wk">${l.week === 1 ? 'числ.' : 'знам.'}</span>` : ''}
        </div>
        <h3 class="subj">${hi(l.subject, q)}</h3>
        <div class="meta">
          ${l.teacher ? `<span class="m">${ic('i-user')}${hi(l.teacher, q)}</span>` : ''}
          ${l.room ? `<span class="m room">${ic('i-pin')}${hi(l.room, q)}</span>` : ''}
          ${l.note ? `<span class="m" title="${esc(l.note)}">${ic('i-info')}</span>` : ''}
        </div>
      </div>
      <div class="quick">
        <button data-action="up" ${ni <= 0 ? 'disabled' : ''} aria-label="Раньше">${ic('i-up')}</button>
        <button data-action="down" ${ni >= nums.length - 1 ? 'disabled' : ''} aria-label="Позже">${ic('i-down')}</button>
      </div>
      ${live ? `<div class="livebar"><i style="width:${p.toFixed(1)}%"></i></div>` : ''}
    </div>
  </article>`;
}
function renderTimeline() {
  const all = dayLessons(), vis = visibleLessons(), box = $('#timeline');
  if (!all.length) {
    box.innerHTML = `<div class="empty"><div class="empty-art">${ic('i-moon')}</div><h3>Пар нет</h3><p>Свободный день — отдохни или займись своими проектами.</p>${state.editMode ? `<button class="btn btn-primary" data-action="add-pair">${ic('i-plus')}Добавить пару</button>` : ''}</div>`;
  } else if (!vis.length) {
    const q = state.query.toLowerCase(), hints = [];
    if (q) for (let d = 1; d <= 6; d++) {
      if (d === state.day) continue;
      const c = lessonsFor(state.group, d, parityFor(addDays(viewedMonday(), d - 1))).filter(l => matchQ(l, q)).length;
      if (c) hints.push({ d, c });
    }
    box.innerHTML = `<div class="empty"><div class="empty-art">${ic('i-search')}</div><h3>Ничего не найдено</h3><p>Попробуй изменить запрос или сбросить фильтры.</p>
      <button class="btn btn-ghost" data-action="reset-filters">${ic('i-reset')}Сбросить фильтры</button>
      ${hints.length ? `<div class="hints">${hints.map(h => `<button class="chip" data-action="jump-day" data-day="${h.d}">${DOW[h.d]} · ${h.c}</button>`).join('')}</div>` : ''}</div>`;
  } else {
    box.innerHTML = vis.map((l, i) => itemHTML(l, i)).join('');
  }
  renderBulk();
}
function renderBulk() {
  const n = state.selection.size;
  $('#bulkBar').hidden = n === 0;
  $('#selCount').textContent = 'Выбрано: ' + n;
}
function renderNow() {
  const strip = $('#nowStrip');
  if (!isTodayView()) { strip.hidden = true; return; }
  const info = nowInfo();
  strip.hidden = false;
  let tone = 'muted', label = '', subject = '', meta = '', cap = '', cd = '—', p = info.p || 0, showCd = true;
  if (info.kind === 'live') {
    const l = info.l; tone = 'ok'; label = `Идёт ${l.n}-я пара`; subject = l.subject;
    meta = [l.room, l.teacher, l.sub ? 'подгр. ' + l.sub : ''].filter(Boolean).join(' · ');
    cap = 'до звонка'; cd = fmtRemain(info.remain);
  } else if (info.kind === 'break' || info.kind === 'before') {
    const l = info.next; tone = info.kind === 'break' ? 'warn' : 'info';
    label = info.kind === 'break' ? 'Перерыв' : 'Скоро первая пара';
    subject = 'Далее: ' + l.subject;
    meta = [l.n + '-я пара', l.room, l.teacher].filter(Boolean).join(' · ');
    cap = 'до начала'; cd = fmtRemain(info.remain);
  } else if (info.kind === 'done') {
    label = 'На сегодня всё'; subject = 'Пары закончились'; meta = 'Хорошего отдыха!'; showCd = false; p = 100;
  } else {
    label = 'Сегодня пар нет'; subject = 'Выходной'; meta = 'До встречи на неделе!'; showCd = false; p = 0;
  }
  strip.className = 'now ' + tone;
  strip.innerHTML = `
    <div class="now-left"><span class="now-tag"><i class="pulse"></i>${esc(label)}</span><b class="now-subj">${esc(subject)}</b><span class="now-meta">${esc(meta)}</span></div>
    ${showCd ? `<div class="now-right"><span class="cd" id="cdTime">${cd}</span><small>${esc(cap)}</small></div>` : ''}
    <div class="now-prog"><i id="nowProg" style="width:${clamp(p, 0, 100)}%"></i></div>`;
}
function renderBells() {
  const info = nowInfo();
  const html = BELLS.map(b => {
    const cur = info.kind === 'live' && info.l.n === b.n;
    const soon = (info.kind === 'break' || info.kind === 'before') && info.next.n === b.n;
    return `<div class="bell-row ${cur ? 'cur' : soon ? 'soon' : ''}"><span class="bn">${b.n}</span><span class="bt">${b.s} – ${b.e}</span>${cur ? '<span class="bm">сейчас</span>' : soon ? '<span class="bm">скоро</span>' : ''}</div>`;
  }).join('');
  $('#bellsList').innerHTML = html;
  $('#bellsSheet').innerHTML = html;
}
function renderWeekBars() {
  const m = viewedMonday(), now = new Date();
  const counts = [1, 2, 3, 4, 5, 6].map(d => lessonsFor(state.group, d, parityFor(addDays(m, d - 1))).length);
  const max = Math.max(1, ...counts);
  $('#weekBars').innerHTML = counts.map((c, i) => {
    const d = i + 1, today = sameDay(addDays(m, i), now);
    return `<button class="wbar ${state.day === d ? 'active' : ''}" data-day="${d}"><span class="wd">${DOW[d]}${today ? '•' : ''}</span><span class="track"><i style="width:${c / max * 100}%"></i></span><span class="wc">${c}</span></button>`;
  }).join('');
}
function renderViews() {
  const row = $('#viewsRow');
  row.hidden = !prefs.views.length;
  row.innerHTML = prefs.views.map(v => `<span class="view-chip"><button data-action="apply-view" data-id="${v.id}" title="Применить вид">${ic('i-star')}${esc(v.name)}</button><button class="vx" data-action="del-view" data-id="${v.id}" aria-label="Удалить вид">${ic('i-x')}</button></span>`).join('');
}
function renderGroupsList() {
  $('#groupsList').innerHTML = data.groups.map(g => {
    const total = Object.values(data.schedule[g]).reduce((s, a) => s + a.length, 0);
    return `<div class="group-row"><b>${esc(g)}</b><small>${plural(total, 'пара', 'пары', 'пар')} в неделе</small><button class="icon-btn" data-action="del-group" data-g="${esc(g)}" ${data.groups.length <= 1 ? 'disabled' : ''} aria-label="Удалить группу ${esc(g)}">${ic('i-trash')}</button></div>`;
  }).join('');
}
function updateEditUI() {
  document.body.classList.toggle('editing', state.editMode);
  $('#btnEdit').classList.toggle('active', state.editMode);
  $('#btnEdit span').textContent = state.editMode ? 'Готово' : 'Правка';
  $('#fab').hidden = !state.editMode;
  $('#btnAddGroup').hidden = !state.editMode;
  $('#sortSelect').disabled = state.editMode;
}
function renderAll() {
  state.lastNowKey = '';
  renderGroupSelect(); renderWeekChip(); renderWeekNav(); renderDays();
  renderDayHead(); renderTimeline(); renderNow(); renderBells(); renderWeekBars();
  renderViews(); renderGroupsList(); updateEditUI();
  syncControls();
}
function renderContent() { renderDayHead(); renderTimeline(); }
function syncControls() {
  $$('#typeChips .chip').forEach(c => c.classList.toggle('active', c.dataset.type === prefs.typeFilter));
  $$('#subSeg button').forEach(c => c.classList.toggle('active', String(c.dataset.sub) === String(prefs.subFilter)));
  $('#sortSelect').value = prefs.sort;
  $$('#themeSeg button').forEach(b => b.classList.toggle('active', b.dataset.theme === prefs.theme));
  $$('#paritySeg button').forEach(b => b.classList.toggle('active', b.dataset.parity === prefs.parityMode));
  $$('#densitySeg button').forEach(b => b.classList.toggle('active', b.dataset.density === prefs.density));
  $$('#accentRow button').forEach(b => b.classList.toggle('active', b.dataset.accent === prefs.accent));
  $('#accentName').textContent = ACCENT_NAMES[prefs.accent] || 'Индиго';
}

/* ---------- Live-тик ---------- */
function updateLive() {
  if (!isTodayView()) return;
  const t = new Date(), mins = t.getHours() * 60 + t.getMinutes() + t.getSeconds() / 60;
  const map = new Map(dayLessons().map(l => [l.id, l]));
  $$('#timeline .item').forEach(el => {
    const l = map.get(el.dataset.id); if (!l) return;
    const b = BELLS[l.n - 1];
    const live = mins >= b.sm && mins < b.em, past = mins >= b.em;
    el.classList.toggle('is-live', live); el.classList.toggle('is-past', past);
    let bar = el.querySelector('.livebar');
    if (live) {
      if (!bar) { bar = document.createElement('div'); bar.className = 'livebar'; bar.innerHTML = '<i></i>'; el.querySelector('.card').appendChild(bar); }
      bar.firstChild.style.width = clamp((mins - b.sm) / (b.em - b.sm) * 100, 0, 100) + '%';
    } else if (bar) bar.remove();
  });
}
function tick() {
  const now = new Date(), ds = sod(now).toDateString();
  if (ds !== state.lastDate) { state.lastDate = ds; renderAll(); }
  const info = nowInfo();
  const key = info.kind + ':' + ((info.l && info.l.id) || '') + ':' + ((info.next && info.next.id) || '');
  if (key !== state.lastNowKey) {
    state.lastNowKey = key;
    renderNow(); renderBells();
    if (info.kind === 'live') { const logo = $('#logoBell'); logo.classList.remove('ring'); void logo.offsetWidth; logo.classList.add('ring'); }
  }
  const cd = $('#cdTime'); if (cd && info.remain != null) cd.textContent = fmtRemain(info.remain);
  const pr = $('#nowProg'); if (pr && info.p != null) pr.style.width = clamp(info.p, 0, 100) + '%';
  updateLive();
  document.title = info.kind === 'live' && info.l
    ? `▸ ${fmtRemain(info.remain)} · ${info.l.subject} — CollegeApps`
    : 'CollegeApps — расписание пар';
}

/* ---------- Тосты ---------- */
function toast(msg, { icon = 'i-check', tone = 'ok', action = null, duration = 3200 } = {}) {
  const box = $('#toasts');
  while (box.children.length >= 3) box.firstChild.remove();
  const el = document.createElement('div');
  el.className = 'toast ' + tone;
  el.innerHTML = `${ic(icon)}<span class="t-msg">${esc(msg)}</span>${action ? `<button class="t-act">${esc(action.label)}</button>` : ''}<button class="t-x" aria-label="Закрыть">${ic('i-x')}</button>`;
  const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 260); };
  el.querySelector('.t-x').onclick = kill;
  if (action) el.querySelector('.t-act').onclick = () => { action.cb(); kill(); };
  box.appendChild(el);
  if (duration > 0) setTimeout(() => { if (el.isConnected) kill(); }, duration);
}

/* ---------- Undo ---------- */
function snapshot() { state.undo.push(deep(data)); if (state.undo.length > 10) state.undo.shift(); }
function undo() {
  const s = state.undo.pop(); if (!s) return;
  data = s;
  if (!data.groups.includes(state.group)) state.group = data.groups[0];
  state.selection.clear(); saveData(); closeDrawer(); renderAll();
  toast('Восстановлено', { icon: 'i-reset' });
}

/* ---------- Мутации ---------- */
function findLesson(id) {
  for (let d = 1; d <= 6; d++) {
    const arr = data.schedule[state.group][d];
    const i = arr.findIndex(l => l.id === id);
    if (i >= 0) return { lesson: arr[i], day: d, index: i };
  }
  return null;
}
function deleteLesson(id) {
  const f = findLesson(id); if (!f) return;
  snapshot();
  data.schedule[state.group][f.day].splice(f.index, 1);
  state.selection.delete(id); saveData(); closeDrawer(); renderAll();
  toast(`«${f.lesson.subject}» удалена`, { icon: 'i-trash', tone: 'warn', duration: 6500, action: { label: 'Отменить', cb: undo } });
}
function bulkDelete() {
  const ids = [...state.selection]; if (!ids.length) return;
  snapshot();
  for (let d = 1; d <= 6; d++) data.schedule[state.group][d] = data.schedule[state.group][d].filter(l => !ids.includes(l.id));
  state.selection.clear(); saveData(); renderAll();
  toast(plural(ids.length, 'пара удалена', 'пары удалены', 'пар удалено'), { icon: 'i-trash', tone: 'warn', duration: 6500, action: { label: 'Отменить', cb: undo } });
}
function swapSlots(arr, par, a, b) {
  if (a === b) return false;
  arr.forEach(l => { if (l.week === 0 || l.week === par) { if (l.n === a) l.n = b; else if (l.n === b) l.n = a; } });
  return true;
}
function slotSwap(id, dir) {
  const arr = data.schedule[state.group][state.day], par = parityFor(viewedDate());
  const mine = arr.find(l => l.id === id); if (!mine) return;
  const nums = [...new Set(arr.filter(l => l.week === 0 || l.week === par).map(l => l.n))].sort((a, b) => a - b);
  const i = nums.indexOf(mine.n), j = i + dir;
  if (j < 0 || j >= nums.length) return;
  swapSlots(arr, par, nums[i], nums[j]); saveData(); renderAll();
}
function slotConflict(day, n, sub, week, excludeId) {
  return (data.schedule[state.group][day] || []).find(l =>
    l.id !== excludeId && l.n === n &&
    (l.sub === 0 || sub === 0 || l.sub === sub) &&
    (l.week === 0 || week === 0 || l.week === week));
}

/* ---------- Drawer ---------- */
let lastFocus = null;
function openDrawer(mode, payload = {}) {
  state.drawer = { mode, ...payload };
  lastFocus = document.activeElement;
  renderDrawer();
  $('#drawerScrim').classList.add('show');
  $('#drawer').classList.add('show');
  $('#drawer').setAttribute('aria-hidden', 'false');
  document.body.classList.add('locked', 'drawer-open');
  setTimeout(() => { const f = $('#drawerContent [autofocus]') || $('#drawerContent button'); if (f) f.focus(); }, 120);
}
function closeDrawer() {
  if (!state.drawer) return;
  state.drawer = null;
  $('#drawerScrim').classList.remove('show');
  $('#drawer').classList.remove('show');
  $('#drawer').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('drawer-open');
  if (!document.body.classList.contains('sheet-open')) document.body.classList.remove('locked');
  if (lastFocus && lastFocus.isConnected) lastFocus.focus();
}
function drRow(icon, label, value) {
  return `<div class="dr-row">${ic(icon)}<span class="dl">${esc(label)}</span><span class="dv">${esc(value)}</span></div>`;
}
function renderDrawer() {
  const d = state.drawer; if (!d) return;
  const box = $('#drawerContent');
  if (d.mode === 'group') {
    box.innerHTML = `
      <header class="dr-head"><span class="dr-kicker">Новая группа</span><button class="icon-btn" data-action="close" aria-label="Закрыть">${ic('i-x')}</button></header>
      <form id="groupForm">
        <label class="f"><span>Название группы *</span><input name="name" required maxlength="16" placeholder="Например, ИСП-24" autofocus autocomplete="off"></label>
        <p class="hint">Создастся пустое расписание — заполни его в режиме правки.</p>
        <p class="form-err" id="formErr" hidden></p>
        <div class="dr-actions"><button type="submit" class="btn btn-primary">${ic('i-check')}Создать</button><button type="button" class="btn btn-ghost" data-action="close">Отмена</button></div>
      </form>`;
    return;
  }
  if (d.mode === 'view') {
    const f = findLesson(d.id); if (!f) { closeDrawer(); return; }
    const l = f.lesson, b = BELLS[l.n - 1], t = TYPES[l.type];
    box.innerHTML = `
      <header class="dr-head"><span class="badge" style="--c:var(--t-${l.type})"><i></i>${t.label}</span><button class="icon-btn" data-action="close" aria-label="Закрыть">${ic('i-x')}</button></header>
      <h2 class="dr-title">${esc(l.subject)}</h2>
      ${drRow('i-clock', 'Время', `${l.n}-я пара · ${b.s}–${b.e} · 90 мин`)}
      ${drRow('i-cal', 'День', `${DOW_FULL[f.day]}, ${fmtDate(addDays(viewedMonday(), f.day - 1))}`)}
      ${drRow('i-user', 'Преподаватель', l.teacher || '—')}
      ${drRow('i-pin', 'Аудитория', l.room || '—')}
      ${drRow('i-users', 'Подгруппа', l.sub ? l.sub + '-я' : 'вся группа')}
      ${drRow('i-cal', 'Неделя', l.week === 1 ? 'числитель' : l.week === 2 ? 'знаменатель' : 'каждая')}
      ${l.note ? drRow('i-info', 'Заметка', l.note) : ''}
      <div class="dr-actions">
        <button class="btn btn-primary" data-action="edit">${ic('i-pen')}Изменить</button>
        <button class="btn btn-ghost" data-action="share">${ic('i-share')}Поделиться</button>
        <button class="btn btn-danger-ghost" data-action="delete">${ic('i-trash')}Удалить</button>
      </div>`;
    return;
  }
  /* edit / new */
  const isNew = d.mode === 'new';
  const f = isNew ? null : findLesson(d.id);
  if (!isNew && !f) { closeDrawer(); return; }
  const day = isNew ? (d.day || state.day) : f.day;
  let defN = 1;
  if (isNew) {
    const used = new Set(dayLessons().map(l => l.n));
    defN = [1, 2, 3, 4, 5, 6, 7].find(n => !used.has(n)) || clamp(Math.max(...used, 0) + 1, 1, 7);
  }
  const l = isNew ? { subject: '', teacher: '', room: '', type: 'practice', week: 0, sub: 0, note: '', n: defN } : f.lesson;
  const opt = (v, cur, label) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(label)}</option>`;
  box.innerHTML = `
    <header class="dr-head"><span class="dr-kicker">${isNew ? 'Новая пара' : 'Изменение пары'}</span><button class="icon-btn" data-action="close" aria-label="Закрыть">${ic('i-x')}</button></header>
    <form id="lessonForm" data-id="${isNew ? '' : l.id}" data-origday="${day}">
      <label class="f"><span>Предмет *</span><input name="subject" required maxlength="120" value="${esc(l.subject)}" autofocus autocomplete="off"></label>
      <div class="f2">
        <label class="f"><span>День</span><select name="day">${[1, 2, 3, 4, 5, 6].map(x => opt(x, day, DOW_FULL[x])).join('')}</select></label>
        <label class="f"><span>Пара</span><select name="n">${BELLS.map(b => opt(b.n, l.n, `${b.n} · ${b.s}–${b.e}`)).join('')}</select></label>
      </div>
      <div class="f2">
        <label class="f"><span>Тип</span><select name="type">${Object.entries(TYPES).map(([k, t]) => opt(k, l.type, t.label)).join('')}</select></label>
        <label class="f"><span>Подгруппа</span><select name="sub">${opt(0, l.sub, 'Вся группа')}${opt(1, l.sub, '1-я')}${opt(2, l.sub, '2-я')}</select></label>
      </div>
      <div class="f2">
        <label class="f"><span>Неделя</span><select name="week">${opt(0, l.week, 'Каждая')}${opt(1, l.week, 'Числитель')}${opt(2, l.week, 'Знаменатель')}</select></label>
        <label class="f"><span>Аудитория</span><input name="room" maxlength="24" value="${esc(l.room)}" autocomplete="off"></label>
      </div>
      <label class="f"><span>Преподаватель</span><input name="teacher" maxlength="80" value="${esc(l.teacher)}" autocomplete="off"></label>
      <label class="f"><span>Заметка</span><textarea name="note" rows="3" maxlength="300">${esc(l.note)}</textarea></label>
      <p class="form-err" id="formErr" hidden></p>
      <div class="dr-actions"><button type="submit" class="btn btn-primary">${ic('i-check')}Сохранить</button><button type="button" class="btn btn-ghost" data-action="close">Отмена</button></div>
    </form>`;
}
function submitLesson(form) {
  const fd = new FormData(form);
  const id = form.dataset.id || null;
  const origDay = +form.dataset.origday;
  const day = clamp(+fd.get('day'), 1, 6);
  const lesson = {
    id: id || uid(),
    n: clamp(+fd.get('n'), 1, 7),
    subject: String(fd.get('subject') || '').trim().slice(0, 120),
    teacher: String(fd.get('teacher') || '').trim().slice(0, 80),
    room: String(fd.get('room') || '').trim().slice(0, 24),
    type: TYPES[fd.get('type')] ? fd.get('type') : 'lecture',
    week: [0, 1, 2].includes(+fd.get('week')) ? +fd.get('week') : 0,
    sub: [0, 1, 2].includes(+fd.get('sub')) ? +fd.get('sub') : 0,
    note: String(fd.get('note') || '').trim().slice(0, 300)
  };
  const err = $('#formErr');
  if (!lesson.subject) { err.textContent = 'Укажи название предмета.'; err.hidden = false; return; }
  const clash = slotConflict(day, lesson.n, lesson.sub, lesson.week, id);
  if (clash) {
    err.textContent = `На это время уже есть «${clash.subject}» (${clash.sub ? 'подгр. ' + clash.sub : 'вся группа'}). Выбери другую пару, подгруппу или неделю.`;
    err.hidden = false; return;
  }
  if (id) {
    const f = findLesson(id);
    if (f) data.schedule[state.group][f.day].splice(f.index, 1);
  }
  data.schedule[state.group][day].push(lesson);
  state.day = day; state.flashId = lesson.id;
  saveData(); closeDrawer(); renderAll();
  setTimeout(() => { state.flashId = null; }, 1200);
  toast(id ? 'Пара сохранена' : 'Пара добавлена');
}
function submitGroup(form) {
  const name = String(new FormData(form).get('name') || '').trim().toUpperCase().slice(0, 16);
  const err = $('#formErr');
  if (!name) { err.textContent = 'Укажи название группы.'; err.hidden = false; return; }
  if (data.groups.includes(name)) { err.textContent = 'Такая группа уже есть.'; err.hidden = false; return; }
  data.groups.push(name);
  data.schedule[name] = {}; for (let d = 1; d <= 6; d++) data.schedule[name][d] = [];
  state.group = name; prefs.group = name;
  saveData(); savePrefs(); closeDrawer(); renderAll();
  toast(`Группа ${name} создана`);
}

/* ---------- Поделиться ---------- */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e2) { return false; }
  }
}
async function shareLesson(id) {
  const f = findLesson(id); if (!f) return;
  const l = f.lesson, b = BELLS[l.n - 1];
  const text = [
    `${l.n}-я пара · ${l.subject}`,
    `${b.s}–${b.e} · ${DOW_FULL[f.day]}, ${fmtDate(addDays(viewedMonday(), f.day - 1))}`,
    [l.teacher, l.room ? 'ауд. ' + l.room : '', l.sub ? 'подгр. ' + l.sub : '', l.week === 1 ? 'числитель' : l.week === 2 ? 'знаменатель' : ''].filter(Boolean).join(' · '),
    `Группа ${state.group} · CollegeApps`
  ].join('\n');
  if (navigator.share) {
    try { await navigator.share({ title: 'CollegeApps', text }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  toast(await copyText(text) ? 'Скопировано в буфер обмена' : 'Не удалось скопировать', { icon: 'i-share', tone: 'ok' });
}

/* ---------- Виды ---------- */
function saveView() {
  const v = { id: uid(), group: state.group, type: prefs.typeFilter, sub: String(prefs.subFilter), sort: prefs.sort };
  if (prefs.views.some(x => x.group === v.group && x.type === v.type && x.sub === v.sub && x.sort === v.sort)) {
    toast('Такой вид уже сохранён', { icon: 'i-star', tone: 'info' }); return;
  }
  if (prefs.views.length >= 6) { toast('Максимум 6 видов — удали ненужный', { icon: 'i-star', tone: 'warn' }); return; }
  v.name = v.group
    + (v.type !== 'all' ? ' · ' + TYPES[v.type].label : '')
    + (v.sub !== 'all' ? ' · подгр. ' + v.sub : '')
    + (v.sort !== 'time' ? (v.sort === 'subject' ? ' · по предмету' : ' · по аудитории') : '');
  prefs.views.push(v); savePrefs(); renderViews();
  toast('Вид сохранён', { icon: 'i-star' });
}
function applyView(id) {
  const v = prefs.views.find(x => x.id === id); if (!v) return;
  if (data.groups.includes(v.group)) { state.group = v.group; prefs.group = v.group; }
  prefs.typeFilter = v.type; prefs.subFilter = v.sub; prefs.sort = v.sort;
  state.selection.clear(); savePrefs(); renderAll();
  toast('Вид применён', { icon: 'i-star' });
}
function delView(id) {
  const i = prefs.views.findIndex(x => x.id === id); if (i < 0) return;
  const [v] = prefs.views.splice(i, 1); savePrefs(); renderViews();
  toast('Вид удалён', { icon: 'i-trash', tone: 'warn', duration: 5000, action: { label: 'Отменить', cb: () => { prefs.views.splice(Math.min(i, prefs.views.length), 0, v); savePrefs(); renderViews(); } } });
}

/* ---------- Данные: экспорт / импорт / сброс ---------- */
function exportJSON() {
  const payload = { app: 'CollegeApps', version: 2, exportedAt: new Date().toISOString(), groups: data.groups, schedule: data.schedule };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'), d = new Date();
  a.href = URL.createObjectURL(blob);
  a.download = `collegeapps-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Расписание экспортировано', { icon: 'i-download' });
}
async function importJSON(file) {
  try {
    const norm = normalizeData(JSON.parse(await file.text()));
    if (!norm) throw new Error('bad');
    snapshot(); data = norm;
    if (!data.groups.includes(state.group)) state.group = data.groups[0];
    state.selection.clear(); saveData(); renderAll();
    toast('Импортировано: ' + plural(data.groups.length, 'группа', 'группы', 'групп'), { icon: 'i-upload', duration: 6500, action: { label: 'Отменить', cb: undo } });
  } catch (e) {
    toast('Не удалось прочитать файл — нужен JSON, экспортированный из CollegeApps', { icon: 'i-alert', tone: 'danger', duration: 5000 });
  }
}
function askReset() {
  toast('Сбросить все правки и вернуть стартовое расписание?', {
    icon: 'i-reset', tone: 'warn', duration: 7000,
    action: { label: 'Сбросить', cb: () => { snapshot(); data = seedData(); state.group = data.groups[0]; state.selection.clear(); saveData(); renderAll(); toast('Расписание сброшено', { icon: 'i-reset', duration: 6500, action: { label: 'Отменить', cb: undo } }); } }
  });
}
function askDeleteGroup(g) {
  toast(`Удалить группу ${g} и всё её расписание?`, {
    icon: 'i-trash', tone: 'warn', duration: 7000,
    action: { label: 'Удалить', cb: () => {
      if (data.groups.length <= 1) return;
      snapshot();
      data.groups = data.groups.filter(x => x !== g); delete data.schedule[g];
      if (state.group === g) state.group = data.groups[0];
      state.selection.clear(); saveData(); renderAll();
      toast(`Группа ${g} удалена`, { icon: 'i-trash', tone: 'warn', duration: 6500, action: { label: 'Отменить', cb: undo } });
    } }
  });
}

/* ---------- Тема / настройки ---------- */
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const resolved = prefs.theme === 'auto' ? (darkMQ.matches ? 'dark' : 'light') : prefs.theme;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.accent = prefs.accent;
  $('#metaTheme').content = resolved === 'dark' ? '#0b1020' : '#f4f2ea';
  $('#btnTheme use').setAttribute('href', resolved === 'dark' ? '#i-sun' : '#i-moon');
  $('#btnTheme').setAttribute('aria-label', resolved === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  document.body.dataset.density = prefs.density;
}
function openSheet() {
  syncControls(); renderGroupsList(); renderBells();
  $('#installHint').textContent = installHintText();
  $('#sheetScrim').classList.add('show');
  $('#sheet').classList.add('show');
  $('#sheet').setAttribute('aria-hidden', 'false');
  document.body.classList.add('locked', 'sheet-open');
  setTimeout(() => $('#btnCloseSheet').focus(), 120);
}
function closeSheet() {
  $('#sheetScrim').classList.remove('show');
  $('#sheet').classList.remove('show');
  $('#sheet').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('sheet-open');
  if (!document.body.classList.contains('drawer-open')) document.body.classList.remove('locked');
}
function toggleEdit() {
  state.editMode = !state.editMode;
  state.selection.clear();
  if (state.editMode && !state.editHintShown) {
    state.editHintShown = true;
    toast('Режим правки: добавляй, удаляй и меняй пары местами', { icon: 'i-pen', tone: 'info', duration: 4000 });
  }
  renderAll();
}

/* ---------- PWA ---------- */
let swReg = null, deferredPrompt = null, hadController = false, refreshing = false;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
function installHintText() {
  if (isIOS) return 'На iPhone: открой в Safari → «Поделиться» → «На экран „Домой“».';
  if (deferredPrompt) return 'Нажми кнопку выше — приложение появится на рабочем столе и будет работать офлайн.';
  return 'Если кнопка неактивна, установи через меню браузера: «Установить приложение» / «Добавить на главный экран».';
}
async function doInstall() {
  if (!deferredPrompt) { toast(installHintText(), { icon: 'i-info', tone: 'info', duration: 6000 }); return; }
  deferredPrompt.prompt();
  const r = await deferredPrompt.userChoice;
  if (r.outcome === 'accepted') toast('Устанавливаю…', { icon: 'i-download' });
  deferredPrompt = null; $('#btnInstall').hidden = true;
}
function showUpdateToast(reg) {
  toast('Доступна новая версия приложения', {
    icon: 'i-reset', tone: 'info', duration: 9000,
    action: { label: 'Обновить', cb: () => { if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } }
  });
}
async function registerSW() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  try {
    hadController = !!navigator.serviceWorker.c