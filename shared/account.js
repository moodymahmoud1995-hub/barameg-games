// حساب اللاعب لألعاب برامج بوك: الدخول باليوزر والباسورد، والرصيد العام، وحفظ كل لعبة في الحساب، والسكور، والتوب 10.
// بيكلم Supabase على طول من غير مكتبات. محتاج games/shared/config.js قبله فيه BARAMEG_CONFIG = {url, key}.
// لو مفيش إعدادات أو مفيش نت (زي جوه Claude)، كل حاجة بتفضل شغالة على الجهاز، والعمليات بتستنى في طابور لحد ما الاتصال يرجع.
(function(){
  const CFG = window.BARAMEG_CONFIG || {};
  const ON = !!(CFG.url && CFG.key);
  const LS = {
    get(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k){ try { localStorage.removeItem(k); } catch (e) {} }
  };
  const SKEY = 'acct.session', QKEY = 'acct.queue', SYNC = 'acct.sync';
  let session = LS.get(SKEY);           // {access_token, refresh_token, expires_at, user:{id}, username}
  const listeners = new Set();
  const emit = () => listeners.forEach(f => { try { f(api.user()); } catch (e) {} });

  // اليوزر نيم بيتحوّل لإيميل ثابت مش حقيقي، عشان Supabase محتاج إيميل. محدش بيبعت عليه رسايل.
  async function emailFor(name){
    const n = String(name).trim().toLowerCase();
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(n));
    const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    return 'u' + hex.slice(0, 24) + '@players.barameg.app';
  }
  const okName = n => /^[A-Za-z0-9_\u0621-\u064A\u0660-\u0669]{3,20}$/.test(String(n).trim());

  async function call(path, opts){
    opts = opts || {};
    const h = Object.assign({ apikey: CFG.key, 'Content-Type': 'application/json' }, opts.headers || {});
    if (opts.auth !== false && session && session.access_token) h.Authorization = 'Bearer ' + session.access_token;
    const r = await fetch(CFG.url + path, { method: opts.method || 'POST', headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const txt = await r.text();
    let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
    if (!r.ok) { const err = new Error((data && (data.msg || data.message || data.error_description || data.error)) || ('HTTP ' + r.status)); err.status = r.status; err.data = data; throw err; }
    return data;
  }
  function keep(s, username){
    if (!s || !s.access_token) return;
    session = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || (Math.floor(Date.now() / 1000) + (s.expires_in || 3600)), user: { id: s.user && s.user.id }, username: username || (session && session.username) || (s.user && s.user.user_metadata && s.user.user_metadata.username) || '', coins: session && session.coins || 0 };
    LS.set(SKEY, session);
  }
  async function fresh(){
    if (!session) return false;
    if (session.expires_at - 60 > Date.now() / 1000) return true;
    try { keep(await call('/auth/v1/token?grant_type=refresh_token', { auth: false, body: { refresh_token: session.refresh_token } })); return true; }
    catch (e) { if (e.status === 400 || e.status === 401) { session = null; LS.del(SKEY); emit(); } return false; }
  }
  // رسايل الأخطاء بالعربي
  function say(e){
    const m = String(e && e.message || '');
    if (/already registered|already exists|duplicate/i.test(m)) return 'اليوزر نيم ده متاخد، جرّب اسم تاني';
    if (/invalid login|invalid credentials/i.test(m)) return 'اليوزر نيم أو الباسورد غلط';
    if (/password/i.test(m) && /6|short|least/i.test(m)) return 'الباسورد لازم يبقى 6 حروف أو أكتر';
    if (/bad username/i.test(m) || /Database error saving new user/i.test(m)) return 'اليوزر نيم من 3 لـ 20 حرف: عربي أو إنجليزي أو أرقام أو _';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'مفيش اتصال بالنت دلوقتي';
    if (/rate limit|too many/i.test(m)) return 'محاولات كتير ورا بعض، استنى شوية';
    return 'حصلت مشكلة، جرّب تاني';
  }

  // طابور العمليات: الكوينز والسكور مش بيضيعوا لو النت قاطع.
  // كل عملية عليها رقم وصاحبها (u). اللي اتعمل من غير حساب بيتحسب لأول حساب يدخل على الجهاز ده.
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const mine = o => !o.u || (session && o.u === session.user.id);
  function enqueue(op){
    op.id = uid(); op.u = session ? session.user.id : null;
    const q = LS.get(QKEY) || []; q.push(op); while (q.length > 300) q.shift(); LS.set(QKEY, q); flushSoon();
  }
  let flushing = false, flushT = 0;
  function flushSoon(ms){ clearTimeout(flushT); flushT = setTimeout(flush, ms == null ? 600 : ms); }
  async function send(op){
    if (op.t === 'earn') { const bal = await call('/rest/v1/rpc/earn', { body: { g: op.g, amount: op.a, why: op.why || null } }); if (typeof bal === 'number') { session.coins = bal; LS.set(SKEY, session); emit(); } }
    else if (op.t === 'score') await call('/rest/v1/rpc/submit_score', { body: { g: op.g, s: op.a } });
    else if (op.t === 'save') await call('/rest/v1/saves?on_conflict=user_id,game', { headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { user_id: session.user.id, game: op.g, data: op.d, updated_at: new Date(op.ts).toISOString() } });
  }
  async function flush(){
    if (!ON || flushing || !session) return;
    flushing = true;
    let retried = false;
    try {
      if (!(await fresh())) return;
      // اللي اتلعب من غير حساب بيتحسب للحساب لو من آخر يومين بس، عشان ترتيب الأسبوع يفضل عادل
      const old = Date.now() - 48 * 3600e3;
      LS.set(QKEY, (LS.get(QKEY) || []).filter(o => o.u || (o.ts || 0) > old));
      for (;;) {
        const op = (LS.get(QKEY) || []).find(mine);
        if (!op || !session) break;
        try { await send(op); }
        catch (e) {
          if (!e.status || e.status >= 500 || e.status === 429) { flushSoon(30000); break; }   // مشكلة نت أو سيرفر: نجرب بعدين
          if (e.status === 401 && !retried) { retried = true; session.expires_at = 0; if (await fresh()) continue; break; }
          if (/too fast/i.test(e.message)) { flushSoon(5500); break; }
          // أي رفض تاني من السيرفر (زي لعبة مش معروفة): العملية دي بتتشال عشان ما توقفش الباقي
        }
        // بنشيلها بالرقم بتاعها من النسخة اللي في التخزين دلوقتي، عشان أي عملية جديدة اتضافت وإحنا مستنيين ما تضيعش
        LS.set(QKEY, (LS.get(QKEY) || []).filter(o => o.id !== op.id));
      }
    } finally { flushing = false; }
  }

  const api = {
    on: ON,
    user(){ return session ? { id: session.user.id, username: session.username, coins: session.coins || 0 } : null; },
    onChange(f){ listeners.add(f); return () => listeners.delete(f); },
    okName,
    async signUp(name, pass){
      if (!ON) throw new Error('offline');
      name = String(name).trim();
      if (!okName(name)) throw new Error(say({ message: 'bad username' }));
      if (String(pass).length < 6) throw new Error('الباسورد لازم يبقى 6 حروف أو أكتر');
      try {
        const free = await call('/rest/v1/rpc/username_free', { auth: false, body: { name } });
        if (free === false) throw new Error('already registered');
        const r = await call('/auth/v1/signup', { auth: false, body: { email: await emailFor(name), password: pass, data: { username: name } } });
        if (!r || !r.access_token) throw new Error('confirm');
        keep(r, name); await api.refresh(); emit(); flushSoon(0); return api.user();
      } catch (e) { if (e.message === 'confirm') throw new Error('الحساب اتعمل بس محتاج تفعيل من السيرفر'); throw new Error(say(e)); }
    },
    async signIn(name, pass){
      if (!ON) throw new Error('offline');
      name = String(name).trim();
      try {
        const r = await call('/auth/v1/token?grant_type=password', { auth: false, body: { email: await emailFor(name), password: pass } });
        keep(r, name); await api.refresh(); emit(); flushSoon(0); return api.user();
      } catch (e) { throw new Error(say(e)); }
    },
    async signOut(){ try { if (session) await call('/auth/v1/logout', {}); } catch (e) {} session = null; LS.del(SKEY); emit(); },
    async refresh(){
      if (!ON || !session || !(await fresh())) return api.user();
      try {
        const rows = await call('/rest/v1/profiles?select=username,coins&id=eq.' + session.user.id, { method: 'GET' });
        if (rows && rows[0]) { session.username = rows[0].username; session.coins = rows[0].coins; LS.set(SKEY, session); emit(); }
      } catch (e) {}
      return api.user();
    },
    // اللعبة بتقول كسبت كام كوين، والسيرفر بيحسبهم في الرصيد العام بحدود كل لعبة
    earn(game, amount, why){ amount = Math.floor(amount); if (amount > 0) enqueue({ t: 'earn', g: game, a: amount, why: why || '', ts: Date.now() }); },
    score(game, value){ value = Math.floor(value); if (value >= 0) enqueue({ t: 'score', g: game, a: value, ts: Date.now() }); },
    // حفظ اللعبة في الحساب (آخر نسخة بس)
    save(game, data){
      if (!session) return;
      const ts = Date.now(), u = session.user.id, q = (LS.get(QKEY) || []).filter(o => !(o.t === 'save' && o.g === game && o.u === u));
      q.push({ t: 'save', g: game, d: data, ts, id: uid(), u }); LS.set(QKEY, q);
      const s = LS.get(SYNC) || {}; s[game] = ts; LS.set(SYNC, s); flushSoon(1500);
    },
    // لما اللاعب يدخل من جهاز جديد: نسخة الحساب تتكتب على الجهاز لو أحدث من اللي عليه
    async pullSaves(keys){
      if (!ON || !session || !(await fresh())) return 0;
      const rows = await call('/rest/v1/saves?select=game,data,updated_at', { method: 'GET' });
      const s = LS.get(SYNC) || {}; let n = 0;
      for (const r of rows || []) {
        const ts = Date.parse(r.updated_at), k = keys[r.game];
        if (!k || !(ts > (s[r.game] || 0))) continue;
        try { localStorage.setItem(k, JSON.stringify(r.data)); s[r.game] = ts; n++; } catch (e) {}
      }
      LS.set(SYNC, s); return n;
    },
    async top10(game, period){ if (!ON) return null; await fresh(); return call('/rest/v1/rpc/top10', { body: { g: game, period } }); },
    async myRank(game, period){ if (!ON || !session || !(await fresh())) return null; const r = await call('/rest/v1/rpc/my_rank', { body: { g: game, period } }); return r && r[0] || null; },
    // أي دالة تانية على السيرفر (زي المتجر والأرقام). auth: false = من غير الحساب خالص
    async rpc(name, body, o){
      if (!ON) throw new Error('offline');
      o = o || {};
      if (o.auth !== false && session) await fresh();
      try { return await call('/rest/v1/rpc/' + name, { body: body || {}, auth: o.auth }); }
      catch (e) { e.say = say(e); throw e; }
    },
    flush
  };
  window.Acct = api;
  if (ON) { addEventListener('online', () => flushSoon(0)); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); }); flushSoon(1000); }
})();
