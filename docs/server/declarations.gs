/**
 * Tomchu Tattoo – הצהרות בריאות: מייל מעוצב, בדיקה ידנית, ומחיקה אוטומטית אחרי 8 שנים
 * חלק מסקריפט השרת. כל הקבצים בפרויקט חולקים את אותם משתנים ופונקציות.
 */

// --- שמירת הצהרות בריאות: 8 שנים מיום הקעקוע; קטין – לפחות עד גיל 26 (8 שנים אחרי גיל 18) ---
// רץ פעם בחודש (installPurgeTrigger). מוחק את השורה בגיליון ומעביר את ה־PDF לאשפה.
var KEEP_YEARS = 8;
function purgeOldDeclarations() {
  var files = DriveApp.getFilesByType(MimeType.GOOGLE_SHEETS), file = null;
  while (files.hasNext()) { var f = files.next(); if (f.getName() === SHEET_NAME && !f.isTrashed()) { file = f; break; } }
  if (!file) return 'אין גיליון';
  var sh = SpreadsheetApp.open(file).getSheets()[0], n = sh.getLastRow(); if (n < 2) return 'ריק';
  var vals = sh.getRange(2, 1, n - 1, sh.getLastColumn()).getValues();
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var cMinor = head.indexOf('קטין');
  var now = new Date(), removed = 0;
  var toDate = function (v) {
    if (v instanceof Date) return v;
    var m = String(v || '').match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/);
    if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})/);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  };
  var addYears = function (d, y) { var x = new Date(d.getTime()); x.setFullYear(x.getFullYear() + y); return x; };
  // מלמטה למעלה כדי שמחיקת שורה לא תזיז את השורות שעוד לא נבדקו
  for (var i = vals.length - 1; i >= 0; i--) {
    var r = vals[i];
    var base = toDate(r[8]) || toDate(r[0]); if (!base) continue; // תאריך קעקוע, ואם אין – תאריך שליחה
    var until = addYears(base, KEEP_YEARS);
    var dob = toDate(r[4]);
    var minor = cMinor >= 0 ? String(r[cMinor]) === 'כן' : false;
    if (minor && dob) { var adultPlus = addYears(dob, 18 + KEEP_YEARS); if (adultPlus > until) until = adultPlus; }
    if (now < until) continue;
    r.forEach(function (c) { var m = String(c).match(/\/d\/([\w-]{20,})/); if (m) { try { DriveApp.getFileById(m[1]).setTrashed(true); } catch (e) {} } });
    sh.deleteRow(i + 2); removed++;
  }
  Logger.log('נמחקו ' + removed + ' הצהרות');
  return removed;
}
// פעם אחת: להריץ מהעורך כדי שהמחיקה תרוץ אוטומטית בכל 1 לחודש
function installPurgeTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'purgeOldDeclarations') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('purgeOldDeclarations').timeBased().onMonthDay(1).atHour(3).create();
  return 'נקבע';
}

// בדיקה ידנית: בוחרים את הפונקציה testEmail ולוחצים "הפעלה" – אמור להגיע מייל לדוגמה
function testEmail() {
  var fake = {
    kind: 'health', name: 'בדיקה – לקוח לדוגמה', idnum: '000000018', dob: '1995-05-12', age: 31, phone: '050-1234567', email: '',
    tattooDate: '2026-11-09', area: 'אמה', details: '', minor: false, parent: null,
    answers: [{ q: 'האם את/ה סובל/ת ממחלה כרונית?', a: 'לא' }],
    consents: [{ id: 'c1', text: 'הפרטים נכונים', ok: true }],
    signature: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  };
  var res = doPost({ postData: { contents: JSON.stringify(fake) } });
  Logger.log(res.getContent());
}

