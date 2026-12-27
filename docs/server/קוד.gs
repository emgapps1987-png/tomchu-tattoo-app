/**
 * Tomchu Tattoo – קבלת הצהרות בריאות מהאפליקציה
 *
 * מה הסקריפט עושה בכל הצהרה שנשלחת:
 *  1. שולח מייל ל־TomchuTattoo@gmail.com עם כל הפרטים + קובץ PDF חתום
 *  2. שומר את ה־PDF בתיקייה "Tomchu – הצהרות בריאות" בדרייב
 *  3. מוסיף שורה לגיליון "Tomchu – הצהרות בריאות" (נוצר אוטומטית)
 *
 * ובנוסף – מבצע החודש:
 *  - האפליקציה שואלת ?action=promo ומקבלת את המבצע הפעיל (או כלום)
 *  - תום מעדכנת את המבצע בדף ניהול פרטי (קישור עם מפתח סודי שנשלח אליה במייל)
 *
 * מבנה הקבצים בפרויקט:
 *  קוד.gs – הגדרות, אבטחה, doPost/doGet (נקודות הכניסה) ועזרים משותפים
 *  declarations.gs, gift.gs, promo.gs, admin-page.gs, sketch.gs, photos.gs,
 *  care-calendar.gs, dreidel.gs, monthly-report.gs – כל נושא בקובץ משלו
 *
 * הכל נשאר בחשבון הגוגל של תום. הוראות התקנה: docs/google-apps-script.md
 */

var SCRIPT_VERSION = 46; // 46: קישורי שובר דרך האתר (נפתחים באפליקציה) · 45: קישור הקונה במייל פותח שליחה · 44: קוד כניסה עובד גם מגרסאות ישנות למשתמש נוסף · 43: תאימות לגרסאות ישנות בכניסת ניהול · 42: משתמש ניהול נוסף עם מייל משלו · 41: מימוש חלקי של שובר ויתרה · 40: קנייה גם מגרסאות אפליקציה ישנות בלי שדה מייל, והמכסה לטלפון סופרת רק הזמנות תקינות · 39: מייל חובה בשובר + אישור הזמנה · 38: מייל אישור לקונה השובר · 37: ביטול סימון "מומש" בשובר · 36: חיזוק אבטחה – מכסת מיילים, סגירת קישור הניהול הישן, כותרות גיליון קבועות, קודי שובר ארוכים · 35: קוד הכניסה במייל מאקראיות חזקה · 34: אזור ניהול מלא בתוך האפליקציה · 33: כניסת מנהלת מהאפליקציה (סיסמה + קוד במייל)
// 31: הגנה מפני שליחות מזויפות (טלפון מומצא, מכסה לטלפון, מלכודת רובוטים)
// 30: סביבון חנוכה (action=dreidel) · 29: שוברים – אישור בדף הניהול במקום מייל · 28: שוברי מתנה · 2: שדות נוספים · 3: התרעות חריגים · 4: מבצע החודש · 5: התראות OneSignal · 6: תרגום לרעיונות מפינטרסט · 7: חיזוק אבטחה · 8: עזרה בכתיבה עם Gemini · 9: כתיבה ישירה עם Gemini API · 10: בחירת מודל אוטומטית · 11: Gemini מהיר · 12: flash-lite · 13: ניסיונות חוזרים · 14: רעיון מקורי (סקיצה ב־AI)
var EMAIL_TO = 'TomchuTattoo@gmail.com';
var WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbx8Fdjy-R1BFsbZRwoc3WbTqR8FzpORe76ot9fpKa5OLgF-ReHm8WbvalKR26HcqtckBw/exec';
var FOLDER_NAME = 'Tomchu – הצהרות בריאות';
var SHEET_NAME = 'Tomchu – הצהרות בריאות';

// הגבלות אבטחה
var MAX_BODY = 1500000;     // גודל מקסימלי של הצהרה (כולל חתימה) – בערך 1.5MB
var MAX_PER_HOUR = 30;      // מקסימום הצהרות בשעה, נגד הצפה
var SIG_RE = /^data:image\/png;base64,[A-Za-z0-9+\/]+={0,2}$/;

