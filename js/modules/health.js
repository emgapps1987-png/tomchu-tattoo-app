import { $, $$, ageFrom, announce, binders, busy, busyScreen, esc, fmtDate, nowStamp, state, todayIso, validIsraeliId, validPhone, views } from './core.js';
import { CONFIG, CONSENTS, QUESTIONS } from '../content.js';
import { postJson, restoreForm, saveForm, setErr, signaturePad } from './forms.js';

views.health = () => {
  return `
<form class="screen" id="health-form" novalidate aria-labelledby="h" style="gap:16px">
  <div class="stack">
    <h1 id="h">הצהרת בריאות</h1>
    <p class="muted">כדי שהחוויה תהיה בטוחה – חשוב לענות בכנות. ממלאים פעם אחת לפני הקעקוע.</p>
    <div class="progress-meta"><span id="step-num"></span><span id="step-name"></span></div>
    <div class="progress" role="progressbar" aria-label="התקדמות בטופס" aria-valuemin="1" aria-valuemax="3" id="progress"><div id="progress-bar"></div></div>
  </div>

  <div class="stack-lg" data-step="1">
    <div class="field"><label for="h-name">שם מלא <span class="req" aria-hidden="true">*</span></label><input id="h-name" name="name" class="fld" autocomplete="name" required aria-describedby="h-name-err"><span class="err" id="h-name-err"></span></div>
    <div class="field"><label for="h-id">תעודת זהות (לא חובה)</label><input id="h-id" name="idnum" class="fld ltr" inputmode="numeric" maxlength="9" aria-describedby="h-id-err"><span class="err" id="h-id-err"></span></div>
    <div class="grid2">
      <div class="field"><label for="h-dob">תאריך לידה <span class="req" aria-hidden="true">*</span></label><input id="h-dob" name="dob" class="fld" type="date" required aria-describedby="h-dob-err"><span class="err" id="h-dob-err"></span></div>
      <div class="field"><label for="h-phone">טלפון <span class="req" aria-hidden="true">*</span></label><input id="h-phone" name="phone" class="fld ltr" type="tel" autocomplete="tel" required aria-describedby="h-phone-err"><span class="err" id="h-phone-err"></span></div>
    </div>
    <div class="field"><label for="h-address">כתובת מגורים <span class="req" aria-hidden="true">*</span></label><input id="h-address" name="address" class="fld" autocomplete="street-address" placeholder="רחוב, מספר ועיר" required aria-describedby="h-address-err"><span class="err" id="h-address-err"></span></div>
    <div class="field"><label for="h-email">אימייל (לא חובה)</label><input id="h-email" name="email" class="fld ltr" type="email" autocomplete="email"></div>
    <div class="grid2">
      <div class="field"><label for="h-date">תאריך הקעקוע</label><input id="h-date" name="tdate" class="fld" type="date"></div>
      <div class="field"><label for="h-area">אזור הקעקוע</label><input id="h-area" name="area" class="fld" placeholder="למשל: אמה"></div>
    </div>
    <div class="field"><label for="h-design">מה מקעקעים? <span class="req" aria-hidden="true">*</span></label><input id="h-design" name="design" class="fld" placeholder="למשל: פרח בקו עדין, 6 ס״מ, שחור" required aria-describedby="h-design-err"><span class="err" id="h-design-err"></span></div>
    <fieldset class="stack"><legend class="legend" style="margin-bottom:6px">איש קשר לחירום (לא חובה)</legend>
      <div class="grid2">
        <div class="field"><label for="h-ename" class="hint">שם</label><input id="h-ename" name="ename" class="fld" autocomplete="off"></div>
        <div class="field"><label for="h-ephone" class="hint">טלפון</label><input id="h-ephone" name="ephone" class="fld ltr" type="tel" autocomplete="off" aria-describedby="h-ephone-err"><span class="err" id="h-ephone-err"></span></div>
      </div>
    </fieldset>
    <p class="notice">בסטודיו נבקש לראות תעודה מזהה לאימות גיל – אין צורך למלא כאן את המספר.</p>
    <p class="notice" id="minor-note" hidden>מתחת לגיל 18 נדרשים פרטי הורה/אפוטרופוס וחתימתו – בשלב האחרון.</p>
  </div>

  <div class="stack-lg" data-step="2" hidden>
    ${QUESTIONS.map((q) => `
    <div class="q" id="fs-${q.id}" role="radiogroup" aria-labelledby="ql-${q.id}"><p class="legend" id="ql-${q.id}" style="margin:0">${esc(q.text)}</p>
      <div class="pills">
        <label class="pill"><input type="radio" name="${q.id}" value="לא"><span>לא</span></label>
        <label class="pill"><input type="radio" name="${q.id}" value="כן"><span>כן</span></label>
      </div>
      <p class="q-note q-${q.level}" id="qn-${q.id}" role="status" ${state.health[q.id] === 'כן' ? '' : 'hidden'}>${esc(q.note)}</p>
      <div class="field q-detail" id="qdw-${q.id}" ${state.health[q.id] === 'כן' ? '' : 'hidden'}><label for="qd-${q.id}">פירוט${q.level === 'stop' ? ' (לא חובה)' : ''}</label><textarea id="qd-${q.id}" name="d_${q.id}" class="fld" rows="2" aria-describedby="h-q-err"></textarea></div></div>`).join('')}
    <span class="err" id="h-q-err"></span>
  </div>

  <div class="stack-lg" data-step="3" hidden>
    <div class="stack-lg" id="parent-block" hidden>
      <p class="notice">ממלא/ת ההצהרה מתחת לגיל 18 – נדרשים פרטי הורה/אפוטרופוס, והחתימה למטה היא של ההורה.</p>
      <div class="field"><label for="h-pname">שם ההורה <span class="req" aria-hidden="true">*</span></label><input id="h-pname" name="pname" class="fld" aria-describedby="h-pname-err"><span class="err" id="h-pname-err"></span></div>
      <div class="grid2">
        <div class="field"><label for="h-pid">ת״ז ההורה <span class="req" aria-hidden="true">*</span></label><input id="h-pid" name="pid" class="fld ltr" inputmode="numeric" maxlength="9" aria-describedby="h-pid-err"><span class="err" id="h-pid-err"></span></div>
        <div class="field"><label for="h-pphone">טלפון ההורה <span class="req" aria-hidden="true">*</span></label><input id="h-pphone" name="pphone" class="fld ltr" type="tel" aria-describedby="h-pphone-err"><span class="err" id="h-pphone-err"></span></div>
      </div>
      ${CONSENTS.filter((c) => c.minorOnly).map((c) => `<label class="check"><input type="checkbox" name="${c.id}"><span>${esc(c.text)} <span class="req" aria-hidden="true">*</span></span></label>`).join('')}
    </div>
    ${CONSENTS.filter((c) => !c.minorOnly).map((c) => `<label class="check"><input type="checkbox" name="${c.id}" ${c.required ? 'required' : ''}><span>${esc(c.text)}${c.required ? ' <span class="req" aria-hidden="true">*</span>' : ''}</span></label>`).join('')}
    <span class="err" id="h-c-err"></span>
    <div class="field">
      <span class="legend" id="sig-label">חתימה <span class="req" aria-hidden="true">*</span></span>
      <div class="sig-wrap"><canvas id="sig" role="img" aria-labelledby="sig-label"></canvas><span class="sig-ph" id="sig-ph">חתמו כאן עם האצבע</span></div>
      <div class="row" style="justify-content:space-between;align-items:center"><span class="err" id="h-sig-err"></span><button type="button" class="link-btn" id="sig-clear">ניקוי חתימה</button></div>
    </div>
    <p class="hint">הפרטים נשלחים ישירות לתום ואינם נשמרים באפליקציה.</p>
  </div>

  <div class="form-actions">
    <button type="button" class="btn btn-outline" id="h-prev" hidden>חזרה</button>
    <button type="submit" class="btn btn-primary" id="h-next">המשך</button>
  </div>
</form>`;
};


