import { CONFIG } from '../content.js';
import { $, binders, esc, goWa, isNative, views } from './core.js';
import { tr } from '../i18n.js';

// Tomchu Art: ציורים של תום למכירה + הזמנת ציור אישי בוואטסאפ
// כדי להוסיף ציור: { title, info, price, note, src } (src = נתיב תמונה בתיקיית assets/img/art)
const ART = [
  { title: "WOW", info: '50×70 ס״מ · אקריליק על קנבס', price: "1,200 ₪", src: 'assets/img/art/art-001-1200.webp' },
  { title: "פנדה-מוניום", info: '50×70 ס״מ · אקריליק על קנבס', price: "1,200 ₪", src: 'assets/img/art/art-002-1200.webp' },
  { title: "Bubble Gum", info: '60×80 ס״מ · אקריליק על קנבס', price: "1,500 ₪ כולל מסגרת", src: 'assets/img/art/art-003-1200.webp' },
  { title: "פרחים בשיער", info: '70×50 ס״מ · אקריליק על קנבס', price: "1,200 ₪", src: 'assets/img/art/art-004-1200.webp' },
  { title: "כבשה שחורה #1: צחוק", info: '30×40 ס״מ · אקריליק על קנבס', price: "500 ₪", src: 'assets/img/art/art-005-1200.webp' },
  { title: "כבשה שחורה #2: נמרה", info: '30×40 ס״מ · אקריליק על קנבס', price: "500 ₪", src: 'assets/img/art/art-006-1200.webp' },
  { title: "כבשה שחורה #3: ורוד", info: '30×40 ס״מ · אקריליק על קנבס', price: "500 ₪", src: 'assets/img/art/art-007-1200.webp' },
  { title: "דוקרני ומתוק", info: '50×70 ס״מ · אקריליק על קנבס', price: "1,200 ₪", src: 'assets/img/art/art-008-1200.webp' },
  { title: "Shine", info: '37×82 ס״מ · אקריליק על קנבס', price: "1,000 ₪", src: 'assets/img/art/art-009-1200.webp' },
];

const PALETTE = '<svg viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M16 4a12 12 0 1 0 0 24c1.6 0 2-1.4 1.2-2.6-.8-1.2 0-2.4 1.4-2.4H22a6 6 0 0 0 6-6C28 9.4 22.6 4 16 4z"/><circle cx="10" cy="14" r="1.6"/><circle cx="14" cy="9.5" r="1.6"/><circle cx="20" cy="9.5" r="1.6"/></svg>';

export const artBanner = () => `<a class="art-banner" href="#/art"><span class="art-ink" aria-hidden="true"></span><img class="art-lg" src="assets/img/art/art-logo-160.webp?v=3" alt=""><span class="art-tx"><small class="art-new">חדש</small><b><span dir="ltr">Tomchu Art</span><br>ציורים של תום</b><span>ציורים למכירה וציור אישי בהזמנה</span></span><span aria-hidden="true">←</span></a>`;

