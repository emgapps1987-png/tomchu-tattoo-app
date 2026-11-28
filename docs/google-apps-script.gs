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
 * הכל נשאר בחשבון הגוגל של תום. הוראות התקנה: docs/google-apps-script.md
 */

var SCRIPT_VERSION = 32; // 32: מחיקה אוטומטית של הצהרות אחרי 8 שנים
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

// ---------------------------------------------------------------------
// רעיון מקורי – סקיצת קעקוע ב־AI (בחינם: Gemini לניסוח + Cloudflare Workers AI לציור)
// מפתחות בהגדרות הסקריפט: GEMINI_API_KEY, CF_API_TOKEN (ואופציונלי CF_ACCOUNT_ID)
// ---------------------------------------------------------------------
var SKETCH_FOLDER = 'Tomchu – סקיצות';
var SKETCH_PER_DEVICE = 3;   // סקיצות ביום לכל טלפון
var SKETCH_PER_DAY = 80;     // תקרה יומית כוללת (המכסה החינמית של Cloudflare גבוהה יותר)
var SKETCH_STYLES = {
  fine: 'delicate fine line tattoo, thin single-needle black ink lines, minimal shading',
  real: 'black and grey realism, soft smooth shading, detailed',
  mini: 'minimalist tattoo, very simple clean black lines, lots of negative space',
  bng: 'black and grey tattoo design, bold outlines with smooth grey shading'
};
// בכוונה בלי שמות של איברי גוף – אחרת המודל מצייר יד/גב במקום סקיצה על דף
var SKETCH_PLACES = { arm: 'tall narrow vertical layout', hand: 'small compact simple layout', back: 'large wide detailed layout', leg: 'tall vertical layout', ribs: 'tall flowing curved layout' };

function sketchFolder_() {
  var it = DriveApp.getFoldersByName(SKETCH_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(SKETCH_FOLDER);
}

function dayKey_() { return Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyyMMdd'); }

function sketchQuota_(device) {
  var props = PropertiesService.getScriptProperties();
  var cache = CacheService.getScriptCache();
  var dk = dayKey_();
  var dev = 'sk-' + String(device || 'anon').replace(/[^a-z0-9]/gi, '').slice(0, 40) + '-' + dk;
  var used = Number(cache.get(dev) || 0);
  var total = Number(props.getProperty('SKETCH_TOTAL_' + dk) || 0);
  return { devKey: dev, used: used, total: total, dk: dk,
    ok: used < SKETCH_PER_DEVICE && total < SKETCH_PER_DAY,
    left: Math.max(0, SKETCH_PER_DEVICE - used) };
}

function sketchCount_(q) {
  CacheService.getScriptCache().put(q.devKey, String(q.used + 1), 21600 * 4);
  PropertiesService.getScriptProperties().setProperty('SKETCH_TOTAL_' + q.dk, String(q.total + 1));
}

// Gemini: בודק שהבקשה מתאימה ומנסח פרומט באנגלית לסקיצה מקורית
function sketchPlan_(idea, style, place) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  var instr = [
    'You help a tattoo studio turn a customer idea (usually Hebrew) into an image prompt for an ORIGINAL tattoo sketch.',
    'Customer idea: """' + idea + '"""',
    'Return JSON {"allowed": boolean, "reason": string, "subject": string}.',
    'allowed=false if the idea is sexual or nude, hateful or extremist symbols, gore, depicts a minor in any unsafe way, asks for a real identifiable person or celebrity, or asks for a copyrighted character, logo or brand. Otherwise allowed=true.',
    'subject = a short English description (max 35 words) of WHAT to draw and the composition only: the objects, pose and arrangement. Original design, not copied from any artist. Do NOT mention colors, watercolor, paint, background, style or medium (the style is added separately; it is always black ink line art). No text or letters in the image: if the customer wants a name, date or quote, describe an empty decorative banner or space for it instead.',
    'reason = short Hebrew explanation only when allowed=false.'
  ].join('\n');
  var subject = '', allowed = true, reason = '';
  if (apiKey) {
    var payload = { contents: [{ role: 'user', parts: [{ text: instr }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json',
        responseSchema: { type: 'OBJECT', properties: { allowed: { type: 'BOOLEAN' }, reason: { type: 'STRING' }, subject: { type: 'STRING' } }, required: ['allowed', 'subject'] } } };
    var t0 = Date.now();
    for (var i = 0; i < 4 && Date.now() - t0 < 20000; i++) {
      if (i > 0) Utilities.sleep(1000 * i);
      var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent', {
        method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': apiKey },
        payload: JSON.stringify(payload), muteHttpExceptions: true });
      if (res.getResponseCode() === 200) {
        try {
          var j = JSON.parse(res.getContentText());
          var o = JSON.parse(j.candidates[0].content.parts[0].text);
          allowed = o.allowed !== false; reason = String(o.reason || ''); subject = String(o.subject || '');
        } catch (e) {}
        break;
      }
      if ([429, 500, 503].indexOf(res.getResponseCode()) < 0) break;
    }
  }
  if (!subject) { // גיבוי בלי Gemini: תרגום פשוט
    try { subject = LanguageApp.translate(idea, 'iw', 'en'); } catch (e) { subject = idea; }
  }
  var prompt = 'Tattoo flash design artwork, black ink linework on a pure white background. The design: ' + subject + '. ' +
    (SKETCH_STYLES[style] || SKETCH_STYLES.fine) + (SKETCH_PLACES[place] ? ', ' + SKETCH_PLACES[place] : '') +
    '. Flat 2D artwork isolated and centered on pure white background, crisp clean linework, high contrast, original design, without any text or lettering.';
  return { allowed: allowed, reason: reason, prompt: prompt.slice(0, 2000) };
}

function cfAccount_(token) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('CF_ACCOUNT_ID');
  if (id) return id;
  var r = UrlFetchApp.fetch('https://api.cloudflare.com/client/v4/accounts?per_page=5', {
    headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  var j = JSON.parse(r.getContentText() || '{}');
  id = j.result && j.result[0] && j.result[0].id;
  if (!id) throw new Error('Cloudflare: לא נמצא חשבון (' + r.getResponseCode() + ')');
  props.setProperty('CF_ACCOUNT_ID', id);
  return id;
}

function cfDraw_(prompt) {
  var token = PropertiesService.getScriptProperties().getProperty('CF_API_TOKEN');
  if (!token) throw new Error('הציור עוד לא מחובר');
  var acc = cfAccount_(token);
  var res = UrlFetchApp.fetch('https://api.cloudflare.com/client/v4/accounts/' + acc + '/ai/run/@cf/black-forest-labs/flux-1-schnell', {
    method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ prompt: prompt, steps: 6 }), muteHttpExceptions: true });
  var code = res.getResponseCode();
  if (code !== 200) {
    console.warn('cf ' + code + ' ' + res.getContentText().slice(0, 300));
    throw new Error(code === 429 ? 'busy' : 'draw failed');
  }
  var j = JSON.parse(res.getContentText());
  var b64 = j.result && j.result.image;
  if (!b64) throw new Error('draw failed');
  return Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg');
}

