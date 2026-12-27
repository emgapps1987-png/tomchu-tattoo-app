import { $, $$, binders, busy, esc, store, views } from './core.js';
import { CONFIG } from '../content.js';

// אזור ניהול לתום: שם משתמש + סיסמה, ואז קוד חד־פעמי במייל של הסטודיו.
// אחרי האישור הטלפון שומר "מפתח מכשיר" (לא את הסיסמה), והכניסה הבאה ישירה.
// כל הבדיקות נעשות בשרת – באפליקציה אין שום סוד.
const KEY = 'tt-adm';
const token = () => store.get(KEY) || '';
const post = (data) => fetch(CONFIG.healthEndpoint, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'text/plain;charset=utf-8' } }).then((r) => r.json());
const ERR = { bad: 'פרטים שגויים.', locked: 'יותר מדי ניסיונות. הכניסה נעולה ל־15 דקות.', expired: 'הקוד פג תוקף. צריך להתחיל מחדש.', short: 'הסיסמה צריכה להיות לפחות 8 תווים.' };

function adminButton() {
  const bar = $('.top-actions'); if (!bar) return;
  let b = $('#adm-btn');
  if (!token()) { b?.remove(); return; }
  if (b) return;
  bar.insertAdjacentHTML('afterbegin', `<a class="icon-btn" id="adm-btn" href="#/admin" aria-label="אזור ניהול"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></a>`);
}

const api = (op, extra = {}) => post({ kind: 'adm', token: token(), op, ...extra }).then((r) => {
  if (!r.ok && r.error === 'auth') { forget(); throw new Error('auth'); }
  if (!r.ok) throw new Error(r.error || 'שגיאה'); return r.data;
});
function forget() { try { localStorage.removeItem(KEY); } catch (e) {} adminButton(); const m = $('#main'); if (m && location.hash.startsWith('#/admin')) { m.innerHTML = views.admin(); binders.admin(); } }
const msg = (t) => { const m = $('#adm-msg'); if (m) m.textContent = t || ''; };
const GS = { pending: ['ממתין לתשלום', 'wa'], active: ['פעיל', 'ok'], used: ['מומש', 'mu'], cancel: ['בוטל', 'mu'] };
let GIFTS = [], HEALTH = [], TAB = 'g', GF = 'open';
const GFILT = { open: ['פעילים', (g) => g.status === 'pending' || g.status === 'active'], used: ['מומשו', (g) => g.status === 'used'], all: ['הכל', () => true] };