// ערך שמתחיל ב־= + - @ ייכנס לגיליון כטקסט ולא כנוסחה
function cell_(v) {
  if (v == null) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  var s = String(v).slice(0, 2000);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function rateOk_() {
  var cache = CacheService.getScriptCache();
  var k = 'posts-' + Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyyMMddHH');
  var n = Number(cache.get(k) || 0) + 1;
  cache.put(k, String(n), 3700);
  return n <= MAX_PER_HOUR;
}

// --- הגנה מפני שליחות מזויפות ("בדיקות" של המערכת) ---
// מספר מומצא: ספרות חוזרות, רצף 1234567, או לא נייד/קווי ישראלי
function fakePhone_(v) {
  var d = String(v || '').replace(/\D/g, '').replace(/^972/, '0');
  if (!/^05\d{8}$/.test(d) && !/^0[2-9]\d{7}$/.test(d)) return true;
  return /(\d)\1{5,}/.test(d) || /1234567|2345678|3456789|9876543|0123456/.test(d) || /^(\d)\1*$/.test(d.slice(3));
}
// עד 3 שליחות לאותו טלפון ביממה (לכל סוג)
function phoneQuotaOk_(kind, v) {
  var d = String(v || '').replace(/\D/g, '').replace(/^972/, '0'); if (!d) return true;
  var c = CacheService.getScriptCache(), k = 'q-' + kind + '-' + d, n = Number(c.get(k) || 0);
  if (n >= 3) return false;               // ניסיון חסום לא מאריך את החסימה
  c.put(k, String(n + 1), 21600); return true;
}
// --- מכסת מיילים ---
// לגוגל יש תקרת מיילים יומית. מיילים פחות דחופים (סקיצות, דיווחים, תמונות, התרעות) מוגבלים,
// ותמיד נשארת רזרבה להצהרות בריאות ולקוד הכניסה.
var MAIL_RESERVE = 40;
function mailOk_(kind, max) {
  try { if (MailApp.getRemainingDailyQuota() <= MAIL_RESERVE) return false; } catch (e) {}
  var lock = LockService.getScriptLock(); try { lock.waitLock(5000); } catch (e) { return false; }
  try {
    var c = CacheService.getScriptCache(), k = 'mail-' + kind + '-' + Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyyMMddHH');
    var n = Number(c.get(k) || 0) + 1; if (n > max) return false;
    c.put(k, String(n), 3700); return true;
  } finally { lock.releaseLock(); }
}
function esc_(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

// רובוט: מילא את השדה הנסתר, או שלח מהר מדי (פחות מ־8 שניות במסך)
function botLike_(d) { return !!(d && d.hp) || (d && typeof d.ms === 'number' && d.ms < 8000); }

function doPost(e) {
  try {
    var body = (e && e.postData && e.postData.contents) || '';
    if (body.length > MAX_BODY) return json_({ ok: false, error: 'too large' });
    var d = JSON.parse(body);
    if (d.kind === 'admLogin') return admLogin_(d);
    if (d.kind === 'admCode') return admCode_(d);
    if (d.kind === 'admLogout') return admLogout_(d);
    if (d.kind === 'adm') return admApi_(d);
    if (d.kind === 'sketch') return sketchCreate_(d);
    if (d.kind === 'sketchSend') return sketchSend_(d);
    if (d.kind === 'sketchReport') return sketchReport_(d);
    if (d.kind === 'sketchLab') return sketchLab_(d);
    if (!rateOk_()) return json_({ ok: false, error: 'busy' });
    // שליחה של רובוט – מחזירים "הצליח" בלי לעשות כלום, כדי לא ללמד אותו מה נחסם
    if ((d.kind === 'health' || d.kind === 'gift' || d.kind === 'photos') && botLike_(d)) return json_({ ok: true });
    if (d.kind === 'health' || d.kind === 'gift') {
      if (fakePhone_(d.phone)) return json_({ ok: false, error: 'bad phone' });
      if (d.kind === 'health' && !phoneQuotaOk_(d.kind, d.phone)) return json_({ ok: false, error: 'too many' });
    }
    if (d.kind === 'photos') return photos_(d);
    if (d.kind === 'gift') return giftCreate_(d);
    if (d.kind !== 'health') return json_({ ok: false, error: 'unknown kind' });
    if (!d.name || !d.signature || !Array.isArray(d.answers)) return json_({ ok: false, error: 'missing fields' });
    if (!SIG_RE.test(String(d.signature))) return json_({ ok: false, error: 'bad signature' });
    d.answers = d.answers.slice(0, 60);
    d.extraFields = Array.isArray(d.extraFields) ? d.extraFields.slice(0, 20) : [];
    d.consents = Array.isArray(d.consents) ? d.consents.slice(0, 20) : [];
    d.flags = Array.isArray(d.flags) ? d.flags.slice(0, 60) : [];
    // הסטטוס לא נסמך רק על הטלפון: כל תשובת "כן" מסמנת לפחות "לבדיקה"
    var yesCount = d.answers.filter(function (a) { return a && a.a === 'כן'; }).length;
    if (d.flags.some(function (f) { return f && f.level === 'stop'; })) d.review = 'stop';
    if (d.review !== 'stop' && (yesCount || d.minor)) d.review = 'check';
    if (d.review !== 'stop' && d.review !== 'check') d.review = '';

    var when = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd/MM/yyyy HH:mm');
    var html = declarationHtml_(d, when);

    // PDF חתום
    var pdf = HtmlService.createHtmlOutput(html).getAs('application/pdf')
      .setName('הצהרת בריאות – ' + d.name + ' – ' + when.replace(/[\/: ]/g, '-') + '.pdf');
    var sigBlob = Utilities.newBlob(Utilities.base64Decode(String(d.signature).split(',')[1]), 'image/png', 'חתימה – ' + d.name + '.png');

    // שמירה בדרייב
    var file = folder_().createFile(pdf);

    // מייל לתום
    var yes = d.answers.filter(function (a) { return a.a === 'כן'; });
    var review = d.review || (yes.length ? 'check' : '');
    var subject = (review === 'stop' ? '⛔ לא לקעקע עד בירור – ' : review === 'check' ? '⚠ לבדיקה – ' : '') + 'הצהרת בריאות – ' + d.name;
    // אם המייל נכשל (למשל נגמרה המכסה) – ההצהרה עדיין נשמרת בדרייב, בגיליון ובאזור הניהול
    var mailed = true;
    try { if (MailApp.getRemainingDailyQuota() <= 5) throw new Error('quota'); MailApp.sendEmail({   // 5 אחרונים שמורים לקוד הכניסה
      to: EMAIL_TO,
      subject: subject,
      htmlBody: html + '<p style="direction:rtl;font-family:Arial">הקובץ נשמר גם בדרייב: <a href="' + file.getUrl() + '">פתיחה</a></p>',
      attachments: [pdf, sigBlob],
      name: 'Tomchu Tattoo – אפליקציה'
    }); } catch (mailErr) { mailed = false; console.error('declaration mail: ' + mailErr); }

    // שורה בגיליון
    var head = ['תאריך שליחה', 'סטטוס', 'שם', 'ת״ז', 'תאריך לידה', 'גיל', 'טלפון', 'אימייל', 'תאריך קעקוע', 'אזור'];
    (d.extraFields || []).forEach(function (x) { head.push(x.label); });
    d.answers.forEach(function (a) { head.push(a.q); });
    head = head.concat(['פירוט', 'קטין', 'הורה/אפוטרופוס', 'אישור פרסום', 'קובץ PDF']);
    var status = review === 'stop' ? '⛔ לא לקעקע עד בירור' : review === 'check' ? '⚠ לבדיקה' : '✔ תקין';
    var row = [when, status, cell_(d.name), "'" + String(d.idnum || ''), cell_(d.dob), cell_(d.age), "'" + String(d.phone || ''), cell_(d.email), cell_(d.tattooDate), cell_(d.area)];
    (d.extraFields || []).forEach(function (x) { row.push(cell_(x && x.value)); });
    d.answers.forEach(function (a) { row.push(cell_(a && a.a)); });
    var pub = (d.consents || []).filter(function (c) { return c && c.id === 'c4'; })[0];
    row = row.concat([cell_(d.details || ''), d.minor ? 'כן' : 'לא',
      d.parent ? cell_(d.parent.name + ' / ' + d.parent.id + ' / ' + d.parent.phone) : '',
      pub && pub.ok ? 'כן' : 'לא', file.getUrl()]);
    appendDeclaration_(head, row);
    if (!mailed) console.warn('ההצהרה נשמרה בלי מייל: ' + file.getUrl());

    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server error' });
  }
}

function folder_() {
  var it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

// הכותרות של הגיליון נקבעות פעם אחת, ומידע שמגיע מבחוץ אף פעם לא משנה אותן.
// כל תשובה נכנסת לעמודה שלה לפי הכותרת. שאלה שאין לה עמודה נשמרת כטקסט בעמודה "שאלות נוספות".
var EXTRA_COL = 'שאלות נוספות';
var FIXED_COLS = 10; // תאריך שליחה … אזור – תמיד באותו מקום
function declarationSheet_() {
  // מחפשים רק גיליונות (הסקריפט עצמו יכול להיקרא באותו שם)
  var files = DriveApp.getFilesByType(MimeType.GOOGLE_SHEETS), file = null;
  while (files.hasNext()) { var f = files.next(); if (f.getName() === SHEET_NAME && !f.isTrashed()) { file = f; break; } }
  return (file ? SpreadsheetApp.open(file) : SpreadsheetApp.create(SHEET_NAME)).getSheets()[0];
}
function layoutRow_(cols, head, row) {
  var norm = function (v) { return String(v == null ? '' : v).replace(/^'/, '').replace(/\s+/g, ' ').trim(); };
  var names = cols.map(norm), out = cols.map(function () { return ''; }), taken = {}, rest = [];
  // מהשרת עצמו: 10 העמודות הראשונות ו־5 האחרונות. באמצע: שאלות שהגיעו מהטופס
  var ours = {}; ['פירוט', 'קטין', 'הורה/אפוטרופוס', 'אישור פרסום', 'קובץ PDF', EXTRA_COL].forEach(function (n) { ours[n] = 1; });
  head.forEach(function (h, i) {
    var server = i < FIXED_COLS || i >= head.length - 5, name = norm(h), at = -1;
    if (i < FIXED_COLS) at = i;
    else for (var j = FIXED_COLS; j < names.length; j++) if (names[j] === name && !taken[j] && (server || !ours[name])) { at = j; break; }
    if (at >= 0) { out[at] = row[i]; taken[at] = 1; }
    else if (row[i] !== '') rest.push(name.slice(0, 200) + ': ' + norm(row[i]));
  });
  var x = names.indexOf(EXTRA_COL); if (x >= 0 && rest.length) out[x] = cell_(rest.join(' | '));
  return out;
}
function appendDeclaration_(head, row) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = declarationSheet_(), cols;
    if (sh.getLastRow() === 0) {
      cols = head.map(cell_).concat([EXTRA_COL]);
      sh.setFrozenRows(1); sh.setRightToLeft(true);
      sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    } else {
      cols = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
      if (cols.indexOf(EXTRA_COL) < 0) { sh.getRange(1, cols.length + 1).setValue(EXTRA_COL).setFontWeight('bold'); cols = cols.concat([EXTRA_COL]); }
    }
    sh.appendRow(layoutRow_(cols, head, row));
  } finally { lock.releaseLock(); }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'promo') return json_({ ok: true, promo: activePromo_() });
  if (p.action === 'dreidel') return dreidel_(String(p.tel || ''));
  if (p.action === 'translate') {
    var q = String(p.q || '').slice(0, 200);
    if (!q) return json_({ ok: false });
    var from = { iw: 'iw', ru: 'ru', ar: 'ar' }[p.from] || 'iw';
    try { return json_({ ok: true, text: LanguageApp.translate(q, from, 'en') }); }
    catch (err) { return json_({ ok: false }); }
  }
  if (p.action === 'ics') return careIcs_(String(p.start || ''));
  if (p.action === 'gift') return json_(giftPublic_(String(p.code || '')));
  if (p.action === 'admok') return json_({ ok: isAdminToken_(p.t) });
  if (p.gift && p.admin) return giftAdmin_(String(p.gift), String(p['do'] || ''), String(p.admin));
  if (p.admin) {
    if (!isAdminKey_(p.admin)) return HtmlService.createHtmlOutput('<p dir="rtl" style="font-family:Arial;font-size:18px;padding:24px">אין גישה.</p>');
    var t = HtmlService.createTemplate(ADMIN_HTML_);
    t.key = p.admin;
    t.promoJson = JSON.stringify(currentPromo_() || null);
    t.pushReady = !!pushKeys_();
    t.aiReady = !!PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    return t.evaluate().setTitle('מבצע החודש – Tomchu')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(p.inapp ? HtmlService.XFrameOptionsMode.ALLOWALL : HtmlService.XFrameOptionsMode.DEFAULT);
  }
  return HtmlService.createHtmlOutput('<p dir="rtl" style="font-family:Arial">Tomchu Tattoo</p>');
}
