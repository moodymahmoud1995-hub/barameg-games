// بيخلّي الألعاب تفتح حتى من غير نت أو والنت ضعيف، وهي متثبتة كتطبيق.
// صفحات الموقع: بيجيب الجديد من النت الأول، ولو النت قاطع أو الصفحة اتأخرت أكتر من 3 ثواني بيفتح النسخة اللي عنده،
// وساعتها ملفات الصفحة دي كمان بتيجي من نفس النسخة على طول عشان ما تستناش النت تاني. والنسخة بتتحدّث في الخلفية.
// الخطوط بتتحفظ أول مرة. وأي طلب للسيرفر بتاع الحسابات (Supabase) بيروح للنت على طول ومش بيتحفظ.
const V = 'barameg-games-v4', FONTS = 'barameg-fonts';
const CORE = ['index.html', 'manifest.webmanifest', 'shared/config.js', 'shared/account.js', 'shared/app.js', 'shared/bbapps.js', 'shared/feedback.js',
  'rassa/index.html', 'kanz/index.html', 'ezba/index.html', 'kelma/index.html', 'domino/index.html', 'tawla/index.html',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png'];
const HOME = new URL('index.html', self.location).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(p => new Request(new URL(p, self.location), { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// "rassa/" و "rassa/index.html" نفس الصفحة، فبيتحفظوا تحت اسم واحد
const keyOf = u => new URL(u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname, u.origin).href;

// الصفحات اللي اتفتحت من النسخة المحفوظة: ملفاتها بتيجي من نفس النسخة
const saved = new Set();
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    const key = keyOf(u), nav = r.mode === 'navigate';
    const net = fetch(r).then(res => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(V).then(c => c.put(key, copy)); }
      return res;
    });
    e.waitUntil(net.then(() => {}, () => {}));
    const useSaved = hit => { if (nav && e.resultingClientId) saved.add(e.resultingClientId); return hit; };
    e.respondWith(caches.match(key).then(hit => {
      if (!hit) return net.catch(() => nav ? caches.match(HOME).then(h => h || Response.error()) : Response.error());
      if (!nav && saved.has(e.clientId)) return hit;
      return Promise.race([net.catch(() => useSaved(hit)), new Promise(ok => setTimeout(() => ok(useSaved(hit)), nav ? 3000 : 2500))]);
    }));
    return;
  }
  if (u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(c => c.match(r).then(hit => hit || fetch(r).then(res => {
      if (res.ok || res.type === 'opaque') c.put(r, res.clone());
      return res;
    }))));
  }
});