function giftsHtml(q = '') {
  const Q = q.trim().toUpperCase();
  const list = GIFTS.filter((g) => Q ? g.code.includes(Q) : GFILT[GF][1](g));
  return `<div class="adm-chips" role="group" aria-label="סינון שוברים">${Object.keys(GFILT).map((k) => `<button type="button" class="adm-chip" data-f="${k}" aria-pressed="${k === GF}">${GFILT[k][0]}</button>`).join('')}</div><div class="adm-search"><input class="fld ltr" id="g-q" placeholder="חיפוש קוד שובר TT-…" value="${esc(q)}" aria-label="חיפוש קוד שובר" autocapitalize="characters"></div>
  ${list.length ? list.map((g) => { const [lbl, cls] = GS[g.status] || [g.status, 'mu']; return `<div class="adm-item">
    <div class="adm-row"><b dir="ltr">${esc(g.code)} · ₪${esc(g.amount)}</b><span class="adm-pill ${cls}">${lbl}</span></div>
    <p class="muted">עבור: ${esc(g.to)} · מאת: ${esc(g.from)}${g.phone ? ` · <span dir="ltr">${esc(g.phone)}</span>` : ''}${g.email ? ` · <span dir="ltr">${esc(g.email)}</span>` : ''}<br>נוצר ${esc(g.created)}${g.pay ? ` · ${esc(g.pay)}` : ''}</p>
    <div class="adm-acts">${g.status === 'pending' ? `<button type="button" class="btn btn-primary" data-a="ok" data-c="${esc(g.code)}">התשלום התקבל ✓</button>` : ''}${g.status === 'active' ? `${g.spent ? `<p class="adm-bal">מומש ₪${esc(g.spent)} מתוך ₪${esc(g.amount)} · <b>נשאר ₪${esc(g.amount - g.spent)}</b></p>` : ''}<div class="adm-part"><input class="fld ltr" type="number" inputmode="numeric" min="1" max="${esc(g.amount - (g.spent || 0))}" id="part-${esc(g.code)}" placeholder="סכום" aria-label="סכום למימוש חלקי בשובר ${esc(g.code)}"><button type="button" class="btn btn-tint" data-a="part" data-c="${esc(g.code)}">מימוש חלקי</button></div><button type="button" class="btn btn-tint" data-a="used" data-c="${esc(g.code)}">סימון כמומש במלואו ✓</button>` : ''}${g.status === 'used' ? `<button type="button" class="btn btn-tint" data-a="unuse" data-c="${esc(g.code)}">↩ ביטול הסימון כמומש</button>` : ''}${g.status === 'cancel' ? `<button type="button" class="btn btn-tint" data-a="ok" data-c="${esc(g.code)}">↩ הפעלה מחדש</button>` : ''}${g.status === 'active' || g.status === 'used' ? `<a class="btn btn-tint" href="#/gift/${esc(g.code)}">📤 פתיחה ושיתוף מחדש</a>` : ''}${g.status === 'pending' || g.status === 'active' ? `<button type="button" class="linkish" data-a="cancel" data-c="${esc(g.code)}">ביטול שובר</button>` : ''}</div>
  </div>`; }).join('') : `<p class="muted">${Q ? 'לא נמצא שובר עם הקוד הזה.' : 'אין שוברים כאן.'}</p>`}`;
}
function healthHtml() {
  if (!HEALTH.length) return '<p class="muted">אין הצהרות עדיין.</p>';
  return HEALTH.map((h) => { const cls = /⛔/.test(h.status) ? 'bad' : /⚠/.test(h.status) ? 'wa' : 'ok';
    return `<div class="adm-item"><div class="adm-row"><b>${esc(h.name)}</b><span class="adm-pill ${cls}">${esc(h.status.replace(/^[^\u0590-\u05FF]+/, ''))}</span></div>
    <p class="muted">נשלחה ${esc(h.when)}${h.date ? ` · קעקוע ${esc(h.date)}` : ''}${h.area ? ` · ${esc(h.area)}` : ''}</p>
    ${/^https:\/\/(drive|docs)\.google\.com\//.test(h.pdf) ? `<a class="btn btn-tint" href="${esc(h.pdf)}" target="_blank" rel="noopener">פתיחת ההצהרה (PDF)</a>` : ''}</div>`; }).join('');
}
function promoHtml(p) {
  const on = p && p.active;
  return `<div class="adm-item"><p class="muted">${on ? 'המבצע הפעיל עכשיו' : 'אין מבצע פעיל כרגע.'}</p>${on ? `<b>${esc(p.title)}</b><p class="muted">בתוקף עד ${esc(p.until.split('-').reverse().join('/'))}</p>${p.image ? `<img class="adm-pimg" src="${esc(p.image)}" alt="">` : ''}` : ''}</div>
  <form id="p-f" class="stack" novalidate>
    <div class="field"><label for="p-title">כותרת</label><input class="fld" id="p-title" maxlength="80" value="${esc(p?.title || '')}"></div>
    <div class="field"><label for="p-text">מה המבצע?</label><textarea class="fld" id="p-text" maxlength="400" rows="4">${esc(p?.text || '')}</textarea></div>
    <div class="field"><label for="p-until">בתוקף עד</label><input class="fld" id="p-until" type="date" value="${esc(p?.until || '')}"></div>
    <div class="field"><label for="p-img">תמונה (לא חובה)</label><input class="fld" id="p-img" type="file" accept="image/*"></div>
    <label class="adm-check"><input type="checkbox" id="p-keep" checked> להשאיר את התמונה הקודמת אם לא בחרת חדשה</label>
    <label class="adm-check"><input type="checkbox" id="p-notify" checked> לשלוח התראה לטלפונים עכשיו</label>
    <button class="btn btn-primary" type="submit">לפרסם את המבצע</button>
    ${on ? '<button class="btn btn-tint" type="button" id="p-end">להוריד את המבצע</button>' : ''}
    <p class="muted">לפי חוק: לכתוב בתיאור את כל התנאים. אחרי תאריך התוקף המבצע יורד לבד.</p>
  </form>`;
}
function stats() {
  const g = $('#st-g'), h = $('#st-h');
  if (g) g.textContent = GIFTS.filter((x) => x.status === 'pending' || x.status === 'active').length;
  if (h) h.textContent = HEALTH.filter((x) => /⚠|⛔/.test(x.status)).length;
}
async function show(tab) {
  TAB = tab; msg('');
  $$('.adm-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === tab)));
  const pane = $('#adm-pane'); if (!pane) return;
  if (tab === 'g') { pane.innerHTML = giftsHtml(); bindGifts(); }
  if (tab === 'h') pane.innerHTML = healthHtml();
  if (tab === 'p') {
    pane.innerHTML = '<p class="muted">טוען…</p>';
    try { const p = await api('promo'); if (TAB !== 'p') return; pane.innerHTML = promoHtml(p); bindPromo(); } catch (e) { pane.innerHTML = ''; if (e.message !== 'auth') msg('שגיאה: ' + e.message); }
  }
}
function bindGifts() {
  const q = $('#g-q');
  q?.addEventListener('input', () => { const v = q.value, pos = q.selectionStart; $('#adm-pane').innerHTML = giftsHtml(v); bindGifts(); const n = $('#g-q'); n.focus(); n.setSelectionRange(pos, pos); });
  $('#adm-pane').onclick = async (e) => {
    const f = e.target.closest('button[data-f]');
    if (f) { GF = f.dataset.f; $('#adm-pane').innerHTML = giftsHtml($('#g-q')?.value || ''); bindGifts(); return; }
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const a = b.dataset.a, c = b.dataset.c;
    if (a === 'cancel' && !window.confirm(`לבטל את השובר ${c}?`)) return;
    let extra = {};
    if (a === 'part') { const inp = $(`#part-${c}`), v = Math.round(Number(inp?.value)); const g = GIFTS.find((x) => x.code === c); const left = g.amount - (g.spent || 0); if (!(v > 0)) { msg('כתבי סכום למימוש.'); inp?.focus(); return; } if (v > left) { msg(`הסכום גדול מהיתרה (₪${left}).`); inp?.focus(); return; } extra = { amount: v }; }
    const undo = busy(b, 'שומר…');
    try { GIFTS = await api('gift', { code: c, act: a, ...extra }); stats(); $('#adm-pane').innerHTML = giftsHtml($('#g-q')?.value || ''); bindGifts();
      msg({ ok: '✔ השובר פעיל' + (GIFTS.find((x) => x.code === c)?.email ? ' – נשלח לקונה מייל אישור' : ' – אפשר לשתף אותו מחדש'), used: '✔ סומן שמומש', unuse: '✔ הסימון בוטל – השובר שוב פעיל ובמלוא הסכום', part: (() => { const g = GIFTS.find((x) => x.code === c); return g && g.status === 'used' ? '✔ מומש – היתרה נגמרה' : `✔ מומש ₪${extra.amount} · נשאר ₪${g ? g.amount - g.spent : ''}`; })(), cancel: 'השובר בוטל' }[a]); }
    catch (x) { undo(); if (x.message !== 'auth') msg('שגיאה: ' + x.message); }
  };
}
function shrink(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => {
    const s = Math.min(1, 1080 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
    cv.width = Math.round(im.width * s); cv.height = Math.round(im.height * s); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    res(cv.toDataURL('image/jpeg', 0.85)); }; im.onerror = rej; im.src = r.result; }; r.onerror = rej; r.readAsDataURL(file); });
}
function bindPromo() {
  $('#p-f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const go = e.submitter || $('#p-f .btn-primary');
    const data = { title: $('#p-title').value, text: $('#p-text').value, until: $('#p-until').value, keepImage: $('#p-keep').checked, notify: $('#p-notify').checked };
    if (!data.title.trim()) { msg('חסרה כותרת.'); return; }
    if (!data.until) { msg('חסר תאריך תוקף.'); return; }
    const undo = busy(go, 'מפרסם…');
    try {
      const f = $('#p-img').files[0]; if (f) data.imageData = await shrink(f);
      const r = await api('savePromo', { data }); undo();
      $('#adm-pane').innerHTML = promoHtml(r.promo); bindPromo();
      msg('✔ המבצע פורסם' + (r.push === 'sent' ? ' ונשלחה התראה' : ''));
    } catch (x) { undo(); if (x.message !== 'auth') msg('שגיאה: ' + x.message); }
  });
  $('#p-end')?.addEventListener('click', async (e) => {
    if (!window.confirm('להוריד את המבצע מהאפליקציה?')) return;
    const undo = busy(e.currentTarget, 'מוריד…');
    try { await api('endPromo'); const p = await api('promo'); $('#adm-pane').innerHTML = promoHtml(p); bindPromo(); msg('✔ המבצע הורד'); }
    catch (x) { undo(); if (x.message !== 'auth') msg('שגיאה: ' + x.message); }
  });
}
async function panel() {
  $('#adm-out')?.addEventListener('click', () => { post({ kind: 'admLogout', token: token() }).catch(() => {}); try { localStorage.removeItem(KEY); } catch (e) {} adminButton(); location.hash = '#/about'; });
  $$('.adm-tab').forEach((b) => b.addEventListener('click', () => show(b.dataset.t)));
  $('#adm-pane').innerHTML = '<p class="muted">טוען…</p>';
  try {
    [GIFTS, HEALTH] = await Promise.all([api('gifts'), api('health')]);
    stats(); show(TAB);
  } catch (e) { if (e.message !== 'auth') { $('#adm-pane').innerHTML = ''; msg('אין חיבור לשרת. נסי שוב.'); } }
}

