/* ReadFlow — lembrete de leitura de hora a hora (notificação do Windows).
   «Já leste hoje? Faltam-te X dias para acabar o teu objetivo de Y páginas esta semana.»
   Só entre as 9h e as 21h, só com um objetivo semanal por cumprir, e desliga-se em Amigos > Privacidade (ou no Perfil). */
(function (root) {
  'use strict';
  const RF = (root.RF = root.RF || {});
  const S = RF.store, L = RF.logic, t = RF.i18n.t;
  const FIRST_HOUR = 9, LAST_HOUR = 21, EVERY = 60 * 60 * 1000;
  let timer = null, boot = null;

  /** A semana em que estamos (começa à segunda): páginas feitas, páginas em falta, dias que restam (hoje incluído) e se já leu hoje. */
  function weekInfo(now) {
    const st = S.state, goal = Number(st.settings.weeklyGoal) || 0, start = L.startOfWeek(now);
    const done = st.sessions.filter((s) => s.start >= start && s.start <= now + 86400000).reduce((a, s) => a + L.pagesRead(s), 0) + L.sumBonus(L.bonusPages(st.books, st.sessions), start);
    const daysLeft = 7 - ((new Date(now).getDay() + 6) % 7);
    return { goal, done, left: Math.max(0, goal - done), daysLeft, readToday: st.sessions.some((s) => L.isSameDay(s.start, now)) };
  }

  /** O texto do lembrete, ou null se não houver nada a lembrar (sem objetivo ou objetivo já cumprido). */
  function compose(now) {
    const w = weekInfo(now || Date.now());
    if (!w.goal || w.left <= 0) return null;
    const p = { goal: w.goal, done: w.done, left: w.left, days: w.daysLeft };
    const sentence = w.daysLeft === 1
      ? t('Falta-te 1 dia para acabar o teu objetivo de {goal} páginas esta semana. Já tens {done}, faltam {left}.', p)
      : t('Faltam-te {days} dias para acabar o teu objetivo de {goal} páginas esta semana. Já tens {done}, faltam {left}.', p);
    return { title: 'ReadFlow', body: (w.readToday ? t('Boa, hoje já leste!') : t('Já leste hoje?')) + ' ' + sentence };
  }

  /** Deve enviar agora? (ligado, dentro do horário, não está a meio de uma leitura, passou 1 hora desde o último, e há o que lembrar) */
  function due(now) {
    now = now || Date.now();
    const s = S.state.settings;
    if (s.hourlyReminder === false) return false;
    const h = new Date(now).getHours();
    if (h < FIRST_HOUR || h >= LAST_HOUR) return false;
    if (RF.session && RF.session.active) return false;
    if (s.reminderLast && now - s.reminderLast < EVERY - 30000) return false;
    return !!compose(now);
  }

  /** Mostra a mensagem: notificação do Windows se a app não estiver à frente; aviso dentro da app se estiver. */
  async function deliver(msg) {
    const focused = typeof document !== 'undefined' && document.hasFocus && document.hasFocus();
    if (!focused && root.readflowApp && root.readflowApp.notify) { try { return !!(await root.readflowApp.notify(msg)); } catch (e) { return false; } }
    if (RF.ui && RF.ui.toastAchievements) { RF.ui.toastAchievements([{ type: 'info', name: msg.body }]); return true; }
    return false;
  }

  async function send(now, test) {
    now = now || Date.now();
    const msg = compose(now) || (test ? { title: 'ReadFlow', body: t('Notificação de teste: tudo certo!') } : null);
    if (!msg) return false;
    const ok = await deliver(msg);
    if (ok && !test) { S.state.settings.reminderLast = now; await S.saveSettings(); }
    return ok;
  }
  async function tick(now) { return due(now) ? send(now) : false; }

  function start() { stop(); timer = setInterval(() => { tick(); }, 60000); boot = setTimeout(() => { tick(); }, 8000); }
  function stop() { if (timer) clearInterval(timer); if (boot) clearTimeout(boot); timer = null; boot = null; }

  RF.reminder = { weekInfo, compose, due, send, tick, start, stop, test: () => send(Date.now(), true) };
})(typeof window !== 'undefined' ? window : globalThis);
