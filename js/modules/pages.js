import { $, FEATHER, binders, busy, busyScreen, esc, icon, isNative, state, views, waLink } from './core.js';
import { ARTICLES, CONFIG } from '../content.js';
import { healthSummary, printHealth, sendHealth } from './health.js';
import { render } from './router.js';
import { maybeAskPush } from './push.js';

views.articles = () => `
<section class="screen" aria-labelledby="h">
  <div class="stack" style="gap:4px"><h1 id="h">מאמרים</h1><p class="muted">טיפים ומידע מעולם הקעקועים.</p></div>
  <ul class="stack" style="margin:0;padding:0;list-style:none;gap:10px">
    ${ARTICLES.map((a, i) => `<li><a class="art-card topped" href="#/article/${a.id}" style="padding:16px;--top:${FEATHER[i % 4].c}"><span class="tag" style="color:${FEATHER[i % 4].light}">${esc(a.tag)}</span><span style="font-family:Rubik,sans-serif;font-weight:700;font-size:1.05rem;line-height:1.35">${esc(a.title)}</span><span class="muted clamp2" style="font-size:.92rem">${esc(a.intro)}</span></a></li>`).join('')}
  </ul>
</section>`;

views.article = (id) => {
  const a = ARTICLES.find((x) => x.id === id) || ARTICLES[0];
  return `
<article class="screen" aria-labelledby="h" style="gap:14px">
  <a class="back" href="#/articles">${icon.back}חזרה למאמרים</a>
  <span class="tag">${esc(a.tag)}</span>
  <h1 id="h" style="font-size:1.45rem">${esc(a.title)}</h1>
  <p class="lead">${esc(a.intro)}</p>
  <div class="article-body">
    ${a.sections.map((s) => `<section class="stack" style="gap:4px"><h2>${esc(s.h)}</h2>${s.p ? `<p class="muted">${esc(s.p)}</p>` : ''}${s.list ? `<ul class="muted">${s.list.map((li) => `<li>${esc(li)}</li>`).join('')}</ul>` : ''}</section>`).join('')}
  </div>
  <div class="invite" style="margin-top:6px"><p style="font-weight:700">יש לך רעיון לקעקוע?</p><a class="btn btn-primary" href="#/contact">פנייה לתום</a></div>
</article>`;
};


views.done = (kind) => {
  if (kind === 'health') {
    return `
<section class="screen done" aria-labelledby="h">
  <img src="assets/img/logo-dark.png" alt="">
  <h1 id="h">${state.healthSent ? 'ההצהרה נשלחה – תודה!' : 'ההצהרה מוכנה – תודה!'}</h1>
  ${state.lastHealth && state.lastHealth.review ? `<p class="q-note q-${state.lastHealth.review}" style="text-align:right">${state.lastHealth.review === 'stop'
    ? 'בהצהרה יש פרט שבגללו ייתכן שלא נוכל לקעקע במועד שנקבע. תום תיצור איתך קשר לפני התור.'
    : 'בהצהרה יש פרטים שתום תעבור עליהם, וייתכן שתיצור איתך קשר לפני התור.'}</p>` : ''}
  <p class="muted">${state.healthSent ? 'ההצהרה החתומה נשלחה לתום. נתראה בסטודיו!'
    : state.healthFailed ? 'לא הצלחנו לשלוח את ההצהרה אוטומטית (אולי אין אינטרנט). אפשר לנסות שוב, או לשלוח לתום את הסיכום בוואטסאפ.'
    : isNative ? 'עוד צעד אחד: שלחו את הסיכום לתום בוואטסאפ.' : 'עוד צעד אחד: שלחו את ההצהרה לתום. אפשר לשלוח סיכום בוואטסאפ, ולשמור עותק חתום כ־PDF.'}</p>
  ${state.healthFailed ? '<button type="button" class="btn btn-primary" id="retry-health">לנסות לשלוח שוב</button>' : ''}
  ${state.lastHealth && !state.healthSent ? `
  <a class="btn btn-primary" href="${waLink(healthSummary(state.lastHealth))}" target="_blank" rel="noopener">שליחת הסיכום לתום בוואטסאפ</a>
  ${isNative ? '' : '<button type="button" class="btn btn-outline" id="print-health">שמירה / הדפסה כ־PDF (עם החתימה)</button>'}` : ''}
  <a class="btn btn-outline" href="#/home">חזרה לבית</a>
</section>`;
  }
  return `
<section class="screen done" aria-labelledby="h">
  <span style="width:80px;height:80px;border-radius:50%;background:var(--pri-soft);color:var(--pri);display:flex;align-items:center;justify-content:center">${icon.check}</span>
  <h1 id="h">הפנייה מוכנה!</h1>
  <p class="muted">${CONFIG.contactEndpoint ? 'הפנייה נשלחה. תום תחזור אליך בהקדם.' : 'וואטסאפ נפתח עם ההודעה – רק ללחוץ "שליחה". תום תחזור אליך בהקדם.'}</p>
  ${state.lastContactText && !CONFIG.contactEndpoint ? `<a class="btn btn-primary" href="${waLink(state.lastContactText)}" target="_blank" rel="noopener">לא נפתח? לשליחה בוואטסאפ</a>` : ''}
  <a class="btn btn-outline" href="#/home">חזרה לבית</a>
</section>`;
};