function declarationHtml_(d, when) {
  var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fd = function (iso) { if (!iso) return ''; var p = String(iso).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso; };
  var td = 'style="border:1px solid #bbb;padding:6px 8px;vertical-align:top"';
  var rows = d.answers.map(function (a) {
    var hl = a.a === 'כן' ? ' style="border:1px solid #bbb;padding:6px 8px;background:#FDE7EF;font-weight:bold;text-align:center"' : ' ' + td.replace('"', '"text-align:center;');
    var det = a.detail ? '<div style="margin-top:4px;color:#7A1F45"><b>פירוט:</b> ' + e(String(a.detail).slice(0, 500)) + '</div>' : '';
    return '<tr><td ' + td + '>' + e(a.q) + det + '</td><td' + hl + '>' + e(a.a) + '</td></tr>';
  }).join('');
  var consents = (d.consents || []).map(function (c) {
    return '<tr><td ' + td + '>' + e(c.text) + '</td><td ' + td + ' align="center">' + (c.ok ? '✔' : '—') + '</td></tr>';
  }).join('');
  return '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:13px;color:#111;direction:rtl;text-align:right">' +
    '<h2 style="margin:0 0 4px">הצהרת בריאות – Tomchu Tattoo</h2>' +
    '<p style="margin:0 0 12px;color:#555">נשלח מהאפליקציה ב־' + e(when) + '</p>' +
    flagsBox_(d, e) +
    '<table style="border-collapse:collapse;width:100%">' +
    '<tr><td ' + td + '><b>שם מלא</b></td><td ' + td + '>' + e(d.name) + '</td><td ' + td + '><b>ת״ז</b></td><td ' + td + '>' + e(d.idnum) + '</td></tr>' +
    '<tr><td ' + td + '><b>תאריך לידה</b></td><td ' + td + '>' + fd(d.dob) + ' (גיל ' + e(d.age) + ')</td><td ' + td + '><b>טלפון</b></td><td ' + td + '>' + e(d.phone) + '</td></tr>' +
    '<tr><td ' + td + '><b>תאריך הקעקוע</b></td><td ' + td + '>' + fd(d.tattooDate) + '</td><td ' + td + '><b>אזור</b></td><td ' + td + '>' + e(d.area) + '</td></tr>' +
    (d.email ? '<tr><td ' + td + '><b>אימייל</b></td><td ' + td + ' colspan="3">' + e(d.email) + '</td></tr>' : '') +
    (d.extraFields || []).map(function (x) { return '<tr><td ' + td + '><b>' + e(x.label) + '</b></td><td ' + td + ' colspan="3">' + e(x.value) + '</td></tr>'; }).join('') +
    '</table>' +
    '<h3 style="margin:16px 0 6px">שאלות בריאות</h3>' +
    '<table style="border-collapse:collapse;width:100%">' + rows + '</table>' +
    (d.details ? '<p><b>פירוט:</b> ' + e(d.details).replace(/\n/g, '<br>') + '</p>' : '') +
    (d.minor && d.parent ? '<h3 style="margin:16px 0 6px">הורה / אפוטרופוס</h3><p>' + e(d.parent.name) + ' · ת״ז ' + e(d.parent.id) + ' · ' + e(d.parent.phone) + '</p>' : '') +
    '<h3 style="margin:16px 0 6px">הצהרות</h3>' +
    '<table style="border-collapse:collapse;width:100%">' + consents + '</table>' +
    '<h3 style="margin:16px 0 6px">' + (d.minor ? 'חתימת ההורה' : 'חתימה') + '</h3>' +
    '<img src="' + d.signature + '" alt="חתימה" style="width:320px;height:auto;border:1px solid #bbb">' +
    '</div>';
}

function flagsBox_(d, e) {
  var flags = d.flags || [];
  if (!flags.length) return '<p style="margin:0 0 12px;padding:8px 12px;background:#E8F5EC;border:1px solid #9BD3AE;border-radius:6px">✔ אין ממצאים חריגים בהצהרה.</p>';
  var stop = flags.some(function (f) { return f.level === 'stop'; });
  var items = flags.map(function (f) {
    return '<li style="margin-bottom:6px"><b>' + (f.level === 'stop' ? '⛔ ' : '⚠ ') + e(f.q) + '</b><br><span style="color:#444">' + e(f.note) + '</span></li>';
  }).join('');
  return '<div style="margin:0 0 14px;padding:10px 14px;border-radius:6px;' + (stop ? 'background:#FDECEA;border:2px solid #D93025' : 'background:#FFF6E0;border:2px solid #E0A800') + '">' +
    '<b style="font-size:14px">' + (stop ? '⛔ לא לקעקע עד בירור' : '⚠ דורש בדיקה לפני הקעקוע') + '</b>' +
    '<ul style="margin:8px 0 0;padding-right:18px">' + items + '</ul>' +
    (d.details ? '<p style="margin:6px 0 0"><b>פירוט הלקוח/ה:</b> ' + e(d.details).replace(/\n/g, '<br>') + '</p>' : '') + '</div>';
}
