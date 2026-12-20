/**
 * Tomchu Tattoo – דף הניהול של תום (HTML) – מבצע החודש ושוברי מתנה
 * חלק מסקריפט השרת. כל הקבצים בפרויקט חולקים את אותם משתנים ופונקציות.
 */

// עזרה בכתיבה עם Gemini – בונה הנחיה מוכנה, מעתיקה אותה ופותחת את Gemini
var AI_JS_ = [
  'function aiPrompt(){',
  '  var idea=document.getElementById("ai-idea").value.trim()||document.getElementById("text").value.trim()||document.getElementById("title").value.trim();',
  '  var u=document.getElementById("until").value;var until=u?u.split("-").reverse().join("/"):"(עוד לא נקבע)";',
  '  return ["את/ה קופירייטר/ית לסטודיו קעקועים קטן ואישי בשם Tomchu Tattoo, של תום גבע באלפי מנשה.",',
  '    "כתוב/י טקסט ל\\"מבצע החודש\\" שמופיע באפליקציה של הסטודיו, ונשלח גם כהתראה לטלפון.","",',
  '    "המבצע: "+(idea||"[לכתוב כאן מה המבצע]"),"בתוקף עד: "+until,"",',
  '    "צריך 3 גרסאות שונות. בכל גרסה:",',
  '    "1. כותרת – עד 60 תווים, קליטה",',
  '    "2. תיאור – 2–3 שורות, עד 350 תווים, חם ואישי, בגוף ראשון של תום (לשון נקבה), עם הנעה לפעולה (לקבוע תור בוואטסאפ)","",',
  '    "חשוב: לכתוב בבירור את כל תנאי המבצע ואת תאריך התוקף, בלי הבטחות מוגזמות ובלי \\"הכי זול\\" (חוק הגנת הצרכן). עברית טבעית, אימוג׳י אחד או שניים לכל היותר."].join("\\n");',
  '}',
  'function aiDone(ok){document.getElementById("ai-msg").innerHTML=ok?"✔ ההנחיה הועתקה. ב־Gemini לוחצים בתיבת הכתיבה, <b>מדביקים</b> ושולחים. את הגרסה שאהבת מעתיקים לשדות הכותרת והתיאור למעלה.":"לא הצלחתי להעתיק אוטומטית – פתחי את \\"מה נשלח ל־Gemini?\\", העתיקי את הטקסט והדביקי ב־Gemini.";}',
  'function aiRefresh(){document.getElementById("ai-prompt").value=aiPrompt();}',
  'function aiCopyOld(t){var ta=document.createElement("textarea");ta.value=t;ta.setAttribute("readonly","");ta.style.position="fixed";ta.style.top="0";ta.style.opacity="0";document.body.appendChild(ta);ta.select();var ok=false;try{ok=document.execCommand("copy");}catch(e){}document.body.removeChild(ta);return ok;}',
  '(function(){',
  '  ["ai-idea","title","text","until"].forEach(function(i){document.getElementById(i).addEventListener("input",aiRefresh);});aiRefresh();',
  '  document.getElementById("ai-go").addEventListener("click",function(){aiRefresh();var t=document.getElementById("ai-prompt").value;',
  '    var ok=aiCopyOld(t);if(!ok&&navigator.clipboard){navigator.clipboard.writeText(t).then(function(){aiDone(true);},function(){});}',
  '    aiDone(ok);var w=window.open("https://gemini.google.com/app","_blank");',
  '    if(!w){document.getElementById("ai-msg").innerHTML+=" <a href=\\"https://gemini.google.com/app\\" target=\\"_blank\\" rel=\\"noopener\\">לפתיחת Gemini</a>";}',
  '  });',
  'var aw=document.getElementById("ai-write");if(aw){aw.addEventListener("click",function(){',
  '  var idea=document.getElementById("ai-idea").value.trim()||document.getElementById("text").value.trim();var out=document.getElementById("ai-out");var msg=document.getElementById("ai-msg");',
  '  if(!idea){msg.textContent="כתבי קודם במילים שלך על מה המבצע.";document.getElementById("ai-idea").focus();return;}',
  '  aw.disabled=true;aw.textContent="Gemini כותב…";msg.textContent="";out.innerHTML="";',
  '  google.script.run.withSuccessHandler(function(list){aw.disabled=false;aw.textContent="✨ עוד הצעות";',
  '    if(!list||!list.length){msg.textContent="לא התקבלו הצעות, נסי שוב.";return;}msg.textContent="בחרי גרסה – היא תיכנס לשדות למעלה, ואפשר לערוך לפני שמפרסמים.";',
  '    list.forEach(function(o){var c=document.createElement("div");c.style.cssText="padding:12px 14px;border-radius:12px;background:#17141A;border:1px solid #4A3F50;display:flex;flex-direction:column;gap:6px";',
  '      var b=document.createElement("b");b.textContent=o.title;var p=document.createElement("div");p.style.cssText="line-height:1.5;white-space:pre-line";p.textContent=o.text;',
  '      var u=document.createElement("button");u.type="button";u.className="sec";u.textContent="להשתמש בזה";u.addEventListener("click",function(){document.getElementById("title").value=o.title;document.getElementById("text").value=o.text;aiRefresh();document.getElementById("title").scrollIntoView({behavior:"smooth",block:"center"});msg.textContent="✔ הטקסט הוכנס לשדות למעלה.";});',
  '      c.appendChild(b);c.appendChild(p);c.appendChild(u);out.appendChild(c);});})',
  '  .withFailureHandler(function(err){aw.disabled=false;aw.textContent="✨ לכתוב לי עם Gemini";msg.textContent="שגיאה: "+err.message;})',
  '  .aiWrite(KEY,{idea:idea,until:document.getElementById("until").value});});}',
  '})();'
].join('\n');

