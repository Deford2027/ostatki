'use strict';
const APP_VERSION = '1.33';
window.addEventListener('error', e => {
  const t = document.getElementById('toast');
  if (t) { t.textContent = 'Ошибка: ' + (e.message || e); t.hidden = false; }
});
/* Ачоты — заявки, остатки материала и заработок. Данные только на телефоне (localStorage). */

const KEY = 'ostatki.v1';
const DRAFT = 'ostatki.draft';

const BASE_WORKS = [ // порядок на экране; qty — можно указать количество
  { id: 'inet',   name: 'Ввод интернет' },
  { id: 'ott',    name: 'ОТТ ТВ' },
  { id: 'tv',     name: 'ТВ',              qty: true },
  { id: 'atv',    name: 'Андроид ТВ',      qty: true },
  { id: 'amini',  name: 'Андроид мини',    qty: true },
  { id: 'cam',    name: 'Камера подвес',   qty: true },
  { id: 'sim',    name: 'Доставка сим',    qty: true },
  { id: 'camdel', name: 'Доставка камеры', qty: true },
  { id: 'dop',    name: 'Доп работы' },
];
// порядок в тексте, как в отчётах: ввод инет Отт ТВ андроид мини ТВ доставка сим камера подвес
const TEXT_ORDER = ['inet', 'ott', 'amini', 'atv', 'tv', 'sim', 'camdel', 'cam'];
// все работы: базовые + свои из настроек (свои стоят перед «Доп работами»)
// W() – все (и убранные: нужны для старых заявок и цен), WV() – только видимые на экране «Заявка»
function W() {
  const names = S.settings.names || {};
  const custom = (S.settings.custom || []).map(c => ({ id: c.id, name: c.name, qty: !!c.qty, custom: true }));
  const base = BASE_WORKS.map(w => names[w.id] ? Object.assign({}, w, { name: names[w.id] }) : w);
  const dop = base.find(w => w.id === 'dop');
  return base.filter(w => w.id !== 'dop').concat(custom, [dop]);
}
const WV = () => W().filter(w => !(S.settings.hidden || []).includes(w.id));
const textOrder = () => TEXT_ORDER.concat((S.settings.custom || []).map(c => c.id), ['dop']);

const MATS = [
  // slide: ползунок (0 = не тратил, дальше от min до max с шагом 1); even: только чётные
  { id: 'opt',    name: 'Оптический кабель',   short: 'Оптика',       unit: 'м',  slide: { min: 20, max: 300 } },
  { id: 'adv',    name: 'Адваки',              short: 'Адваки',       unit: 'шт', even: true },
  { id: 'utpOut', name: 'Уличная витая пара',  short: 'Уличная UTP',  unit: 'м',  slide: { min: 5, max: 120 }, fold: true },
  { id: 'utpIn',  name: 'Домашняя витая пара', short: 'Домашняя UTP', unit: 'м',  slide: { min: 5, max: 50 }, fold: true },
];

const DEFAULT_VIEW = { job: 90, stock: 100, hist: 100, plan: 100, earn: 100, sheet: 100, hold: 300 };
const ZOOMS = [['job', 'Заявка'], ['stock', 'Склад'], ['hist', 'История'], ['plan', 'План'], ['earn', 'Заработок'], ['sheet', 'Шторки и настройки']];
const HOLDS = [[0, 'Без задержки'], [150, '0,15 с'], [300, '0,3 с'], [500, '0,5 с'], [800, '0,8 с']];
function applyView() {
  const v = S.settings.view;
  for (const [k] of ZOOMS) { const el = k === 'sheet' ? $('sheet') : $('tab-' + k); if (el) el.style.zoom = v[k] === 100 ? '' : v[k] / 100; }
}
function viewSheet() {
  const v = S.settings.view;
  openSheet(`<h2>Масштаб и ползунки</h2>
    <p class="hint">Меняется сразу. Меньше — больше помещается на экран.</p>
    <div class="group-title">Масштаб отображения</div>
    ${ZOOMS.map(([k, name]) => `<div class="zrow"><span>${name}</span>
      <div class="zstep"><button type="button" data-z="${k}" data-d="-5" aria-label="мельче">−</button><b id="zv_${k}">${v[k]}%</b><button type="button" data-z="${k}" data-d="5" aria-label="крупнее">+</button></div></div>`).join('')}
    <button class="link center" id="zReset">Вернуть как было</button>
    <div class="group-title">Задержка ползунка</div>
    <p class="hint">Сколько держать палец на ползунке, прежде чем он начнёт двигаться. Чтобы не сбить значение, листая страницу.</p>
    <div class="hold-pick">${HOLDS.map(([ms, t]) => `<button type="button" class="btn${v.hold === ms ? ' primary' : ''}" data-hold="${ms}">${t}</button>`).join('')}</div>
    <button class="btn full" id="zBack" style="margin-top:14px">‹ Назад в настройки</button>`, b => {
    b.onclick = e => {
      const z = e.target.closest('[data-z]');
      if (z) { const k = z.dataset.z; v[k] = Math.max(60, Math.min(130, v[k] + +z.dataset.d)); $('zv_' + k).textContent = v[k] + '%'; save(); applyView(); return; }
      const h = e.target.closest('[data-hold]');
      if (h) { v.hold = +h.dataset.hold; b.querySelectorAll('[data-hold]').forEach(x => x.classList.toggle('primary', x === h)); save(); return; }
      if (e.target.closest('#zReset')) { Object.assign(v, DEFAULT_VIEW, { hold: v.hold }); save(); applyView(); viewSheet(); return; }
      if (e.target.closest('#zBack')) settingsSheet();
    };
  });
}
const DEFAULT_SETTINGS = {
  tpl: {
    inet: 'ввод инет', ott: 'Отт ТВ', tv: 'ТВ', atv: 'андроид тв', amini: 'андроид мини',
    cam: 'камера подвес', sim: 'доставка сим', camdel: 'доставка камеры', dop: 'доп работы',
    opt: 'оптика {n}м', adv: '{n} {адвак,адвака,адваков}', utpOut: 'ютп4 {n}м', utpIn: 'ютп2 {n}м',
  },
  price: { inet: 2000, ott: 0, tv: 0, atv: 0, amini: 0, cam: 1400, sim: 0, camdel: 0, dop: 200 },
  defWorks: ['inet', 'sim'],
  stats: ['inet'],
  low: { opt: 200, adv: 10, utpOut: 50, utpIn: 50 },
  defMat: { opt: 0, adv: 0, utpOut: 0, utpIn: 0 },   // сколько материала стоит сразу в новой заявке
  districts: ['Тогучин', 'Черепаново', 'Березиково', 'Маслянино', 'Коурак'],
};
// тексты прошлых версий — обновляем на новые, если пользователь их не менял
const OLD_TPL = { ott: 'отт тв', tv: 'тв', atv: 'андроид тв', cam: 'камера подвес {n}шт', utpOut: 'ютп4 ул {n}м', utpIn: 'ютп4 {n}м' };

/* ---------- состояние ---------- */
let S = load();
let tab = 'job';
let period = 'month';
let editId = null;
let histDay = null;   // день в «Истории»
let earnMonth = null; // 'ГГГГ-ММ' в «Заработке»
let form = emptyForm();

function emptyForm() {
  const works = {}, qty = {};
  if (typeof S !== 'undefined' && S) for (const w of WV()) if (S.settings.defWorks.includes(w.id)) { works[w.id] = true; if (w.qty) qty[w.id] = 1; }
  return { date: '', who: 'both', acc: '', works, qty, dopText: '', mat: defMatForm() };
}
function defMatForm() {
  const d = (typeof S !== 'undefined' && S && S.settings.defMat) || {}, mat = {};
  for (const id of ['opt', 'adv', 'utpOut', 'utpIn']) { const v = +d[id] || 0; mat[id] = v > 0 ? String(v) : ''; }  // без num/fmt – они объявлены ниже
  return mat;
}
const clone = o => JSON.parse(JSON.stringify(o));
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!s || typeof s !== 'object') s = {};
  s.v = 1;
  s.jobs = Array.isArray(s.jobs) ? s.jobs : [];
  s.receipts = Array.isArray(s.receipts) ? s.receipts : [];
  s.dayDistrict = s.dayDistrict || {};
  s.fuel = s.fuel || {};     // { 'ГГГГ-ММ': [{ id, date, kind: 'under'|'over', l }] } — недолив/перелив с топливной
  s.checks = s.checks || {}; // { 'ГГГГ-ММ': [{ id, what, sum }] } — чеки месяца
  for (const k of Object.keys(s.checks)) if (k.length === 10) { // 1.9 хранила по дням
    const mk = k.slice(0, 7); s.checks[mk] = (s.checks[mk] || []).concat(s.checks[k].map(c => Object.assign({ date: k }, c))); delete s.checks[k];
  }
  s.plan = s.plan || {}; // { 'ГГГГ-ММ-ДД': { district, off, note } }
  s.settings = s.settings || {};
  const st = s.settings;
  if (st.tpl && !st.tplV2) for (const k in OLD_TPL) if (st.tpl[k] === OLD_TPL[k]) delete st.tpl[k];
  st.tplV2 = true;
  if (!st.v3) {
    if (st.tpl && st.tpl.atv === 'андроид мини') delete st.tpl.atv;
    if (st.price && st.price.atv) { st.price.amini = st.price.atv; }
    for (const j of s.jobs) if (j.works && j.works.atv) {
      j.works.amini = true; delete j.works.atv;
      if (j.qty && j.qty.atv) { j.qty.amini = j.qty.atv; delete j.qty.atv; }
    }
    st.v3 = true;
  }
  st.tpl = Object.assign({}, DEFAULT_SETTINGS.tpl, st.tpl);
  st.price = Object.assign({}, DEFAULT_SETTINGS.price, st.price);
  st.low = Object.assign({}, DEFAULT_SETTINGS.low, st.low);
  st.defMat = Object.assign({}, DEFAULT_SETTINGS.defMat, st.defMat);
  if (!Array.isArray(st.defWorks)) st.defWorks = DEFAULT_SETTINGS.defWorks.slice();
  if (!Array.isArray(st.custom)) st.custom = [];
  st.view = Object.assign({}, DEFAULT_VIEW, st.view);  // масштаб экранов (%) и задержка ползунка (мс)
  if (!Array.isArray(st.hidden)) st.hidden = [];     // убранные с экрана работы (базовые и свои)
  if (!st.names || typeof st.names !== 'object') st.names = {};   // свои названия базовых работ
  if (!Array.isArray(st.stats)) st.stats = DEFAULT_SETTINGS.stats.slice();
  if (!Array.isArray(st.districts)) st.districts = DEFAULT_SETTINGS.districts.slice();
  if (!Array.isArray(st.workers) || st.workers.length !== 2) st.workers = ['Тима', 'Женя'];
  for (const mk of Object.keys(s.checks)) for (const c of s.checks[mk]) if (!c.date) c.date = mk + '-01';
  for (const j of s.jobs) {
    if (!j.qty) j.qty = {};
    if (j.camQty && !j.qty.cam) j.qty.cam = j.camQty;
    delete j.camQty;
  }
  return s;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Не удалось сохранить: ' + e.message); }
  if (HAS_SYNC) Sync.touch('achoty');
}

/* ---------- синхронизация (sync.js, Яндекс Облако: cloud/fn) ----------
   В облако идёт всё, кроме масштаба экранов и задержки ползунка (settings.view) – они у каждого телефона свои. */