views.accessibility = () => `
<section class="screen" aria-labelledby="h">
  <a class="back" href="#/about">${icon.back}חזרה</a>
  <h1 id="h">הצהרת נגישות</h1>
  <p>ב־Tomchu Tattoo אנחנו רוצים שכל אחד ואחת יוכלו להכיר אותנו, לפנות אלינו ולמלא את הטפסים בקלות. האפליקציה נבנתה בהתאם להנחיות WCAG 2.1 ברמה AA ולתקן הישראלי ת״י 5568.</p>
  <div class="stack"><h2>מה עשינו</h2>
    <ul class="muted" style="margin:0;padding-inline-start:20px;display:flex;flex-direction:column;gap:4px">
      <li>כפתור "טקסט גדול" להגדלת כל הטקסטים</li>
      <li>ניגודיות צבעים גבוהה בין הטקסט לרקע</li>
      <li>ניווט מלא במקלדת ותמיכה בקוראי מסך</li>
      <li>תיאור טקסטואלי לתמונות</li>
      <li>כפתורים ואזורי לחיצה גדולים</li>
      <li>הודעות שגיאה ברורות בטפסים</li>
    </ul>
  </div>
  <div class="stack"><h2>נתקלתם בבעיה?</h2>
    <p>נשמח לשמוע ולתקן. רכזת הנגישות: תום גבע · <a class="contact-link" dir="ltr" href="tel:${CONFIG.phoneDisplay.replace(/-/g, '')}">${CONFIG.phoneDisplay}</a> · <a class="contact-link" dir="ltr" href="mailto:${CONFIG.email}">${CONFIG.email}</a></p>
  </div>
  <div class="stack"><h2>נגישות הסטודיו</h2><p class="muted">צריכים התאמה כלשהי להגעה לסטודיו או במהלך הקעקוע? ספרו לתום מראש בטלפון או בוואטסאפ, ונדאג שיהיה לכם נוח.</p></div>
  <p class="hint">עודכן לאחרונה: נובמבר 2026</p>
</section>`;

// ---------------------------------------------------------------------

binders.done = (kind) => {
  $('#print-health')?.addEventListener('click', () => printHealth(state.lastHealth));
  $('#retry-health')?.addEventListener('click', (e) => {
    busy(e.target, 'שולח…'); const off = busyScreen('שולחים את ההצהרה לתום…');
    sendHealth(state.lastHealth).then(() => { off(); render(); });
  });
  setTimeout(maybeAskPush, 1500);
};

