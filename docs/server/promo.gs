/**
 * Tomchu Tattoo – מבצע החודש: הגדרת דף הניהול, שמירה/סיום מבצע, התראות OneSignal וכתיבה עם Gemini
 * חלק מסקריפט השרת. כל הקבצים בפרויקט חולקים את אותם משתנים ופונקציות.
 */

// =====================================================================
// מבצע החודש
// =====================================================================
var PROMO_FOLDER = 'Tomchu – מבצעים';

// הפעלה חד־פעמית מהעורך: יוצר מפתח ניהול ושולח לתום את הקישור לדף הניהול
function setupPromoAdmin() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('OLD_LINK_CLOSED')) throw new Error('הקישור הישן נסגר. הניהול נמצא באפליקציה');
  var key = props.getProperty('ADMIN_KEY');
  if (!key) { key = Utilities.getUuid().replace(/-/g, ''); props.setProperty('ADMIN_KEY', key); }
  // כתובת הפריסה הקבועה (/exec). מהעורך getUrl() מחזיר כתובת בדיקה (/dev)
  var url = WEBAPP_URL + '?admin=' + key;
  MailApp.sendEmail({
    to: EMAIL_TO,
    subject: 'הקישור לדף הניהול של האפליקציה – שוברי מתנה ומבצע החודש',
    htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:15px;line-height:1.6">' +
      '<p>היי תום,</p><p>זה הקישור הפרטי שלך לדף הניהול של האפליקציה:</p>' +
      '<p><a href="' + url + '" style="display:inline-block;background:#A0179C;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">לפתיחת דף הניהול</a></p>' +
      '<p><b>🎁 שוברי מתנה:</b> כשמישהו קונה שובר, הוא שולח לך וואטסאפ "שילמתי… שובר TT-…". בודקים שהכסף הגיע בביט/פייבוקס, נכנסים לדף ולוחצים "התשלום התקבל" – והשובר נפתח אצלו. ביום הקעקוע לוחצים "סימון שמומש".</p>' +
      '<p><b>מבצע החודש:</b> באותו דף, למטה.</p>' +
      '<p><b>טיפ:</b> לפתוח את הקישור בטלפון ולבחור "הוספה למסך הבית", כדי שיהיה תמיד בהישג יד. לא לשתף אותו – מי שיש לו את הקישור יכול לאשר שוברים ולשנות מבצעים.</p></div>',
    name: 'Tomchu Tattoo – אפליקציה'
  });
  Logger.log(url);
  return url;
}

// סגירת קישור הניהול הישן (?admin=…). מריצים פעם אחת מהעורך, אחרי שתום נכנסה לאזור הניהול באפליקציה.
// בלי מכשיר מחובר הפונקציה לא עושה כלום, כדי שתום לא תינעל בחוץ.
function closeOldAdminLink() {
  var P = PropertiesService.getScriptProperties();
  var live = admTokens_().filter(function (t) { return t.e > Date.now(); }).length;
  if (!P.getProperty('ADM_PASS_HASH') || !live) throw new Error('עוד לא נסגר: קודם תום צריכה להיכנס לאזור הניהול באפליקציה עם סיסמה וקוד מהמייל');
  P.deleteProperty('ADMIN_KEY'); P.setProperty('OLD_LINK_CLOSED', '1');
  Logger.log('✔ הקישור הישן נסגר. מכשירים מחוברים: ' + live);
  return 'closed';
}

function isAdminKey_(k) {
  var key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  return (!!key && String(k) === key) || isAdminToken_(k);
}

function currentPromo_() {
  var raw = PropertiesService.getScriptProperties().getProperty('PROMO');
  return raw ? JSON.parse(raw) : null;
}

function activePromo_() {
  var p = currentPromo_();
  if (!p || !p.active) return null;
  var today = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd');
  if (p.until && p.until < today) return null;
  return { id: p.id, title: p.title, text: p.text, until: p.until, image: p.image || '' };
}

