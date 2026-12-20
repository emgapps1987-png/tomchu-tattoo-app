import { root } from './shell.js';
import { $, $$, announce, binders, state, views } from './core.js';
import { CONFIG } from '../content.js';
import { LANG, langInfo, tr, word } from '../i18n.js';

// ניתוב
// ---------------------------------------------------------------------
const titles = { admin: 'אזור ניהול', home: 'בית', about: 'תום', gallery: 'עבודות', care: 'מדריך ההחלמה', articles: 'מאמרים', article: 'מאמר', contact: 'פנייה לתום', health: 'הצהרת בריאות', done: 'תודה', accessibility: 'הצהרת נגישות', promo: 'מבצע החודש', ideas: 'רעיונות מפינטרסט', sketch: 'רעיון מקורי', tryon: 'הדמיה על הגוף', gift: 'שובר מתנה', art: 'Tomchu Art' };
const tabOf = (name, param) => ({ about: 'about', accessibility: 'about', gallery: 'gallery', contact: 'contact', health: 'health', done: param === 'health' ? 'health' : 'contact' }[name] || 'home');

// המשפט של תום: כתמי הדיו זזים והשורות עולות כשהמשפט נכנס למסך
function watchInkQuotes(root) {
  const qs = root.querySelectorAll('.ink-quote');
  if (!qs.length) return;
  if (!('IntersectionObserver' in window)) { qs.forEach((q) => q.classList.add('in')); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.45 });
  qs.forEach((q) => io.observe(q));
}

let formRoute = '';
function render() {
  const [rawName, param] = location.hash.replace(/^#\/?/, '').split('/');
  // שעון הטופס מתאפס רק כשעוברים למסך אחר, לא בכל שלב בתוך אותו טופס (אחרת השרת חושב שזה בוט)
  if (rawName !== formRoute) { formRoute = rawName; window.__ttFormStart = Date.now(); }
  const name = views[rawName] && (rawName !== 'sketch' || CONFIG.sketchEnabled) ? rawName : 'home';
  if (name === 'done' && param === 'health' && !state.lastHealth) { location.replace('#/health'); return; }
  const main = $('#main');
  main.innerHTML = views[name](param);
  // מעבר בין מסכים: המסך החדש נכנס בדהייה ועלייה, והחלקים שלו עולים אחד אחרי השני
  const route = name + '/' + (param || '');
  if (rendered && (route !== lastRoute || state.animNext) && !reduceMotion()) {
    const scr = main.firstElementChild;
    if (scr) { [...scr.children].forEach((c, k) => c.style.setProperty('--k', Math.min(k, 8))); scr.classList.add('scr-in'); setTimeout(() => scr.classList.remove('scr-in'), 900); }
  }
  lastRoute = route; state.animNext = false;
  watchInkQuotes(main);
  // הצהרת הבריאות והמאמרים, בעברית בלבד (מסמך משפטי / תוכן ארוך)
  const heOnly = LANG !== 'he' && (name === 'health' || name === 'articles' || name === 'article' || (name === 'done' && param === 'health'));
  if (heOnly) { const scr = main.firstElementChild; scr.setAttribute('data-i18n-skip', ''); scr.setAttribute('lang', 'he'); scr.setAttribute('dir', 'rtl');
    scr.insertAdjacentHTML('afterbegin', `<p class="lang-note" lang="${LANG}" dir="${langInfo.dir}">${word(name === 'health' || name === 'done' ? 'healthOnly' : 'articlesOnly')}</p>`); }
  $$('.tabbar a').forEach((a) => { if (a.dataset.tab === tabOf(name, param)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const h1 = $('h1', main);
  document.title = `${tr(titles[name])} · Tomchu Tattoo`;
  window.scrollTo(0, 0);
  if (rendered) { main.focus({ preventScroll: true }); announce(h1 ? h1.textContent : tr(titles[name])); }
  rendered = true;
  binders[name]?.(param);
  enhanceDates(main);
}

// שדות תאריך: מציגים תמיד בפורמט ישראלי (14.11.2026), בלי קשר לשפת הטלפון.
// השדה המקורי נשאר שקוף מעל התצוגה, כך שלחיצה פותחת את בורר התאריכים של הטלפון.
function enhanceDates(root) {
  $$('input[type="date"]', root).forEach((inp) => {
    if (inp.dataset.dateUi) return;
    inp.dataset.dateUi = '1';
    const wrap = document.createElement('span'); wrap.className = 'date-wrap';
    const show = document.createElement('span'); show.className = 'fld date-show'; show.setAttribute('aria-hidden', 'true');
    inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(show); wrap.appendChild(inp);
    inp.classList.add('date-native');
    const sync = () => { const v = inp.value; show.textContent = v ? v.split('-').reverse().join('.') : 'בחירת תאריך'; show.classList.toggle('empty', !v); };
    sync(); inp.addEventListener('input', sync); inp.addEventListener('change', sync);
    inp._syncDate = sync;
    inp.addEventListener('click', () => { try { inp.showPicker && inp.showPicker(); } catch (e) {} });
  });
}
let rendered = false, lastRoute = '';
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// היציאה מהמסך הקודם: דהייה קצרה ואז המסך החדש
function leaveThenRender() {
  const scr = $('#main')?.firstElementChild;
  if (!rendered || !scr || reduceMotion()) { render(); return; }
  scr.classList.add('scr-out'); setTimeout(render, 130);
}


// ---------------------------------------------------------------------

export { leaveThenRender, render };
