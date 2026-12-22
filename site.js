/* הדף שפותח את התוכנה: כניסה עם Google, הורדת התוכנה (מוצפנת), ושמירה בחשבון.
   כאן אין שום פרט על לקוחות או תעריפים. הם נמצאים רק בתוך app.enc, והמפתח שלו מגיע אחרי כניסה של חשבון מורשה. */
(() => {
  'use strict';
  const CFG = {
    url: 'https://srvxqyvspoloyqvmzxrz.supabase.co',
    key: 'sb_publishable_RpypZ8Q625Mr_WweOlla-Q_PSrGqrua', // מפתח ציבורי, מיועד להופיע בדף. ההרשאות נבדקות במסד
    site: 'https://koominim.github.io/yishaykoom-consulting/'
  };
  const APP = document.currentScript.dataset.app;
  const AUTHKEY = 'yk-auth', RECKEY = 'yk-site:', MSGKEY = 'yk-site-msg';
  const $ = (s) => document.querySelector(s);

  /* ---------- אחסון במכשיר ---------- */
  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ---------- השוואה ואיחוד ---------- */
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  function eq(a, b) {
    if (a === b) return true;
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => eq(x, b[i]));
    if (isObj(a) && isObj(b)) { const ka = Object.keys(a); return ka.length === Object.keys(b).length && ka.every((k) => k in b && eq(a[k], b[k])); }
    return false;
  }
  // תווים שהמסד לא מקבל (אפס, וחצי אימוג'י שנחתך) יוצאים, כדי ששמירה לא תיכשל בגללם
  const clean = (k, v) => (typeof v === 'string' ? v.replace(/\u0000/g, '').replace(/[\uD800-\uDFFF]/gu, '') : v);
  const clone = (o) => JSON.parse(JSON.stringify(o, clean));
  // b = מה ששניהם הכירו, m = כאן, t = במכשיר האחר. כל שינוי נשמר. אם אותו פרט השתנה בשניהם, נשאר מה שכאן.
  function merge(b, m, t) {
    if (eq(m, t) || eq(t, b)) return m;
    if (eq(m, b)) return t;
    if (isObj(m) && isObj(t)) {
      const o = {}, bb = isObj(b) ? b : {};
      for (const k of new Set([...Object.keys(m), ...Object.keys(t)])) { const v = merge(bb[k], m[k], t[k]); if (v !== undefined) o[k] = v; }
      return o;
    }
    if (Array.isArray(m) && Array.isArray(t)) {
      const bb = Array.isArray(b) ? b : [], all = [...bb, ...m, ...t];
      const id = all.every((x) => typeof x === 'string') ? (x) => x : all.every((x) => isObj(x) && typeof x.id === 'string') ? (x) => x.id : null;
      if (id) return mergeList(id, bb, m, t);
    }
    return m === undefined ? t : m;
  }
  function mergeList(id, b, m, t) {
    const B = new Map(b.map((x) => [id(x), x])), M = new Map(m.map((x) => [id(x), x])), T = new Map(t.map((x) => [id(x), x]));
    const mineMoved = !eq(m.map(id).filter((k) => B.has(k)), b.map(id).filter((k) => M.has(k)));
    const lead = [...(mineMoved ? M : T).keys()], rest = [...(mineMoved ? T : M).keys()], order = [...lead];
    // מה שנמצא רק ברשימה השנייה נכנס אחרי השכן שהיה לו שם
    rest.forEach((k, i) => { if (order.includes(k)) return; let at = 0; for (let j = i - 1; j >= 0; j--) { const p = order.indexOf(rest[j]); if (p >= 0) { at = p + 1; break; } } order.splice(at, 0, k); });
    return order.map((k) => merge(B.get(k), M.get(k), T.get(k))).filter((x) => x !== undefined);
  }

  /* ---------- מסך הכניסה ---------- */
  const box = $('#login'), btn = $('#lgBtn');
  function view(mode, err) { // wait | login | retry
    box.dataset.mode = mode; box.hidden = false;
    btn.hidden = mode === 'wait'; btn.disabled = false; btn.removeAttribute('aria-busy');
    btn.classList.toggle('plain', mode === 'retry');
    $('#lgBtnL').textContent = mode === 'retry' ? 'ניסיון נוסף' : 'כניסה עם Google';
    $('#lgErr').hidden = !err; $('#lgErr').textContent = err || '';
  }
  btn.addEventListener('click', () => {
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    if (box.dataset.mode === 'retry') { location.reload(); return; }
    $('#lgBtnL').textContent = 'מתחבר…'; $('#lgErr').hidden = true;
    login();
  });
  addEventListener('pageshow', (e) => { if (e.persisted && box.isConnected && box.dataset.mode === 'login') view('login'); });

  const sb = window.supabase.createClient(CFG.url, CFG.key, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: AUTHKEY }
  });
  async function login() {
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: CFG.site, queryParams: { prompt: 'select_account' } } });
    if (error && box.isConnected) view('login', 'הכניסה לא הצליחה. אפשר לנסות שוב.');
  }
  // כל פנייה לשרת מוגבלת בזמן, כדי שרשת תקועה לא תשאיר מסך מחכה
  async function ask(q, ms = 20000) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { return await q.abortSignal(c.signal); } catch (e) { return { data: null, error: e, status: 0 }; } finally { clearTimeout(t); }
  }
  const boot = () => ask(sb.rpc('boot'));
  async function auth() {
    const { data: { session } } = await sb.auth.getSession();
    return { apikey: CFG.key, authorization: `Bearer ${session ? session.access_token : ''}` };
  }

  /* ---------- התוכנה עצמה ---------- */
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  let bytes = null;
  const appBytes = () => (bytes = bytes || fetch(`app.enc?v=${APP}`).then((r) => { if (!r.ok) throw new Error('app ' + r.status); return r.arrayBuffer(); }).catch((e) => { bytes = null; throw e; }));
  async function openApp(key) {
    const raw = await appBytes();
    const k = await crypto.subtle.importKey('raw', b64(key), 'AES-GCM', false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, k, raw.slice(12));
    return new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  function mount(html) {
    const d = new DOMParser().parseFromString(html, 'text/html');
    document.querySelectorAll('head [data-shell]').forEach((n) => n.remove());
    const have = new Set([...document.querySelectorAll('head link[href]')].map((l) => l.getAttribute('href')));
    for (const n of [...d.head.childNodes]) if (!(n.nodeName === 'LINK' && have.has(n.getAttribute('href')))) document.head.append(document.importNode(n, true));
    document.body.replaceChildren(...[...d.body.childNodes].map((n) => document.importNode(n, true)));
    // סקריפט שהועתק לא רץ מעצמו. יוצרים אותו מחדש, לפי הסדר
    document.querySelectorAll('head script:not([src]), body script:not([src])').forEach((o) => { const s = document.createElement('script'); s.textContent = o.textContent; o.replaceWith(s); });
    dispatchEvent(new Event('load'));
  }

  /* ---------- שמירה בחשבון ----------
     doc = מה שצריך להיות שמור. base = מה ששמור בחשבון בגרסה rev. seen = מה שהתוכנה מציגה.
     כל שינוי נכתב קודם במכשיר, ואחרי רגע עולה לחשבון. אם מכשיר אחר שמר בינתיים, מאחדים. */
  function makeSync(user, rec) {
    const K = RECKEY + user.id;
    const S = { key: rec.key, rev: rec.rev || 0, doc: rec.doc || null, base: rec.dirty ? rec.base || null : rec.doc || null, dirty: !!rec.dirty };
    let app = null, seen = S.doc, waiting = false, pushing = false, timer = 0, fails = 0, lastCheck = 0, lastVer = Date.now(), gone = false;
    const persist = () => {
      if (gone) return;
      const o = { key: S.key, rev: S.rev, doc: S.doc, dirty: S.dirty };
      if (!S.dirty || !ls.set(K, { ...o, base: S.base })) ls.set(K, o);
    };
    const tell = (s) => { if (app) app.state(s); };
    const later = (ms) => { clearTimeout(timer); timer = setTimeout(push, ms); };

    function save(db) {
      const nd = clone(db);
      S.doc = waiting ? merge(seen, nd, S.doc) : nd; seen = nd;
      S.dirty = !eq(S.doc, S.base); persist();
      if (S.dirty && !fails) later(900);
      return true;
    }
    function show() {
      if (!waiting || !app) return;
      const r = app.apply(clone(S.doc));
      if (r) { seen = clone(r); waiting = false; } else setTimeout(show, 1500);
    }
    function take(theirs, rev) {
      S.doc = S.dirty && S.base ? merge(S.base, S.doc, theirs) : theirs;
      S.base = theirs; S.rev = rev; S.dirty = !eq(S.doc, theirs); persist();
      if (!waiting && !eq(S.doc, seen)) { waiting = true; show(); }
    }
    async function push() {
      clearTimeout(timer);
      if (pushing || !S.dirty || gone) return;
      pushing = true;
      const sent = S.doc;
      const { data, error, status } = await ask(sb.rpc('save_doc', { p_doc: sent, p_base: S.rev }));
      pushing = false;
      if (gone) return;
      if (error || !data) { await failed(error || {}, status); return; }
      fails = 0; tell('ok');
      if (data.ok) { S.rev = data.rev; S.base = sent; S.dirty = !eq(S.doc, sent); persist(); }
      else take(data.doc, data.rev);
      if (S.dirty) later(300);
    }
    async function failed(error, status) {
      fails++;
      if (error.code === '42501' || status === 401 || status === 403) {
        const { data: { session } } = await sb.auth.getSession();
        if (!session) { tell('auth'); return; }
        const r = await boot();
        if (r.data && r.data.allowed === false) { deny(user.email); return; }
        if (status === 401) await sb.auth.refreshSession();
      }
      if (fails > 1 || !navigator.onLine) tell('wait');
      later(Math.min(60000, 2000 * 2 ** Math.min(fails, 5)));
    }
    // בחזרה לדף: האם נשמר משהו ממכשיר אחר, והאם יש גרסה חדשה של התוכנה
    async function check(force) {
      if (gone || pushing || (!force && Date.now() - lastCheck < 8000)) return;
      lastCheck = Date.now();
      if (S.dirty) { fails = 0; push(); return; }
      const rev0 = S.rev, q = await ask(sb.from('docs').select('rev').eq('user_id', user.id).maybeSingle());
      if (q.error || (q.data && q.data.rev === S.rev)) return;
      const r = await boot();
      if (r.error || !r.data) return;
      if (!r.data.allowed) { deny(user.email); return; }
      if (!r.data.doc || pushing || S.rev !== rev0 || r.data.rev <= S.rev) return;
      take(r.data.doc, r.data.rev);
      if (S.dirty) later(300);
    }
    async function newVersion() {
      if (Date.now() - lastVer < 5 * 60000) return;
      lastVer = Date.now();
      try {
        const v = await (await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' })).json();
        if (v.app && v.app !== APP && app && app.idle()) { await push(); location.reload(); }
      } catch (e) {}
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) push(); else { check(); newVersion(); } });
    addEventListener('focus', () => check());
    addEventListener('online', () => check(true));
    sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && !gone) tell('auth'); });

    return {
      S, check, take,
      forget() { gone = true; clearTimeout(timer); ls.del(K); },
      api: {
        get doc() { return S.doc ? clone(S.doc) : null; },
        email: user.email || '', save, login, retry() { fails = 0; check(true); },
        attach(a) { app = a; show(); },
        // העוזר והמשוב: פונקציות בשרת, עם הכניסה של מי שמחובר
        assist: { url: CFG.url + '/functions/v1/assist', auth },
        // כמה משובים עוד לא נקראו: מספר אצל יאיר, null אצל כל השאר, undefined כשאין תשובה
        feedback: { url: CFG.url + '/functions/v1/feedback', auth, ver: APP, async unread() { const { data, error } = await ask(sb.rpc('feedback_unread')); return error ? undefined : data; } },
        async signOut() {
          if (S.dirty) await push();
          gone = true; clearTimeout(timer);
          if (!S.dirty) ls.del(K); // מה שעוד לא עלה נשאר במכשיר, ויעלה בכניסה הבאה
          await leave();
        }
      }
    };
  }
  async function leave(msg) {
    if (msg) { try { sessionStorage.setItem(MSGKEY, msg); } catch (e) {} }
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    ls.del(AUTHKEY); location.replace(location.pathname);
  }
  let sync = null;
  function deny(email) { if (sync) sync.forget(); leave(`לחשבון ${email || 'הזה'} אין גישה. אפשר להיכנס עם חשבון אחר.`); }

  /* ---------- התחלה ---------- */
  async function start() {
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
    const back = q.has('code'), bad = q.has('error') || h.has('error');
    if (bad) history.replaceState(null, '', location.pathname);
    let msg = ''; try { msg = sessionStorage.getItem(MSGKEY) || ''; sessionStorage.removeItem(MSGKEY); } catch (e) {}

    // כבר היינו כאן: פותחים מיד ממה ששמור במכשיר, ובודקים מול החשבון ברקע
    const old = ls.get(AUTHKEY), u0 = old && old.user, rec = u0 && ls.get(RECKEY + u0.id);
    if (!back && !bad && rec && rec.key && rec.doc) {
      let html = ''; try { html = await openApp(rec.key); } catch (e) {}
      if (html) { run(u0, rec, html); sync.check(true); return; }
    }
    const { data: { session }, error } = await sb.auth.getSession();
    if (!session) {
      const net = error && (error.status === 0 || /fetch|network/i.test(error.message || ''));
      if (net && u0) { view('retry', 'אין חיבור לאינטרנט.'); return; }
      view('login', msg || (back || bad ? 'הכניסה לא הצליחה. אפשר לנסות שוב.' : '')); return;
    }
    const [r] = await Promise.all([boot(), appBytes().catch(() => null)]);
    if (r.error || !r.data) { view('retry', navigator.onLine ? 'האתר לא זמין כרגע.' : 'אין חיבור לאינטרנט.'); return; }
    if (!r.data.allowed) { deny(session.user.email); return; }
    let html; try { html = await openApp(r.data.key); } catch (e) { view('retry', 'התוכנה לא נטענה.'); return; }
    // שינויים שנשארו במכשיר מפעם קודמת, לפני שהספיקו לעלות
    const left = ls.get(RECKEY + session.user.id), base = { key: r.data.key, rev: r.data.rev, doc: r.data.doc, dirty: false };
    if (left && left.dirty && left.doc) {
      const same = left.rev === r.data.rev || !r.data.doc;
      if (same || left.base) { base.doc = same ? left.doc : merge(left.base, left.doc, r.data.doc); base.base = r.data.doc; base.dirty = !eq(base.doc, base.base); }
    }
    run(session.user, base, html);
    if (base.dirty) sync.api.retry();
  }
  function run(user, rec, html) {
    sync = makeSync(user, rec);
    window.__site = sync.api;
    ls.set(RECKEY + user.id, { key: rec.key, rev: rec.rev, doc: rec.doc, dirty: rec.dirty, ...(rec.base ? { base: rec.base } : {}) });
    mount(html);
  }
  view('wait');
  start().catch(() => { if (box.isConnected) view('retry', 'משהו השתבש בפתיחה.'); });
})();
