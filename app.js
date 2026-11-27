'use strict';
const APP_VERSION = '1.3';
window.addEventListener('error', e => {
  const t = document.getElementById('toast');
  if (t) { t.textContent = 'Ошибка: ' + (e.message || e); t.hidden = false; }
});
/* Остатки материала — учёт расхода по заявкам. Данные только на телефоне (localStorage). */

const KEY = 'ostatki.v1';
const DRAFT = 'ostatki.draft';

const WORKS = [ // порядок на экране
  { id: 'inet',   name: 'Ввод интернет' },
  { id: 'ott',    name: 'ОТТ ТВ' },
  { id: 'tv',     name: 'ТВ' },
  { id: 'atv',    name: 'Андроид ТВ' },
  { id: 'cam',    name: 'Камера подвес' },
  { id: 'sim',    name: 'Доставка сим' },
  { id: 'camdel', name: 'Доставка камеры' },
  { id: 'dop',    name: 'Доп работы' },
];
// порядок в тексте (как в примере: ввод инет отт тв доставка сим камера подвес 2шт)
const TEXT_ORDER = ['inet', 'ott', 'tv', 'atv', 'sim', 'camdel', 'cam', 'dop'];

const MATS = [
  // slide: ползунок (0 = не тратил, дальше от min до max); even: только чётные
  { id: 'opt',    name: 'Оптический кабель', short: 'Оптика',         unit: 'м',  slide: { min: 20, max: 300, step: 5 } },
  { id: 'adv',    name: 'Адваки',            short: 'Адваки',         unit: 'шт', even: true },
  { id: 'utpOut', name: 'Уличная витая пара', short: 'Уличная UTP',   unit: 'м',  slide: { min: 5, max: 120, step: 1 } },
  { id: 'utpIn',  name: 'Домашняя витая пара', short: 'Домашняя UTP', unit: 'м',  slide: { min: 5, max: 50, step: 1 } },
];

const DEFAULT_SETTINGS = {
  tpl: {
    inet: 'ввод инет', ott: 'отт тв', tv: 'тв', atv: 'андроид тв',
    cam: 'камера подвес {n}шт', sim: 'доставка сим', camdel: 'доставка камеры', dop: 'доп работы',
    opt: 'оптика {n}м', adv: '{n} {адвак,адвака,адваков}', utpOut: 'ютп4 ул {n}м', utpIn: 'ютп4 {n}м',
  },
  low: { opt: 200, adv: 10, utpOut: 50, utpIn: 50 },
};

/* ---------- состояние ---------- */
let S = load();
let tab = 'job';
let period = 'month';
let editId = null;
let histDay = null; // ключ дня в «Истории»
let form = emptyForm();

function emptyForm() {
  return { acc: '', works: {}, camQty: 1, dopText: '', mat: { opt: '', adv: '', utpOut: '', utpIn: '' } };
}
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!s || typeof s !== 'object') s = {};
  s.v = 1;
  s.jobs = Array.isArray(s.jobs) ? s.jobs : [];
  s.receipts = Array.isArray(s.receipts) ? s.receipts : [];
  s.settings = s.settings || {};
  s.settings.tpl = Object.assign({}, DEFAULT_SETTINGS.tpl, s.settings.tpl);
  s.settings.low = Object.assign({}, DEFAULT_SETTINGS.low, s.settings.low);
  return s;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Не удалось сохранить: ' + e.message); }
}
function saveDraft() {
  try { localStorage.setItem(DRAFT, JSON.stringify({ form, editId })); } catch (e) {}
}
function loadDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT));
    if (d && d.form) { form = Object.assign(emptyForm(), d.form); editId = d.editId || null; }
    if (editId && !S.jobs.some(j => j.id === editId)) editId = null;
  } catch (e) {}
}