// נקרא מדף הניהול (google.script.run)
function savePromo(key, data) {
  if (!isAdminKey_(key)) throw new Error('אין גישה');
  var title = String(data.title || '').trim().slice(0, 80);
  var text = String(data.text || '').trim().slice(0, 400);
  var until = String(data.until || '').slice(0, 10);
  if (!title) throw new Error('חסרה כותרת');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) throw new Error('חסר תאריך תוקף');
  var old = currentPromo_() || {};
  var image = data.keepImage ? (old.image || '') : '';
  if (data.imageData) {
    var parts = String(data.imageData).split(',');
    var blob = Utilities.newBlob(Utilities.base64Decode(parts[1]), 'image/jpeg', 'מבצע ' + until + '.jpg');
    var it = DriveApp.getFoldersByName(PROMO_FOLDER);
    var folder = it.hasNext() ? it.next() : DriveApp.createFolder(PROMO_FOLDER);
    var f = folder.createFile(blob);
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    image = 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w1080';
  }
  var promo = { id: String(Date.now()), active: true, title: title, text: text, until: until, image: image, savedAt: new Date().toISOString() };
  PropertiesService.getScriptProperties().setProperty('PROMO', JSON.stringify(promo));
  var pushed = data.notify ? sendPush_(promo) : 'skipped';
  return { ok: true, promo: promo, push: pushed };
}

function endPromo(key) {
  if (!isAdminKey_(key)) throw new Error('אין גישה');
  var p = currentPromo_();
  if (p) { p.active = false; PropertiesService.getScriptProperties().setProperty('PROMO', JSON.stringify(p)); }
  return { ok: true };
}

// ---------------------------------------------------------------------
// התראות (שלב 2): OneSignal. המפתחות נשמרים ב־Script properties:
//   ONESIGNAL_APP_ID, ONESIGNAL_API_KEY
// כל עוד הם לא מוגדרים – המבצע מתפרסם בלי התראה.
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// כתיבת טקסט למבצע עם Gemini (מפתח API בהגדרות הסקריפט: GEMINI_API_KEY)
// ---------------------------------------------------------------------
function aiPromptText_(idea, until) {
  return ['את/ה קופירייטר/ית לסטודיו קעקועים קטן ואישי בשם Tomchu Tattoo, של תום גבע באלפי מנשה.',
    'כתוב/י טקסט ל"מבצע החודש" שמופיע באפליקציה של הסטודיו, ונשלח גם כהתראה לטלפון.', '',
    'המבצע: ' + idea, 'בתוקף עד: ' + (until || 'לא צוין'), '',
    'צריך 3 גרסאות שונות זו מזו בסגנון. בכל גרסה:',
    'title – כותרת קליטה, עד 60 תווים',
    'text – תיאור של 2–3 שורות, עד 350 תווים, חם ואישי, בגוף ראשון של תום (לשון נקבה), עם הנעה לפעולה (לקבוע תור בוואטסאפ)', '',
    'חשוב: לכתוב בבירור את כל תנאי המבצע ואת תאריך התוקף, בלי הבטחות מוגזמות ובלי "הכי זול" (חוק הגנת הצרכן). עברית טבעית, אימוג׳י אחד או שניים לכל היותר.'].join('\n');
}

// מוצא את מודלי ה־Flash הזמינים כרגע במפתח (שמות המודלים משתנים מדי פעם)
function aiModels_(apiKey) {
  var list = [];
  try {
    var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
      headers: { 'x-goog-api-key': apiKey }, muteHttpExceptions: true });
    if (res.getResponseCode() === 200) {
      var all = (JSON.parse(res.getContentText()).models || []).filter(function (m) {
        return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0 &&
          /^models\/gemini-\d+(\.\d+)?-flash$/.test(m.name); // רק Flash רגיל ויציב, למשל gemini-3.8-flash
      }).map(function (m) { return m.name; });
      var ver = function (n) { return parseFloat(n.replace(/^models\/gemini-/, '')); };
      all.sort(function (a, b) { return ver(b) - ver(a); }); // הגרסה החדשה ראשונה
      list = list.concat(all.slice(0, 1));
    }
  } catch (e) {}
  list = list.concat(['models/gemini-2.5-flash']);
  return list.filter(function (n, i) { return list.indexOf(n) === i; });
}

// בדיקה מהעורך: בודק אילו מודלים עונים מהר עם המפתח (מריצים ידנית: testGemini)
function testGemini() {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
    headers: { 'x-goog-api-key': apiKey }, muteHttpExceptions: true });
  var names = (JSON.parse(res.getContentText()).models || []).filter(function (m) {
    return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0 &&
      /^models\/gemini-(\d+(\.\d+)?-)?(flash|flash-lite|pro)(-latest)?$/.test(m.name);
  }).map(function (m) { return m.name; });
  names.sort(function (a, b) { return (/lite/.test(b) ? 1 : 0) - (/lite/.test(a) ? 1 : 0); });
  Logger.log('candidates: ' + names.join(', '));
  var started = Date.now();
  names.forEach(function (n) {
    if (Date.now() - started > 240000) return;
    var t = Date.now();
    var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/' + n + ':generateContent', {
      method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': apiKey }, muteHttpExceptions: true,
      payload: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'כתוב כותרת קצרה למבצע קעקועים' }] }] })
    });
    Logger.log(n + ' -> ' + r.getResponseCode() + ' in ' + (Date.now() - t) + 'ms ' + r.getContentText().slice(0, 120).replace(/\s+/g, ' '));
  });
}

