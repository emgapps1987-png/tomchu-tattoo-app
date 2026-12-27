import { FEATHER, esc, icon, views } from './core.js';
import { ARTICLES, CONFIG, FAQ, WORKS } from '../content.js';
import { promoCard } from './promo.js';
import { dreidelCard } from './dreidel.js';
import { artBanner } from './art.js';

views.home = () => `
<section class="screen" aria-labelledby="h">
  <div class="hero">
    <img class="logo-dark" src="assets/img/logo-dark.png" alt="הלוגו של Tomchu Tattoo, יונק דבש צבעוני">
    <span class="feathers" aria-hidden="true"><span style="background:#22A55B"></span><span style="background:#1D93B5"></span><span style="background:#5B4BC4"></span><span style="background:#D41A5E"></span></span>
    <div class="stack">
      <h1 id="h">סטודיו לקעקועים עם נשמה</h1>
      <p class="muted">Fine Line, ריאליזם ורעיונות משוגעים, בסטודיו שקט ואינטימי באלפי מנשה.</p>
    </div>
  </div>

  <a class="meet" href="#/about">
    <img src="assets/img/tom-studio.jpg" alt="">
    <span class="stack" style="gap:2px;flex:1">
      <span style="font-family:Rubik,sans-serif;font-weight:700;font-size:1.1rem">היי, אני תום</span>
      <span class="muted" style="font-size:.9rem">אמנית, אמא, ומקעקעת עם נשמה</span>
      <span style="color:#7FE3C8;font-weight:700;font-size:.9rem">להכיר אותי</span>
    </span>
  </a>

  <div class="stack" style="gap:10px">
    <a class="btn btn-primary" href="#/contact">${icon.pen} רוצה קעקוע? בואו נדבר</a>
    ${artBanner()}
    <div class="home-tiles">
      <a class="btn btn-tint tint-teal" href="#/health"><span class="chip" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 27s-10-6.2-10-13.2A5.6 5.6 0 0 1 16 10.4a5.6 5.6 0 0 1 10 3.4C26 20.8 16 27 16 27z"/><path d="M8.5 16.5h4l1.6-3 2.6 6 1.8-3h5"/></svg></span><span>הצהרת בריאות</span></a>
      <a class="btn btn-tint tint-green" href="https://wa.me/${CONFIG.whatsapp}" target="_blank" rel="noopener"><span class="chip" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M6.5 25.5l1.4-4.6A10 10 0 1 1 11 24.2z"/><path d="M12.6 11.8c.4 3.6 3.4 7 7.4 7.6l1.2-1.6-2.2-1.2-1 .9c-1.4-.6-2.6-1.8-3.2-3.2l.9-1-1.2-2.2z"/></svg></span><span>וואטסאפ לתום</span></a>
    <a class="btn btn-tint tint-gift tile-wide" href="#/gift"><span class="chip" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="6" y="13" width="20" height="13" rx="2"/><path d="M4.5 13h23M16 13v13"/><path d="M16 13c-2.2-4.5-7.5-5-7.5-1.6C8.5 13 12 13 16 13zM16 13c2.2-4.5 7.5-5 7.5-1.6 0 1.6-3.5 1.6-7.5 1.6z"/></svg></span><span>שובר מתנה<br>לפנק מישהו בקעקוע</span></a>
    <a class="btn btn-tint tint-sky" href="#/tryon"><span class="chip" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="4.5" y="9" width="21" height="16" rx="3"/><path d="M10.5 9l1.6-3h5.8l1.6 3"/><circle cx="15" cy="17" r="4.5"/><path d="M13.6 16.6c.3-.9 1.6-.9 1.4.2.2-1.1 1.6-.9 1.4.2-.2.9-1.4 1.6-1.4 1.6s-1.6-.9-1.4-2z"/><path d="M27 4.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/></svg></span><span>איך זה ייראה עליי?<br>הדמיה על הגוף</span></a>
    ${CONFIG.sketchEnabled ? `<a class="btn btn-tint tint-rose" href="#/sketch"><span class="chip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.6L12 15l-1.8-4.4L5.5 9l4.7-1.4z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg></span><span>רעיון מקורי<br>סקיצה ב־AI</span></a>` : ''}
    <a class="btn btn-tint tint-violet" href="#/ideas"><span class="chip" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 4.5v2M7.5 8l1.4 1.4M24.5 8l-1.4 1.4M5 16h2M25 16h2"/><path d="M12 22.5c0-2-3-3.6-3-7.5a7 7 0 0 1 14 0c0 3.9-3 5.5-3 7.5z"/><path d="M12.5 25.5h7M14 28h4"/></svg></span><span>מחפשים השראה?<br>רעיונות מפינטרסט</span></a>
    </div>
  </div>

  ${promoCard()}
  ${dreidelCard()}

  <a class="care-card" href="#/care">
    <span style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
      <span class="stack" style="gap:4px"><span class="care-kicker">התקעקעת? תתחדש/י!</span><span class="care-title">מדריך ההחלמה לקעקוע החדש</span></span>
      <span class="care-icon" aria-hidden="true">${icon.heart}</span>
    </span>
    <span class="stack" style="gap:6px">
      <span class="timeline-mini" aria-hidden="true"><i></i><b></b><i></i><b></b><i></i></span>
      <span class="timeline-labels"><span>היום</span><span>שבועיים</span><span>חודש</span></span>
    </span>
    <span style="display:flex;align-items:center;gap:6px;font-weight:700">לפתיחת המדריך ${icon.fwd}</span>
  </a>

  <div class="card stack how">
    <h2>איך זה עובד?</h2>
    <ol class="how-list">
      ${['שולחים פנייה עם הרעיון שלכם', 'נפגשים לקפה ומעצבים יחד סקיצה אישית', 'ממלאים הצהרת בריאות לפני התור', 'מתקעקעים: בלי לחץ של זמן'].map((t, i) => `<li><span class="n" style="background:${FEATHER[i].c}" aria-hidden="true">${i + 1}</span>${t}</li>`).join('')}
    </ol>
  </div>

  <div class="stack" style="gap:10px">
    <div class="section-head"><h2 class="barred" style="--bar:#1D93B5">מהעבודות שלי</h2><a class="link-btn" href="#/gallery">לכל העבודות</a></div>
    <ul class="hscroll">
      ${WORKS.slice(0, 6).map((w, i) => `<li class="g-in" style="flex:0 0 140px;--i:${i}"><button type="button" class="thumb-btn framed" data-photo="${w.id}" style="width:140px;height:175px;--frame:${FEATHER[i % 4].c}" aria-label="${esc(w.alt)}, להגדלה"><img src="${w.src}" alt="" loading="lazy"></button></li>`).join('')}
    </ul>
  </div>

  <div class="stack" style="gap:10px">
    <div class="section-head"><h2 class="barred" style="--bar:#D41A5E">מאמרים</h2><a class="link-btn" href="#/articles">לכל המאמרים</a></div>
    <ul class="hscroll">
      ${ARTICLES.map((a, i) => `<li style="flex:0 0 230px;display:flex"><a class="art-card topped" style="--top:${FEATHER[i % 4].c}" href="#/article/${a.id}"><span class="tag" style="color:${FEATHER[i % 4].light}">${esc(a.tag)}</span><span style="font-weight:700;line-height:1.35">${esc(a.title)}</span></a></li>`).join('')}
    </ul>
  </div>

  <div class="card stack" style="gap:10px">
    <h2>הסטודיו</h2>
    <p class="muted">${esc(CONFIG.address)} · חניה בחינם</p>
    <div class="row">
      <a class="btn btn-small btn-waze" href="${CONFIG.waze}" target="_blank" rel="noopener">ניווט ב־Waze</a>
      <a class="btn btn-small btn-outline" style="border-color:#22A55B" href="tel:${CONFIG.phoneDisplay.replace(/-/g, '')}">חיוג</a>
      <a class="btn btn-small soc soc-ig" href="${CONFIG.instagram}" target="_blank" rel="noopener">אינסטגרם</a>
    </div>
  </div>