/* ---------- утилиты ---------- */
const $ = id => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.').replace(/\s/g, '')); return isFinite(n) ? n : 0; };
const fmt = n => { n = Math.round(n * 100) / 100; return String(n).replace('.', ','); };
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
const timeStr = ts => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
function dayTitle(key) {
  const today = dayKey(Date.now()), y = dayKey(Date.now() - 864e5);
  if (key === today) return 'Сегодня';
  if (key === y) return 'Вчера';
  const [Y, M, D] = key.split('-').map(Number);
  return D + ' ' + MONTHS[M - 1] + (Y !== new Date().getFullYear() ? ' ' + Y : '');
}
const dateShort = ts => { const d = new Date(ts); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1); };

/* ---------- расчёты ---------- */
function jobText(j) {
  const t = S.settings.tpl, parts = [];
  if (j.acc) parts.push(j.acc.trim());
  for (const id of TEXT_ORDER) {
    if (!j.works[id]) continue;
    if (id === 'cam') parts.push(fill(t.cam, Math.max(1, num(j.camQty))));
    else if (id === 'dop') parts.push((t.dop + (j.dopText ? ' ' + j.dopText.trim() : '')).trim());
    else parts.push(t[id]);
  }
  for (const m of MATS) {
    const n = num(j.mat[m.id]);
    if (n > 0) parts.push(fill(t[m.id], n));
  }
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ');
}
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

/* ---------- копирование / шаринг ---------- */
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

let toastT;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2200);
}

/* ---------- шторка ---------- */
function openSheet(html, onMount) {
  $('sheetBody').innerHTML = html;
  $('sheet').hidden = false; $('sheetBg').hidden = false;
  if (onMount) onMount($('sheetBody'));
}
function closeSheet() { $('sheet').hidden = true; $('sheetBg').hidden = true; $('sheetBody').innerHTML = ''; }
function confirmSheet(title, text, okText, onOk) {
  openSheet(`<h2>${esc(title)}</h2><p class="hint">${esc(text)}</p>
    <div class="actions"><button class="btn ghost" data-x="no">Отмена</button>
    <button class="btn danger" data-x="yes">${esc(okText)}</button></div>`, b => {
    b.querySelector('[data-x=no]').onclick = closeSheet;
    b.querySelector('[data-x=yes]').onclick = () => { closeSheet(); onOk(); };
  });
}

/* ---------- экран «Заявка» ---------- */
const slideN = m => Math.round((m.slide.max - m.slide.min) / m.slide.step) + 1;
const slideVal = (m, i) => i <= 0 ? 0 : m.slide.min + (i - 1) * m.slide.step;
const slidePos = (m, v) => v <= 0 ? 0 : Math.max(1, Math.min(slideN(m), Math.round((v - m.slide.min) / m.slide.step) + 1));