// ---- הצהרת בריאות ----
const stepNames = ['', 'פרטים אישיים', 'שאלות בריאות', 'אישור וחתימה'];
binders.health = () => {
  const f = $('#health-form');
  const d = state.health;
  restoreForm(f, d);
  if (!d.tdate) f.elements.tdate.value = todayIso();
  f.elements.tdate._syncDate?.();
  f.addEventListener('input', () => { saveForm(f, d); updateMinor(); });
  f.addEventListener('change', (e) => {
    saveForm(f, d); updateMinor();
    const q = QUESTIONS.find((x) => x.id === e.target.name);
    if (q) { $(`#qn-${q.id}`).hidden = d[q.id] !== 'כן'; $(`#qdw-${q.id}`).hidden = d[q.id] !== 'כן'; }
  });
  const pad = signaturePad($('#sig'), $('#sig-ph'));
  $('#sig-clear').addEventListener('click', () => pad.clear());
  $('#h-prev').addEventListener('click', () => go(d.step - 1));

  function updateMinor() {
    const a = ageFrom(f.elements.dob.value);
    const minor = a !== null && a < 18;
    $('#minor-note').hidden = !minor; $('#parent-block').hidden = !minor;
    $('#sig-label').firstChild.textContent = minor ? 'חתימת ההורה ' : 'חתימה ';
    return minor;
  }
  function go(n) {
    d.step = Math.min(3, Math.max(1, n));
    $$('[data-step]', f).forEach((s) => { s.hidden = Number(s.dataset.step) !== d.step; });
    $('#step-num').textContent = `שלב ${d.step} מתוך 3`; $('#step-name').textContent = stepNames[d.step];
    $('#progress').setAttribute('aria-valuenow', d.step); $('#progress-bar').style.width = `${Math.round(d.step / 3 * 100)}%`;
    $('#h-prev').hidden = d.step === 1;
    $('#h-next').textContent = d.step === 3 ? 'סיום וחתימה' : 'המשך';
    if (d.step === 3) pad.resize();
    window.scrollTo(0, 0);
  }
  function validate(step) {
    const errs = [];
    if (step === 1) {
      errs.push(setErr(f, 'name', d.name?.trim().length >= 2 ? '' : 'נא למלא שם מלא'));
      errs.push(setErr(f, 'idnum', !d.idnum?.trim() || validIsraeliId(d.idnum) ? '' : 'מספר תעודת הזהות לא תקין'));
      const a = ageFrom(d.dob);
      errs.push(setErr(f, 'dob', a === null ? 'נא לבחור תאריך לידה' : (a < 14 || a > 110) ? 'נא לבדוק את תאריך הלידה' : ''));
      errs.push(setErr(f, 'phone', validPhone(d.phone) ? '' : 'נא למלא מספר טלפון תקין'));
      errs.push(setErr(f, 'address', d.address?.trim().length >= 4 ? '' : 'נא למלא כתובת מגורים'));
      errs.push(setErr(f, 'design', d.design?.trim().length >= 2 ? '' : 'ספרו בכמה מילים מה מקעקעים'));
      errs.push(setErr(f, 'ephone', !d.ephone?.trim() || validPhone(d.ephone) ? '' : 'מספר הטלפון לא תקין'));
    }
    if (step === 2) {
      let firstMissing = null;
      let noDetail = null;
      QUESTIONS.forEach((q) => {
        const ok = !!d[q.id]; const needs = d[q.id] === 'כן' && q.level !== 'stop' && !(d['d_' + q.id] || '').trim();
        $(`#fs-${q.id}`).classList.toggle('invalid', !ok || needs);
        if (!ok && !firstMissing) firstMissing = f.elements[q.id][0];
        if (needs && !noDetail) noDetail = f.elements['d_' + q.id];
      });
      let msg = '';
      if (firstMissing) msg = 'נא לענות על כל השאלות';
      else if (noDetail) { msg = 'סימנת "כן" – נא לפרט בתיבה שמתחת לשאלה'; firstMissing = noDetail; }
      $('#h-q-err').textContent = msg; errs.push(msg ? firstMissing : null);
    }
    if (step === 3) {
      if (updateMinor()) {
        errs.push(setErr(f, 'pname', d.pname?.trim().length >= 2 ? '' : 'נא למלא את שם ההורה'));
        errs.push(setErr(f, 'pid', validIsraeliId(d.pid) ? '' : 'מספר תעודת הזהות לא תקין'));
        errs.push(setErr(f, 'pphone', validPhone(d.pphone) ? '' : 'נא למלא מספר טלפון תקין'));
      }
      const minorNow = updateMinor();
      const missing = CONSENTS.filter((c) => c.required && (!c.minorOnly || minorNow) && !d[c.id]);
      $('#h-c-err').textContent = missing.length ? 'נא לאשר את כל סעיפי החובה' : '';
      errs.push(missing.length ? f.elements[missing[0].id] : null);
      $('#h-sig-err').textContent = pad.isEmpty() ? 'נא לחתום' : '';
      errs.push(pad.isEmpty() ? $('#sig') : null);
    }
    const first = errs.find(Boolean);
    if (first) { first.focus?.(); first.scrollIntoView?.({ block: 'center' }); announce('יש שדות שצריך לתקן'); return false; }
    return true;
  }
  f.addEventListener('submit', (e) => {
    e.preventDefault(); saveForm(f, d);
    if (!validate(d.step)) return;
    if (d.step < 3) { go(d.step + 1); f.querySelector(`[data-step="${d.step}"] input, [data-step="${d.step}"] textarea`)?.focus(); return; }
    finishHealth(pad.toDataURL());
  });
  updateMinor(); go(d.step || 1);
};

