import { $, announce, binders, busy, busyScreen, esc, openExternal, state, validPhone, views, waLink } from './core.js';
import { dreidelPrize } from './dreidel.js';
import { alertErr, postJson, restoreForm, saveForm, setErr } from './forms.js';
import { CONFIG } from '../content.js';

views.contact = () => `
<form class="screen" id="contact-form" novalidate aria-labelledby="h" style="gap:16px">
  <div class="stack" style="gap:4px"><h1 id="h">פנייה לתום</h1><p class="muted">ספרו לי על הרעיון – אחזור אליכם בוואטסאפ.</p></div>
  ${dreidelPrize() ? `<div class="dr-chip">🎁 <span>סביבון חנוכה: ${esc(dreidelPrize())}<br><small class="muted">ההטבה תצורף לפנייה · בתוקף עד 31.12</small></span></div>` : ''}
  <div class="field"><label for="c-name">שם מלא <span class="req" aria-hidden="true">*</span></label>
    <input id="c-name" name="name" class="fld" type="text" autocomplete="name" required aria-describedby="c-name-err"><span class="err" id="c-name-err"></span></div>
  <div class="field"><label for="c-phone">טלפון <span class="req" aria-hidden="true">*</span></label>
    <input id="c-phone" name="phone" class="fld ltr" type="tel" inputmode="tel" autocomplete="tel" placeholder="050-0000000" required aria-describedby="c-phone-err"><span class="err" id="c-phone-err"></span></div>
  <fieldset class="stack"><legend class="legend" style="margin-bottom:8px">על מה הפנייה?</legend>
    <div class="pills">
      ${['קעקוע ראשון', 'קעקוע חדש', 'קאבר / צלקת', 'שאלה כללית'].map((t, i) => `<label class="pill"><input type="radio" name="type" value="${t}" ${i === 0 ? 'checked' : ''}><span>${t}</span></label>`).join('')}
    </div>
  </fieldset>
  <div class="field"><label for="c-idea">הרעיון שלכם <span class="req" aria-hidden="true">*</span></label>
    <textarea id="c-idea" name="idea" class="fld" rows="4" placeholder="מה תרצו לקעקע, ומה הסיפור מאחוריו?" required aria-describedby="c-idea-err"></textarea><span class="err" id="c-idea-err"></span></div>
  <div class="grid2">
    <div class="field"><label for="c-place">מיקום בגוף</label><input id="c-place" name="place" class="fld" type="text" placeholder="למשל: אמה"></div>
    <div class="field"><label for="c-size">גודל משוער</label>
      <select id="c-size" name="size" class="fld">${['קטן (עד 5 ס״מ)', 'בינוני (5–15 ס״מ)', 'גדול (15+ ס״מ)', 'עוד לא יודע/ת'].map((o, i) => `<option value="${o}"${i === 3 ? ' selected' : ''}>${o}</option>`).join('')}</select></div>
  </div>
  <div class="field"><label for="c-when">מתי נוח לכם?</label>
    <select id="c-when" name="when" class="fld">${['גמיש/ה', 'בוקר', 'צהריים', 'ערב'].map((o) => `<option value="${o}">${o}</option>`).join('')}</select></div>
  <div class="field"><label for="c-file">תמונות השראה (לא חובה)</label>
    <input id="c-file" name="files" class="fld" type="file" accept="image/*" multiple aria-describedby="c-file-hint">
    <span class="hint" id="c-file-hint">בטלפון התמונות יצורפו להודעה. אם לא – אפשר לשלוח אותן בהמשך השיחה בוואטסאפ.</span></div>
  <button type="submit" class="btn btn-primary">שליחת הפנייה בוואטסאפ</button>
  <p class="hint" style="text-align:center">הפרטים נשלחים ישירות לתום ולא נשמרים באפליקציה.</p>
</form>`;


