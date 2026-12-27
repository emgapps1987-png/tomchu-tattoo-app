import { $, $$, isNative } from './core.js';
import { LANG, LANGS, langInfo, setLang, startI18n, tr } from '../i18n.js';
import { playIntro, showInstallTip, syncTop } from './shell.js';
import { loadPromo } from './promo.js';
import { initPush, push } from './push.js';
import { leaveThenRender, render } from './router.js';

// ---------------------------------------------------------------------
$('#lang-code').textContent = langInfo.short;
$('#lang-btn').addEventListener('click', () => {
  if ($('#lang-dlg')) return;
  const dlg = document.createElement('dialog');
  dlg.id = 'lang-dlg'; dlg.className = 'promo-dlg lang-dlg'; dlg.setAttribute('aria-label', 'שפה · Language · Язык · اللغة'); dlg.setAttribute('data-i18n-skip', '');
  dlg.innerHTML = `<div class="promo-body"><h2 tabindex="-1" id="lang-t"><span lang="he">שפה</span> · <span lang="en">Language</span> · <span lang="ru">Язык</span> · <span lang="ar">اللغة</span></h2>
    <div class="lang-list">${LANGS.map((l) => `<button type="button" class="lang-opt" data-lang="${l.id}" lang="${l.id}" dir="${l.dir}" aria-pressed="${l.id === LANG}">${l.label}</button>`).join('')}</div>
    <button type="button" class="btn btn-ghost" id="lang-x" lang="${LANG}">${LANG === 'he' ? 'סגירה' : tr('סגירה')}</button></div>`;
  document.body.appendChild(dlg);
  const close = () => { dlg.close(); dlg.remove(); $('#lang-btn').focus(); };
  $('#lang-x', dlg).addEventListener('click', close);
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  $$('.lang-opt', dlg).forEach((b) => b.addEventListener('click', () => { if (b.dataset.lang === LANG) close(); else setLang(b.dataset.lang); }));
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  $('#lang-t', dlg).focus();
});

// ---------------------------------------------------------------------
// קישור שובר שנפתח ישר באפליקציה (App Links): https://www.tomchu-tattoo.co.il/v/?c=TT-XXXX&s=1 → מסך השובר
// ---------------------------------------------------------------------
(function appLinks() {
  if (!isNative) return;
  const go = (url) => {
    try {
      const u = new URL(url); if (!/tomchu-tattoo\.co\.il$/.test(u.hostname) || !u.pathname.startsWith('/v')) return;
      const c = (u.searchParams.get('c') || '').toUpperCase();
      if (/^TT-[A-Z0-9]{6,8}$/.test(c)) location.hash = '#/gift/' + c + (u.searchParams.get('s') === '1' ? '?s=1' : '');
    } catch (e) {}
  };
  const hook = () => {
    const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App; if (!App) return false;
    App.addListener('appUrlOpen', (e) => go(e && e.url));
    if (App.getLaunchUrl) App.getLaunchUrl().then((r) => r && r.url && go(r.url)).catch(() => {});
    return true;
  };
  if (!hook()) document.addEventListener('deviceready', hook, { once: true });
})();

// כפתור "חזרה" של אנדרואיד: סוגר חלון פתוח, חוזר שלב/מסך אחד אחורה, ורק במסך הבית יוצא
// ---------------------------------------------------------------------
(function androidBack() {
  if (!isNative) return;
  const hook = () => {
    const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App; if (!App) return false;
    App.addListener('backButton', ({ canGoBack }) => {
      if ($('#tt-busy')) return; // באמצע שליחה – לא עושים כלום
      const dlg = [...document.querySelectorAll('dialog[open]')].pop();
      // כמו מקש Esc: כל חלון כבר יודע לסגור את עצמו באירוע cancel
      if (dlg) { const ev = new Event('cancel', { cancelable: true }); dlg.dispatchEvent(ev); if (!ev.defaultPrevented) dlg.close(); return; }
      const prev = $('#h-prev'); if (prev && !prev.hidden) { prev.click(); return; }
      const route = (location.hash.replace(/^#\/?/, '').split('/')[0]) || 'home';
      if (route !== 'home') { if (canGoBack) history.back(); else location.hash = '#/home'; return; }
      App.minimizeApp ? App.minimizeApp() : App.exitApp();
    });
    return true;
  };
  if (!hook()) document.addEventListener('deviceready', hook, { once: true });
})();

startI18n();
syncTop();
playIntro();
loadPromo();
initPush();
setTimeout(showInstallTip, 3800);
window.addEventListener('hashchange', leaveThenRender);
render();
if (!isNative && 'serviceWorker' in navigator && location.protocol === 'https:') {
  // כש־OneSignal פעיל הוא רושם את אותו sw.js (עם הפרמטרים שלו). רישום כפול גורם להם להחליף זה את זה,
  // ולכן רושמים בעצמנו רק אם אין עדיין רישום, או כשההתראות לא נטענות (למשל אייפון בדפדפן)
  window.addEventListener('load', () => setTimeout(async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg && !push.webInit) await navigator.serviceWorker.register('sw.js');
      else if (!reg && push.webInit && !push.os) await navigator.serviceWorker.register('sw.js');
    } catch (e) {}
  }, push.webInit ? 25000 : 0));
}