function finishHealth(signature) {
  const d = state.health; const age = ageFrom(d.dob); const minor = age < 18;
  const rec = {
    submittedAt: new Date().toISOString(), submittedAtText: nowStamp(),
    name: d.name.trim(), idnum: d.idnum, dob: d.dob, age, phone: d.phone, email: d.email || '',
    tattooDate: d.tdate || '', area: d.area || '',
    address: (d.address || '').trim(), design: (d.design || '').trim(),
    emergency: d.ename || d.ephone ? { name: (d.ename || '').trim(), phone: (d.ephone || '').trim() } : null,
    answers: QUESTIONS.map((q) => ({ id: q.id, q: q.text, a: d[q.id], detail: d[q.id] === 'כן' ? (d['d_' + q.id] || '').trim() : '' })),
    // פירוט לכל שאלה שסומנה "כן" – מאוחד לטקסט אחד בשביל ה־PDF והמייל לתום
    details: [...QUESTIONS.filter((q) => d[q.id] === 'כן' && (d['d_' + q.id] || '').trim()).map((q) => `• ${q.text.replace(/\?$/, '')}: ${(d['d_' + q.id] || '').trim()}`), (d.details || '').trim()].filter(Boolean).join('\n'),
    consents: CONSENTS.filter((c) => !c.minorOnly || minor).map((c) => ({ id: c.id, text: c.text, ok: !!d[c.id] })),
    minor, parent: minor ? { name: d.pname, id: d.pid, phone: d.pphone } : null,
    signature
  };
  // התרעות לתום: 'stop' = לא לקעקע עד בירור, 'check' = לבדיקה
  rec.flags = QUESTIONS.filter((q) => d[q.id] === 'כן').map((q) => ({ level: q.level, q: q.text, note: q.note }));
  if (minor) rec.flags.push({ level: 'check', q: `קטין/ה (גיל ${age})`, note: 'לוודא שההורה נוכח/ת בסטודיו ומציג/ה תעודה מזהה.' });
  rec.review = rec.flags.some((x) => x.level === 'stop') ? 'stop' : rec.flags.length ? 'check' : '';
  // שדות נוספים שהסקריפט מציג כמו שהם (כך שינויים בטופס לא דורשים עדכון סקריפט)
  rec.extraFields = [
    { label: 'כתובת מגורים', value: rec.address },
    { label: 'מה מקעקעים', value: rec.design },
    { label: 'איש קשר לחירום', value: rec.emergency ? [rec.emergency.name, rec.emergency.phone].filter(Boolean).join(' · ') : '' }
  ].filter((x) => x.value);
  state.lastHealth = rec;
  state.healthSent = false; state.healthFailed = false;
  const after = () => { state.health = { step: 1 }; state.sigData = null; location.hash = '#/done/health'; };
  if (CONFIG.healthEndpoint) {
    busy($('#h-next'), 'שולח…'); const off = busyScreen('שולחים את ההצהרה לתום…');
    sendHealth(rec).then(() => { off(); after(); });
  } else after();
}