const askLink = (a) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(`היי תום, אשמח לפרטים על הציור "TOMCHU ${a.title}" (${a.info}, ${a.price}).`)}`;

views.art = () => `
<section class="screen" aria-labelledby="h">
  <div class="stack" style="gap:6px"><h1 id="h"><span dir="ltr">Tomchu Art</span><br><span class="art-grad">ציורים של תום</span></h1>
  <p class="muted">ציורים מקוריים שתום מציירת ביד. אפשר לקנות ציור קיים, או להזמין ציור שנוצר רק בשבילכם.</p></div>

  <div class="stack" style="gap:10px"><h2>ציורים למכירה</h2>
  ${ART.length ? `<div class="art-grid">${ART.map((a) => `<div class="art-item"><button type="button" class="art-zoom" data-src="${esc(a.src)}"><img src="${esc(a.src)}" alt="${esc(a.title)}" loading="lazy"></button><div class="b"><span class="art-brand" dir="ltr">TOMCHU</span><b dir="auto" style="text-align:right">${esc(a.title)}</b><span class="muted">${esc(a.info || '')}</span><span class="art-price">${esc(a.price || '')}</span>${a.note ? `<span class="art-note">${esc(a.note)}</span>` : ''}<a class="btn btn-tint" href="${askLink(a)}">לרכישה בוואטסאפ</a></div></div>`).join('')}</div>`
    : `<div class="art-empty"><b>הציורים עולים בקרוב</b><span class="muted">בינתיים אפשר לשאול את תום אילו ציורים זמינים.</span><a class="btn btn-tint" href="https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent('היי תום, אשמח לראות אילו ציורים זמינים למכירה.')}">לשאול בוואטסאפ</a></div>`}
  </div>

  <form class="card stack" id="art-form" style="gap:12px" aria-labelledby="art-h">
    <h2 id="art-h">הזמנת ציור אישי</h2>
    <p class="muted">מצרפים תמונה, כותבים מה רוצים, והכול נשלח לתום בוואטסאפ.</p>
    <label class="art-drop"><input type="file" id="art-file" accept="image/*"><span id="art-drop-t"><b>העלאת תמונה</b><br>תמונת השראה, אדם, חיה או מקום</span></label>
    <div class="field"><label for="art-idea">מה הרעיון?</label><textarea class="fld" id="art-idea" rows="3" placeholder="למשל: הכלב שלנו בצבעי מים, מתנה ליום הולדת"></textarea></div>
    <div class="field"><label for="art-name">שם</label><input class="fld" id="art-name" autocomplete="given-name"></div>
    <div class="field"><label for="art-size">גודל משוער</label><select class="fld" id="art-size"><option value="">עוד לא יודע/ת</option><option>קטן (A4)</option><option>בינוני (A3)</option><option>גדול (מעל A3)</option></select></div>
    <button class="btn btn-primary" type="submit">שליחה לתום בוואטסאפ</button>
    <p class="muted" style="font-size:.85rem">התמונה מצורפת להודעה. אם לא, אפשר לשלוח אותה בהמשך השיחה בוואטסאפ.</p>
  </form>

  <div class="stack" style="gap:8px"><h2>איך זה עובד</h2>
  <ol class="art-steps"><li>שולחים לתום רעיון ותמונה</li><li>סוגרים יחד גודל, סגנון, מחיר וזמן</li><li>תום מציירת ושולחת עדכונים בדרך</li><li>איסוף מהסטודיו באלפי מנשה או משלוח</li></ol></div>
</section>`;

async function shareFile(file, text) {
  const P = window.Capacitor && window.Capacitor.Plugins;
  if (isNative && P && P.Filesystem && P.Share) {
    try {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(file); });
      const name = 'tomchu-art-' + Date.now() + '.' + ((file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg'));
      const f = await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
      await P.Share.share({ files: [f.uri], text, dialogTitle: tr('שליחה לתום') });
      return true;
    } catch (e) { return /cancel/i.test(String(e && e.message)); }
  }
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return true; } } catch (e) { return e && e.name === 'AbortError'; }
  return false;
}

binders.art = () => {
  document.querySelectorAll('.art-zoom').forEach((b) => b.addEventListener('click', () => window.open(b.dataset.src, '_blank')));
  let file = null;
  const inp = $('#art-file'), t = $('#art-drop-t');
  inp.addEventListener('change', () => { file = inp.files[0] || null; if (file) t.innerHTML = `<img src="${URL.createObjectURL(file)}" alt="${tr('התמונה שבחרת')}"><br>${tr('אפשר להחליף בלחיצה')}`; });
  $('#art-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = (id) => $(id).value.trim();
    const msg = 'היי תום, אשמח להזמין ציור אישי (Tomchu Art).' + (v('#art-name') ? `\nשם: ${v('#art-name')}` : '') + (v('#art-idea') ? `\nהרעיון: ${v('#art-idea')}` : '') + (v('#art-size') ? `\nגודל: ${v('#art-size')}` : '');
    if (file && await shareFile(file, msg + '\nצירפתי תמונה.')) return;
    goWa(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg + (file ? '\n(את התמונה אצרף כאן)' : ''))}`);
  });
};