</section>`;

views.about = () => `
<section class="screen about" aria-labelledby="h">
  <img src="assets/img/tom-studio.jpg" alt="תום מקעקעת לקוחה בסטודיו שלה באלפי מנשה" style="width:100%;height:280px;border-radius:22px;object-fit:cover;object-position:28% 40%">
  <div class="stack" style="gap:4px">
    <h1 id="h" style="font-size:1.7rem"><span>היי, אני</span> <span class="art-grad">תום</span></h1>
    <p class="muted">תום גבע · מקעקעת · אלפי מנשה</p>
  </div>
  <ul class="facts">
    <li><b>21</b><span>הגיל של הקעקוע הראשון שלי</span></li>
    <li><b>30+</b><span>קעקועים על הגוף שלי</span></li>
    <li><b>3</b><span>בנים: תאי, ניו וסאן</span></li>
  </ul>
  <div class="stack"><h2 class="barred">קצת עליי</h2><p>אני בת 38, נשואה לאייל ואמא לשלושה בנים מדהימים. התשוקה שלי לציור הובילה אותי ליצור על נייר, על נעליים ועל כל חפץ אפשרי. עבורי, האמנות היא דרך לביטוי עצמי ולבריחה לעולם שבו הכל אפשרי.</p></div>
  <div class="stack"><h2 class="barred">למה קעקועים?</h2><p>קעקועים הם הרבה יותר מדיו על העור. הם סיפור חיים, זיכרון, ודרך לתת לנשמה לדבר. מאז הקעקוע הראשון שלי העולם הזה הפך לאהבה גדולה, וכל אחד מהקעקועים שלי מחזיק בתוכו רגע בזמן ותזכורת למסע שלי.</p></div>
  <figure class="ink-quote">
    <span class="iq-ink" aria-hidden="true"><i style="--x:-8%;--y:4%;--c:#D41A5E"></i><i style="--x:30%;--y:-12%;--c:#5B4BC4"></i><i style="--x:64%;--y:14%;--c:#1D93B5"></i><i style="--x:8%;--y:52%;--c:#22A55B"></i><i style="--x:54%;--y:56%;--c:#A0179C"></i></span>
    <blockquote><p><span class="ln">"אצלי אין חוקים,</span><span class="ln">רק חלומות שמתגשמים."</span></p></blockquote>
    <figcaption><img src="assets/img/logo-dark.png" alt="" width="26" height="29"><b>תום</b> · Tomchu Tattoo</figcaption>
  </figure>
  <div class="stack">
    <img src="assets/img/works/work10.jpg" alt="מקרוב: היד של תום עם מכונת הקעקוע" loading="lazy" style="width:100%;height:170px;border-radius:18px;object-fit:cover;margin-bottom:6px">
    <h2 class="barred">איך אני עובדת</h2>
    <p>לא צריך להגיע עם ציור מוכן. נשב יחד על כוס קפה, אקשיב לסיפור שלך, נבין איזה סגנון מרגש אותך, ואעצב סקיצה אישית שתהיה רק שלך. המטרה שלי: יצירה שתאהב/י גם בעוד 20 שנה.</p>
  </div>
  <div class="stack"><h2 class="barred">הסטודיו שלי</h2><p>מרחב שקט ואינטימי באלפי מנשה, במרחק נגיעה מכפר סבא, רעננה והוד השרון. מקום של יצירתיות, הקשבה ודיוק, עם חניה בחינם ואווירה רגועה. אין לחץ של זמן, אם צריך, עוצרים, נושמים, שותים משהו טעים וממשיכים כשנוח לך.</p></div>
  <div class="stack"><h2 class="barred">מה מרגש אותי במיוחד</h2><p>קעקועי כיסוי (Cover Up) וקעקועים על צלקות. יש משהו מרפא בלקחת זיכרון ישן או צלקת ולהפוך אותם למשהו חדש ויפה שמחזיר את הביטחון העצמי, זה המקום שבו אני מרגישה שליחות.</p></div>
  <div class="stack"><h2 class="barred">הסגנונות שלי</h2><ul class="chips"><li>Fine Line</li><li>ריאליזם</li><li>קאבר וצלקות</li><li>קווי עיפרון</li><li>עיצוב אישי</li></ul></div>
  <div class="stack">
    <h2 class="barred">שאלות נפוצות</h2>
    ${FAQ.map((f) => `<details class="faq"><summary>${esc(f.q)}${icon.chev}</summary><p>${esc(f.a)}</p></details>`).join('')}
  </div>
  <div class="invite">
    <p>אני מזמינה אותך לבוא, לשבת איתי על כוס קפה, לדבר, להרגיש, ולהפוך יחד את הסיפור שלך ליצירת אמנות שתלווה אותך תמיד.</p>
    <p style="font-weight:700"><span class="art-grad">מחכה לך באהבה בסטודיו, תום</span></p>
    <a class="btn btn-primary" href="#/contact">בואו נדבר על הקעקוע שלך</a>
  </div>
  <div class="socials">
    <a class="btn btn-small soc soc-ig" href="${CONFIG.instagram}" target="_blank" rel="noopener">Instagram</a>
    <a class="btn btn-small soc soc-fb" href="${CONFIG.facebook}" target="_blank" rel="noopener">Facebook</a>
    <a class="btn btn-small soc soc-tt" href="${CONFIG.tiktok}" target="_blank" rel="noopener">TikTok</a>
  </div>
  <p class="legal-links"><a href="#/accessibility">הצהרת נגישות</a> · <a href="privacy.html">מדיניות פרטיות</a> · <a href="#/admin" class="staff-link">כניסת צוות</a></p>
  <p class="built-by" dir="ltr"><span>Built by</span><img src="assets/img/emg-apps.png" width="30" height="30" alt="EMG Apps"></p>
</section>`;