const HAS_SYNC = typeof Sync !== 'undefined';   // Sync объявлен через const в sync.js – на window его нет
function setupSync() {
  if (!HAS_SYNC) return;
  Sync.add('achoty', {
    get() { const d = clone(S); delete d.settings.view; return d; },
    apply(next) {
      const d = clone(next); d.settings = Object.assign({}, d.settings, { view: S.settings.view });
      try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
      S = load();
      renderWorksList(); syncJob(); syncHeader(); renderAll();
    },
    ready: () => $('sheet').hidden,   // пока открыта шторка (форма), чужие изменения не подкладываем
  });
  Sync.on(syncStatusUi);
  Sync.start();
}
let syncAt = 0;
function syncStatusText() {
  const st = Sync.state;
  if (!Sync.signed) return Sync.error || 'Выключена';
  if (st === 'busy') return 'Синхронизируется…';
  if (st === 'ok') return 'Всё синхронизировано' + (syncAt ? ' · ' + timeStr(syncAt) : '');
  if (st === 'err') return Sync.error || 'Ошибка';
  if (st === 'choose') return 'Нужно выбрать, какие данные оставить';
  return 'Ждёт';
}
function syncStatusUi() {
  if (Sync.state === 'ok') syncAt = Date.now();
  const gear = $('btnSettings'); if (gear) gear.classList.toggle('sync-bad', Sync.signed && Sync.state === 'err');
  const el = $('syncStatus'); if (el) { el.textContent = syncStatusText(); el.className = 'sync-st ' + (Sync.signed ? Sync.state : 'off'); }
}
function syncBlock() {
  if (!HAS_SYNC) return '';
  return Sync.signed ? `<div class="sync-box">
      <div class="sync-row"><span>Вход: <b>${esc(Sync.email)}</b></span></div>
      <div id="syncStatus" class="sync-st"></div>
      <div class="actions"><button class="btn" id="syncNow">Синхронизировать</button><button class="btn" id="syncOut">Выйти</button></div>
    </div>` : `<div class="sync-box">
      <p class="hint">Одни и те же данные на нескольких телефонах. Войдите под одной почтой на каждом — заявки, склад, заработок, чеки, ГСМ и план будут общими. Без интернета всё работает, догонит потом.</p>
      <input id="syncEmail" type="email" placeholder="Почта" autocomplete="username" autocapitalize="off">
      <div class="pass-wrap"><input id="syncPass" type="password" placeholder="Пароль" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false">
        <button type="button" class="pass-eye" id="syncEye" aria-label="Показать пароль"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
      <div id="syncStatus" class="sync-st"></div>
      <button class="btn primary full" id="syncIn" style="margin-top:6px">Войти и синхронизировать</button>
    </div>`;
}
function bindSyncBlock(reopen) {
  if (!HAS_SYNC) return;
  syncStatusUi();
  if ($('syncEye')) $('syncEye').onclick = () => {
    const i = $('syncPass'), show = i.type === 'password';
    i.type = show ? 'text' : 'password'; $('syncEye').classList.toggle('on', show);
  };
  const btn = $('syncIn');
  if (btn) btn.onclick = async () => {
    const em = $('syncEmail').value.trim().toLowerCase(), pw = $('syncPass').value;
    if (!em || !pw) return toast('Введите почту и пароль');
    btn.disabled = true; btn.textContent = 'Входим…';
    try { await Sync.login(em, pw); toast('Вход выполнен'); closeSheet(); Sync.run(); }
    catch (e) { btn.disabled = false; btn.textContent = 'Войти и синхронизировать'; $('syncStatus').textContent = e.message; $('syncStatus').className = 'sync-st err'; }
  };
  if ($('syncNow')) $('syncNow').onclick = () => { closeSheet(); Sync.run(); toast('Синхронизирую…'); };
  if ($('syncOut')) $('syncOut').onclick = () => confirmSheet('Выйти?', 'Данные останутся на этом телефоне и в облаке, просто перестанут обмениваться.', 'Выйти', async () => { await Sync.logout(); toast('Синхронизация выключена'); });
}
function saveDraft() {
  try { localStorage.setItem(DRAFT, JSON.stringify({ form, editId })); } catch (e) {}
}
function loadDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT));
    if (d && d.form) {
      form = Object.assign(emptyForm(), d.form);
      if (!form.qty) form.qty = {};
      if (form.camQty && form.works.cam && !form.qty.cam) form.qty.cam = num(form.camQty);
      delete form.camQty;
      editId = d.editId || null;
      if (!editId) form.date = '';
    }
    if (editId && !S.jobs.some(j => j.id === editId)) editId = null;
  } catch (e) {}
}

/* ---------- утилиты ---------- */
const $ = id => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.').replace(/\s/g, '')); return isFinite(n) ? n : 0; };
const fmt = n => { n = Math.round(n * 100) / 100; return String(n).replace('.', ','); };
const money = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, a, b, c) => {
  const k = Math.abs(n), m10 = k % 10, m100 = k % 100;
  if (!Number.isInteger(k)) return b;
  if (m10 === 1 && m100 !== 11) return a;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return b;
  return c;
};
function fill(tpl, n) {
  return tpl
    .replace(/\{([^{},]+),([^{},]+),([^{},]+)\}/g, (_, a, b, c) => plural(n, a.trim(), b.trim(), c.trim()))
    .replace(/\{n\}/g, fmt(n));
}
const pad = n => String(n).padStart(2, '0');
const dayKey = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const todayKey = () => dayKey(Date.now());
const timeStr = ts => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MONTHS_N = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
const WD = ['вс','пн','вт','ср','чт','пт','сб'];
function dayTitle(key) {
  if (key === todayKey()) return 'Сегодня';
  if (key === dayKey(Date.now() - 864e5)) return 'Вчера';
  const [Y, M, D] = key.split('-').map(Number);
  return D + ' ' + MONTHS[M - 1] + (Y !== new Date().getFullYear() ? ' ' + Y : '');
}
function dateLong(key) {
  const [Y, M, D] = key.split('-').map(Number);
  return `${D} ${MONTHS[M - 1]}${Y !== new Date().getFullYear() ? ' ' + Y : ''}, ${WD[new Date(Y, M - 1, D).getDay()]}`;
}
const dateShort = ts => { const d = new Date(ts); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1); };
function shiftDay(key, d) { const [Y, M, D] = key.split('-').map(Number); return dayKey(new Date(Y, M - 1, D + d, 12).getTime()); }
const jobDate = () => form.date || todayKey();
const WHO = ['a', 'b', 'both'];
const whoName = w => w === 'a' ? S.settings.workers[0] : w === 'b' ? S.settings.workers[1] : 'Вместе';
const keyShort = key => key.slice(8, 10) + '.' + key.slice(5, 7);

/* ---------- расчёты ---------- */
const qtyOf = (j, id) => Math.max(1, num((j.qty || {})[id]) || 1);
function workText(j, id) {
  const t = S.settings.tpl;
  if (id === 'dop') return (t.dop + (j.dopText ? ' ' + j.dopText.trim() : '')).trim();
  const q = qtyOf(j, id);
  let s = t[id] || '';
  if (/\{n\}/.test(s)) s = fill(s, q);
  else if (q > 1) s += ' ' + q + 'шт';
  return s;
}
const isKalym = j => j.kind === 'kalym';
function jobText(j) {
  if (isKalym(j)) return (j.text || 'калым').trim();
  const t = S.settings.tpl, parts = [];
  if (j.acc) parts.push(j.acc.trim());
  for (const id of textOrder()) if (j.works[id]) parts.push(workText(j, id));
  for (const m of MATS) {
    const n = num(j.mat[m.id]);
    if (n > 0) parts.push(fill(t[m.id], n));
  }
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ');
}
function autoPrice(j) {
  let s = 0;
  for (const w of W()) if (j.works[w.id]) s += num(S.settings.price[w.id]) * (w.qty ? qtyOf(j, w.id) : 1);
  return s;
}
const jobPrice = j => (j.price != null && j.price !== '') ? num(j.price) : autoPrice(j);

function sumMat(list) {
  const r = { opt: 0, adv: 0, utpOut: 0, utpIn: 0 };
  for (const x of list) for (const m of MATS) r[m.id] += num(x.mat[m.id]);
  return r;
}
function stock(excludeJobId) {
  const got = sumMat(S.receipts);
  const spent = sumMat(S.jobs.filter(j => j.id !== excludeJobId));
  const left = {};
  for (const m of MATS) left[m.id] = got[m.id] - spent[m.id];
  return { got, spent, left };
}
function periodStart(p) {
  const d = new Date();
  if (p === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (p === 'month') return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  return 0;
}
// сколько было на руках сразу после последнего получения — для полоски
function levelAfterLastTake(mid) {
  const takes = S.receipts.filter(r => r.type !== 'audit' && num(r.mat[mid]) > 0);
  if (!takes.length) return 0;
  const t = Math.max(...takes.map(r => r.ts));
  const got = S.receipts.filter(r => r.ts <= t).reduce((a, r) => a + num(r.mat[mid]), 0);
  const spent = S.jobs.filter(j => j.ts <= t).reduce((a, j) => a + num(j.mat[mid]), 0);
  return got - spent;
}
const jobsOfDay = key => S.jobs.filter(j => dayKey(j.ts) === key).sort((a, b) => a.ts - b.ts);
const jobDays = () => [...new Set(S.jobs.map(j => dayKey(j.ts)))].sort();

/* ---------- район работы ---------- */
function districtOf(key) {
  if (S.dayDistrict[key]) return S.dayDistrict[key];
  const pl = S.plan[key];
  if (pl && pl.district) return pl.district; // запланированный район подставляется сам
  return key === todayKey() ? (S.lastDistrict || '') : '';
}
function setDistrict(key, v) {
  if (v) S.dayDistrict[key] = v; else delete S.dayDistrict[key];
  if (key === todayKey()) S.lastDistrict = v;
  save();
}
function districtOptions(cur) {
  const list = S.settings.districts.slice();
  if (cur && !list.includes(cur)) list.push(cur);
  return `<option value="">— выберите —</option>` +
    list.map(d => `<option value="${esc(d)}"${d === cur ? ' selected' : ''}>${esc(d)}</option>`).join('') +
    `<option value="__add">＋ Добавить район…</option>`;
}
function bindDistrictSelect(sel, key, after) {
  sel.innerHTML = districtOptions(districtOf(key));
  sel.onchange = () => {
    if (sel.value === '__add') {
      addDistrictSheet(name => { setDistrict(key, name); after && after(); }, () => (sel.innerHTML = districtOptions(districtOf(key))));
      return;
    }
    setDistrict(key, sel.value);
    after && after();
  };
}
function addDistrictSheet(onAdd, onCancel) {
  openSheet(`<h2>Новый район</h2><p class="hint">Добавится в список. Изменить список можно в ⚙ Настройках.</p>
    <label class="field"><input id="newDist" autocomplete="off" placeholder="Например, Тогучин"></label>
    <div class="actions"><button class="btn ghost" id="ndCancel">Отмена</button><button class="btn primary" id="ndOk">Добавить</button></div>`, () => {
    $('ndCancel').onclick = () => { closeSheet(); onCancel && onCancel(); };
    $('ndOk').onclick = () => {
      const v = $('newDist').value.trim();
      if (!v) return toast('Введите название');
      if (!S.settings.districts.includes(v)) S.settings.districts.push(v);
      save(); closeSheet(); onAdd(v);
    };
    setTimeout(() => { const el = $('newDist'); if (el) el.focus(); }, 100);
  });
}

/* ---------- копирование / шаринг / файлы ---------- */
async function copy(text) {
  try {
    if (window.AndroidBridge && AndroidBridge.copy) { AndroidBridge.copy(text); return true; }
  } catch (e) {}
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}
async function share(text, title) {
  try { if (window.AndroidBridge && AndroidBridge.share) { AndroidBridge.share(text, title || ''); return; } } catch (e) {}
  if (navigator.share) { try { await navigator.share({ title, text }); return; } catch (e) { return; } }
  if (await copy(text)) toast('Скопировано');
}
function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function saveFile(name, bytes, mime) {
  if (window.AndroidBridge && AndroidBridge.saveFile) {
    const r = AndroidBridge.saveFile(name, b64(bytes), mime);
    if (r === 'ok') toast('Файл сохранён в «Загрузки»');
    else if (r === 'old') toast('Нужен Android 10 или новее');
    else toast('Не удалось сохранить: ' + r);
    return;
  }
  const blob = new Blob([bytes], { type: mime });
  try {
    const file = new File([blob], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Файл скачан');
}

let toastT;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2400);
}

/* ---------- шторка ---------- */
function openSheet(html, onMount) {
  $('sheetBody').innerHTML = html;
  $('sheet').hidden = false; $('sheetBg').hidden = false;
  $('sheet').scrollTop = 0;
  if (onMount) onMount($('sheetBody'));
}
function closeSheet() { const sh = $('sheet'); sh.hidden = true; sh.style.transform = sh.style.transition = ''; $('sheetBg').hidden = true; $('sheetBg').style.opacity = ''; $('sheetBody').innerHTML = ''; }
// шторку можно смахнуть вниз: тянем за верх или когда она прокручена в самое начало
function swipeSheet() {
  const sh = $('sheet'), bg = $('sheetBg');
  let y0 = 0, x0 = 0, t0 = 0, dy = 0, mode = '';   // mode: '' – ждём, 'drag' – тянем, 'no' – не наше
  sh.addEventListener('touchstart', e => {
    if (e.touches.length > 1) { mode = 'no'; return; }
    const t = e.touches[0]; y0 = t.clientY; x0 = t.clientX; t0 = Date.now(); dy = 0;
    mode = (sh.scrollTop <= 0 || e.target.closest('.sheet-handle')) && !e.target.closest('.slide-hit, textarea') ? '' : 'no';
  }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (mode === 'no') return;
    const t = e.touches[0], ddy = t.clientY - y0, ddx = t.clientX - x0;
    if (!mode) {
      if (Math.abs(ddy) < 8 && Math.abs(ddx) < 8) return;
      if (ddy <= 0 || Math.abs(ddx) > ddy) { mode = 'no'; return; }
      mode = 'drag'; sh.style.transition = 'none'; y0 = t.clientY; t0 = Date.now();
    }
    e.preventDefault();
    dy = Math.max(0, t.clientY - y0);
    sh.style.transform = `translateY(${dy}px)`;
    bg.style.opacity = String(Math.max(0.2, 1 - dy / (sh.offsetHeight || 400)));
  }, { passive: false });
  const end = () => {
    if (mode !== 'drag') { mode = ''; return; }
    mode = '';
    const fast = dy / Math.max(1, Date.now() - t0) > 0.6;
    sh.style.transition = 'transform .2s ease';
    bg.style.transition = 'opacity .2s ease';
    if (dy > Math.min(90, sh.offsetHeight * 0.25) || (fast && dy > 30)) {
      sh.style.transform = 'translateY(100%)'; bg.style.opacity = '0';
      setTimeout(() => { bg.style.transition = ''; closeSheet(); }, 190);
    } else {
      sh.style.transform = ''; bg.style.opacity = '';
      setTimeout(() => { sh.style.transition = bg.style.transition = ''; }, 210);
    }
  };
  sh.addEventListener('touchend', end);
  sh.addEventListener('touchcancel', end);
}
function confirmSheet(title, text, okText, onOk) {
  openSheet(`<h2>${esc(title)}</h2><p class="hint">${esc(text)}</p>
    <div class="actions"><button class="btn ghost" data-x="no">Отмена</button>
    <button class="btn danger" data-x="yes">${esc(okText)}</button></div>`, b => {
    b.querySelector('[data-x=no]').onclick = closeSheet;
    b.querySelector('[data-x=yes]').onclick = () => { closeSheet(); onOk(); };
  });
}

