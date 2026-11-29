import { $, $$, announce, binders, esc, spinner, state, views } from './core.js';
import { CONFIG, TAGS, WORKS } from '../content.js';

views.gallery = () => {
  const filters = [['all', 'הכל'], ...Object.entries(TAGS)];
  return `
<section class="screen" aria-labelledby="h">
  <h1 id="h">עבודות</h1>
  <div class="filters" role="group" aria-label="סינון לפי סגנון">
    ${filters.map(([k, l]) => `<button type="button" class="filter" data-filter="${k}" aria-pressed="${state.galf === k}">${l}</button>`).join('')}
  </div>
  <ul class="gallery" id="gallery">${galleryItems()}</ul>
  <a class="btn soc soc-ig" href="${CONFIG.instagram}" target="_blank" rel="noopener">עוד עבודות באינסטגרם</a>
</section>`;
};
function galleryItems() {
  const list = state.galf === 'all' ? WORKS : WORKS.filter((w) => w.tag === state.galf);
  return list.map((w, i) => `<li class="g-in" data-id="${w.id}" style="--i:${i}"><button type="button" class="thumb-btn is-loading" data-photo="${w.id}" aria-label="${esc(w.alt)} – להגדלה">${spinner(40)}<img src="${w.src}" alt="" loading="lazy"><span class="badge">${w.badge || TAGS[w.tag]}</span></button></li>`).join('');
}

// ---------------------------------------------------------------------

binders.gallery = () => {
  $$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    state.galf = b.dataset.filter;
    $$('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.filter === state.galf)));
    swapGallery();
    announce(`מוצגות ${(state.galf === 'all' ? WORKS : WORKS.filter((w) => w.tag === state.galf)).length} עבודות`);
  }));
  watchThumbs();
};
// מעבר בין סינונים: עבודות שנשארות לא נעלמות – רק זזות בעדינות למקום החדש.
// עבודות שיוצאות מיטשטשות החוצה, וחדשות נכנסות מטושטשות ונהיות חדות.
function swapGallery() {
  const g = $('#gallery'); if (!g) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { g.innerHTML = galleryItems(); watchThumbs(); return; }
  const before = new Map([...g.children].map((li) => [li.dataset.id, li.getBoundingClientRect()]));
  const tmp = document.createElement('ul'); tmp.innerHTML = galleryItems();
  const nextIds = new Set([...tmp.children].map((li) => li.dataset.id));
  const leaving = [...g.children].filter((li) => !nextIds.has(li.dataset.id));
  leaving.forEach((li) => { li.classList.remove('g-in'); li.classList.add('g-out'); });
  setTimeout(() => {
    leaving.forEach((li) => li.remove());
    // העבודות שנשארות לא יוצאות מהדף (אחרת האנימציה שלהן מתחילה מחדש) – מכניסים את החדשות ביניהן
    const old = new Map([...g.children].map((li) => [li.dataset.id, li])); let n = 0, cur = g.firstElementChild;
    [...tmp.children].forEach((li) => {
      const keep = old.get(li.dataset.id);
      if (keep) { cur = keep.nextElementSibling; return; }
      li.style.setProperty('--i', n++); g.insertBefore(li, cur);
    });
    watchThumbs();
    [...g.children].forEach((li) => {
      const a = before.get(li.dataset.id); if (!a || li.classList.contains('g-in')) return;
      const b = li.getBoundingClientRect(); const dx = a.left - b.left, dy = a.top - b.top;
      if (dx || dy) li.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }, leaving.length ? 200 : 0);
}

// מורידים את הלוגו המסתובב כשהתמונה נטענה
function watchThumbs() {
  $$('.thumb-btn.is-loading > img').forEach((im) => {
    const done = () => im.closest('.thumb-btn')?.classList.remove('is-loading');
    if (im.complete && im.naturalWidth) done(); else { im.addEventListener('load', done, { once: true }); im.addEventListener('error', done, { once: true }); }
  });
}