// ---- טופס פנייה ----
binders.contact = () => {
  const f = $('#contact-form');
  restoreForm(f, state.contact);
  f.addEventListener('input', () => saveForm(f, state.contact));
  f.addEventListener('change', () => saveForm(f, state.contact));
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = state.contact; saveForm(f, v);
    const errs = [];
    errs.push(setErr(f, 'name', v.name?.trim().length >= 2 ? '' : 'נא למלא שם מלא'));
    errs.push(setErr(f, 'phone', validPhone(v.phone) ? '' : 'נא למלא מספר טלפון תקין'));
    errs.push(setErr(f, 'idea', v.idea?.trim() ? '' : 'ספרו לי בכמה מילים על הרעיון'));
    const first = errs.find(Boolean); if (first) { first.focus(); announce('יש שדות שצריך לתקן'); return; }

    const text = [
      'היי תום, פנייה חדשה מהאפליקציה',
      `שם: ${v.name.trim()}`, `טלפון: ${v.phone.trim()}`, `סוג פנייה: ${v.type}`,
      `הרעיון: ${v.idea.trim()}`,
      v.place ? `מיקום בגוף: ${v.place}` : '', `גודל משוער: ${v.size}`, `מתי נוח: ${v.when}`,
      dreidelPrize() ? `🎁 זכיתי בסביבון חנוכה: ${dreidelPrize()}` : ''
    ].filter(Boolean).join('\n');
    state.lastContactText = text;
    const files = Array.from(f.elements.files.files || []);

    if (CONFIG.contactEndpoint) {
      postJson(CONFIG.contactEndpoint, { kind: 'contact', ...v, files: undefined, sentAt: new Date().toISOString() })
        .then(() => { state.contact = {}; location.hash = '#/done/contact'; })
        .catch(() => alertErr(f, 'השליחה נכשלה. נסו שוב או שלחו בוואטסאפ.'));
      return;
    }
    if (files.length) {
      // התמונות נשלחות לתום במייל, והוואטסאפ נפתח ישר בשיחה איתה (בלי חלון "שיתוף" של הטלפון)
      const btn = $('button[type=submit]', f); const undo = busy(btn, 'שולח…'); const off = busyScreen('שולחים את התמונות לתום…');
      const ref = photoRef();
      const imgs = []; for (const file of files.slice(0, 4)) { try { imgs.push(await shrinkImage(file)); } catch (e) {} }
      const ok = await sendPhotosToTom(imgs, { what: 'contact', ref, name: v.name.trim(), phone: v.phone.trim() });
      undo(); off();
      state.lastContactText = text + (ok ? `\n(שלחתי ${imgs.length > 1 ? imgs.length + ' תמונות השראה' : 'תמונת השראה'} דרך האפליקציה – מספר #${ref})` : '\n(אשלח תמונות השראה כאן בצ׳אט)');
      openExternal(waLink(state.lastContactText));
      state.contact = {}; location.hash = '#/done/contact';
      return;
    }
    openExternal(waLink(text));
    state.contact = {};
    location.hash = '#/done/contact';
  });
};

// ---- תמונות לתום: מקטינים בטלפון, שולחים לשרת (מייל לתום), ופותחים וואטסאפ ישר אליה ----
const photoRef = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
async function shrinkImage(src, max = 1280, q = 0.78) {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  } finally { if (typeof src !== 'string') URL.revokeObjectURL(url); }
}
async function sendPhotosToTom(images, meta) {
  if (!CONFIG.healthEndpoint || !images.length) return false;
  let list = images.slice(0, 4);
  // לא לעבור את מגבלת הגודל של השרת
  while (list.reduce((n, x) => n + x.length, 0) > 1300000 && list.length > 1) list = list.slice(0, -1);
  try { const j = await postJson(CONFIG.healthEndpoint, { kind: 'photos', images: list, ...meta }).then((r) => r.json()); return !!(j && j.ok); } catch (e) { return false; }
}

export { photoRef, sendPhotosToTom, shrinkImage };