// שליחת ההצהרה למייל של תום (דרך Google Apps Script בחשבון שלה)
function sendHealth(rec) {
  return postJson(CONFIG.healthEndpoint, { kind: 'health', ...rec })
    .then((r) => r.json().catch(() => ({ ok: true })))
    .then((j) => { if (j && j.ok === false) throw new Error(j.error || 'failed'); state.healthSent = true; state.healthFailed = false; })
    .catch(() => { state.healthSent = false; state.healthFailed = true; });
}

function healthSummary(r) {
  const yes = r.answers.filter((x) => x.a === 'כן');
  const groups = [
    [r.review === 'stop' ? '⛔ הצהרת בריאות – לא לקעקע עד בירור' : r.review === 'check' ? '⚠ הצהרת בריאות – לבדיקה' : 'הצהרת בריאות – Tomchu Tattoo'],
    [`שם: ${r.name}`, r.idnum && `ת״ז: ${r.idnum}`, `תאריך לידה: ${fmtDate(r.dob)} (גיל ${r.age})`, `טלפון: ${r.phone}`,
      r.email && `אימייל: ${r.email}`, r.tattooDate && `תאריך הקעקוע: ${fmtDate(r.tattooDate)}`, r.area && `אזור: ${r.area}`,
      ...(r.extraFields || []).map((x) => `${x.label}: ${x.value}`)],
    [yes.length ? 'שאלות שסומנו "כן":\n' + yes.map((x) => `• ${x.q}`).join('\n') : 'כל התשובות לשאלות הבריאות: "לא"',
      r.details && `פירוט: ${r.details}`],
    [r.minor && `הורה/אפוטרופוס: ${r.parent.name}, ת״ז ${r.parent.id}, טלפון ${r.parent.phone}`,
      `אישור פרסום תמונות: ${r.consents.find((c) => c.id === 'c4')?.ok ? 'כן' : 'לא'}`,
      `אושרו כל סעיפי ההצהרה ונחתם דיגיטלית באפליקציה ב־${r.submittedAtText}`]
  ];
  return groups.map((g) => g.filter(Boolean).join('\n')).join('\n\n');
}