function buildJobForm() {
  $('works').innerHTML = WORKS.map(w =>
    `<button type="button" class="chip" data-w="${w.id}"><span class="box"></span>${esc(w.name)}</button>`).join('');
  $('matInputs').innerHTML = MATS.map(m => m.slide ? `
    <div class="mat">
      <div class="mat-row">
        <div class="mat-name">${esc(m.name)}</div>
        <label class="val"><input id="m_${m.id}" inputmode="numeric" placeholder="0"><span>${m.unit}</span></label>
      </div>
      <div class="slide-row">
        <button type="button" class="fine" data-fine="${m.id}" data-d="-1">−</button>
        <input type="range" id="r_${m.id}" min="0" max="${slideN(m)}" step="1" value="0">
        <button type="button" class="fine" data-fine="${m.id}" data-d="1">+</button>
      </div>
      <div class="slide-lbl"><span>${m.slide.min} ${m.unit}</span><span>${m.slide.max} ${m.unit}</span></div>
      <div class="mat-left" id="left_${m.id}"></div>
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
    </div>`).join('');

  $('works').onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    const id = b.dataset.w;
    form.works[id] = !form.works[id];
    if (!form.works[id]) delete form.works[id];
    syncJob(); if (id === 'dop' && form.works.dop) setTimeout(() => $('dopText').focus(), 50);
  };
  document.querySelectorAll('#tab-job .stepper').forEach(st => {
    const inp = $(st.dataset.target), step = num(st.dataset.step) || 1;
    st.querySelectorAll('button').forEach(btn => btn.onclick = () => {
      let v = num(inp.value) + num(btn.dataset.d) * step;
      if (inp.id === 'camQty') v = Math.max(1, v); else v = Math.max(0, v);
      inp.value = v ? fmt(v) : (inp.id === 'camQty' ? '1' : '');
      inp.dispatchEvent(new Event('input'));
    });
  });
  $('acc').oninput = () => { form.acc = $('acc').value.replace(/[^\d\s-]/g, ''); if ($('acc').value !== form.acc) $('acc').value = form.acc; syncJob(true); };
  $('camQty').oninput = () => { form.camQty = $('camQty').value; syncJob(true); };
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
    }
  }
  $('matInputs').addEventListener('click', e => {
    const b = e.target.closest('[data-fine]'); if (!b) return;
    const m = MATS.find(x => x.id === b.dataset.fine), d = +b.dataset.d;
    let v = num(form.mat[m.id]) + d;
    if (d > 0 && v < m.slide.min) v = m.slide.min;   // с нуля сразу на минимум
    if (d < 0 && v < m.slide.min) v = 0;             // ниже минимума — «не тратил»
    $('m_' + m.id).value = v ? fmt(v) : '';
    $('m_' + m.id).dispatchEvent(new Event('input'));
  });
  $('btnSave').onclick = saveJob;
  $('btnClear').onclick = () => { form = emptyForm(); editId = null; syncJob(); $('acc').focus(); };
  $('btnCancelEdit').onclick = () => { form = emptyForm(); editId = null; syncJob(); };
}

function syncJob(typing) {
  if (!typing) {
    $('acc').value = form.acc;
    $('camQty').value = form.camQty || 1;
    $('dopText').value = form.dopText || '';
    for (const m of MATS) {
      $('m_' + m.id).value = form.mat[m.id] || '';
      if (m.slide) $('r_' + m.id).value = slidePos(m, num(form.mat[m.id]));
    }
  }
  document.querySelectorAll('#works .chip').forEach(c => c.classList.toggle('on', !!form.works[c.dataset.w]));
  $('camBox').hidden = !form.works.cam;
  $('dopBox').hidden = !form.works.dop;

  // остаток после этой заявки
  const st = stock(editId);
  for (const m of MATS) {
    if (m.slide) { const r = $('r_' + m.id); r.style.setProperty('--p', (r.value / r.max * 100) + '%'); }
    const after = st.left[m.id] - num(form.mat[m.id]);
    const el = $('left_' + m.id);
    el.className = 'mat-left' + (after < 0 ? ' bad' : '');
    el.innerHTML = `На руках: ${fmt(st.left[m.id])} ${m.unit} → останется <b>${fmt(after)} ${m.unit}</b>`;
  }
  // повтор лицевого
  const acc = form.acc.trim(), dup = acc && S.jobs.find(j => j.acc.trim() === acc && j.id !== editId);
  $('accWarn').hidden = !dup;
  if (dup) $('accWarn').textContent = `Этот лицевой уже был ${dateShort(dup.ts)} — сохранить всё равно можно`;

  const t = acc ? jobText(form) : '';
  $('preview').textContent = t || 'Введите лицевой счёт и отметьте работы';
  $('preview').classList.toggle('empty', !t);

  $('editBanner').hidden = !editId;
  if (editId) $('editAcc').textContent = (S.jobs.find(j => j.id === editId) || {}).acc || '';
  $('btnSave').textContent = editId ? 'Сохранить изменения' : 'Сохранить в отчёт';
  $('title').textContent = tab === 'job' ? (editId ? 'Изменить заявку' : 'Новая заявка') : $('title').textContent;
  saveDraft();
}

