import { W } from './ideas.js';
import { $, announce, binders, busy, busyScreen, goWa, isNative, views, waLink } from './core.js';
import { render } from './router.js';
import { CONFIG } from '../content.js';
import { photoRef, sendPhotosToTom, shrinkImage } from './contact.js';

// הכול קורה בטלפון: התמונות לא נשלחות לשום שרת.
// ---------------------------------------------------------------------
const tryState = { body: null, src: null, ink: null, x: 0.5, y: 0.5, size: 0.45, rot: 0, clean: 200, fade: 0.85 };

function loadImageFile(file) {
  return new Promise((ok, bad) => {
    if (!file || !/^image\//.test(file.type)) return bad(new Error('type'));
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); ok(im); };
    im.onerror = () => { URL.revokeObjectURL(url); bad(new Error('load')); };
    im.src = url;
  });
}
// מקטינים לתמונה נוחה לעבודה (גם חוסך זיכרון בטלפון)
function toCanvas(im, max) {
  const k = Math.min(1, max / Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round((im.naturalWidth || im.width) * k)); c.height = Math.max(1, Math.round((im.naturalHeight || im.height) * k));
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return c;
}
// הסרת רקע: כל מה שבהיר הופך לשקוף, והקווים הכהים נשארים. clean = כמה בהיר נחשב "רקע"
function makeInk() {
  const s = tryState.src; if (!s) return;
  const c = document.createElement('canvas'); c.width = s.width; c.height = s.height;
  const x = c.getContext('2d'); x.drawImage(s, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data, t = tryState.clean;
  for (let i = 0; i < p.length; i += 4) {
    const lum = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    const a = Math.max(0, Math.min(1, (t - lum) / 70));
    p[i + 3] = Math.round(p[i + 3] * a);
  }
  x.putImageData(d, 0, 0);
  tryState.ink = c;
}
function paintTry(cv, forExport) {
  const b = tryState.body; if (!b || !cv) return;
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.drawImage(b, 0, 0, W, H);
  const k = tryState.ink;
  if (k) {
    const w = W * tryState.size, h = w * k.height / k.width;
    ctx.save();
    ctx.translate(W * tryState.x, H * tryState.y); ctx.rotate(tryState.rot * Math.PI / 180);
    ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = tryState.fade; // הדיו מקבל את גוון העור והצל
    ctx.drawImage(k, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  if (forExport) {
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.75;
    ctx.font = `600 ${Math.round(W / 34)}px Heebo, Arial, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText('Tomchu Tattoo · הדמיה', W * 0.03 + 1, H - W * 0.03 + 1);
    ctx.fillStyle = '#fff'; ctx.fillText('Tomchu Tattoo · הדמיה', W * 0.03, H - W * 0.03);
    ctx.globalAlpha = 1;
  }
}

const tryPick = (id, label, hint, done) => `
  <label class="try-pick${done ? ' done' : ''}" for="${id}">
    <span class="try-pick-n" aria-hidden="true">${done ? '✓' : id === 'try-body' ? '1' : '2'}</span>
    <span class="stack" style="gap:2px"><strong>${label}</strong><span class="muted" style="font-size:.85rem">${hint}</span></span>
    <input type="file" id="${id}" accept="image/*" class="sr-only">
  </label>`;

views.tryon = () => `
<section class="screen" aria-labelledby="h">
  <div class="stack" style="gap:6px">
    <span class="kicker" style="color:#4CC3E8;font-weight:700;font-size:.9rem">לפני שמחליטים</span>
    <h1 id="h">איך זה ייראה עליי?</h1>
    <p class="muted">מצלמים את המקום על הגוף, מעלים סקיצה או ציור – ורואים את הקעקוע עליכם. התמונות נשארות בטלפון שלכם.</p>
  </div>
  <div class="stack" style="gap:10px">
    ${tryPick('try-body', 'תמונה של המקום על הגוף', 'צילום ישר, באור טוב', !!tryState.body)}
    ${tryPick('try-art', 'הסקיצה או הציור', 'הכי טוב: קווים כהים על רקע בהיר', !!tryState.src)}
  </div>
  ${tryState.body || tryState.src ? `<button type="button" class="try-reset" id="try-reset"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>איפוס · להתחיל מחדש</button>` : ''}
  <p class="sk-err" id="try-err" role="alert" hidden></p>
  <div id="try-stage-wrap" ${tryState.body ? '' : 'hidden'}>
    <div class="try-stage${tryState.src ? ' live' : ''}"><canvas id="try-cv" role="img" aria-label="הדמיה של הקעקוע על הגוף"></canvas></div>
    <p class="muted" style="text-align:center;font-size:.85rem;margin:8px 0 0" id="try-hint">${tryState.src ? 'גוררים באצבע כדי להזיז · שתי אצבעות להגדלה ולסיבוב' : 'עכשיו מעלים את הסקיצה'}</p>
  </div>
  <div class="card stack" id="try-tools" style="gap:14px" ${tryState.body && tryState.src ? '' : 'hidden'}>
    ${[['size', 'גודל', 8, 120, Math.round(tryState.size * 100)], ['rot', 'סיבוב', -180, 180, tryState.rot], ['clean', 'ניקוי רקע', 90, 250, tryState.clean], ['fade', 'עוצמת הדיו', 30, 100, Math.round(tryState.fade * 100)]]
      .map(([k, l, mn, mx, v]) => `<div class="try-row"><label for="try-${k}">${l}</label><input type="range" id="try-${k}" min="${mn}" max="${mx}" value="${v}"></div>`).join('')}
    <p class="muted" style="font-size:.85rem;margin:0">"ניקוי רקע" מסיר את הדף שמסביב לציור. "עוצמת הדיו" נמוכה מראה איך הקעקוע ייראה אחרי שיחלים.</p>
  </div>
  <div class="stack" id="try-actions" style="gap:10px" ${tryState.body && tryState.src ? '' : 'hidden'}>
    <button type="button" class="btn btn-primary" id="try-send">לשלוח את ההדמיה לתום</button>
    <button type="button" class="btn btn-outline" id="try-save">לשמור תמונה</button>
    <p class="muted" style="font-size:.85rem;text-align:center;margin:0">זו הדמיה להמחשה בלבד. את הגודל והמיקום הסופיים קובעים יחד עם תום בסטודיו.</p>
  </div>
</section>`;

binders.tryon = () => {
  const cv = $('#try-cv'), err = $('#try-err');
  const fit = () => {
    const b = tryState.body; if (!b) return;
    const w = Math.min(1200, b.width); cv.width = w; cv.height = Math.round(w * b.height / b.width);
    paintTry(cv);
  };
  const showErr = (m) => { err.textContent = m; err.hidden = !m; if (m) announce(m); };
  const refresh = () => { tryState.jump = true; render(); };
  $('#try-body').addEventListener('change', async (e) => {
    const off = busyScreen('מכינים את התמונה…');
    try { tryState.body = toCanvas(await loadImageFile(e.target.files[0]), 1600); showErr(''); refresh(); }
    catch (x) { showErr('לא הצלחנו לפתוח את התמונה. נסו תמונה אחרת.'); } finally { off(); }
  });
  $('#try-art').addEventListener('change', async (e) => {
    const off = busyScreen('מכינים את התמונה…');
    try { tryState.src = toCanvas(await loadImageFile(e.target.files[0]), 900); makeInk(); showErr(''); refresh(); }
    catch (x) { showErr('לא הצלחנו לפתוח את הסקיצה. נסו תמונה אחרת.'); } finally { off(); }
  });
  $('#try-reset')?.addEventListener('click', () => {
    Object.assign(tryState, { body: null, src: null, ink: null, x: 0.5, y: 0.5, size: 0.45, rot: 0, clean: 200, fade: 0.85, jump: false });
    render(); setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 30); announce('ההדמיה אופסה');
  });
  if (!tryState.body) return;
  fit();
  if (tryState.jump) { tryState.jump = false; if (tryState.src) setTimeout(() => $('#try-stage-wrap')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); }

  // מחוונים
  const on = (id, fn) => $(id)?.addEventListener('input', (e) => { fn(Number(e.target.value)); paintTry(cv); });
  on('#try-size', (v) => { tryState.size = v / 100; });
  on('#try-rot', (v) => { tryState.rot = v; });
  on('#try-fade', (v) => { tryState.fade = v / 100; });
  let cleanT = 0;
  $('#try-clean')?.addEventListener('input', (e) => { tryState.clean = Number(e.target.value); clearTimeout(cleanT); cleanT = setTimeout(() => { makeInk(); paintTry(cv); }, 60); });

  // מגע: אצבע אחת מזיזה, שתיים מגדילות ומסובבות
  const pts = new Map(); let g = null;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
  const start = () => {
    if (pts.size === 1) { const p = [...pts.values()][0]; g = { one: true, px: p.x, py: p.y, x: tryState.x, y: tryState.y }; }
    else if (pts.size === 2) { const t = two(); g = { one: false, d: t.d || 0.001, ang: t.ang, size: tryState.size, rot: tryState.rot, cx: t.cx, cy: t.cy, x: tryState.x, y: tryState.y }; }
    else g = null;
  };
  cv.addEventListener('pointerdown', (e) => { if (!tryState.ink) return; try { cv.setPointerCapture(e.pointerId); } catch (x) {} pts.set(e.pointerId, pos(e)); start(); });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, pos(e));
    if (g.one && pts.size === 1) {
      const p = [...pts.values()][0];
      tryState.x = Math.max(0, Math.min(1, g.x + p.x - g.px)); tryState.y = Math.max(0, Math.min(1, g.y + p.y - g.py));
    } else if (!g.one && pts.size === 2) {
      const t = two();
      tryState.size = Math.max(0.08, Math.min(1.2, g.size * t.d / g.d));
      let r = g.rot + t.ang - g.ang; while (r > 180) r -= 360; while (r < -180) r += 360; tryState.rot = Math.round(r);
      tryState.x = Math.max(0, Math.min(1, g.x + t.cx - g.cx)); tryState.y = Math.max(0, Math.min(1, g.y + t.cy - g.cy));
      const s = $('#try-size'), ro = $('#try-rot'); if (s) s.value = Math.round(tryState.size * 100); if (ro) ro.value = tryState.rot;
    }
    paintTry(cv);
  });
  const end = (e) => { pts.delete(e.pointerId); start(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  // מקלדת: חצים מזיזים
  cv.tabIndex = 0;
  cv.addEventListener('keydown', (e) => {
    const m = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key]; if (!m || !tryState.ink) return;
    e.preventDefault(); tryState.x = Math.max(0, Math.min(1, tryState.x + m[0])); tryState.y = Math.max(0, Math.min(1, tryState.y + m[1])); paintTry(cv);
  });

  // שמירה ושליחה
  const exportBlob = () => new Promise((ok) => {
    // מגבילים ל־1800 פיקסלים בצד הארוך: תמונה ממצלמה (4000+) הייתה לוקחת שניות ארוכות בלי שום חיווי
    const bw = tryState.body.width, bh = tryState.body.height, sc = Math.min(1, 1800 / Math.max(bw, bh));
    const c = document.createElement('canvas'); c.width = Math.round(bw * sc); c.height = Math.round(bh * sc);
    paintTry(c, true); c.toBlob((b) => ok(b), 'image/jpeg', 0.9);
  });
  const fileOf = (b) => new File([b], 'tomchu-tattoo-preview.jpg', { type: 'image/jpeg' });
  const canShare = (f) => { try { return !!(navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } };
  const download = (b) => { const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'tomchu-tattoo-preview.jpg'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
  // באפליקציית אנדרואיד: שומרים קובץ זמני ופותחים את חלון השיתוף של הטלפון (וואטסאפ, גלריה...)
  const waShareImage = async (b, text) => {
    const P = window.Capacitor && window.Capacitor.Plugins; if (!P || !P.Filesystem || !P.WaShare) return false;
    try {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
      const f = await P.Filesystem.writeFile({ path: 'tomchu-tattoo-preview.jpg', data, directory: 'CACHE' });
      await P.WaShare.share({ path: f.uri, phone: CONFIG.whatsapp, text });
      return true;
    } catch (e) { return false; }
  };
  const nativeShare = async (b, text) => {
    const P = window.Capacitor && window.Capacitor.Plugins; if (!isNative || !P || !P.Filesystem || !P.Share) return false;
    try {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
      const f = await P.Filesystem.writeFile({ path: 'tomchu-tattoo-preview.jpg', data, directory: 'CACHE' });
      await P.Share.share(text ? { files: [f.uri], text, dialogTitle: 'שליחת ההדמיה' } : { files: [f.uri], dialogTitle: 'שמירה או שיתוף' });
      return true;
    } catch (e) { return /cancel/i.test(String(e && e.message)) ? true : false; }
  };
  const flash = (msg) => { let box = $('#try-sent'); if (!box) { box = document.createElement('p'); box.id = 'try-sent'; box.className = 'muted'; box.setAttribute('role', 'status'); box.style.cssText = 'margin:0;text-align:center'; $('#try-save')?.insertAdjacentElement('afterend', box); } box.textContent = msg; };
  const tick = () => new Promise((r) => setTimeout(r, 30)); // נותן לספינר להופיע לפני העבודה הכבדה
  // אנדרואיד: שמירה ישירה לגלריה (Pictures/Tomchu Tattoo) בלי חלון שיתוף
  const saveToGallery = async (b) => {
    const P = window.Capacitor && window.Capacitor.Plugins; if (!isNative || !P || !P.Filesystem || !P.WaShare || !P.WaShare.saveImage) return false;
    try {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
      const f = await P.Filesystem.writeFile({ path: 'tomchu-tattoo-preview.jpg', data, directory: 'CACHE' });
      await P.WaShare.saveImage({ path: f.uri, name: `Tomchu-${Date.now()}.jpg` });
      return true;
    } catch (e) { return false; }
  };
  $('#try-save')?.addEventListener('click', async () => {
    const btn = $('#try-save'); if (btn.disabled) return; const undo = busy(btn, 'שומר…'); await tick();
    const b = await exportBlob(); if (!b) { undo(); return showErr('לא הצלחנו לשמור. נסו שוב.'); }
    if (await saveToGallery(b)) { undo(); flash('התמונה נשמרה בגלריה ✓'); return; }
    undo();
    const f = fileOf(b);
    if (await nativeShare(b)) return;
    if (canShare(f)) { try { await navigator.share({ files: [f] }); } catch (e) {} }
    else if (isNative) showErr('כדי לשמור: צלמו את המסך (כפתור ההפעלה + הנמכת עוצמה).');
    else { download(b); flash('התמונה נשמרה ✓'); }
  });
  $('#try-send')?.addEventListener('click', async () => {
    // חיווי מיידי ונעילת הכפתור – כדי שלא ילחצו שוב ושוב
    const btn = $('#try-send'); if (btn.disabled) return; const undo = busy(btn, 'שולח…'); await tick();
    const b = await exportBlob(); if (!b) { undo(); return showErr('לא הצלחנו לשמור. נסו שוב.'); }
    // תמיד: ההדמיה נשלחת קודם לתום במייל (עם מספר הדמיה)
    const ref = photoRef();
    const ok = await sendPhotosToTom([await shrinkImage(b, 1400, 0.82)], { what: 'tryon', ref });
    undo();
    // אנדרואיד: נפתח ישר הצ'אט של תום בוואטסאפ, עם התמונה מצורפת
    if (isNative) {
      const msg = `היי תום, ככה דמיינתי את הקעקוע 🙂 (הדמיה #${ref})`;
      if (await waShareImage(b, msg)) return;
      if (await nativeShare(b, msg)) return;
    }
    // אייפון ואתר: הוואטסאפ נפתח בשיחה עם תום (התמונה כבר אצלה במייל)
    if (!ok) { download(b); showErr('התמונה נשמרה במכשיר. עכשיו נפתח וואטסאפ – צרפו אותה להודעה.'); setTimeout(() => goWa(waLink('היי תום, ככה דמיינתי את הקעקוע 🙂')), 1800); return; }
    const link = waLink(`היי תום, שלחתי לך הדמיה של הקעקוע מהאפליקציה – מספר #${ref} 🙂`);
    flash(`ההדמיה נשלחה ✓ (מספר #${ref}) · פותחים את הוואטסאפ של תום…`);
    goWa(link);
  });

};

// ---------------------------------------------------------------------
// מבצע החודש – תום מעדכנת בדף הניהול שלה, והאפליקציה מציגה חלון פעם אחת לכל מבצע

