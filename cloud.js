// Google sign-in and cloud saves. The game keeps saving in the browser as always;
// this file copies those saves to the player's account and back.
(() => {
  const conf = window.RALLY_CLOUD || {}, P = 'rally-', LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js',
    SRI = 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p';
  const KEYS = ['driver', 'saga', 'atlas', 'stats', 'tune', 'garage', 'paint', 'best0', 'best1', 'best2']; // settings stay on each device
  const read = k => { try { return JSON.parse(localStorage.getItem(P + k)) ?? undefined; } catch { return undefined; } };
  const write = (k, v) => localStorage.setItem(P + k, JSON.stringify(v));
  const drop = k => localStorage.removeItem(P + k);
  const same = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(i => [i, x[i]])) : x) ?? '';
  const n0 = v => typeof v === 'number' && isFinite(v) ? v : 0;
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const arr = v => Array.isArray(v) ? v : [];

  // A save waiting to be loaded goes in here, before the game starts and reads anything
  try {
    const next = read('next');
    if (next) { for (const k of KEYS) if (next.data[k] === undefined) drop(k); else write(k, next.data[k]); if (next.meta) write('cloud', next.meta); else drop('cloud'); }
  } catch {} drop('next');

  // ---------- combining two saves ----------
  const totals = d => { const p = obj(obj(d).prof), q = obj(obj(d).pend); return { exp: n0(p.exp) + n0(q.exp), races: n0(p.races) + n0(q.races), wins: n0(p.wins) + n0(q.wins), recent: [...arr(q.recent), ...arr(p.recent)] }; };
  const driver = d => { if (!d) return d; const t = totals(d); return { prof: { name: obj(d.prof).name, exp: t.exp, races: t.races, wins: t.wins, recent: t.recent.slice(0, 10) }, pend: { exp: 0, races: 0, wins: 0, recent: [] }, uid: null }; };
  const low = (a, b) => !n0(a) ? b : !n0(b) ? a : Math.min(a, b);
  const added = (a, b, o) => Math.max(n0(a), n0(b), n0(a) + n0(b) - n0(o)); // what each device earned since they last matched
  const uniq = (list, id) => { const seen = new Set(); return list.filter(x => { const k = id(x); return !seen.has(k) && seen.add(k); }); };
  const both = { // a = this device, b = the account, o = the last save they shared
    driver(a, b, o) { const x = totals(a), y = totals(b), z = totals(o); return driver({ prof: { name: obj(a.prof).name, exp: added(x.exp, y.exp, z.exp), races: added(x.races, y.races, z.races), wins: added(x.wins, y.wins, z.wins), recent: uniq([...x.recent, ...y.recent].sort((p, q) => n0(q.t) - n0(p.t)), r => r.t + '|' + r.e) } }); },
    saga(a, b) { const s = v => [v.done ? 1 : 0, n0(v.core), n0(v.w), n0(v.m)], x = s(a), y = s(b), i = x.findIndex((v, j) => v !== y[j]); return i < 0 || x[i] > y[i] ? a : b; },
    atlas(a, b) {
      const t = { ...obj(b.t) }, c = { ...obj(b.c) }, s = { ...obj(b.s) };
      for (const [k, v] of Object.entries(obj(a.t))) { const w = t[k]; if (!w || typeof w !== 'object' || typeof v !== 'object') { t[k] = v; continue; } const up = /\.(rush|drift)$/.test(k), win = up ? v.v > w.v : v.v < w.v || (v.v === w.v && n0(v.l) && low(v.l, w.l) === v.l), m = [v.m, w.m].filter(q => q >= 0); t[k] = { ...(win ? v : w), m: m.length ? Math.min(...m) : -1 }; }
      for (const [k, v] of Object.entries(obj(a.c))) c[k] = low(v, c[k]);
      for (const [k, v] of Object.entries(obj(a.s))) s[k] = Array.isArray(v) || Array.isArray(s[k]) ? [...new Set([...arr(s[k]), ...arr(v)])] : s[k] ?? v;
      return { ...b, ...a, t, c, s, inter: low(a.inter, b.inter) || 0, done: [...new Set([...arr(a.done), ...arr(b.done)])], before: { ...obj(b.before), ...obj(a.before) } };
    },
    stats(a, b, o) { const r = { ...b, ...a, got: { ...obj(b.got), ...obj(a.got) }, news: uniq([...arr(a.news), ...arr(b.news)].sort((p, q) => n0(q.at) - n0(p.at)), x => x.at + x.t).slice(0, 20), lap: low(a.lap, b.lap) || 0 }; for (const k of ['dist', 'time', 'podium', 'rooms', 'ace', 'races', 'saved']) r[k] = added(a[k], b[k], obj(o)[k]); return r; },
    garage(a, b) { return { ...b, ...a, presets: uniq([...arr(a.presets), ...arr(b.presets)], p => String(obj(p).id)).slice(0, 24) }; },
    best0: low, best1: low, best2: low
  };
  function merge(a, b, o) {
    const r = {}; for (const k of KEYS) { const x = a[k], y = b[k], z = obj(o)[k], f = v => same(k === 'garage' ? slim({ garage: v }).garage : v), X = f(x), Y = f(y), Z = f(z); const v = X === Y || X === Z ? y : Y === Z ? x : x === undefined ? y : y === undefined ? x : both[k] ? both[k](x, y, z) : x; if (v !== undefined) r[k] = v; } return r;
  }
  const local = () => { const d = {}; for (const k of KEYS) { const v = read(k); if (v !== undefined) d[k] = k === 'driver' ? driver(v) : v; } if (JSON.stringify(d).length > 600000 && d.garage) d.garage = { ...d.garage, presets: arr(d.garage.presets).map(p => ({ ...p, img: '' })) }; return d; };
  const slim = d => ({ ...d, garage: d.garage && { ...d.garage, presets: arr(d.garage.presets).map(p => ({ ...p, img: '' })) } }); // the remembered copy leaves out pictures
  const differs = (a, b) => same(slim(a)) !== same(slim(b));
  const played = d => totals(d.driver).races > 0 || n0(obj(d.saga).w) > 0 || n0(obj(d.saga).m) > 0 || arr(obj(d.garage).presets).length > 0;
  window.rallyCloud = { merge, played };

  const off = !conf.url || !conf.key || window.claude?.use; if (off) return;

  // ---------- the account ----------
  let sb = null, user = null, state = 'load', busy = false, choice = null, waiting = null, box = null, held = false;
  const meta = () => obj(read('cloud'));
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
  const btn = (text, fn, cls) => { const b = el('button', cls, text); b.onclick = fn; return b; };
  const sure = (text, ask, fn) => { const b = btn(text, () => { if (b.dataset.sure) return fn(); b.dataset.sure = 1; b.textContent = ask; setTimeout(() => { delete b.dataset.sure; b.textContent = text; }, 5000); }); return b; };
  const load = (data, m) => { write('next', { data, meta: m }); held = true; location.reload(); };
  const atHome = () => !document.getElementById('menu').hidden || !document.getElementById('profile').hidden; // never reload in the middle of a race
  const TEXT = { load: 'Connecting to your account…', ok: 'Your progress is saved to your account.', saving: 'Saving…', off: 'Your account cannot be reached. Progress is safe in this browser and will be saved when you are back online.', wait: 'There is newer progress from another device. It loads when you go back to the home screen.' };

  function draw() {
    if (!box) return; const kids = [el('h3', '', 'Account')], p = t => el('p', 'fine', t);
    if (!sb) kids.push(p(state === 'off' ? TEXT.off : TEXT.load));
    else if (!user) kids.push(p('You are playing as a guest, so progress stays in this browser. Sign in to keep it on every device.'), btn('Sign in with Google', signIn, 'go wide_'), p('Google shares your name, email address and profile picture. Other players never see them.'));
    else {
      kids.push(p('Signed in as ' + (user.email || 'a player') + '.'), Object.assign(p(TEXT[state] || TEXT.ok), { id: 'cloudState' }));
      const out = el('div', 'row', btn('Sign out', signOut), sure('Delete account', 'Press again to delete it for good', remove)); out.style.marginTop = '14px'; kids.push(out);
    }
    box.replaceChildren(...kids);
  }
  const set = s => { if (s === state) return; state = s; const t = document.getElementById('cloudState'); if (t) t.textContent = TEXT[s] || TEXT.ok; else draw(); };

  function ask(cloud) { // guest progress on this device, and a save in the account
    if (choice) return; const sum = d => { const t = totals(d.driver), s = obj(d.saga); return `${t.exp} EXP, ${t.races} ${t.races === 1 ? 'race' : 'races'}, ${s.done ? 'story finished' : 'story world ' + (n0(s.w) + 1) + ', mission ' + (n0(s.m) + 1)}`; };
    const mine = local(), d = choice = el('dialog', 'card'); d.id = 'cloudAsk'; d.style.cssText = 'color:inherit;border:0;position:fixed;inset:0;margin:auto;height:fit-content;max-height:90vh;overflow:auto;touch-action:auto';
    const m = { uid: user.id, rev: cloud.rev, base: slim(cloud.data) }, a = btn('Use my account progress', () => load(cloud.data, m), 'go wide_'), b = btn('Replace it with this device', () => load(mine, m), 'wide_');
    a.append(el('small', '', sum(cloud.data))); b.append(el('small', '', sum(mine))); for (const x of [a, b]) { x.style.cssText = 'height:auto;padding:12px 16px;line-height:1.3'; x.lastChild.style.cssText = 'display:block;font-weight:500'; }
    d.append(el('h2', '', 'Which progress do you want?'), el('p', '', 'Your account already has a save, and this browser has guest progress. The one you do not pick is lost.'), a, b, btn('Cancel and sign out', async () => { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); }, 'wide_'));
    d.addEventListener('cancel', e => e.preventDefault()); d.addEventListener('keydown', e => e.stopPropagation()); document.body.append(d); d.showModal();
  }

  async function sync() {
    if (!sb || !user || busy || held || choice) return false; busy = true; const id = user.id; let ok = false;
    try {
      const { data: cloud, error } = await sb.from('saves').select('rev,data').eq('user_id', id).maybeSingle(); if (error) throw error; if (!user || user.id !== id) return false;
      let m = meta(); const mine = local();
      if (cloud && m.uid === id && m.sent && !differs(cloud.data, m.sent)) write('cloud', m = { uid: id, rev: cloud.rev, base: m.sent }); // our last save did arrive, only the answer was lost
      const known = m.uid === id && m.rev > 0;
      if (!cloud) { set('saving'); write('cloud', { uid: id, rev: 0, base: {}, sent: slim(mine) }); const { error: e } = await sb.from('saves').insert({ user_id: id, rev: 1, data: mine }); if (e) throw e; write('cloud', { uid: id, rev: 1, base: slim(mine) }); ok = true; }
      else if (!known && played(mine) && differs(mine, cloud.data)) { ask(cloud); return false; }
      else if (!known || cloud.rev !== m.rev) { // newer progress in the account
        const base = slim(cloud.data), next = { uid: id, rev: cloud.rev, base }, data = known ? merge(mine, cloud.data, m.base) : cloud.data;
        if (!differs(data, mine)) { write('cloud', next); ok = true; } else if (atHome()) { load(data, next); return false; } else { set('wait'); waiting = 1; return false; }
      }
      else if (differs(mine, m.base || {})) { set('saving'); write('cloud', { ...m, sent: slim(mine) }); const { data: rows, error: e } = await sb.from('saves').update({ rev: m.rev + 1, data: mine, updated_at: new Date().toISOString() }).eq('user_id', id).eq('rev', m.rev).select('rev'); if (e) throw e; if (rows.length) { write('cloud', { uid: id, rev: m.rev + 1, base: slim(mine) }); ok = true; } }
      else ok = true;
      waiting = null; if (ok) set('ok');
    } catch { set('off'); } finally { busy = false; }
    return ok;
  }

  async function signIn() { const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }); if (error) { box.append(el('p', 'fine', 'Google sign-in did not open. Try again in a moment.')); } }
  async function signOut() {
    set('saving');
    let ok = false; for (let i = 0; i < 3 && !ok && !held; i++) ok = await sync() || (busy ? await new Promise(r => setTimeout(r, 700, false)) : false); if (held) return;
    if (!ok) { const b = sure('Sign out without saving', 'Press again: unsaved progress is lost', leave); box.append(el('p', 'fine', 'Your latest progress could not be saved to your account.'), b); return; } leave();
  }
  async function leave() { held = true; await sb.auth.signOut({ scope: 'local' }).catch(() => {}); load({}, null); }
  async function remove() {
    held = true; const { error } = await sb.rpc('delete_my_account'); if (error) { held = false; box.append(el('p', 'fine', 'The account could not be deleted. Try again in a moment.')); return; }
    drop('cloud'); await sb.auth.signOut({ scope: 'local' }).catch(() => {}); held = false; user = null; draw(); box.append(el('p', 'fine', 'Your account and its save are deleted. Your progress is still in this browser.'));
  }

  function start() {
    box = document.getElementById('cloudBox'); draw();
    const s = document.createElement('script'); s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous'; if (conf.lib) { s.src = conf.lib; s.removeAttribute('integrity'); }
    s.onerror = () => { state = 'off'; draw(); };
    s.onload = () => {
      sb = window.supabase.createClient(conf.url, conf.key, { auth: { flowType: 'pkce', detectSessionInUrl: true } });
      sb.auth.onAuthStateChange((ev, ses) => { const was = user?.id; user = ses?.user || null; if (!user && choice) { choice.close(); choice.remove(); choice = null; } if (was !== user?.id || ev === 'INITIAL_SESSION') draw(); if (user && was !== user.id) setTimeout(sync, 0); });
    };
    document.head.append(s);
    setInterval(() => { if (!document.hidden) sync(); }, conf.every || 30000);
    setInterval(() => { if (waiting && atHome()) sync(); }, 2000);
    document.addEventListener('visibilitychange', () => sync()); addEventListener('online', () => sync());
  }
  const ready = () => window.rally && !document.getElementById('start').disabled ? start() : setTimeout(ready, 200); // wait until the game has loaded its own save
  addEventListener('load', ready);
})();