/* ---------- экран «Заявка» ---------- */
const slideN = m => m.slide.max - m.slide.min + 1;
const slideVal = (m, i) => i <= 0 ? 0 : m.slide.min + (i - 1);
const slidePos = (m, v) => v <= 0 ? 0 : Math.max(1, Math.min(slideN(m), Math.round(v - m.slide.min) + 1));

function renderWorksList() {
  $('works').innerHTML = WV().map(w => `
    <div class="wrow" data-w="${w.id}">
      <button type="button" class="wname"><span class="box"></span>${esc(w.name)}</button>
      ${w.qty ? `<div class="wqty"><button type="button" data-q="-1" aria-label="меньше">−</button><b id="q_${w.id}">0</b><button type="button" data-q="1" aria-label="больше">+</button></div>` : ''}
    </div>`).join('');
}
function buildJobForm() {
  renderWorksList();
  const matHtml = m => m.slide ? `
    <div class="mat${m.fold ? ' msub' : ''}" id="mat_${m.id}">
      <div class="mat-row">
        <div class="mat-name">${esc(m.name)}</div>
        <label class="val"><input id="m_${m.id}" inputmode="numeric" placeholder="0"><span>${m.unit}</span></label>
      </div>
      <div class="mat-body"><div class="mat-inner">
      <div class="slide-row">
        <button type="button" class="fine" data-fine="${m.id}" data-d="-1">−</button>
        <div class="slide-hit" data-slide="${m.id}"><input type="range" id="r_${m.id}" min="0" max="${slideN(m)}" step="1" value="0" tabindex="-1"></div>
        <button type="button" class="fine" data-fine="${m.id}" data-d="1">+</button>
      </div>
      <div class="slide-lbl"><span>${m.slide.min} ${m.unit}</span><span>${m.slide.max} ${m.unit}</span></div>
      <div class="mat-left" id="left_${m.id}"></div>
      </div></div>
    </div>` : `
    <div class="mat">
      <div class="mat-row">
        <div class="mat-name">${esc(m.name)}<small>только чётное количество</small></div>
        <div class="stepper" data-target="m_${m.id}" data-step="2">
          <button type="button" data-d="-1">−</button>
          <input id="m_${m.id}" inputmode="numeric" placeholder="0">
          <button type="button" data-d="1">+</button>
        </div>
      </div>
      <div class="mat-left" id="left_${m.id}"></div>
    </div>`;
  // витая пара (fold:true) – один пункт «Витая пара», раскрывается по нажатию
  const folded = MATS.filter(m => m.fold);
  $('matInputs').innerHTML = MATS.filter(m => !m.fold).map(matHtml).join('') + (folded.length ? `
    <div class="mat grp fold" id="grpUtp">
      <div class="mat-row" data-fold="grp">
        <div class="mat-name">Витая пара<small id="grpSum"></small></div>
        <button type="button" class="fold-btn" aria-label="Показать витую пару"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>
      </div>
      <div class="mat-body"><div class="mat-inner">${folded.map(matHtml).join('')}</div></div>
    </div>` : '');

  $('works').onclick = e => {
    const row = e.target.closest('.wrow'); if (!row) return;
    const id = row.dataset.w, qb = e.target.closest('[data-q]'), was = !!form.works[id];
    if (qb) {
      const d = +qb.dataset.q, cur = form.works[id] ? qtyOf(form, id) : 0, n = Math.max(0, cur + d);
      if (n) { form.works[id] = true; form.qty[id] = n; } else { delete form.works[id]; delete form.qty[id]; }
    } else if (e.target.closest('.wname')) {
      if (form.works[id]) { delete form.works[id]; delete form.qty[id]; }
      else { form.works[id] = true; if (W().find(w => w.id === id).qty) form.qty[id] = 1; }
      if (id === 'dop' && form.works.dop) setTimeout(() => $('dopText').focus(), 50);
    } else return;
    if (id === 'cam') {
      if (!was && form.works.cam) $('grpUtp').classList.add('open');  // камера → сразу витая пара
      // стандарт уличной: 1 камера – 20 м, 2 – 45 м; ручное число не трогаем
      const CAM_UTP = { 0: num(S.settings.defMat.utpOut), 1: 20, 2: 45 }, cur = num(form.mat.utpOut);
      const n = form.works.cam ? qtyOf(form, 'cam') : 0;
      if ((!cur || Object.values(CAM_UTP).includes(cur)) && n in CAM_UTP) form.mat.utpOut = CAM_UTP[n] ? fmt(CAM_UTP[n]) : '';
    }
    syncJob();
  };
  document.querySelectorAll('#tab-job .stepper').forEach(st => {
    const inp = $(st.dataset.target), step = num(st.dataset.step) || 1;
    st.querySelectorAll('button').forEach(btn => btn.onclick = () => {
      const v = Math.max(0, num(inp.value) + num(btn.dataset.d) * step);
      inp.value = v ? fmt(v) : '';
      inp.dispatchEvent(new Event('input'));
    });
  });
  // вставка с клавиатуры в поле тоже заменяет старый номер, а не дописывает к нему
  $('acc').onpaste = e => {
    const n = accFrom((e.clipboardData || window.clipboardData).getData('text'));
    if (n) { e.preventDefault(); setAcc(n); }
  };
  $('acc').oninput = () => { form.acc = $('acc').value.replace(/[^\d\s-]/g, ''); if ($('acc').value !== form.acc) $('acc').value = form.acc; syncJob(true); };
  $('dopText').oninput = () => { form.dopText = $('dopText').value; syncJob(true); };
  for (const m of MATS) {
    const inp = $('m_' + m.id);
    inp.oninput = () => { form.mat[m.id] = inp.value; if (m.slide) $('r_' + m.id).value = slidePos(m, num(inp.value)); syncJob(true); };
    if (m.even) inp.onchange = () => {
      const v = num(inp.value);
      if (v % 2) { const e = Math.ceil(v / 2) * 2; inp.value = fmt(e); form.mat[m.id] = inp.value; syncJob(true); toast('Адваки только чётные — поставил ' + fmt(e)); }
    };
    if (m.slide) {
      const r = $('r_' + m.id);
      r.oninput = () => { const v = slideVal(m, +r.value); inp.value = v ? fmt(v) : ''; form.mat[m.id] = inp.value; syncJob(true); };
      holdSlider(r.parentElement, r);
    }
  }
  $('matInputs').addEventListener('click', e => {
    const f = e.target.closest('[data-fold]');
    if (f) { $('grpUtp').classList.toggle('open'); return; }
    const b = e.target.closest('[data-fine]'); if (!b) return;
    const m = MATS.find(x => x.id === b.dataset.fine), d = +b.dataset.d;
    let v = num(form.mat[m.id]) + d;
    if (d > 0 && v < m.slide.min) v = m.slide.min;   // с нуля сразу на минимум
    if (d < 0 && v < m.slide.min) v = 0;             // ниже минимума — «не тратил»
    $('m_' + m.id).value = v ? fmt(v) : '';
    $('m_' + m.id).dispatchEvent(new Event('input'));
  });
  $('jobDate').onclick = () => calendarSheet(jobDate(), 'Дата заявки', k => {
    form.date = k === todayKey() ? '' : k; syncJob(); syncHeader();
  });
  $('jobDateToday').onclick = () => { form.date = ''; syncJob(); syncHeader(); };

  $('btnPaste').onclick = pasteAcc;
  $('btnKalym').onclick = () => kalymSheet();
  $('btnSave').onclick = saveJob;
  $('btnClear').onclick = () => { form = emptyForm(); editId = null; syncJob(); syncHeader(); $('acc').focus(); };
  $('btnCancelEdit').onclick = () => { form = emptyForm(); editId = null; syncJob(); syncHeader(); };
}

