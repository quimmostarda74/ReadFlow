/* ReadFlow — ecrãs principais. */
(function (root) {
  'use strict';
  const RF = (root.RF = root.RF || {});
  const L = RF.logic, S = RF.store, UI = RF.ui, SOC = RF.social;
  const t = RF.i18n.t;
  const { h, icon } = UI;
  const APP_VERSION = RF.changelog.current;
  const MAX_SHOWN = 5;

  let libQuery = '', statsRange = 'week', statsMetric = 'time', achFilter = 'all', recTab = 'foryou', recGenre = '', recLang = '', recMore = false, friendsTab = 'feed', homeFeed = 'all';

  const PL = {
    streak: { pt: { one: '{n} dia seguido', other: '{n} dias seguidos' }, en: { one: '{n} day in a row', other: '{n} days in a row' } },
    days: { pt: { one: '{n} dia', other: '{n} dias' }, en: { one: '{n} day', other: '{n} days' } },
    books: { pt: { one: '{n} livro', other: '{n} livros' }, en: { one: '{n} book', other: '{n} books' } }
  };
  const tn = (k, n) => RF.i18n.tn(PL[k], n);

  const metric = (label, value) => h('div', { class: 'metric' }, h('div', { class: 'metric-val' }, value), h('div', { class: 'muted small' }, label));
  const tile = (ic, title, value) => h('div', { class: 'tile' }, ic ? h('span', { class: 'tile-ico' }, icon(ic, 18)) : null, h('div', { class: 'tile-val' }, value), h('div', { class: 'tile-title' }, title));
  const pageHead = (title, subtitle, actions) => h('header', { class: 'page-head' }, h('div', null, h('h1', { class: 'serif' }, title), subtitle ? h('p', { class: 'muted' }, subtitle) : null), actions || null);
  const seg = (items, current, set) => h('div', { class: 'seg' }, ...items.map(([k, label]) => h('button', { class: 'seg-btn' + (current === k ? ' on' : ''), onClick: () => { set(k); RF.app.refresh(); } }, label)));
  const emptyCard = (ic, title, text, action) => h('div', { class: 'card empty' }, icon(ic, 34), h('h3', null, title), text ? h('p', { class: 'muted' }, text) : null, action || null);
  const lockedCard = (title, ic) => h('div', { class: 'card stack' }, h('h3', { class: 'row gap center' }, icon(ic, 16), title), h('div', { class: 'row gap center muted small' }, icon('lock', 14), t('Esta pessoa não partilha esta secção.')));
  const libName = () => RF.app.libName();
  const medalTip = (a) => `${L.achTitle(a)} · ${L.tierName(a.tier)}\n${L.achDetail(a)}`;
  /** Copia texto (a janela do programa não deixa usar a área de transferência do navegador, por isso há 3 caminhos). */
  async function copyText(text) {
    let ok = false;
    try { if (root.readflowApp && root.readflowApp.copyText) ok = !!(await root.readflowApp.copyText(text)); } catch (e) { ok = false; }
    if (!ok) { try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; } }
    if (!ok) { try { const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: '0', left: '-999px' } }); document.body.append(ta); ta.select(); ok = !!document.execCommand('copy'); ta.remove(); } catch (e) { ok = false; } }
    UI.toastAchievements([{ type: 'info', name: ok ? t('Copiado!') : t('Não foi possível copiar.') }]);
  }

  /** Marca dourada na atividade que concluiu um livro. */
  const doneBadge = (on) => (on ? h('div', { class: 'done-badge' }, icon('cup', 14), t('Concluído')) : null);
  function unlockChips(ids) {
    const items = (ids || []).map((id) => L.achById[id]).filter(Boolean);
    if (!items.length) return null;
    return h('div', { class: 'unlock-chips' }, ...items.map((a) => h('div', { class: 'unlock-chip', title: L.achDetail(a) }, UI.medal(a, true, 28), h('span', null, t('Desbloqueou «{name}»', { name: L.achTitle(a) })))));
  }
  const timeAgo = (hrs) => (hrs >= 24 ? t('há {n} d', { n: Math.floor(hrs / 24) }) : t('há {n} h', { n: Math.max(1, Math.round(hrs)) }));
  const agoFromMs = (ms) => { const m = (Date.now() - ms) / 60000; if (m < 1) return t('agora mesmo'); if (m < 60) return t('há {n} min', { n: Math.round(m) }); return timeAgo(m / 60); };

  /* ---------- Cartão de sessão (estilo Strava) ---------- */
  function sessionCard(s, showBook = true) {
    const book = S.getBook(s.bookId), photo = S.imgUrl(s.photoId);
    return h('div', { class: 'card session-card' },
      h('div', { class: 'row gap center' }, showBook && book ? UI.coverEl(book, 44) : null,
        h('div', { class: 'grow' },
          showBook ? h('div', { class: 'strong serif clip link', onClick: () => book && RF.app.go('book:' + book.id) }, book ? book.title : t('Livro removido')) : null,
          h('div', { class: 'row gap center wrap' }, h('span', { class: showBook ? 'muted small' : 'strong' }, L.relativeDay(s.start)),
            s.manual ? h('span', { class: 'chip manual-chip', title: t('Registo manual') }, icon('edit', 11), t('Registo manual')) : null)),
        h('button', { class: 'icon-btn', title: t('Editar leitura'), onClick: () => RF.sessionUI.openManual(null, s) }, icon('edit', 16)),
        h('button', { class: 'icon-btn', title: t('Apagar sessão'), onClick: async () => {
          if (await UI.confirmDialog({ title: t('Apagar esta sessão?'), message: t('Esta ação não pode ser desfeita.'), confirmLabel: t('Apagar'), danger: true })) {
            await S.deleteSession(s.id); await RF.sessionUI.recalcProgress(book); RF.app.refresh();
          }
        } }, icon('trash', 16))),
      doneBadge(SOC.isFinalSession(S.state, s)), unlockChips(s.unlocked),
      h('div', { class: 'metrics' }, metric(t('Tempo'), L.duration(s.durationSeconds)), metric(t('Páginas'), String(L.pagesRead(s))), metric(t('Ritmo'), L.pace(L.pagesPerHour(s)))),
      photo ? h('img', { class: 'session-photo', src: photo, alt: '' }) : null,
      s.notes ? h('p', { class: 'muted' }, s.notes) : null,
      RF.remote.signedIn() && S.state.settings.privacy.activity && SOC.activityOf(S.state, 60).some((a) => a.when === s.start) ? activityActions(RF.remote.state.user.uid, s.start, null) : null);
  }

  /* ---------- Flows (gostos) e Críticas Elaboradíssimas (comentários) ---------- */
  const openThreads = new Set();                       // atividades com as críticas abertas
  const oops = (e) => UI.toastAchievements([{ type: 'info', name: RF.remote.explain ? RF.remote.explain(e) : t('Algo correu mal. Tenta outra vez.') }]);
  /** Procura um livro (pelo título) nas listas de uma pessoa; se não houver, devolve só o título. */
  function findBookByTitle(handle, title) {
    const sec = RF.remote.sectionsOf(handle) || {};
    for (const key of ['reading', 'finished', 'favorites', 'recs', 'wantToRead']) { const f = (sec[key] || []).find((x) => String(x.title || '').toLowerCase() === String(title || '').toLowerCase()); if (f) return f; }
    return { title, author: '', color: SOC.hue(String(title)), pages: 0 };
  }
  let replyingTo = null;                                // { key, id (crítica-mãe), to } a quem se está a responder
  let highlightId = null;                               // crítica a destacar (vem de uma notificação)

  /** O texto de uma crítica, com as «@menções» de pessoas conhecidas realçadas. */
  function mentionBody(text, ownerUid, aid) {
    const people = new Map(RF.remote.mentionCandidates('', ownerUid, aid, true).map((p) => [p.handle.toLowerCase(), p]));
    const nodes = []; let last = 0;
    for (const m of String(text).matchAll(/@([A-Za-z0-9_]{3,16})/g)) {
      const p = people.get(m[1].toLowerCase()); if (!p) continue;
      if (m.index > last) nodes.push(text.slice(last, m.index));
      nodes.push(h('span', { class: 'mention', title: p.name }, '@' + m[1])); last = m.index + m[0].length;
    }
    if (last < text.length) nodes.push(text.slice(last));
    return nodes.length ? nodes : [text];
  }
  /** Caixa de texto com lista de sugestões ao escrever «@»: mostra as contas que segues (setas, Enter/Tab ou clique). */
  function mentionInput(ta, ownerUid, aid) {
    const list = h('div', { class: 'mention-list' }); let items = [], sel = 0;
    const close = () => { list.classList.remove('open'); items = []; };
    const caret = () => (ta.selectionStart == null ? String(ta.value).length : ta.selectionStart);
    const token = () => { const pos = caret(), m = /(^|\s)@([A-Za-z0-9_]{0,16})$/.exec(String(ta.value).slice(0, pos)); return m ? { start: pos - m[2].length - 1, end: pos, prefix: m[2] } : null; };
    const pick = (p) => { const tk = token(); if (!tk) return; ta.value = ta.value.slice(0, tk.start) + '@' + p.handle + ' ' + ta.value.slice(tk.end); const pos = tk.start + p.handle.length + 2; if (ta.setSelectionRange) ta.setSelectionRange(pos, pos); close(); if (ta.focus) ta.focus(); };
    const paint = () => { list.replaceChildren(...items.map((p, i) => h('button', { type: 'button', class: 'mention-opt' + (i === sel ? ' on' : ''), onMouseDown: (e) => { if (e && e.preventDefault) e.preventDefault(); pick(p); } }, h('strong', null, p.name), h('span', { class: 'muted small' }, ' @' + p.handle)))); list.classList.add('open'); };
    const refresh = () => { const tk = token(); if (!tk) return close(); items = RF.remote.mentionCandidates(tk.prefix, ownerUid, aid); sel = 0; if (items.length) paint(); else close(); };
    ta.addEventListener('input', refresh); ta.addEventListener('click', refresh);
    ta.addEventListener('keydown', (e) => {
      if (!list.classList.contains('open')) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % items.length; paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + items.length) % items.length; paint(); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(items[sel]); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    ta.addEventListener('blur', () => setTimeout(close, 150));
    return h('div', { class: 'mention-wrap' }, ta, list);
  }
  function commentNode(c, ownerUid, aid, root) {
    const R = RF.remote, me = R.state.user.uid, key = ownerUid + '|' + aid, cs = R.commentStats(c.id), full = R.interactionsState() === 'ok';
    return h('div', { class: 'comment' + (highlightId === c.id ? ' hl' : ''), id: 'cm-' + c.id },
      h('div', { class: 'row between center' }, h('strong', { class: 'small' }, c.name || t('Alguém')), h('span', { class: 'row gap center' }, h('span', { class: 'muted tiny' }, agoFromMs(c.at)),
        c.u === me || ownerUid === me ? h('button', { class: 'icon-btn', title: t('Apagar'), onClick: async () => { try { await R.deleteComment(ownerUid, aid, c.id); } catch (e) { oops(e); } RF.app.refresh(); } }, icon('trash', 14)) : null)),
      h('div', { class: 'comment-text' }, ...mentionBody(c.body, ownerUid, aid)),
      full ? h('div', { class: 'row gap center' },
        h('button', { class: 'btn tiny-btn flow-btn' + (cs.flowed ? ' on' : ''), title: cs.who.length ? cs.who.join(', ') : t('Dar um Flow'), onClick: async () => { try { await R.toggleCommentFlow(ownerUid, c.id); } catch (e) { oops(e); } RF.app.refresh(); } }, icon('flame', 12, { fill: cs.flowed }), t('Flow') + (cs.n ? ' · ' + cs.n : '')),
        h('button', { class: 'btn tiny-btn', onClick: () => { replyingTo = replyingTo && replyingTo.to && replyingTo.to.id === c.id ? null : { key, id: root.id, to: c }; RF.app.refresh(); } }, icon('edit', 12), t('Responder'))) : null);
  }
  function commentThread(ownerUid, aid) {
    const R = RF.remote, key = ownerUid + '|' + aid, th = R.threadOf(ownerUid, aid), state = R.interactionsState();
    const form = (placeholder, parentId, prefill, label) => {
      const ta = h('textarea', { rows: parentId ? 2 : 3, placeholder }); ta.value = prefill || '';
      const post = h('button', { class: 'btn primary small-btn', onClick: async () => { const val = ta.value.trim(); if (!val) return; post.disabled = true; try { await R.addComment(ownerUid, aid, val, { parent: parentId }); replyingTo = null; } catch (e) { oops(e); } RF.app.refresh(); } }, label);
      return h('div', { class: 'stack tight comment-form' }, mentionInput(ta, ownerUid, aid), h('div', { class: 'row end gap' }, parentId ? h('button', { class: 'btn ghost small-btn', onClick: () => { replyingTo = null; RF.app.refresh(); } }, t('Cancelar')) : null, post));
    };
    return h('div', { class: 'thread stack tight' },
      state === 'missing' ? h('div', { class: 'warn-note' }, t('Os Flows e as Críticas ainda não estão ativados no servidor: quem administra a app tem de correr o SQL da versão 1.11 (ver o guia).')) : null,
      state === 'legacy' ? h('div', { class: 'warn-note' }, t('Para responder, identificar com «@», dar Flow a críticas e receber notificações, quem administra a app tem de correr o SQL da versão 1.14 (ver o guia).')) : null,
      th.roots.length ? h('div', { class: 'stack tight' }, ...th.roots.map((c) => h('div', { class: 'comment-group' }, commentNode(c, ownerUid, aid, c),
        c.replies.length ? h('div', { class: 'replies' }, ...c.replies.map((r) => commentNode(r, ownerUid, aid, c))) : null,
        replyingTo && replyingTo.key === key && replyingTo.id === c.id ? h('div', { class: 'replies' }, form(t('Escreve a tua resposta…'), c.id, replyingTo.to && replyingTo.to.id !== c.id && replyingTo.to.handle ? '@' + replyingTo.to.handle + ' ' : '', t('Responder'))) : null)))
        : h('span', { class: 'muted small' }, t('Ainda ninguém deixou uma Crítica Elaboradíssima.')),
      form(t('Escreve a tua Crítica Elaboradíssima…'), null, '', t('Publicar')));
  }
  /** Linha com «Flow», «Críticas Elaboradíssimas» e «Ver livro» de uma atividade. ctx: { handle, book } para abrir o livro. */
  const actKey = (when) => 'w' + when;                  // chave de uma atividade: a hora de início da leitura
  function activityActions(ownerUid, when, ctx) {
    const R = RF.remote, aid = when ? actKey(when) : null, can = !!aid && R.signedIn(), btns = [];
    let thread = null;
    if (can) {
      const st = R.activityStats(ownerUid, aid), key = ownerUid + '|' + aid, open = openThreads.has(key);
      btns.push(h('button', { class: 'btn small-btn flow-btn' + (st.flowed ? ' on' : ''), title: st.who.length ? st.who.join(', ') : t('Dar um Flow'), onClick: async (e) => { e.stopPropagation(); try { await R.toggleFlow(ownerUid, aid); } catch (x) { oops(x); } RF.app.refresh(); } },
        icon('flame', 14, { fill: st.flowed }), t('Flow') + (st.flows ? ' · ' + st.flows : '')));
      btns.push(h('button', { class: 'btn small-btn' + (open ? ' on' : ''), onClick: () => { if (open) openThreads.delete(key); else { openThreads.add(key); R.recheckInteractions(); } RF.app.refresh(); } },
        icon('edit', 14), t('Críticas Elaboradíssimas') + (st.comments.length ? ' · ' + st.comments.length : '')));
      if (open) thread = commentThread(ownerUid, aid);
    }
    if (ctx && ctx.handle && ctx.book) btns.push(h('button', { class: 'btn small-btn', onClick: () => showBook(findBookByTitle(ctx.handle, ctx.book), ctx.handle) }, icon('book', 14), t('Ver livro')));
    return btns.length ? h('div', { class: 'stack tight act-bar' }, h('div', { class: 'row gap wrap' }, ...btns), thread) : null;
  }

  /* ---------- Desafios mensais e troféus ---------- */
  const trophyBadge = (tier, size) => h('span', { class: 'trophy-badge ' + tier, style: { width: size + 'px', height: size + 'px' } }, icon('cup', Math.round(size * 0.55)));
  const trophyTile = (ch, at) => { const C = RF.challenges, tx = C.textOf(ch); return h('div', { class: 'trophy-tile', title: tx.desc }, trophyBadge(ch.tier, 52), h('span', { class: 'medal-name' }, tx.title), h('span', { class: 'muted tiny' }, C.monthLabel(ch.y, ch.m))); };
  let chOffset = 0;                                      // 0 = este mês, -1 = o mês passado…
  function challengesPage() {
    const C = RF.challenges, now = Date.now(), d = new Date(now), ref = new Date(d.getFullYear(), d.getMonth() + chOffset, 1), y = ref.getFullYear(), m = ref.getMonth();
    const list = C.listFor(y, m, S.state, now), mine = C.earned(S.state);
    const card = (x) => {
      const tx = C.textOf(x.ch);
      return h('div', { class: 'card ch-card ' + x.status },
        h('div', { class: 'row gap' }, x.status === 'done' ? trophyBadge(x.ch.tier, 48) : h('span', { class: 'ch-ico ' + x.ch.tier }, icon(x.ch.icon, 22)),
          h('div', { class: 'stack tight grow' },
            h('div', { class: 'row between center wrap' }, h('strong', { class: 'serif' }, tx.title), h('span', { class: 'ch-pill ' + x.status }, C.statusText(x, now))),
            h('p', { class: 'muted small' }, tx.desc),
            h('div', { class: 'ch-bar' }, h('i', { style: { width: Math.round(x.prog.pct * 100) + '%' } })),
            h('div', { class: 'row between small muted' }, h('span', null, C.valueText(x.ch, x.prog)), h('span', null, C.windowText(x.ch))))));
    };
    const groups = [['active', t('A decorrer')], ['upcoming', t('Brevemente')], ['done', t('Concluídos')], ['missed', t('Terminados sem conclusão')]];
    const doneNow = list.filter((x) => x.status === 'done').length;
    return h('div', { class: 'page narrow' },
      pageHead(t('Desafios'), t('Desafios com tempo limite: só os consegues ganhar enquanto estão a decorrer. Cada um dá um troféu para o teu perfil.'),
        h('div', { class: 'row gap center' }, h('button', { class: 'icon-btn', title: t('Mês anterior'), disabled: chOffset <= -11, onClick: () => { if (chOffset > -11) { chOffset--; RF.app.refresh(); } } }, icon('chevronLeft', 18)),
          h('strong', { class: 'serif' }, C.monthLabel(y, m)),
          h('button', { class: 'icon-btn', title: t('Mês seguinte'), disabled: chOffset >= 0, onClick: () => { if (chOffset < 0) { chOffset++; RF.app.refresh(); } } }, icon('chevronRight', 18)))),
      h('div', { class: 'tiles three' }, tile('cup', t('Troféus ganhos'), String(mine.length)), tile('target', t('Neste mês'), doneNow + ' / ' + list.length), tile('clock', t('A decorrer'), String(list.filter((x) => x.status === 'active').length))),
      ...groups.map(([k, label]) => { const xs = list.filter((x) => x.status === k); return xs.length ? h('div', { class: 'stack' }, h('h2', { class: 'serif' }, label + ' · ' + xs.length), ...xs.map(card)) : null; }).filter(Boolean),
      h('div', { class: 'card stack' }, h('h3', { class: 'row gap center' }, icon('cup', 16), t('Os meus troféus'), h('span', { class: 'count' }, String(mine.length))),
        mine.length ? h('div', { class: 'trophy-grid' }, ...mine.map((x) => trophyTile(x.ch, x.at))) : h('span', { class: 'muted small' }, t('Ainda não ganhaste nenhum troféu. Cumpre um desafio a decorrer!')),
        h('p', { class: 'muted small' }, S.state.settings.privacy.trophies !== false ? t('Os teus troféus aparecem no teu perfil, para quem te segue. Podes escondê-los em Amigos > Privacidade.') : t('Os teus troféus estão escondidos de quem te segue (Amigos > Privacidade).'))));
  }

  /* ---------- Notificações (Flows, críticas, respostas e menções às tuas atividades) ---------- */
  function notifLine(n) {
    const name = n.name || t('Alguém');
    switch (n.kind) {
      case 'flow': return t('{name} deu um Flow à tua atividade', { name });
      case 'comment': return t('{name} deixou uma Crítica Elaboradíssima na tua atividade', { name });
      case 'reply': return t('{name} respondeu à tua Crítica Elaboradíssima', { name });
      case 'mention': return t('{name} identificou-te numa Crítica Elaboradíssima', { name });
      case 'cflow': return t('{name} deu um Flow à tua Crítica Elaboradíssima', { name });
      default: return name;
    }
  }
  /** O livro da atividade a que a notificação se refere (se ainda for conhecida). */
  function notifBook(n) {
    const when = Number(String(n.key).slice(1)), me = RF.remote.state.user.uid;
    if (n.owner === me) { const s = S.state.sessions.find((x) => x.start === when), b = s && S.getBook(s.bookId); return b ? b.title : ''; }
    const x = RF.remote.feed().find((f) => f.u.uid === n.owner && f.p.when === when);
    return x ? x.p.book : '';
  }
  function openPost(n) { RF.remote.markRead(n.id); RF.app.go('post:' + n.owner + ':' + n.key + ':' + (n.comment || '')); }
  function notificationsPage() {
    const R = RF.remote; highlightId = null;
    const list = R.signedIn() ? R.notifications() : [], unread = R.signedIn() ? R.unreadCount() : 0;
    const sub = t('Flows, respostas e menções às tuas atividades.');
    if (!R.signedIn()) return h('div', { class: 'page narrow' }, pageHead(t('Notificações'), sub),
      emptyCard('bell', t('Entra na tua conta para veres as notificações'), t('Os Flows, as respostas e as menções às tuas atividades aparecem aqui.'), h('button', { class: 'btn primary', onClick: () => RF.app.go('friends') }, icon('users', 16), t('Ir para Amigos'))));
    const row = (n) => {
      const person = R.personByUid(n.from), book = notifBook(n);
      return h('div', { class: 'notif-row' + (n.read ? '' : ' unread'), role: 'button', tabindex: '0', onClick: () => openPost(n), onKeydown: (e) => { if (e.key === 'Enter') openPost(n); } }, UI.avatar(38, { name: (person && person.name) || n.name || '?', color: person ? person.color : SOC.hue(String(n.from)), photo: person && person.avatar }),
        h('div', { class: 'stack tight grow left' }, h('div', { class: n.read ? '' : 'strong' }, notifLine(n)), book ? h('div', { class: 'muted small' }, '«' + book + '»') : null, n.snippet ? h('div', { class: 'muted small clip2' }, '“' + n.snippet + '”') : null),
        h('span', { class: 'muted tiny' }, agoFromMs(n.at)), n.read ? null : h('span', { class: 'unread-dot' }),
        h('button', { class: 'icon-btn notif-del', title: t('Apagar notificação'), onClick: async (e) => { e.stopPropagation(); try { await R.deleteNotification(n.id); } catch (x) { oops(x); } RF.app.refresh(); } }, icon('trash', 16)));
    };
    return h('div', { class: 'page narrow' }, pageHead(t('Notificações'), sub, unread ? h('button', { class: 'btn', onClick: async () => { try { await R.markAllRead(); } catch (e) { oops(e); } RF.app.refresh(); } }, icon('check', 16), t('Marcar tudo como lido')) : null),
      R.notificationsState() === 'missing' ? h('div', { class: 'warn-note' }, t('As notificações ainda não estão ativadas no servidor: quem administra a app tem de correr o SQL da versão 1.14 (ver o guia).')) : null,
      list.length ? h('div', { class: 'stack tight' }, ...list.map(row), h('p', { class: 'muted small' }, t('As notificações apagam-se sozinhas passados 10 dias.'))) : emptyCard('bell', t('Ainda não tens notificações'), t('Quando alguém te der um Flow, comentar, responder ou te identificar com «@», aparece aqui.')));
  }
  /** A atividade (e a crítica) a que uma notificação leva, já com as críticas abertas. */
  function postView(ownerUid, key, commentId) {
    const R = RF.remote, me = R.state.user ? R.state.user.uid : null, when = Number(String(key).slice(1));
    openThreads.add(ownerUid + '|' + key); highlightId = commentId || null;
    for (const n of R.notifications()) if (!n.read && n.owner === ownerUid && n.key === key && (n.comment || null) === (commentId || null)) R.markRead(n.id);
    let card = null;
    if (ownerUid === me) { const s = S.state.sessions.find((x) => x.start === when); card = s ? sessionCard(s) : null; }
    else { const x = R.feed().find((f) => f.u.uid === ownerUid && f.p.when === when); card = x ? friendPostCard(x.u, x.p) : null; }
    if (commentId) setTimeout(() => { const el = document.getElementById('cm-' + commentId); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); }, 80);
    return h('div', { class: 'page narrow' }, h('button', { class: 'btn ghost', onClick: () => RF.app.go('notifications') }, icon('back', 16), t('Notificações')),
      card || h('div', { class: 'card stack' }, h('p', { class: 'muted' }, t('Esta atividade já não está disponível, mas as críticas continuam aqui.')), activityActions(ownerUid, when, null)));
  }

  /** O que a pessoa deixou escrito numa leitura e a fotografia (partilhados na atividade, se ela deixar). */
  const actExtras = (a) => {
    const src = a.photoData || (a.photoId ? S.imgUrl(a.photoId) : null);
    return [
      a.note ? h('div', { class: 'act-note' + (a.note.length > 200 ? ' clip4' : ''), title: a.note.length > 200 ? t('Toca para ler tudo') : '', onClick: (e) => { if (a.note.length > 200) e.currentTarget.classList.toggle('clip4'); } }, '“' + a.note + '”') : null,
      src ? h('img', { class: 'session-photo link', src, alt: '', onClick: () => UI.openPhoto(src, a.book) }) : null
    ];
  };

  /** Atividade de um amigo (o nome e a foto abrem o perfil). */
  /** Capa pequenina do livro, no canto superior direito do cartão da atividade (clicar abre o livro). */
  const actCover = (a, ctx) => {
    const box = h('div', { class: 'act-cover', title: a.book || '' }, UI.coverEl({ id: 'act-' + a.when, title: a.book || '', color: SOC.hue(String(a.book || '')), coverId: a.coverId || null, coverData: a.coverData || null }, 40));
    if (ctx && ctx.handle && a.book) { box.classList.add('link'); box.addEventListener('click', () => showBook(findBookByTitle(ctx.handle, a.book), ctx.handle)); }
    return box;
  };
  function friendPostCard(u, p) {
    return h('div', { class: 'card session-card has-cover' }, actCover(p, { handle: u.id }),
      h('div', { class: 'row gap center act-head' }, h('div', { class: 'row gap center grow link', onClick: () => RF.app.go('friend:' + u.id) }, UI.avatar(40, { name: u.name, color: u.color, photo: u.avatar }),
        h('div', null, h('div', { class: 'strong' }, t('{name} leu «{book}»', { name: u.name, book: p.book })), h('div', { class: 'muted small' }, agoFromMs(p.when))))),
      doneBadge(p.done), unlockChips(p.unlocked),
      h('div', { class: 'metrics' }, metric(t('Tempo'), L.duration(p.minutes * 60)), metric(t('Páginas'), String(p.pages)), metric(t('Ritmo'), L.pace(p.minutes > 0 ? p.pages / (p.minutes / 60) : 0))),
      ...actExtras(p),
      activityActions(u.uid, p.when, { handle: u.id, book: p.book }));
  }
  const friendPosts = () => (RF.remote.signedIn() ? RF.remote.feed() : []);

  /* ---------- Início ---------- */
  function home() {
    const st = S.state, now = Date.now();
    const goal = st.settings.dailyGoal, weekGoal = st.settings.weeklyGoal;
    const todaySec = st.sessions.filter((s) => L.isSameDay(s.start, now)).reduce((a, s) => a + s.durationSeconds, 0);
    const weekStart = L.startOfWeek(now);
    const weekPages = st.sessions.filter((s) => s.start >= weekStart).reduce((a, s) => a + L.pagesRead(s), 0) + L.sumBonus(L.bonusPages(st.books, st.sessions), weekStart);
    const days = L.activeDays(st.sessions), streak = L.computeStreaks(days).current;
    const hour = new Date().getHours();
    const base = hour < 6 ? t('Boa madrugada') : hour < 13 ? t('Bom dia') : hour < 20 ? t('Boa tarde') : t('Boa noite');
    const reading = st.books.filter((b) => b.status === 'reading');
    const startLabel = RF.session.active ? t('Voltar à sessão') : st.books.length ? t('Começar a ler') : t('Adicionar o primeiro livro');
    const startAction = () => (RF.session.active ? RF.sessionUI.openOverlay() : st.books.length ? RF.sessionUI.openStart() : RF.dialogs.openBookForm());

    const mine = [...st.sessions].sort((a, b) => b.start - a.start).slice(0, 8).map((s) => ({ when: s.start, node: sessionCard(s) }));
    const theirs = friendPosts().slice(0, 12).map((x) => ({ when: x.when, node: friendPostCard(x.u, x.p) }));
    let feed = homeFeed === 'mine' ? mine : homeFeed === 'friends' ? theirs : [...mine, ...theirs];
    feed = feed.sort((a, b) => b.when - a.when).slice(0, 10);

    const dots = h('div', { class: 'week-dots' });
    for (let i = 0; i < 7; i++) {
      const day = L.addDays(weekStart, i), read = days.has(L.startOfDay(day));
      dots.append(h('div', { class: 'dot-col' }, h('span', { class: 'muted small' }, L.weekdayLetter(day)),
        h('span', { class: 'dot' + (read ? ' on' : '') + (L.isSameDay(day, now) && !read ? ' today' : '') }, read ? icon('check', 14) : null)));
    }
    const newHere = !st.settings.howtoSeen && st.books.length === 0 ? h('div', { class: 'card row between center wrap howto-hint' },
      h('div', null, h('div', { class: 'strong' }, t('Novo por aqui?')), h('p', { class: 'muted small' }, t('Vê o «Como usar» para perceberes como tudo funciona.'))),
      h('div', { class: 'row gap' }, h('button', { class: 'btn ghost', onClick: async () => { st.settings.howtoSeen = true; await S.saveSettings(); RF.app.refresh(); } }, t('Agora não')), h('button', { class: 'btn primary', onClick: () => RF.app.go('howto') }, icon('help', 16), t('Ver «Como usar»')))) : null;
    return h('div', { class: 'page' },
      ghLink(), newHere,
      h('header', { class: 'page-head' }, h('div', { class: 'row gap center' }, UI.avatar(58),
        h('div', null, h('h1', { class: 'serif' }, st.settings.name ? `${base}, ${st.settings.name}` : base), h('p', { class: 'muted' }, t('O que vais ler hoje?'))))),
      h('div', { class: 'home-grid' },
        h('div', { class: 'stack' },
          h('div', { class: 'card' },
            h('div', { class: 'row gap center' },
              UI.ring(todaySec / (Math.max(goal, 1) * 60), 124, h('div', { class: 'center-text' }, h('div', { class: 'ring-num' }, String(Math.floor(todaySec / 60))), h('div', { class: 'muted small' }, t('min')))),
              h('div', { class: 'stack tight' }, h('h3', null, t('Hoje')), h('div', { class: 'muted' }, t('Meta de {n} min', { n: goal })),
                h('div', { class: 'streak' + (streak > 0 ? ' on' : '') }, icon('flame', 18, { fill: streak > 0 }), tn('streak', streak)))),
            h('button', { class: 'btn primary block lg', onClick: startAction }, icon(RF.session.active || st.books.length ? 'play' : 'plus', 18, { fill: true }), startLabel),
            st.books.length ? h('button', { class: 'btn ghost block', onClick: () => RF.sessionUI.openManual() }, icon('edit', 16), t('Registar leitura manualmente')) : null),
          h('div', { class: 'card' },
            h('div', { class: 'row between' }, h('h3', null, t('Esta semana')), h('span', { class: 'muted' }, t('{a} / {b} págs', { a: weekPages, b: weekGoal }))),
            UI.progressBar(weekPages / Math.max(weekGoal, 1)), dots)),
        h('div', { class: 'stack' },
          reading.length ? h('section', null, h('h2', { class: 'serif section-title' }, t('A ler agora')),
            h('div', { class: 'reading-row' }, ...reading.map((b) => h('button', { class: 'reading-card', onClick: () => RF.app.go('book:' + b.id) },
              UI.coverEl(b, 104), UI.progressBar(L.bookProgress(b)), h('div', { class: 'strong small clip2' }, b.title))))) : null,
          h('section', { class: 'stack' }, h('div', { class: 'row between center' }, h('h2', { class: 'serif' }, t('Atividade recente')),
            RF.remote.signedIn() ? seg([['all', t('Tudo')], ['mine', t('Eu')], ['friends', t('Amigos')]], homeFeed, (k) => { homeFeed = k; }) : null),
            feed.length ? h('div', { class: 'stack' }, ...feed.map((x) => x.node)) : emptyCard('clock', t('Ainda não tens sessões'), t('Começa a ler e a tua primeira sessão aparece aqui.'))))));
  }

  /* ---------- Estante ---------- */
  function library() {
    const st = S.state, style = st.settings.libraryStyle, ctx = RF.shelf.context();
    const theme = RF.shelf.themeOf(st.settings.shelfTheme, ctx), bg = RF.shelf.bgOf(st.settings.shelfBg, ctx);
    const room = h('div', { class: 'room' });
    RF.shelf.applyRoom(room, theme, bg);
    let W = Math.max(380, ((document.getElementById('main') || {}).clientWidth || 1000) - 76 - 56 - 36);
    const matches = (b) => { const q = libQuery.trim().toLowerCase(); return !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q); };
    const open = (b) => RF.app.go('book:' + b.id);
    const levelNames = ['', t('Equilibrada'), t('Compacta'), t('Muito cheia')];

    const collapsedMap = () => st.settings.collapsedShelves || {};
    const secIds = () => ['reading', 'finished', 'wantToRead', ...st.shelves.map((sh) => sh.id)];
    const toggleSec = async (secId) => { const c = { ...collapsedMap() }; if (c[secId]) delete c[secId]; else c[secId] = true; st.settings.collapsedShelves = c; await S.saveSettings(); RF.app.refresh(); };
    function section(title, ic, books0, shelf, featured, secId) {
      const searching = !!libQuery.trim(), collapsed = !!collapsedMap()[secId] && !searching;       // ao procurar, as minimizadas abrem-se sozinhas
      const books = RF.shelf.orderBooks(secId, books0), hasOrder = !!(((st.settings.shelfOrder || {})[secId] || {}).ids || []).length;
      const res = collapsed ? null : RF.shelf.renderCase(books, { style, width: W, featured: featured || new Set(), onOpen: open, reorder: !searching && books.length > 1 ? { id: secId, all: books, onDone: () => RF.app.refresh() } : null });
      return h('section', { class: 'shelf' + (collapsed ? ' collapsed' : '') }, h('div', { class: 'shelf-head' },
        h('button', { class: 'icon-btn shelf-toggle', title: collapsed ? t('Mostrar prateleira') : t('Minimizar prateleira'), onClick: () => toggleSec(secId) }, icon(collapsed ? 'chevronRight' : 'chevronDown', 18)),
        icon(ic, 18), h('h2', { class: 'serif link', onClick: () => toggleSec(secId) }, title), h('span', { class: 'count' }, String(books.length)),
        res && style !== 'covers' && res.level > 0 ? h('span', { class: 'level-chip', title: t('Os livros reorganizam-se para caberem mais') }, levelNames[res.level]) : null, h('span', { class: 'grow' }),
        hasOrder && !collapsed ? h('button', { class: 'icon-btn', title: t('Repor a ordem'), onClick: async () => { await RF.shelf.resetOrder(secId); RF.app.refresh(); } }, icon('rotate', 16)) : null,
        shelf ? h('button', { class: 'icon-btn', title: t('Renomear'), onClick: async () => {
          const name = await UI.promptDialog({ title: t('Renomear prateleira'), label: t('Nome'), value: shelf.name });
          if (name) { shelf.name = name; await S.saveShelf(shelf); RF.app.refresh(); }
        } }, icon('edit', 16)) : null,
        shelf ? h('button', { class: 'icon-btn', title: t('Apagar prateleira'), onClick: async () => {
          if (await UI.confirmDialog({ title: t('Apagar «{name}»?', { name: shelf.name }), message: t('Os livros não são apagados.'), confirmLabel: t('Apagar'), danger: true })) { await S.deleteShelf(shelf.id); RF.app.refresh(); }
        } }, icon('trash', 16)) : null), res ? res.node : null);
    }
    function paint() {
      room.replaceChildren();
      if (!st.books.length) {
        room.append(emptyCard('book', t('A tua estante está vazia'), t('Adiciona o primeiro livro e fotografa a lombada para ele aparecer aqui.'), h('button', { class: 'btn primary', onClick: () => RF.dialogs.openBookForm() }, icon('plus', 16), t('Adicionar livro'))));
        return;
      }
      const reading = st.books.filter((b) => b.status === 'reading' && matches(b));
      room.append(section(t('A ler'), 'book', reading, null, new Set(reading.map((b) => b.id)), 'reading'),
        section(t('Lidos'), 'check', st.books.filter((b) => b.status === 'finished' && matches(b)), null, null, 'finished'),
        section(t('Quero ler'), 'bookmark', st.books.filter((b) => b.status === 'wantToRead' && matches(b)), null, null, 'wantToRead'),
        ...st.shelves.map((sh) => section(sh.name, 'layers', st.books.filter((b) => b.shelfIds.includes(sh.id) && matches(b)), sh, null, sh.id)));
    }
    paint();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => {
      if (!room.isConnected) return;
      const w = room.clientWidth - 56 - 36;
      if (w > 300 && Math.abs(w - W) > 14) { W = w; paint(); }
    });

    const rename = async () => {
      const v = await UI.promptDialog({ title: t('Mudar o nome da estante'), label: t('Nome'), value: libName() });
      if (v !== null) { st.settings.libraryName = v === t('Estante') ? '' : v; await S.saveSettings(); RF.app.refresh(); }
    };
    const segBtn = (val, ic, title) => h('button', { class: 'seg-btn' + (style === val ? ' on' : ''), title, onClick: async () => { st.settings.libraryStyle = val; await S.saveSettings(); RF.app.refresh(); } }, icon(ic, 16));
    return h('div', { class: 'page' },
      pageHead(h('span', { class: 'row gap center' }, libName(), h('button', { class: 'icon-btn', title: t('Mudar o nome da estante'), onClick: rename }, icon('edit', 18))), tn('books', st.books.length) + (st.books.length > 1 ? ' · ' + t('Arrasta os livros para mudar a ordem.') : ''), h('div', { class: 'row gap center wrap' },
        h('label', { class: 'search-box' }, icon('search', 16), h('input', { class: 'search', type: 'search', placeholder: t('Procurar livro ou autor'), value: libQuery, onInput: (e) => { libQuery = e.target.value; paint(); } })),
        h('div', { class: 'seg' }, segBtn('spines', 'columns', t('Lombadas')), segBtn('covers', 'grid', t('Capas'))),
        h('button', { class: 'btn', id: 'collapse-all', title: t('Escolhe que prateleiras queres ver'), onClick: async () => {
          const all = secIds(), allCollapsed = all.every((id) => collapsedMap()[id]);
          st.settings.collapsedShelves = allCollapsed ? {} : Object.fromEntries(all.map((id) => [id, true])); await S.saveSettings(); RF.app.refresh();
        } }, icon(secIds().every((id) => collapsedMap()[id]) ? 'chevronRight' : 'chevronDown', 16), secIds().every((id) => collapsedMap()[id]) ? t('Mostrar todas') : t('Minimizar todas')),
        h('button', { class: 'btn', onClick: () => RF.shelf.openCustomize() }, icon('palette', 16), t('Personalizar')),
        h('button', { class: 'btn', onClick: async () => {
          const name = await UI.promptDialog({ title: t('Nova prateleira'), label: t('Nome da prateleira'), confirmLabel: t('Criar') });
          if (name) { await S.saveShelf({ id: L.uid(), name, createdAt: Date.now() }); await RF.app.checkAchievements(); RF.app.refresh(); }
        } }, icon('layers', 16), t('Nova prateleira')),
        h('button', { class: 'btn primary', onClick: () => RF.dialogs.openBookForm() }, icon('plus', 16), t('Novo livro')))),
      room);
  }

  /* ---------- Livro ---------- */
  async function markFinished(book) {
    book.status = 'finished'; book.finishedAt = Date.now(); book.startedAt = book.startedAt || Date.now();
    if (book.totalPages > 0) book.currentPage = book.totalPages;
    await S.saveBook(book); await RF.app.checkAchievements(); RF.app.refresh();
  }
  async function setStatus(book, status) {
    if (status === 'finished') return markFinished(book);
    book.status = status;
    if (status === 'reading') { book.finishedAt = null; book.startedAt = book.startedAt || Date.now(); }
    if (status === 'wantToRead') book.currentPage = 0;
    await S.saveBook(book); RF.app.refresh();
  }
  async function toggleFlag(book, key) { book[key] = !book[key]; await S.saveBook(book); await RF.app.checkAchievements(); RF.app.refresh(); }

  function bookView(id) {
    const book = S.getBook(id);
    if (!book) { setTimeout(() => RF.app.go('library'), 0); return h('div'); }
    const sessions = L.bookSessions(S.state.sessions, id).sort((a, b) => b.start - a.start);
    const totalSec = sessions.reduce((a, s) => a + s.durationSeconds, 0), totalPages = sessions.reduce((a, s) => a + L.pagesRead(s), 0);
    const pph = totalSec > 0 ? totalPages / (totalSec / 3600) : 0;
    const shelves = S.state.shelves.filter((s) => book.shelfIds.includes(s.id));
    const status = h('div', { class: 'seg' }, ...['wantToRead', 'reading', 'finished'].map((k) => h('button', { class: 'seg-btn' + (book.status === k ? ' on' : ''), onClick: () => setStatus(book, k) }, t(L.STATUS[k].title))));
    const genre = L.GENRES[book.genre];
    return h('div', { class: 'page' },
      h('button', { class: 'btn ghost back', onClick: () => RF.app.go('library') }, icon('back', 18), libName()),
      h('div', { class: 'book-layout' },
        h('div', { class: 'stack' },
          h('div', { class: 'card book-head' }, UI.coverEl(book, 150),
            h('div', { class: 'stack tight grow' },
              h('h1', { class: 'serif' }, book.title), book.author ? h('p', { class: 'muted' }, book.author) : null, status,
              book.status === 'finished' ? UI.stars(book.rating, async (v) => { book.rating = v; await S.saveBook(book); await RF.app.checkAchievements(); RF.app.refresh(); }) : null,
              h('div', { class: 'row gap wrap center' }, book.totalPages > 0 ? h('span', { class: 'muted small' }, t('{n} páginas', { n: book.totalPages })) : null, genre ? h('span', { class: 'chip' }, t(genre[0])) : null,
                book.boughtAt ? h('span', { class: 'chip' }, icon('cart', 12), t('Comprado em {store}', { store: book.boughtAt })) : null),
              h('div', { class: 'row gap wrap' },
                h('button', { class: 'btn' + (book.favorite ? ' on-fav' : ''), onClick: () => toggleFlag(book, 'favorite') }, icon('heart', 16, { fill: book.favorite }), t('Favorito')),
                h('button', { class: 'btn' + (book.recommend ? ' on-rec' : ''), onClick: () => toggleFlag(book, 'recommend') }, icon('gift', 16, { fill: book.recommend }), t('Recomendo'))),
              book.recommend && book.recNote ? h('p', { class: 'muted small' }, '“' + book.recNote + '”') : null,
              h('div', { class: 'row gap wrap' },
                h('button', { class: 'btn primary', onClick: () => RF.sessionUI.openStart(book.id) }, icon('play', 16, { fill: true }), book.status === 'finished' ? t('Ler outra vez') : t('Começar a ler')),
                h('button', { class: 'btn', onClick: () => RF.sessionUI.openManual(book.id) }, icon('edit', 16), t('Registar leitura')),
                book.status !== 'finished' ? h('button', { class: 'btn', onClick: () => markFinished(book) }, icon('check', 16), t('Marcar como lido')) : null,
                h('button', { class: 'btn', onClick: () => RF.dialogs.openBookForm(book.id) }, icon('edit', 16), t('Editar')),
                h('button', { class: 'btn danger-text', onClick: async () => {
                  if (await UI.confirmDialog({ title: t('Apagar «{name}»?', { name: book.title }), message: t('O livro e as suas sessões serão apagados. Esta ação não pode ser desfeita.'), confirmLabel: t('Apagar'), danger: true })) { await S.deleteBook(book.id); RF.app.go('library'); }
                } }, icon('trash', 16), t('Apagar'))))),
          book.totalPages > 0 && book.status !== 'wantToRead' ? h('div', { class: 'card' },
            h('div', { class: 'row between' }, h('h3', null, t('Progresso')), h('strong', { class: 'accent' }, Math.round(L.bookProgress(book) * 100) + '%')), UI.progressBar(L.bookProgress(book)),
            h('p', { class: 'muted small' }, t('Página {a} de {b}', { a: book.currentPage, b: book.totalPages }) + (book.startedAt ? ' · ' + t('começaste a {d}', { d: L.shortDate(book.startedAt) }) : '') + (book.finishedAt ? ', ' + t('terminaste a {d}', { d: L.shortDate(book.finishedAt) }) : ''))) : null,
          h('div', { class: 'tiles' }, tile('clock', t('Tempo de leitura'), L.duration(totalSec)), tile('list', t('Sessões'), String(sessions.length)), tile('file', t('Páginas lidas'), String(totalPages)), tile('activity', t('Ritmo médio'), L.pace(pph))),
          h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h3', null, t('Prateleiras')), h('button', { class: 'btn small-btn', onClick: () => RF.dialogs.openShelvesDialog(book.id) }, icon('layers', 14), t('Gerir'))),
            shelves.length ? h('div', { class: 'row gap wrap' }, ...shelves.map((s) => h('span', { class: 'chip' }, s.name))) : h('p', { class: 'muted small' }, t('Este livro ainda não está em nenhuma prateleira personalizada.'))),
          h('div', { class: 'card row gap center' }, UI.spineEl(book, { w: 40, h: 150 }),
            h('div', { class: 'stack tight' }, h('h3', null, t('Lombada na estante')),
              UI.photoPicker(async (blob) => { await S.removeImage(book.spineId); book.spineId = await S.addImage(blob); await S.saveBook(book); await RF.app.checkAchievements(); RF.app.refresh(); }, { crop: true, title: t('Enquadrar lombada'), aspect: 0.2, outW: 280 }),
              book.spineId ? h('button', { class: 'btn ghost danger-text', onClick: async () => { await S.removeImage(book.spineId); book.spineId = null; await S.saveBook(book); RF.app.refresh(); } }, icon('trash', 14), t('Remover foto')) : null))),
        h('div', { class: 'stack' }, h('h2', { class: 'serif section-title' }, t('Sessões')),
          sessions.length ? sessions.map((s) => sessionCard(s, false)) : emptyCard('clock', t('Ainda não há sessões para este livro.')))));
  }

  /* ---------- Estatísticas ---------- */
  function stats() {
    const st = S.state, start = L.rangeStart(statsRange, st.sessions);
    const tt = L.totals(st.sessions.filter((s) => s.start >= start));
    const bonus = L.bonusPages(st.books, st.sessions);
    const finished = st.books.filter((b) => b.status === 'finished' && b.finishedAt && b.finishedAt >= start).length;
    const allT = L.totals(st.sessions), streaks = L.computeStreaks(L.activeDays(st.sessions));
    const longest = st.sessions.reduce((m, s) => Math.max(m, s.durationSeconds), 0);
    const pace = allT.seconds > 0 ? allT.pages / (allT.seconds / 3600) : 0;
    const buckets = L.buckets(st.sessions, statsRange, Date.now(), bonus);
    const row = (a, b) => h('div', { class: 'row between' }, h('span', { class: 'muted' }, a), h('strong', null, b));
    return h('div', { class: 'page' },
      pageHead(t('Estatísticas'), null, seg([['week', t('Semana')], ['month', t('Mês')], ['year', t('Ano')], ['all', t('Total')]], statsRange, (k) => { statsRange = k; })),
      h('div', { class: 'tiles four' }, tile('clock', t('Tempo de leitura'), L.duration(tt.seconds)), tile('file', t('Páginas'), String(tt.pages + L.sumBonus(bonus, start))), tile('list', t('Sessões'), String(tt.sessions)), tile('check', t('Livros terminados'), String(finished))),
      h('div', { class: 'card' }, h('div', { class: 'row between center' }, h('h3', null, statsMetric === 'time' ? t('Minutos lidos') : t('Páginas lidas')), seg([['time', t('Tempo')], ['pages', t('Páginas')]], statsMetric, (k) => { statsMetric = k; })),
        UI.barChart(buckets, statsMetric, statsRange), buckets.some((b) => b.minutes > 0 || b.pages > 0) ? null : h('p', { class: 'muted center-text' }, t('Sem leituras neste período'))),
      h('div', { class: 'two-col' },
        h('div', { class: 'card row gap' },
          h('div', { class: 'grow' }, h('div', { class: 'streak on small' }, icon('flame', 16, { fill: true }), t('Sequência atual')), h('div', { class: 'tile-val' }, tn('days', streaks.current))),
          h('div', { class: 'grow' }, h('div', { class: 'accent small row gap center' }, icon('trophy', 16), t('Melhor sequência')), h('div', { class: 'tile-val' }, tn('days', streaks.best)))),
        h('div', { class: 'card stack tight' }, row(t('Sessão mais longa'), L.duration(longest)), row(t('Ritmo médio'), L.pace(pace)), row(t('Tempo total'), L.duration(allT.seconds)), row(t('Livros lidos'), String(st.books.filter((b) => b.status === 'finished').length)))),
      h('div', { class: 'card' }, h('h3', null, t('Dias de leitura')), UI.heatmap(L.minutesByDay(st.sessions)), h('p', { class: 'muted small' }, t('Últimas 22 semanas. Quanto mais forte a cor, mais tempo leste.'))));
  }

  /* ---------- Conquistas ---------- */
  function achievements() {
    const st = S.state, snap = L.snapshot(st.books, st.sessions, st.shelves, st.settings);
    const total = L.ACHIEVEMENTS.length, count = st.unlocked.size;
    function detail(a) {
      const cat = L.catById[a.category], at = st.unlocked.get(a.id), value = cat.value(snap);
      UI.openModal((api) => h('div', { class: 'dialog center-text' }, UI.modalHeader(t(cat.title), api),
        h('div', { class: 'row center-x' }, UI.medal(a, !!at, 96)), h('h2', { class: 'serif' }, L.achTitle(a)),
        h('p', { class: 'muted' }, `${L.tierName(a.tier)} · ${t(cat.title)}`), h('p', null, L.achDetail(a)),
        at ? h('p', { class: 'accent strong' }, t('Desbloqueada a {d}', { d: L.longDate(at) })) : h('div', null, UI.progressBar(value / a.target, L.tierColor(a.tier)), h('p', { class: 'muted small' }, L.progressText(cat, value, a.target)))));
    }
    const cats = L.CATEGORIES.filter((c) => {
      const defs = L.ACHIEVEMENTS.filter((a) => a.category === c.id), n = defs.filter((a) => st.unlocked.has(a.id)).length;
      return achFilter === 'all' || (achFilter === 'unlocked' ? n > 0 : n < defs.length);
    });
    return h('div', { class: 'page' },
      pageHead(t('Conquistas'), null, seg([['all', t('Todas')], ['unlocked', t('Com medalhas')], ['locked', t('Por desbloquear')]], achFilter, (k) => { achFilter = k; })),
      h('div', { class: 'card row gap center' }, UI.ring(count / total, 96, icon('trophy', 26)), h('div', null, h('div', { class: 'tile-val' }, t('{a} de {b}', { a: count, b: total })), h('div', { class: 'muted' }, t('conquistas desbloqueadas')))),
      h('div', { class: 'ach-grid' }, ...cats.map((cat) => {
        const defs = L.ACHIEVEMENTS.filter((a) => a.category === cat.id), next = defs.find((a) => !st.unlocked.has(a.id)), value = cat.value(snap);
        return h('div', { class: 'card' },
          h('div', { class: 'row gap center' }, icon(cat.icon, 18, { cls: 'accent' }), h('h3', { class: 'serif grow' }, t(cat.title)), h('span', { class: 'muted small' }, `${defs.filter((a) => st.unlocked.has(a.id)).length}/${defs.length}`)),
          h('div', { class: 'medals' }, ...defs.map((a) => h('button', { class: 'medal-btn', title: medalTip(a), onClick: () => detail(a) }, UI.medal(a, st.unlocked.has(a.id), 58), h('span', { class: 'medal-name' }, L.tierName(a.tier))))),
          next ? h('div', { class: 'stack tight ach-foot' }, h('div', { class: 'row between small' }, h('strong', null, t('Próxima: {name}', { name: L.achTitle(next) })), h('span', { class: 'muted' }, L.progressText(cat, value, next.target))), UI.progressBar(value / next.target, L.tierColor(next.tier)))
            : h('p', { class: 'accent strong small ach-foot' }, t('Categoria completa')));
      })));
  }

  /* ---------- Recomendados ---------- */
  /** Adiciona a «Quero ler». Se faltar algo obrigatório (ex.: páginas), abre o formulário já preenchido. A capa do amigo vai junto. */
  async function addToWishlist(it) {
    const cover = it.coverData ? S.dataUrlToBlob(it.coverData) : null;
    const base = { title: it.title, author: it.author || '', totalPages: it.pages || 0, status: 'wantToRead', genre: it.genre || '', color: (L.GENRES[it.genre] || [])[1] || L.SPINE_PALETTE[0] };
    if (base.author && base.totalPages > 0) {
      const b = S.newBook(base);
      if (cover) b.coverId = await S.addImage(cover);
      await S.saveBook(b); await RF.app.checkAchievements(); RF.app.refresh();
    } else RF.dialogs.openBookForm(null, { ...base, ...(cover ? { coverBlob: cover } : {}) });
  }
  /** Abre a ficha do livro (capa, autor, avaliação e «Introdução Geral»). Se for de um amigo, descarrega primeiro a capa. */
  async function showBook(it, handle) {
    let item = it;
    if (handle) {
      const keys = [it.ck && !it.coverData ? it.ck : null, it.rk || null].filter(Boolean);
      if (keys.length) { const got = await RF.remote.loadKeys(handle, keys); item = { ...it, coverData: it.coverData || (it.ck && got[it.ck]) || null, review: (it.rk && got[it.rk]) || it.review }; }
    }
    UI.openBookInfo(item, { action: handle ? (api) => (haveBook(item.title, item.author) ? h('span', { class: 'chip' }, icon('check', 12), t('Já está na tua estante')) : h('button', { class: 'btn', onClick: () => { api.close(); addToWishlist(item); } }, icon('plus', 14), t('Quero ler'))) : null });
  }
  const haveBook = (title, author) => S.state.books.some((b) => b.title.toLowerCase() === String(title || '').toLowerCase() && (!author || b.author.toLowerCase() === String(author).toLowerCase()));
  const TAGS = { top: 'Mais vendido', hot: 'Em alta', new: 'Novidade' };

  function recCard(it, extra) {
    const fake = { id: it.title + it.author, title: it.title, color: (L.GENRES[it.genre] || [])[1] || '#2F4858', coverId: null, coverData: it.coverData || null };
    const have = haveBook(it.title, it.author);
    const cv = UI.coverEl(fake, 62);
    if (it.onOpen) { cv.classList.add('link'); cv.title = t('Ver detalhes'); cv.addEventListener('click', it.onOpen); }
    return h('div', { class: 'card rec-card' }, h('div', { class: 'row gap' }, cv,
      h('div', { class: 'grow stack tight' }, h('div', { class: 'strong serif' }, it.title), h('div', { class: 'muted small' }, it.author),
        h('div', { class: 'row gap wrap center' }, it.tag ? h('span', { class: 'chip hot-chip' }, t(TAGS[it.tag])) : null, it.lang ? h('span', { class: 'chip' }, it.lang === 'pt' ? t('Português') : t('Inglês')) : null,
          it.genre ? h('span', { class: 'chip' }, t((L.GENRES[it.genre] || [''])[0])) : null, it.pages ? h('span', { class: 'muted tiny' }, t('~{n} págs', { n: it.pages })) : null), extra || null)),
      h('div', { class: 'row between center' }, have ? h('span', { class: 'muted small row gap center' }, icon('check', 14), t('Já está na tua biblioteca')) : h('button', { class: 'btn small-btn', onClick: () => addToWishlist(it) }, icon('plus', 14), t('Adicionar a «Quero ler»')),
        it.tag ? h('a', { class: 'link-btn', href: RF.catalog.wookSearchUrl(it), target: '_blank', rel: 'noopener' }, icon('send', 12), t('Ver na Wook')) : null));
  }

  function recommended() {
    const st = S.state;
    let body;
    if (recTab === 'foryou') {
      const trend = RF.catalog.trending(st.books, recLang), shown = recMore ? trend : trend.slice(0, 8);
      const when = new Date(2026, 9, 1).toLocaleDateString(RF.i18n.locale(), { month: 'long', year: 'numeric' });
      const list = RF.catalog.suggestions(st.books, recGenre).slice(0, 18);
      const liked = Object.keys(L.GENRES).filter((g) => st.books.some((b) => b.genre === g && (b.status === 'finished' || b.favorite)));
      body = h('div', { class: 'stack' },
        h('div', { class: 'card stack' }, h('div', { class: 'row between center wrap' }, h('h3', { class: 'row gap center' }, icon('activity', 16), t('Em alta (referência Wook)')),
          h('div', { class: 'row gap wrap' }, ...[['', t('Todos')], ['pt', t('Português')], ['en', t('Inglês')]].map(([k, label]) => h('button', { class: 'chip-btn' + (recLang === k ? ' on' : ''), onClick: () => { recLang = k; RF.app.refresh(); } }, label)))),
          h('p', { class: 'muted small' }, t('Seleção baseada nos mais vendidos e destaques da Wook, segundo a imprensa. Atualizada em {d}.', { d: when })),
          shown.length ? h('div', { class: 'rec-grid' }, ...shown.map((c) => recCard(c))) : emptyCard('gift', t('Já tens todas as sugestões deste género')),
          trend.length > 8 ? h('div', { class: 'row center-x' }, h('button', { class: 'btn small-btn', onClick: () => { recMore = !recMore; RF.app.refresh(); } }, recMore ? t('Mostrar menos') : t('Mostrar mais'))) : null),
        h('h3', { class: 'serif section-title' }, t('Pela tua leitura')),
        h('p', { class: 'muted' }, liked.length ? t('Sugestões com base nos géneros que mais lês.') : t('Marca o género dos teus livros para receberes sugestões à tua medida.')),
        h('div', { class: 'row gap wrap' }, h('button', { class: 'chip-btn' + (recGenre ? '' : ' on'), onClick: () => { recGenre = ''; RF.app.refresh(); } }, t('Todos')),
          ...Object.entries(L.GENRES).filter(([k]) => k !== 'other').map(([k, v]) => h('button', { class: 'chip-btn' + (recGenre === k ? ' on' : ''), onClick: () => { recGenre = k; RF.app.refresh(); } }, t(v[0])))),
        list.length ? h('div', { class: 'rec-grid' }, ...list.map((c) => recCard(c, c.reason ? h('div', { class: 'accent tiny' }, t('Porque lês {genre}', { genre: t(L.GENRES[c.reason][0]).toLowerCase() })) : null)))
          : emptyCard('gift', t('Já tens todas as sugestões deste género'), t('Experimenta outro género.')));
    } else if (recTab === 'friends') {
      const items = RF.remote.signedIn() ? RF.remote.recommendations() : [];
      body = items.length ? h('div', { class: 'rec-grid' }, ...items.map((r) => recCard({ title: r.title, author: r.author, coverData: r.coverData, onOpen: () => showBook({ title: r.title, author: r.author, note: r.note, review: r.review, rating: r.rating, ck: r.ck, pages: r.pages, color: SOC.hue(r.title), coverData: r.coverData }, r.u.id) },
        h('div', { class: 'stack tight rec-extra' },
          h('div', { class: 'row gap center small link', onClick: () => RF.app.go('friend:' + r.u.id) }, UI.avatar(22, { name: r.u.name, color: r.u.color, photo: r.u.avatar }), h('span', null, t('{name} recomenda', { name: r.u.name })), r.rating > 0 ? UI.starsStatic(r.rating, 13) : null),
          h('div', { class: 'rec-note' }, r.note ? '“' + r.note + '”' : (r.review || '—'))))))
        : emptyCard('users', t('Ainda não há recomendações de amigos'), t('Segue amigos na página Amigos e as recomendações deles aparecem aqui.'), h('button', { class: 'btn primary', onClick: () => RF.app.go('friends') }, icon('users', 16), t('Ir para Amigos')));
    } else {
      const mine = st.books.filter((b) => b.recommend);
      body = mine.length ? h('div', { class: 'rec-grid' }, ...mine.map((b) => h('div', { class: 'card rec-card' }, h('div', { class: 'row gap link', onClick: () => RF.app.go('book:' + b.id) }, UI.coverEl(b, 62),
        h('div', { class: 'grow stack tight' }, h('div', { class: 'strong serif' }, b.title), h('div', { class: 'muted small' }, b.author), b.recNote ? h('div', { class: 'small' }, '“' + b.recNote + '”') : h('div', { class: 'muted small' }, t('Sem nota'))),
        h('button', { class: 'icon-btn', title: t('Deixar de recomendar'), onClick: (e) => { e.stopPropagation(); toggleFlag(b, 'recommend'); } }, icon('x', 16))))))
        : emptyCard('gift', t('Ainda não recomendaste nenhum livro'), t('Abre um livro e carrega em «Recomendo» para ele aparecer aqui e no teu perfil.'));
    }
    return h('div', { class: 'page' }, pageHead(t('Recomendados'), t('Descobre o que ler a seguir.'), seg([['foryou', t('Para ti')], ['friends', t('Dos amigos')], ['mine', t('As minhas recomendações')]], recTab, (k) => { recTab = k; })), body);
  }

  /* ---------- Amigos ---------- */
  const openFriend = (id) => RF.app.go('friend:' + id);
  const personRow = (u, actions) => h('div', { class: 'person' }, h('div', { class: 'row gap center grow link', onClick: () => openFriend(u.id) }, UI.avatar(42, { name: u.name, color: u.color, photo: u.avatar }),
    h('div', null, h('div', { class: 'strong' }, u.name), h('div', { class: 'muted small' }, u.id))), h('div', { class: 'row gap' }, ...actions));
  /** Executa uma ação do servidor e mostra o erro, se houver. */
  async function act(fn) {
    try { await fn(); } catch (e) { UI.toastAchievements([{ type: 'info', name: RF.remote.explain(e) }]); }
    RF.app.refresh();
  }
  let authMode = 'signin', authMsg = '', authBusy = false;

  function authPage() {
    const R = RF.remote, st = S.state.settings;
    const idIn = h('input', { type: 'text', placeholder: authMode === 'signin' ? t('nome#123456') : t('Nome de utilizador (3 a 16 letras ou números)'), autocomplete: 'username' });
    const nameIn = h('input', { type: 'text', value: st.name || '', placeholder: t('Como te chamas?') });
    const inviteIn = h('input', { type: 'text', placeholder: t('Código de convite (se existir)') });
    const pw = h('input', { type: 'password', placeholder: t('Palavra-passe (mínimo 8 caracteres)'), autocomplete: authMode === 'signin' ? 'current-password' : 'new-password' });
    const pw2 = h('input', { type: 'password', placeholder: t('Repete a palavra-passe'), autocomplete: 'new-password' });
    const msg = h('div', { class: 'err-note' }, authMsg);
    const submit = h('button', { class: 'btn primary', disabled: authBusy, onClick: async () => {
      if (authMode === 'signup' && pw.value !== pw2.value) { authMsg = t('As palavras-passe não coincidem.'); msg.textContent = authMsg; return; }
      authBusy = true; authMsg = ''; submit.disabled = true; msg.textContent = '';
      try {
        const u = authMode === 'signin' ? await R.signIn(idIn.value, pw.value) : await R.signUp(idIn.value, pw.value, nameIn.value.trim(), inviteIn.value);
        if (authMode === 'signup') { if (!st.name && nameIn.value.trim()) { st.name = nameIn.value.trim(); await S.saveSettings(); } UI.toastAchievements([{ type: 'info', name: t('Conta criada! O teu ID é {id}', { id: u.handle }) }]); }
      } catch (e) { authMsg = R.explain(e); }
      authBusy = false; RF.app.refresh();
    } }, icon(authMode === 'signin' ? 'user' : 'userPlus', 16), authMode === 'signin' ? t('Entrar') : t('Criar conta'));
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter' && authMode === 'signin') submit.click(); });
    return h('div', { class: 'page narrow' }, pageHead(t('Amigos'), t('Segue leitores e partilha só o que quiseres.')),
      h('div', { class: 'card stack' }, seg([['signin', t('Entrar')], ['signup', t('Criar conta')]], authMode, (k) => { authMode = k; authMsg = ''; }),
        h('label', { class: 'field' }, h('span', null, authMode === 'signin' ? t('O teu ID') : t('Nome de utilizador')), idIn),
        authMode === 'signup' ? h('label', { class: 'field' }, h('span', null, t('Nome a mostrar')), nameIn) : null,
        h('label', { class: 'field' }, h('span', null, t('Palavra-passe')), pw),
        authMode === 'signup' ? h('label', { class: 'field' }, h('span', null, t('Repete a palavra-passe')), pw2) : null,
        authMode === 'signup' ? h('label', { class: 'field' }, h('span', null, t('Código de convite')), inviteIn) : null,
        msg, h('div', { class: 'row end' }, submit),
        h('p', { class: 'muted small' }, authMode === 'signup' ? t('Recebes um ID único (nome#123456). Não pedimos e-mail: guarda bem a palavra-passe, porque não é possível recuperá-la.') : t('Usa o ID que recebeste ao criar a conta, por exemplo nome#123456.'))),
      h('div', { class: 'card flat stack tight' }, h('div', { class: 'row between center wrap' }, h('div', { class: 'strong' }, t('Ligação ao servidor')),
        h('button', { class: 'btn small-btn', onClick: async (e) => { const out = h('span', { class: 'small' }, t('A testar…')); e.target.after(out); const d = await R.diagnose();
          const M = { not_configured: 'A ligação online ainda não está configurada.', signup_disabled: 'Os registos de novas contas estão desativados no Supabase.', confirm_email: 'A confirmação por e-mail está ligada no Supabase. Desliga «Confirm email» (ver o guia).', network: 'Não foi possível ligar. Verifica a internet.', bad_key: 'A chave ou o URL em config.js não são válidos.', unknown: 'Algo correu mal. Tenta outra vez.' };
          out.textContent = d.ok ? t('Ligação ao servidor OK.') : t(M[d.problem]); out.className = 'small ' + (d.ok ? 'accent strong' : 'err-note'); } }, icon('activity', 14), t('Testar ligação'))),
        h('p', { class: 'muted small' }, t('Confirma que o URL e a chave de config.js estão certos e que o servidor aceita contas novas.'))),
      h('div', { class: 'card flat stack tight' }, h('div', { class: 'strong' }, t('O que é partilhado?')),
        h('p', { class: 'muted small' }, t('Só o que tu ligares em Privacidade, e só com quem aceitares. As fotos dos teus livros e as tuas notas ficam sempre neste computador.'))));
  }

  function friends() {
    const R = RF.remote;
    if (!R.configured()) return h('div', { class: 'page narrow' }, pageHead(t('Amigos'), null), emptyCard('lock', t('A ligação online ainda não está configurada.'), t('Segue o guia docs\\PASSO-A-PASSO.md para ligar o ReadFlow ao teu servidor.')));
    if (!R.signedIn()) return authPage();
    const st = S.state.settings, me = R.state.user, cache = R.cache;
    const input = h('input', { type: 'text', placeholder: t('nome#123456'), onKeydown: (e) => { if (e.key === 'Enter') add(); } });
    const msg = h('div', { class: 'muted small' });
    async function add() {
      msg.textContent = '';
      try { await R.follow(input.value); input.value = ''; msg.textContent = t('Pedido enviado. A pessoa tem de o aceitar.'); RF.app.refresh(); }
      catch (e) { msg.textContent = R.explain(e); }
    }
    const incoming = cache.followers.filter((f) => f.status === 'pending');
    const followers = cache.followers.filter((f) => f.status === 'accepted');
    const following = cache.following;

    let tabBody;
    if (friendsTab === 'feed') {
      const posts = friendPosts();
      tabBody = posts.length ? h('div', { class: 'stack' }, ...posts.slice(0, 30).map(({ u, p }) => friendPostCard(u, p)))
        : emptyCard('activity', t('Sem atividade para mostrar'), t('Quando seguires amigos, as leituras deles aparecem aqui.'));
    } else if (friendsTab === 'followers') {
      tabBody = followers.length ? h('div', { class: 'card stack' }, ...followers.map((u) => personRow(u, [h('button', { class: 'btn small-btn', onClick: () => act(() => R.removeFollower(u.id)) }, t('Remover'))])))
        : emptyCard('users', t('Ainda ninguém te segue'), t('Partilha o teu ID para as pessoas poderem pedir para te seguir.'));
    } else if (friendsTab === 'following') {
      tabBody = following.length ? h('div', { class: 'card stack' }, ...following.map((u) => personRow(u, [u.status === 'pending' ? h('span', { class: 'chip' }, t('Pedido enviado')) : null,
        h('button', { class: 'btn small-btn', onClick: () => act(() => R.unfollow(u.id)) }, u.status === 'pending' ? t('Cancelar') : t('Deixar de seguir'))])))
        : emptyCard('userPlus', t('Ainda não segues ninguém'), t('Escreve o ID de uma pessoa acima para pedir para a seguir.'));
    } else {
      tabBody = h('div', { class: 'card stack' }, h('h3', null, t('O que os teus seguidores aprovados podem ver')),
        h('p', { class: 'muted small' }, t('Só as pessoas cujo pedido aceitaste veem o teu perfil. Escolhe o que mostras.')),
        ...SOC.PRIVACY_KEYS.map(([k, label]) => h('label', { class: 'switch-row' }, h('span', null, t(label)), h('input', { type: 'checkbox', class: 'switch', checked: !!st.privacy[k], onChange: async (e) => { st.privacy[k] = e.target.checked; await S.saveSettings(); R.schedulePush(400); } }))),
        h('p', { class: 'muted small' }, t('Só enviamos para o servidor o que estiver ligado. Ao desligar uma secção, ela é apagada do servidor.')),
        h('p', { class: 'muted small' }, t('As notas e fotos das leituras só aparecem aos seguidores se «Atividade de leitura» também estiver ligada.')),
        reminderBox(st),
        h('div', { class: 'row end' }, h('button', { class: 'btn', onClick: () => openMyPreview() }, icon('eye', 16), t('Ver como um seguidor'))));
    }
    const status = R.state.offline ? t('Sem ligação. Os dados são enviados quando voltar a internet.') : R.state.lastSync ? t('Sincronizado {ago}', { ago: agoFromMs(R.state.lastSync) }) : t('A sincronizar…');
    return h('div', { class: 'page' }, pageHead(t('Amigos'), t('Segue leitores e partilha só o que quiseres.')),
      h('div', { class: 'two-col' },
        h('div', { class: 'card stack' }, h('h3', null, t('O teu ID')),
          h('div', { class: 'id-box' }, h('span', { class: 'serif big' }, me.handle), h('button', { class: 'icon-btn', title: t('Copiar'), onClick: () => copyText(me.handle) }, icon('copy', 16))),
          h('p', { class: 'muted small' }, t('Outras pessoas encontram-te por este ID. Os 6 números são únicos.')),
          h('div', { class: 'row between center wrap' }, h('span', { class: 'muted small' }, status), h('button', { class: 'btn small-btn', onClick: () => act(() => R.pull(true)) }, icon('rotate', 14), t('Sincronizar agora')))),
        h('div', { class: 'card stack' }, h('h3', null, t('Seguir alguém')), h('div', { class: 'row gap' }, input, h('button', { class: 'btn primary', onClick: add }, icon('send', 16), t('Pedir'))), msg, h('p', { class: 'muted small' }, t('A pessoa tem de aceitar o pedido antes de veres o perfil dela.')))),
      incoming.length ? h('div', { class: 'card stack' }, h('h3', null, t('Pedidos para te seguirem')), ...incoming.map((u) => personRow(u, [h('button', { class: 'btn primary small-btn', onClick: () => act(() => R.respond(u.id, true)) }, t('Aceitar')), h('button', { class: 'btn small-btn', onClick: () => act(() => R.respond(u.id, false)) }, t('Recusar'))]))) : null,
      seg([['feed', t('Atividade')], ['followers', t('Seguidores')], ['following', t('A seguir')], ['privacy', t('Privacidade')]], friendsTab, (k) => { friendsTab = k; }), tabBody,
      serverCard(),
      h('div', { class: 'card flat stack tight' }, h('div', { class: 'strong' }, t('Conta online')),
        h('div', { class: 'row gap wrap' }, h('button', { class: 'btn', onClick: () => act(() => R.signOut()) }, t('Terminar sessão')),
          h('button', { class: 'btn danger-text', onClick: async () => { if (await UI.confirmDialog({ title: t('Apagar a conta online?'), message: t('O teu perfil, pedidos e dados partilhados são apagados do servidor. Os teus livros neste computador não são afetados.'), confirmLabel: t('Apagar conta'), danger: true })) act(() => R.deleteAccount()); } }, icon('trash', 16), t('Apagar conta online')))));
  }

  /* ---------- Perfil público (de um amigo ou o meu em pré-visualização) ---------- */
  const KIND_TITLES = { reading: 'A ler agora', favorites: 'Favoritos', finished: 'Livros lidos', recs: 'Recomendações', wantToRead: 'Quero ler', activity: 'Atividade' };
  /** Botão «+» (adicionar a «Quero ler») ou «✓» (já tens) por cima da capa. */
  const quickAdd = (it, ctx) => (ctx && ctx.canAdd
    ? (haveBook(it.title, it.author) ? h('span', { class: 'add-badge have', title: t('Já está na tua estante') }, icon('check', 11))
      : h('button', { class: 'add-badge', title: t('Adicionar a «Quero ler»'), onClick: (e) => { e.stopPropagation(); addToWishlist(it); } }, icon('plus', 12)))
    : null);
  const thumb = (it, withNote, ctx) => h('div', { class: 'thumb link', title: it.title + (it.author ? ' — ' + it.author : ''), onClick: () => ctx && ctx.onBook && ctx.onBook(it) }, h('div', { class: 'thumb-cover' }, UI.coverEl(it, 76), quickAdd(it, ctx)), h('span', { class: 'small strong clip2' }, it.title),
    it.rating > 0 ? UI.starsStatic(it.rating, 12) : null,
    (withNote && it.note) ? h('span', { class: 'muted tiny clip2' }, '“' + it.note + '”') : (it.review ? h('span', { class: 'muted tiny clip2' }, it.review) : null));
  const activityLine = (a, owner) => h('div', { class: 'card flat stack tight session-card has-cover' }, actCover(a, owner ? { handle: owner.handle } : null), h('div', { class: 'row between center act-head' }, h('span', { class: 'strong serif clip' }, a.book || t('Livro removido')), h('span', { class: 'muted small' }, agoFromMs(a.when))),
    doneBadge(a.done), unlockChips(a.unlocked), h('div', { class: 'metrics' }, metric(t('Tempo'), L.duration(a.minutes * 60)), metric(t('Páginas'), String(a.pages)), metric(t('Ritmo'), L.pace(a.minutes > 0 ? a.pages / (a.minutes / 60) : 0))), ...actExtras(a),
    owner ? activityActions(owner.uid, a.when, { handle: owner.handle, book: a.book }) : null);

  function publicView(p, ctx) {
    const sec = p.sections;
    const bookSection = (key, ic) => {
      const items = sec[key], title = t(KIND_TITLES[key]);
      if (items === undefined) return lockedCard(title, ic);
      return h('div', { class: 'card stack' }, h('div', { class: 'row between center' }, h('h3', { class: 'row gap center' }, icon(ic, 16), title, h('span', { class: 'count' }, String(items.length))),
        items.length > MAX_SHOWN ? h('button', { class: 'btn small-btn', onClick: () => ctx.onMore(key) }, t('Ver mais')) : null),
        items.length ? h('div', { class: 'thumb-row' }, ...items.slice(0, MAX_SHOWN).map((it) => thumb(it, key === 'recs', { ...ctx, canAdd: p.canAdd }))) : h('span', { class: 'muted small' }, '—'));
    };
    const st = sec.stats;
    return h('div', { class: 'stack' },
      h('div', { class: 'card row gap center' }, UI.avatar(84, { name: p.name, color: p.color, photo: p.photo }), h('div', { class: 'stack tight grow' }, h('h1', { class: 'serif' }, p.name), h('div', { class: 'muted' }, p.id),
        sec.bio !== undefined ? h('p', null, sec.bio ? sec.bio : h('span', { class: 'muted' }, t('Sem descrição'))) : h('p', { class: 'muted small row gap center' }, icon('lock', 14), t('Descrição privada')))),
      h('div', { class: 'card' }, UI.levelBadge(p.xp || 0)),
      st !== undefined ? h('div', { class: 'tiles three' }, tile('clock', t('Horas lidas'), String(st.hours)), tile('file', t('Páginas'), String(st.pages)), tile('check', t('Livros terminados'), String(st.books)),
        tile('list', t('Sessões'), String(st.sessions || 0)), tile('flame', t('Sequência atual'), tn('days', st.streak || 0)), tile('activity', t('Ritmo médio'), L.pace(st.pace || 0))) : lockedCard(t('Estatísticas'), 'chart'),
      bookSection('reading', 'book'), bookSection('favorites', 'heart'), bookSection('finished', 'check'), bookSection('recs', 'gift'), bookSection('wantToRead', 'bookmark'),
      sec.activity === undefined ? lockedCard(t('Atividade'), 'activity') : h('div', { class: 'card stack' }, h('div', { class: 'row between center' }, h('h3', { class: 'row gap center' }, icon('activity', 16), t('Atividade'), h('span', { class: 'count' }, String(sec.activity.length))),
        sec.activity.length > 3 ? h('button', { class: 'btn small-btn', onClick: () => ctx.onMore('activity') }, t('Ver mais')) : null),
        sec.activity.length ? h('div', { class: 'stack' }, ...sec.activity.slice(0, 3).map((a) => activityLine(a, p.owner))) : h('span', { class: 'muted small' }, '—')),
      sec.achievements === undefined ? lockedCard(t('Conquistas'), 'trophy') : h('div', { class: 'card stack' }, h('h3', { class: 'row gap center' }, icon('trophy', 16), t('Conquistas'), h('span', { class: 'count' }, String(sec.achievements.length))),
        sec.achievements.length ? h('div', { class: 'medals' }, ...sec.achievements.map((id) => L.achById[id]).filter(Boolean).map((a) => h('div', { class: 'medal-btn', title: medalTip(a) }, UI.medal(a, true, 52), h('span', { class: 'medal-name' }, L.achTitle(a))))) : h('span', { class: 'muted small' }, '—')),
      sec.trophies === undefined ? lockedCard(t('Troféus dos desafios'), 'cup') : h('div', { class: 'card stack' }, h('h3', { class: 'row gap center' }, icon('cup', 16), t('Troféus dos desafios'), h('span', { class: 'count' }, String(sec.trophies.length))),
        sec.trophies.length ? h('div', { class: 'trophy-grid' }, ...sec.trophies.map((x) => ({ ...x, ch: RF.challenges.describe(x.k) })).filter((x) => x.ch).slice(0, 24).map((x) => trophyTile(x.ch, x.at))) : h('span', { class: 'muted small' }, '—')));
  }

  /** Lista completa (miniaturas de todos os livros ou todas as atividades). */
  function listView(p, kind, onBack, onBook) {
    const items = p.sections[kind] || [];
    return h('div', { class: 'stack' }, h('button', { class: 'btn ghost back', onClick: onBack }, icon('back', 18), t('Voltar')),
      h('div', { class: 'row gap center' }, UI.avatar(40, { name: p.name, color: p.color, photo: p.photo }), h('div', null, h('h2', { class: 'serif' }, t(KIND_TITLES[kind])), h('div', { class: 'muted small' }, `${p.name} · ${items.length}`))),
      kind === 'activity' ? h('div', { class: 'stack' }, ...items.map((a) => activityLine(a, p.owner)))
        : h('div', { class: 'full-list' }, ...items.map((it) => h('div', { class: 'full-item link', title: it.title, onClick: () => onBook && onBook(it) }, UI.coverEl(it, 96), h('div', { class: 'strong small clip2' }, it.title), h('div', { class: 'muted tiny clip' }, it.author),
          it.rating > 0 ? UI.starsStatic(it.rating, 12) : null, kind === 'recs' && it.note ? h('div', { class: 'muted tiny clip2' }, '“' + it.note + '”') : null, it.review ? h('div', { class: 'muted tiny clip3' }, it.review) : null,
          p.canAdd ? (haveBook(it.title, it.author) ? h('span', { class: 'muted tiny' }, t('Já está na tua biblioteca')) : h('button', { class: 'btn small-btn', onClick: (e) => { e.stopPropagation(); addToWishlist(it); } }, icon('plus', 12), t('Quero ler'))) : null))));
  }

  const remotePublic = (f) => ({ name: f.name, id: f.id, color: f.color, photo: f.avatar, xp: f.xp || 0, owner: { uid: f.uid, handle: f.id }, sections: RF.remote.sectionsOf(f.id) || {}, canAdd: true });
  function openMyPreview() {
    const mine = SOC.myPublicProfile(S);
    mine.photo = S.imgUrl(mine.photoId);
    UI.openModal((api) => {
      const body = h('div', { class: 'stack' });
      const show = (kind) => body.replaceChildren(kind ? listView(mine, kind, () => show(null), (it) => showBook(it, null)) : publicView(mine, { onMore: show, onBook: (it) => showBook(it, null) }));
      show(null);
      return h('div', { class: 'dialog wide' }, UI.modalHeader(t('Assim te veem os teus seguidores'), api), body, h('div', { class: 'row end' }, h('button', { class: 'btn primary', onClick: () => api.close() }, t('Fechar'))));
    }, { wide: true });
  }

  /** Perfil de uma pessoa. Sem aprovação só se vê o cartão e a opção de seguir. */
  function friendView(id) {
    const R = RF.remote, person = R.person(id);
    if (!R.signedIn() || !person) { setTimeout(() => RF.app.go('friends'), 0); return h('div'); }
    const rel = R.relation(id), back = h('button', { class: 'btn ghost back', onClick: () => RF.app.go('friends') }, icon('back', 18), t('Amigos'));
    if (rel.iFollow !== 'accepted') {
      const pending = rel.iFollow === 'pending';
      return h('div', { class: 'page narrow' }, back, h('div', { class: 'card stack' }, h('div', { class: 'row gap center' }, UI.avatar(84, { name: person.name, color: person.color, photo: person.avatar }),
        h('div', { class: 'stack tight grow' }, h('h1', { class: 'serif' }, person.name), h('div', { class: 'muted' }, person.id), rel.followsMe === 'accepted' ? h('span', { class: 'chip' }, t('Segue-te')) : null)),
        UI.levelBadge(person.xp || 0, { compact: true }),
        h('div', { class: 'row gap center muted' }, icon('lock', 16), t('Segue esta pessoa e espera que ela aceite o pedido para veres o perfil.')),
        pending ? h('div', { class: 'row gap' }, h('span', { class: 'chip' }, t('Pedido enviado')), h('button', { class: 'btn small-btn', onClick: () => act(() => R.unfollow(id)) }, t('Cancelar')))
          : h('button', { class: 'btn primary', onClick: () => act(() => R.follow(id)) }, icon('userPlus', 16), t('Seguir'))));
    }
    RF.remote.loadCovers(id).then((n) => { if (n) RF.app.refresh(); }).catch(() => {});
    return h('div', { class: 'page narrow' }, back, publicView(remotePublic(person), { onMore: (kind) => RF.app.go('friendlist:' + id + ':' + kind), onBook: (it) => showBook(it, id) }),
      h('div', { class: 'row end' }, h('button', { class: 'btn danger-text', onClick: async () => { await act(() => R.unfollow(id)); RF.app.go('friends'); } }, t('Deixar de seguir'))));
  }
  function friendListView(id, kind) {
    const R = RF.remote, person = R.person(id);
    if (!R.signedIn() || !person || R.relation(id).iFollow !== 'accepted') { setTimeout(() => RF.app.go('friend:' + id), 0); return h('div'); }
    RF.remote.loadCovers(id, [kind === 'recs' ? 'recommendations' : kind]).then((n) => { if (n) RF.app.refresh(); }).catch(() => {});
    return h('div', { class: 'page narrow' }, listView(remotePublic(person), kind, () => RF.app.go('friend:' + id), (it) => showBook(it, id)));
  }

  /* ---------- Rankings entre amigos ---------- */
  let rankPeriod = 'total';
  function rankings() {
    const R = RF.remote, st = S.state;
    const head = pageHead(t('Rankings'), t('Compara a tua leitura com a dos teus amigos.'), seg([['week', t('Semana')], ['month', t('Mês')], ['total', t('Total')]], rankPeriod, (k) => { rankPeriod = k; }));
    if (!R.configured() || !R.signedIn()) return h('div', { class: 'page narrow' }, pageHead(t('Rankings'), t('Compara a tua leitura com a dos teus amigos.')),
      emptyCard('crown', t('Entra na tua conta para ver os rankings'), t('Os rankings usam as estatísticas de quem segues e partilha.'), h('button', { class: 'btn primary', onClick: () => RF.app.go('friends') }, icon('users', 16), t('Ir para Amigos'))));
    const me = { id: R.state.user.handle, name: st.settings.name || R.state.user.name, color: SOC.hue(R.state.user.handle), avatar: S.imgUrl(st.settings.photoId), me: true, xp: L.ledgerTotal(st.settings.xpLedger), stats: SOC.statsOf(S.state) };
    const people = [me, ...R.rankingPeople()];
    const boards = [['time', 'clock', 'Tempo de leitura'], ['pages', 'file', 'Páginas lidas'], ['books', 'check', 'Livros lidos'], ['longest', 'clock', 'Sessão mais longa'], ['maxpages', 'book', 'Mais páginas de uma só vez']];
    if (rankPeriod === 'total') boards.push(['xp', 'star', 'Nível e experiência'], ['pace', 'activity', 'Ritmo (páginas por hora)'], ['streak', 'flame', 'Melhor sequência'], ['current', 'flame', 'Sequência atual']);
    const fmt = { time: (v) => L.duration(v * 60), pages: (v) => String(v), books: (v) => String(v), pace: (v) => L.pace(v), streak: (v) => tn('days', v), current: (v) => tn('days', v), longest: (v) => L.duration(v * 60), maxpages: (v) => String(v), xp: (v) => t('Nível {n}', { n: L.levelFromXp(v) }) + ' · ' + t('{xp} XP', { xp: v.toLocaleString(RF.i18n.locale()) }) };
    const who = (p, size) => { const a = UI.avatar(size, { name: p.name, color: p.color, photo: p.avatar }); if (!p.me) { a.classList.add('link'); a.addEventListener('click', () => RF.app.go('friend:' + p.id)); } return a; };
    const board = ([metric, ic, title]) => {
      const rows = SOC.ranking(people, metric, rankPeriod), top = rows.slice(0, 3);
      const pod = (rank) => {
        const x = top[rank - 1];
        if (!x) return h('div', { class: 'pod p' + rank, 'data-empty': '1' }, h('div', { class: 'pod-base' }, String(rank)));
        return h('div', { class: 'pod p' + rank + (x.p.me ? ' me' : '') }, who(x.p, rank === 1 ? 58 : 46), h('div', { class: 'strong small clip pod-name' }, x.p.me ? `${x.p.name} (${t('tu')})` : x.p.name),
          h('div', { class: 'pod-val' }, fmt[metric](x.v)), h('div', { class: 'pod-base' }, String(rank)));
      };
      return h('div', { class: 'card stack rank-card' }, h('h3', { class: 'row gap center' }, icon(ic, 16), t(title)),
        rows.length ? h('div', { class: 'podium' }, pod(2), pod(1), pod(3)) : h('span', { class: 'muted small' }, '—'),
        rows.length > 3 ? h('div', { class: 'stack tight' }, ...rows.slice(3).map((x, i) => h('div', { class: 'rank-row' + (x.p.me ? ' me' : '') }, h('span', { class: 'rank-n' }, String(i + 4)), who(x.p, 28), h('span', { class: 'grow clip' }, x.p.me ? `${x.p.name} (${t('tu')})` : x.p.name), h('strong', null, fmt[metric](x.v))))) : null);
    };
    const missing = people.filter((p) => !p.me && !p.stats).map((p) => p.name);
    return h('div', { class: 'page' }, head,
      people.length < 2 ? h('div', { class: 'note' }, icon('users', 16), t('Segue amigos e espera que aceitem para veres como te comparas.')) : null,
      h('div', { class: 'rank-grid' }, ...boards.map(board)),
      missing.length ? h('p', { class: 'muted small' }, t('Sem estatísticas partilhadas: {names}.', { names: missing.join(', ') })) : null);
  }

  /* ---------- Como usar ---------- */
  function howto() {
    const lang = RF.i18n.getLang(), pick = (o) => o[lang] || o.pt, set = S.state.settings;
    if (!set.howtoSeen) { set.howtoSeen = true; S.saveSettings(); }
    return h('div', { class: 'page narrow' }, pageHead(t('Como usar'), t('Uma volta rápida pelo ReadFlow.')),
      h('div', { class: 'card stack' }, h('h3', { class: 'row gap center' }, icon('play', 16), t('Experimenta já')),
        h('div', { class: 'row gap wrap' }, h('button', { class: 'btn primary', onClick: () => RF.dialogs.openBookForm() }, icon('plus', 16), t('Novo livro')),
          h('button', { class: 'btn', onClick: () => RF.sessionUI.openStart() }, icon('play', 16), t('Começar a ler')), h('button', { class: 'btn', onClick: () => RF.app.go('friends') }, icon('users', 16), t('Amigos')))),
      ...RF.howto.sections.map((sec) => h('div', { class: 'card stack howto-card' }, h('h3', { class: 'row gap center' }, icon(sec.icon, 18), pick(sec.title)), h('ul', { class: 'howto-list' }, ...sec.items.map((it) => h('li', null, pick(it)))))));
  }

  /* ---------- Atualizações ---------- */
  function updates() {
    const CL = RF.changelog, cur = CL.current, s = S.state.settings, lang = RF.i18n.getLang(), info = RF.updateInfo || null;
    if (s.lastSeenVersion !== cur) { s.lastSeenVersion = cur; S.saveSettings(); }
    const kinds = { new: 'Novo', imp: 'Melhorado', fix: 'Corrigido' };
    const monthYear = (d) => { const p = d.split('-').map(Number); return new Date(p[0], p[1] - 1, 1).toLocaleDateString(RF.i18n.locale(), { month: 'long', year: 'numeric' }); };
    const upd = h('span', { id: 'update-status', class: 'muted small' }, root.readflowApp ? updateText(info) : t('Disponível na versão instalada.'));
    const pending = info && ['available', 'downloading', 'downloaded'].includes(info.status);
    return h('div', { class: 'page narrow' }, pageHead(t('Atualizações'), t('O que há de novo em cada versão.')),
      h('div', { class: 'card stack' },
        h('div', { class: 'row between center wrap' }, h('div', { class: 'stack tight' }, h('div', null, t('Versão atual'), ' ', h('strong', null, cur)), upd),
          h('button', { class: 'btn', onClick: async () => { if (root.readflowApp) { const r = await root.readflowApp.checkUpdates(); if (r && r.status === 'unavailable') upd.textContent = t('Disponível na versão instalada.'); } } }, icon('download', 16), t('Procurar atualizações'))),
        info && info.status === 'downloaded' ? h('div', { class: 'note' }, icon('download', 16), h('span', { class: 'grow' }, t('Versão {v} pronta. Reinicia a app para atualizar.', { v: info.version || '' })),
          h('button', { class: 'btn primary small-btn', onClick: () => root.readflowApp && root.readflowApp.installUpdate && root.readflowApp.installUpdate() }, t('Reiniciar e atualizar'))) : null,
        pending && info.notes ? h('div', { class: 'card flat stack tight' }, h('div', { class: 'strong small' }, t('Notas da nova versão')), h('p', { class: 'muted small pre-line' }, info.notes)) : null),
      ...CL.entries.map((e) => h('div', { class: 'card stack' }, h('div', { class: 'row between center wrap' }, h('h2', { class: 'serif' }, 'ReadFlow ' + e.v),
        h('div', { class: 'row gap center' }, e.v === cur ? h('span', { class: 'chip' }, t('Versão atual')) : null, h('span', { class: 'muted small' }, monthYear(e.date)))),
        h('div', { class: 'stack' }, ...e.items.map((it) => h('div', { class: 'cl-item' }, h('span', { class: 'chip cl-' + it.k }, t(kinds[it.k])), h('span', { class: 'grow' }, it[lang] || it.pt)))))));
  }

  /* ---------- Perfil ---------- */
  function updateText(p) {
    if (!p) return '';
    switch (p.status) {
      case 'checking': return t('A procurar atualizações…');
      case 'available': return t('Nova versão {v} encontrada. A descarregar…', { v: p.version || '' });
      case 'downloading': return t('A descarregar… {n}%', { n: p.percent || 0 });
      case 'downloaded': return t('Versão {v} pronta. Reinicia a app para atualizar.', { v: p.version || '' });
      case 'none': return t('Estás na versão mais recente.');
      case 'error': return t('Não foi possível procurar atualizações.');
      default: return '';
    }
  }

  /** «Instalar no telemóvel»: só aparece no navegador (telemóvel), enquanto a app não está instalada no ecrã principal. */
  function installCard() {
    const A = root.readflowApp, H = RF.installHelp;
    if (!A || !A.web || !H || H.standalone()) return null;
    const how = H.canPrompt()
      ? h('button', { class: 'btn primary', onClick: async () => { await H.prompt(); RF.app.refresh(); } }, icon('download', 16), t('Instalar a app'))
      : h('p', { class: 'muted small' }, H.isIOS() ? t('No iPhone: toca em «Partilhar» (o quadrado com a seta) e depois em «Adicionar ao ecrã principal».') : t('No Android: abre o menu do navegador (os três pontos) e escolhe «Instalar aplicação» ou «Adicionar ao ecrã principal».'));
    return h('div', { class: 'card stack' }, h('h3', { class: 'row gap center' }, icon('download', 16), t('Instalar no telemóvel')),
      h('p', { class: 'muted small' }, t('Instalada, a app abre em ecrã inteiro, funciona sem rede e atualiza-se sozinha.')), how);
  }

  /** Cartão «Cópia na nuvem (Google Drive)»: ligar, estado, sincronizar, desligar e apagar a cópia. */
  function cloudCard() {
    const Y = RF.sync, R = RF.remote, st = Y.state;
    const note = (txt, extra) => h('div', { class: 'stack' }, h('p', { class: 'muted small' }, txt), extra || null);
    let body;
    if (!Y.supported()) body = note(root.readflowApp && root.readflowApp.web ? t('Ainda não está disponível no telemóvel. Por agora, usa a cópia de segurança (Perfil > Dados) para levares os teus dados de um aparelho para outro.') : t('Disponível na versão instalada.'));
    else if (!Y.configured()) body = note(t('O Google ainda não está configurado neste programa. Segue o guia docs\\NUVEM-GOOGLE-DRIVE.md.'));
    else if (!R.signedIn()) body = note(t('Entra na tua conta em Amigos para guardares tudo na nuvem e o teres em qualquer computador.'), h('button', { class: 'btn', onClick: () => RF.app.go('friends') }, icon('users', 16), t('Ir para Amigos')));
    else if (!st.connected) {
      body = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, t('Os teus livros, leituras, estantes, conquistas e imagens ficam guardados numa pasta privada do teu Google Drive e aparecem em qualquer computador onde entres na tua conta.')),
        st.error ? h('p', { class: 'err-note' }, st.error) : null,
        h('button', { class: 'btn primary', onClick: () => connectDialog() }, icon('upload', 16), t('Ligar ao Google Drive')));
    } else {
      body = h('div', { class: 'stack' },
        h('div', { class: 'row between center wrap' }, h('div', { class: 'stack tight' }, h('div', { class: 'strong' }, t('Ligado ao Google Drive'), st.email ? ' · ' + st.email : ''), h('span', { class: 'muted small', id: 'cloud-status' }, Y.statusText())),
          h('div', { class: 'row gap wrap' }, h('button', { class: 'btn', disabled: st.status === 'syncing', onClick: () => Y.syncNow({ manual: true }) }, icon('rotate', 16), t('Sincronizar agora')))),
        st.progress ? UI.progressBar(st.progress.total ? st.progress.done / st.progress.total : 0.05) : null,
        h('div', { class: 'row gap wrap' },
          h('button', { class: 'btn', onClick: async () => { if (await UI.confirmDialog({ title: t('Desligar o Google Drive?'), message: t('Os teus dados continuam no Google Drive e neste computador. Deixam de ser sincronizados.'), confirmLabel: t('Desligar') })) { await Y.disconnect(); RF.app.refresh(); } } }, t('Desligar')),
          h('button', { class: 'btn danger-text', onClick: async () => { if (await UI.confirmDialog({ title: t('Apagar a cópia na nuvem?'), message: t('Apaga tudo o que o ReadFlow guardou no teu Google Drive. Os dados deste computador não são apagados.'), confirmLabel: t('Apagar cópia'), danger: true })) { await Y.deleteCloud(); RF.app.refresh(); } } }, icon('trash', 16), t('Apagar cópia na nuvem'))));
    }
    return h('div', { class: 'card stack', id: 'cloud-card' }, h('h3', { class: 'row gap center' }, icon('upload', 16), t('Cópia na nuvem (Google Drive)')), body);
  }
  /** Pede a palavra-passe do ReadFlow (para guardar a ligação ao Google cifrada e poder entrar noutro computador sem repetir) e abre o Google. */
  function connectDialog() {
    UI.openModal((api) => {
      const pw = h('input', { type: 'password', placeholder: t('Palavra-passe do ReadFlow') }), err = h('div', { class: 'err-note' });
      const go = async (withPw) => {
        if (withPw) { if (!(await RF.remote.verifyPassword(pw.value))) { err.textContent = t('Palavra-passe incorreta.'); return; } }
        api.close(); await RF.sync.connect(withPw ? pw.value : null); RF.app.refresh();
      };
      return h('div', { class: 'dialog' }, UI.modalHeader(t('Ligar ao Google Drive'), api),
        h('p', null, t('Vai abrir-se o browser para autorizares o ReadFlow a guardar uma pasta privada no teu Google Drive. O ReadFlow nunca vê os teus outros ficheiros.')),
        h('p', { class: 'muted small' }, t('Para entrares noutro computador sem repetir isto, confirma a palavra-passe do ReadFlow: a ligação ao Google é guardada cifrada e só abre com ela.')), pw, err,
        h('div', { class: 'row end gap' }, h('button', { class: 'btn', onClick: () => go(false) }, t('Agora não')), h('button', { class: 'btn primary', onClick: () => go(true) }, t('Continuar'))));
    });
  }

  /** Interruptor do lembrete de leitura de hora a hora (Amigos > Privacidade e Perfil) e botão de teste. */
  function reminderBox(settings) {
    const sw = (label, hint, key, onSet) => h('div', { class: 'stack tight' },
      h('label', { class: 'switch-row' }, h('span', null, label), h('input', { type: 'checkbox', class: 'switch', checked: settings[key] !== false, onChange: async (e) => { settings[key] = e.target.checked; await S.saveSettings(); if (onSet) onSet(e.target.checked); } })),
      h('p', { class: 'muted small' }, hint));
    const electron = !!(root.readflowApp && root.readflowApp.setBackground);
    return h('div', { class: 'stack tight reminder-box' }, h('div', { class: 'strong' }, t('Notificações e segundo plano')),
      sw(t('Lembrete de leitura de hora a hora'), t('Entre as 9h e as 21h, lembra-te do teu objetivo semanal de páginas (define-o em Perfil > Metas).'), 'hourlyReminder'),
      h('div', { class: 'row' }, h('button', { class: 'btn small-btn', onClick: async () => { if (!(await RF.reminder.test())) UI.toastAchievements([{ type: 'info', name: t('Não foi possível mostrar a notificação.') }]); } }, icon('bell', 14), t('Enviar notificação de teste'))),
      sw(t('Notificações de Flows, respostas e menções'), t('Avisa-te (também com uma notificação do Windows) quando alguém reage às tuas atividades. A aba «Notificações» mostra sempre tudo.'), 'activityNotifs'),
      electron ? sw(t('Manter o ReadFlow em segundo plano quando fecho a janela'), t('Com isto ligado, o ReadFlow continua a correr (ícone junto ao relógio) para te enviar os lembretes e as notificações. Desliga para o programa fechar de vez.'), 'keepInBackground', (on) => root.readflowApp.setBackground(on)) : null);
  }

  /** Mostra o que já está ativo no servidor e o que falta (SQL por correr). */
  function serverCard() {
    const R = RF.remote, out = h('p', { class: 'muted small' });
    return h('div', { class: 'card flat stack tight' }, h('div', { class: 'row between center wrap' }, h('div', { class: 'strong' }, t('Funcionalidades do servidor')),
      h('button', { class: 'btn small-btn', onClick: async () => {
        out.textContent = t('A testar…'); out.className = 'muted small';
        const d = await R.diagnoseServer(); await R.recheckInteractions(true);
        out.textContent = d.ok ? t('Tudo ativo no servidor.') : t('Falta ativar no servidor: {list}. Corre o ficheiro docs\\supabase-update-1.11.0.sql no Supabase (SQL Editor).', { list: d.missing.map((x) => t(x)).join(', ') });
        out.className = d.ok ? 'small accent strong' : 'small err-note';
      } }, icon('activity', 14), t('Testar o servidor'))), out);
  }

  /* ---------- Ligação ao GitHub do projeto (canto superior direito do Início) ---------- */
  const GITHUB_URL = 'https://github.com/quimmostarda74/ReadFlow';
  const ghLink = () => h('div', { class: 'gh-row' }, h('button', { class: 'gh-link', title: 'github.com/quimmostarda74/ReadFlow', onClick: () => { if (root.open) root.open(GITHUB_URL, '_blank', 'noopener'); } }, icon('github', 18), h('span', null, 'GitHub ReadFlow')));

  /** Troféus dos desafios no meu perfil. */
  function trophyCard() {
    const C = RF.challenges, mine = C.earned(S.state);
    return h('div', { class: 'card stack' }, h('div', { class: 'row between center wrap' }, h('h3', { class: 'row gap center' }, icon('cup', 16), t('Troféus dos desafios'), h('span', { class: 'count' }, String(mine.length))),
      h('button', { class: 'btn small-btn', onClick: () => RF.app.go('challenges') }, icon('target', 14), t('Ver desafios'))),
      mine.length ? h('div', { class: 'trophy-grid' }, ...mine.slice(0, 12).map((x) => trophyTile(x.ch, x.at))) : h('span', { class: 'muted small' }, t('Ainda não ganhaste nenhum troféu. Cumpre um desafio a decorrer!')),
      h('p', { class: 'muted small' }, S.state.settings.privacy.trophies !== false ? t('Visíveis para quem te segue.') : t('Escondidos de quem te segue (Amigos > Privacidade).')));
  }

  function profile() {
    const st = S.state, s = st.settings, tt = L.totals(st.sessions);
    const finished = st.books.filter((b) => b.status === 'finished').length, favs = st.books.filter((b) => b.favorite);
    const save = () => S.saveSettings();
    const num = (key, min, max, step) => h('input', { type: 'number', min, max, step, value: s[key], onChange: (e) => { const v = Math.min(max, Math.max(min, parseInt(e.target.value, 10) || min)); e.target.value = v; s[key] = v; save(); } });
    const importInput = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onChange: async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!(await UI.confirmDialog({ title: t('Importar cópia de segurança?'), message: RF.sync.state.connected ? t('Isto substitui os dados deste computador e junta-os à cópia na nuvem.') : t('Isto substitui todos os dados atuais.'), confirmLabel: t('Importar'), danger: true }))) return;
        await S.importAll(data); RF.i18n.setLang(S.state.settings.lang); RF.app.applyTheme(); await RF.app.checkAchievements(true); RF.app.refresh(); RF.sync.schedule(500);
      } catch (err) { UI.openModal((m) => h('div', { class: 'dialog' }, h('h2', null, t('Ficheiro inválido')), h('p', { class: 'muted' }, t('Escolhe um ficheiro de cópia de segurança criado pelo ReadFlow.')), h('div', { class: 'row end' }, h('button', { class: 'btn primary', onClick: () => m.close() }, t('OK'))))); }
    } });
    const bio = h('textarea', { rows: 3, maxLength: 280, placeholder: t('Escreve algo sobre ti: o que gostas de ler, o teu livro de sempre…'), onChange: async (e) => { s.bio = e.target.value.trim(); await save(); await RF.app.checkAchievements(); RF.app.refresh(); } }, s.bio || '');
    const THEME_NAMES = [['classic', 'Clássico'], ['light', 'Claro'], ['dark', 'Escuro'], ['cream', 'Creme']];
    const verEl = h('strong', null, APP_VERSION), updEl = h('span', { id: 'update-status', class: 'muted small' }, root.readflowApp ? updateText(RF.updateInfo) : t('Disponível na versão instalada.'));
    if (root.readflowApp) root.readflowApp.getVersion().then((v) => { verEl.textContent = v; }).catch(() => {});

    return h('div', { class: 'page narrow' }, pageHead(t('Perfil'), null),
      h('div', { class: 'card stack' },
        h('div', { class: 'row gap center' }, UI.avatar(96),
          h('div', { class: 'grow stack tight' }, h('input', { type: 'text', class: 'name-input serif', value: s.name, placeholder: t('Como te chamas?'), onChange: (e) => { s.name = e.target.value.trim(); save(); RF.app.refresh(); } }),
            h('span', { class: 'muted small' }, `${L.duration(tt.seconds)} · ${t('{n} págs', { n: tt.pages + L.sumBonus(L.bonusPages(st.books, st.sessions)) })} · ${tn('books', finished)}`),
            h('div', { class: 'row gap wrap' }, UI.photoPicker(async (blob) => { await S.removeImage(s.photoId); s.photoId = await S.addImage(blob); await save(); await RF.app.checkAchievements(); RF.app.refresh(); }, { crop: true, title: t('Enquadrar foto de perfil'), aspect: 1, outW: 512 }),
              s.photoId ? h('button', { class: 'btn ghost danger-text', onClick: async () => { await S.removeImage(s.photoId); s.photoId = null; await save(); RF.app.refresh(); } }, icon('trash', 14), t('Remover foto')) : null))),
        h('label', { class: 'field' }, h('span', null, t('Descrição')), bio)),
      h('div', { class: 'card stack' }, h('h3', { class: 'row gap center' }, icon('star', 16), t('Nível e experiência')), UI.levelBadge(L.ledgerTotal(s.xpLedger)),
        h('p', { class: 'muted small' }, t('Ganhas 1 XP por cada página dos livros que terminas. O teu nível aparece no teu perfil para quem o abrir.'))),
      h('div', { class: 'card stack' }, h('div', { class: 'row between' }, h('h3', { class: 'row gap center' }, icon('heart', 16, { fill: true }), t('Livros favoritos')), favs.length ? h('span', { class: 'muted small' }, tn('books', favs.length)) : null),
        favs.length ? h('div', { class: 'fav-row' }, ...favs.map((b) => h('button', { class: 'cover-item', onClick: () => RF.app.go('book:' + b.id) }, UI.coverEl(b, 92), h('span', { class: 'small strong clip2' }, b.title)))) : h('p', { class: 'muted small' }, t('Abre um livro e carrega em «Favorito» para ele aparecer aqui.'))),
      h('div', { class: 'card stack' }, h('h3', { class: 'row gap center' }, icon('palette', 16), t('Aparência')),
        h('div', { class: 'theme-row' }, ...THEME_NAMES.map(([id, name]) => h('button', { class: 'theme-card' + ((s.appTheme || 'classic') === id ? ' on' : ''), onClick: async () => { s.appTheme = id; await save(); RF.app.applyTheme(); RF.app.refresh(); } },
          h('div', { class: 'theme-prev', 'data-theme': id }, h('i', { class: 'tp-side' }), h('i', { class: 'tp-bar' }), h('i', { class: 'tp-card' }), h('i', { class: 'tp-card' })), h('span', { class: 'small strong' }, t(name))))),
        h('div', { class: 'field' }, h('span', null, t('Idioma')), h('div', { class: 'seg lang-seg' }, ...RF.i18n.LANGS.map((l) => h('button', { class: 'seg-btn' + (s.lang === l.id ? ' on' : ''), onClick: async () => { s.lang = l.id; RF.i18n.setLang(l.id); await save(); RF.app.applyTheme(); RF.app.refresh(); } }, icon('globe', 14), l.name))))),
      trophyCard(),
      h('div', { class: 'card stack' }, h('h3', null, t('Metas')),
        h('label', { class: 'field' }, h('span', null, t('Meta de leitura diária (minutos)')), num('dailyGoal', 5, 600, 5)),
        h('label', { class: 'field' }, h('span', null, t('Meta de páginas por semana')), num('weeklyGoal', 10, 5000, 10))),
      h('div', { class: 'card stack' }, h('h3', null, t('Atualizações')),
        h('div', { class: 'row between center wrap' }, h('div', { class: 'stack tight' }, h('div', null, t('Versão'), ' ', verEl), updEl),
          h('button', { class: 'btn', onClick: async () => { if (root.readflowApp) { const r = await root.readflowApp.checkUpdates(); if (r && r.status === 'unavailable') updEl.textContent = t('Disponível na versão instalada.'); } } }, icon('download', 16), t('Procurar atualizações')))),
      installCard(),
      h('div', { class: 'card stack' }, reminderBox(s)),
      cloudCard(),
      h('div', { class: 'card stack' }, h('h3', null, t('Dados')), h('p', { class: 'muted small' }, t('Os teus dados ficam guardados neste computador. Faz uma cópia de segurança de vez em quando.')),
        h('div', { class: 'row gap wrap' },
          h('button', { class: 'btn', onClick: async () => {
            const blob = new Blob([JSON.stringify(await S.exportAll())], { type: 'application/json' });
            const a = h('a', { href: URL.createObjectURL(blob), download: `readflow-backup-${new Date().toISOString().slice(0, 10)}.json` });
            document.body.append(a); a.click(); a.remove();
          } }, icon('download', 16), t('Exportar cópia de segurança')),
          importInput, h('button', { class: 'btn', onClick: () => importInput.click() }, icon('upload', 16), t('Importar cópia'))),
        h('div', { class: 'row gap wrap' },
          h('button', { class: 'btn', onClick: async () => { await S.loadSample(); await RF.app.checkAchievements(true); await RF.shelf.syncCosmetics(true); RF.app.refresh(); } }, icon('star', 16), t('Carregar dados de exemplo')),
          h('button', { class: 'btn danger-text', onClick: async () => {
            if (await UI.confirmDialog({ title: t('Apagar todos os dados?'), message: RF.sync.state.connected ? t('Livros, sessões, prateleiras e conquistas serão removidos, também da cópia na nuvem e dos teus outros computadores. Esta ação não pode ser desfeita.') : t('Livros, sessões, prateleiras e conquistas serão removidos. Esta ação não pode ser desfeita.'), confirmLabel: t('Apagar tudo'), danger: true })) {
              if (RF.session.active) await RF.session.reset();
              await S.wipe(); RF.i18n.setLang('pt'); RF.app.applyTheme(); RF.app.refresh(); RF.sync.schedule(500);
            }
          } }, icon('trash', 16), t('Apagar todos os dados')))),
      h('p', { class: 'muted small center-text' }, t('ReadFlow {v} · versão para computador', { v: APP_VERSION })));
  }

  RF.updateText = updateText;
  RF.views = { home, library, bookView, stats, achievements, rankings, challenges: challengesPage, updates, howto, notifications: notificationsPage, postView, recommended, friends, friendView, friendListView, profile };
})(typeof window !== 'undefined' ? window : globalThis);
