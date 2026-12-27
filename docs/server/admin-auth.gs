/**
 * Tomchu Tattoo – כניסת מנהלת מתוך האפליקציה
 * שם משתמש + סיסמה, ואז קוד חד־פעמי למייל של הסטודיו. אחרי אישור הטלפון מקבל "מפתח מכשיר".
 * הסיסמה נשמרת רק כגיבוב (hash) עם מלח, אף פעם לא כטקסט.
 * חלק מסקריפט השרת. כל הקבצים בפרויקט חולקים את אותם משתנים ופונקציות.
 */
var ADM_USER_DEFAULT = 'tomchu';
var ADM_MAX_FAILS = 5;            // ניסיונות שגויים עד נעילה
var ADM_LOCK_SEC = 15 * 60;       // נעילה ל־15 דקות
var ADM_CODE_SEC = 10 * 60;       // הקוד במייל תקף 10 דקות
var ADM_TOKEN_DAYS = 180;         // הטלפון נשאר מחובר חצי שנה

function admProps_() { return PropertiesService.getScriptProperties(); }
function admHash_(s, salt) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + s, Utilities.Charset.UTF_8);
  for (var i = 0; i < 2000; i++) b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, b.concat(Utilities.newBlob(salt).getBytes()));
  return Utilities.base64Encode(b);
}
function admRandom_(n) { var s = ''; while (s.length < n) s += Utilities.getUuid().replace(/-/g, ''); return s.slice(0, n); }
function admLocked_() { return !!CacheService.getScriptCache().get('adm-lock'); }
function admFail_() {
  var c = CacheService.getScriptCache(), n = Number(c.get('adm-fails') || 0) + 1;
  if (n >= ADM_MAX_FAILS) {
    c.put('adm-lock', '1', ADM_LOCK_SEC); c.remove('adm-fails'); c.remove('adm-code');
    if (mailOk_('lock', 1)) try { MailApp.sendEmail({ to: EMAIL_TO, subject: '🔒 ניסיונות כניסה שגויים לאזור הניהול', htmlBody: '<p dir="rtl" style="font-family:Arial">היו ' + ADM_MAX_FAILS + ' ניסיונות כניסה שגויים לאזור הניהול באפליקציה. הכניסה ננעלה ל־15 דקות. אם זו לא את – אין צורך לעשות כלום.</p>', name: 'Tomchu Tattoo – אפליקציה' }); } catch (e) {}
  } else c.put('adm-fails', String(n), ADM_LOCK_SEC);
}
function admSlow_() { Utilities.sleep(700 + Math.floor(Math.random() * 500)); }

// שלב 1: שם משתמש וסיסמה (בפעם הראשונה – קביעת סיסמה)
function admLogin_(d) {
  admSlow_();
  if (admLocked_()) return json_({ ok: false, error: 'locked' });
  var P = admProps_(), user = String(d.user || '').trim().toLowerCase(), pass = String(d.pass || '');
  var U = admUsers_()[user];
  if (!U) { admFail_(); return json_({ ok: false, error: 'bad' }); }
  var salt = P.getProperty('ADM_SALT'), stored = P.getProperty(U.key);
  var pendingHash = '';
  if (!stored) {
    if (pass.length < 8) return json_({ ok: false, error: 'short' });
    if (!salt) { salt = admRandom_(32); P.setProperty('ADM_SALT', salt); }
    pendingHash = admHash_(pass, salt);            // תישמר רק אחרי אישור הקוד מהמייל
  } else if (admHash_(pass, salt) !== stored) { admFail_(); return json_({ ok: false, error: 'bad' }); }
  var code = String(100000 + parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16) % 900000);   // UUID = אקראיות קריפטוגרפית
  CacheService.getScriptCache().put('adm-code-' + user, JSON.stringify({ h: admHash_(code, salt), p: pendingHash, n: 0 }), ADM_CODE_SEC);
  MailApp.sendEmail({
    to: U.email, subject: 'קוד כניסה לאזור הניהול: ' + code, name: 'Tomchu Tattoo – אפליקציה',
    htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px;line-height:1.6"><p>קוד הכניסה לאזור הניהול באפליקציה:</p>' +
      '<p style="font-size:32px;font-weight:700;letter-spacing:6px;direction:ltr;text-align:right">' + code + '</p>' +
      '<p>הקוד תקף ל־10 דקות ולשימוש אחד בלבד.<br>אם לא ניסית להיכנס עכשיו – לא להקליד אותו בשום מקום, ולספר לאייל.</p></div>'
  });
  return json_({ ok: true, first: !stored });
}

