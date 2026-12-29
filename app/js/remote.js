/* ReadFlow: ligação ao servidor (Supabase) para o sistema de amigos. Sem bibliotecas: só fetch. */
(function (root) {
  'use strict';
  const RF = (root.RF = root.RF || {});
  const L = RF.logic, S = RF.store, SOC = RF.social;
  const t = RF.i18n.t;

  const cfg = () => RF.config || {};
  const configured = () => { const c = cfg(); return !!(c.supabaseUrl && c.supabaseKey && /^https?:\/\//.test(c.supabaseUrl)); };
  const emailOf = (name, number) => `${name}${number}@${cfg().emailDomain || 'readflow.app'}`;

  class RemoteError extends Error {
    constructor(code, status, message) { super(message || code); this.code = code; this.status = status; }
  }
  let session = null;                                   // { access_token, refresh_token, expires_at, uid }
  const state = { user: null, lastSync: 0, syncing: false, offline: false };
  const cache = { following: [], followers: [], shared: {}, byHandle: {} };
  let known = null, lastHash = '', pushTimer = null, timers = [], hooks = { change() {}, notify() {}, badge() {} };
  let serverCovers = null, coversOff = false, wantOff = false, trophyOff = false, lastUi = '';           // capas já enviadas / tabela de capas indisponível
  // Flows (gostos) e Críticas Elaboradíssimas (comentários) nas atividades: flows[dono][atividade] = [...], comments[dono][atividade] = [...]
  const NOTIF_DAYS = 10, notif = { list: [], status: 'unknown', known: null, skip: 0, lastClean: 0 };      // as notificações apagam-se sozinhas passados 10 dias                      // notificações (Flows, respostas, menções)
  const inter = { flows: {}, comments: {}, cflows: {}, status: 'unknown', known: null, skip: 0, ext: true, cflowOk: true };   // status: unknown | ok | missing (SQL por correr) | error (falha passageira)
  const thumbCache = new Map();                          // id da capa -> miniatura (data URL)
  const coversByUid = {};                                // uid -> { ck: data URL | null }

  /* ---------- HTTP ---------- */
  async function http(method, path, o = {}) {
    const c = cfg(), url = c.supabaseUrl.replace(/\/+$/, '') + path + (o.query ? '?' + o.query : '');
    const headers = { apikey: c.supabaseKey, 'Content-Type': 'application/json' };
    if (o.auth !== false && session) headers.Authorization = 'Bearer ' + session.access_token;
    if (o.prefer) headers.Prefer = o.prefer;
    let res;
    try { res = await fetch(url, { method, headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) }); }
    catch (e) { throw new RemoteError('network', 0, String((e && e.message) || e)); }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (res.status === 401 && o.auth !== false && session && !o.retried) { await refresh(); return http(method, path, { ...o, retried: true }); }
    if (!res.ok) {
      const d = data && typeof data === 'object' ? data : {};
      const code = d.code === 'P0001' ? d.message : (d.error_code || d.code || d.error || 'http_' + res.status);
      throw new RemoteError(String(code), res.status, d.msg || d.message || d.error_description || String(code));
    }
    return data;
  }
  const rest = (method, table, query, body, prefer) => http(method, '/rest/v1/' + table, { query, body, prefer });
  const rpc = (fn, args) => http('POST', '/rest/v1/rpc/' + fn, { body: args || {} });

  /* ---------- Sessão ---------- */
  async function setSession(s) {
    session = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), uid: (s.user && s.user.id) || (session && session.uid) };
    await S.putKV({ id: 'auth', ...session });
  }
  async function refresh() {
    if (!session || !session.refresh_token) throw new RemoteError('no_session', 401);
    try {
      const r = await http('POST', '/auth/v1/token', { query: 'grant_type=refresh_token', body: { refresh_token: session.refresh_token }, auth: false });
      await setSession(r);
    } catch (e) {
      if (e.status && e.status >= 400 && e.status < 500) { await localSignOut(); }
      throw e;
    }
  }
  async function localSignOut() {
    if (root.RF.sync) root.RF.sync.onSignOut();
    session = null; state.user = null; cache.following = []; cache.followers = []; cache.shared = {}; cache.byHandle = {}; known = null; lastHash = ''; serverCovers = null; coversOff = false; wantOff = false; trophyOff = false; inter.flows = {}; inter.comments = {}; inter.cflows = {}; inter.known = null; inter.status = 'unknown'; inter.ext = true; inter.cflowOk = true; notif.list = []; notif.known = null; notif.status = 'unknown'; lastUi = '';
    await S.deleteKV('auth');
  }
  const loadProfile = async () => {
    const rows = await rest('GET', 'profiles', `id=eq.${session.uid}&select=id,handle_name,handle_number,display_name`);
    const p = rows && rows[0];
    if (!p) throw new RemoteError('no_profile', 404);
    state.user = { uid: p.id, handle: `${p.handle_name}#${p.handle_number}`, name: p.display_name || p.handle_name };
    const st = S.state.settings; st.handleName = p.handle_name; st.handleNumber = p.handle_number;
    await S.saveSettings();
  };

  async function signUp(username, password, displayName, invite) {
    const name = SOC.clean(username);
    if (name.length < 3) throw new RemoteError('bad_name', 0);
    if (String(password || '').length < 8) throw new RemoteError('weak_password', 0);
    let r = null, number = 0;
    for (let i = 0; i < 6 && !(r && r.access_token); i++) {
      number = 100000 + Math.floor(Math.random() * 900000);
      try { r = await http('POST', '/auth/v1/signup', { body: { email: emailOf(name, number), password }, auth: false }); }
      catch (e) { if (e.status === 422 || /already/i.test(e.message)) { r = null; continue; } throw e; }
    }
    if (!r || !r.access_token) throw new RemoteError(r ? 'confirm_email' : 'handle_taken', 0);
    await setSession(r);
    if (displayName && !S.state.settings.name) { S.state.settings.name = displayName; await S.saveSettings(); }   // o nome escolhido passa a ser o nome a mostrar
    try { await rpc('claim_profile', { p_name: name, p_number: number, p_display: (displayName || name).slice(0, 40), p_invite: String(invite || '').trim() }); }
    catch (e) { await localSignOut(); throw e; }
    await loadProfile(); await pushNow(true); await pull(true); startPolling();
    if (root.RF.sync) root.RF.sync.onSignIn(state.user.uid, password);
    return state.user;
  }
  async function signIn(idText, password) {
    const id = SOC.parseId(idText);
    if (!id) throw new RemoteError('bad_id', 0);
    const r = await http('POST', '/auth/v1/token', { query: 'grant_type=password', body: { email: emailOf(id.name, id.number), password }, auth: false });
    await setSession(r);
    await loadProfile(); await pushNow(true); await pull(true); startPolling();
    if (root.RF.sync) root.RF.sync.onSignIn(state.user.uid, password);
    return state.user;
  }
  async function signOut() {
    try { if (session) await http('POST', '/auth/v1/logout', {}); } catch (e) { /* sem rede: sai na mesma */ }
    await localSignOut();
  }
  async function deleteAccount() { await rpc('delete_my_account'); await localSignOut(); }

  async function restore() {
    if (!configured()) return;
    const saved = await S.getKV('auth');
    if (!saved || !saved.access_token) return;
    session = { access_token: saved.access_token, refresh_token: saved.refresh_token, expires_at: saved.expires_at, uid: saved.uid };
    const st = S.state.settings;
    state.user = { uid: saved.uid, handle: st.handleName ? `${st.handleName}#${st.handleNumber}` : '', name: st.name || st.handleName || '' };
    try {
      if (session.expires_at - Date.now() / 1000 < 90) await refresh();
      await loadProfile();
      await pull(true);
    } catch (e) { if (e.code === 'network') state.offline = true; }
    startPolling();
    if (root.RF.sync) root.RF.sync.onSignIn(session.uid, null);
  }

  /** Token da sessão do ReadFlow, renovado se estiver quase a expirar (a função do servidor do Google exige-o). */
  async function freshToken() {
    if (!session) return null;
    if (session.expires_at - Date.now() / 1000 < 120) { try { await refresh(); } catch (e) { return null; } }
    return session ? session.access_token : null;
  }

  /* ---------- Cofre da ligação ao Google (cifrada no computador; o servidor só guarda texto ilegível) ---------- */
  let vaultOff = false;
  async function verifyPassword(password) {
    const id = state.user && SOC.parseId(state.user.handle || '');
    if (!id) return false;
    try { await http('POST', '/auth/v1/token', { query: 'grant_type=password', body: { email: emailOf(id.name, id.number), password }, auth: false }); return true; } catch (e) { return false; }
  }
  async function vaultGet() {
    if (vaultOff || !session) return null;
    try { const rows = await rest('GET', 'vault', `select=blob&user_id=eq.${session.uid}`); return (rows && rows[0] && rows[0].blob) || null; }
    catch (e) { if (e.code !== 'network') vaultOff = true; return null; }
  }
  async function vaultPut(blob) {
    if (vaultOff || !session) return false;
    try { await rest('POST', 'vault', 'on_conflict=user_id', { user_id: session.uid, blob, updated_at: new Date().toISOString() }, 'resolution=merge-duplicates'); return true; }
    catch (e) { if (e.code !== 'network') vaultOff = true; return false; }
  }
  async function vaultDelete() { if (!session) return; try { await rest('DELETE', 'vault', `user_id=eq.${session.uid}`); } catch (e) { /* ok */ } }

  /* ---------- Enviar o meu perfil (só o que está ativo) ---------- */
  function avatarThumb() {
    return new Promise((resolve) => {
      try {
        const url = S.imgUrl(S.state.settings.photoId);
        if (!url || typeof Image === 'undefined') return resolve(null);
        const img = new Image();
        img.onload = () => {
          try {
            const c = document.createElement('canvas'); c.width = 128; c.height = 128;
            const x = c.getContext('2d'), k = Math.max(128 / img.width, 128 / img.height);
            x.drawImage(img, (128 - img.width * k) / 2, (128 - img.height * k) / 2, img.width * k, img.height * k);
            resolve(c.toDataURL('image/jpeg', 0.72));
          } catch (e) { resolve(null); }
        };
        img.onerror = () => resolve(null);
        img.src = url;
      } catch (e) { resolve(null); }
    });
  }
  /** Miniatura de uma capa (140x210). Substituível nos testes. */
  function defaultThumb(imageId, kind) {   // kind: 'cover' (140x210), 'photo' (até 420 px, proporção original)
    return new Promise((resolve) => {
      try {
        const url = S.imgUrl(imageId);
        if (!url || typeof Image === 'undefined') return resolve(null);
        const img = new Image();
        img.onload = () => {
          try {
            const photo = kind === 'photo';
            let side = 1;
            for (let attempt = 0; attempt < 3; attempt++) {
              const sc = photo ? Math.min(1, (420 * side) / Math.max(img.width, img.height)) : 1;
              const w = photo ? Math.max(1, Math.round(img.width * sc)) : 140, h = photo ? Math.max(1, Math.round(img.height * sc)) : 210, c = document.createElement('canvas'); c.width = w; c.height = h;
              const x = c.getContext('2d'), k = photo ? sc : Math.max(w / img.width, h / img.height);
              x.drawImage(img, photo ? 0 : (w - img.width * k) / 2, photo ? 0 : (h - img.height * k) / 2, img.width * k, img.height * k);
              let q = 0.62, d = c.toDataURL('image/jpeg', q);
              while (d.length > 30000 && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
              if (d.length <= 38000) return resolve(d);
              side *= 0.75;
            }
            resolve(null);
          } catch (e) { resolve(null); }
        };
        img.onerror = () => resolve(null);
        img.src = url;
      } catch (e) { resolve(null); }
    });
  }
  const api = { thumbProvider: defaultThumb, resetCovers() { coversOff = false; serverCovers = null; }, resetWant() { wantOff = false; trophyOff = false; }, resetInter() { notif.lastClean = 0; inter.status = 'unknown'; inter.known = null; } };   // resetCovers: usado nos testes
  /** Capas dos livros que vão ser partilhados (só das listas ligadas em Privacidade). */
  async function coverThumbs() {
    const p = S.state.settings.privacy, out = new Map();
    const shared = S.state.books.filter((b) => (p.reading && b.status === 'reading') || (p.finished && b.status === 'finished') || (p.favorites && b.favorite) || (p.recommendations && b.recommend) || (p.wantToRead !== false && b.status === 'wantToRead'));
    const one = async (kind, id, key) => {
      const ck = kind + ':' + id;
      if (!thumbCache.has(ck)) thumbCache.set(ck, await api.thumbProvider(id, kind));
      if (thumbCache.get(ck)) out.set(key, thumbCache.get(ck));
    };
    for (const b of shared.filter((x) => x.coverId).slice(0, 300)) await one('cover', b.coverId, 'c2-' + b.coverId);
    // capas dos livros das atividades recentes (aparecem pequenas no cartão da atividade)
    if (p.activity) { const seen = new Set(); for (const s of [...S.state.sessions].sort((a, b) => b.start - a.start).slice(0, 60)) { const b = S.state.books.find((x) => x.id === s.bookId); if (b && b.coverId && !seen.has(b.coverId)) { seen.add(b.coverId); await one('cover', b.coverId, 'c2-' + b.coverId); } } }
    // Introdução Geral longa: o texto completo vai à parte (no perfil só segue um excerto)
    if (p.reviews) for (const b of shared.slice(0, 400)) { const full = (b.notes || '').trim(); if (full.length > 500) out.set('i-' + b.id, full.slice(0, 20000)); }
    // fotografias das leituras mais recentes (atividade), se a pessoa deixar
    if (p.activity && p.activityNotes !== false) for (const s of [...S.state.sessions].sort((a, b) => b.start - a.start).slice(0, 40)) if (s.photoId) await one('photo', s.photoId, 'p-' + s.id);
    return out;
  }
  async function syncCovers(thumbs) {
    if (coversOff) return;
    try {
      if (!serverCovers) serverCovers = new Set(((await rest('GET', 'covers', `select=ck&user_id=eq.${session.uid}`)) || []).map((r) => r.ck));
      const missing = [...thumbs.keys()].filter((k) => !serverCovers.has(k));
      for (let i = 0; i < missing.length; i += 8) {
        const chunk = missing.slice(i, i + 8);
        await rest('POST', 'covers', 'on_conflict=user_id,ck', chunk.map((k) => ({ user_id: session.uid, ck: k, data: thumbs.get(k) })), 'resolution=merge-duplicates');
        chunk.forEach((k) => serverCovers.add(k));
      }
      const stale = [...serverCovers].filter((k) => !thumbs.has(k));
      for (let i = 0; i < stale.length; i += 25) {
        const chunk = stale.slice(i, i + 25);
        await rest('DELETE', 'covers', `user_id=eq.${session.uid}&ck=in.(${chunk.join(',')})`);
        chunk.forEach((k) => serverCovers.delete(k));
      }
    } catch (e) {
      if (e.code === 'network') throw e;
      coversOff = true;           // a tabela ainda não existe no servidor: o perfil continua a funcionar, só sem capas
    }
  }

  let avatarCache = { id: null, data: null };
  async function pushNow(force) {
    if (!session || !state.user) return;
    const thumbs = await coverThumbs();
    const st = S.state.settings, sections = SOC.publicSections(S, new Set(thumbs.keys()));
    if (avatarCache.id !== st.photoId) avatarCache = { id: st.photoId, data: st.photoId ? await avatarThumb() : null };
    const profile = { display_name: (st.name || st.handleName || '').slice(0, 40), avatar: avatarCache.data, privacy: { ...st.privacy, xp: L.ledgerTotal(st.xpLedger) } };
    const hash = JSON.stringify({ profile, sections });
    if (!force && hash === lastHash) return;
    await rest('PATCH', 'profiles', `id=eq.${session.uid}`, { ...profile, updated_at: new Date().toISOString() });
    const allRows = Object.entries(sections).map(([section, payload]) => ({ user_id: session.uid, section, payload, updated_at: new Date().toISOString() }));
    const LATE = ['wantToRead', 'trophies'], isLate = (r) => LATE.includes(r.section);          // secções que só existem depois de um SQL novo
    const rows = allRows.filter((r) => !isLate(r));
    if (rows.length) await rest('POST', 'shared', 'on_conflict=user_id,section', rows, 'resolution=merge-duplicates');
    for (const r of allRows.filter(isLate)) {
      if ((r.section === 'wantToRead' && wantOff) || (r.section === 'trophies' && trophyOff)) continue;
      try { await rest('POST', 'shared', 'on_conflict=user_id,section', [r], 'resolution=merge-duplicates'); }
      catch (e) { if (e.code === 'network') throw e; if (r.section === 'wantToRead') wantOff = true; else trophyOff = true; }      // o servidor ainda não conhece a secção (faltam os SQL 1.9 / 1.16)
    }
    const off = SOC.ALL_SECTIONS.filter((s) => !(s in sections));
    if (off.length) await rest('DELETE', 'shared', `user_id=eq.${session.uid}&section=in.(${off.join(',')})`);
    await syncCovers(thumbs);
    lastHash = hash;
  }
  /** Agenda o envio (junta várias alterações seguidas). */
  function schedulePush(ms) {
    if (!session) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushNow().catch(() => {}); }, ms === undefined ? 2500 : ms);
  }

  /* ---------- Receber: pedidos, amigos e o que partilham comigo ---------- */
  const personOf = (p) => ({ uid: p.id, id: `${p.handle_name}#${p.handle_number}`, name: p.display_name || p.handle_name, avatar: p.avatar || null, xp: Math.max(0, Math.floor(Number(p.privacy && p.privacy.xp) || 0)), color: SOC.hue(p.handle_name + p.handle_number) });
  async function pull(silent) {
    if (!session || state.syncing) return;
    state.syncing = true;
    try {
      const me = session.uid;
      const rel = await rest('GET', 'follows', `select=follower_id,followee_id,status&or=(follower_id.eq.${me},followee_id.eq.${me})`) || [];
      const ids = [...new Set(rel.map((r) => (r.follower_id === me ? r.followee_id : r.follower_id)))];
      const people = {};
      if (ids.length) for (const p of await rest('GET', 'profiles', `select=id,handle_name,handle_number,display_name,avatar,privacy&id=in.(${ids.join(',')})`) || []) people[p.id] = personOf(p);
      const following = [], followers = [];
      for (const r of rel) {
        if (r.follower_id === me && people[r.followee_id]) following.push({ ...people[r.followee_id], status: r.status });
        if (r.followee_id === me && people[r.follower_id]) followers.push({ ...people[r.follower_id], status: r.status });
      }
      const accepted = following.filter((f) => f.status === 'accepted').map((f) => f.uid);
      const shared = {};
      if (accepted.length) for (const row of await rest('GET', 'shared', `select=user_id,section,payload&user_id=in.(${accepted.join(',')})`) || []) (shared[row.user_id] = shared[row.user_id] || {})[row.section] = row.payload;
      cache.following = following; cache.followers = followers; cache.shared = shared;
      cache.byHandle = {}; for (const p of [...following, ...followers]) cache.byHandle[p.id] = p;

      const snapshot = { inc: new Set(followers.filter((f) => f.status === 'pending').map((f) => f.uid)), acc: new Set(following.filter((f) => f.status === 'accepted').map((f) => f.uid)) };
      if (known && !silent) {
        for (const f of followers) if (f.status === 'pending' && !known.inc.has(f.uid)) hooks.notify('request', f);
        for (const f of following) if (f.status === 'accepted' && !known.acc.has(f.uid)) hooks.notify('accepted', f);
      }
      known = snapshot; state.lastSync = Date.now(); state.offline = false;
      await pullInteractions();
      await pullNotifications();
      prefetchCovers();
    } catch (e) { if (e.code === 'network') state.offline = true; else throw e; }
    finally { state.syncing = false; if (uiChanged() && hooks.change() === false) lastUi = ''; }   // se não pôde redesenhar (a escrever, janela aberta), tenta na leitura seguinte
  }

  /** Impressão digital do que o ecrã mostra vindo do servidor: só se redesenha quando algo mudou (e não a cada leitura periódica). */
  function uiChanged() {
    const s = JSON.stringify([cache.following, cache.followers, cache.shared, inter.flows, inter.comments, inter.cflows, notif.list.map((n) => n.id + (n.read ? 1 : 0)), state.offline]);
    let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    const f = h + ':' + s.length;
    if (f === lastUi) return false;
    lastUi = f; return true;
  }

  /* ---------- Capas dos amigos (descarregadas à medida que são precisas) ---------- */
  const LISTS = ['reading', 'finished', 'favorites', 'recommendations', 'wantToRead'], WITH_ACTIVITY = [...LISTS, 'activity'];
  function keysOf(uid, sections, limit) {
    const sh = cache.shared[uid] || {}, out = [];
    for (const s of sections) for (const it of (sh[s] || []).slice(0, limit || 1e9)) { if (it.ck) out.push(it.ck); if (it.pk) out.push(it.pk); if (it.bk) out.push(it.bk); }
    return out;
  }
  async function fetchCovers(uid, keys) {
    const have = (coversByUid[uid] = coversByUid[uid] || {});
    const need = [...new Set(keys)].filter((k) => k && !(k in have));
    let got = 0;
    for (let i = 0; i < need.length; i += 25) {
      const chunk = need.slice(i, i + 25);
      try {
        for (const r of (await rest('GET', 'covers', `select=ck,data&user_id=eq.${uid}&ck=in.(${chunk.join(',')})`)) || []) { have[r.ck] = r.data; got++; }
        for (const k of chunk) if (!(k in have)) have[k] = null;
      } catch (e) { break; }
    }
    return got;
  }
  /** Descarrega as capas das primeiras 12 entradas de cada lista (rápido) e avisa o ecrã. */
  async function prefetchCovers() {
    let total = 0;
    for (const f of cache.following) if (f.status === 'accepted') total += await fetchCovers(f.uid, keysOf(f.uid, WITH_ACTIVITY, 12));
    if (total) hooks.change();
  }
  /** Descarrega capas/lombadas concretas (para o livro em 3D). Devolve { chave: data URL }. */
  async function loadKeys(handle, keys) {
    const p = byHandle(handle);
    if (!p) return {};
    await fetchCovers(p.uid, keys);
    const have = coversByUid[p.uid] || {}, out = {};
    for (const k of keys) if (k && have[k]) out[k] = have[k];
    return out;
  }
  /** Descarrega todas as capas de uma pessoa (para a lista completa). Devolve quantas chegaram. */
  async function loadCovers(handle, sections) {
    const p = byHandle(handle);
    return p ? fetchCovers(p.uid, keysOf(p.uid, sections || WITH_ACTIVITY)) : 0;
  }

  /* ---------- Flows, Críticas Elaboradíssimas (com respostas, @menções e Flows nos comentários) e notificações ---------- */
  const isMissingTable = (e) => e && (e.status === 404 || /^(PGRST2\d\d|42P01)$/.test(String(e.code)));
  const isMissingColumn = (e) => e && (e.code === '42703' || e.code === 'PGRST204' || /column/i.test(String(e.message || '')));
  const BODY_MAX = 20000;                    // só como proteção da base de dados: na prática, sem limite para quem escreve
  const myName = () => String(S.state.settings.name || S.state.settings.handleName || '').slice(0, 40);
  const myHandle = () => String(S.state.settings.handleName || '').slice(0, 20);

  async function pullInteractions(force) {
    if (!session) return;
    if (inter.status === 'missing' && !force && (inter.skip = (inter.skip + 1) % 10) !== 0) return;      // tabelas em falta: volta a tentar de vez em quando
    const owners = [session.uid, ...cache.following.filter((f) => f.status === 'accepted').map((f) => f.uid)], list = owners.join(',');
    let fl, cm, cf = [];
    try {
      fl = (await rest('GET', 'activity_flows', `select=owner_id,activity_key,user_id,author_name,created_at&owner_id=in.(${list})&order=created_at.asc&limit=3000`)) || [];
      const oldSel = 'id,owner_id,activity_key,user_id,author_name,body,created_at', extSel = oldSel + ',author_handle,parent_id,mentions';
      try { cm = (await rest('GET', 'activity_comments', `select=${inter.ext ? extSel : oldSel}&owner_id=in.(${list})&order=created_at.asc&limit=3000`)) || []; }
      catch (e) { if (inter.ext && e.code !== 'network' && !isMissingTable(e) && isMissingColumn(e)) { inter.ext = false; cm = (await rest('GET', 'activity_comments', `select=${oldSel}&owner_id=in.(${list})&order=created_at.asc&limit=3000`)) || []; } else throw e; }
    } catch (e) {
      if (e.code === 'network') throw e;
      inter.status = isMissingTable(e) ? 'missing' : 'error';          // 'missing' = falta o SQL no servidor; 'error' = falha passageira (volta a tentar)
      return;
    }
    if (inter.ext && inter.cflowOk) {
      try { cf = (await rest('GET', 'comment_flows', `select=owner_id,comment_id,user_id,author_name,created_at&owner_id=in.(${list})&limit=5000`)) || []; }
      catch (e) { if (e.code === 'network') throw e; if (isMissingTable(e)) inter.cflowOk = false; }
    }
    inter.status = 'ok';
    const flows = {}, comments = {}, cflows = {}, seen = new Set(), fresh = [];
    for (const r of fl) { ((flows[r.owner_id] = flows[r.owner_id] || {})[r.activity_key] = (flows[r.owner_id] || {})[r.activity_key] || []).push({ u: r.user_id, name: r.author_name || '', at: Date.parse(r.created_at) || 0 }); const k = 'f|' + r.owner_id + '|' + r.activity_key + '|' + r.user_id; seen.add(k); if (inter.known && !inter.known.has(k) && r.owner_id === session.uid && r.user_id !== session.uid) fresh.push({ kind: 'flow', name: r.author_name }); }
    for (const r of cm) {
      ((comments[r.owner_id] = comments[r.owner_id] || {})[r.activity_key] = (comments[r.owner_id] || {})[r.activity_key] || []).push({ id: r.id, u: r.user_id, name: r.author_name || '', handle: r.author_handle || '', body: r.body, parent: r.parent_id || null, mentions: r.mentions || [], at: Date.parse(r.created_at) || 0 });
      const k = 'c|' + r.id; seen.add(k); if (inter.known && !inter.known.has(k) && r.owner_id === session.uid && r.user_id !== session.uid) fresh.push({ kind: 'comment', name: r.author_name });
    }
    for (const r of cf) (cflows[r.comment_id] = cflows[r.comment_id] || []).push({ u: r.user_id, name: r.author_name || '', at: Date.parse(r.created_at) || 0 });
    inter.flows = flows; inter.comments = comments; inter.cflows = cflows; inter.known = seen;
    if (notif.status !== 'ok') for (const f of fresh.slice(0, 3)) hooks.notify(f.kind, { name: f.name || '' });      // sem a tabela de notificações, avisa como antes
  }
  const interactionsState = () => (inter.status === 'ok' && !inter.ext ? 'legacy' : inter.status);    // legacy = falta só o SQL 1.14 (respostas, @, Flows nos comentários)
  const interactionsAvailable = () => inter.status !== 'missing' && !!session;
  async function recheckInteractions(silent) { try { await pullInteractions(true); await pullNotifications(true); } catch (e) { /* sem rede */ } if (!silent) hooks.change(); return interactionsState(); }

  /** Notificações (Flows, comentários, respostas, menções): criadas pelo servidor, lidas só por quem as recebe. */
  async function pullNotifications(force) {
    if (!session) return;
    if (notif.status === 'missing' && !force && (notif.skip = (notif.skip + 1) % 10) !== 0) return;
    let rows;
    const cutoff = Date.now() - NOTIF_DAYS * 86400000, cutoffIso = new Date(cutoff).toISOString();
    try { rows = (await rest('GET', 'notifications', `select=id,from_user,from_name,kind,owner_id,activity_key,comment_id,snippet,created_at,read_at&created_at=gte.${cutoffIso}&order=created_at.desc&limit=100`)) || []; }
    catch (e) { if (e.code === 'network') throw e; notif.status = isMissingTable(e) ? 'missing' : 'error'; return; }
    notif.status = 'ok';
    rows = rows.filter((x) => (Date.parse(x.created_at) || 0) >= cutoff);                       // mesmo que o servidor devolva velhas, não se mostram
    if (Date.now() - notif.lastClean > 6 * 3600000) { notif.lastClean = Date.now(); rest('DELETE', 'notifications', `to_user=eq.${session.uid}&created_at=lt.${cutoffIso}`).catch(() => { notif.lastClean = 0; }); }   // e apagam-se do servidor (no máximo de 6 em 6 horas)
    const list = rows.map((r) => ({ id: r.id, from: r.from_user, name: r.from_name || '', kind: r.kind, owner: r.owner_id, key: r.activity_key, comment: r.comment_id || null, snippet: r.snippet || '', at: Date.parse(r.created_at) || 0, read: !!r.read_at }));
    const fresh = notif.known ? list.filter((n) => !notif.known.has(n.id) && !n.read) : [];
    notif.list = list; notif.known = new Set(list.map((n) => n.id));
    for (const n of fresh.slice(0, 3)) hooks.notify(n.kind, { name: n.name }, n);
    hooks.badge();
  }
  const personByUid = (uid) => cache.following.find((f) => f.uid === uid) || null;
  const notifications = () => notif.list;
  const notificationsState = () => notif.status;
  const unreadCount = () => notif.list.filter((n) => !n.read).length;
  async function markRead(id) {
    const n = notif.list.find((x) => x.id === id);
    if (!n || n.read) return;
    n.read = true; hooks.badge();
    try { await rest('PATCH', 'notifications', `id=eq.${id}`, { read_at: new Date().toISOString() }); } catch (e) { n.read = false; hooks.badge(); }
  }
  /** Apaga uma notificação (só a minha) do servidor e da lista. */
  async function deleteNotification(id) {
    const i = notif.list.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [gone] = notif.list.splice(i, 1); hooks.badge();
    try { await rest('DELETE', 'notifications', `id=eq.${id}`); } catch (e) { notif.list.splice(i, 0, gone); hooks.badge(); throw e; }
  }
  async function markAllRead() {
    if (!session || !notif.list.some((n) => !n.read)) return;
    const was = notif.list.filter((n) => !n.read); was.forEach((n) => { n.read = true; }); hooks.badge();
    try { await rest('PATCH', 'notifications', `to_user=eq.${session.uid}&read_at=is.null`, { read_at: new Date().toISOString() }); } catch (e) { was.forEach((n) => { n.read = false; }); hooks.badge(); throw e; }
  }

  /** Que funcionalidades já estão ativas no servidor (o que falta é SQL por correr). */
  async function diagnoseServer() {
    if (!session) return { missing: [], ok: true };
    const probe = async (table, col) => { try { await rest('GET', table, `select=${col}&limit=1`); return true; } catch (e) { return !isMissingTable(e) && !isMissingColumn(e); } };
    const missing = [];
    if (!(await probe('activity_flows', 'activity_key')) || !(await probe('activity_comments', 'id'))) missing.push('Flows e Críticas Elaboradíssimas');
    else if (!(await probe('activity_comments', 'parent_id,author_handle,mentions')) || !(await probe('comment_flows', 'comment_id')) || !(await probe('notifications', 'id'))) missing.push('Respostas, @menções, Flows nos comentários e notificações');
    if (!(await probe('covers', 'ck'))) missing.push('Capas e textos longos');
    if (wantOff) missing.push('«Quero ler» nos perfis');
    if (trophyOff) missing.push('Troféus dos desafios nos perfis');
    return { missing, ok: !missing.length };
  }

  const commentsOf = (ownerUid, aid) => ((inter.comments[ownerUid] || {})[aid]) || [];
  const activityStats = (ownerUid, aid) => {
    const fl = ((inter.flows[ownerUid] || {})[aid]) || [], cm = commentsOf(ownerUid, aid);
    return { flows: fl.length, flowed: !!session && fl.some((x) => x.u === session.uid), who: fl.map((x) => x.name).filter(Boolean), comments: cm };
  };
  /** As críticas de uma atividade em árvore: cada crítica com as suas respostas (por ordem). */
  function threadOf(ownerUid, aid) {
    const all = commentsOf(ownerUid, aid), ids = new Set(all.map((c) => c.id));
    const roots = all.filter((c) => !c.parent || !ids.has(c.parent)).map((c) => ({ ...c, replies: all.filter((r) => r.parent === c.id) }));
    return { roots, total: all.length };
  }
  const commentStats = (commentId) => { const fl = inter.cflows[commentId] || []; return { n: fl.length, flowed: !!session && fl.some((x) => x.u === session.uid), who: fl.map((x) => x.name).filter(Boolean) }; };

  /** Quem se pode identificar com «@»: quem sigo (aprovado), o dono da atividade e quem já escreveu nela. */
  function mentionCandidates(prefix, ownerUid, aid, all) {
    const p = String(prefix || '').toLowerCase(), out = new Map(), me = session && session.uid;
    const add = (uid, handle, name) => { if (!uid || uid === me || !handle || out.has(uid)) return; out.set(uid, { uid, handle, name: name || handle }); };
    for (const f of cache.following) if (f.status === 'accepted') add(f.uid, String(f.id || '').split('#')[0], f.name);
    for (const c of commentsOf(ownerUid, aid)) add(c.u, c.handle, c.name);
    const list = [...out.values()].filter((x) => !p || x.handle.toLowerCase().startsWith(p) || x.name.toLowerCase().startsWith(p)).sort((a, b) => a.handle.localeCompare(b.handle));
    return all ? list : list.slice(0, 6);
  }
  function resolveMentions(text, ownerUid, aid) {
    const people = new Map(mentionCandidates('', ownerUid, aid, true).map((x) => [x.handle.toLowerCase(), x.uid])), out = new Set();
    for (const m of String(text || '').matchAll(/@([A-Za-z0-9_]{3,16})/g)) { const u = people.get(m[1].toLowerCase()); if (u) out.add(u); }
    return [...out].slice(0, 8);
  }

  async function toggleFlow(ownerUid, aid) {
    if (!session) return;
    const owner = (inter.flows[ownerUid] = inter.flows[ownerUid] || {}), arr = (owner[aid] = owner[aid] || []), mine = arr.findIndex((x) => x.u === session.uid);
    if (mine >= 0) { await rest('DELETE', 'activity_flows', `owner_id=eq.${ownerUid}&activity_key=eq.${aid}&user_id=eq.${session.uid}`); arr.splice(mine, 1); }
    else { await rest('POST', 'activity_flows', 'on_conflict=owner_id,activity_key,user_id', { owner_id: ownerUid, activity_key: aid, user_id: session.uid, author_name: myName() }, 'resolution=ignore-duplicates'); arr.push({ u: session.uid, name: myName(), at: Date.now() }); }
    if (inter.known) inter.known.add('f|' + ownerUid + '|' + aid + '|' + session.uid);
    hooks.change();
  }
  /** Flow num comentário (precisa do SQL 1.14). */
  async function toggleCommentFlow(ownerUid, commentId) {
    if (!session) return;
    const arr = (inter.cflows[commentId] = inter.cflows[commentId] || []), mine = arr.findIndex((x) => x.u === session.uid);
    if (mine >= 0) { await rest('DELETE', 'comment_flows', `comment_id=eq.${commentId}&user_id=eq.${session.uid}`); arr.splice(mine, 1); }
    else { await rest('POST', 'comment_flows', 'on_conflict=comment_id,user_id', { comment_id: commentId, owner_id: ownerUid, user_id: session.uid, author_name: myName() }, 'resolution=ignore-duplicates'); arr.push({ u: session.uid, name: myName(), at: Date.now() }); }
    hooks.change();
  }
  /** Publica uma crítica (ou uma resposta, com opts.parent). Sem limite prático de tamanho. */
  async function addComment(ownerUid, aid, body, opts) {
    opts = opts || {}; body = String(body || '').trim().slice(0, BODY_MAX);
    if (!session || !body) return null;
    const row = { owner_id: ownerUid, activity_key: aid, user_id: session.uid, author_name: myName(), body }, mentions = inter.ext ? resolveMentions(body, ownerUid, aid) : [];
    if (inter.ext) { row.author_handle = myHandle(); if (opts.parent) row.parent_id = opts.parent; if (mentions.length) row.mentions = mentions; }
    const rows = await rest('POST', 'activity_comments', '', row, 'return=representation');
    const r = Array.isArray(rows) ? rows[0] : rows;
    if (r) { const arr = ((inter.comments[ownerUid] = inter.comments[ownerUid] || {})[aid] = (inter.comments[ownerUid] || {})[aid] || []); arr.push({ id: r.id, u: session.uid, name: myName(), handle: myHandle(), body, parent: row.parent_id || null, mentions, at: Date.parse(r.created_at) || Date.now() }); if (inter.known) inter.known.add('c|' + r.id); }
    hooks.change();
    return r;
  }
  async function deleteComment(ownerUid, aid, id) {
    await rest('DELETE', 'activity_comments', `id=eq.${id}`);
    const arr = ((inter.comments[ownerUid] || {})[aid]) || [];
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i].id === id || arr[i].parent === id) arr.splice(i, 1);      // apagar uma crítica apaga as respostas
    hooks.change();
  }

  /* ---------- Ações sobre pessoas ---------- */
  async function follow(idText) {
    const id = SOC.parseId(idText);
    if (!id) throw new RemoteError('bad_id', 0);
    if (state.user && id.id === state.user.handle) throw new RemoteError('self', 0);
    const found = await rpc('find_profile', { p_name: id.name, p_number: id.number });
    if (!found || !found.length) throw new RemoteError('not_found', 404);
    await rpc('request_follow', { target: found[0].id });
    await pull(true);
  }
  const byHandle = (h) => cache.byHandle[h] || null;
  async function unfollow(handle) { const p = byHandle(handle); if (!p) return; await rest('DELETE', 'follows', `follower_id=eq.${session.uid}&followee_id=eq.${p.uid}`); await pull(true); }
  async function removeFollower(handle) { const p = byHandle(handle); if (!p) return; await rest('DELETE', 'follows', `follower_id=eq.${p.uid}&followee_id=eq.${session.uid}`); await pull(true); }
  async function respond(handle, accept) { const p = byHandle(handle); if (!p) return; await rpc('respond_follow', { p_follower: p.uid, p_accept: !!accept }); await pull(true); }

  /* ---------- Leitura para os ecrãs ---------- */
  const relation = (handle) => {
    const a = cache.following.find((f) => f.id === handle), b = cache.followers.find((f) => f.id === handle);
    return { iFollow: a ? a.status : 'none', followsMe: b ? b.status : 'none' };
  };
  const sectionsOf = (handle) => { const p = byHandle(handle); return p ? SOC.fromServer(cache.shared[p.uid] || {}, coversByUid[p.uid]) : null; };
  function feed() {
    const out = [];
    for (const f of cache.following) if (f.status === 'accepted') for (const a of (cache.shared[f.uid] || {}).activity || []) out.push({ u: f, p: { ...a, photoData: (coversByUid[f.uid] || {})[a.pk] || null, coverData: (coversByUid[f.uid] || {})[a.bk] || null }, when: a.when });
    return out.sort((x, y) => y.when - x.when);
  }
  function recommendations() {
    const out = [];
    for (const f of cache.following) if (f.status === 'accepted') for (const r of (cache.shared[f.uid] || {}).recommendations || []) out.push({ u: f, title: r.title, author: r.author, note: r.note, rating: r.rating || 0, review: r.review || '', ck: r.ck || '', pages: r.pages || 0, coverData: (coversByUid[f.uid] || {})[r.ck] || null });
    return out;
  }

  /** Pessoas que conto nos rankings: quem sigo (aprovado). As minhas entram na vista. */
  function rankingPeople() {
    return cache.following.filter((f) => f.status === 'accepted').map((f) => ({ id: f.id, name: f.name, color: f.color, avatar: f.avatar, xp: f.xp || 0, me: false, stats: (cache.shared[f.uid] || {}).stats || null }));
  }

  /** Verifica a configuração (URL, chave, registos novos, confirmação por e-mail) sem criar nada. */
  async function diagnose() {
    if (!configured()) return { ok: false, problem: 'not_configured' };
    try {
      const r = await http('GET', '/auth/v1/settings', { auth: false });
      if (r && r.disable_signup) return { ok: false, problem: 'signup_disabled' };
      if (r && r.mailer_autoconfirm === false) return { ok: false, problem: 'confirm_email' };
      return { ok: true };
    } catch (e) { return { ok: false, problem: e.code === 'network' ? 'network' : (e.status === 401 || e.status === 403 ? 'bad_key' : 'unknown'), error: e }; }
  }

  /* ---------- Ciclo automático ---------- */
  function startPolling() {
    stopPolling();
    if (typeof setInterval === 'undefined') return;
    timers = [setInterval(() => { if (session) pull().catch(() => {}); }, 45000), setInterval(() => { if (session) pushNow().catch(() => {}); }, 20000)];
    for (const tm of timers) if (tm && tm.unref && typeof process !== 'undefined' && process.versions && process.versions.node && !root.document) tm.unref();
  }
  function stopPolling() { timers.forEach(clearInterval); timers = []; }

  /** Traduz um erro técnico numa frase para a pessoa. */
  function explain(e) {
    const c = e && (e.code || e.message) || '';
    const map = {
      network: 'Não foi possível ligar. Verifica a internet.', invalid_credentials: 'ID ou palavra-passe incorretos.', bad_id: 'ID inválido. Usa o formato nome#123456.',
      bad_name: 'O nome deve ter entre 3 e 16 letras ou números.', weak_password: 'A palavra-passe deve ter pelo menos 8 caracteres.', handle_taken: 'Esse nome já está a ser usado. Tenta outro.',
      confirm_email: 'A confirmação por e-mail está ligada no Supabase. Desliga «Confirm email» (ver o guia).', not_found: 'Não encontrámos ninguém com esse ID.',
      self: 'Esse é o teu próprio ID.', PGRST205: 'Os Flows e as Críticas ainda não estão ativados no servidor: quem administra a app tem de correr o SQL da versão 1.11 (ver o guia).', 42501: 'Não tens permissão para reagir a esta atividade.', rate_limit: 'Estás a ir depressa demais. Tenta daqui a pouco.', invite_invalid: 'Código de convite inválido ou em falta. Pede-o a quem te convidou.', rate_limited: 'Enviaste muitos pedidos. Tenta daqui a uma hora.', email_not_confirmed: 'A confirmação por e-mail está ligada no Supabase. Desliga «Confirm email» (ver o guia).'
    };
    if (map[c]) return t(map[c]);
    if (e && e.status === 400 && /invalid login/i.test(e.message || '')) return t(map.invalid_credentials);
    if (e && /rate limit/i.test(e.message || '')) return t('Demasiados pedidos ao servidor. Espera um pouco e tenta outra vez.');
    return t('Algo correu mal. Tenta outra vez.') + (e && e.message ? ` (${e.message})` : '');
  }

  RF.remote = {
    configured, signedIn: () => !!(session && state.user), state, cache, RemoteError, explain,
    signUp, signIn, signOut, deleteAccount, diagnose, restore, pull, pushNow, schedulePush, follow, unfollow, removeFollower, respond,
    relation, sectionsOf, feed, recommendations, rankingPeople, loadCovers, loadKeys, person: byHandle, api, freshToken, interactionsAvailable, interactionsState, recheckInteractions, diagnoseServer, notifications, notificationsState, unreadCount, personByUid, markRead, markAllRead, deleteNotification, threadOf, commentStats, mentionCandidates, resolveMentions, toggleCommentFlow, activityStats, toggleFlow, addComment, deleteComment, verifyPassword, vaultGet, vaultPut, vaultDelete, startPolling, stopPolling,
    setHooks: (h) => { hooks = { ...hooks, ...h }; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