// Ползунок двигается только после удержания пальца (~0,3 с) — чтобы не сбить значение, листая страницу.
// Мышью (веб-версия) — сразу.
const HOLD_SLOP = 10;
const holdMs = () => { const v = S.settings.view && S.settings.view.hold; return v == null ? 300 : +v; };
function holdSlider(hit, r) {
  let timer = 0, sx = 0, sy = 0, drag = false;
  const setX = x => {
    const b = r.getBoundingClientRect(), th = 30;
    const k = Math.max(0, Math.min(1, (x - b.left - th / 2) / (b.width - th)));
    const v = Math.round(k * +r.max);
    if (v !== +r.value) { r.value = v; r.oninput(); }
  };
  const stop = () => { clearTimeout(timer); timer = 0; drag = false; hit.classList.remove('drag', 'wait'); };
  hit.addEventListener('touchstart', e => {
    if (e.touches.length > 1) return stop();
    const t = e.touches[0]; sx = t.clientX; sy = t.clientY;
    hit.classList.add('wait');
    timer = setTimeout(() => {
      timer = 0; drag = true; hit.classList.remove('wait'); hit.classList.add('drag');
      try { navigator.vibrate && holdMs() && navigator.vibrate(15); } catch (_) {}
      setX(sx);
    }, holdMs());
  }, { passive: true });
  hit.addEventListener('touchmove', e => {
    const t = e.touches[0];
    if (drag) { e.preventDefault(); setX(t.clientX); return; }
    if (timer && (Math.abs(t.clientX - sx) > HOLD_SLOP || Math.abs(t.clientY - sy) > HOLD_SLOP)) stop();
  }, { passive: false });
  hit.addEventListener('touchend', stop);
  hit.addEventListener('touchcancel', stop);
  hit.addEventListener('contextmenu', e => e.preventDefault());
  hit.addEventListener('mousedown', e => {
    if (e.button) return;
    e.preventDefault(); setX(e.clientX); hit.classList.add('drag');
    const mv = ev => setX(ev.clientX), up = () => { hit.classList.remove('drag'); removeEventListener('mousemove', mv); removeEventListener('mouseup', up); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  });
}

function syncJob(typing) {
  if (!typing) {
    $('acc').value = form.acc;
    $('dopText').value = form.dopText || '';
    for (const m of MATS) {
      $('m_' + m.id).value = form.mat[m.id] || '';
      if (m.slide) $('r_' + m.id).value = slidePos(m, num(form.mat[m.id]));
    }
  }
  document.querySelectorAll('#works .wrow').forEach(r => {
    const id = r.dataset.w, on = !!form.works[id];
    r.classList.toggle('on', on);
    const q = $('q_' + id); if (q) q.textContent = on ? qtyOf(form, id) : 0;
  });
  $('dopBox').hidden = !form.works.dop;

  // остаток после этой заявки
  const st = stock(editId);
  for (const m of MATS) {
    if (m.slide) { const r = $('r_' + m.id); r.style.setProperty('--p', (r.value / r.max * 100) + '%'); }
    const after = st.left[m.id] - num(form.mat[m.id]);
    const el = $('left_' + m.id);
    if (m.id === 'utpIn' && $('grpSum')) {
      const o = num(form.mat.utpOut), i = num(form.mat.utpIn);
      $('grpSum').textContent = o || i ? [o ? 'уличная ' + fmt(o) + ' м' : '', i ? 'домашняя ' + fmt(i) + ' м' : ''].filter(Boolean).join(' · ') : 'не тратили';
    }
    el.className = 'mat-left' + (after < 0 ? ' bad' : '');
    el.innerHTML = `На руках: ${fmt(st.left[m.id])} ${m.unit} → останется <b>${fmt(after)} ${m.unit}</b>`;
  }
  // повтор лицевого
  const acc = form.acc.trim(), dup = acc && S.jobs.find(j => !isKalym(j) && (j.acc || '').trim() === acc && j.id !== editId);
  $('accWarn').hidden = !dup;
  if (dup) $('accWarn').textContent = `Этот лицевой уже был ${dateShort(dup.ts)} — сохранить всё равно можно`;

  const t = acc ? jobText(form) : '';
  $('preview').textContent = t || 'Введите лицевой счёт и отметьте работы';
  $('preview').classList.toggle('empty', !t);
  const ed = editId && S.jobs.find(j => j.id === editId);
  const price = ed && ed.price != null && ed.price !== '' ? num(ed.price) : autoPrice(form);
  $('jobPrice').textContent = Object.keys(form.works).length ? 'Стоимость: ' + money(price) : '';

  const dk = jobDate(), isT = dk === todayKey();
  $('jobDate').classList.toggle('past', !isT);
  $('jobDateTxt').textContent = (isT ? 'Сегодня, ' : dk === shiftDay(todayKey(), -1) ? 'Вчера, ' : '') + dateLong(dk);
  $('jobDateWarn').hidden = isT;
  const w = form.who || 'both';
  $('whoBadge').hidden = w === 'both';
  $('whoBadge').textContent = whoName(w).slice(0, 1);
  $('whoBadge').className = 'who-badge who-' + w;
  $('editBanner').hidden = !editId;
  if (editId) $('editAcc').textContent = (ed || {}).acc || '';
  $('btnSave').textContent = editId ? 'Сохранить изменения' : 'Сохранить в отчёт';
  saveDraft();
}

// время заявки для выбранного дня: сегодня — сейчас; прошлый день — в конец списка этого дня
function tsForDay(key, excludeId) {
  if (key === todayKey()) return Date.now();
  const same = S.jobs.filter(j => j.id !== excludeId && dayKey(j.ts) === key);
  if (same.length) return Math.max(...same.map(j => j.ts)) + 60000;
  const [Y, M, D] = key.split('-').map(Number);
  return new Date(Y, M - 1, D, 12, 0).getTime();
}
/* официальный калым: работа без лицевого — свой текст и сумма; в заработок идёт, в отчёт за день — нет */
function kalymSheet(id) {
  const j = id ? S.jobs.find(x => x.id === id) : null;
  const k = j ? dayKey(j.ts) : jobDate();
  let who = j ? (j.who || 'both') : (form.who || 'both');
  const whoBtns = () => WHO.slice().reverse().map(w => `<button type="button" data-kw="${w}" class="${w === who ? 'on' : ''}">${esc(whoName(w))}</button>`).join('');
  openSheet(`<h2>${j ? 'Калым' : 'Официальный калым'}</h2>
    <p class="hint">${esc(dateLong(k))}${k === todayKey() ? ' (сегодня)' : ''}. Без лицевого и материала. Сумма пойдёт в «Заработок», в отчёт за день — нет.</p>
    <label class="field"><span>Что сделали</span><textarea id="kText" rows="3" placeholder="например, перетянули кабель в офисе, настроили роутер">${esc(j ? j.text || '' : '')}</textarea></label>
    <label class="field"><span>Сумма, ₽</span><input id="kSum" inputmode="numeric" value="${j ? fmt(num(j.price)) : ''}" placeholder="0"></label>
    <div class="field"><span>Кто работал</span><div class="seg" id="kWho">${whoBtns()}</div></div>
    <div class="actions">${j ? '<button class="btn danger" id="kDel">Удалить</button>' : '<button class="btn ghost" id="kCancel">Отмена</button>'}
    <button class="btn primary" id="kOk">Сохранить</button></div>`, () => {
    $('kWho').onclick = e => { const b = e.target.closest('[data-kw]'); if (!b) return; who = b.dataset.kw; $('kWho').innerHTML = whoBtns(); };
    if ($('kCancel')) $('kCancel').onclick = closeSheet;
    if ($('kDel')) $('kDel').onclick = () => confirmSheet('Удалить калым?', jobText(j), 'Удалить', () => { S.jobs = S.jobs.filter(x => x.id !== j.id); save(); renderAll(); toast('Удалено'); });
    $('kOk').onclick = () => {
      const text = $('kText').value.trim(), sum = num($('kSum').value);
      if (!text) return toast('Напишите, что сделали');
      if (!sum) return toast('Укажите сумму');
      if (j) Object.assign(j, { text, price: sum, who, edited: Date.now() });
      else S.jobs.push({ id: uid(), ts: tsForDay(k), kind: 'kalym', acc: '', who, works: {}, qty: {}, mat: {}, text, price: sum });
      save(); closeSheet(); renderAll(); toast(j ? 'Сохранено' : 'Калым записан: ' + money(sum));
    };
    if (!j) setTimeout(() => { const el = $('kText'); if (el) el.focus(); }, 100);
  });
}
async function pasteAcc() {
  let txt = '';
  try {
    if (window.AndroidBridge && AndroidBridge.paste) txt = AndroidBridge.paste() || '';
    else txt = await navigator.clipboard.readText();
  } catch (e) {}
  const n = accFrom(txt);
  if (!n) return toast(txt ? 'В буфере нет номера лицевого' : 'Буфер обмена пуст');
  setAcc(n);
}
// берём самое длинное число (6+ цифр) — можно копировать целую строку с номером
function accFrom(txt) {
  const nums = (String(txt || '').match(/\d[\d \-]{4,}\d/g) || []).map(x => x.replace(/\D/g, '')).filter(x => x.length >= 6).sort((a, b) => b.length - a.length);
  return nums[0] || '';
}
// вставленный лицевой целиком заменяет старый
function setAcc(n) {
  const old = form.acc.replace(/\D/g, '');
  form.acc = n; $('acc').value = n; syncJob(true);
  toast(old && old !== n ? 'Заменено: ' + n : 'Вставлено: ' + n);
}
function saveJob() {
  const acc = form.acc.trim();
  if (!acc) { toast('Введите лицевой счёт'); $('acc').focus(); return; }
  if (!Object.keys(form.works).length && !MATS.some(m => num(form.mat[m.id]) > 0)) {
    toast('Отметьте работы или укажите материал'); return;
  }
  const mat = {};
  for (const m of MATS) {
    mat[m.id] = num(form.mat[m.id]);
    if (m.even && mat[m.id] % 2) mat[m.id] = Math.ceil(mat[m.id] / 2) * 2;
  }
  const qty = {};
  for (const w of W()) if (w.qty && form.works[w.id]) qty[w.id] = qtyOf(form, w.id);
  const data = {
    acc, who: WHO.includes(form.who) ? form.who : 'both', works: Object.assign({}, form.works), qty,
    dopText: form.works.dop ? (form.dopText || '').trim() : '', mat,
  };
  let job;
  const k = jobDate();
  if (editId) {
    job = S.jobs.find(j => j.id === editId);
    Object.assign(job, data, { edited: Date.now() });
    if (dayKey(job.ts) !== k) job.ts = tsForDay(k, job.id);
  } else {
    job = Object.assign({ id: uid(), ts: tsForDay(k) }, data);
    S.jobs.push(job);
    if (k === todayKey() && !S.dayDistrict[k] && S.lastDistrict) S.dayDistrict[k] = S.lastDistrict;
  }
  save();
  const wasEdit = !!editId;
  const keepDate = wasEdit ? '' : form.date; // несколько забытых заявок подряд — дата остаётся
  const keepWho = wasEdit ? 'both' : form.who; // выбор работника остаётся до перезапуска
  form = emptyForm(); form.date = keepDate; form.who = keepWho; editId = null; syncJob(); syncHeader();
  const when = k === todayKey() ? '' : ' за ' + keyShort(k);
  toast(wasEdit ? 'Изменения сохранены' : 'Сохранено в отчёт' + when + (districtOf(k) ? '' : ' · не забудьте выбрать район'));
  if (wasEdit) { histDay = k; showTab('hist'); }
  else window.scrollTo(0, 0);
}

/* ---------- экран «Склад» ---------- */
function renderStock() {
  const st = stock(), from = periodStart(period);
  const pJobs = S.jobs.filter(j => j.ts >= from && !isKalym(j));
  const pGot = sumMat(S.receipts.filter(r => r.ts >= from && r.type !== 'audit'));
  const pSpent = sumMat(pJobs);
  const pLabel = { day: 'сегодня', month: 'за месяц', all: 'всего' }[period];

  $('stockCards').innerHTML = MATS.map(m => {
    const left = st.left[m.id], low = S.settings.low[m.id];
    const lvl = levelAfterLastTake(m.id);
    const pct = lvl > 0 ? Math.max(0, Math.min(100, left / lvl * 100)) : (left > 0 ? 100 : 0);
    const cls = left < 0 ? 'neg' : (left <= low ? 'low' : '');
    return `<div class="card ${cls}">
      <h3>${esc(m.name)}</h3>
      <div class="big">${fmt(left)} <small>${m.unit}</small></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="meta">Потрачено ${pLabel}: <b>${fmt(pSpent[m.id])}</b><br>Взято ${pLabel}: <b>${fmt(pGot[m.id])}</b></div>
    </div>`;
  }).join('');

  const cnt = {}, pcs = {};
  W().forEach(w => { cnt[w.id] = 0; pcs[w.id] = 0; });
  for (const j of pJobs) for (const w of W()) if (j.works[w.id]) { cnt[w.id]++; pcs[w.id] += w.qty ? qtyOf(j, w.id) : 1; }
  $('periodBox').innerHTML =
    `<div class="prow"><span>Заявок</span><b>${pJobs.length}</b></div>` +
    W().filter(w => cnt[w.id]).map(w =>
      `<div class="prow"><span>${esc(w.name)}</span><b>${cnt[w.id]}${pcs[w.id] !== cnt[w.id] ? ` (${pcs[w.id]} шт)` : ''}</b></div>`).join('') +
    MATS.map(m => `<div class="prow"><span>${esc(m.short)} потрачено</span><b>${fmt(pSpent[m.id])} ${m.unit}</b></div>`).join('');

  const rs = S.receipts.slice().sort((a, b) => b.ts - a.ts);
  $('receiptList').innerHTML = rs.length ? rs.map(r => {
    const parts = MATS.filter(m => num(r.mat[m.id])).map(m => {
      const n = num(r.mat[m.id]);
      return `<span class="${n > 0 ? 'plus' : 'minus'}">${esc(m.short)} ${n > 0 ? '+' : ''}${fmt(n)} ${m.unit}</span>`;
    }).join(' · ');
    return `<div class="item">
      <div class="head"><span class="acc" style="font-size:15px">${r.type === 'audit' ? 'Сверка остатка' : 'Взял материал'}</span>
      <span class="time">${dateShort(r.ts)} ${timeStr(r.ts)}</span></div>
      <div class="txt">${parts || '—'}${r.note ? '<br><small>' + esc(r.note) + '</small>' : ''}</div>
      <div class="btns"><button class="link red" data-delr="${r.id}">Удалить</button></div></div>`;
  }).join('') : `<div class="empty-note">Пока пусто. Когда заберёте материал на складе — нажмите «+ Взял материал».</div>`;
}

function takeSheet() {
  openSheet(`<h2>Взял материал</h2><p class="hint">Сколько забрали на складе. Прибавится к остатку.</p>
    ${MATS.map(m => `<label class="field"><span>${esc(m.name)}, ${m.unit}</span>
      <input id="t_${m.id}" inputmode="decimal" placeholder="0"></label>`).join('')}
    <label class="field"><span>Заметка (по желанию)</span><input id="t_note" autocomplete="off"></label>
    <div class="actions"><button class="btn ghost" id="tCancel">Отмена</button>
    <button class="btn primary" id="tOk">Добавить</button></div>`, () => {
    $('tCancel').onclick = closeSheet;
    $('tOk').onclick = () => {
      const mat = {}; let any = false;
      for (const m of MATS) { mat[m.id] = num($('t_' + m.id).value); if (mat[m.id]) any = true; }
      if (!any) return toast('Укажите хотя бы один материал');
      S.receipts.push({ id: uid(), ts: Date.now(), type: 'take', mat, note: $('t_note').value.trim() });
      save(); closeSheet(); renderStock(); toast('Добавлено на остаток');
    };
  });
}

function auditSheet() {
  const st = stock();
  openSheet(`<h2>Сверить остаток</h2><p class="hint">Впишите, сколько реально осталось на руках. Разница запишется как сверка.</p>
    ${MATS.map(m => `<label class="field"><span>${esc(m.name)}, ${m.unit} (в приложении ${fmt(st.left[m.id])})</span>
      <input id="a_${m.id}" inputmode="decimal" value="${fmt(st.left[m.id])}"></label>`).join('')}
    <div class="actions"><button class="btn ghost" id="aCancel">Отмена</button>
    <button class="btn primary" id="aOk">Сохранить</button></div>`, () => {
    $('aCancel').onclick = closeSheet;
    $('aOk').onclick = () => {
      const mat = {}; let any = false;
      for (const m of MATS) {
        const v = $('a_' + m.id).value.trim();
        mat[m.id] = v === '' ? 0 : Math.round((num(v) - st.left[m.id]) * 100) / 100;
        if (mat[m.id]) any = true;
      }
      if (!any) { closeSheet(); return toast('Всё сходится'); }
      S.receipts.push({ id: uid(), ts: Date.now(), type: 'audit', mat });
      save(); closeSheet(); renderStock(); toast('Остаток исправлен');
    };
  });
}

/* ---------- экран «История» ---------- */
/* чеки месяца (вкладка «Заработок»): что купили и сколько — компенсация работникам, в доход не входит */
let checksOpen = false;
const checksSum = key => (S.checks[key] || []).reduce((a, c) => a + num(c.sum), 0);
function checkRow(c, mk) {
  const [Y, M] = mk.split('-').map(Number), last = `${mk}-${pad(new Date(Y, M, 0).getDate())}`;
  return `<div class="ch-row" data-cid="${c.id}">
    <input class="ch-what" value="${esc(c.what || '')}" placeholder="Что (заправка ГСМ)" autocomplete="off">
    <div class="ch-line"><input type="date" class="ch-date" value="${esc(c.date || '')}" min="${mk}-01" max="${last}">
    <input class="ch-sum-in" inputmode="numeric" value="${c.sum ? fmt(num(c.sum)) : ''}" placeholder="₽"><button type="button" class="dx ch-del" aria-label="Удалить">✕</button></div></div>`;
}
const checkDefaultDate = mk => todayKey().startsWith(mk) ? todayKey() : mk + '-01';
const sortChecks = list => list.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
function checksBlock(key) {
  const list = S.checks[key] || [];
  return `<div class="checks${checksOpen ? ' open' : ''}" id="checks">
    <div class="ch-head"><b>Чеки</b><span class="ch-cnt">${list.length ? list.length + ' шт' : 'нет'}</span>
      <span class="ch-total" id="chTotal">${money(checksSum(key))}</span>
      <button type="button" class="ch-gear" id="chGear" aria-label="Изменить чеки"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>
    </div>
    ${!checksOpen && list.length ? `<div class="ch-view">${sortChecks(list).map(c => `<span>${c.date ? `<b>${keyShort(c.date)}</b> ` : ''}${esc(c.what || 'без названия')} — ${money(num(c.sum))}</span>`).join('')}</div>` : ''}
    <div class="ch-body"${checksOpen ? '' : ' hidden'}>
      <div id="chRows">${sortChecks(list).map(c => checkRow(c, key)).join('')}</div>
      <div class="ch-quick"><button type="button" data-qc="Заправка ГСМ">+ ГСМ</button><button type="button" data-qc="Расходники">+ Расходники</button><button type="button" data-qc="">+ Другое</button></div>
      <button type="button" class="btn full" id="chXlsx">Выгрузить чеки в Excel</button>
      <p class="hint">Чеки за месяц — то, что нужно доплатить работникам. В заработок не входят.</p>
    </div></div>`;
}
function bindChecks(key, rerender) {
  const box = $('checks'); if (!box) return;
  const list = () => (S.checks[key] = S.checks[key] || []);
  const upd = () => {
    if (S.checks[key] && !S.checks[key].length) delete S.checks[key];
    save(); $('chTotal').textContent = money(checksSum(key));
  };
  box.onclick = e => {
    if (e.target.closest('#chXlsx')) return exportChecks(key);
    if (e.target.closest('#chGear')) {
      if (checksOpen && S.checks[key]) { S.checks[key] = S.checks[key].filter(c => (c.what || '').trim() || num(c.sum)); upd(); }
      checksOpen = !checksOpen; rerender(); return;
    }
    const q = e.target.closest('[data-qc]');
    if (q) {
      const c = { id: uid(), date: checkDefaultDate(key), what: q.dataset.qc, sum: 0 };
      list().push(c); save();
      $('chRows').insertAdjacentHTML('beforeend', checkRow(c, key));
      const r = $('chRows').lastElementChild; (q.dataset.qc ? r.querySelector('.ch-sum-in') : r.querySelector('.ch-what')).focus();
      box.querySelector('.ch-cnt').textContent = list().length + ' шт';
      return;
    }
    const del = e.target.closest('.ch-del');
    if (del) {
      const row = del.closest('.ch-row'); S.checks[key] = list().filter(c => c.id !== row.dataset.cid); row.remove(); upd();
      box.querySelector('.ch-cnt').textContent = (S.checks[key] || []).length ? S.checks[key].length + ' шт' : 'нет';
    }
  };
  box.onchange = e => box.oninput(e);
  box.oninput = e => {
    const row = e.target.closest('.ch-row'); if (!row) return;
    const c = list().find(x => x.id === row.dataset.cid); if (!c) return;
    if (e.target.classList.contains('ch-what')) c.what = e.target.value;
    else if (e.target.classList.contains('ch-date')) c.date = e.target.value;
    else c.sum = num(e.target.value);
    upd();
  };
}
/* ГСМ месяца (вкладка «Заработок»): недолив / перелив по топливной карте, в литрах */
let fuelOpen = false;
const fuelList = key => S.fuel[key] || [];
const fuelNet = key => fuelList(key).reduce((a, f) => a + (f.kind === 'over' ? 1 : -1) * num(f.l), 0);
const litres = n => fmt(Math.abs(n)) + ' л';
function fuelNetText(key) {
  const n = fuelNet(key);
  return n > 0 ? 'перелив ' + litres(n) : n < 0 ? 'недолив ' + litres(n) : '0 л';
}
let fuelKind = 'under';   // что выбрано в форме добавления (держится, пока открыто приложение)
const fuelTag = f => `<span>${f.date ? `<b>${keyShort(f.date)}</b> ` : ''}<i class="fu-tag ${f.kind}">${f.kind === 'over' ? 'перелив' : 'недолив'}</i> ${litres(num(f.l))}</span>`;
const fuelCnt = c => c ? c + ' ' + plural(c, 'запись', 'записи', 'записей') : 'нет';
const FUEL_SHOW = 5;
function fuelBlock(key) {
  const list = sortChecks(fuelList(key)), n = fuelNet(key);
  const [Y, M] = key.split('-').map(Number), last = `${key}-${pad(new Date(Y, M, 0).getDate())}`;
  const tail = list.slice(-FUEL_SHOW);
  return `<div class="checks fuel${fuelOpen ? ' open' : ''}" id="fuel">
    <div class="ch-head"><b>ГСМ</b><span class="ch-cnt">${fuelCnt(list.length)}</span>
      <span class="ch-total fu-total ${n > 0 ? 'over' : n < 0 ? 'under' : ''}">${fuelNetText(key)}</span>
    </div>
    ${`<div class="fu-form">
      <input type="date" id="fuDate" value="${checkDefaultDate(key)}" min="${key}-01" max="${last}">
      <div class="fu-kind" id="fuKind"><button type="button" data-k="under" class="${fuelKind === 'under' ? 'on' : ''}">Недолив</button><button type="button" data-k="over" class="${fuelKind === 'over' ? 'on' : ''}">Перелив</button></div>
      <div class="fu-line"><label class="fu-l"><input id="fuL" inputmode="numeric" placeholder="0" autocomplete="off"><span>л</span></label>
      <button type="button" class="btn primary" id="fuAdd">Добавить</button></div>
    </div>`}
    ${tail.length ? `<div class="ch-view fu-view">${tail.slice().reverse().map(fuelTag).join('')}</div>` : ''}
    ${list.length > FUEL_SHOW ? `<button type="button" class="link fu-all" id="fuAll">Смотреть все${list.length > FUEL_SHOW ? ' (' + list.length + ')' : ''}</button>` : ''}
  </div>`;
}
function fuelAllSheet(key, rerender) {
  const draw = () => {
    const list = sortChecks(fuelList(key)), n = fuelNet(key);
    openSheet(`<h2>ГСМ · ${esc(monthTitle(key))}</h2>
      <p class="hint">Итог: <b class="fu-total ${n > 0 ? 'over' : n < 0 ? 'under' : ''}">${fuelNetText(key)}</b> · ${fuelCnt(list.length)}</p>
      ${list.length ? `<div class="fu-list">${list.map(f => `<div class="fu-item">${fuelTag(f)}<button type="button" class="dx" data-fdel="${f.id}" aria-label="Удалить">✕</button></div>`).join('')}</div>` : '<p class="hint">Записей нет</p>'}
      <button class="btn full" id="fuClose" style="margin-top:10px">Закрыть</button>`, bd => {
      bd.querySelector('#fuClose').onclick = closeSheet;
      bd.onclick = e => {
        const d = e.target.closest('[data-fdel]'); if (!d) return;
        S.fuel[key] = fuelList(key).filter(f => f.id !== d.dataset.fdel);
        if (!S.fuel[key].length) delete S.fuel[key];
        save(); rerender(); draw();
      };
    });
  };
  draw();
}
function bindFuel(key, rerender) {
  const box = $('fuel'); if (!box) return;
  box.onclick = e => {
    if (e.target.closest('#fuAll')) return fuelAllSheet(key, rerender);
    const k = e.target.closest('[data-k]');
    if (k) { fuelKind = k.dataset.k; box.querySelectorAll('[data-k]').forEach(b => b.classList.toggle('on', b === k)); return; }
    if (e.target.closest('#fuAdd')) {
      const l = Math.abs(num($('fuL').value));
      if (!l) { toast('Введите литры'); $('fuL').focus(); return; }
      const date = $('fuDate').value || checkDefaultDate(key);
      (S.fuel[key] = S.fuel[key] || []).push({ id: uid(), date, kind: fuelKind, l });
      save(); rerender();
      toast((fuelKind === 'over' ? 'Перелив ' : 'Недолив ') + litres(l) + ' записан');
    }
  };
  box.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'fuL') $('fuAdd').click(); };
}
function jobItem(j, showDate) {
  return `<div class="item">
    <div class="head"><span class="acc">${isKalym(j) ? `<span class="kalym-tag">Калым · ${money(jobPrice(j))}</span>` : esc(j.acc)}</span><span class="who who-${j.who || 'both'}">${esc(whoName(j.who || 'both'))}</span><span class="time">${showDate ? dateShort(j.ts) + ' ' : ''}${timeStr(j.ts)}</span></div>
    <div class="txt">${esc(jobText(j))}</div>
    <div class="btns">
      <button class="link" data-copy="${j.id}">Копировать</button>
      <button class="link" data-edit="${j.id}">Изменить</button>
      <button class="link red" data-del="${j.id}">Удалить</button>
    </div></div>`;
}
function dayNav(cur, idPrefix, count) {
  const today = todayKey();
  const isT = cur === today, isY = cur === shiftDay(today, -1);
  return `<div class="daynav">
      <button class="dn-arrow" data-day="${shiftDay(cur, -1)}">‹</button>
      <button class="dn-title" id="${idPrefix}Pick"><b>${isT ? 'Сегодня' : isY ? 'Вчера' : esc(dateLong(cur))}</b>
        <small>${isT || isY ? esc(dateLong(cur)) + ' · ' : ''}заявок: ${count} · <svg class="ic" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></small></button>
      <button class="dn-arrow" data-day="${cur < today ? shiftDay(cur, 1) : ''}" ${cur < today ? '' : 'disabled'}>›</button>
    </div>`;
}
// что можно выводить в статистике: работы, заявки, калымы, материалы
function statItems() {
  return [{ id: 'jobs', name: 'Заявок' }, { id: 'kalym', name: 'Калымов' }]
    .concat(W().map(w => ({ id: w.id, name: w.id === 'inet' ? 'Вводов' : w.name, work: w })))
    .concat(MATS.map(m => ({ id: m.id, name: m.name, mat: m })));
}
function statValue(it, list) {
  if (it.id === 'kalym') return list.filter(isKalym).length;
  const js = list.filter(j => !isKalym(j));
  if (it.id === 'jobs') return js.length;
  if (it.mat) return fmt(js.reduce((a, j) => a + num(j.mat[it.id]), 0)) + ' ' + it.mat.unit;
  return js.reduce((a, j) => a + (j.works[it.id] ? (it.work.qty ? qtyOf(j, it.id) : 1) : 0), 0);
}
function histStats(key) {
  const mk = key.slice(0, 7), dayL = jobsOfDay(key), monL = S.jobs.filter(j => monthKey(j.ts) === mk);
  const items = statItems().filter(it => S.settings.stats.includes(it.id));
  if (!items.length) return '';
  return `<div class="hstats"><div class="hs-head"><b>Статистика</b><span>за день</span><span>за ${MONTHS_N[+mk.slice(5) - 1]}</span></div>
    ${items.map(it => `<div class="hs-row"><span>${esc(it.name)}</span><b>${statValue(it, dayL)}</b><b>${statValue(it, monL)}</b></div>`).join('')}
    </div>`;
}
function renderHist() {
  const q = $('search').value.replace(/\D/g, '');
  if (q) { // поиск по всем дням
    const list = S.jobs.filter(j => j.acc.replace(/\D/g, '').includes(q)).sort((a, b) => b.ts - a.ts);
    $('histList').innerHTML = list.length ? list.map(j => jobItem(j, true)).join('') : '<div class="empty-note">Ничего не найдено</div>';
    return;
  }
  if (!histDay) histDay = todayKey();
  const js = jobsOfDay(histDay);
  const s = sumMat(js);
  const sum = MATS.filter(m => s[m.id]).map(m => `${m.short} ${fmt(s[m.id])} ${m.unit}`).join(' · ');
  const isT = histDay === todayKey(), isY = histDay === dayKey(Date.now() - 864e5);
  let html = dayNav(histDay, 'day', js.length);
  html += `<label class="dist-row"><span>Район работы</span><select id="histDist"></select></label>`;
  if (S.plan[histDay]) html += `<div class="plan-note">План на этот день: ${esc(planLine(histDay))}</div>`;
  if (js.length) {
    const nRep = js.filter(j => !isKalym(j)).length;
    if (nRep) html += `<button class="btn primary full" id="btnDayReport" style="margin:0 0 10px">Скопировать отчёт за ${isT ? 'сегодня' : isY ? 'вчера' : 'день'} (${nRep})</button>`;
    if (sum) html += `<div class="day-sum">Расход за день: ${esc(sum)}</div>`;
    html += js.map(j => jobItem(j)).join('');
    html += histStats(histDay);
  } else {
    html += `<div class="empty-note">${S.jobs.length ? 'В этот день заявок нет' : 'Сохранённых заявок пока нет'}</div>`;
  }
  $('histList').innerHTML = html;
  bindDistrictSelect($('histDist'), histDay, () => { renderHist(); syncHeader(); });
}