// תצוגה מקדימה קטנה בלבד – הקובץ המלא נשאר בדרייב של תום
function sketchPreview_(file) {
  // התמונה הממוזערת של דרייב בגודל 384px (לא הקובץ המלא). ממתינים עד שדרייב מכין אותה.
  var url = 'https://www.googleapis.com/drive/v3/files/' + file.getId() + '?fields=thumbnailLink';
  var auth = { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  for (var i = 0; i < 8; i++) {
    try {
      var link = JSON.parse(UrlFetchApp.fetch(url, auth).getContentText()).thumbnailLink;
      if (link) {
        var r = UrlFetchApp.fetch(link.replace(/=s\d+$/, '') + '=s384', auth);
        var b = r.getBlob();
        if (r.getResponseCode() === 200 && b.getBytes().length > 500 && b.getBytes().length < 120000) {
          return 'data:' + (b.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(b.getBytes());
        }
      }
    } catch (e) {}
    Utilities.sleep(1500);
  }
  return ''; // אף פעם לא מחזירים את התמונה באיכות מלאה
}

// בדיקה מהעורך: מוודא שהחיבור ל־Cloudflare עובד (מריצים ידנית: testSketch)
function testSketch() {
  var token = PropertiesService.getScriptProperties().getProperty('CF_API_TOKEN');
  Logger.log('token set: ' + !!token + ' len ' + (token || '').length);
  var v = UrlFetchApp.fetch('https://api.cloudflare.com/client/v4/user/tokens/verify', { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  Logger.log('verify ' + v.getResponseCode() + ' ' + v.getContentText().slice(0, 200));
  var a = UrlFetchApp.fetch('https://api.cloudflare.com/client/v4/accounts?per_page=5', { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  Logger.log('accounts ' + a.getResponseCode() + ' ' + a.getContentText().replace(/"id":"[0-9a-f]+"/g, '"id":"…"').slice(0, 300));
  var plan = sketchPlan_('קוליברי שותה מפרח לוטוס', 'fine', 'arm');
  Logger.log('plan ' + JSON.stringify(plan).slice(0, 400));
  var t0 = Date.now(); var b = cfDraw_(plan.prompt);
  Logger.log('draw ok ' + b.getBytes().length + ' bytes in ' + (Date.now() - t0) + 'ms');
}

// ---------------------------------------------------------------------
// מעבדת סקיצות (רק עם מפתח הניהול): משווים מודלים והוראות ציור
// ---------------------------------------------------------------------
var TOM_STYLE_ = 'in the signature style of a fine-line tattoo artist: loose, expressive, flowing single-needle strokes, elegant gestural lines that overlap freely, delicate dotwork stippling for soft shading, a few small ink dots as accents, airy negative space, minimalist and poetic, slightly abstract';
var STYLE_V2_ = {
  fine: TOM_STYLE_,
  real: 'black and grey realism tattoo design, smooth soft gradient shading, high detail, strong contrast, clean outer silhouette',
  mini: 'tiny minimalist tattoo, a few clean continuous lines, single line art feel, very simple, lots of empty space',
  bng: 'black and grey tattoo design, confident bold outlines with smooth whip shading and dotwork, balanced composition'
};
var PLACE_V2_ = { arm: 'tall slim vertical composition', hand: 'small compact composition', back: 'large detailed composition with flow', leg: 'tall vertical composition', ribs: 'tall flowing curved composition' };

function sketchPlan2_(idea, style, place) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  var instr = [
    'You are an experienced tattoo designer. A customer described a tattoo idea (usually in Hebrew). Write an English image-generation prompt for an ORIGINAL tattoo flash design that a tattoo artist could trace as a stencil.',
    'Customer idea: """' + idea + '"""',
    'Return JSON {"allowed": boolean, "reason": string, "subject": string}.',
    'allowed=false for sexual or nude content, hate or extremist symbols, gore, anything unsafe involving minors, real identifiable people or celebrities, copyrighted characters, logos or brands. Otherwise true; reason = short Hebrew explanation only when false.',
    'subject = 40-70 English words describing ONLY the design: the main motif and its key visual details, supporting elements that add meaning (botanicals, small symbols, linework flourishes), how the elements are arranged and interlock, focal point, and the silhouette and flow of the whole design. Interpret the meaning of the idea creatively but stay faithful to it (e.g. "family" -> intertwined elements, one per family member).',
    'Never mention colors, paint, paper, background, skin, body parts, photos, people wearing it, pens or tools. No text, letters or numbers in the image; for names or dates describe a small empty banner or space.'
  ].join('\n');
  var o = { allowed: true, reason: '', subject: '' };
  if (apiKey) {
    var payload = { contents: [{ role: 'user', parts: [{ text: instr }] }],
      generationConfig: { temperature: 0.7, responseMimeType: 'application/json',
        responseSchema: { type: 'OBJECT', properties: { allowed: { type: 'BOOLEAN' }, reason: { type: 'STRING' }, subject: { type: 'STRING' } }, required: ['allowed', 'subject'] } } };
    for (var i = 0; i < 4; i++) {
      if (i > 0) Utilities.sleep(1000 * i);
      var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent', {
        method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': apiKey }, payload: JSON.stringify(payload), muteHttpExceptions: true });
      if (res.getResponseCode() === 200) { try { o = JSON.parse(JSON.parse(res.getContentText()).candidates[0].content.parts[0].text); } catch (e) {} break; }
      if ([429, 500, 503].indexOf(res.getResponseCode()) < 0) break;
    }
  }
  var subject = String(o.subject || '') || idea;
  var prompt = 'Tattoo flash design, black ink only on a pure white background, isolated and centered, crisp stencil-ready linework. Design: ' + subject + ' Style: ' +
    (STYLE_V2_[style] || STYLE_V2_.fine) + '. ' + (PLACE_V2_[place] || '') + '. Flat 2D artwork, original, no text or lettering.';
  return { allowed: o.allowed !== false, reason: String(o.reason || ''), prompt: prompt };
}

var CF_MODELS_ = {
  schnell: '@cf/black-forest-labs/flux-1-schnell', klein4: '@cf/black-forest-labs/flux-2-klein-4b', klein9: '@cf/black-forest-labs/flux-2-klein-9b',
  lucid: '@cf/leonardo/lucid-origin', phoenix: '@cf/leonardo/phoenix-1.0'
};

function cfRun_(model, prompt, refs) {
  var token = PropertiesService.getScriptProperties().getProperty('CF_API_TOKEN');
  var acc = cfAccount_(token);
  var url = 'https://api.cloudflare.com/client/v4/accounts/' + acc + '/ai/run/' + CF_MODELS_[model];
  var opt = { method: 'post', headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true };
  if (model === 'klein4' || model === 'klein9') {
    var form = { prompt: prompt, width: '768', height: '1024' };
    (refs || []).forEach(function (u, i) { form['input_image_' + i] = UrlFetchApp.fetch(u).getBlob().setName('ref' + i + '.jpg'); });
    opt.payload = form;
  } else if (model === 'schnell') {
    opt.contentType = 'application/json'; opt.payload = JSON.stringify({ prompt: prompt, steps: 8 });
  } else {
    opt.contentType = 'application/json'; opt.payload = JSON.stringify({ prompt: prompt, width: 1024, height: 1024 });
  }
  var res = UrlFetchApp.fetch(url, opt), code = res.getResponseCode();
  var h = res.getHeaders(), ct = String(h['Content-Type'] || h['content-type'] || '');
  if (code !== 200) throw new Error('cf ' + code + ' ' + res.getContentText().slice(0, 300));
  if (ct.indexOf('image/') === 0) return res.getBlob();
  var j = JSON.parse(res.getContentText());
  var b64 = (j.result && (j.result.image || (j.result.images && j.result.images[0]))) || j.image;
  if (!b64) throw new Error('no image: ' + res.getContentText().slice(0, 200));
  return Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg');
}

// הציור: Flux 2 (klein 4B). בקו עדין – עם שתי עבודות של תום כדוגמה לסגנון. אם נכשל – המודל הישן כגיבוי.
var TOM_REFS_ = ['https://emgapps1987-png.github.io/tomchu-tattoo-app/assets/img/works/work8.jpg', 'https://emgapps1987-png.github.io/tomchu-tattoo-app/assets/img/works/work5.jpg'];
// גיבוי חינמי כשהמכסה של Cloudflare נגמרת
function polliDraw_(prompt) {
  var url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt.slice(0, 1200)) +
    '?model=flux&width=768&height=1024&nologo=true&private=true&safe=true&seed=' + Math.floor(Math.random() * 1e9);
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  var ct = String(res.getHeaders()['Content-Type'] || res.getHeaders()['content-type'] || '');
  if (res.getResponseCode() !== 200 || ct.indexOf('image/') !== 0) throw new Error('polli ' + res.getResponseCode() + ' ' + ct);
  return res.getBlob().setContentType(ct);
}

function sketchDraw2_(prompt, style) {
  var withTom = style === 'fine' || !style;
  var p = withTom ? prompt.replace('Style: ', 'Style: match the linework, line weight and dotwork style of the reference tattoo images (draw a NEW design on a white background, not on skin); ') : prompt;
  try { return cfRun_('klein4', p, withTom ? TOM_REFS_ : null); }
  catch (e) {
    console.warn('klein4: ' + e);
    var e2 = null;
    if (!/4006|daily free allocation/.test(String(e))) { try { return cfRun_('schnell', prompt); } catch (x) { e2 = x; console.warn('schnell: ' + x); } }
    try { return polliDraw_(prompt); } catch (e3) { console.warn('pollinations: ' + e3); }
    var all = String(e) + ' ' + String(e2 || '');
    throw new Error(/4006|daily free allocation/.test(all) ? 'quota' : /429/.test(all) ? 'busy' : 'draw failed');
  }
}

function sketchLab_(d) {
  var key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key || d.key !== key) return json_({ ok: false, error: 'forbidden' });
  if (d.action === 'btr') { // תרגום לבדיקה (כמה טקסטים בבת אחת)
    var langs = { iw: 1, en: 1, ru: 1, ar: 1 };
    if (!langs[d.from] || !langs[d.to]) return json_({ ok: false });
    var items = (d.items || []).slice(0, 400).map(function (x) {
      try { return LanguageApp.translate(String(x).slice(0, 1500), d.from, d.to); } catch (e) { return '!' + e; }
    });
    return json_({ ok: true, items: items });
  }
  if (d.action === 'gmodels' || d.action === 'gimg') {
    var gk = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    if (d.action === 'gmodels') {
      var lr = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': gk }, muteHttpExceptions: true });
      var ms = (JSON.parse(lr.getContentText()).models || []).map(function (m) { return m.name; }).filter(function (n) { return /image|imagen/i.test(n); });
      return json_({ ok: true, models: ms });
    }
    var t1 = Date.now();
    var gr = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + d.model + ':generateContent', {
      method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': gk }, muteHttpExceptions: true,
      payload: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: String(d.prompt || '') }] }], generationConfig: { responseModalities: ['IMAGE', 'TEXT'] } }) });
    var gj = {}; try { gj = JSON.parse(gr.getContentText()); } catch (e) {}
    var parts = (gj.candidates && gj.candidates[0] && gj.candidates[0].content && gj.candidates[0].content.parts) || [];
    var imgp = parts.filter(function (x) { return x.inlineData; })[0];
    if (gr.getResponseCode() !== 200 || !imgp) return json_({ ok: false, code: gr.getResponseCode(), error: gr.getContentText().slice(0, 500) });
    return json_({ ok: true, ms: Date.now() - t1, img: 'data:' + imgp.inlineData.mimeType + ';base64,' + imgp.inlineData.data });
  }
  if (d.action === 'polli') {
    try { var pb = polliDraw_(String(d.prompt || '')); return json_({ ok: true, img: 'data:' + pb.getContentType() + ';base64,' + Utilities.base64Encode(pb.getBytes()) }); }
    catch (e) { return json_({ ok: false, error: String(e) }); }
  }
  if (d.action === 'plan') {
    return json_({ ok: true, v1: sketchPlan_(d.idea, d.style, d.place), v2: sketchPlan2_(d.idea, d.style, d.place) });
  }
  var t0 = Date.now();
  try {
    var b = cfRun_(d.model, String(d.prompt || ''), d.refs);
    return json_({ ok: true, ms: Date.now() - t0, img: 'data:' + (b.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(b.getBytes()) });
  } catch (e) { return json_({ ok: false, error: String(e).slice(0, 400) }); }
}

