import { CONFIG } from '../content.js';

// ---------------------------------------------------------------------
// עזרים
// ---------------------------------------------------------------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* פרטי/חסום – לא נורא */ } }
};
// באפליקציית אנדרואיד (Capacitor) קישורים חיצוניים נפתחים באפליקציה המתאימה (וואטסאפ, Waze, דפדפן)
const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
// לוגו מסתובב כסימן טעינה
const spinner = (size = 22) => `<span class="tt-loader" style="--s:${size}px" aria-hidden="true"><img src="assets/img/logo-dark.png" alt=""></span>`;
// כפתור במצב "עובד": לוגו מסתובב + טקסט. מחזיר פונקציה שמחזירה את הכפתור למצבו
function busy(btn, text) {
  if (!btn) return () => {};
  const html = btn.innerHTML; btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = `${spinner(22)}<span>${text}</span>`;
  return () => { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = html; };
}
// מסך המתנה מלא (לפעולות ארוכות כמו שליחת הצהרה)
function busyScreen(text) {
  let o = $('#tt-busy');
  if (!o) { o = document.createElement('div'); o.id = 'tt-busy'; o.setAttribute('role', 'status'); o.setAttribute('aria-live', 'polite'); document.body.appendChild(o); }
  o.innerHTML = `${spinner(96)}<p>${text}</p>`;
  return () => o.remove();
}
const openExternal = (url) => { if (isNative) location.href = url; else window.open(url, '_blank', 'noopener'); };
if (isNative) {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]'); if (!a) return;
    const href = a.getAttribute('href');
    if (/^(https?:|tel:|mailto:)/.test(href)) { e.preventDefault(); location.href = href; }
  });
}
// בטלפון: מעבר ישיר לוואטסאפ באותו חלון (לא נחסם כמו חלון קופץ אחרי שליחה); במחשב: לשונית חדשה
const goWa = (url) => { if (isNative || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) location.href = url; else window.open(url, '_blank', 'noopener'); };
const waLink = (text) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
const fmtDate = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const nowStamp = () => new Date().toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });
const todayIso = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const ageFrom = (iso) => {
  if (!iso) return null; const b = new Date(iso); if (isNaN(b)) return null;
  const t = new Date(); let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
  return a;
};
const validIsraeliId = (v) => {
  const id = String(v || '').replace(/\D/g, '');
  if (id.length < 5 || id.length > 9) return false;
  const p = id.padStart(9, '0'); let sum = 0;
  for (let i = 0; i < 9; i++) { let d = Number(p[i]) * ((i % 2) + 1); sum += d > 9 ? d - 9 : d; }
  return sum % 10 === 0;
};
// מספרים מומצאים (0501234567, 0500000000, 0555555555…) נדחים – הגנה מפני "בדיקות" של המערכת
const fakePhone = (v) => { const d = String(v || '').replace(/\D/g, '').replace(/^972/, '0'); const t = d.slice(3); return /(\d)\1{5,}/.test(d) || /1234567|2345678|3456789|9876543|0123456/.test(d) || /^(\d)\1*$/.test(t); };
const validPhone = (v) => /^(?:0|\+?972-?)5\d-?\d{3}-?\d{4}$|^0\d{1,2}-?\d{7}$/.test(String(v || '').replace(/\s/g, '')) && !fakePhone(v);
// טביעה קטנה לכל שליחה: זמן מילוי ומלכודת רובוטים (השרת דוחה שליחה "מהירה מדי" או עם המלכודת מלאה)
const FORM_T0 = Date.now();
const announce = (msg) => { const l = $('#live'); l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 50); };
// צבעי היונק (רמה 2)
const FEATHER = [
  { c: '#D41A5E', soft: '#3A1527', light: '#FFB3CE' },
  { c: '#5B4BC4', soft: '#221F45', light: '#C9C2FF' },
  { c: '#1D93B5', soft: '#0E2C38', light: '#9EDDF0' },
  { c: '#22A55B', soft: '#10301F', light: '#9FE8BE' }
];
const icon = {
  back: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  fwd: '<svg class="flip-ltr" aria-hidden="true" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  chev: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  pen: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 20l1.5-4.5L16 5a2.1 2.1 0 013 3L8.5 18.5z"/></svg>',
  heart: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 11c0 5.6-7 10-7 10z"/><path d="M9.5 12h5M12 9.5v5"/></svg>',
  warn: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.01"/></svg>',
  check: '<svg aria-hidden="true" viewBox="0 0 24 24" style="width:40px;height:40px"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
};

// ---------------------------------------------------------------------
// מצב (בזיכרון בלבד – שום מידע אישי לא נשמר בדפדפן)
// ---------------------------------------------------------------------
const state = {
  galf: 'all',
  contact: {},           // טיוטת פנייה
  health: { step: 1 },   // טיוטת הצהרה
  sigData: null,         // חתימה (dataURL)
  lastContactText: '',
  lastHealth: null
};

// ---------------------------------------------------------------------
// מסכים
// ---------------------------------------------------------------------
const views = {};


// ---------------------------------------------------------------------
// התנהגות לכל מסך
// ---------------------------------------------------------------------
const binders = {};

export { $, $$, FEATHER, FORM_T0, ageFrom, announce, binders, busy, busyScreen, esc, fmtDate, goWa, icon, isNative, nowStamp, openExternal, spinner, state, store, todayIso, validIsraeliId, validPhone, views, waLink };