// сетка месяца: рабочие дни (есть заявки) — синие, запланированные — фиолетовые
const WD_SHORT = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const shortName = t => t.length > 6 ? t.slice(0, 5) + '…' : t;
function calCells(mk, o) {
  const counts = {};
  for (const j of S.jobs) { const k = dayKey(j.ts); counts[k] = (counts[k] || 0) + 1; }
  const [Y, M] = mk.split('-').map(Number), today = todayKey();
  const lead = (new Date(Y, M - 1, 1).getDay() + 6) % 7, dim = new Date(Y, M, 0).getDate();
  let cells = '', work = 0, planned = 0;
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  for (let d = 1; d <= dim; d++) {
    const k = `${Y}-${pad(M)}-${pad(d)}`, n = counts[k] || 0, pl = S.plan[k], fut = k > today;
    if (n) work++;
    if (pl) planned++;
    let cls = 'cd';
    if (n) cls += ' work'; else if (pl) cls += pl.off ? ' plan off' : ' plan';
    if (k === today) cls += ' today';
    if (k === o.cur) cls += ' sel';
    if (fut) cls += ' fut';
    let label = '';
    if (o.names) {
      const nm = n ? (S.dayDistrict[k] || (pl && pl.district) || '') : pl ? (pl.off ? 'вых' : pl.district || 'план') : '';
      if (nm) label = `<em>${esc(shortName(nm))}</em>`;
    }
    cells += `<button class="${cls}" data-k="${k}" ${fut && !o.future ? 'disabled' : ''}>${d}${n ? `<i>${n}</i>` : ''}${label}</button>`;
  }
  return { cells, work, planned };
}
const calLegend = (work, planned) => `<p class="hint cal-legend"><span class="lg lg-work"></span> рабочий день (цифра — заявок)
  <span class="lg lg-plan"></span> план${work != null ? ` · рабочих дней: ${work}` : ''}${planned != null ? ` · в плане: ${planned}` : ''}</p>`;