views.admin = () => token() ? `
<section class="screen adm" aria-labelledby="adm-h">
  <div class="adm-top"><h1 id="adm-h">שלום <span class="art-grad">תום</span></h1><button type="button" class="btn btn-tint adm-out" id="adm-out">יציאה</button></div>
  <div class="adm-stats"><div class="adm-stat"><span class="muted">שוברים ממתינים ופעילים</span><b id="st-g">–</b></div><div class="adm-stat"><span class="muted">הצהרות לבדיקה</span><b id="st-h">–</b></div></div>
  <div class="adm-tabs" role="tablist">
    <button type="button" role="tab" class="adm-tab" data-t="g" aria-selected="true">🎁 שוברים</button>
    <button type="button" role="tab" class="adm-tab" data-t="h" aria-selected="false">🩺 הצהרות</button>
    <button type="button" role="tab" class="adm-tab" data-t="p" aria-selected="false">✨ מבצע</button>
  </div>
  <div id="adm-pane" class="stack" aria-live="polite"></div>
  <p class="adm-msg" id="adm-msg" role="status"></p>
</section>` : `
<section class="screen adm" aria-labelledby="adm-h">
  <div class="adm-head"><img src="assets/img/logo-dark.png" alt="" width="88" height="97"><h1 id="adm-h">אזור <span class="art-grad">ניהול</span></h1><p class="muted">כניסה לתום בלבד</p></div>
  <form class="stack adm-card" id="adm-f" novalidate>
    <div id="adm-step1">
      <div class="field"><label for="adm-user">שם משתמש</label><input class="fld ltr" id="adm-user" autocomplete="username" autocapitalize="off" dir="ltr" required></div>
      <div class="field"><label for="adm-pass">סיסמה</label><input class="fld ltr" id="adm-pass" type="password" autocomplete="current-password" dir="ltr" required></div>
    </div>
    <div id="adm-step2" hidden>
      <p id="adm-sent">שלחנו קוד בן 6 ספרות למייל של המשתמש.</p>
      <div class="field"><label for="adm-code">הקוד מהמייל</label><input class="fld ltr" id="adm-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr"></div>
    </div>
    <p class="adm-err" id="adm-err" role="alert"></p>
    <button class="btn btn-primary" type="submit" id="adm-go">כניסה</button>
    <p class="muted adm-note">אחרי 5 ניסיונות שגויים הכניסה ננעלת ל־15 דקות.</p>
  </form>
</section>`;