// פעם ביום: סקיצות שלא נשלחו לתום (בלי ✉ בשם) ונוצרו לפני יותר מ־30 יום עוברות לפח
function sketchCleanup_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SKETCH_CLEAN') === dayKey_()) return;
  props.setProperty('SKETCH_CLEAN', dayKey_());
  var cutoff = Date.now() - 30 * 24 * 3600 * 1000, it = sketchFolder_().getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getName().indexOf('✉') !== 0 && f.getDateCreated().getTime() < cutoff) f.setTrashed(true);
  }
}

function sketchCreate_(d) {
  try { sketchCleanup_(); } catch (e) { console.warn('sketch cleanup: ' + e); }
  var idea = String(d.idea || '').trim().slice(0, 300);
  if (idea.length < 3) return json_({ ok: false, error: 'כתבו קודם מה הרעיון' });
  var q = sketchQuota_(d.device);
  if (!q.ok) return json_({ ok: false, error: q.used >= SKETCH_PER_DEVICE ? 'הגעתם ל־' + SKETCH_PER_DEVICE + ' סקיצות היום. אפשר לחזור מחר, או לשלוח לתום את הרעיון בפנייה.' : 'היום כבר נוצרו הרבה סקיצות – נסו שוב מחר', left: 0 });
  var plan = sketchPlan2_(idea, String(d.style || ''), String(d.place || ''));
  if (!plan.allowed) return json_({ ok: false, error: 'אי אפשר ליצור את הסקיצה הזו' + (plan.reason ? ': ' + plan.reason : '.') + ' נסו רעיון אחר.', left: q.left });
  var blob;
  try { blob = sketchDraw2_(plan.prompt, String(d.style || 'fine')); }
  catch (e) {
    console.warn('sketch draw: ' + e); return json_({ ok: false, error: String(e.message) === 'quota' ? 'היום כבר נוצרו הרבה סקיצות והמכסה היומית נגמרה – נסו שוב מחר, או שלחו לתום את הרעיון ב"פנייה לתום".' : String(e.message) === 'busy' ? 'הציור עמוס כרגע – נסו שוב בעוד דקה' : 'לא הצלחנו לצייר כרגע – נסו שוב', left: q.left }); }
  sketchCount_(q);
  var id = Utilities.getUuid().replace(/-/g, '');
  var when = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd HHmm');
  var file = sketchFolder_().createFile(blob.setName('סקיצה ' + when + ' ' + id.slice(0, 6) + '.jpg'));
  file.setDescription('רעיון: ' + idea + '\nסגנון: ' + (d.style || '') + ' · מיקום: ' + (d.place || '') + '\nפרומט: ' + plan.prompt);
  CacheService.getScriptCache().put('skf-' + id, JSON.stringify({ f: file.getId(), idea: idea, style: d.style || '', place: d.place || '' }), 21600);
  return json_({ ok: true, id: id, preview: sketchPreview_(file), left: Math.max(0, q.left - 1) });
}

