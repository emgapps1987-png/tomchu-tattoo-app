import { esc, state, todayIso } from './core.js';
import { CONFIG } from '../content.js';

// =====================================================================
// סביבון חנוכה (4.12–12.12) · אותו מודול כמו באתר
// =====================================================================
const DR_PRIZES = ['20% הנחה', '30% הנחה', '40% הנחה', 'קעקוע שני מתנה'];
function dreidelOn() { const t = todayIso(); return t >= '2026-12-04' && t <= '2026-12-12'; }
function dreidelPrize() { if (todayIso() > '2026-12-31') return ''; try { const v = JSON.parse(localStorage.getItem('tt-dreidel-26') || 'null'); return v && DR_PRIZES[v.k] || ''; } catch (e) { return ''; } }
function dreidelCard() {
  if (!dreidelOn()) return '';
  const won = dreidelPrize();
  return `<button type="button" class="dr-card" data-dreidel><span class="dr-ic" aria-hidden="true">🕎</span><span><b>${won ? 'זכית בסביבון: ' + esc(won) : 'סביבון חנוכה של Tomchu'}</b><small>${won ? 'לקביעת תור עם ההטבה' : 'מסובבים פעם אחת וזוכים בהטבה'}</small></span></button>`;
}
let drLoad = null;
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-dreidel]')) return;
  if (dreidelPrize()) { location.hash = '#/contact'; return; }
  drLoad = drLoad || drImport();
  drLoad.then(() => window.ttDreidelOpen && window.ttDreidelOpen()).catch(() => {});
});
function drImport() {
  window.TT_DREIDEL = { noBar: true, api: CONFIG.healthEndpoint || '', live: !!CONFIG.healthEndpoint, logo: 'assets/img/logo-ink.png',
    book: (label, tel) => { state.contact = Object.assign(state.contact || {}, { phone: state.contact?.phone || tel }); location.hash = '#/contact'; } };
  return import('../dreidel/dreidel.js');
}
// pop-up invite during the campaign (the module shows it once per visit, only before the first spin)
if (dreidelOn() && !dreidelPrize()) setTimeout(() => { drLoad = drLoad || drImport(); drLoad.catch(() => {}); }, 1500);

export { dreidelCard, dreidelPrize };
