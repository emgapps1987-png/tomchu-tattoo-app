/**
 * Tomchu Tattoo – שוברי מתנה: יצירה, אישור תשלום בוואטסאפ, וניהול
 * חלק מסקריפט השרת. כל הקבצים בפרויקט חולקים את אותם משתנים ופונקציות.
 */

// =====================================================================
// שוברי מתנה: הקונה ממלא פרטים באפליקציה ומעביר בביט/פייבוקס.
// השובר נוצר "ממתין"; הקונה שולח לתום וואטסאפ מהמספר שלו, ותום מאשרת בדף הניהול אחרי שראתה את הכסף.
// כל השוברים בגיליון "Tomchu – שוברי מתנה". הקוד הוא הסוד – בלי הקוד אי אפשר לראות שובר.
// =====================================================================
var GIFT_SHEET = 'Tomchu – שוברי מתנה';
var GIFT_MIN = 200;
var GIFT_YEARS = 5; // לפי חוק הגנת הצרכן: שובר בסכום כספי בתוקף לפחות 5 שנים
var GIFT_HEAD = ['קוד', 'נוצר', 'סטטוס', 'סכום', 'ממי', 'טלפון הקונה', 'למי', 'טלפון המקבל/ת', 'הקדשה', 'עיצוב', 'תשלום', 'אושר', 'מומש', 'בתוקף עד', 'מייל הקונה', 'מומש עד כה'];
var GIFT_STATUS = { pending: 'ממתין לתשלום', active: 'פעיל', used: 'מומש', cancel: 'בוטל' };
var GIFT_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 תווים
var GIFT_MISS_HOUR = 60; // ניחושים שגויים בשעה עד חסימה זמנית של הקודים הישנים (6 תווים)
// קוד של 8 תווים מאקראיות קריפטוגרפית (טריליון צירופים)
function giftCode_() {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8), s = 'TT-';
  for (var i = 0; i < 8; i++) s += GIFT_ABC.charAt(b[i] & 31);
  return s;
}

function giftSheet_() {
  var files = DriveApp.getFilesByType(MimeType.GOOGLE_SHEETS), file = null;
  while (files.hasNext()) { var f = files.next(); if (f.getName() === GIFT_SHEET && !f.isTrashed()) { file = f; break; } }
  var ss = file ? SpreadsheetApp.open(file) : SpreadsheetApp.create(GIFT_SHEET);
  var sh = ss.getSheets()[0];
  if (sh.getLastRow() === 0) { sh.setFrozenRows(1); sh.setRightToLeft(true); sh.getRange(1, 1, 1, GIFT_HEAD.length).setValues([GIFT_HEAD]).setFontWeight('bold'); }
  return sh;
}
function giftFind_(code) {
  if (!/^TT-(?:[A-Z0-9]{6}|[A-Z0-9]{8})$/.test(code)) return null; // 6 תווים: שוברים שכבר הונפקו
  var sh = giftSheet_(), n = sh.getLastRow(); if (n < 2) return null;
  var codes = sh.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < codes.length; i++) if (codes[i][0] === code) return { sh: sh, row: i + 2, v: sh.getRange(i + 2, 1, 1, GIFT_HEAD.length).getValues()[0] };
  return null;
}
function giftKey_(label) { var s = ''; for (var k in GIFT_STATUS) if (GIFT_STATUS[k] === label) s = k; return s; }
function giftTxt_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, max); }

