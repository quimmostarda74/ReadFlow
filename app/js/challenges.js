/* ReadFlow: desafios mensais (ao estilo dos da Garmin). Cada desafio só pode ser ganho dentro da sua janela de tempo
   (um fim de semana, um dia, uma semana ou o mês todo). Quem os cumpre ganha um troféu, que fica no perfil. */
(function (root) {
  'use strict';
  const RF = (root.RF = root.RF || {});
  const L = RF.logic, t = RF.i18n.t;
  const DAY = 86400000, GRACE = DAY;                 // depois de o desafio acabar ainda há 1 dia para registar uma leitura que ficou por registar
  const p2 = (n) => String(n).padStart(2, '0');
  const idOf = (y, m, key) => `${y}-${p2(m + 1)}:${key}`;
  const startOfDay = (y, m, d) => new Date(y, m, d, 0, 0, 0, 0).getTime();
  const endOfDay = (y, m, d) => new Date(y, m, d, 23, 59, 59, 999).getTime();
  const fmt = (opts, ms) => new Intl.DateTimeFormat(RF.i18n.locale(), opts).format(new Date(ms));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const monthName = (y, m) => cap(fmt({ month: 'long' }, new Date(y, m, 15).getTime()));
  const monthLabel = (y, m) => monthName(y, m) + ' ' + y;

  /** Os desafios de um mês (y, m = 0..11): para o mesmo mês saem sempre os mesmos. */
  function forMonth(y, m) {
    const last = new Date(y, m + 1, 0).getDate(), v3 = m % 3, v4 = m % 4;
    const sats = []; for (let d = 1; d < last; d++) if (new Date(y, m, d).getDay() === 6) sats.push(d);      // sábados com o domingo ainda dentro do mês
    const sat = sats[Math.min(v3 === 2 ? sats.length - 1 : v3, sats.length - 1)];
    let mon = 10; while (new Date(y, m, mon).getDay() !== 1) mon++;                                           // uma segunda-feira entre o dia 10 e o 16
    if (m % 2 === 0) mon += 7;
    if (mon + 6 > last) mon -= 7;
    const dayN = 6 + ((m * 7 + y) % 18), whole = { from: startOfDay(y, m, 1), to: endOfDay(y, m, last) };
    const defs = [
      { key: 'weekend', metric: 'pages', target: 80 + 20 * v4, tier: 'silver', icon: 'calendar', from: startOfDay(y, m, sat), to: endOfDay(y, m, sat + 1) },
      { key: 'day', metric: 'minutes', target: 30 + 15 * v3, tier: 'bronze', icon: 'clock', from: startOfDay(y, m, dayN), to: endOfDay(y, m, dayN) },
      { key: 'week', metric: 'days', target: 5, tier: 'silver', icon: 'flame', from: startOfDay(y, m, mon), to: endOfDay(y, m, mon + 6) },
      { key: 'marathon', metric: 'single', target: 90 + 30 * v3, tier: 'gold', icon: 'activity', ...whole },
      { key: 'pages', metric: 'pages', target: 250 + 50 * v4, tier: 'bronze', icon: 'file', ...whole },
      { key: 'book', metric: 'books', target: 1, tier: 'silver', icon: 'book', ...whole },
      { key: 'night', metric: 'night', target: 3 + v3, tier: 'bronze', icon: 'moon', ...whole },
      { key: 'streak', metric: 'streak', target: 7, tier: 'gold', icon: 'flame', ...whole }
    ];
    return defs.map((c) => ({ ...c, id: idOf(y, m, c.key), y, m }));
  }
  /** Reconstrói um desafio a partir do seu id (para mostrar troféus antigos, ou os de um amigo). */
  function describe(id) {
    const mt = /^(\d{4})-(\d{2}):(\w+)$/.exec(String(id || ''));
    return mt ? forMonth(+mt[1], +mt[2] - 1).find((c) => c.key === mt[3]) || null : null;
  }

  /** Quanto já está feito (só conta o que acontece dentro da janela do desafio). */
  function progress(ch, st) {
    const ss = st.sessions.filter((s) => s.start >= ch.from && s.start <= ch.to);
    let value = 0;
    switch (ch.metric) {
      case 'pages': value = ss.reduce((a, s) => a + L.pagesRead(s), 0); break;
      case 'minutes': value = Math.floor(ss.reduce((a, s) => a + s.durationSeconds, 0) / 60); break;
      case 'single': value = ss.reduce((a, s) => Math.max(a, Math.floor(s.durationSeconds / 60)), 0); break;
      case 'days': value = new Set(ss.map((s) => L.startOfDay(s.start))).size; break;
      case 'streak': value = ss.length ? L.computeStreaks(L.activeDays(ss)).best : 0; break;
      case 'books': value = st.books.filter((b) => b.status === 'finished' && b.finishedAt >= ch.from && b.finishedAt <= ch.to).length; break;
      case 'night': value = ss.filter((s) => new Date(s.start).getHours() >= 21).length; break;
      default: value = 0;
    }
    return { value, target: ch.target, pct: Math.min(1, value / ch.target), done: value >= ch.target };
  }
  const statusOf = (ch, now, earned) => (earned ? 'done' : now < ch.from ? 'upcoming' : now <= ch.to ? 'active' : 'missed');
  /** Os desafios de um mês, já com o progresso e o estado (a decorrer, brevemente, concluído ou terminado sem conclusão). */
  function listFor(y, m, st, now) {
    now = now || Date.now();
    const tro = st.settings.trophies || {};
    return forMonth(y, m).map((ch) => ({ ch, prog: progress(ch, st), status: statusOf(ch, now, !!tro[ch.id]), at: (tro[ch.id] || {}).at || 0 }));
  }
  /** Dá os troféus dos desafios cumpridos (neste mês e no anterior, enquanto houver prazo). Devolve os novos. */
  async function award(now) {
    now = now || Date.now();
    const st = RF.store.state, tro = st.settings.trophies || (st.settings.trophies = {}), d = new Date(now), fresh = [];
    for (const [y, m] of [[d.getFullYear(), d.getMonth()], [d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(), (d.getMonth() + 11) % 12]]) {
      for (const ch of forMonth(y, m)) {
        if (tro[ch.id] || now < ch.from || now > ch.to + GRACE) continue;
        if (progress(ch, st).done) { tro[ch.id] = { at: Math.min(now, ch.to) }; fresh.push(ch); }
      }
    }
    if (fresh.length) await RF.store.saveSettings();
    return fresh;
  }
  /** Troféus ganhos (mais recentes primeiro), já com o desafio descrito. */
  function earned(st) {
    return Object.entries(st.settings.trophies || {}).map(([id, v]) => ({ id, at: (v && v.at) || 0, ch: describe(id) })).filter((x) => x.ch).sort((a, b) => b.at - a.at);
  }
  /** O que se partilha com os amigos: só os ids e as datas (o texto é reconstruído do outro lado). */
  const shared = (st) => Object.entries(st.settings.trophies || {}).map(([id, v]) => ({ k: id, at: (v && v.at) || 0 })).sort((a, b) => b.at - a.at).slice(0, 100);

  const unit = (metric) => (metric === 'pages' ? t('páginas') : metric === 'minutes' || metric === 'single' ? t('min') : metric === 'books' ? t('livros') : metric === 'night' ? t('sessões') : metric === 'streak' ? t('dias seguidos') : t('dias'));
  /** Título e descrição do desafio (na língua atual). */
  function textOf(ch) {
    const P = { month: monthName(ch.y, ch.m), n: ch.target, from: fmt({ day: 'numeric', month: 'short' }, ch.from), to: fmt({ day: 'numeric', month: 'short' }, ch.to), day: new Date(ch.from).getDate() };
    switch (ch.key) {
      case 'weekend': return { title: t('Fim de semana de {month}', P), desc: t('Lê {n} páginas entre sábado e domingo ({from} e {to}).', P) };
      case 'day': return { title: t('Dia {day} de {month}', P), desc: t('Lê pelo menos {n} minutos nesse dia.', P) };
      case 'week': return { title: t('Semana de leitura', P), desc: t('Lê em {n} dias diferentes entre {from} e {to}.', P) };
      case 'marathon': return { title: t('Maratona de leitura', P), desc: t('Faz uma única sessão de {n} minutos ou mais, sem parar.', P) };
      case 'pages': return { title: t('Páginas de {month}', P), desc: t('Lê {n} páginas durante o mês.', P) };
      case 'book': return { title: t('Livro de {month}', P), desc: t('Termina um livro durante o mês.', P) };
      case 'night': return { title: t('Coruja noturna', P), desc: t('Faz {n} sessões de leitura que comecem depois das 21h.', P) };
      case 'streak': return { title: t('Sete dias seguidos', P), desc: t('Lê durante {n} dias seguidos sem falhar nenhum.', P) };
      default: return { title: ch.key, desc: '' };
    }
  }
  const windowText = (ch) => {
    const span = ch.to - ch.from;
    if (span > 20 * DAY) return t('O mês todo');
    return span < DAY * 1.1 ? fmt({ weekday: 'short', day: 'numeric', month: 'short' }, ch.from) : fmt({ weekday: 'short', day: 'numeric', month: 'short' }, ch.from) + ' – ' + fmt({ weekday: 'short', day: 'numeric', month: 'short' }, ch.to);
  };
  const valueText = (ch, prog) => t('{v} de {n} {unit}', { v: prog.value, n: prog.target, unit: unit(ch.metric) });
  /** «Termina em 3 dias», «Começa em 5 h»… */
  function statusText(x, now) {
    now = now || Date.now();
    const left = (ms) => { const h = Math.ceil(ms / 3600000); return h >= 48 ? { d: Math.ceil(ms / DAY) } : { h: Math.max(1, h) }; };
    if (x.status === 'done') return t('Concluído');
    if (x.status === 'missed') return t('Terminou');
    if (x.status === 'upcoming') { const l = left(x.ch.from - now); return l.d ? t('Começa em {n} dias', { n: l.d }) : t('Começa em {n} h', { n: l.h }); }
    const l = left(x.ch.to - now); return l.d ? t('Termina em {n} dias', { n: l.d }) : t('Termina em {n} h', { n: l.h });
  }

  RF.challenges = { forMonth, describe, progress, statusOf, listFor, award, earned, shared, textOf, windowText, valueText, statusText, monthLabel, monthName, GRACE };
  if (typeof module !== 'undefined' && module.exports) module.exports = RF.challenges;
})(typeof window !== 'undefined' ? window : globalThis);