function calendarSheet(cur, title, onPick) {
  let mk = cur.slice(0, 7);
  const draw = () => {
    const today = todayKey(), c = calCells(mk, { cur });
    const canNext = shiftMonth(mk, 1) <= today.slice(0, 7);
    $('calBody').innerHTML = `<div class="cal-head">
        <button class="dn-arrow" data-m="-1">‹</button><b>${monthTitle(mk)}</b>
        <button class="dn-arrow" data-m="1" ${canNext ? '' : 'disabled'}>›</button></div>
      <div class="cal-wd">${WD_SHORT.map(w => `<span>${w}</span>`).join('')}</div>
      <div class="cal-grid">${c.cells}</div>${calLegend(c.work)}`;
  };
  openSheet(`<h2>${esc(title)}</h2><div id="calBody"></div>
    <button class="btn full" id="calToday">Сегодня</button>`, b => {
    draw();
    b.onclick = e => {
      const t = e.target.closest('button'); if (!t || t.disabled) return;
      if (t.dataset.m) { mk = shiftMonth(mk, +t.dataset.m); draw(); return; }
      const k = t.id === 'calToday' ? todayKey() : t.dataset.k;
      if (k) { closeSheet(); onPick(k); }
    };
  });
}

/* ---------- экран «План» ---------- */
let planMonth = null;
function planLine(k) {
  const pl = S.plan[k];
  if (!pl) return '';
  return (pl.off ? 'выходной' : pl.district || 'без района') + (pl.note ? ' — ' + pl.note : '');
}
function renderPlan() {
  const today = todayKey();
  if (!planMonth) planMonth = today.slice(0, 7);
  const c = calCells(planMonth, { future: true, names: true });
  let html = `<div class="daynav">
      <button class="dn-arrow" id="pPrev">‹</button>
      <div class="dn-title static"><b>${monthTitle(planMonth)}</b><small>в плане дней: ${c.planned}</small></div>
      <button class="dn-arrow" id="pNext">›</button>
    </div>
    <div class="plan-cal">
      <div class="cal-wd">${WD_SHORT.map(w => `<span>${w}</span>`).join('')}</div>
      <div class="cal-grid">${c.cells}</div>
    </div>
    ${calLegend(null, null)}
    <p class="hint center-hint">Нажмите на день, чтобы запланировать район</p>
    <div class="group-title">Ближайшие 7 дней</div><div class="elist">`;
  for (let i = 0; i < 7; i++) {
    const k = shiftDay(today, i), [Y, M, D] = k.split('-').map(Number), wd = WD[new Date(Y, M - 1, D).getDay()];
    const line = planLine(k), pl = S.plan[k];
    html += `<button class="erow prow7" data-k="${k}"><span class="pd${i === 0 ? ' t' : ''}">${wd}<b>${keyShort(k)}</b></span>
      <span class="etxt ${pl ? (pl.off ? 'off' : 'pl') : 'none'}">${line ? esc(line) : 'не запланировано'}</span><span class="chev">›</span></button>`;
  }
  html += `</div><button class="btn full" id="btnPlanCopy">Скопировать план на неделю</button>`;
  $('planBox').innerHTML = html;
}
function planSheet(k) {
  const pl = S.plan[k] || {}, worked = jobsOfDay(k).length;
  let sel = pl.off ? '__off' : (pl.district || '');
  const list = S.settings.districts.slice();
  if (pl.district && !list.includes(pl.district)) list.push(pl.district);
  const chips = () => list.map(d => `<button type="button" class="pchip${sel === d ? ' on' : ''}" data-d="${esc(d)}">${esc(d)}</button>`).join('') +
    `<button type="button" class="pchip off${sel === '__off' ? ' on' : ''}" data-d="__off">Выходной</button>
     <button type="button" class="pchip add" data-d="__add">＋ Район</button>`;
  openSheet(`<h2>${esc(dayTitle(k) === 'Сегодня' || dayTitle(k) === 'Вчера' ? dayTitle(k) + ', ' + dateLong(k) : dateLong(k))}</h2>
    ${worked ? `<p class="hint">В этот день уже есть заявки: ${worked}. Район в отчёте — «${esc(districtOf(k) || 'не выбран')}».</p>` : '<p class="hint">Где планируете работать?</p>'}
    <div class="pchips" id="pChips">${chips()}</div>
    <label class="field"><span>Заметка (по желанию)</span><input id="pNote" autocomplete="off" value="${esc(pl.note || '')}" placeholder="например, 3 подключения + камера"></label>
    <div class="actions"><button class="btn ghost" id="pDel" ${S.plan[k] ? '' : 'disabled'}>Убрать план</button>
    <button class="btn primary" id="pSave">Сохранить</button></div>`, () => {
    $('pChips').onclick = e => {
      const b = e.target.closest('[data-d]'); if (!b) return;
      if (b.dataset.d === '__add') {
        const note = $('pNote').value;
        return addDistrictSheet(name => { S.plan[k] = { district: name, note: note.trim() }; save(); renderAll(); planSheet(k); }, () => planSheet(k));
      }
      sel = sel === b.dataset.d ? '' : b.dataset.d;
      $('pChips').innerHTML = chips();
    };
    $('pDel').onclick = () => { delete S.plan[k]; save(); closeSheet(); renderAll(); toast('План убран'); };
    $('pSave').onclick = () => {
      const note = $('pNote').value.trim();
      if (!sel && !note) { delete S.plan[k]; }
      else S.plan[k] = sel === '__off' ? { off: true, note } : { district: sel, note };
      save(); closeSheet(); renderAll(); syncHeader(); toast('План сохранён');
    };
  });
}
function planWeekText() {
  const today = todayKey(), lines = [];
  for (let i = 0; i < 7; i++) {
    const k = shiftDay(today, i), [Y, M, D] = k.split('-').map(Number);
    lines.push(`${WD[new Date(Y, M - 1, D).getDay()]} ${keyShort(k)} — ${planLine(k) || '—'}`);
  }
  return lines.join('\n');
}

function dayReportText(key) {
  const js = jobsOfDay(key).filter(j => !isKalym(j)); // калым в отчёт не идёт
  const lines = [keyShort(key)];
  const dist = districtOf(key);
  if (dist) lines.push(dist);
  return lines.concat(js.map(jobText)).join('\n');
}
function dayReport(key) {
  const n = jobsOfDay(key).filter(j => !isKalym(j)).length;
  if (!n) return toast('В этот день заявок по лицевым нет');
  const noDist = !districtOf(key);
  copy(dayReportText(key)).then(ok => toast(ok ? `Отчёт скопирован (${n})${noDist ? ' · район не выбран' : ''}` : 'Не удалось скопировать'));
}

/* ---------- экран «Заработок» ---------- */
const RICH = 200000; // порог богатого котика за месяц
const POOR_LINES = ['Котик бомжует. Подайте на корм!', 'Котик пока на дошираке', 'Котик считает мелочь в банке', 'Котик просит ещё заявок'];
const RICH_LINES = ['Котик шикует!', 'Котик купается в бабках', 'Котик заказал устриц', 'Котик теперь на «вы»'];
function catCard(total, mk) {
  const rich = total >= RICH, lines = rich ? RICH_LINES : POOR_LINES;
  const line = lines[(+mk.slice(5) + Math.floor(total / 10000)) % lines.length];
  const pct = Math.min(100, total / RICH * 100);
  return `<div class="cat-card ${rich ? 'rich' : 'poor'}">
    <img src="icons/cat-${rich ? 'rich' : 'poor'}.webp" alt="">
    <div class="cat-txt"><b>${line}</b>
      ${rich ? `<span>Сверх ${money(RICH)}: +${money(total - RICH)}</span>`
             : `<span>До богатого котика: ${money(RICH - total)}</span>`}
      <div class="bar"><i style="width:${pct}%"></i></div></div></div>`;
}

const monthKey = ts => dayKey(ts).slice(0, 7);
function monthTitle(mk) { const [Y, M] = mk.split('-').map(Number); return MONTHS_N[M - 1][0].toUpperCase() + MONTHS_N[M - 1].slice(1) + ' ' + Y; }
function shiftMonth(mk, d) { const [Y, M] = mk.split('-').map(Number); const x = new Date(Y, M - 1 + d, 1); return x.getFullYear() + '-' + pad(x.getMonth() + 1); }

function whoSplit(js) {
  if (!js.some(j => j.who && j.who !== 'both')) return '';
  const sum = w => js.filter(j => (j.who || 'both') === w).reduce((a, j) => a + jobPrice(j), 0);
  return `<div class="who-split">${WHO.map(w => `<div><span class="who who-${w}">${esc(whoName(w))}</span><b>${money(sum(w))}</b></div>`).join('')}</div>`;
}
function renderEarn() {
  if (!earnMonth) earnMonth = monthKey(Date.now());
  const mjobs = S.jobs.filter(j => monthKey(j.ts) === earnMonth);
  const total = mjobs.reduce((a, j) => a + jobPrice(j), 0);
  const tk = todayKey(), tjobs = jobsOfDay(tk);
  const today = tjobs.reduce((a, j) => a + jobPrice(j), 0);
  const isCur = earnMonth === monthKey(Date.now());
  const days = [...new Set(mjobs.map(j => dayKey(j.ts)))].sort().reverse();
  const noPrices = W().every(w => !num(S.settings.price[w.id]));

  let html = `<div class="daynav">
      <button class="dn-arrow" id="mPrev">‹</button>
      <div class="dn-title static"><b>${monthTitle(earnMonth)}</b><small>заявок: ${mjobs.length}</small></div>
      <button class="dn-arrow" id="mNext" ${isCur ? 'disabled' : ''}>›</button>
    </div>
    <div class="earn-cards">
      <div class="ecard main"><span>За месяц</span><b>${money(total)}</b></div>
      ${isCur ? `<div class="ecard"><span>Сегодня</span><b>${money(today)}</b><small>${tjobs.length} ${plural(tjobs.length, 'заявка', 'заявки', 'заявок')}</small></div>` :
        `<div class="ecard"><span>В среднем за день</span><b>${money(days.length ? total / days.length : 0)}</b><small>${days.length} ${plural(days.length, 'день', 'дня', 'дней')}</small></div>`}
    </div>
    ${whoSplit(mjobs)}
    ${checksBlock(earnMonth)}
    ${catCard(total, earnMonth)}
    ${fuelBlock(earnMonth)}
    ${noPrices ? `<div class="note">Цены услуг не заданы. Укажите их в ⚙ Настройки → «Цены услуг».</div>` : ''}
    <button class="btn primary full" id="btnXlsx" ${mjobs.length ? '' : 'disabled'}>Выгрузить в Excel за ${MONTHS_N[+earnMonth.slice(5) - 1]}</button>`;
  if (!days.length) html += `<div class="empty-note">В этом месяце заявок нет</div>`;
  for (const d of days) {
    const js = jobsOfDay(d), sum = js.reduce((a, j) => a + jobPrice(j), 0), dist = S.dayDistrict[d];
    html += `<div class="day-head"><span>${esc(dayTitle(d))}${dist ? ' · ' + esc(dist) : ''}<small class="cnt"> · ${js.length}</small></span><b class="sum">${money(sum)}</b></div>
      <div class="elist">${js.map(j => `
        <button class="erow" data-price="${j.id}">
          <span class="etxt">${esc(jobText(j))}</span>
          <span class="eprice${j.price != null && j.price !== '' ? ' manual' : ''}">${money(jobPrice(j))}</span>
        </button>`).join('')}</div>`;
  }
  if (days.length) html += `<p class="hint center-hint">Нажмите на заявку, чтобы поменять её стоимость вручную</p>`;
  $('earnBox').innerHTML = html;
  bindChecks(earnMonth, renderEarn);
  bindFuel(earnMonth, renderEarn);
}