binders.admin = () => {
  adminButton();
  if (token()) { panel(); return; }
  let step = 1;
  const err = (t) => { $('#adm-err').textContent = t || ''; };
  $('#adm-f').addEventListener('submit', async (e) => {
    e.preventDefault(); err('');
    const go = $('#adm-go');
    if (step === 1) {
      const user = $('#adm-user').value.trim(), pass = $('#adm-pass').value;
      if (!user || !pass) { err('צריך למלא שם משתמש וסיסמה.'); return; }
      const undo = busy(go, 'בודק…');
      try {
        const r = await post({ kind: 'admLogin', user, pass });
        undo();
        if (!r.ok) { err(ERR[r.error] || 'משהו השתבש, נסי שוב.'); return; }
        step = 2; $('#adm-step1').hidden = true; $('#adm-step2').hidden = false; $('#adm-pass').value = '';
        if (r.first) $('#adm-sent').textContent = 'זו כניסה ראשונה – הסיסמה שבחרת תישמר אחרי אישור הקוד. שלחנו קוד בן 6 ספרות למייל של המשתמש.';
        go.textContent = 'אישור'; $('#adm-code').focus();
      } catch (x) { undo(); err('אין חיבור לשרת. נסי שוב.'); }
    } else {
      const code = $('#adm-code').value.replace(/\D/g, '');
      if (code.length !== 6) { err('הקוד הוא 6 ספרות.'); return; }
      const undo = busy(go, 'מאמת…');
      try {
        const r = await post({ kind: 'admCode', code, user: $('#adm-user').value.trim(), device: navigator.userAgent.slice(0, 60) });
        undo();
        if (!r.ok) { err(ERR[r.error] || 'קוד שגוי.'); if (r.error === 'expired' || r.error === 'locked') { step = 1; $('#adm-step1').hidden = false; $('#adm-step2').hidden = true; go.textContent = 'כניסה'; } return; }
        store.set(KEY, r.token); adminButton();
        document.querySelector('#main').innerHTML = views.admin(); binders.admin();
      } catch (x) { undo(); err('אין חיבור לשרת. נסי שוב.'); }
    }
  });
};

adminButton();
