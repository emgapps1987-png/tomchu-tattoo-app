import { $, isNative, store } from './core.js';
import { V } from './viewer.js';

// ---------------------------------------------------------------------
const root = document.documentElement;
function syncTop() {
  const big = root.classList.contains('big-text');
  $('#text-btn').setAttribute('aria-pressed', String(big));
  $('#text-btn').setAttribute('aria-label', big ? 'הקטנת טקסט' : 'הגדלת טקסט');
}
$('#text-btn').addEventListener('click', () => {
  root.classList.toggle('big-text'); store.set('tt-big', root.classList.contains('big-text') ? '1' : '0'); syncTop();
});

// ---------------------------------------------------------------------
// הפעלה
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// אנימציית פתיחה – דיו במים (פעם אחת בכל פתיחה, נסגרת לבד או בהקשה)
// ---------------------------------------------------------------------
function playIntro() {
  const intro = $('#intro');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seen = false; try { seen = sessionStorage.getItem('tt-intro') === '1'; } catch (e) { /* ignore */ }
  if (!intro || reduce || seen) { intro?.remove(); return; }
  try { sessionStorage.setItem('tt-intro', '1'); } catch (e) { /* ignore */ }
  const G = '#22A55B', T = '#1D93B5', V = '#5B4BC4', M = '#D41A5E', P = '#A0179C';
  const shapes = ['58% 42% 63% 37% / 45% 58% 42% 55%', '42% 58% 37% 63% / 60% 40% 60% 40%', '50% 50% 30% 70% / 70% 40% 60% 30%'];
  const blooms = [
    [10, 'a', 150, 150, M, 0.5], [130, 'a', 160, 140, P, 0.6], [250, 'a', 150, 160, V, 0.7],
    [60, 'b', 170, 150, T, 0.75], [180, 'b', 160, 170, G, 0.85], [300, 'b', 170, 160, M, 0.95],
    [30, 'c', 70, 190, G, 0.9], [100, 'c', 60, 170, V, 1.0], [165, 'c', 75, 200, T, 1.05],
    [225, 'c', 65, 180, P, 1.1], [290, 'c', 70, 190, M, 1.15], [345, 'c', 60, 170, T, 1.2]
  ];
  $('#ib-ink').innerHTML = blooms.map((b, i) => `<span class="ib-arm" style="transform:rotate(${b[0]}deg)"><span class="ib-bloom ib-${b[1]}" style="width:${b[2]}px;height:${b[3]}px;background:${b[4]};border-radius:${shapes[i % 3]};animation-delay:${(b[5] * 0.55).toFixed(2)}s"></span></span>`).join('');
  intro.hidden = false;
  document.body.classList.add('intro-on');
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    flyLogoHome(intro.querySelector('.ib-logo'));
    intro.classList.add('out');
    document.body.classList.remove('intro-on');
    setTimeout(() => intro.remove(), 600);
  };
  intro.addEventListener('click', close);
  // הספירה מתחילה רק אחרי שהפתיחה באמת הופיעה (אחרי שגודל המסך התייצב)
  const startClose = () => document.documentElement.classList.contains('intro-wait') ? setTimeout(startClose, 50) : setTimeout(close, 1800);
  startClose();
}

// הלוגו של הפתיחה עף ומתכווץ/גדל בדיוק למקום של הלוגו במסך הבית, ותוכן המסך עולה פנימה
function flyLogoHome(logo) {
  const target = $('#main .hero img');
  if (!logo || !target || typeof logo.animate !== 'function') return;
  const r = logo.getBoundingClientRect(), t = target.getBoundingClientRect();
  if (!r.width || !t.width || t.bottom < 0 || t.top > innerHeight) return;
  const fly = document.createElement('img');
  fly.src = logo.src; fly.alt = ''; fly.className = 'ib-fly';
  fly.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px`;
  document.body.appendChild(fly);
  logo.style.visibility = 'hidden';
  target.style.visibility = 'hidden';
  const done = () => { target.style.visibility = ''; fly.remove(); };
  const a = fly.animate([{ transform: 'none' }, { transform: `translate(${t.left - r.left}px, ${t.top - r.top}px) scale(${t.width / r.width})` }], { duration: 650, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
  a.onfinish = done; setTimeout(done, 1000);
  const scr = $('#main .screen');
  if (scr) {
    [...scr.children].forEach((c, k) => c.style.setProperty('--k', Math.min(k, 8)));
    scr.classList.remove('scr-in'); void scr.offsetWidth; scr.classList.add('scr-in');
    setTimeout(() => scr.classList.remove('scr-in'), 900);
  }
}

// ---------------------------------------------------------------------
// הוספה למסך הבית (אייפון / אנדרואיד בדפדפן)
// ---------------------------------------------------------------------
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; showInstallTip(); });

function showInstallTip() {
  if (isNative || isStandalone || $('#install-tip')) return;
  let dismissed = false; try { dismissed = localStorage.getItem('tt-install-dismissed') === '1'; } catch (e) { /* ignore */ }
  if (dismissed || !(isIOS || deferredPrompt)) return;
  const tip = document.createElement('aside');
  tip.id = 'install-tip'; tip.className = 'install-tip'; tip.setAttribute('aria-label', 'הוספת האפליקציה למסך הבית');
  tip.innerHTML = `
    <img src="assets/icons/apple-touch-icon-v2.png" alt="" width="52" height="52">
    <div class="install-body">
      <strong>הוסיפו את Tomchu למסך הבית</strong>
      ${isIOS
        ? `<span>לוחצים על <span class="ios-share" aria-label="כפתור השיתוף"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11v9h12v-9"/></svg></span> ואז על <b>"הוספה למסך הבית"</b></span>`
        : '<span>כמו אפליקציה רגילה – בלחיצה אחת</span>'}
    </div>
    ${isIOS ? '' : '<button type="button" class="btn btn-primary btn-small" id="install-go">התקנה</button>'}
    <button type="button" class="icon-btn install-x" id="install-x" aria-label="סגירה"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  document.body.appendChild(tip);
  $('#install-x').addEventListener('click', () => { tip.remove(); store.set('tt-install-dismissed', '1'); });
  $('#install-go')?.addEventListener('click', async () => {
    if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice.catch(() => {}); deferredPrompt = null; tip.remove();
  });
}


// ---------------------------------------------------------------------
// רעיון → פינטרסט: כותבים בעברית, מתרגמים לשפת המקעקעים ופותחים חיפוש בפינטרסט

export { isIOS, isStandalone, playIntro, root, showInstallTip, syncTop };
