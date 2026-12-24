// برامج بوك جوه كل برنامج: «فيه نسخة جديدة» و«برامج تانية من برامج بوك»، من ملف apps.json العام في ريبو برامج بوك.
// الأصل هنا في games/shared. نسخه لازم تفضل زيه بالظبط (التجارب بتتأكد):
//   shared/web/bbapps.js (وصلة على الموبايل)، desktop/app/src/bbapps.js (وصلة على الكمبيوتر)، وجرعة بتاخده وقت البناء.
// أي برنامج جديد بيتضاف لـ apps.json بيظهر لوحده في «برامج تانية» عند الكل، وعليه «جديد» أول أسبوع.
// مبيبعتش أي بيانات (طلب GET عادي من غير كوكيز ولا حساب)، ومبيحمّلش ولا بيسطّب حاجة لوحده:
// الزرار بيفتح ملف التحميل أو الصفحة في المتصفح، والتسطيب بإيد المستخدم.
// اللينكات المقبولة بس: ملفات وصفحات الإصدارات في ريبو برامج بوك، وموقع ألعاب برامج بوك. والأيقونات صور جوه الملف نفسه (data:).
'use strict';
(function (root, make) {
  const M = make();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.BBApps = M;
})(typeof self !== 'undefined' ? self : this, function () {
  const SRC = 'https://raw.githubusercontent.com/moodymahmoud1995-hub/barameg-book/main/apps.json';
  const REL = '/moodymahmoud1995-hub/barameg-book/releases/';
  const SITE = { host: 'moodymahmoud1995-hub.github.io', path: '/barameg-games/' };
  const T = { every: 12 * 36e5, fresh: 7 * 864e5, timeout: 10000 }; // الاختبارات بتصغّرهم

  // 1.6.10 أحدث من 1.6.9
  const parts = (v) => String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
  function newer(a, b) {
    const x = parts(a);
    const y = parts(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    }
    return false;
  }
  // kind: 'download' أو 'tag' (ريبو برامج بوك)، أو 'web' (موقع الألعاب)
  function okUrl(u, kind) {
    if (typeof u !== 'string' || u.length > 300 || /[\s"'<>\\`]/.test(u) || /\/\.\.?(\/|$)/.test(u)) return false;
    let x;
    try {
      x = new URL(u);
    } catch {
      return false;
    }
    if (x.protocol !== 'https:' || x.search || x.hash || x.username || x.password || x.port) return false;
    if (kind === 'web') return x.host === SITE.host && x.pathname.startsWith(SITE.path);
    return (kind === 'download' || kind === 'tag') && x.host === 'github.com' && x.pathname.startsWith(REL + kind + '/');
  }
  const okIcon = (s) => typeof s === 'string' && s.length <= 40000 && /^data:image\/(png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
  // نص عادي: من غير علامات تحكم أو اتجاه مخفية، وبطول محدود
  const text = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim().slice(0, n) : '');

  // بياخد من apps.json اللي محتاجينه بس، وبيشيل أي لينك أو أيقونة مش مقبولة
  function clean(list) {
    if (!Array.isArray(list)) return null;
    const out = [];
    const ids = new Set();
    for (const a of list.slice(0, 40)) {
      if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !/^[a-z0-9-]{2,24}$/.test(a.id) || ids.has(a.id)) continue;
      const e = { id: a.id, name: text(a.name, 40), about: text(a.about, 220), files: {} };
      if (!e.name) continue;
      if (typeof a.version === 'string' && /^\d{1,4}(\.\d{1,4}){1,3}$/.test(a.version)) e.version = a.version;
      if (okUrl(a.release, 'tag')) e.release = a.release;
      const f = a.files && typeof a.files === 'object' ? a.files : {};
      for (const p of ['android', 'windows']) {
        const x = f[p];
        if (x && typeof x === 'object' && okUrl(x.url, 'download')) e.files[p] = { url: x.url, bytes: Number.isFinite(+x.bytes) && +x.bytes > 0 ? Math.round(+x.bytes) : 0 };
      }
      const web = a.url || a.web; // الملف فيه url، والنسخة المتنضّفة فيها web
      if (okUrl(web, 'web')) e.web = web;
      if (okIcon(a.icon)) e.icon = a.icon;
      const cta = text(a.cta, 14);
      if (cta) e.cta = cta;
      ids.add(a.id);
      out.push(e);
    }
    return out;
  }

  // النسخة الجديدة من البرنامج ده: { version, url, page, bytes } أو null
  function pick(list, app, cur, platform) {
    const w = (clean(list) || []).find((a) => a.id === app);
    if (!w || !w.version || !newer(w.version, cur)) return null;
    const f = w.files[platform];
    const url = f ? f.url : w.release || null;
    if (!url) return null;
    return { version: w.version, url, page: w.release || url, bytes: f ? f.bytes : 0 };
  }

  // البرامج التانية. seen = {id: أول مرة ظهر فيها}؛ أول مرة خالص (seen فاضي) مفيش حاجة بتبقى «جديد».
  function others(list, app, platform, seen, now) {
    now = now || Date.now();
    const first = !seen || typeof seen !== 'object';
    const next = first ? {} : Object.assign({}, seen);
    const out = [];
    for (const a of clean(list) || []) {
      if (a.id === app) continue;
      const mine = a.files[platform];
      const any = a.files.android || a.files.windows;
      let kind, url, size = 0, other = '';
      if (mine) {
        kind = 'file';
        url = mine.url;
        size = mine.bytes;
      } else if (a.web) {
        kind = 'web';
        url = a.web;
      } else if (a.release || any) {
        kind = 'page';
        url = a.release || any.url;
        other = a.files.android ? 'android' : a.files.windows ? 'windows' : '';
      } else continue;
      if (!(typeof next[a.id] === 'number')) next[a.id] = first ? 0 : now;
      const t = next[a.id];
      out.push({ id: a.id, name: a.name, about: a.about, icon: a.icon || '', kind, url, size, other, cta: a.cta || '', isNew: t > 0 && now - t < T.fresh });
    }
    out.sort((a, b) => b.isNew - a.isNew);
    return { list: out, seen: next };
  }

  function label(it) {
    if (it.kind === 'file') return 'نزّله' + (it.size ? ' · ' + Math.max(1, Math.round(it.size / 1048576)) + ' ميجا' : '');
    if (it.kind === 'web') return it.cta || 'افتحه';
    return it.other === 'windows' ? 'للكمبيوتر' : it.other === 'android' ? 'للموبايل' : 'شوف صفحته';
  }
  // كارت برنامج كـ لينك (للموبايل: اللينك بيفتح في المتصفح). كله textContent، مفيش HTML من الملف.
  function card(it, doc) {
    doc = doc || document;
    const a = doc.createElement('a');
    a.className = 'bbapp';
    a.href = it.url;
    a.setAttribute('data-app', it.id);
    const ic = doc.createElement(it.icon ? 'img' : 'span');
    ic.className = 'bbapp-ic';
    if (it.icon) {
      ic.src = it.icon;
      ic.alt = '';
    } else ic.textContent = (it.name || '؟').charAt(0);
    const tx = doc.createElement('span');
    tx.className = 'bbapp-tx';
    const b = doc.createElement('b');
    b.textContent = it.name;
    if (it.isNew) {
      const n = doc.createElement('em');
      n.className = 'bbapp-new';
      n.textContent = 'جديد';
      b.appendChild(n);
    }
    const sm = doc.createElement('small');
    sm.textContent = it.about;
    tx.appendChild(b);
    tx.appendChild(sm);
    const go = doc.createElement('span');
    go.className = 'bbapp-go';
    go.textContent = label(it);
    a.appendChild(ic);
    a.appendChild(tx);
    a.appendChild(go);
    return a;
  }

  // ===== على الموبايل: الملف بيتخزن 12 ساعة، ولو النت قاطع بيستخدم آخر نسخة =====
  function ls(k, v) {
    try {
      if (v === undefined) {
        const x = localStorage.getItem('bbapps.' + k);
        return x === null ? null : JSON.parse(x);
      }
      localStorage.setItem('bbapps.' + k, JSON.stringify(v));
    } catch {}
    return null;
  }
  async function fetchList(fetchImpl, timeout) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ac && setTimeout(() => ac.abort(), timeout || T.timeout);
    try {
      const r = await (fetchImpl || fetch)(SRC, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ac ? ac.signal : undefined });
      if (!r.ok) throw new Error('http ' + r.status);
      const list = clean(await r.json());
      if (!list) throw new Error('bad list');
      return list;
    } finally {
      clearTimeout(timer);
    }
  }
  // { update, others, from: 'net' | 'cache' | 'failed' }
  async function load(o) {
    o = o || {};
    let list = ls('list');
    let from = 'cache';
    if (o.force || !Array.isArray(list) || Date.now() - (ls('at') || 0) >= T.every) {
      try {
        list = await fetchList(o.fetchImpl);
        ls('at', Date.now());
        ls('list', list);
        from = 'net';
      } catch {
        from = 'failed'; // بنجرّب تاني المرة الجاية
      }
    }
    if (!Array.isArray(list)) return { update: null, others: [], from };
    const r = others(list, o.app, o.platform, ls('seen'), Date.now());
    ls('seen', r.seen);
    return { update: pick(list, o.app, o.version, o.platform), others: r.list, from };
  }

  return { SRC, T, newer, okUrl, okIcon, clean, pick, others, label, card, load, fetchList };
});