// שלב 2: הקוד מהמייל → מפתח מכשיר
function admCode_(d) {
  admSlow_();
  if (admLocked_()) return json_({ ok: false, error: 'locked' });
  var c = CacheService.getScriptCache(), all = admUsers_(), user = String(d.user || '').trim().toLowerCase();
  if (!user) {   // גרסאות ישנות של האפליקציה לא שולחות משתמש: לוקחים את המשתמש שמחכה לו קוד
    var waiting = Object.keys(all).filter(function (n) { return !!c.get('adm-code-' + n); });
    user = waiting.length === 1 ? waiting[0] : '';
  }
  var U = all[user];
  if (!U) return json_({ ok: false, error: 'expired' });
  var ck = 'adm-code-' + user, raw = c.get(ck);
  if (!raw) return json_({ ok: false, error: 'expired' });
  var o = JSON.parse(raw), P = admProps_(), salt = P.getProperty('ADM_SALT');
  if (admHash_(String(d.code || '').replace(/\D/g, ''), salt) !== o.h) {
    o.n++; if (o.n >= 3) c.remove(ck); else c.put(ck, JSON.stringify(o), ADM_CODE_SEC);
    admFail_(); return json_({ ok: false, error: o.n >= 3 ? 'expired' : 'bad' });
  }
  c.remove(ck); c.remove('adm-fails');
  if (o.p && !P.getProperty(U.key)) P.setProperty(U.key, o.p);
  var token = admRandom_(48), list = admTokens_();
  var mine = list.filter(function (t) { return t.e > Date.now() && (t.u || ADM_USER_DEFAULT) === user; }).slice(-4);   // עד 5 מכשירים לכל משתמש
  list = list.filter(function (t) { return t.e > Date.now() && (t.u || ADM_USER_DEFAULT) !== user; }).concat(mine);
  list.push({ h: admHash_(token, salt), e: Date.now() + ADM_TOKEN_DAYS * 864e5, d: String(d.device || '').slice(0, 60), u: user });
  P.setProperty('ADM_TOKENS', JSON.stringify(list));
  return json_({ ok: true, token: token });
}

// משתמשי הניהול: tomchu (מייל הסטודיו) + משתמשים נוספים מ"מאפייני הסקריפט" ADM_USERS, למשל {"alg":"name@gmail.com"}
// (המיילים לא נשמרים בקוד כי הריפו ציבורי). לכל משתמש סיסמה נפרדת.
function admUsers_() {
  var P = admProps_(), u = {}; u[P.getProperty('ADM_USER') || ADM_USER_DEFAULT] = { email: EMAIL_TO, key: 'ADM_PASS_HASH' };
  try { var x = JSON.parse(P.getProperty('ADM_USERS') || '{}'); for (var k in x) { var n = String(k).trim().toLowerCase(); if (/^[a-z0-9_.-]{2,20}$/.test(n) && !u[n] && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x[k])) u[n] = { email: String(x[k]).trim(), key: 'ADM_PASS_HASH_' + n.toUpperCase() }; } } catch (e) {}
  return u;
}
function admTokens_() { try { return JSON.parse(admProps_().getProperty('ADM_TOKENS') || '[]'); } catch (e) { return []; } }
function isAdminToken_(t) {
  t = String(t || ''); if (t.length !== 48) return false;
  var salt = admProps_().getProperty('ADM_SALT'); if (!salt) return false;
  var h = admHash_(t, salt);
  return admTokens_().some(function (x) { return x.h === h && x.e > Date.now(); });
}
function admLogout_(d) {
  var t = String(d.token || ''), salt = admProps_().getProperty('ADM_SALT');
  if (salt && t) { var h = admHash_(t, salt); admProps_().setProperty('ADM_TOKENS', JSON.stringify(admTokens_().filter(function (x) { return x.h !== h; }))); }
  return json_({ ok: true });
}

// הצהרות בריאות אחרונות – לאזור הניהול
function healthList(key) {
  if (!isAdminKey_(key)) throw new Error('אין גישה');
  var files = DriveApp.getFilesByType(MimeType.GOOGLE_SHEETS), file = null;
  while (files.hasNext()) { var f = files.next(); if (f.getName() === SHEET_NAME && !f.isTrashed()) { file = f; break; } }
  if (!file) return [];
  var sh = SpreadsheetApp.open(file).getSheets()[0], n = sh.getLastRow();
  if (n < 2) return [];
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], from = Math.max(2, n - 29);
  var rows = sh.getRange(from, 1, n - from + 1, head.length).getDisplayValues();
  var col = function (name) { return head.indexOf(name); };
  return rows.reverse().map(function (r) {
    return { when: r[0], status: r[1], name: r[2], phone: r[col('טלפון')] || '', date: r[col('תאריך קעקוע')] || '', area: r[col('אזור')] || '', pdf: r[col('קובץ PDF')] || '' };
  });
}

// אזור הניהול בתוך האפליקציה: כל הפעולות עם מפתח המכשיר (בלי דף HTML של גוגל)
function admApi_(d) {
  try {
    var t = String(d.token || '');
    if (!isAdminToken_(t)) return json_({ ok: false, error: 'auth' });
    var r;
    switch (d.op) {
      case 'gifts': r = giftAdminList(t); break;
      case 'gift': r = giftAdminSet(t, String(d.code || ''), String(d.act || ''), d.amount); break;
      case 'health': r = healthList(t); break;
      case 'promo': r = currentPromo_() || null; break;
      case 'savePromo': r = savePromo(t, d.data || {}); break;
      case 'endPromo': r = endPromo(t); break;
      case 'ai': r = aiWrite(t, d.data || {}); break;
      default: return json_({ ok: false, error: 'unknown op' });
    }
    return json_({ ok: true, data: r });
  } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
}