async function saveJob() {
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
  const data = {
    acc, works: Object.assign({}, form.works),
    camQty: form.works.cam ? Math.max(1, num(form.camQty)) : 0,
    dopText: form.works.dop ? (form.dopText || '').trim() : '', mat,
  };
  let job;
  if (editId) {
    job = S.jobs.find(j => j.id === editId);
    Object.assign(job, data, { edited: Date.now() });
  } else {
    job = Object.assign({ id: uid(), ts: Date.now() }, data);
    S.jobs.push(job);
  }
  save();
  const wasEdit = !!editId;
  form = emptyForm(); editId = null; syncJob();
  toast(wasEdit ? 'Изменения сохранены' : 'Сохранено в отчёт');
  if (wasEdit) { histDay = dayKey(job.ts); showTab('hist'); }
  else window.scrollTo(0, 0);
}

/* ---------- экран «Склад» ---------- */
function renderStock() {
  const st = stock(), from = periodStart(period);
  const pJobs = S.jobs.filter(j => j.ts >= from);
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

  const cnt = {}; WORKS.forEach(w => (cnt[w.id] = 0));
  let cams = 0;
  for (const j of pJobs) for (const w of WORKS) if (j.works[w.id]) { cnt[w.id]++; if (w.id === 'cam') cams += num(j.camQty) || 1; }
  $('periodBox').innerHTML =
    `<div class="prow"><span>Заявок</span><b>${pJobs.length}</b></div>` +
    WORKS.filter(w => cnt[w.id]).map(w =>
      `<div class="prow"><span>${esc(w.name)}</span><b>${cnt[w.id]}${w.id === 'cam' && cams !== cnt.cam ? ` (${fmt(cams)} шт)` : ''}</b></div>`).join('') +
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
    setTimeout(() => $('t_opt').focus(), 100);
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
function jobItem(j, showDate) {
  return `<div class="item">
    <div class="head"><span class="acc">${esc(j.acc)}</span><span class="time">${showDate ? dateShort(j.ts) + ' ' : ''}${timeStr(j.ts)}</span></div>
    <div class="txt">${esc(jobText(j))}</div>
    <div class="btns">
      <button class="link" data-copy="${j.id}">Копировать</button>
      <button class="link" data-edit="${j.id}">Изменить</button>
      <button class="link red" data-del="${j.id}">Удалить</button>
    </div></div>`;
}
function jobDays() { // дни с заявками, по возрастанию
  return [...new Set(S.jobs.map(j => dayKey(j.ts)))].sort();
}
function dateLong(key) {
  const [Y, M, D] = key.split('-').map(Number);
  const wd = ['вс','пн','вт','ср','чт','пт','сб'][new Date(Y, M - 1, D).getDay()];
  return `${D} ${MONTHS[M - 1]}${Y !== new Date().getFullYear() ? ' ' + Y : ''}, ${wd}`;
}
function renderHist() {
  const q = $('search').value.replace(/\D/g, '');
  if (q) { // поиск по всем дням
    const list = S.jobs.filter(j => j.acc.replace(/\D/g, '').includes(q)).sort((a, b) => b.ts - a.ts);
    $('histList').innerHTML = list.length ? list.map(j => jobItem(j, true)).join('') : '<div class="empty-note">Ничего не найдено</div>';
    return;
  }
  const today = dayKey(Date.now());
  if (!histDay) histDay = today;
  const days = jobDays();
  const prev = days.filter(d => d < histDay).pop();
  let next = days.find(d => d > histDay);
  if (!next && histDay < today) next = today;
  const js = S.jobs.filter(j => dayKey(j.ts) === histDay).sort((a, b) => a.ts - b.ts);
  const s = sumMat(js);
  const sum = MATS.filter(m => s[m.id]).map(m => `${m.short} ${fmt(s[m.id])} ${m.unit}`).join(' · ');
  const isToday = histDay === today, isY = histDay === dayKey(Date.now() - 864e5);
  let html = `<div class="daynav">
      <button class="dn-arrow" data-day="${prev || ''}" ${prev ? '' : 'disabled'}>‹</button>
      <button class="dn-title" id="dayPick"><b>${isToday ? 'Сегодня' : isY ? 'Вчера' : esc(dateLong(histDay))}</b>
        <small>${isToday || isY ? esc(dateLong(histDay)) + ' · ' : ''}заявок: ${js.length} ▾</small></button>
      <button class="dn-arrow" data-day="${next || ''}" ${next ? '' : 'disabled'}>›</button>
    </div>`;
  if (js.length) {
    html += `<button class="btn primary full" id="btnDayReport" style="margin:0 0 10px">Скопировать отчёт за ${isToday ? 'сегодня' : isY ? 'вчера' : 'день'} (${js.length})</button>`;
    if (sum) html += `<div class="day-sum">Расход за день: ${esc(sum)}</div>`;
    html += js.map(j => jobItem(j)).join('');
  } else {
    html += `<div class="empty-note">${S.jobs.length ? 'В этот день заявок нет' : 'Сохранённых заявок пока нет'}</div>`;
  }
  $('histList').innerHTML = html;
}

function dayPickSheet() {
  const days = jobDays().reverse();
  if (!days.length) return toast('Заявок пока нет');
  openSheet(`<h2>Выберите день</h2>
    ${days.map(d => {
      const n = S.jobs.filter(j => dayKey(j.ts) === d).length;
      return `<button class="dayrow${d === histDay ? ' on' : ''}" data-pick="${d}"><span>${esc(dayTitle(d) === 'Сегодня' || dayTitle(d) === 'Вчера' ? dayTitle(d) + ' · ' + dateLong(d) : dateLong(d))}</span><b>${n}</b></button>`;
    }).join('')}`, b => {
    b.onclick = e => { const r = e.target.closest('[data-pick]'); if (!r) return; histDay = r.dataset.pick; closeSheet(); renderHist(); };
  });
}

function dayReport(key) {
  const js = S.jobs.filter(j => dayKey(j.ts) === key).sort((a, b) => a.ts - b.ts);
  if (!js.length) return toast('В этот день заявок нет');
  copy(js.map(jobText).join('\n')).then(ok => toast(ok ? `Отчёт скопирован (${js.length})` : 'Не удалось скопировать'));
}

/* ---------- настройки ---------- */
function settingsSheet() {
  const t = S.settings.tpl;
  const rows = [...WORKS.map(w => [w.id, w.name]), ...MATS.map(m => [m.id, m.name])];
  openSheet(`<h2>Настройки</h2>
    <div class="group-title">Как пишется в тексте</div>
    <p class="hint">{n} — число. {адвак,адвака,адваков} — слово подстроится под число.</p>
    ${rows.map(([id, name]) => `<div class="tpl"><span>${esc(name)}</span><input data-tpl="${id}" value="${esc(t[id])}"></div>`).join('')}
    <div class="group-title">Предупреждать, когда остаток меньше</div>
    ${MATS.map(m => `<div class="tpl"><span>${esc(m.name)}, ${m.unit}</span><input data-low="${m.id}" inputmode="decimal" value="${fmt(S.settings.low[m.id])}"></div>`).join('')}
    <button class="btn primary full" id="sSave">Сохранить настройки</button>
    <button class="link center" id="sReset">Вернуть текст по умолчанию</button>

    <div class="group-title">Резервная копия</div>
    <p class="hint">Данные хранятся только в этом телефоне. Время от времени сохраняйте копию (например, себе в Telegram).</p>
    <div class="actions"><button class="btn" id="sExport">Поделиться копией</button>
    <button class="btn" id="sImport">Восстановить</button></div>
    <button class="link center red" id="sWipe">Удалить все данные</button>
    <p class="hint" style="text-align:center;margin-top:14px">Версия ${APP_VERSION} · Заявок: ${S.jobs.length} · Получений: ${S.receipts.length}</p>`, b => {
    $('sSave').onclick = () => {
      b.querySelectorAll('[data-tpl]').forEach(i => (S.settings.tpl[i.dataset.tpl] = i.value.trim() || DEFAULT_SETTINGS.tpl[i.dataset.tpl]));
      b.querySelectorAll('[data-low]').forEach(i => (S.settings.low[i.dataset.low] = num(i.value)));
      save(); closeSheet(); renderAll(); toast('Настройки сохранены');
    };
    $('sReset').onclick = () => b.querySelectorAll('[data-tpl]').forEach(i => (i.value = DEFAULT_SETTINGS.tpl[i.dataset.tpl]));
    $('sExport').onclick = () => {
      const d = new Date();
      share(JSON.stringify(S), `Остатки — копия ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`);
    };
    $('sImport').onclick = importSheet;
    $('sWipe').onclick = () => confirmSheet('Удалить всё?', 'Все заявки, получения и настройки будут стёрты без возврата.', 'Удалить', () => {
      S = load.call(null); S.jobs = []; S.receipts = []; S.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
      save(); form = emptyForm(); editId = null; renderAll(); toast('Данные удалены');
    });
  });
}
function importSheet() {
  openSheet(`<h2>Восстановить из копии</h2><p class="hint">Вставьте текст резервной копии. Текущие данные будут заменены.</p>
    <textarea id="impText" placeholder='{"v":1,...}'></textarea>
    <div class="actions"><button class="btn ghost" id="iCancel">Отмена</button><button class="btn primary" id="iOk">Восстановить</button></div>`, () => {
    $('iCancel').onclick = closeSheet;
    $('iOk').onclick = () => {
      let d;
      try { d = JSON.parse($('impText').value); } catch (e) { return toast('Это не похоже на копию'); }
      if (!d || !Array.isArray(d.jobs) || !Array.isArray(d.receipts)) return toast('В копии нет заявок');
      localStorage.setItem(KEY, JSON.stringify(d)); S = load();
      closeSheet(); renderAll(); toast(`Восстановлено: ${S.jobs.length} заявок`);
    };
  });
}

/* ---------- навигация ---------- */
const TITLES = { job: 'Новая заявка', stock: 'Склад', hist: 'История' };
function showTab(t) {
  tab = t;
  for (const k of Object.keys(TITLES)) $('tab-' + k).hidden = k !== t;
  document.querySelectorAll('.bottom button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $('title').textContent = t === 'job' && editId ? 'Изменить заявку' : TITLES[t];
  renderAll();
  window.scrollTo(0, 0);
  if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
}
function renderAll() {
  if (tab === 'job') syncJob();
  if (tab === 'stock') renderStock();
  if (tab === 'hist') renderHist();
}

function init() {
  buildJobForm();
  loadDraft();

  document.querySelectorAll('.bottom button').forEach(b => (b.onclick = () => showTab(b.dataset.tab)));
  $('btnSettings').onclick = settingsSheet;
  $('sheetBg').onclick = closeSheet;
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
    const d = (e.target.closest('button') || e.target).dataset;
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'btnDayReport') return dayReport(histDay);
    if (t.id === 'dayPick') return dayPickSheet();
    if (t.classList.contains('dn-arrow')) { if (t.dataset.day) { histDay = t.dataset.day; renderHist(); } return; }
    if (d.copy) { const j = S.jobs.find(x => x.id === d.copy); toast((await copy(jobText(j))) ? 'Скопировано' : 'Не удалось скопировать'); }
    if (d.edit) {
      const j = S.jobs.find(x => x.id === d.edit);
      editId = j.id;
      form = { acc: j.acc, works: Object.assign({}, j.works), camQty: j.camQty || 1, dopText: j.dopText || '',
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
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  // клавиатура открыта: прячем нижнее меню и держим поле на виду
  const isField = el => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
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