function sketchMeta_(id) {
  var raw = CacheService.getScriptCache().get('skf-' + String(id || '').replace(/[^a-f0-9]/gi, ''));
  return raw ? JSON.parse(raw) : null;
}

function sketchSend_(d) {
  var m = sketchMeta_(d.id);
  if (!m) return json_({ ok: false, error: 'הסקיצה פגה – צרו אותה שוב' });
  var name = String(d.name || '').trim().slice(0, 60), phone = String(d.phone || '').replace(/[^\d+\-\s]/g, '').slice(0, 20);
  if (!name || phone.replace(/\D/g, '').length < 9) return json_({ ok: false, error: 'צריך שם וטלפון' });
  var file = DriveApp.getFileById(m.f);
  var wa = 'https://wa.me/972' + phone.replace(/\D/g, '').replace(/^0/, '');
  var esc = function (x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var html = '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6">' +
    '<h2 style="margin:0 0 8px">✨ סקיצה חדשה מהאפליקציה – ' + esc(name) + '</h2>' +
    '<p style="margin:0"><b>הרעיון:</b> ' + esc(m.idea) + '<br><b>סגנון:</b> ' + esc(m.style) + ' · <b>מיקום:</b> ' + esc(m.place) + '<br><b>טלפון:</b> ' + esc(phone) + '</p>' +
    '<p><a href="' + wa + '">וואטסאפ ל' + esc(name) + '</a> · <a href="' + file.getUrl() + '">לפתוח בדרייב</a></p>' +
    '<p style="color:#777;font-size:13px">הסקיצה המלאה מצורפת. הלקוח ראה רק טיוטה קטנה עם סימן מים. נוצר בעזרת AI.</p></div>';
  MailApp.sendEmail({ to: EMAIL_TO, subject: '✨ סקיצה חדשה מהאפליקציה – ' + name, htmlBody: html, attachments: [file.getBlob()] });
  file.setDescription(file.getDescription() + '\nנשלח ע״י: ' + name + ' · ' + phone);
  if (file.getName().indexOf('✉') !== 0) file.setName('✉ ' + file.getName()); // נשלח – לא נמחק אוטומטית
  return json_({ ok: true });
}

function sketchReport_(d) {
  var m = sketchMeta_(d.id);
  var why = String(d.reason || '').slice(0, 300);
  var link = m ? DriveApp.getFileById(m.f).getUrl() : '(לא נמצא)';
  MailApp.sendEmail({ to: EMAIL_TO, subject: '⚑ דיווח על סקיצה מהאפליקציה',
    htmlBody: '<div dir="rtl" style="font-family:Arial">לקוח דיווח על סקיצה כלא ראויה.<br><b>רעיון:</b> ' + (m ? m.idea : '') + '<br><b>סיבה:</b> ' + why + '<br><a href="' + link + '">הסקיצה בדרייב</a></div>' });
  if (m) DriveApp.getFileById(m.f).setName('⚑ ' + DriveApp.getFileById(m.f).getName());
  return json_({ ok: true });
}

// תמונות מהאפליקציה (השראה לפנייה / הדמיה על הגוף) – נשלחות לתום במייל, והלקוח פותח וואטסאפ ישר אליה
var PHOTO_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
function photos_(d) {
  var imgs = (Array.isArray(d.images) ? d.images : []).filter(function (x) { return PHOTO_RE.test(String(x)); }).slice(0, 4);
  var ref = String(d.ref || '').replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (!imgs.length || !ref) return json_({ ok: false, error: 'missing' });
  var what = d.what === 'tryon' ? 'הדמיה על הגוף' : 'תמונות השראה לפנייה';
  var name = cell_(String(d.name || '').slice(0, 60)), phone = cell_(String(d.phone || '').replace(/[^\d+\- ]/g, '').slice(0, 20));
  var when = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd/MM/yyyy HH:mm');
  var att = imgs.map(function (x, i) { return Utilities.newBlob(Utilities.base64Decode(x.split(',')[1]), 'image/jpeg', ref + '-' + (i + 1) + '.jpg'); });
  var esc = function (x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var html = '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px">' +
    '<p><b>' + what + '</b> · מספר <b>#' + ref + '</b> · ' + when + '</p>' +
    (name ? '<p>שם: ' + esc(name) + '</p>' : '') + (phone ? '<p>טלפון: ' + esc(phone) + '</p>' : '') +
    '<p>הלקוח/ה פתח/ה וואטסאפ אלייך עם אותו מספר (#' + ref + '), כדי שתדעי לאיזו שיחה זה שייך.</p>' +
    att.map(function (b, i) { return '<p><img src="cid:img' + i + '" style="max-width:100%;border-radius:8px"></p>'; }).join('') + '</div>';
  var inline = {}; att.forEach(function (b, i) { inline['img' + i] = b; });
  MailApp.sendEmail({ to: EMAIL_TO, subject: '📷 ' + what + ' #' + ref + (name ? ' – ' + name : ''), htmlBody: html, inlineImages: inline, attachments: att });
  return json_({ ok: true });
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
  var c = CacheService.getScriptCache(), k = 'q-' + kind + '-' + d, n = Number(c.get(k) || 0) + 1;
  c.put(k, String(n), 21600); return n <= 3;
}
// רובוט: מילא את השדה הנסתר, או שלח מהר מדי (פחות מ־8 שניות במסך)
function botLike_(d) { return !!(d && d.hp) || (d && typeof d.ms === 'number' && d.ms < 8000); }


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

function doPost(e) {
  try {
    var body = (e && e.postData && e.postData.contents) || '';
    if (body.length > MAX_BODY) return json_({ ok: false, error: 'too large' });
    var d = JSON.parse(body);
    if (d.kind === 'sketch') return sketchCreate_(d);
    if (d.kind === 'sketchSend') return sketchSend_(d);
    if (d.kind === 'sketchReport') return sketchReport_(d);
    if (d.kind === 'sketchLab') return sketchLab_(d);
    if (!rateOk_()) return json_({ ok: false, error: 'busy' });
    // שליחה של רובוט – מחזירים "הצליח" בלי לעשות כלום, כדי לא ללמד אותו מה נחסם
    if ((d.kind === 'health' || d.kind === 'gift' || d.kind === 'photos') && botLike_(d)) return json_({ ok: true });
    if (d.kind === 'health' || d.kind === 'gift') {
      if (fakePhone_(d.phone)) return json_({ ok: false, error: 'bad phone' });
      if (!phoneQuotaOk_(d.kind, d.phone)) return json_({ ok: false, error: 'too many' });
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
    MailApp.sendEmail({
      to: EMAIL_TO,
      subject: subject,
      htmlBody: html + '<p style="direction:rtl;font-family:Arial">הקובץ נשמר גם בדרייב: <a href="' + file.getUrl() + '">פתיחה</a></p>',
      attachments: [pdf, sigBlob],
      name: 'Tomchu Tattoo – אפליקציה'
    });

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
    sheet_(head.map(cell_)).appendRow(row);

    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server error' });
  }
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

function folder_() {
  var it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function sheet_(head) {
  // מחפשים רק גיליונות (הסקריפט עצמו יכול להיקרא באותו שם)
  var files = DriveApp.getFilesByType(MimeType.GOOGLE_SHEETS), file = null;
  while (files.hasNext()) { var f = files.next(); if (f.getName() === SHEET_NAME && !f.isTrashed()) { file = f; break; } }
  var ss = file ? SpreadsheetApp.open(file) : SpreadsheetApp.create(SHEET_NAME);
  var sh = ss.getSheets()[0];
  if (sh.getLastRow() === 0) { sh.setFrozenRows(1); sh.setRightToLeft(true); }
  // שורת הכותרות תמיד תואמת לטופס הנוכחי
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}


// =====================================================================
// מבצע החודש
// =====================================================================
var PROMO_FOLDER = 'Tomchu – מבצעים';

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
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  }
  return HtmlService.createHtmlOutput('<p dir="rtl" style="font-family:Arial">Tomchu Tattoo</p>');
}

// הפעלה חד־פעמית מהעורך: יוצר מפתח ניהול ושולח לתום את הקישור לדף הניהול
function setupPromoAdmin() {
  var props = PropertiesService.getScriptProperties();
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

function isAdminKey_(k) {
  var key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  return !!key && String(k) === key;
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

// עזרה בכתיבה עם Gemini – בונה הנחיה מוכנה, מעתיקה אותה ופותחת את Gemini
var AI_JS_ = [
  'function aiPrompt(){',
  '  var idea=document.getElementById("ai-idea").value.trim()||document.getElementById("text").value.trim()||document.getElementById("title").value.trim();',
  '  var u=document.getElementById("until").value;var until=u?u.split("-").reverse().join("/"):"(עוד לא נקבע)";',
  '  return ["את/ה קופירייטר/ית לסטודיו קעקועים קטן ואישי בשם Tomchu Tattoo, של תום גבע באלפי מנשה.",',
  '    "כתוב/י טקסט ל\\"מבצע החודש\\" שמופיע באפליקציה של הסטודיו, ונשלח גם כהתראה לטלפון.","",',
  '    "המבצע: "+(idea||"[לכתוב כאן מה המבצע]"),"בתוקף עד: "+until,"",',
  '    "צריך 3 גרסאות שונות. בכל גרסה:",',
  '    "1. כותרת – עד 60 תווים, קליטה",',
  '    "2. תיאור – 2–3 שורות, עד 350 תווים, חם ואישי, בגוף ראשון של תום (לשון נקבה), עם הנעה לפעולה (לקבוע תור בוואטסאפ)","",',
  '    "חשוב: לכתוב בבירור את כל תנאי המבצע ואת תאריך התוקף, בלי הבטחות מוגזמות ובלי \\"הכי זול\\" (חוק הגנת הצרכן). עברית טבעית, אימוג׳י אחד או שניים לכל היותר."].join("\\n");',
  '}',
  'function aiDone(ok){document.getElementById("ai-msg").innerHTML=ok?"✔ ההנחיה הועתקה. ב־Gemini לוחצים בתיבת הכתיבה, <b>מדביקים</b> ושולחים. את הגרסה שאהבת מעתיקים לשדות הכותרת והתיאור למעלה.":"לא הצלחתי להעתיק אוטומטית – פתחי את \\"מה נשלח ל־Gemini?\\", העתיקי את הטקסט והדביקי ב־Gemini.";}',
  'function aiRefresh(){document.getElementById("ai-prompt").value=aiPrompt();}',
  'function aiCopyOld(t){var ta=document.createElement("textarea");ta.value=t;ta.setAttribute("readonly","");ta.style.position="fixed";ta.style.top="0";ta.style.opacity="0";document.body.appendChild(ta);ta.select();var ok=false;try{ok=document.execCommand("copy");}catch(e){}document.body.removeChild(ta);return ok;}',
  '(function(){',
  '  ["ai-idea","title","text","until"].forEach(function(i){document.getElementById(i).addEventListener("input",aiRefresh);});aiRefresh();',
  '  document.getElementById("ai-go").addEventListener("click",function(){aiRefresh();var t=document.getElementById("ai-prompt").value;',
  '    var ok=aiCopyOld(t);if(!ok&&navigator.clipboard){navigator.clipboard.writeText(t).then(function(){aiDone(true);},function(){});}',
  '    aiDone(ok);var w=window.open("https://gemini.google.com/app","_blank");',
  '    if(!w){document.getElementById("ai-msg").innerHTML+=" <a href=\\"https://gemini.google.com/app\\" target=\\"_blank\\" rel=\\"noopener\\">לפתיחת Gemini</a>";}',
  '  });',
  'var aw=document.getElementById("ai-write");if(aw){aw.addEventListener("click",function(){',
  '  var idea=document.getElementById("ai-idea").value.trim()||document.getElementById("text").value.trim();var out=document.getElementById("ai-out");var msg=document.getElementById("ai-msg");',
  '  if(!idea){msg.textContent="כתבי קודם במילים שלך על מה המבצע.";document.getElementById("ai-idea").focus();return;}',
  '  aw.disabled=true;aw.textContent="Gemini כותב…";msg.textContent="";out.innerHTML="";',
  '  google.script.run.withSuccessHandler(function(list){aw.disabled=false;aw.textContent="✨ עוד הצעות";',
  '    if(!list||!list.length){msg.textContent="לא התקבלו הצעות, נסי שוב.";return;}msg.textContent="בחרי גרסה – היא תיכנס לשדות למעלה, ואפשר לערוך לפני שמפרסמים.";',
  '    list.forEach(function(o){var c=document.createElement("div");c.style.cssText="padding:12px 14px;border-radius:12px;background:#17141A;border:1px solid #4A3F50;display:flex;flex-direction:column;gap:6px";',
  '      var b=document.createElement("b");b.textContent=o.title;var p=document.createElement("div");p.style.cssText="line-height:1.5;white-space:pre-line";p.textContent=o.text;',
  '      var u=document.createElement("button");u.type="button";u.className="sec";u.textContent="להשתמש בזה";u.addEventListener("click",function(){document.getElementById("title").value=o.title;document.getElementById("text").value=o.text;aiRefresh();document.getElementById("title").scrollIntoView({behavior:"smooth",block:"center"});msg.textContent="✔ הטקסט הוכנס לשדות למעלה.";});',
  '      c.appendChild(b);c.appendChild(p);c.appendChild(u);out.appendChild(c);});})',
  '  .withFailureHandler(function(err){aw.disabled=false;aw.textContent="✨ לכתוב לי עם Gemini";msg.textContent="שגיאה: "+err.message;})',
  '  .aiWrite(KEY,{idea:idea,until:document.getElementById("until").value});});}',
  '})();'
].join('\n');

var ADMIN_HTML_ = '<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><base target="_top">' +
'<style>' +
'*{box-sizing:border-box}body{margin:0;background:#0B0A0D;color:#F4EFF4;font-family:Arial,sans-serif;font-size:16px}' +
'main{max-width:520px;margin:0 auto;padding:20px 18px 40px;display:flex;flex-direction:column;gap:16px}' +
'h1{margin:0;font-size:24px}.kick{color:#8FD3C8;font-weight:700;font-size:13px}' +
'label{font-weight:700;font-size:15px;display:block;margin-bottom:6px}' +
'input[type=text],input[type=date],textarea{width:100%;min-height:50px;border-radius:12px;border:1.5px solid #4A3F50;background:#17141A;color:#F4EFF4;padding:12px 14px;font:inherit}' +
'textarea{min-height:96px;resize:vertical;line-height:1.5}' +
'.row{display:flex;gap:10px;align-items:center}.muted{color:#B3A8B6;font-size:13.5px;line-height:1.5}' +
'.check{display:flex;gap:12px;align-items:center;min-height:56px;padding:0 14px;border-radius:14px;background:#17141A;border:1px solid #2C2530}' +
'.check input{width:22px;height:22px;accent-color:#D97AD6}' +
'button{font:inherit;cursor:pointer}.pri{height:54px;border-radius:14px;border:0;background:#A0179C;color:#fff;font-weight:700;font-size:17px}' +
'.sec{height:46px;border-radius:14px;border:1.5px solid #4A3F50;background:transparent;color:#F4EFF4}' +
'.cur{padding:14px;border-radius:14px;background:#211A26;border:1px solid #4A3F50}.cur img{max-width:100%;border-radius:10px;margin-top:8px}' +
'#msg{min-height:22px;font-weight:700}#prev{max-width:100%;border-radius:12px;display:none;margin-top:8px}' +
':focus-visible{outline:3px solid #8AB4FF;outline-offset:2px}' +
'</style></head><body><main>' +
'<div><div class="kick">דף ניהול – רק לתום</div><h1>דף ניהול</h1></div>' +
'<section class="cur" aria-labelledby="gv-h" style="display:flex;flex-direction:column;gap:12px">' +
'<h2 id="gv-h" style="margin:0;font-size:19px">🎁 שוברי מתנה</h2>' +
'<p class="muted" style="margin:0">כשמגיעה וואטסאפ "שילמתי… שובר TT-…" – בודקים שהכסף הגיע בביט/פייבוקס ולוחצים "התשלום התקבל".</p>' +
'<div class="row"><input type="text" id="gv-code" dir="ltr" placeholder="TT-XXXXXX" aria-label="קוד שובר" style="text-transform:uppercase"><button class="sec" type="button" id="gv-find" style="padding:0 16px">חיפוש</button></div>' +
'<div id="gv-list" aria-live="polite"><p class="muted">טוען…</p></div><p id="gv-msg" role="status" class="muted" style="margin:0"></p>' +
'</section>' +
'<h2 style="margin:8px 0 0;font-size:21px">מבצע החודש</h2>' +
'<div id="current" class="cur" aria-live="polite"></div>' +
'<form id="f" class="col" style="display:flex;flex-direction:column;gap:14px">' +
'<div><label for="title">כותרת</label><input type="text" id="title" maxlength="80" required placeholder="למשל: 15% הנחה על קעקוע ראשון"></div>' +
'<div><label for="text">מה המבצע?</label><textarea id="text" maxlength="400" placeholder="2–3 שורות על המבצע"></textarea></div>' +
'<div><label for="until">בתוקף עד</label><input type="date" id="until" required></div>' +
'<div><label for="img">תמונה (לא חובה)</label><input type="file" id="img" accept="image/*"><img id="prev" alt="תצוגה מקדימה"></div>' +
'<label class="check"><input type="checkbox" id="keep" checked> <span>להשאיר את התמונה של המבצע הקודם (אם לא בחרת חדשה)</span></label>' +
'<label class="check"><input type="checkbox" id="notify" <?= pushReady ? "checked" : "disabled" ?>> <span><b>לשלוח התראה עכשיו</b><br><span class="muted"><?= pushReady ? "לכל מי שאישר התראות – פעם אחת" : "ההתראות עוד לא מחוברות (שלב 2)" ?></span></span></label>' +
'<button class="pri" type="submit">לפרסם את המבצע</button>' +
'<button class="sec" type="button" id="end">להוריד את המבצע</button>' +
'<p id="msg" role="status"></p>' +
'<p class="muted"><b>חשוב לפי חוק:</b> לכתוב בתיאור את כל התנאים (למשל "לקעקוע ראשון בלבד", "לא כולל כיסוי"). אחרי תאריך התוקף המבצע יורד לבד. כל מי שנכנס לאפליקציה רואה את החלון פעם אחת לכל מבצע.</p>' +
'</form>' +
'<section class="cur" aria-labelledby="ai-h" style="display:flex;flex-direction:column;gap:12px">' +
'<h2 id="ai-h" style="margin:0;font-size:19px">✨ עזרה בכתיבה עם Gemini</h2>' +
'<p class="muted" style="margin:0">כותבים במילים פשוטות מה המבצע. Gemini יציע כותרת וטקסט פרסומי, ואת מה שאהבת מעתיקים לשדות למעלה.</p>' +
'<div><label for="ai-idea">על מה המבצע? (במילים שלך)</label><textarea id="ai-idea" maxlength="300" placeholder="למשל: 15% הנחה על קעקוע ראשון, רק עד סוף החודש, לא כולל כיסויים"></textarea></div>' +
'<? if (aiReady) { ?><button class="pri" type="button" id="ai-write" style="background:#1A73E8">✨ לכתוב לי עם Gemini</button><div id="ai-out" style="display:flex;flex-direction:column;gap:10px"></div>' +
'<button class="sec" type="button" id="ai-go">או: להעתיק ולפתוח את Gemini</button><? } else { ?>' +
'<button class="pri" type="button" id="ai-go" style="background:#1A73E8">להעתיק ולפתוח את Gemini</button><? } ?>' +
'<p id="ai-msg" class="muted" role="status" style="margin:0"></p>' +
'<details><summary class="muted" style="cursor:pointer">מה נשלח ל־Gemini?</summary><textarea id="ai-prompt" readonly style="margin-top:8px;min-height:160px;font-size:14px"></textarea></details>' +
'</section></main>' +
'<script>' +
AI_JS_ +
'var KEY=<?!= JSON.stringify(key) ?>;var CUR=<?!= promoJson ?>;var imgData=null;' +
'function $(i){return document.getElementById(i)}' +
'function showCur(p){var c=$("current");if(!p||!p.active){c.innerHTML="<b>אין מבצע פעיל כרגע.</b>";return;}' +
'var d=p.until.split("-").reverse().join("/");c.innerHTML="<div class=\\"muted\\">המבצע הפעיל עכשיו</div><b></b><div class=\\"muted\\"></div>"+(p.image?"<img alt=\\"\\">":"");' +
'c.querySelector("b").textContent=p.title;c.querySelectorAll(".muted")[1].textContent="בתוקף עד "+d;if(p.image)c.querySelector("img").src=p.image;}' +
'var GV=[];function gvEsc(t){return String(t).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}' +
'function gvShow(list,only){GV=list||GV;var q=only?String(only).trim().toUpperCase():"";var L=GV.filter(function(g){return !q||g.code===q});var el=$("gv-list");' +
'if(!L.length){el.innerHTML="<p class=\\"muted\\">"+(q?"לא נמצא שובר ממתין או פעיל עם הקוד הזה.":"אין שוברים ממתינים.")+"</p>";return;}' +
'el.innerHTML=L.map(function(g){var p=g.status==="pending";return "<div class=\\"cur\\" style=\\"display:flex;flex-direction:column;gap:8px;background:#17141A\\"><div><b dir=\\"ltr\\">"+gvEsc(g.code)+"</b> · ₪"+g.amount+" · "+(p?"<span style=\\"color:#F0B860\\">ממתין לתשלום</span>":"<span style=\\"color:#5FD39A\\">פעיל</span>")+"</div><div class=\\"muted\\">מ"+gvEsc(g.from)+" ("+gvEsc(g.phone)+") ל"+gvEsc(g.to)+" · "+gvEsc(g.pay)+" · "+gvEsc(g.created)+"</div><div class=\\"row\\" style=\\"flex-wrap:wrap\\">"+(p?"<button class=\\"pri\\" style=\\"height:46px;padding:0 16px;background:#13A076\\" data-c=\\""+g.code+"\\" data-a=\\"ok\\">✔ התשלום התקבל</button><button class=\\"sec\\" style=\\"padding:0 14px\\" data-c=\\""+g.code+"\\" data-a=\\"cancel\\">ביטול</button>":"<button class=\\"sec\\" style=\\"padding:0 14px\\" data-c=\\""+g.code+"\\" data-a=\\"used\\">סימון שמומש</button>")+"</div></div>"}).join("");}' +
'$("gv-list").addEventListener("click",function(e){var b=e.target.closest("button[data-a]");if(!b)return;var a=b.getAttribute("data-a"),c=b.getAttribute("data-c");if(a==="cancel"&&!confirm("לבטל את השובר "+c+"?"))return;b.disabled=true;$("gv-msg").textContent="שומר…";' +
'google.script.run.withSuccessHandler(function(l){gvShow(l,$("gv-code").value);$("gv-msg").textContent={ok:"✔ השובר הופעל – הקונה יראה אותו פתוח באפליקציה",used:"✔ סומן שמומש",cancel:"השובר בוטל"}[a];}).withFailureHandler(function(err){b.disabled=false;$("gv-msg").textContent="שגיאה: "+err.message;}).giftAdminSet(KEY,c,a);});' +
'$("gv-find").addEventListener("click",function(){gvShow(null,$("gv-code").value)});$("gv-code").addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();gvShow(null,$("gv-code").value)}});' +
'google.script.run.withSuccessHandler(function(l){gvShow(l)}).withFailureHandler(function(err){$("gv-list").innerHTML="";$("gv-msg").textContent="שגיאה: "+err.message;}).giftAdminList(KEY);' +
'showCur(CUR);if(CUR){$("title").value=CUR.title||"";$("text").value=CUR.text||"";$("until").value=CUR.until||"";}' +
'$("img").addEventListener("change",function(e){var f=e.target.files[0];if(!f)return;var r=new FileReader();r.onload=function(){var im=new Image();im.onload=function(){var s=Math.min(1,1080/Math.max(im.width,im.height));var cv=document.createElement("canvas");cv.width=Math.round(im.width*s);cv.height=Math.round(im.height*s);cv.getContext("2d").drawImage(im,0,0,cv.width,cv.height);imgData=cv.toDataURL("image/jpeg",0.85);$("prev").src=imgData;$("prev").style.display="block";};im.src=r.result;};r.readAsDataURL(f);});' +
'$("f").addEventListener("submit",function(e){e.preventDefault();var b=e.submitter||document.querySelector(".pri");b.disabled=true;$("msg").textContent="מפרסם…";' +
'google.script.run.withSuccessHandler(function(r){b.disabled=false;CUR=r.promo;showCur(CUR);imgData=null;' +
'$("msg").textContent="✔ המבצע פורסם"+(r.push==="sent"?" ונשלחה התראה":r.push==="not-configured"||r.push==="skipped"?"":" (ההתראה לא נשלחה: "+r.push+")");})' +
'.withFailureHandler(function(err){b.disabled=false;$("msg").textContent="שגיאה: "+err.message;})' +
'.savePromo(KEY,{title:$("title").value,text:$("text").value,until:$("until").value,imageData:imgData,keepImage:$("keep").checked,notify:$("notify").checked});});' +
'$("end").addEventListener("click",function(){if(!confirm("להוריד את המבצע מהאפליקציה?"))return;google.script.run.withSuccessHandler(function(){if(CUR)CUR.active=false;showCur(CUR);$("msg").textContent="✔ המבצע הורד";}).endPromo(KEY);});' +
'</script></body></html>';


// =====================================================================
// שוברי מתנה: הקונה ממלא פרטים באפליקציה ומעביר בביט/פייבוקס.
// השובר נוצר "ממתין"; הקונה שולח לתום וואטסאפ מהמספר שלו, ותום מאשרת בדף הניהול אחרי שראתה את הכסף.
// כל השוברים בגיליון "Tomchu – שוברי מתנה". הקוד הוא הסוד – בלי הקוד אי אפשר לראות שובר.
// =====================================================================
var GIFT_SHEET = 'Tomchu – שוברי מתנה';
var GIFT_MIN = 200;
var GIFT_YEARS = 5; // לפי חוק הגנת הצרכן: שובר בסכום כספי בתוקף לפחות 5 שנים
var GIFT_HEAD = ['קוד', 'נוצר', 'סטטוס', 'סכום', 'ממי', 'טלפון הקונה', 'למי', 'טלפון המקבל/ת', 'הקדשה', 'עיצוב', 'תשלום', 'אושר', 'מומש', 'בתוקף עד'];
var GIFT_STATUS = { pending: 'ממתין לתשלום', active: 'פעיל', used: 'מומש', cancel: 'בוטל' };
var GIFT_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function giftSheet_() {
  var files = DriveApp.getFilesByType(MimeType.GOOGLE_SHEETS), file = null;
  while (files.hasNext()) { var f = files.next(); if (f.getName() === GIFT_SHEET && !f.isTrashed()) { file = f; break; } }
  var ss = file ? SpreadsheetApp.open(file) : SpreadsheetApp.create(GIFT_SHEET);
  var sh = ss.getSheets()[0];
  if (sh.getLastRow() === 0) { sh.setFrozenRows(1); sh.setRightToLeft(true); sh.getRange(1, 1, 1, GIFT_HEAD.length).setValues([GIFT_HEAD]).setFontWeight('bold'); }
  return sh;
}
function giftFind_(code) {
  if (!/^TT-[A-Z0-9]{6}$/.test(code)) return null;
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
  var pay = d.pay === 'pbx' ? 'פייבוקס' : 'ביט';
  var design = [0, 1, 2].indexOf(Number(d.design)) >= 0 ? Number(d.design) : 0;
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sh = giftSheet_(), code;
    var used = {}; if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { used[r[0]] = 1; });
    do { code = 'TT-'; for (var i = 0; i < 6; i++) code += GIFT_ABC.charAt(Math.floor(Math.random() * GIFT_ABC.length)); } while (used[code]);
    var tz = 'Asia/Jerusalem', now = new Date(), until = new Date(now.getTime()); until.setFullYear(until.getFullYear() + GIFT_YEARS);
    var row = [code, Utilities.formatDate(now, tz, 'dd/MM/yyyy HH:mm'), GIFT_STATUS.pending, amount, cell_(from), "'" + phone, cell_(to), "'" + toPhone, cell_(msg), design, pay, '', '', Utilities.formatDate(until, tz, 'yyyy-MM-dd')];
    sh.appendRow(row);
  } finally { lock.releaseLock(); }
  // בלי מייל: הקונה שולח לתום וואטסאפ מהמספר שלו (זה האימות), ותום מאשרת בדף הניהול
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
      amount: Number(v[3]), from: String(v[4]), phone: String(v[5]), to: String(v[6]), pay: String(v[10]) };
  }).filter(function (g) { return g.status === 'pending' || g.status === 'active'; }).reverse().slice(0, 40);
}
function giftAdminSet(key, code, act) {
  if (!isAdminKey_(key)) throw new Error('אין גישה');
  var g = giftFind_(String(code).trim().toUpperCase()); if (!g) throw new Error('השובר לא נמצא');
  var to = { ok: 'active', used: 'used', cancel: 'cancel' }[act]; if (!to) throw new Error('פעולה לא מוכרת');
  var now = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd/MM/yyyy HH:mm');
  g.sh.getRange(g.row, 3).setValue(GIFT_STATUS[to]);
  if (to === 'active') g.sh.getRange(g.row, 12).setValue(now);
  if (to === 'used') g.sh.getRange(g.row, 13).setValue(now);
  return giftAdminList(key);
}