function giftCreate_(d) {
  var amount = Math.round(Number(d.amount));
  if (!(amount >= GIFT_MIN && amount <= 20000)) return json_({ ok: false, error: 'amount' });
  var from = giftTxt_(d.from, 40), to = giftTxt_(d.to, 40), msg = giftTxt_(d.msg, 90);
  var phone = giftTxt_(d.phone, 20).replace(/[^\d+-]/g, ''), toPhone = giftTxt_(d.toPhone, 20).replace(/[^\d+-]/g, '');
  if (!from || !to || phone.replace(/\D/g, '').length < 9) return json_({ ok: false, error: 'missing fields' });
  // גרסאות ישנות של האפליקציה לא שולחות את השדה בכלל, ואצלן ממשיכים בלי מייל. באתר ובגרסה החדשה המייל חובה
  var email = giftTxt_(d.email, 80).trim(); if (d.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json_({ ok: false, error: 'email' });
  // המכסה לטלפון נספרת רק אחרי שכל הפרטים תקינים
  if (!phoneQuotaOk_('giftok', phone)) return json_({ ok: false, error: 'too many' });
  var pay = d.pay === 'pbx' ? 'פייבוקס' : 'ביט';
  var design = [0, 1, 2].indexOf(Number(d.design)) >= 0 ? Number(d.design) : 0;
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sh = giftSheet_(), code;
    var used = {}; if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { used[r[0]] = 1; });
    do { code = giftCode_(); } while (used[code]);
    var tz = 'Asia/Jerusalem', now = new Date(), until = new Date(now.getTime()); until.setFullYear(until.getFullYear() + GIFT_YEARS);
    var row = [code, Utilities.formatDate(now, tz, 'dd/MM/yyyy HH:mm'), GIFT_STATUS.pending, amount, cell_(from), "'" + phone, cell_(to), "'" + toPhone, cell_(msg), design, pay, '', '', Utilities.formatDate(until, tz, 'yyyy-MM-dd'), email];
    if (!sh.getRange(1, 15).getValue()) sh.getRange(1, 15).setValue('מייל הקונה').setFontWeight('bold');
    sh.appendRow(row);
  } finally { lock.releaseLock(); }
  // מייל לקונה: אישור שההזמנה התקבלה וממתינה לתשלום. השובר עצמו נשלח כשתום מאשרת בדף הניהול
  giftMailReceived_(row, code);
  return json_({ ok: true, code: code, until: row[13] });
}

// פעם אחת בלבד, אחרי ההעתקה: להריץ מהעורך (Run) כדי להאריך שוברים שכבר הונפקו לתוקף של 5 שנים מיום ההנפקה.
function giftExtendExistingTo5Years() {
  var sh = giftSheet_(), n = sh.getLastRow(); if (n < 2) return 'אין שוברים';
  var tz = 'Asia/Jerusalem', rows = sh.getRange(2, 1, n - 1, GIFT_HEAD.length).getValues(), changed = 0;
  rows.forEach(function (v, i) {
    var created = v[1] instanceof Date ? v[1] : (function (t) { var m = String(t).match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; })(v[1]);
    if (!created) return;
    var until = new Date(created.getTime()); until.setFullYear(until.getFullYear() + GIFT_YEARS);
    var want = Utilities.formatDate(until, tz, 'yyyy-MM-dd');
    var cur = v[13] instanceof Date ? Utilities.formatDate(v[13], tz, 'yyyy-MM-dd') : String(v[13]);
    if (cur < want) { sh.getRange(i + 2, 14).setValue(want); changed++; }
  });
  return 'הוארכו ' + changed + ' שוברים';
}