function priceSheet(id) {
  const j = S.jobs.find(x => x.id === id); if (!j) return;
  const auto = autoPrice(j), manual = j.price != null && j.price !== '';
  const parts = W().filter(w => j.works[w.id]).map(w => {
    const q = w.qty ? qtyOf(j, w.id) : 1, p = num(S.settings.price[w.id]);
    return `<div class="prow"><span>${esc(w.name)}${q > 1 ? ' × ' + q : ''}</span><b>${money(p * q)}</b></div>`;
  }).join('');
  openSheet(`<h2>Стоимость заявки</h2><p class="hint">${esc(jobText(j))}</p>
    <div class="period" style="margin-bottom:12px">${parts || '<div class="prow"><span>Работы не отмечены</span><b>0 ₽</b></div>'}
      <div class="prow"><span>По ценам из настроек</span><b>${money(auto)}</b></div></div>
    <label class="field"><span>Стоимость, ₽</span><input id="pVal" inputmode="numeric" value="${manual ? fmt(num(j.price)) : ''}" placeholder="${fmt(auto)}"></label>
    <div class="actions"><button class="btn ghost" id="pAuto">По настройкам</button><button class="btn primary" id="pOk">Сохранить</button></div>`, () => {
    $('pAuto').onclick = () => { delete j.price; save(); closeSheet(); renderEarn(); toast('Стоимость по настройкам'); };
    $('pOk').onclick = () => {
      const v = $('pVal').value.trim();
      if (v === '' || num(v) === auto) delete j.price; else j.price = num(v);
      save(); closeSheet(); renderEarn(); toast('Сохранено');
    };
  });
}

/* ---------- выгрузка Excel (.xlsx без библиотек) ---------- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(files) { // [{name, data:string}] — без сжатия
  const enc = new TextEncoder(), chunks = [], central = []; let off = 0;
  const u16 = n => [n & 255, (n >>> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
    const common = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
    const local = new Uint8Array([...u32(0x04034b50), ...common]);
    chunks.push(local, name, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), name);
    off += local.length + name.length + data.length;
  }
  const csize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csize), ...u32(off), ...u16(0)]);
  const all = chunks.concat(central, [end]), out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let p = 0; for (const c of all) { out.set(c, p); p += c.length; }
  return out;
}
const xesc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function excelSerial(key) { const [Y, M, D] = key.split('-').map(Number); return (Date.UTC(Y, M - 1, D) - Date.UTC(1899, 11, 30)) / 864e5; }

function buildMonthXlsx(mk) {
  // как в образце: дата (дд.мм) → район → строки «стоимость | заявка», между днями две пустые строки
  const days = [...new Set(S.jobs.filter(j => monthKey(j.ts) === mk).map(j => dayKey(j.ts)))].sort();
  const rows = []; // [rowNum, cells[]]; cell = {c, v, t:'n'|'s'|'d'|'f', s}
  let r = 3, first = 0, last = 0, total = 0;
  for (const d of days) {
    rows.push([r++, [{ c: 'B', t: 'd', v: excelSerial(d), s: 1 }]]);
    rows.push([r++, [{ c: 'B', t: 's', v: S.dayDistrict[d] || '', s: 2 }]]);
    for (const j of jobsOfDay(d)) {
      const p = jobPrice(j); total += p;
      if (!first) first = r; last = r;
      rows.push([r++, [{ c: 'A', t: 'n', v: p, s: 2 }, { c: 'B', t: 's', v: whoName(j.who || 'both'), s: 2 }, { c: 'C', t: 's', v: isKalym(j) ? 'калым' : (j.acc || '').trim(), s: 2 }, { c: 'D', t: 's', v: jobText(Object.assign({}, j, { acc: '' })), s: 2 }]]);
    }
    r += 2;
  }
  const title = `Итого за ${MONTHS_N[+mk.slice(5) - 1]} ${mk.slice(0, 4)}`;
  rows.unshift([1, [{ c: 'A', t: 'f', f: first ? `SUM(A${first}:A${last})` : '0', v: total, s: 3 }, { c: 'B', t: 's', v: title, s: 3 }]]);
  return packXlsx(`Отчёты ${MONTHS_N[+mk.slice(5) - 1]} ${mk.slice(2, 4)}`, rows, [12, 12, 16, 95]);
}
// стили: 1 — дд.мм, 2 — обычный, 3 — жирный, 4 — дд.мм.гггг
function packXlsx(sheetName, rows, cols) {
  const cellXml = (rn, x) => {
    const ref = x.c + rn;
    if (x.t === 's') return `<c r="${ref}" s="${x.s}" t="inlineStr"><is><t xml:space="preserve">${xesc(x.v)}</t></is></c>`;
    if (x.t === 'f') return `<c r="${ref}" s="${x.s}"><f>${x.f}</f><v>${x.v}</v></c>`;
    return `<c r="${ref}" s="${x.s}"><v>${x.v}</v></c>`;
  };
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15.75"/><cols>${cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${
  rows.map(([rn, cells]) => `<row r="${rn}">${cells.map(x => cellXml(rn, x)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\.mm"/><numFmt numFmtId="165" formatCode="dd\\.mm\\.yyyy"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return zip([
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xesc(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheet },
  ]);
}
function exportChecks(mk) {
  const list = (S.checks[mk] || []).filter(c => (c.what || '').trim() || num(c.sum)).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  if (!list.length) return toast('Чеков за месяц нет');
  const rows = [[1, [{ c: 'A', t: 's', v: 'Дата', s: 3 }, { c: 'B', t: 's', v: 'Что', s: 3 }, { c: 'C', t: 's', v: 'Сумма, ₽', s: 3 }]]];
  let r = 2, total = 0;
  for (const c of list) {
    total += num(c.sum);
    rows.push([r++, [c.date ? { c: 'A', t: 'd', v: excelSerial(c.date), s: 4 } : { c: 'A', t: 's', v: '', s: 2 },
      { c: 'B', t: 's', v: c.what || '', s: 2 }, { c: 'C', t: 'n', v: num(c.sum), s: 2 }]]);
  }
  rows.push([r, [{ c: 'B', t: 's', v: 'Итого', s: 3 }, { c: 'C', t: 'f', f: `SUM(C2:C${r - 1})`, v: total, s: 3 }]]);
  const title = `Чеки ${MONTHS_N[+mk.slice(5) - 1]} ${mk.slice(2, 4)}`;
  saveFile(title + '.xlsx', packXlsx(title, rows, [13, 45, 12]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
function exportMonth() {
  const mk = earnMonth;
  const name = `Отчёты ${MONTHS_N[+mk.slice(5) - 1]} ${mk.slice(2, 4)}.xlsx`;
  saveFile(name, buildMonthXlsx(mk), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/* ---------- настройки ---------- */