function giftPublic_(code) {
  var g = giftFind_(code); if (!g) return { ok: false, error: 'not found' };
  var v = g.v, until = v[13] instanceof Date ? Utilities.formatDate(v[13], 'Asia/Jerusalem', 'yyyy-MM-dd') : String(v[13]);
  var status = giftKey_(v[2]) || 'pending';
  if (status === 'active' && until < Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd')) status = 'expired';
  return { ok: true, code: code, status: status, amount: Number(v[3]), from: String(v[4]), to: String(v[6]), msg: String(v[8]), design: Number(v[9]) || 0, until: until };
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


// =====================================================================
// סביבון חנוכה (אתר): סיבוב אחד לכל טלפון, נשמר בגיליון "סביבון חנוכה"
// =====================================================================
var DREIDEL = { from: '2026-12-04', to: '2026-12-12', weights: [45, 30, 20, 5],
  prizes: ['נ · 20% הנחה', 'ג · 30% הנחה', 'ה · 40% הנחה', 'פ · קעקוע שני מתנה'], sheet: 'סביבון חנוכה' };
function dreidel_(tel) {
  tel = tel.replace(/\D/g, '');
  if (!/^05\d{8}$/.test(tel)) return json_({ ok: false, error: 'tel' });
  var today = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd');
  if (today < DREIDEL.from || today > DREIDEL.to) return json_({ ok: false, closed: true });
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var files = DriveApp.getFilesByType(MimeType.GOOGLE_SHEETS), file = null;
    while (files.hasNext()) { var f = files.next(); if (f.getName() === DREIDEL.sheet && !f.isTrashed()) { file = f; break; } }
    var ss = file ? SpreadsheetApp.open(file) : SpreadsheetApp.create(DREIDEL.sheet), sh = ss.getSheets()[0];
    if (sh.getLastRow() === 0) { sh.setRightToLeft(true); sh.setFrozenRows(1); sh.appendRow(['טלפון', 'זכייה', 'קוד', 'תאריך', 'מומש?']); sh.getRange(1, 1, 1, 5).setFontWeight('bold'); }
    var n = sh.getLastRow();
    if (n > 1) {
      var rows = sh.getRange(2, 1, n - 1, 3).getValues();
      for (var i = 0; i < rows.length; i++) if (String(rows[i][0]).replace(/\D/g, '').replace(/^5/, '05') === tel) return json_({ ok: true, k: Number(rows[i][2]), again: true });
    }
    var r = Math.random() * 100, k = 0;
    for (var j = 0; j < 4; j++) { if ((r -= DREIDEL.weights[j]) < 0) { k = j; break; } }
    sh.appendRow(["'" + tel, DREIDEL.prizes[k], k, today, '']);
    return json_({ ok: true, k: k, again: false });
  } finally { lock.releaseLock(); }
}
