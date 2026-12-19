// האפליקציה תמיד כהה. גודל טקסט נשמר – לפני הציור הראשון, בלי הבהוב
  (function () {
    var big = null;
    try { big = localStorage.getItem('tt-big'); } catch (e) {}
    document.documentElement.setAttribute('data-theme', 'dark');
    if (big === '1') document.documentElement.classList.add('big-text');
    // הפתיחה מוצגת כבר מהציור הראשון (ממשיכה את מסך הפתיחה של אנדרואיד) – אלא אם כבר נראתה או שהתנועה מצומצמת
    var seen = false;
    try { seen = sessionStorage.getItem('tt-intro') === '1'; } catch (e) {}
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (seen || reduce) document.documentElement.classList.add('no-intro');
    // בטלפון: בהתחלה המסך עוד "מתיישב" (פסי מערכת), והלוגו היה קופץ למעלה ולמטה.
    // מחכים שהגודל יתייצב ורק אז מציגים את הפתיחה – בדיוק במקום של מסך הפתיחה של אנדרואיד
    else {
      var root = document.documentElement, t = 0, done = false;
      root.classList.add('intro-wait');
      var go = function () { if (done) return; clearTimeout(t); t = setTimeout(function () { done = true; root.classList.remove('intro-wait'); }, 140); };
      window.addEventListener('resize', go);
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
      setTimeout(function () { if (!done) { done = true; root.classList.remove('intro-wait'); } }, 700);
    }
  })();

// אייפון: מונע זום של כל הדף בצביטה (במציג התמונות ובהדמיה יש זום משלהם)
document.addEventListener('gesturestart', function (e) {
  if (!(e.target.closest && e.target.closest('.viewer-box, .try-stage'))) e.preventDefault();
}, { passive: false });
