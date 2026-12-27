/**
 * Tomchu Tattoo – סקיצת קעקוע ב־AI ומעבדת הסקיצות (Gemini + Cloudflare)
 * חלק מסקריפט השרת. כל הקבצים בפרויקט חולקים את אותם משתנים ופונקציות.
 */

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
  if (fakePhone_(phone)) return json_({ ok: false, error: 'מספר הטלפון לא נראה תקין' });
  var once = 'sks-' + m.f, cache = CacheService.getScriptCache();
  if (cache.get(once)) return json_({ ok: true });            // כבר נשלחה – לא שולחים שוב
  if (!phoneQuotaOk_('sketch', phone) || !mailOk_('sketch', 12)) return json_({ ok: false, error: 'נשלחו הרבה סקיצות – נסו שוב מאוחר יותר' });
  cache.put(once, '1', 21600);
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
  // רק על סקיצה שקיימת, פעם אחת לכל סקיצה, ועם תקרה. ללקוח תמיד חוזר אותו דבר.
  var m = sketchMeta_(d.id); if (!m) return json_({ ok: true });
  var cache = CacheService.getScriptCache(), once = 'skr-' + m.f;
  if (cache.get(once)) return json_({ ok: true });
  cache.put(once, '1', 21600);
  var file = DriveApp.getFileById(m.f);
  if (file.getName().indexOf('⚑') !== 0) file.setName('⚑ ' + file.getName());
  if (mailOk_('report', 5)) {
    MailApp.sendEmail({ to: EMAIL_TO, subject: '⚑ דיווח על סקיצה מהאפליקציה',
      htmlBody: '<div dir="rtl" style="font-family:Arial">לקוח דיווח על סקיצה כלא ראויה.<br><b>רעיון:</b> ' + esc_(m.idea) + '<br><b>סיבה:</b> ' + esc_(String(d.reason || '').slice(0, 300)) + '<br><a href="' + esc_(file.getUrl()) + '">הסקיצה בדרייב</a></div>' });
  }
  return json_({ ok: true });
}
