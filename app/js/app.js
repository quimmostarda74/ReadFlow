/* ReadFlow — arranque, navegação, temas e idioma. */
(function (root) {
  'use strict';
  const RF = (root.RF = root.RF || {});
  const L = RF.logic, S = RF.store, UI = RF.ui;
  const t = RF.i18n.t;
  const { h, icon } = UI;

  const NAV = [['home', 'Início', 'home'], ['library', 'Estante', 'book'], ['stats', 'Estatísticas', 'chart'], ['achievements', 'Conquistas', 'trophy'],
    ['rankings', 'Rankings', 'crown'], ['challenges', 'Desafios', 'target'], ['recommended', 'Recomendados', 'gift'], ['friends', 'Amigos', 'users'], ['notifications', 'Notificações', 'bell'], ['profile', 'Perfil', 'user'], ['howto', 'Como usar', 'help'], ['updates', 'Atualizações', 'download']];
  let route = 'home';
  let sideClock = null;

  const app = {
    libName() { return ((S.state.settings.libraryName || '').trim()) || t('Estante'); },
    go(r) { route = r; render(); const m = document.getElementById('main'); if (m) m.scrollTop = 0; },
    refresh() { render(); if (RF.remote) RF.remote.schedulePush(); },
    applyTheme() {
      const s = S.state.settings;
      document.documentElement.setAttribute('data-theme', s.appTheme || 'classic');
      if (s.lang !== 'pt' && s.lang !== 'en') { s.lang = RF.i18n.normalize(s.lang || 'pt'); S.saveSettings(); }      // russo/alemão já não existem
      RF.i18n.setLang(s.lang || 'pt');
      // a barra do telemóvel (Android) usa a cor do tema
      try { const meta = typeof document.querySelector === 'function' && document.querySelector('meta[name="theme-color"]'); if (meta && root.getComputedStyle) { const c = root.getComputedStyle(document.documentElement).getPropertyValue('--surface').trim(); if (c) meta.setAttribute('content', c); } } catch (e) { /* sem estilos calculados */ }
    },
    /** Dá XP pelos livros terminados que ainda não deram (1 XP por página). Devolve o resumo ou null. */
    async awardXp(silent) {
      const s = S.state.settings; s.xpLedger = s.xpLedger || {};
      const pend = L.pendingXp(S.state.books, s.xpLedger);
      if (!pend.length) return null;
      const before = L.levelFromXp(L.ledgerTotal(s.xpLedger));
      for (const p of pend) s.xpLedger[p.id] = p.xp;
      await S.saveSettings();
      const total = L.ledgerTotal(s.xpLedger), after = L.levelFromXp(total), gained = pend.reduce((a, p) => a + p.xp, 0);
      if (!silent) {
        const toasts = [{ type: 'xp', name: pend.length === 1 ? t('+{n} XP por terminares «{title}»', { n: gained, title: pend[0].title }) : t('+{n} XP por {count} livros terminados', { n: gained, count: pend.length }) }];
        if (after > before) toasts.push({ type: 'xp', level: true, name: t('Subiste para o nível {n}!', { n: after }) });
        UI.toastAchievements(toasts);
      }
      return { gained, before, after, total };
    },
    /** Guarda o melhor número de dias seguidos de sempre: perder a sequência não o faz voltar a zero. */
    async trackBestStreak() {
      const s = S.state.settings, best = L.computeStreaks(L.activeDays(S.state.sessions)).best;
      if (best > (Number(s.bestStreak) || 0)) { s.bestStreak = best; await S.saveSettings(); }
    },
    /** Verifica conquistas e novos visuais. Devolve as conquistas novas. */
    async checkAchievements(silent) {
      const st = S.state;
      const { fresh } = L.evaluate(st.books, st.sessions, st.unlocked, st.shelves, st.settings);
      if (fresh.length) { await S.unlock(fresh); if (silent !== true) UI.toastAchievements(fresh); }
      await RF.app.awardXp(silent === true);
      await RF.app.trackBestStreak();
      const cups = await RF.challenges.award();
      if (cups.length && silent !== true) UI.toastAchievements(cups.map((c) => ({ type: 'info', name: t('Desafio concluído: {name}', { name: RF.challenges.textOf(c).title }), go: 'challenges' })));
      const visuals = await RF.shelf.syncCosmetics(silent === true);
      if (visuals.length && silent !== true) UI.toastAchievements(visuals);
      return fresh;
    }
  };

  function viewFor(r) {
    if (r.startsWith('book:')) return RF.views.bookView(r.slice(5));
    if (r.startsWith('friendlist:')) { const rest = r.slice(11), i = rest.lastIndexOf(':'); return RF.views.friendListView(rest.slice(0, i), rest.slice(i + 1)); }
    if (r.startsWith('friend:')) return RF.views.friendView(r.slice(7));
    if (r.startsWith('post:')) { const p = r.split(':'); return RF.views.postView(p[1], p[2], p[3] || null); }
    return RF.views[r]();
  }

  /** Folha «Mais» (telemóvel): as páginas que não cabem na barra de separadores. */
  function openMore(base) {
    const st = S.state, unread = RF.remote && RF.remote.signedIn() ? RF.remote.unreadCount() : 0;
    const keys = ['notifications', 'stats', 'achievements', 'rankings', 'challenges', 'recommended', 'profile', 'howto', 'updates'];
    UI.openModal((api) => h('div', { class: 'more-sheet' },
      h('div', { class: 'sheet-grip' }),
      ...NAV.filter(([k]) => keys.includes(k)).sort((x, y) => keys.indexOf(x[0]) - keys.indexOf(y[0])).map(([key, label, ic]) => h('button', { class: 'more-row' + (base === key ? ' on' : ''), onClick: () => { api.close(); app.go(key); } },
        icon(ic, 22), h('span', { class: 'grow' }, t(label)),
        key === 'notifications' && unread ? h('span', { class: 'nav-badge' }, unread > 99 ? '99+' : String(unread)) : null,
        key === 'updates' && st.settings.lastSeenVersion !== RF.changelog.current ? h('span', { class: 'nav-dot' }) : null))), { sheet: true });
  }

  let renderedRoute = null;
  function render() {
    const rootEl = document.getElementById('app');
    const previous = document.getElementById('main');
    const keepScroll = previous && renderedRoute === route ? previous.scrollTop : 0;      // o mesmo ecrã redesenhado fica no mesmo sítio
    const main = h('main', { id: 'main' });
    const base = route.startsWith('book:') ? 'library' : route.startsWith('friend') ? 'friends' : route.startsWith('post:') ? 'notifications' : route;
    const sess = RF.session, st = S.state, unreadNow = RF.remote && RF.remote.signedIn() ? RF.remote.unreadCount() : 0;

    sideClock = null;
    const banner = sess.active ? (() => {
      sideClock = h('div', { class: 'side-clock' }, L.clock(sess.elapsed()));
      return h('button', { class: 'side-session', onClick: () => RF.sessionUI.openOverlay() },
        h('span', { class: 'live' + (sess.state === 'paused' ? ' paused' : '') }), h('div', null, h('div', { class: 'small' }, sess.state === 'running' ? t('Sessão em curso') : t('Sessão em pausa')), sideClock));
    })() : null;

    const side = h('aside', { class: 'sidebar' },
      h('div', { class: 'brand' }, h('img', { src: 'icon.png', alt: '' }), h('span', { class: 'serif' }, 'ReadFlow')),
      h('nav', null, ...NAV.map(([key, label, ic]) => h('button', { class: 'nav-btn' + (base === key ? ' on' : ''), onClick: () => app.go(key) }, icon(ic, 18), key === 'library' ? app.libName() : t(label), key === 'updates' && st.settings.lastSeenVersion !== RF.changelog.current ? h('span', { class: 'nav-dot' }) : null,
        key === 'notifications' ? h('span', { class: 'nav-badge', id: 'notif-badge', style: unreadNow ? {} : { display: 'none' } }, unreadNow > 99 ? '99+' : String(unreadNow)) : null))),
      h('div', { class: 'grow' }),
      banner,
      sess.active ? null : h('button', { class: 'btn primary block', onClick: () => (st.books.length ? RF.sessionUI.openStart() : RF.dialogs.openBookForm()) },
        icon('play', 16, { fill: true }), st.books.length ? t('Nova sessão') : t('Adicionar livro')),
      h('button', { class: 'side-user', onClick: () => app.go('profile') }, UI.avatar(36),
        h('div', { class: 'clip' }, h('div', { class: 'strong clip' }, st.settings.name || t('Leitor')), h('div', { class: 'tiny side-sub' }, t('Ver perfil')))));

    const moreKeys = NAV.map((n) => n[0]).filter((k) => !['home', 'library', 'friends'].includes(k));
    const tab = (key, ic, label) => h('button', { class: 'tab-btn' + (base === key ? ' on' : ''), onClick: () => app.go(key) }, icon(ic, 22), h('span', null, label));
    const tabbar = h('nav', { class: 'tabbar' }, tab('home', 'home', t('Início')), tab('library', 'book', t('Estante')),
      h('button', { class: 'tab-btn tab-read' + (sess.active ? ' live-on' : ''), onClick: () => (sess.active ? RF.sessionUI.openOverlay() : (st.books.length ? RF.sessionUI.openStart() : RF.dialogs.openBookForm())) },
        h('span', { class: 'tab-read-dot' }, icon('play', 22, { fill: true })), h('span', null, sess.active ? t('Em curso') : t('Ler'))),
      tab('friends', 'users', t('Amigos')),
      h('button', { class: 'tab-btn' + (moreKeys.includes(base) ? ' on' : ''), onClick: () => openMore(base) }, icon('menu', 22), h('span', null, t('Mais')),
        h('span', { class: 'tab-badge', id: 'notif-badge-tab', style: unreadNow ? {} : { display: 'none' } }, unreadNow > 99 ? '99+' : String(unreadNow))));
    rootEl.replaceChildren(side, main, tabbar);
    renderedRoute = route;
    try { main.append(viewFor(route)); }
    catch (e) { console.error(e); main.append(h('div', { class: 'page' }, h('div', { class: 'card' }, h('h3', null, t('Ocorreu um erro ao mostrar este ecrã')), h('p', { class: 'muted' }, String((e && e.message) || e))))); }
    // Só agora, com o conteúdo já montado, se volta ao sítio onde a pessoa estava (antes, o ecrã vazio forçava o topo).
    if (keepScroll) {
      main.scrollTop = keepScroll;
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { if (main.isConnected !== false && Math.abs(main.scrollTop - keepScroll) > 2) main.scrollTop = keepScroll; });   // e outra vez depois de as imagens carregarem
    }
  }

  async function boot() {
    let active = null;
    try { active = await S.init(); }
    catch (e) {
      document.getElementById('app').append(h('div', { class: 'fatal' }, h('h2', null, 'ReadFlow'), h('p', null, 'IndexedDB indisponível. / IndexedDB unavailable.')));
      return;
    }
    app.applyTheme();
    if (root.readflowApp && root.readflowApp.onUpdateStatus) root.readflowApp.onUpdateStatus((p) => { RF.updateInfo = p; const el = document.getElementById('update-status'); if (el) el.textContent = RF.updateText(p); if (route === 'updates') render(); });
    RF.session.restore(active);
    await RF.shelf.syncCosmetics(true);
    RF.reminder.start();
    if (root.readflowApp && root.readflowApp.setBackground) root.readflowApp.setBackground(S.state.settings.keepInBackground !== false);
    const idle = () => !UI.hasModal() && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));   // não redesenhar a quem está a escrever ou tem uma janela aberta
    RF.sync.setHooks({ change: () => { if ((route === 'profile' || route === 'friends') && idle()) render(); }, applied: () => { RF.i18n.setLang(S.state.settings.lang); app.applyTheme(); render(); } });
    await RF.app.awardXp(true);                     // dá, sem avisos, o XP dos livros que já estavam terminados
    await RF.app.trackBestStreak();
    RF.remote.setHooks({
      change: () => {
        const base = route.startsWith('book:') ? 'library' : route.startsWith('friend') ? 'friends' : route.startsWith('post:') ? 'notifications' : route;
        if (idle() && ['home', 'friends', 'recommended'].includes(base)) { render(); return true; }
        return false;
      },
      notify: (kind, person, n) => {
        const name = person.name || t('Alguém');
        const msg = kind === 'request' ? t('{name} quer seguir-te', { name }) : kind === 'flow' ? t('{name} deu um Flow à tua leitura', { name }) : kind === 'comment' ? t('{name} deixou uma Crítica Elaboradíssima', { name })
          : kind === 'reply' ? t('{name} respondeu à tua Crítica Elaboradíssima', { name }) : kind === 'mention' ? t('{name} identificou-te numa Crítica Elaboradíssima', { name }) : kind === 'cflow' ? t('{name} deu um Flow à tua Crítica Elaboradíssima', { name }) : t('{name} aceitou o teu pedido', { name });
        if (n && S.state.settings.activityNotifs === false) return;                                       // desligado nas opções (a aba «Notificações» mostra sempre tudo)
        const focused = document.hasFocus && document.hasFocus();
        if (n && !focused && root.readflowApp && root.readflowApp.notify) { Promise.resolve(root.readflowApp.notify({ title: 'ReadFlow', body: msg + (n.snippet ? ': “' + n.snippet.slice(0, 80) + '”' : '') })).catch(() => {}); return; }
        UI.toastAchievements([{ type: 'info', name: msg, go: n ? 'post:' + n.owner + ':' + n.key + ':' + (n.comment || '') : undefined }]);
      },
      badge: () => { const c = RF.remote.unreadCount(); for (const id of ['notif-badge', 'notif-badge-tab']) { const el = document.getElementById(id); if (!el) continue; el.textContent = c > 99 ? '99+' : String(c); el.style.display = c ? '' : 'none'; } }
    });
    await RF.remote.restore();
    render();
    // Depois de uma atualização: avisa uma vez (clicar leva ao separador «Atualizações»).
    const sv = S.state.settings;
    if (sv.toastedVersion !== RF.changelog.current) {
      const upgraded = sv.lastSeenVersion || S.state.books.length || S.state.sessions.length;
      if (upgraded && sv.lastSeenVersion !== RF.changelog.current) UI.toastAchievements([{ type: 'info', name: t('Atualizado para a versão {v}. Vê as novidades.', { v: RF.changelog.current }), go: 'updates' }]);
      if (!upgraded) sv.lastSeenVersion = RF.changelog.current;
      sv.toastedVersion = RF.changelog.current; await S.saveSettings();
    }
    if (RF.session.active) RF.sessionUI.openOverlay();

    let timer = null;
    window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => { if (route === 'library' && !UI.hasModal()) render(); }, 250); });
    setInterval(() => { if (sideClock && RF.session.active) sideClock.textContent = L.clock(RF.session.elapsed()); }, 1000);
  }

  RF.app = app;
  document.addEventListener('DOMContentLoaded', boot);
})(typeof window !== 'undefined' ? window : globalThis);