// נקרא מדף הניהול: רשימת שוברים (ממתינים קודם) ושינוי סטטוס
function giftAdminList(key) {
  if (!isAdminKey_(key)) throw new Error('אין גישה');
  var sh = giftSheet_(), n = sh.getLastRow(); if (n < 2) return [];
  var tz = 'Asia/Jerusalem';
  return sh.getRange(2, 1, n - 1, GIFT_HEAD.length).getValues().map(function (v) {
    return { code: String(v[0]), created: v[1] instanceof Date ? Utilities.formatDate(v[1], tz, 'dd/MM/yyyy HH:mm') : String(v[1]), status: giftKey_(v[2]) || 'pending',
      amount: Number(v[3]), from: String(v[4]), phone: String(v[5]), to: String(v[6]), pay: String(v[10]), email: String(v[14] || ''), spent: Number(v[15]) || 0 };
  }).reverse().slice(0, 80);
}
function giftAdminSet(key, code, act, amt) {
  if (!isAdminKey_(key)) throw new Error('אין גישה');
  var g = giftFind_(String(code).trim().toUpperCase()); if (!g) throw new Error('השובר לא נמצא');
  var to = { ok: 'active', used: 'used', cancel: 'cancel', unuse: 'active', part: 'active' }[act]; if (!to) throw new Error('פעולה לא מוכרת');
  var now = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd/MM/yyyy HH:mm');
  var total = Number(g.v[3]) || 0, spent = Number(g.v[15]) || 0;
  if (!g.sh.getRange(1, 16).getValue()) g.sh.getRange(1, 16).setValue('מומש עד כה').setFontWeight('bold');
  if (act === 'part') {   // מימוש חלקי: מורידים סכום מהיתרה; כשהיתרה נגמרת – השובר מומש
    var a = Math.round(Number(amt));
    if (!(a > 0)) throw new Error('סכום לא תקין');
    if (giftKey_(g.v[2]) !== 'active') throw new Error('אפשר לממש רק שובר פעיל');
    if (a > total - spent) throw new Error('הסכום גדול מהיתרה (₪' + (total - spent) + ')');
    spent += a; g.sh.getRange(g.row, 16).setValue(spent);
    if (spent >= total) to = 'used';
  }
  if (act === 'used') g.sh.getRange(g.row, 16).setValue(total);
  if (act === 'unuse') g.sh.getRange(g.row, 16).setValue(0);
  g.sh.getRange(g.row, 3).setValue(GIFT_STATUS[to]);
  if (act === 'ok') { g.sh.getRange(g.row, 12).setValue(now); giftMailBuyer_(g.v, String(code).trim().toUpperCase()); }
  if (act === 'unuse') g.sh.getRange(g.row, 13).setValue('');   // ביטול סימון "מומש" – השובר חוזר להיות פעיל
  if (to === 'used') g.sh.getRange(g.row, 13).setValue(now);
  return giftAdminList(key);
}

