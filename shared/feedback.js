// برامج بوك: صندوق «اقتراح أو شكوى» جوه كل برنامج. الرسالة بتروح لصاحب البرنامج في «مخزن»، ورده بيظهر هنا.
// على السيرفر: feedback_send و feedback_mine (server/apps.sql). محتاج قبله config.js و account.js.
// لو المستخدم داخل بحسابه، اسمه بيبان مع الرسالة، وبيشوف الرد من أي جهاز. ومن غير حساب، الجهاز بيتعرف برمز عشوائي
// متخزن عليه بس (السيرفر بيحفظ بصمته). الرسالة مش مربوطة بأرقام الاستخدام المجهولة.
// الأصل هنا في games/shared، ونسخة منه في shared/web (وصلة)، وجرعة وسلّتنا بياخدوه وقت البناء.
'use strict';
(function (root) {
  const KINDS = [['idea', 'فكرة'], ['problem', 'مشكلة في البرنامج'], ['complaint', 'شكوى']];
  const HINT = { idea: 'إيه اللي نفسك يتضاف أو يتغيّر؟', problem: 'إيه اللي حصل؟ وكنت بتعمل إيه ساعتها؟', complaint: 'اكتب شكوتك، وهنرد عليك.' };
  const SAY = {
    'too many': 'بعت رسايل كتير النهارده. جرّب تاني بكرة.',
    'too short': 'اكتب رسالتك الأول.',
    'too long': 'الرسالة طويلة شوية، خليها أقل من 1000 حرف.'
  };
  const MAX = 1000;
  const A = () => root.Acct || null;
  const ls = {
    get(k, d) {
      try {
        const v = localStorage.getItem('fb.' + k);
        return v === null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('fb.' + k, JSON.stringify(v));
      } catch {}
    }
  };
  // رمز الجهاز: عشوائي، بيتعمل مرة واحدة
  function tok() {
    let t = ls.get('tok', '');
    if (!/^[a-f0-9]{32}$/.test(t)) {
      const b = new Uint8Array(16);
      root.crypto.getRandomValues(b);
      t = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
      ls.set('tok', t);
    }
    return t;
  }
  const say = (e) => SAY[e && e.message] || (e instanceof TypeError || /fetch|network/i.test(String(e && e.message)) ? 'مفيش نت، جرّب تاني.' : 'حصلت مشكلة، جرّب تاني.');

  async function send(o) {
    const a = A();
    if (!a || !a.rpc) throw new Error('no account');
    const r = await a.rpc('feedback_send', { a: o.app, p: o.platform, v: o.version || null, k: o.kind, t: o.text, tok: tok() });
    ls.set('sent.' + o.app, true);
    return r;
  }
  async function mine(app) {
    const a = A();
    if (!a || !a.rpc) return [];
    const r = await a.rpc('feedback_mine', { tok: tok(), a: app });
    return Array.isArray(r) ? r : [];
  }
  // كام رد جديد ماشافوش. مبيكلمش السيرفر غير لو الجهاز ده بعت قبل كده، أو داخل بحساب، ومرة كل 6 ساعات بالكتير.
  async function unread(app, force) {
    const a = A();
    const me = a && a.user && a.user();
    if (!ls.get('sent.' + app, false) && !me) return 0;
    const c = ls.get('chk.' + app, null);
    if (!force && c && Date.now() - c.at < 6 * 36e5) return c.n;
    try {
      const list = await mine(app);
      const seen = ls.get('seen.' + app, []);
      const n = list.filter((m) => m.reply && seen.indexOf(m.id) < 0).length;
      ls.set('chk.' + app, { at: Date.now(), n });
      return n;
    } catch {
      return c ? c.n : 0;
    }
  }

  const df = (iso) => {
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long' }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  // بيرسم الصندوق جوه box. o = { app, platform, version, btnClass, onSent, onRead }
  function open(box, o) {
    const doc = box.ownerDocument;
    const mk = (tag, cls, txt) => {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (txt != null) e.textContent = txt;
      return e;
    };
    box.textContent = '';
    const wrap = mk('div', 'fbx');
    const a = A();
    const me = a && a.user && a.user();
    wrap.appendChild(mk('p', 'fbx-note', 'اكتب فكرة أو مشكلة أو شكوى، وهتوصل لصاحب البرنامج على طول.' +
      (me ? ' هيشوف اسمك (' + me.username + ')، ورده هيظهرلك هنا على أي موبايل تدخل منه بحسابك.' : ' ورده هيظهرلك هنا على الجهاز ده. لو دخلت بحسابك، هيشوف اسمك.')));
    let kind = 'idea';
    const kinds = mk('div', 'fbx-kinds');
    kinds.setAttribute('role', 'radiogroup');
    const kb = KINDS.map(([k, t]) => {
      const b = mk('button', 'fbx-kind' + (k === kind ? ' on' : ''), t);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(k === kind));
      b.onclick = () => {
        kind = k;
        for (const x of kb) {
          const on = x === b;
          x.classList.toggle('on', on);
          x.setAttribute('aria-checked', String(on));
        }
        ta.placeholder = HINT[k];
      };
      kinds.appendChild(b);
      return b;
    });
    const ta = mk('textarea', 'fbx-text');
    ta.rows = 5;
    ta.maxLength = MAX;
    ta.placeholder = HINT[kind];
    ta.setAttribute('aria-label', 'رسالتك');
    const count = mk('small', 'fbx-count', '0 من ' + MAX);
    ta.oninput = () => (count.textContent = ta.value.length + ' من ' + MAX);
    const go = mk('button', 'fbx-send' + (o.btnClass ? ' ' + o.btnClass : ''), 'ابعت');
    go.type = 'button';
    const msg = mk('p', 'fbx-msg');
    msg.setAttribute('role', 'status');
    const hist = mk('div', 'fbx-hist');
    go.onclick = async () => {
      const text = ta.value.trim();
      if (text.length < 3) {
        msg.textContent = 'اكتب رسالتك الأول.';
        msg.className = 'fbx-msg err';
        return;
      }
      go.disabled = true;
      msg.textContent = 'بنبعت…';
      msg.className = 'fbx-msg';
      try {
        await send({ app: o.app, platform: o.platform, version: o.version, kind, text });
        ta.value = '';
        count.textContent = '0 من ' + MAX;
        msg.textContent = 'وصلت ✓ شكرًا. لما يرد عليك هتلاقي الرد هنا.';
        if (o.onSent) o.onSent(kind);
        loadHist();
      } catch (e) {
        msg.textContent = say(e);
        msg.className = 'fbx-msg err';
      } finally {
        go.disabled = false;
      }
    };
    async function loadHist() {
      if (!ls.get('sent.' + o.app, false) && !(a && a.user && a.user())) return;
      let list = [];
      try {
        list = await mine(o.app);
      } catch {
        return;
      }
      hist.textContent = '';
      if (!list.length) return;
      hist.appendChild(mk('h4', 'fbx-h', 'رسايلك'));
      const seen = ls.get('seen.' + o.app, []);
      for (const m of list) {
        const it = mk('div', 'fbx-item' + (m.reply ? ' replied' : ''));
        const top = mk('div', 'fbx-top');
        top.appendChild(mk('b', null, (KINDS.find((x) => x[0] === m.kind) || ['', ''])[1]));
        top.appendChild(mk('span', null, df(m.at)));
        it.appendChild(top);
        it.appendChild(mk('p', 'fbx-body', m.body));
        if (m.reply) {
          const r = mk('div', 'fbx-reply' + (seen.indexOf(m.id) < 0 ? ' new' : ''));
          r.appendChild(mk('b', null, 'رد صاحب البرنامج' + (m.replied_at ? ' · ' + df(m.replied_at) : '')));
          r.appendChild(mk('p', null, m.reply));
          it.appendChild(r);
          if (seen.indexOf(m.id) < 0) seen.push(m.id);
        } else it.appendChild(mk('small', 'fbx-wait', 'لسه مفيش رد'));
        hist.appendChild(it);
      }
      ls.set('seen.' + o.app, seen.slice(-100));
      ls.set('chk.' + o.app, { at: Date.now(), n: 0 });
      if (o.onRead) o.onRead();
    }
    wrap.appendChild(kinds);
    wrap.appendChild(ta);
    wrap.appendChild(count);
    wrap.appendChild(go);
    wrap.appendChild(msg);
    wrap.appendChild(hist);
    box.appendChild(wrap);
    loadHist();
    return { focus: () => ta.focus() };
  }

  root.Feedback = { KINDS, send, mine, unread, open, _tok: tok };
})(typeof self !== 'undefined' ? self : this);