var ADMIN_HTML_ = '<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><base target="_top">' +
'<style>' +
'*{box-sizing:border-box}body{margin:0;background:#0B0A0D;color:#F4EFF4;font-family:Arial,sans-serif;font-size:16px}' +
'main{max-width:520px;margin:0 auto;padding:20px 18px 40px;display:flex;flex-direction:column;gap:16px}' +
'h1{margin:0;font-size:24px}.kick{color:#8FD3C8;font-weight:700;font-size:13px}' +
'label{font-weight:700;font-size:15px;display:block;margin-bottom:6px}' +
'input[type=text],input[type=date],textarea{width:100%;min-height:50px;border-radius:12px;border:1.5px solid #4A3F50;background:#17141A;color:#F4EFF4;padding:12px 14px;font:inherit}' +
'textarea{min-height:96px;resize:vertical;line-height:1.5}' +
'.row{display:flex;gap:10px;align-items:center}.muted{color:#B3A8B6;font-size:13.5px;line-height:1.5}' +
'.check{display:flex;gap:12px;align-items:center;min-height:56px;padding:0 14px;border-radius:14px;background:#17141A;border:1px solid #2C2530}' +
'.check input{width:22px;height:22px;accent-color:#D97AD6}' +
'button{font:inherit;cursor:pointer}.pri{height:54px;border-radius:14px;border:0;background:#A0179C;color:#fff;font-weight:700;font-size:17px}' +
'.sec{height:46px;border-radius:14px;border:1.5px solid #4A3F50;background:transparent;color:#F4EFF4}' +
'.cur{padding:14px;border-radius:14px;background:#211A26;border:1px solid #4A3F50}.cur img{max-width:100%;border-radius:10px;margin-top:8px}' +
'#msg{min-height:22px;font-weight:700}#prev{max-width:100%;border-radius:12px;display:none;margin-top:8px}' +
':focus-visible{outline:3px solid #8AB4FF;outline-offset:2px}' +
'</style></head><body><main>' +
'<div><div class="kick">דף ניהול – רק לתום</div><h1>דף ניהול</h1></div>' +
'<section class="cur" aria-labelledby="gv-h" style="display:flex;flex-direction:column;gap:12px">' +
'<h2 id="gv-h" style="margin:0;font-size:19px">🎁 שוברי מתנה</h2>' +
'<p class="muted" style="margin:0">כשמגיעה וואטסאפ "שילמתי… שובר TT-…" – בודקים שהכסף הגיע בביט/פייבוקס ולוחצים "התשלום התקבל".</p>' +
'<div class="row"><input type="text" id="gv-code" dir="ltr" placeholder="TT-XXXXXX" aria-label="קוד שובר" style="text-transform:uppercase"><button class="sec" type="button" id="gv-find" style="padding:0 16px">חיפוש</button></div>' +
'<div id="gv-list" aria-live="polite"><p class="muted">טוען…</p></div><p id="gv-msg" role="status" class="muted" style="margin:0"></p>' +
'</section>' +
'<section class="cur" aria-labelledby="hl-h" style="display:flex;flex-direction:column;gap:10px">' +
'<h2 id="hl-h" style="margin:0;font-size:19px">🩺 הצהרות בריאות אחרונות</h2>' +
'<div id="hl-list" aria-live="polite"><p class="muted">טוען…</p></div>' +
'</section>' +
'<h2 style="margin:8px 0 0;font-size:21px">מבצע החודש</h2>' +
'<div id="current" class="cur" aria-live="polite"></div>' +
'<form id="f" class="col" style="display:flex;flex-direction:column;gap:14px">' +
'<div><label for="title">כותרת</label><input type="text" id="title" maxlength="80" required placeholder="למשל: 15% הנחה על קעקוע ראשון"></div>' +
'<div><label for="text">מה המבצע?</label><textarea id="text" maxlength="400" placeholder="2–3 שורות על המבצע"></textarea></div>' +
'<div><label for="until">בתוקף עד</label><input type="date" id="until" required></div>' +
'<div><label for="img">תמונה (לא חובה)</label><input type="file" id="img" accept="image/*"><img id="prev" alt="תצוגה מקדימה"></div>' +
'<label class="check"><input type="checkbox" id="keep" checked> <span>להשאיר את התמונה של המבצע הקודם (אם לא בחרת חדשה)</span></label>' +
'<label class="check"><input type="checkbox" id="notify" <?= pushReady ? "checked" : "disabled" ?>> <span><b>לשלוח התראה עכשיו</b><br><span class="muted"><?= pushReady ? "לכל מי שאישר התראות – פעם אחת" : "ההתראות עוד לא מחוברות (שלב 2)" ?></span></span></label>' +
'<button class="pri" type="submit">לפרסם את המבצע</button>' +
'<button class="sec" type="button" id="end">להוריד את המבצע</button>' +
'<p id="msg" role="status"></p>' +
'<p class="muted"><b>חשוב לפי חוק:</b> לכתוב בתיאור את כל התנאים (למשל "לקעקוע ראשון בלבד", "לא כולל כיסוי"). אחרי תאריך התוקף המבצע יורד לבד. כל מי שנכנס לאפליקציה רואה את החלון פעם אחת לכל מבצע.</p>' +
'</form>' +
'<section class="cur" aria-labelledby="ai-h" style="display:flex;flex-direction:column;gap:12px">' +
'<h2 id="ai-h" style="margin:0;font-size:19px">✨ עזרה בכתיבה עם Gemini</h2>' +
'<p class="muted" style="margin:0">כותבים במילים פשוטות מה המבצע. Gemini יציע כותרת וטקסט פרסומי, ואת מה שאהבת מעתיקים לשדות למעלה.</p>' +
'<div><label for="ai-idea">על מה המבצע? (במילים שלך)</label><textarea id="ai-idea" maxlength="300" placeholder="למשל: 15% הנחה על קעקוע ראשון, רק עד סוף החודש, לא כולל כיסויים"></textarea></div>' +
'<? if (aiReady) { ?><button class="pri" type="button" id="ai-write" style="background:#1A73E8">✨ לכתוב לי עם Gemini</button><div id="ai-out" style="display:flex;flex-direction:column;gap:10px"></div>' +
'<button class="sec" type="button" id="ai-go">או: להעתיק ולפתוח את Gemini</button><? } else { ?>' +
'<button class="pri" type="button" id="ai-go" style="background:#1A73E8">להעתיק ולפתוח את Gemini</button><? } ?>' +
'<p id="ai-msg" class="muted" role="status" style="margin:0"></p>' +
'<details><summary class="muted" style="cursor:pointer">מה נשלח ל־Gemini?</summary><textarea id="ai-prompt" readonly style="margin-top:8px;min-height:160px;font-size:14px"></textarea></details>' +
'</section></main>' +
'<script>' +
AI_JS_ +
'var KEY=<?!= JSON.stringify(key) ?>;var CUR=<?!= promoJson ?>;var imgData=null;' +
'function $(i){return document.getElementById(i)}' +
'function showCur(p){var c=$("current");if(!p||!p.active){c.innerHTML="<b>אין מבצע פעיל כרגע.</b>";return;}' +
'var d=p.until.split("-").reverse().join("/");c.innerHTML="<div class=\\"muted\\">המבצע הפעיל עכשיו</div><b></b><div class=\\"muted\\"></div>"+(p.image?"<img alt=\\"\\">":"");' +
'c.querySelector("b").textContent=p.title;c.querySelectorAll(".muted")[1].textContent="בתוקף עד "+d;if(p.image)c.querySelector("img").src=p.image;}' +
'var GV=[];function gvEsc(t){return String(t).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}' +
'function gvShow(list,only){GV=list||GV;var q=only?String(only).trim().toUpperCase():"";var L=GV.filter(function(g){return !q||g.code===q});var el=$("gv-list");' +
'if(!L.length){el.innerHTML="<p class=\\"muted\\">"+(q?"לא נמצא שובר ממתין או פעיל עם הקוד הזה.":"אין שוברים ממתינים.")+"</p>";return;}' +
'el.innerHTML=L.map(function(g){var p=g.status==="pending";return "<div class=\\"cur\\" style=\\"display:flex;flex-direction:column;gap:8px;background:#17141A\\"><div><b dir=\\"ltr\\">"+gvEsc(g.code)+"</b> · ₪"+g.amount+" · "+(p?"<span style=\\"color:#F0B860\\">ממתין לתשלום</span>":"<span style=\\"color:#5FD39A\\">פעיל</span>")+"</div><div class=\\"muted\\">מ"+gvEsc(g.from)+" ("+gvEsc(g.phone)+") ל"+gvEsc(g.to)+" · "+gvEsc(g.pay)+" · "+gvEsc(g.created)+"</div><div class=\\"row\\" style=\\"flex-wrap:wrap\\">"+(p?"<button class=\\"pri\\" style=\\"height:46px;padding:0 16px;background:#13A076\\" data-c=\\""+g.code+"\\" data-a=\\"ok\\">✔ התשלום התקבל</button><button class=\\"sec\\" style=\\"padding:0 14px\\" data-c=\\""+g.code+"\\" data-a=\\"cancel\\">ביטול</button>":"<button class=\\"sec\\" style=\\"padding:0 14px\\" data-c=\\""+g.code+"\\" data-a=\\"used\\">סימון שמומש</button>")+"</div></div>"}).join("");}' +
'$("gv-list").addEventListener("click",function(e){var b=e.target.closest("button[data-a]");if(!b)return;var a=b.getAttribute("data-a"),c=b.getAttribute("data-c");if(a==="cancel"&&!confirm("לבטל את השובר "+c+"?"))return;b.disabled=true;$("gv-msg").textContent="שומר…";' +
'google.script.run.withSuccessHandler(function(l){gvShow(l,$("gv-code").value);$("gv-msg").textContent={ok:"✔ השובר הופעל – הקונה יראה אותו פתוח באפליקציה",used:"✔ סומן שמומש",cancel:"השובר בוטל"}[a];}).withFailureHandler(function(err){b.disabled=false;$("gv-msg").textContent="שגיאה: "+err.message;}).giftAdminSet(KEY,c,a);});' +
'$("gv-find").addEventListener("click",function(){gvShow(null,$("gv-code").value)});$("gv-code").addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();gvShow(null,$("gv-code").value)}});' +
'google.script.run.withSuccessHandler(function(l){gvShow(l)}).withFailureHandler(function(err){$("gv-list").innerHTML="";$("gv-msg").textContent="שגיאה: "+err.message;}).giftAdminList(KEY);' +
'function hlShow(l){var el=$("hl-list");if(!l||!l.length){el.innerHTML="<p class=\\"muted\\">אין הצהרות עדיין.</p>";return;}' +
'el.innerHTML=l.map(function(h){var c=/⛔/.test(h.status)?"#F28B8B":/⚠/.test(h.status)?"#F0B860":"#8FD3C8";return "<div class=\\"cur\\" style=\\"background:#17141A;display:flex;flex-direction:column;gap:4px\\"><div><b>"+gvEsc(h.name)+"</b> · <span style=\\"color:"+c+"\\">"+gvEsc(h.status)+"</span></div><div class=\\"muted\\">נשלחה "+gvEsc(h.when)+(h.date?" · קעקוע "+gvEsc(h.date):"")+(h.area?" · "+gvEsc(h.area):"")+"</div>"+(/^https:\\/\\/(drive|docs)\\.google\\.com\\//.test(h.pdf)?"<a class=\\"sec\\" style=\\"display:flex;align-items:center;justify-content:center;text-decoration:none\\" target=\\"_blank\\" rel=\\"noopener\\" href=\\""+gvEsc(h.pdf)+"\\">פתיחת ההצהרה (PDF)</a>":"")+"</div>"}).join("");}' +
'google.script.run.withSuccessHandler(hlShow).withFailureHandler(function(err){$("hl-list").innerHTML="<p class=\\"muted\\">שגיאה בטעינה</p>";}).healthList(KEY);' +
'showCur(CUR);if(CUR){$("title").value=CUR.title||"";$("text").value=CUR.text||"";$("until").value=CUR.until||"";}' +
'$("img").addEventListener("change",function(e){var f=e.target.files[0];if(!f)return;var r=new FileReader();r.onload=function(){var im=new Image();im.onload=function(){var s=Math.min(1,1080/Math.max(im.width,im.height));var cv=document.createElement("canvas");cv.width=Math.round(im.width*s);cv.height=Math.round(im.height*s);cv.getContext("2d").drawImage(im,0,0,cv.width,cv.height);imgData=cv.toDataURL("image/jpeg",0.85);$("prev").src=imgData;$("prev").style.display="block";};im.src=r.result;};r.readAsDataURL(f);});' +
'$("f").addEventListener("submit",function(e){e.preventDefault();var b=e.submitter||document.querySelector(".pri");b.disabled=true;$("msg").textContent="מפרסם…";' +
'google.script.run.withSuccessHandler(function(r){b.disabled=false;CUR=r.promo;showCur(CUR);imgData=null;' +
'$("msg").textContent="✔ המבצע פורסם"+(r.push==="sent"?" ונשלחה התראה":r.push==="not-configured"||r.push==="skipped"?"":" (ההתראה לא נשלחה: "+r.push+")");})' +
'.withFailureHandler(function(err){b.disabled=false;$("msg").textContent="שגיאה: "+err.message;})' +
'.savePromo(KEY,{title:$("title").value,text:$("text").value,until:$("until").value,imageData:imgData,keepImage:$("keep").checked,notify:$("notify").checked});});' +
'$("end").addEventListener("click",function(){if(!confirm("להוריד את המבצע מהאפליקציה?"))return;google.script.run.withSuccessHandler(function(){if(CUR)CUR.active=false;showCur(CUR);$("msg").textContent="✔ המבצע הורד";}).endPromo(KEY);});' +
'</script></body></html>';