function giftPublic_(code) {
  code = String(code).trim().toUpperCase();
  var cache = CacheService.getScriptCache(), k = 'gmiss-' + Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyyMMddHH'), miss = Number(cache.get(k) || 0);
  if (code.length === 9 && miss >= GIFT_MISS_HOUR) return { ok: false, error: 'busy' };
  var g = giftFind_(code);
  if (!g) { if (code.length === 9) cache.put(k, String(miss + 1), 3700); return { ok: false, error: 'not found' }; }
  var v = g.v, until = v[13] instanceof Date ? Utilities.formatDate(v[13], 'Asia/Jerusalem', 'yyyy-MM-dd') : String(v[13]);
  var status = giftKey_(v[2]) || 'pending';
  if (status === 'active' && until < Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd')) status = 'expired';
  return { ok: true, code: code, status: status, amount: Number(v[3]), from: String(v[4]), to: String(v[6]), msg: String(v[8]), design: Number(v[9]) || 0, until: until, spent: Number(v[15]) || 0 };
}

function giftAdmin_(code, act, admin) {
  var page = function (h) { return HtmlService.createHtmlOutput('<div dir="rtl" style="font-family:Arial;font-size:20px;padding:28px;line-height:1.6">' + h + '</div>').addMetaTag('viewport', 'width=device-width, initial-scale=1').setTitle('שובר מתנה – Tomchu'); };
  if (!isAdminKey_(admin)) return page('אין גישה.');
  var g = giftFind_(code); if (!g) return page('השובר ' + code + ' לא נמצא.');
  var to = { ok: 'active', used: 'used', cancel: 'cancel' }[act];
  var now = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd/MM/yyyy HH:mm');
  if (to) {
    g.sh.getRange(g.row, 3).setValue(GIFT_STATUS[to]);
    if (to === 'active') g.sh.getRange(g.row, 12).setValue(now);
    if (to === 'used') g.sh.getRange(g.row, 13).setValue(now);
  }
  var v = giftFind_(code).v;
  var msg = { ok: '✔ השובר הופעל! ', used: '✔ השובר סומן כמומש. ', cancel: 'השובר בוטל. ' }[act] || '';
  return page(msg + '<br><b dir="ltr">' + code + '</b> · ₪' + v[3] + ' · מ' + v[4] + ' ל' + v[6] + '<br>סטטוס: <b>' + v[2] + '</b>');
}

// מייל אישור לקונה (אם השאיר מייל) כשתום מאשרת שהתשלום התקבל
function giftMailBuyer_(v, code) {
  var to = String(v[14] || '').trim(); if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) return;
  try {
    if (MailApp.getRemainingDailyQuota() <= 5) return;
    var link = 'https://emgapps1987-png.github.io/tomchu-tattoo-app/#/gift/' + code + '?s=1';   // s=1 = הקונה: עם כפתורי שליחה
    var until = v[13] instanceof Date ? Utilities.formatDate(v[13], 'Asia/Jerusalem', 'dd/MM/yyyy') : String(v[13]).split('-').reverse().join('/');
    var e = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    MailApp.sendEmail({ to: to, name: 'Tomchu Tattoo', replyTo: EMAIL_TO, subject: '🎁 השובר שלך מ־Tomchu Tattoo מוכן',
      htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px;line-height:1.7;color:#222">' +
        '<p>היי ' + e(v[4]) + ',</p><p>התשלום התקבל, והשובר מוכן! 🎉</p>' +
        '<p><b>שובר מתנה לקעקוע אצל תום</b><br>עבור: ' + e(v[6]) + '<br>סכום: ₪' + Number(v[3]).toLocaleString('he-IL') + '<br>קוד השובר: <b dir="ltr">' + code + '</b><br>בתוקף עד: ' + until + '</p>' +
        '<p><a href="' + link + '" style="display:inline-block;background:#7A36B3;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:bold">לצפייה בשובר ולשליחה</a></p>' +
        '<p style="color:#666;font-size:14px">מהקישור אפשר להוריד את תמונת השובר ולשלוח אותה בוואטסאפ. לתיאום תור – פשוט לענות למייל הזה.</p><p>תודה,<br>תום · Tomchu Tattoo</p></div>' });
  } catch (err) {}
}

// מייל מיידי לקונה: ההזמנה התקבלה, ממתינה לאישור תשלום
function giftMailReceived_(v, code) {
  var to = String(v[14] || '').trim(); if (!to) return;
  try {
    if (MailApp.getRemainingDailyQuota() <= 5 || !mailOk_('giftrcv', 60)) return;
    var link = 'https://emgapps1987-png.github.io/tomchu-tattoo-app/#/gift/' + code + '?s=1';   // s=1 = הקונה: עם כפתורי שליחה
    var e = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    MailApp.sendEmail({ to: to, name: 'Tomchu Tattoo', replyTo: EMAIL_TO, subject: 'קיבלנו את הזמנת השובר שלך – Tomchu Tattoo',
      htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px;line-height:1.7;color:#222">' +
        '<p>היי ' + e(String(v[4]).replace(/^'/, '')) + ',</p><p>קיבלנו את ההזמנה לשובר מתנה עבור ' + e(String(v[6]).replace(/^'/, '')) + ' על סך ₪' + Number(v[3]).toLocaleString('he-IL') + '.</p>' +
        '<p>קוד השובר: <b dir="ltr">' + code + '</b><br>תשלום ב' + e(v[10]) + ' – אחרי שתום תראה את ההעברה היא תאשר, ונשלח אליך מייל עם השובר המוכן.</p>' +
        '<p><a href="' + link + '" style="color:#7A36B3;font-weight:bold">לבדוק את מצב השובר</a></p><p>תודה,<br>תום · Tomchu Tattoo</p></div>' });
  } catch (err) {}
}
