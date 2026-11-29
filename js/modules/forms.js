import { $, FORM_T0, state } from './core.js';

// ---------------------------------------------------------------------
function saveForm(f, obj) {
  for (const el of f.elements) {
    if (!el.name || el.type === 'file') continue;
    if (el.type === 'radio') { if (el.checked) obj[el.name] = el.value; }
    else if (el.type === 'checkbox') obj[el.name] = el.checked;
    else obj[el.name] = el.value;
  }
}
function restoreForm(f, obj) {
  for (const el of f.elements) {
    if (!el.name || !(el.name in obj) || el.type === 'file') continue;
    if (el.type === 'radio') el.checked = obj[el.name] === el.value;
    else if (el.type === 'checkbox') el.checked = !!obj[el.name];
    else el.value = obj[el.name];
  }
}
function setErr(f, name, msg) {
  const el = f.elements[name]; const out = $(`#${el.getAttribute('aria-describedby')?.split(' ')[0]}`);
  if (out) out.textContent = msg;
  el.setAttribute('aria-invalid', msg ? 'true' : 'false');
  return msg ? el : null;
}
function alertErr(f, msg) {
  let el = $('.form-alert', f);
  if (!el) { el = document.createElement('p'); el.className = 'err form-alert'; el.setAttribute('role', 'alert'); f.appendChild(el); }
  el.textContent = msg;
}
function postJson(url, data) {
  // text/plain כדי לא להפעיל preflight מול Google Apps Script
  const hp = document.getElementById('tt-hp');
  if (data && typeof data === 'object' && !Array.isArray(data)) data = { ...data, hp: hp ? hp.value : '', ms: Date.now() - (window.__ttFormStart || FORM_T0) };
  return fetch(url, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'text/plain;charset=utf-8' } })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r; });
}

// ---------------------------------------------------------------------
// חתימה באצבע
// ---------------------------------------------------------------------
function signaturePad(canvas, placeholder) {
  const ctx = canvas.getContext('2d');
  let drawing = false; let empty = !state.sigData; let last = null;
  function resize() {
    const r = canvas.getBoundingClientRect(); if (!r.width) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, r.width, r.height);
    ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1E1A21';
    if (state.sigData) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, r.width, r.height); img.src = state.sigData; }
    placeholder.hidden = !empty;
  }
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (e) => { drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.arc(last.x, last.y, 1.2, 0, Math.PI * 2); ctx.fillStyle = '#1E1A21'; ctx.fill(); empty = false; placeholder.hidden = true; });
  canvas.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; });
  const end = () => { if (!drawing) return; drawing = false; state.sigData = canvas.toDataURL('image/png'); $('#h-sig-err').textContent = ''; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('pointerleave', end);
  window.addEventListener('resize', () => { if (document.body.contains(canvas)) resize(); });
  return {
    resize, isEmpty: () => empty,
    clear() { state.sigData = null; empty = true; resize(); },
    toDataURL: () => canvas.toDataURL('image/png')
  };
}

// ---------------------------------------------------------------------
// צפייה בתמונה

export { alertErr, postJson, restoreForm, saveForm, setErr, signaturePad };