function settingsSheet() {
  const t = S.settings.tpl;
  const rows = MATS.map(m => [m.id, m.name]);
  const baseName = id => (BASE_WORKS.find(b => b.id === id) || {}).name;
  const workCard = w => `<div class="wcard${(S.settings.hidden || []).includes(w.id) ? ' off' : ''}"${w.custom ? ' data-custom="' + w.id + '"' : ''} data-wid="${w.id}">
      <div class="wc-top"><label class="wc-def"><input type="checkbox" data-def="${w.id}" ${S.settings.defWorks.includes(w.id) ? 'checked' : ''}><span>по умолч.</span></label>
        <input class="wc-name" ${w.custom ? 'data-cname' : `data-bname="${w.id}"`} value="${esc(w.name)}" placeholder="${esc(w.custom ? 'Название' : baseName(w.id))}" autocomplete="off">
        <b class="wc-offname">${esc(w.name)}</b>
        <button type="button" class="dx" data-whide aria-label="Убрать">✕</button><button type="button" class="wc-back" data-wshow>Вернуть</button></div>
      <div class="wc-row"><input data-tpl="${w.id}" value="${esc(t[w.id] || '')}" placeholder="как в отчёте" autocomplete="off">
        <input class="wc-price" data-price="${w.id}" inputmode="numeric" value="${fmt(num(S.settings.price[w.id]))}"><span class="rub">₽${w.qty ? '/шт' : ''}</span></div>
      ${w.custom ? `<label class="wc-qty"><input type="checkbox" data-cqty ${w.qty ? 'checked' : ''}> с количеством (− 1 +)</label>` : ''}
    </div>`;
  const distRow = v => `<div class="drow"><input data-dist value="${esc(v)}" autocomplete="off" placeholder="Название района"><button type="button" class="dx" aria-label="Удалить">✕</button></div>`;
  openSheet(`<h2>Настройки</h2>
    <button class="btn full view-btn" id="sView">🔍 Масштаб и ползунки<span>›</span></button>
    ${HAS_SYNC ? `<div class="group-title">Синхронизация</div>${syncBlock()}` : ''}
    <div class="group-title">Работы</div>
    <p class="hint">«По умолч.» — галочка стоит сразу в новой заявке. Текст — как пишется в отчёте. Цена — для «Заработка» (в отчёт не попадает).</p>
    <div id="workCards">${W().filter(w => !S.settings.hidden.includes(w.id)).map(workCard).join('')}</div>
    <button class="btn full" id="sAddWork">＋ Добавить работу</button>
    <div class="wc-hidden-title"${S.settings.hidden.length ? '' : ' hidden'} id="hidTitle">Убранные работы — на экране «Заявка» их нет, старые заявки не меняются</div>
    <div id="hidCards">${W().filter(w => S.settings.hidden.includes(w.id)).map(workCard).join('')}</div>

    <div class="group-title">Статистика в истории</div>
    <p class="hint">Отмеченное показывается внизу «Истории»: за день и за месяц.</p>
    <div class="stat-pick">${statItems().map(it => `<label><input type="checkbox" data-stat="${it.id}" ${S.settings.stats.includes(it.id) ? 'checked' : ''}><span>${esc(it.name)}</span></label>`).join('')}</div>

    <div class="group-title">Работники</div>
    <div class="tpl"><span>Первый</span><input data-worker="0" value="${esc(S.settings.workers[0])}" autocomplete="off"></div>
    <div class="tpl"><span>Второй</span><input data-worker="1" value="${esc(S.settings.workers[1])}" autocomplete="off"></div>

    <div class="group-title">Районы работы</div>
    <div id="distList">${S.settings.districts.map(distRow).join('')}</div>
    <button class="btn full" id="sAddDist" style="margin-top:4px">＋ Добавить район</button>

    <div class="group-title">Как пишется материал</div>
    <p class="hint">{n} — число. {адвак,адвака,адваков} — слово подстроится под число. Если количество больше 1, к услуге добавится «2шт».</p>
    ${rows.map(([id, name]) => `<div class="tpl"><span>${esc(name)}</span><input data-tpl="${id}" value="${esc(t[id])}"></div>`).join('')}
    <button class="link center" id="sReset">Вернуть текст по умолчанию</button>

    <div class="group-title">Материал в новой заявке</div>
    <p class="hint">Сколько стоит сразу, когда начинаете новую заявку. 0 — пусто. Камера всё равно ставит уличную 20/45 м.</p>
    ${MATS.map(m => `<div class="tpl"><span>${esc(m.name)}, ${m.unit}</span><input data-defmat="${m.id}" inputmode="numeric" placeholder="0" value="${num(S.settings.defMat[m.id]) ? fmt(num(S.settings.defMat[m.id])) : ''}"></div>`).join('')}

    <div class="group-title">Предупреждать, когда остаток меньше</div>
    ${MATS.map(m => `<div class="tpl"><span>${esc(m.name)}, ${m.unit}</span><input data-low="${m.id}" inputmode="decimal" value="${fmt(S.settings.low[m.id])}"></div>`).join('')}
    <button class="btn primary full big" id="sSave">Сохранить настройки</button>

    <div class="group-title">Резервная копия</div>
    <p class="hint">Данные хранятся только в этом телефоне. В файл копии попадает всё: заявки, калымы, материал, чеки, план, районы и настройки. Сохраняйте копию время от времени (например, себе в Telegram или на Диск).</p>
    <button class="btn primary full" id="sExport">Сохранить копию в файл</button>
    <div class="actions"><button class="btn" id="sImportFile">Восстановить из файла</button>
    <button class="btn" id="sImport">Вставить текстом</button></div>
    <input type="file" id="sFile" accept=".json,application/json,text/plain,*/*" hidden>
    <button class="link center red" id="sWipe">Удалить все данные</button>
    <p class="hint" style="text-align:center;margin-top:14px">Ачоты ${APP_VERSION} · Заявок: ${S.jobs.length} · Получений: ${S.receipts.length}</p>`, b => {
    const workClick = e => {
      const x = e.target.closest('[data-whide]'), y = e.target.closest('[data-wshow]');
      if (x) {
        const c = x.closest('.wcard');
        // новая своя работа без названия – просто убираем; остальное – в «Убранные»
        if (c.dataset.custom && !c.querySelector('[data-cname]').value.trim()) { c.remove(); return; }
        c.classList.add('off'); c.querySelector('.wc-offname').textContent = c.querySelector('.wc-name').value.trim() || c.querySelector('.wc-name').placeholder;
        c.querySelector('[data-def]').checked = false;
        $('hidCards').appendChild(c); $('hidTitle').hidden = false;
      } else if (y) {
        const c = y.closest('.wcard'); c.classList.remove('off'); $('workCards').appendChild(c);
        $('hidTitle').hidden = !$('hidCards').children.length;
      }
    };
    $('workCards').onclick = workClick; $('hidCards').onclick = workClick;
    $('sView').onclick = viewSheet;
    bindSyncBlock();
    $('sAddWork').onclick = () => {
      $('workCards').insertAdjacentHTML('beforeend', workCard({ id: 'c_' + uid(), name: '', qty: false, custom: true }));
      const c = $('workCards').lastElementChild; c.querySelector('.wc-name').focus();
    };
    $('distList').onclick = e => { const x = e.target.closest('.dx'); if (x) x.parentElement.remove(); };
    $('sAddDist').onclick = () => { $('distList').insertAdjacentHTML('beforeend', distRow('')); const ins = $('distList').querySelectorAll('input'); ins[ins.length - 1].focus(); };
    $('sSave').onclick = () => {
      const custom = [];
      b.querySelectorAll('[data-custom]').forEach(c => {
        const name = c.querySelector('[data-cname]').value.trim();
        if (!name) { c.remove(); return; }
        custom.push({ id: c.dataset.custom, name, qty: c.querySelector('[data-cqty]').checked });
        const ti = c.querySelector('[data-tpl]'); if (!ti.value.trim()) ti.value = name.toLowerCase();
      });
      S.settings.custom = custom;
      S.settings.hidden = [...b.querySelectorAll('.wcard.off')].map(c => c.dataset.wid);
      const names = {};
      b.querySelectorAll('[data-bname]').forEach(i => { const v = i.value.trim(), id = i.dataset.bname; if (v && v !== BASE_WORKS.find(x => x.id === id).name) names[id] = v; });
      S.settings.names = names;
      S.settings.stats = [...b.querySelectorAll('[data-stat]')].filter(i => i.checked).map(i => i.dataset.stat);
      const oldDefW = S.settings.defWorks.slice();
      S.settings.defWorks = [...b.querySelectorAll('[data-def]')].filter(i => i.checked).map(i => i.dataset.def);
      // в открытой новой заявке галочки «по умолч.» меняются сразу (при правке старой заявки – нет)
      if (!editId) {
        for (const id of S.settings.hidden) { delete form.works[id]; delete form.qty[id]; }
        for (const id of S.settings.defWorks) if (!oldDefW.includes(id) && !form.works[id]) {
          form.works[id] = true; const w = custom.find(c => c.id === id) || W().find(x => x.id === id); if (w && w.qty) form.qty[id] = 1;
        }
        for (const id of oldDefW) if (!S.settings.defWorks.includes(id)) { delete form.works[id]; delete form.qty[id]; }
      }
      b.querySelectorAll('[data-tpl]').forEach(i => (S.settings.tpl[i.dataset.tpl] = i.value.trim() || DEFAULT_SETTINGS.tpl[i.dataset.tpl] || ''));
      b.querySelectorAll('[data-price]').forEach(i => (S.settings.price[i.dataset.price] = num(i.value)));
      b.querySelectorAll('[data-low]').forEach(i => (S.settings.low[i.dataset.low] = num(i.value)));
      const oldDef = defMatForm();
      b.querySelectorAll('[data-defmat]').forEach(i => {
        const m = MATS.find(x => x.id === i.dataset.defmat); let v = Math.max(0, num(i.value));
        if (m.even && v % 2) v = Math.ceil(v / 2) * 2;
        S.settings.defMat[m.id] = v;
      });
      // в начатой, но ещё не тронутой заявке сразу ставим новые значения
      if (!editId) for (const id in oldDef) if ((form.mat[id] || '') === oldDef[id]) form.mat[id] = defMatForm()[id];
      const ds = []; b.querySelectorAll('[data-dist]').forEach(i => { const v = i.value.trim(); if (v && !ds.includes(v)) ds.push(v); });
      S.settings.districts = ds;
      b.querySelectorAll('[data-worker]').forEach(i => (S.settings.workers[+i.dataset.worker] = i.value.trim() || ['Тима', 'Женя'][+i.dataset.worker]));
      save(); closeSheet(); renderWorksList(); syncJob(); syncHeader(); renderAll(); toast('Настройки сохранены');
    };
    $('sReset').onclick = () => b.querySelectorAll('[data-tpl]').forEach(i => { if (DEFAULT_SETTINGS.tpl[i.dataset.tpl]) i.value = DEFAULT_SETTINGS.tpl[i.dataset.tpl]; });
    $('sExport').onclick = () => {
      const d = new Date(), stamp = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
      const data = Object.assign({ app: 'Ачоты', appVersion: APP_VERSION, backupAt: d.toISOString() }, S);
      saveFile(`Ачоты копия ${stamp}.json`, new TextEncoder().encode(JSON.stringify(data, null, 1)), 'application/json');
    };
    $('sImport').onclick = importSheet;
    $('sImportFile').onclick = () => $('sFile').click();
    $('sFile').onchange = () => {
      const f = $('sFile').files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => restoreFromText(String(r.result));
      r.onerror = () => toast('Не удалось прочитать файл');
      r.readAsText(f);
    };
    $('sWipe').onclick = () => confirmSheet('Удалить всё?', 'Все заявки, получения и настройки будут стёрты без возврата.' + (HAS_SYNC && Sync.signed ? ' Синхронизация выключится, в облаке данные останутся.' : ''), 'Удалить', async () => {
      if (HAS_SYNC && Sync.signed) await Sync.logout();   // иначе пустой телефон сотрёт и облако
      localStorage.removeItem(KEY); localStorage.removeItem(DRAFT); S = load();
      save(); form = emptyForm(); editId = null; syncHeader(); renderAll(); toast('Данные удалены');
    });
  });
}
function restoreFromText(txt) {
  let d;
  try { d = JSON.parse(txt); } catch (e) { return toast('Это не похоже на копию Ачотов'); }
  if (!d || !Array.isArray(d.jobs) || !Array.isArray(d.receipts)) return toast('В файле нет данных Ачотов');
  const when = d.backupAt ? new Date(d.backupAt) : null;
  confirmSheet('Восстановить копию?', `В копии${when ? ' от ' + pad(when.getDate()) + '.' + pad(when.getMonth() + 1) + '.' + when.getFullYear() : ''}: заявок ${d.jobs.length}. Текущие данные на телефоне будут заменены.`, 'Восстановить', () => {
    delete d.app; delete d.appVersion; delete d.backupAt;
    localStorage.setItem(KEY, JSON.stringify(d)); localStorage.removeItem(DRAFT);
    S = load(); save(); form = emptyForm(); editId = null;
    renderWorksList(); syncHeader(); renderAll(); toast(`Восстановлено: ${S.jobs.length} заявок`);
  });
}
function importSheet() {
  openSheet(`<h2>Восстановить из копии</h2><p class="hint">Вставьте текст резервной копии. Текущие данные будут заменены.</p>
    <textarea id="impText" placeholder='{"v":1,...}'></textarea>
    <div class="actions"><button class="btn ghost" id="iCancel">Отмена</button><button class="btn primary" id="iOk">Восстановить</button></div>`, () => {
    $('iCancel').onclick = closeSheet;
    $('iOk').onclick = () => restoreFromText($('impText').value);
  });
}

/* ---------- навигация ---------- */
const TITLES = { job: 'Район работы', stock: 'Склад', hist: 'История', plan: 'План', earn: 'Заработок' };
function syncHeader() {
  const onJob = tab === 'job';
  $('title').hidden = onJob;
  $('distBox').hidden = !onJob;
  $('title').textContent = TITLES[tab];
  if (onJob) bindDistrictSelect($('district'), jobDate(), syncHeader);
}
function showTab(t) {
  tab = t;
  for (const k of Object.keys(TITLES)) $('tab-' + k).hidden = k !== t;
  document.querySelectorAll('.bottom button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  syncHeader();
  renderAll();
  window.scrollTo(0, 0);
  if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
}
function renderAll() {
  if (tab === 'job') syncJob();
  if (tab === 'stock') renderStock();
  if (tab === 'hist') renderHist();
  if (tab === 'earn') renderEarn();
  if (tab === 'plan') renderPlan();
}

function init() {
  applyView();
  setupSync();
  buildJobForm();
  loadDraft();

  document.querySelectorAll('.bottom button').forEach(b => (b.onclick = () => showTab(b.dataset.tab)));
  $('btnSettings').onclick = settingsSheet;
  $('logoBtn').onclick = () => {
    const cur = form.who || 'both';
    openSheet(`<h2>Кто работает</h2><p class="hint">Для новых заявок. Обычно — вместе.</p>
      <div class="who-pick">${WHO.slice().reverse().map(w => `<button type="button" class="btn${w === cur ? ' primary' : ''}" data-who="${w}">${esc(whoName(w))}</button>`).join('')}</div>`, b => {
      b.onclick = e => { const t = e.target.closest('[data-who]'); if (!t) return; form.who = t.dataset.who; closeSheet(); if (tab !== 'job') showTab('job'); else syncJob(); toast('Работает: ' + whoName(form.who)); };
    });
  };
  $('sheetBg').onclick = closeSheet;
  swipeSheet();
  $('btnTake').onclick = takeSheet;
  $('btnAudit').onclick = auditSheet;
  $('periodSeg').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    period = b.dataset.p;
    $('periodSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    renderStock();
  };
  $('search').oninput = renderHist;

  $('receiptList').onclick = e => {
    const id = e.target.dataset.delr; if (!id) return;
    confirmSheet('Удалить запись?', 'Остаток пересчитается.', 'Удалить', () => {
      S.receipts = S.receipts.filter(r => r.id !== id); save(); renderStock(); toast('Удалено');
    });
  };
  $('histList').onclick = async e => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (t.id === 'btnDayReport') return dayReport(histDay);
    if (t.id === 'dayPick') return calendarSheet(histDay, 'Выберите день', k => { histDay = k; renderHist(); });
    if (t.classList.contains('dn-arrow')) { if (d.day) { histDay = d.day; renderHist(); } return; }
    if (d.copy) { const j = S.jobs.find(x => x.id === d.copy); toast((await copy(jobText(j))) ? 'Скопировано' : 'Не удалось скопировать'); }
    if (d.edit && isKalym(S.jobs.find(x => x.id === d.edit))) return kalymSheet(d.edit);
    if (d.edit) {
      const j = S.jobs.find(x => x.id === d.edit);
      editId = j.id;
      form = { date: dayKey(j.ts), who: j.who || 'both', acc: j.acc, works: Object.assign({}, j.works), qty: Object.assign({}, j.qty), dopText: j.dopText || '',
        mat: MATS.reduce((a, m) => { a[m.id] = j.mat[m.id] ? fmt(j.mat[m.id]) : ''; return a; }, {}) };
      showTab('job');
    }
    if (d.del) {
      const j = S.jobs.find(x => x.id === d.del);
      confirmSheet('Удалить заявку?', `${j.acc} — материал вернётся на остаток.`, 'Удалить', () => {
        S.jobs = S.jobs.filter(x => x.id !== d.del);
        if (editId === d.del) { editId = null; form = emptyForm(); }
        save(); renderHist(); toast('Заявка удалена');
      });
    }
  };
  $('planBox').onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'pPrev') { planMonth = shiftMonth(planMonth, -1); renderPlan(); }
    else if (t.id === 'pNext') { planMonth = shiftMonth(planMonth, 1); renderPlan(); }
    else if (t.id === 'btnPlanCopy') copy(planWeekText()).then(ok => toast(ok ? 'План скопирован' : 'Не удалось скопировать'));
    else if (t.dataset.k) planSheet(t.dataset.k);
  };
  $('earnBox').onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'mPrev') { earnMonth = shiftMonth(earnMonth, -1); renderEarn(); }
    else if (t.id === 'mNext') { earnMonth = shiftMonth(earnMonth, 1); renderEarn(); }
    else if (t.id === 'btnXlsx') exportMonth();
    else if (t.dataset.price) { const j = S.jobs.find(x => x.id === t.dataset.price); if (j && isKalym(j)) kalymSheet(j.id); else priceSheet(t.dataset.price); }
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  // клавиатура открыта: прячем нижнее меню и держим поле на виду
  const isField = el => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.type !== 'range';
  document.addEventListener('focusin', e => {
    if (!isField(e.target)) return;
    document.body.classList.add('kb');
    setTimeout(() => { if (document.activeElement === e.target) e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 350);
  });
  document.addEventListener('focusout', () => setTimeout(() => {
    if (!isField(document.activeElement)) document.body.classList.remove('kb');
  }, 50));
  // системная «назад» в Android-обёртке
  window.onAndroidBack = () => {
    if (!$('sheet').hidden) { closeSheet(); return true; }
    if (tab !== 'job') { showTab('job'); return true; }
    return false;
  };

  const h = location.hash.slice(1);
  showTab(TITLES[h] ? h : 'job');

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
init();