function aiWrite(k, d) {
  if (!isAdminKey_(k)) throw new Error('אין הרשאה');
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('Gemini עוד לא מחובר');
  var idea = String((d && d.idea) || '').trim().slice(0, 400);
  if (!idea) throw new Error('כתבי קודם על מה המבצע');
  var until = String((d && d.until) || '').split('-').reverse().join('/');
  var payload = {
    contents: [{ role: 'user', parts: [{ text: aiPromptText_(idea, until) }] }],
    generationConfig: {
      temperature: 0.9,
      responseMimeType: 'application/json',
      responseSchema: { type: 'ARRAY', items: { type: 'OBJECT',
        properties: { title: { type: 'STRING' }, text: { type: 'STRING' } }, required: ['title', 'text'] } }
    }
  };
  // flash-lite עונה מהר גם כשגוגל עמוסים; אחריו גיבויים
  // כשגוגל עמוסים (503) מנסים שוב כמה פעמים לסירוגין – בדרך כלל עובר בניסיון השני/השלישי
  var models = ['models/gemini-flash-lite-latest', 'models/gemini-flash-latest', 'models/gemini-flash-lite-latest', 'models/gemini-flash-latest', 'models/gemini-flash-lite-latest', 'models/gemini-flash-lite-latest'];
  var t0 = Date.now();
  var lastErr = '';
  for (var i = 0; i < models.length && Date.now() - t0 < 45000; i++) {
    if (i > 0) Utilities.sleep(1200 * i);
    // בלי חשיבה ארוכה – טקסט פרסומי קצר צריך תשובה מהירה
    delete payload.generationConfig.thinkingConfig;
    var call = function () {
      return UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/' + models[i] + ':generateContent', {
        method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': apiKey },
        payload: JSON.stringify(payload), muteHttpExceptions: true
      });
    };
    var res = call();
    if (res.getResponseCode() === 400) { delete payload.generationConfig.thinkingConfig; res = call(); }
    var code = res.getResponseCode();
    if (code === 200) {
      var j = JSON.parse(res.getContentText());
      var txt = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts[0].text;
      var arr = JSON.parse(txt || '[]');
      return arr.slice(0, 3).map(function (o) {
        return { title: String(o.title || '').slice(0, 80), text: String(o.text || '').slice(0, 400) };
      });
    }
    lastErr = code;
    console.warn(models[i] + ' -> ' + code + ' ' + res.getContentText().slice(0, 300));
    if (code !== 503 && code !== 429 && code !== 500) break; // מפתח לא תקין – אין טעם לנסות מודל אחר
  }
  throw new Error(lastErr === 429 || lastErr === 503 ? 'Gemini עמוס כרגע אצל גוגל – נסי שוב בעוד כמה דקות, או השתמשי בכפתור "להעתיק ולפתוח את Gemini"' : 'Gemini לא ענה (' + lastErr + ')');
}

function pushKeys_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('ONESIGNAL_APP_ID'), k = props.getProperty('ONESIGNAL_API_KEY');
  return id && k ? { id: id, key: k } : null;
}

function sendPush_(promo) {
  var keys = pushKeys_();
  if (!keys) return 'not-configured';
  var res = UrlFetchApp.fetch('https://api.onesignal.com/notifications', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Key ' + keys.key },
    payload: JSON.stringify({
      app_id: keys.id,
      target_channel: 'push',
      included_segments: ['Total Subscriptions'],
      headings: { en: 'מבצע החודש אצל תום ✦', he: 'מבצע החודש אצל תום ✦' },
      contents: { en: promo.title, he: promo.title },
      data: { promo: promo.id },
      web_url: 'https://emgapps1987-png.github.io/tomchu-tattoo-app/#/promo'
    })
  });
  return res.getResponseCode() < 300 ? 'sent' : 'error ' + res.getResponseCode();
}
