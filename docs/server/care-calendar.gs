/**
 * Tomchu Tattoo – קובץ יומן (ICS) עם תזכורות ההחלמה
 * חלק מסקריפט השרת. כל הקבצים בפרויקט חולקים את אותם משתנים ופונקציות.
 */

// קובץ יומן (ICS) עם תזכורות ההחלמה – לאייפון ולאתר. מקבל רק את תאריך הקעקוע, ולא שומר כלום.
function careIcs_(start) {
  if (!/^\d{4}-\d\d-\d\d$/.test(start)) return ContentService.createTextOutput('bad date');
  var tz = 'Asia/Jerusalem', day = 864e5;
  var s0 = new Date(start + 'T12:00:00Z').getTime();
  var today = new Date(Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd') + 'T12:00:00Z').getTime();
  if (isNaN(s0) || s0 > today + day || today - s0 > 60 * day) return ContentService.createTextOutput('bad date');
  var ymd = function (t) { return new Date(t).toISOString().slice(0, 10).replace(/-/g, ''); };
  var stamp = Utilities.formatDate(new Date(), 'UTC', "yyyyMMdd'T'HHmmss'Z'");
  var esc = function (x) { return String(x).replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n'); };
  var out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tomchu Tattoo//Care//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Tomchu Tattoo – החלמה'];
  var ev = function (uid, t, hh, title, desc, count) {
    out.push('BEGIN:VEVENT', 'UID:' + uid + '-' + start + '@tomchutattoo', 'DTSTAMP:' + stamp, 'DTSTART:' + ymd(t) + 'T' + hh + '0000', 'DURATION:PT10M');
    if (count > 1) out.push('RRULE:FREQ=DAILY;COUNT=' + count);
    out.push('SUMMARY:' + esc(title), 'DESCRIPTION:' + esc(desc), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(title), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  };
  var first = Math.max(s0, today), left = 15 - Math.round((first - s0) / day);
  if (left > 0) {
    ev('wash-am', first, '09', 'קעקוע: שטיפה + משחה 🫧 (בוקר)', 'מים פושרים, סבון עדין, ייבוש בטפיחות ושכבה דקה של משחה.', left);
    ev('wash-noon', first, '14', 'קעקוע: שטיפה + משחה 🫧 (צהריים)', 'שכבה דקה של משחה, וזהו.', left);
    ev('wash-pm', first, '20', 'קעקוע: שטיפה + משחה 🫧 (ערב)', 'מים פושרים, ייבוש בטפיחות ומשחה. ולא לגרד 😉', left);
  }
  if (s0 + 15 * day >= today) ev('two-weeks', s0 + 15 * day, '10', 'שבועיים לקעקוע ✨', 'מהיום אפשר לעבור לקרם לחות. עוד שבועיים בלי שמש ובריכה.', 1);
  if (s0 + 30 * day >= today) ev('healed', s0 + 30 * day, '10', 'הקעקוע החלים! 🏅', 'מעכשיו רק קרם הגנה SPF 50 בשמש. מוזמנים לשלוח לתום תמונה של התוצאה.', 1);
  out.push('END:VCALENDAR');
  return ContentService.createTextOutput(out.join('\r\n')).setMimeType(ContentService.MimeType.ICAL).downloadAsFile('tomchu-tattoo-care.ics');
}