function printHealth(r) {
  if (!r) return;
  $('#print-area').innerHTML = `
    <h1>הצהרת בריאות – Tomchu Tattoo</h1>
    <p>${esc(CONFIG.address)} · ${esc(CONFIG.phoneDisplay)}</p>
    <h2>פרטים אישיים</h2>
    <table><tr><td>שם מלא</td><td>${esc(r.name)}</td><td>ת״ז</td><td>${esc(r.idnum)}</td></tr>
      <tr><td>תאריך לידה</td><td>${fmtDate(r.dob)} (גיל ${r.age})</td><td>טלפון</td><td>${esc(r.phone)}</td></tr>
      <tr><td>תאריך הקעקוע</td><td>${fmtDate(r.tattooDate)}</td><td>אזור</td><td>${esc(r.area)}</td></tr>
      ${(r.extraFields || []).map((x) => `<tr><td>${esc(x.label)}</td><td colspan="3">${esc(x.value)}</td></tr>`).join('')}</table>
    <h2>שאלות בריאות</h2>
    <table>${r.answers.map((x) => `<tr><td>${esc(x.q)}${x.detail ? `<br><strong>פירוט:</strong> ${esc(x.detail)}` : ''}</td><td style="width:50pt;text-align:center">${esc(x.a)}</td></tr>`).join('')}</table>
    ${r.details ? `<p><strong>פירוט:</strong> ${esc(r.details).replace(/\n/g, '<br>')}</p>` : ''}
    <h2>הצהרות</h2>
    <table>${r.consents.map((c) => `<tr><td>${esc(c.text)}</td><td style="width:50pt;text-align:center">${c.ok ? '✔' : '—'}</td></tr>`).join('')}</table>
    ${r.minor ? `<h2>הורה / אפוטרופוס</h2><p>${esc(r.parent.name)} · ת״ז ${esc(r.parent.id)} · ${esc(r.parent.phone)}</p>` : ''}
    <h2>${r.minor ? 'חתימת ההורה' : 'חתימה'}</h2>
    <img class="sig" src="${r.signature}" alt="חתימה">
    <p>נחתם דיגיטלית באפליקציה ב־${esc(r.submittedAtText)}</p>`;
  window.print();
}

// ---------------------------------------------------------------------
// טפסים – עזרים

export { healthSummary, printHealth, sendHealth };
