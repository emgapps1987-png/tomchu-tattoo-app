import { $, binders, busy, esc, openExternal, store, views } from './core.js';
import { CONFIG } from '../content.js';

// אזור ניהול לתום: שם משתמש + סיסמה, ואז קוד חד־פעמי במייל של הסטודיו.
// אחרי האישור הטלפון שומר "מפתח מכשיר" (לא את הסיסמה), והכניסה הבאה ישירה.
// כל הבדיקות נעשות בשרת – באפליקציה אין שום סוד.
const KEY = 'tt-adm';
const token = () => store.get(KEY) || '';
const post = (data) => fetch(CONFIG.healthEndpoint, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'text/plain;charset=utf-8' } }).then((r) => r.json());
const panelUrl = () => `${CONFIG.healthEndpoint}?admin=${encodeURIComponent(token())}&inapp=1`;
const ERR = { bad: 'פרטים שגויים.', locked: 'יותר מדי ניסיונות. הכניסה נעולה ל־15 דקות.', expired: 'הקוד פג תוקף. צריך להתחיל מחדש.', short: 'הסיסמה צריכה להיות לפחות 8 תווים.' };

function adminButton() {
  const bar = $('.top-actions'); if (!bar) return;
  let b = $('#adm-btn');
  if (!token()) { b?.remove(); return; }
  if (b) return;
  bar.insertAdjacentHTML('afterbegin', `<a class="icon-btn" id="adm-btn" href="#/admin" aria-label="אזור ניהול"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></a>`);
}

views.admin = () => token() ? `
<section class="screen adm" aria-labelledby="adm-h">
  <div class="adm-top"><h1 id="adm-h">אזור <span class="art-grad">ניהול</span></h1><button type="button" class="btn btn-tint adm-out" id="adm-out">יציאה</button></div>
  <iframe class="adm-frame" id="adm-frame" title="אזור ניהול" src="${esc(panelUrl())}"></iframe>
  <p class="muted adm-alt">לא נטען? <button type="button" class="linkish" id="adm-ext">לפתוח בדפדפן</button></p>
</section>` : `
<section class="screen adm" aria-labelledby="adm-h">
  <div class="adm-head"><img src="assets/img/logo-dark.png" alt="" width="88" height="97"><h1 id="adm-h">אזור <span class="art-grad">ניהול</span></h1><p class="muted">כניסה לתום בלבד</p></div>
  <form class="stack adm-card" id="adm-f" novalidate>
    <div id="adm-step1">
      <div class="field"><label for="adm-user">שם משתמש</label><input class="fld ltr" id="adm-user" autocomplete="username" autocapitalize="off" dir="ltr" required></div>
      <div class="field"><label for="adm-pass">סיסמה</label><input class="fld ltr" id="adm-pass" type="password" autocomplete="current-password" dir="ltr" required></div>
    </div>
    <div id="adm-step2" hidden>
      <p id="adm-sent">שלחנו קוד בן 6 ספרות למייל של הסטודיו.</p>
      <div class="field"><label for="adm-code">הקוד מהמייל</label><input class="fld ltr" id="adm-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr"></div>
    </div>
    <p class="adm-err" id="adm-err" role="alert"></p>
    <button class="btn btn-primary" type="submit" id="adm-go">כניסה</button>
    <p class="muted adm-note">אחרי 5 ניסיונות שגויים הכניסה ננעלת ל־15 דקות.</p>
  </form>
</section>`;

binders.admin = () => {
  adminButton();
  if (token()) {
    $('#adm-ext')?.addEventListener('click', () => openExternal(panelUrl().replace('&inapp=1', '')));
    $('#adm-out')?.addEventListener('click', () => { const t = token(); post({ kind: 'admLogout', token: t }).catch(() => {}); try { localStorage.removeItem(KEY); } catch (e) {} adminButton(); location.hash = '#/about'; });
    // בדיקה שהמפתח עדיין בתוקף (פג / בוטל → חזרה למסך הכניסה)
    fetch(`${CONFIG.healthEndpoint}?action=admok&t=${encodeURIComponent(token())}`).then((r) => r.json()).then((r) => {
      if (r && r.ok === false) { try { localStorage.removeItem(KEY); } catch (e) {} adminButton(); views.admin && (document.querySelector('#main').innerHTML = views.admin(), binders.admin()); }
    }).catch(() => {});
    return;
  }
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
        if (r.first) $('#adm-sent').textContent = 'זו כניסה ראשונה – הסיסמה שבחרת תישמר אחרי אישור הקוד. שלחנו קוד בן 6 ספרות למייל של הסטודיו.';
        go.textContent = 'אישור'; $('#adm-code').focus();
      } catch (x) { undo(); err('אין חיבור לשרת. נסי שוב.'); }
    } else {
      const code = $('#adm-code').value.replace(/\D/g, '');
      if (code.length !== 6) { err('הקוד הוא 6 ספרות.'); return; }
      const undo = busy(go, 'מאמת…');
      try {
        const r = await post({ kind: 'admCode', code, device: navigator.userAgent.slice(0, 60) });
        undo();
        if (!r.ok) { err(ERR[r.error] || 'קוד שגוי.'); if (r.error === 'expired' || r.error === 'locked') { step = 1; $('#adm-step1').hidden = false; $('#adm-step2').hidden = true; go.textContent = 'כניסה'; } return; }
        store.set(KEY, r.token); adminButton();
        document.querySelector('#main').innerHTML = views.admin(); binders.admin();
      } catch (x) { undo(); err('אין חיבור לשרת. נסי שוב.'); }
    }
  });
};

adminButton();
