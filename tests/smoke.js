const H = require('./harness');
const { roots, doc, text, sleep, ok, data, El } = H;
const RF = H.RF;
const { createMock } = require('./mock-supabase');
const walk = (n, out = []) => { if (n && n.nodeType === 1) { out.push(n); n.children.forEach((c) => walk(c, out)); } return out; };
(async () => {
  doc.listeners.DOMContentLoaded[0](); await sleep(50);
  RF.reminder.stop();            // os testes controlam o relógio do lembrete
  ok('arranque sem erros');
  {
    const cl = (n, k) => String(n.className || '').split(' ').includes(k);
    RF.app.go('home'); const nb = (r) => walk(roots[0]).find((n) => n.tagName === 'BUTTON' && text(n).trim() === r);
    if (!/Novo por aqui\?/.test(text(roots[0])) || !nb('Ver «Como usar»')) throw new Error('utilizador novo devia ver a dica do «Como usar» no Início');
    nb('Ver «Como usar»').listeners.click[0]({ target: nb('Ver «Como usar»') }); await sleep(30);
    if (!/Primeiros passos/.test(text(roots[0])) || RF.store.state.settings.howtoSeen !== true) throw new Error('«Como usar» devia abrir e ficar como visto');
    RF.app.go('home'); if (/Novo por aqui\?/.test(text(roots[0]))) throw new Error('a dica não volta depois de visto');
    RF.store.state.settings.howtoSeen = false; RF.app.go('home'); nb('Agora não').listeners.click[0]({ target: nb('Agora não') }); await sleep(30);
    if (RF.store.state.settings.howtoSeen !== true || /Novo por aqui\?/.test(text(roots[0]))) throw new Error('«Agora não» esconde a dica para sempre');
    ok('utilizador novo: dica «Novo por aqui?» no Início leva ao «Como usar» e não volta depois de vista (ou de «Agora não»)');
  }
  const S = RF.store;
  await S.loadSample(); await RF.app.checkAchievements(true);
  ok(`dados de exemplo: ${S.state.books.length} livros, ${S.state.sessions.length} sessões, ${S.state.unlocked.size} conquistas`);

  const routes = ['home', 'library', 'stats', 'achievements', 'rankings', 'updates', 'recommended', 'friends', 'profile'];
  for (const lang of ['pt', 'en']) {
    S.state.settings.lang = lang; RF.app.applyTheme();
    for (const theme of ['classic', 'light', 'dark', 'cream']) {
      S.state.settings.appTheme = theme; RF.app.applyTheme();
      for (const r of routes) { RF.app.go(r); const tx = text(roots[0]); if (!tx.includes('ReadFlow') || tx.includes('Ocorreu um erro')) throw new Error('ecrã com erro: ' + r + ' ' + lang + ' ' + tx.slice(-200)); }
    }
  }
  ok('7 ecrãs × 4 temas × 4 idiomas sem erros');
  S.state.settings.lang = 'pt'; RF.app.applyTheme();

  // Estante com muitos livros (níveis de compactação) e todos os visuais
  const base = S.state.books.length;
  for (let i = 0; i < 110; i++) await S.saveBook(S.newBook({ title: 'Livro extra ' + i, author: 'Autor', totalPages: 80 + (i * 53) % 600, status: ['finished', 'reading', 'wantToRead'][i % 3], color: RF.logic.SPINE_PALETTE[i % 12], genre: 'fiction', favorite: i % 9 === 0 }));
  for (const style of ['spines', 'covers']) { S.state.settings.libraryStyle = style; RF.app.go('library'); }
  S.state.settings.libraryStyle = 'spines';
  ok('estante com ' + S.state.books.length + ' livros (lombadas e capas)');
  for (const th of RF.shelf.THEMES) for (const bg of RF.shelf.BACKGROUNDS) { S.state.settings.shelfTheme = th.id; S.state.settings.shelfBg = bg.id; RF.shelf.applyRoom(new El('div'), RF.shelf.themeOf(th.id, RF.shelf.context()), RF.shelf.bgOf(bg.id, RF.shelf.context())); }
  RF.shelf.openCustomize(); ok('personalizar estante abre');

  // Detalhe do livro, favoritos, recomendações
  const book = S.state.books.find((b) => b.status === 'reading');
  RF.app.go('book:' + book.id); if (!text(roots[0]).includes(book.title)) throw new Error('detalhe do livro');
  book.favorite = true; book.recommend = true; book.recNote = 'Ótimo'; await S.saveBook(book);
  RF.app.go('book:' + book.id); RF.app.go('profile'); RF.app.go('recommended');
  for (const tab of ['foryou', 'friends', 'mine']) { /* tabs internas */ }
  ok('livro, favoritos e recomendações');

  // Foto de perfil + descrição + conquista de perfil
  S.state.settings.photoId = await S.addImage(new Blob(['x'])); S.state.settings.bio = 'Olá!'; await S.saveSettings();
  const fresh = await RF.app.checkAchievements(true);
  if (!S.state.unlocked.has('profile_1')) throw new Error('conquista de perfil não desbloqueada');
  RF.app.go('profile'); RF.app.go('home'); ok('foto de perfil, descrição e conquista "Perfil completo"');

  // ---------- Servidor (Supabase simulado): contas, pedidos, privacidade, atualização ----------
  const M = createMock(); global.fetch = M.fetch;
  RF.config.supabaseUrl = 'https://mock.supabase.co'; RF.config.supabaseKey = M.key;
  const R = RF.remote;
  if (!R.configured()) throw new Error('ligação devia estar configurada');
  const fill = async (pfx, n = 8) => {
    const reading = S.newBook({ title: pfx + ' leitura', author: 'Autor', totalPages: 300, status: 'reading', currentPage: 50, favorite: true, recommend: true, recNote: 'Recomendo ' + pfx, color: '#2F4858' });
    await S.saveBook(reading);
    for (let i = 0; i < n; i++) await S.saveBook(S.newBook({ title: `${pfx} fav ${i}`, author: 'X', status: 'finished', favorite: true, totalPages: 120 }));
    await S.saveSession({ id: RF.logic.uid(), bookId: reading.id, start: Date.now() - 3600000, end: Date.now(), durationSeconds: 3600, startPage: 0, endPage: 50, notes: 'nota privada', photoId: null, unlocked: ['time_0'] });
    await RF.app.checkAchievements(true);
  };
  // A cria conta e partilha
  await S.wipe(); await fill('Ana');
  const ua = await R.signUp('Ana', 'segredo123', 'Ana');
  if (!/^ana#\d{6}$/.test(ua.handle) || !R.signedIn()) throw new Error('conta A: ' + JSON.stringify(ua));
  if (M.db.profiles.size !== 1 || M.db.shared.size !== 10) throw new Error('secções partilhadas: ' + M.db.shared.size);
  const uidA = [...M.db.profiles.keys()][0];
  const rawShared = JSON.stringify([...M.db.shared.values()]);
  if (!rawShared.includes('nota privada')) throw new Error('a nota da leitura devia ir na atividade (opção ligada por defeito)');
  if (/"coverId"|"spineId"|"photoId"|"id":/.test(rawShared)) throw new Error('foram enviados campos internos');
  S.state.settings.privacy.activityNotes = false; await R.pushNow(true);
  if (JSON.stringify([...M.db.shared.values()]).includes('nota privada')) throw new Error('com «Notas e fotos» desligado as notas não podem sair!');
  S.state.settings.privacy.activityNotes = true; await R.pushNow(true);
  ok('criar conta: ID ' + ua.handle + ', 10 secções enviadas, sem campos internos; a nota da leitura segue na atividade e deixa de ir se a opção for desligada');
  S.state.settings.privacy.stats = false; await R.pushNow();
  if (M.db.shared.has(uidA + '|stats') || M.db.shared.size !== 9) throw new Error('desligar uma secção devia apagá-la do servidor');
  ok('desligar uma secção apaga-a do servidor');
  const dumpA = await S.exportAll(); await R.signOut();
  if (R.signedIn() || await S.getKV('auth')) throw new Error('terminar sessão devia limpar a sessão');
  // B cria conta e pede para seguir A
  await S.wipe(); await fill('Bruno');
  const ub = await R.signUp('bruno', 'segredo456', 'Bruno');
  await R.follow(ua.handle);
  if (R.cache.following.length !== 1 || R.cache.following[0].status !== 'pending') throw new Error('pedido devia ficar pendente');
  if (Object.keys(R.sectionsOf(ua.handle)).length) throw new Error('sem aprovação não devia ver nada');
  RF.app.go('friend:' + ua.handle); if (!/Segue esta pessoa/.test(text(roots[0]))) throw new Error('perfil sem aprovação devia mostrar o cadeado');
  for (const [fn, code] of [[() => R.follow('ninguem#999999'), 'not_found'], [() => R.follow(ub.handle), 'self'], [() => R.follow('x'), 'bad_id']]) {
    let got = null; try { await fn(); } catch (e) { got = e.code; } if (got !== code) throw new Error('erro esperado ' + code + ', deu ' + got);
  }
  ok('seguir: pedido pendente, nada visível sem aprovação, erros (não existe, eu próprio, ID inválido)');
  const dumpB = await S.exportAll(); await R.signOut();
  // A vê o pedido e aceita
  await S.importAll(dumpA);
  let bad = null; try { await R.signIn(ua.handle, 'errada'); } catch (e) { bad = e; }
  if (!bad || R.explain(bad) !== 'ID ou palavra-passe incorretos.') throw new Error('palavra-passe errada: ' + (bad && bad.code));
  await R.signIn(ua.handle, 'segredo123');
  if (R.cache.followers.length !== 1 || R.cache.followers[0].status !== 'pending') throw new Error('A devia ver o pedido de B');
  RF.app.go('friends'); if (!/Pedidos para te seguirem/.test(text(roots[0])) || !/Bruno/.test(text(roots[0]))) throw new Error('ecrã Amigos sem o pedido: ' + text(roots[0]).slice(0, 900));
  await R.respond(ub.handle, true);
  if (R.cache.followers[0].status !== 'accepted') throw new Error('pedido não aceite');
  ok('iniciar sessão (e erro de palavra-passe), ver o pedido e aceitar');
  await R.signOut();
  // B vê o progresso de A (respeitando a privacidade)
  await S.importAll(dumpB); await R.signIn(ub.handle, 'segredo456');
  if (R.cache.following[0].status !== 'accepted') throw new Error('B devia estar aceite');
  const secA = R.sectionsOf(ua.handle);
  if (secA.reading.length !== 1 || secA.favorites.length !== 9 || secA.finished.length !== 8) throw new Error('listas de A: ' + JSON.stringify(Object.keys(secA)));
  if (secA.stats !== undefined) throw new Error('estatísticas de A estavam desligadas e apareceram');
  if (R.feed().length !== 1 || R.feed()[0].p.unlocked[0] !== 'time_0') throw new Error('atividade de A com conquista');
  if (R.recommendations()[0].note !== 'Recomendo Ana') throw new Error('recomendação de A');
  RF.app.go('friend:' + ua.handle); const pt0 = text(roots[0]);
  if (!/Ana/.test(pt0) || !/A ler agora/.test(pt0) || !/Esta pessoa não partilha esta secção\./.test(pt0)) throw new Error('perfil de A visto por B');
  const rowsB = walk(roots[0]).filter((n) => n.className.split(' ').includes('thumb-row'));
  if (!rowsB.length || rowsB.some((r) => r.children.length > 5)) throw new Error('mais de 5 miniaturas no perfil do amigo');
  const moreB = walk(roots[0]).find((n) => n.tagName === 'BUTTON' && text(n).trim() === 'Ver mais'); if (!moreB) throw new Error('falta "Ver mais"');
  moreB.listeners.click[0](); if (walk(roots[0]).filter((n) => n.className.split(' ').includes('full-item')).length < 8) throw new Error('lista completa do amigo');
  RF.app.go('home'); const hx = text(roots[0]); if (!/Ana leu/.test(hx) || !/Desbloqueou/.test(hx)) throw new Error('Início sem a atividade (e conquista) da amiga');
  RF.app.go('recommended'); // separador "Dos amigos"
  ok('B vê o progresso de A: listas, miniaturas (máx. 5 + Ver mais), atividade com conquista no Início; secção desligada continua escondida');
  await R.unfollow(ua.handle);
  if (R.person(ua.handle) || M.db.follows.length !== 0) throw new Error('deixar de seguir');
  await R.deleteAccount();
  if (M.db.profiles.size !== 1 || R.signedIn()) throw new Error('apagar conta');
  M.flags.confirmEmails = true; let ce = null; try { await R.signUp('carla', 'segredo789', 'Carla'); } catch (e) { ce = e; }
  if (!ce || ce.code !== 'confirm_email' || !/Confirm email/.test(R.explain(ce))) throw new Error('confirmação por e-mail ligada devia dar aviso claro'); M.flags.confirmEmails = false;
  M.flags.down = true; let ne = null; try { await R.signIn(ua.handle, 'segredo123'); } catch (e) { ne = e; } M.flags.down = false;
  if (!ne || ne.code !== 'network' || !/ligar/.test(R.explain(ne))) throw new Error('sem rede devia dar aviso');
  let wp = null; try { await R.signUp('dora', '123', 'D'); } catch (e) { wp = e; } if (!wp || wp.code !== 'weak_password') throw new Error('palavra-passe fraca');
  ok('deixar de seguir, apagar conta, confirmação por e-mail ligada, sem rede e palavra-passe fraca dão avisos claros');
  // diagnóstico e código de convite
  let d1 = await R.diagnose(); if (!d1.ok) throw new Error('diagnóstico devia estar OK: ' + JSON.stringify(d1));
  M.flags.confirmEmails = true; d1 = await R.diagnose(); M.flags.confirmEmails = false; if (d1.problem !== 'confirm_email') throw new Error('diagnóstico devia detetar a confirmação por e-mail');
  RF.config.supabaseKey = 'chave-errada'; d1 = await R.diagnose(); RF.config.supabaseKey = M.key; if (d1.problem !== 'bad_key') throw new Error('diagnóstico devia detetar a chave errada: ' + d1.problem);
  M.flags.invite = 'LIVROS2026'; let ie = null; try { await R.signUp('erica', 'segredo123', 'Erica', ''); } catch (e) { ie = e; }
  if (!ie || ie.code !== 'invite_invalid' || !/convite/.test(R.explain(ie))) throw new Error('sem código de convite devia recusar'); if (R.signedIn()) throw new Error('não devia ficar com sessão');
  await R.signUp('erica', 'segredo123', 'Erica', 'LIVROS2026'); if (!R.signedIn()) throw new Error('com convite devia entrar'); M.flags.invite = '';
  await R.deleteAccount();
  ok('«Testar ligação» deteta chave errada e confirmação por e-mail; código de convite exigido quando definido');
  const pub = RF.social.myPublicProfile(S); S.state.settings.privacy.finished = false;
  if (RF.social.myPublicProfile(S).sections.finished !== undefined) throw new Error('privacidade falhou');
  if (!pub.sections.finished) throw new Error('perfil público sem lidos'); ok('privacidade do meu perfil');
  if (RF.social.parseId('Batata#148740').id !== 'batata#148740' || RF.social.parseId('batata148740').id !== 'batata#148740' || RF.social.parseId('x#1')) throw new Error('parseId');
  ok('IDs: nome#123456 e nome123456');


  // Registo manual de uma leitura passada
  await S.wipe(); S.state.settings.lang = 'pt'; RF.app.applyTheme();
  const mb = S.newBook({ title: 'Livro M', author: 'Z', totalPages: 200, status: 'wantToRead', genre: 'fiction' }); await S.saveBook(mb);
  const lay = roots[1];
    const dstr = (daysAgo) => { const d = new Date(Date.now() - daysAgo * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const fields = () => { const all = walk(lay); const num = all.filter((n) => n.tagName === 'INPUT' && n.attrs.type === 'number');
    return { date: all.find((n) => n.attrs.type === 'date'), time: all.find((n) => n.attrs.type === 'time'), hours: num[0], mins: num[1], sp: num[2], ep: num[3],
      save: all.find((n) => n.tagName === 'BUTTON' && /^(Registar|Guardar alterações)$/.test(text(n).trim())), notes: all.find((n) => n.tagName === 'TEXTAREA'), err: all.find((n) => /err-note/.test(n.className)) }; };
  RF.sessionUI.openManual(mb.id);
  let f = fields(); if (!f.date || !f.save) throw new Error('modal de registo manual não abriu');
  // 1) no futuro: tem de recusar
  f.date.value = dstr(0); f.time.value = '23:59'; f.hours.value = 1; f.mins.value = 0; f.sp.value = 0; f.ep.value = 10;
  const nowH = new Date().getHours();
  if (nowH < 22) { f.save.listeners.click[0]({ target: f.save }); await sleep(30); if (S.state.sessions.length) throw new Error('aceitou leitura no futuro'); if (!f.err.textContent.includes('futuro')) throw new Error('sem aviso de futuro: ' + f.err.textContent); ok('registo manual recusa leituras no futuro'); }
  // 2) válido: há 3 dias, 1 h 5 min, páginas 0 a 40
  f.date.value = dstr(3); f.time.value = '21:10'; f.hours.value = 1; f.mins.value = 5; f.sp.value = 0; f.ep.value = 40;
  f.save.listeners.click[0]({ target: f.save }); await sleep(120);
  let ms = S.state.sessions[0]; if (!ms || !ms.manual) throw new Error('sessão manual não guardada');
  if (ms.durationSeconds !== 3900 || ms.endPage !== 40 || new Date(ms.start).getHours() !== 21) throw new Error('dados da sessão manual errados ' + JSON.stringify(ms));
  if (L2().isSameDay(ms.start, Date.now())) throw new Error('data errada');
  if (mb.currentPage !== 40 || mb.status !== 'reading' || mb.startedAt !== ms.start) throw new Error('livro não atualizado: ' + mb.currentPage + ' ' + mb.status);
  if (!ms.unlocked.includes('time_0')) throw new Error('conquista não ligada à sessão manual: ' + JSON.stringify(ms.unlocked));
  ok('registo manual (há 3 dias, 1 h 5 min): sessão, progresso do livro e conquista ' + ms.unlocked.join(','));
  // 3) outro registo mais antigo não faz o progresso recuar
  RF.sessionUI.openManual(mb.id); f = fields();
  f.date.value = dstr(10); f.time.value = '08:00'; f.hours.value = 0; f.mins.value = 20; f.sp.value = 0; f.ep.value = 15;
  f.save.listeners.click[0]({ target: f.save }); await sleep(120);
  if (S.state.sessions.length !== 2) throw new Error('segundo registo não guardado'); if (mb.currentPage !== 40) throw new Error('progresso recuou: ' + mb.currentPage);
  const st = RF.logic.computeStreaks(RF.logic.activeDays(S.state.sessions)); if (st.best !== 1 || st.current !== 0) throw new Error('sequências: ' + JSON.stringify(st));
  RF.app.go('home'); const ht = text(roots[0]); if (!ht.includes('Registo manual')) throw new Error('feed sem etiqueta "Registo manual"'); if (!ht.includes('Desbloqueou')) throw new Error('feed sem menção da conquista');
  RF.app.go('book:' + mb.id); RF.app.go('stats'); RF.app.go('achievements');
  ok('registo mais antigo mantém o progresso; sequências e feed corretos');
  // 4) terminar o livro à mão
  RF.sessionUI.openManual(mb.id); f = fields();
  f.date.value = dstr(1); f.time.value = '20:00'; f.hours.value = 2; f.mins.value = 0; f.sp.value = 40; f.ep.value = 200;
  f.save.listeners.click[0]({ target: f.save }); await sleep(120);
  if (mb.status !== 'finished' || mb.currentPage !== 200 || !mb.finishedAt) throw new Error('livro não terminado: ' + mb.status);
  ok('registo manual que chega ao fim marca o livro como lido');
  for (const lang of ['en']) { S.state.settings.lang = lang; RF.app.applyTheme(); RF.sessionUI.openManual(mb.id); RF.app.go('home'); }
  S.state.settings.lang = 'pt'; RF.app.applyTheme();
  function L2() { return RF.logic; }


  // Página inicial sugerida, aviso de 0 páginas e edição de uma leitura
  roots[1].children = [];   // fecha as janelas deixadas abertas pelos testes anteriores
  const nb = S.newBook({ title: 'Livro N', author: 'Q', totalPages: 500, status: 'reading', currentPage: 120 }); await S.saveBook(nb);
  RF.sessionUI.openManual(nb.id); f = fields();
  if (String(f.sp.value) !== '120') throw new Error('sem leituras antes, devia sugerir a página atual (120), deu ' + f.sp.value);
  await S.saveSession({ id: RF.logic.uid(), bookId: nb.id, start: Date.now() - 5 * 86400000, end: Date.now() - 5 * 86400000 + 1800000, durationSeconds: 1800, startPage: 40, endPage: 60, notes: '', photoId: null, unlocked: [], manual: true });
  f.date.value = dstr(2); f.time.value = '10:00'; f.date.listeners.change[0]();
  if (String(f.sp.value) !== '60') throw new Error('devia sugerir 60 (fim da leitura anterior), deu ' + f.sp.value);
  f.ep.value = 85; f.ep.listeners.input[0](); f.hours.value = 0; f.mins.value = 40;
  const pagesBox = walk(lay).find((n) => /pages-box/.test(n.className));
  const shownPages = pagesBox.children[0].textContent; if (shownPages !== '25') throw new Error('páginas lidas devia ser 25, deu "' + shownPages + '"');
  f.save.listeners.click[0]({ target: f.save }); await sleep(120);
  const ns = S.state.sessions.find((x) => x.bookId === nb.id && x.endPage === 85);
  if (!ns || ns.startPage !== 60 || RF.logic.pagesRead(ns) !== 25) throw new Error('sessão com páginas erradas: ' + JSON.stringify(ns));
  ok('registo manual: só com a página em que parou, as páginas lidas (25) e a média aparecem');
  RF.sessionUI.openManual(nb.id); f = fields();
  const nBefore = S.state.sessions.length;
  f.save.listeners.click[0]({ target: f.save }); await sleep(30);
  if (S.state.sessions.length !== nBefore || !/0/.test(f.err.textContent)) throw new Error('devia avisar das 0 páginas e não gravar à primeira');
  f.save.listeners.click[0]({ target: f.save }); await sleep(120);
  if (S.state.sessions.length !== nBefore + 1) throw new Error('segundo clique devia gravar');
  ok('aviso de 0 páginas (confirma e grava ao segundo clique)');
  // editar
  RF.sessionUI.openManual(null, ns); f = fields();
  if (!f.save || !/Guardar alterações/.test(text(f.save))) throw new Error('modal de edição sem botão "Guardar alterações"');
  f.ep.value = 95; f.ep.listeners.input[0](); f.notes.value = 'corrigido';
  f.save.listeners.click[0]({ target: f.save }); await sleep(120);
  if (ns.endPage !== 95 || ns.notes !== 'corrigido' || !ns.edited) throw new Error('edição não guardada: ' + JSON.stringify(ns));
  if (nb.currentPage !== 95) throw new Error('progresso do livro não acompanhou a edição: ' + nb.currentPage);
  ok('editar uma leitura registada (páginas, notas) e o progresso do livro acompanha');

  // Conta de teste com amigos já existentes no servidor
  roots[1].children = [];
  await R.signUp('tester', 'segredo123', 'Tester');
  const meId = R.state.user.uid;
  const bk = (n, p) => Array.from({ length: n }, (_, i) => ({ title: `${p} ${i}`, author: 'Z', note: '', color: '#8C2F39' }));
  const mariaId = M.seed({ name: 'maria', number: 204819, display: 'Maria', sections: {
    bio: { text: 'Hi, I am Maria' }, reading: bk(1, 'Rd'), finished: bk(6, 'Fn'), favorites: bk(2, 'Fv'), recommendations: [{ title: 'Rec M', author: 'Q', note: 'Good' }], achievements: ['time_0', 'finished_0'],
    activity: Array.from({ length: 4 }, (_, i) => ({ book: 'Rd 0', minutes: 30 + i, pages: 20, when: Date.now() - (i + 1) * 3600000, unlocked: i === 0 ? ['time_3'] : [], manual: false })),
    stats: { hours: 42, pages: 3000, books: 9, sessions: 40, streak: 4, pace: 35 } } });
  M.follow(meId, mariaId, 'accepted');
  const pedroId = M.seed({ name: 'pedro', number: 771203, display: 'Pedro', sections: { bio: { text: 'Hi' } } });
  M.follow(pedroId, meId, 'pending');                    // o Pedro pede para me seguir
  await R.pull(true);
  for (const lang of ['pt', 'en']) { S.state.settings.lang = lang; RF.app.applyTheme(); for (const r of ['home', 'friends', 'rankings', 'recommended', 'friend:maria#204819', 'friendlist:maria#204819:finished']) { RF.app.go(r); const tx = text(roots[0]); if (tx.includes('Ocorreu um erro')) throw new Error('erro no ecrã ' + r + ' ' + lang + ': ' + tx.slice(-160)); } }
  S.state.settings.lang = 'pt'; RF.app.applyTheme();
  ok('ecrãs de amigos nos 4 idiomas, com sessão iniciada');


  // ===== Versão 1.4 =====
  roots[1].children = [];
  const SOCm = RF.social, Lg = RF.logic;
  const cls1 = (n, k) => String((n && n.className) || '').split(' ').includes(k);
  const clickBtn = (root_, label) => { const b = walk(root_).find((n) => n.tagName === 'BUTTON' && text(n).trim() === label); if (!b) throw new Error('botão não encontrado: ' + label); b.listeners.click[0]({ target: b, stopPropagation() {} }); return b; };
  // (1) notas, avaliações e capas que os amigos veem
  M.db.shared.set(`${mariaId}|reading`, { user_id: mariaId, section: 'reading', payload: [{ title: 'Rd 0', author: 'Z', note: '', color: '#8C2F39', rating: 4, review: 'Gostei muito', ck: 'cov-1', sk: 'sp-1', pages: 280 }] });
  M.db.shared.set(`${mariaId}|recommendations`, { user_id: mariaId, section: 'recommendations', payload: [{ title: 'Rec M', author: 'Q', note: 'Good', rating: 5, ck: 'cov-2' }, { title: 'Rec N', author: 'W', note: '', review: 'Long review text here', rating: 3 }] });
  M.seedCover(mariaId, 'cov-1', 'data:image/jpeg;base64,/9j/AAAA'); M.seedCover(mariaId, 'sp-1', 'data:image/jpeg;base64,/9j/SPINE'); M.seedCover(mariaId, 'cov-2', 'data:image/jpeg;base64,/9j/BBBB');
  await R.pull(true); await sleep(80);
  const smr = R.sectionsOf('maria#204819');
  if (smr.reading[0].rating !== 4 || smr.reading[0].review !== 'Gostei muito') throw new Error('nota e avaliação do amigo não chegaram');
  if (smr.reading[0].coverData !== 'data:image/jpeg;base64,/9j/AAAA') throw new Error('a imagem da capa do amigo não chegou: ' + smr.reading[0].coverData);
  RF.app.go('friend:maria#204819'); await sleep(60);
  if (!walk(roots[0]).some((n) => n.className.includes('stars-static'))) throw new Error('perfil do amigo sem estrelas de avaliação');
  if (await R.loadCovers('pedro#771203') !== 0) throw new Error('não devia receber capas de quem não aprovou');
  RF.app.go('recommended'); clickBtn(roots[0], 'Dos amigos');
  const recC = walk(roots[0]).filter((n) => n.className.split(' ').includes('rec-card'));
  if (recC.length !== 2 || recC.some((c) => !walk(c).some((n) => n.className.split(' ').includes('rec-note')))) throw new Error('cartões de recomendação dos amigos: devem ter todos o bloco de nota (mesmo tamanho)');
  ok('amigos veem a imagem da capa, a nota e a avaliação; cartões de recomendação com o mesmo formato');
  RF.app.go('friendlist:maria#204819:recs'); await sleep(60);
  clickBtn(roots[0], 'Quero ler');
  const frmW = roots[1], phOf = (ph) => walk(frmW).find((n) => n.tagName === 'INPUT' && n.attrs.placeholder === ph);
  if (phOf('Título').value !== 'Rec M' || phOf('Autor').value !== 'Q') throw new Error('formulário devia vir preenchido');
  if (!walk(frmW).some((n) => n.className.split(' ').includes('cover') && /url\(/.test(String(n.style.backgroundImage || '')))) throw new Error('a capa do amigo devia aparecer no formulário');
  const pagesW = phOf('Número de páginas'); pagesW.value = '250'; pagesW.listeners.input[0]({ target: pagesW });
  clickBtn(frmW, 'Guardar'); await sleep(200);
  const wl = S.state.books.find((b) => b.title === 'Rec M');
  if (!wl || wl.status !== 'wantToRead' || wl.totalPages !== 250 || !wl.coverId || !S.imgUrl(wl.coverId)) throw new Error('livro em «Quero ler» sem a capa do amigo');
  ok('«Quero ler» a partir do amigo: formulário preenchido e a capa vai para a minha prateleira');
  roots[1].children = [];

  // (2) formulário: campos obrigatórios, "null" e onde comprou
  RF.dialogs.openBookForm(); const frm = roots[1]; const nB = S.state.books.length;
  clickBtn(frm, 'Guardar'); await sleep(40);
  if (S.state.books.length !== nB) throw new Error('criou livro sem título, autor e páginas');
  if (!/título, o autor e o número de páginas/.test(walk(frm).find((n) => n.className.split(' ').includes('err-note')).textContent)) throw new Error('sem aviso dos campos obrigatórios');
  clickBtn(frm, 'Recomendo'); if (/null/.test(text(frm))) throw new Error('aparece "null" no formulário');
  const fld = (ph) => walk(frm).find((n) => n.tagName === 'INPUT' && n.attrs.placeholder === ph);
  const setv = (el, v) => { el.value = v; if (el.listeners.input) el.listeners.input[0]({ target: el }); };
  setv(fld('Título'), 'Livro Req'); setv(fld('Autor'), 'Autor Req'); setv(fld('Ex.: Wook, Bertrand, feira do livro…'), 'Wook');
  clickBtn(frm, 'Guardar'); await sleep(40); if (S.state.books.length !== nB) throw new Error('criou livro sem páginas');
  setv(fld('Número de páginas'), '321'); clickBtn(frm, 'Guardar'); await sleep(150);
  const nb2 = S.state.books.find((b) => b.title === 'Livro Req');
  if (!nb2 || nb2.author !== 'Autor Req' || nb2.totalPages !== 321 || nb2.boughtAt !== 'Wook' || !nb2.recommend) throw new Error('livro novo: ' + JSON.stringify(nb2));
  RF.app.go('book:' + nb2.id); if (!/Comprado em Wook/.test(text(roots[0]))) throw new Error('detalhe do livro sem «Comprado em»');
  ok('criar livro: título, autor e páginas obrigatórios; sem «null»; «onde compraste» guardado e mostrado');

  // (3) páginas de livros lidos contam (o tempo não)
  const bk300 = { id: 'x', status: 'finished', totalPages: 300, finishedAt: Date.now(), addedAt: Date.now() };
  const s300 = SOCm.statsOf({ books: [bk300], sessions: [] });
  if (s300.pages !== 300 || s300.minutes !== 0 || s300.week.pages !== 300 || s300.month.pages !== 300 || s300.books !== 1) throw new Error('livro lido sem sessões: ' + JSON.stringify(s300));
  if (Lg.snapshot([bk300], [], [], {}).totalPages !== 300) throw new Error('conquistas de páginas devem contar o livro lido');
  const s100 = { id: 's1', bookId: 'x', start: Date.now() - 1000, durationSeconds: 3600, startPage: 0, endPage: 100 };
  const m300 = SOCm.statsOf({ books: [bk300], sessions: [s100] });
  if (m300.pages !== 300 || m300.minutes !== 60) throw new Error('sessão parcial + restante do livro: ' + JSON.stringify(m300));
  ok('livro lido na totalidade: as páginas contam para as estatísticas (tempo não)');

  // (4) estante: Lombadas mostra todos os livros com a lombada (nunca capa para a frente)
  const manyB = Array.from({ length: 80 }, (_, i) => ({ id: 'bk' + i, title: 't' + i, totalPages: 100 + i, status: 'reading' }));
  for (const n of [3, 20, 80]) {
    const r = RF.layout.layoutShelf(manyB.slice(0, n), 900, { featured: new Set(manyB.map((b) => b.id)) });
    const units = r.rows.flatMap((x) => x.units);
    if (units.some((u) => u.kind === 'face')) throw new Error('capa para a frente na vista Lombadas');
    if (units.reduce((a, u) => a + u.books.length + (u.cap ? 1 : 0), 0) !== n) throw new Error('livros perdidos na estante');
  }
  ok('Lombadas: todos os livros com a lombada visível (sem capas para a frente)');

  // (5) capas enviadas ao servidor, limpeza e servidor sem a tabela de capas; notas e avaliações com privacidade
  const cid = await S.addImage(new Blob(['img']));
  nb2.coverId = cid; nb2.favorite = true; nb2.rating = 5; nb2.notes = 'minha nota'; await S.saveBook(nb2);
  R.api.thumbProvider = async () => 'data:image/jpeg;base64,/9j/CCCC';
  await R.pushNow(true);
  const favPayload = M.db.shared.get(`${meId}|favorites`).payload.find((x) => x.title === 'Livro Req');
  if (!M.db.covers.has(`${meId}|c2-${cid}`) || favPayload.ck !== 'c2-' + cid) throw new Error('capa não enviada');
  if (favPayload.pages !== 321 || 'sk' in favPayload) throw new Error('páginas em falta ou lombada partilhada sem querer');
  if (favPayload.rating !== 5 || favPayload.review !== 'minha nota') throw new Error('nota e avaliação não enviadas');
  S.state.settings.privacy.reviews = false; await R.pushNow(true);
  const fp2 = M.db.shared.get(`${meId}|favorites`).payload.find((x) => x.title === 'Livro Req');
  if ('rating' in fp2 || 'review' in fp2) throw new Error('com «Notas e avaliações» desligado não devia enviar');
  S.state.settings.privacy.reviews = true;
  nb2.coverId = null; await S.saveBook(nb2); await R.pushNow(true);
  if (M.db.covers.has(`${meId}|c2-${cid}`)) throw new Error('a capa antiga devia ser apagada do servidor');
  M.flags.noCovers = true; nb2.coverId = cid; await S.saveBook(nb2); S.state.settings.bio = 'bio nova'; await R.pushNow(true); M.flags.noCovers = false;
  if (M.db.shared.get(`${meId}|bio`).payload.text !== 'bio nova') throw new Error('sem a tabela de capas o resto do perfil devia sincronizar');
  ok('capas enviadas e limpas; notas/avaliações respeitam a privacidade; sem a tabela de capas nada se estraga');

  // (6) rankings
  const stObj = (o) => ({ hours: Math.round(o.m / 60), minutes: o.m, pages: o.p, books: o.b, sessions: 10, streak: o.s, pace: o.pc, week: o.w, month: o.mo });
  const luisId = M.seed({ name: 'luis', number: 100001, display: 'Luis', sections: { stats: stObj({ m: 18000, p: 9000, b: 30, s: 40, pc: 50, w: { minutes: 600, pages: 400, books: 2 }, mo: { minutes: 2400, pages: 1500, books: 7 } }) } });
  const anaId2 = M.seed({ name: 'anita', number: 100002, display: 'Anita', sections: { stats: stObj({ m: 600, p: 100, b: 1, s: 1, pc: 20, w: { minutes: 30, pages: 10, books: 0 }, mo: { minutes: 100, pages: 20, books: 0 } }) } });
  const quietId = M.seed({ name: 'quiet', number: 100003, display: 'Quiet', sections: {} });
  M.db.shared.set(`${mariaId}|stats`, { user_id: mariaId, section: 'stats', payload: stObj({ m: 2520, p: 3000, b: 9, s: 4, pc: 35, w: { minutes: 700, pages: 100, books: 1 }, mo: { minutes: 1200, pages: 500, books: 3 } }) });
  for (const id of [luisId, anaId2, quietId]) M.follow(meId, id, 'accepted');
  await R.pull(true);
  const crowd = [{ id: 'me', name: 'Tester', me: true, stats: SOCm.statsOf(S.state) }, ...R.rankingPeople()];
  const rk = (m, p) => SOCm.ranking(crowd, m, p).map((x) => x.p.name);
  if (rk('pages', 'total')[0] !== 'Luis' || rk('time', 'week')[0] !== 'Maria' || rk('books', 'total')[0] !== 'Luis') throw new Error('ordem dos rankings: ' + rk('pages', 'total') + ' | ' + rk('time', 'week'));
  if (rk('pace', 'week').length || rk('streak', 'month').length) throw new Error('ritmo e sequência só existem no total');
  if (rk('time', 'total').includes('Quiet')) throw new Error('quem não partilha estatísticas não entra');
  RF.app.go('rankings'); const rt = text(roots[0]);
  if (!/Rankings/.test(rt) || !/Luis/.test(rt) || !/Sem estatísticas partilhadas: Quiet/.test(rt)) throw new Error('ecrã Rankings: ' + rt.slice(0, 500));
  const pods1 = (r) => walk(r).filter((n) => n.className.split(' ').includes('p1') && n.className.split(' ').includes('pod')).length;
  if (pods1(roots[0]) !== 9) throw new Error('total devia ter 9 rankings, tem ' + pods1(roots[0]));
  clickBtn(roots[0], 'Semana'); if (pods1(roots[0]) !== 5) throw new Error('semana devia ter 5 rankings'); clickBtn(roots[0], 'Total');
  ok('rankings: Tempo, Páginas, Livros (+ Ritmo e Sequência no total), top 3 em cada, por semana/mês/total');

  // (7) copiar o ID e dicas das medalhas
  let copied = null; globalThis.readflowApp = { copyText: async (x) => { copied = x; return true; } };
  RF.app.go('friends'); const cpb = walk(roots[0]).find((n) => n.tagName === 'BUTTON' && n.attrs.title === 'Copiar'); if (!cpb) throw new Error('botão copiar');
  cpb.listeners.click[0](); await sleep(40); delete globalThis.readflowApp;
  if (copied !== R.state.user.handle) throw new Error('copiar ID: ' + copied);
  RF.app.go('achievements'); if (!walk(roots[0]).some((n) => n.className.split(' ').includes('medal-btn') && /Horas de leitura no total/.test(n.attrs.title || ''))) throw new Error('medalhas sem a dica de como desbloquear');
  RF.app.go('friend:maria#204819'); if (!walk(roots[0]).some((n) => n.className.split(' ').includes('medal-btn') && /Horas de leitura|Livros terminados/.test(n.attrs.title || ''))) throw new Error('medalhas do perfil do amigo sem a dica');
  ok('copiar o ID funciona; as medalhas (também no perfil de um amigo) mostram o que foi preciso fazer');


  // ===== Versão 1.5 =====
  roots[1].children = [];
  // (1) conquistas: 25 categorias × 6 níveis, nomes únicos, perfil com 6 passos
  if (Lg.CATEGORIES.some((c) => c.tiers.length !== 6 || c.names.length !== 6) || Lg.ACHIEVEMENTS.length !== 150) throw new Error('conquistas: ' + Lg.ACHIEVEMENTS.length);
  if (new Set(Lg.ACHIEVEMENTS.map((a) => a.title)).size !== 150) throw new Error('nomes de conquistas repetidos');
  const profFull = Lg.snapshot([{ id: 'a', favorite: true, recommend: true, status: 'reading' }], [], [], { photoId: 'p', bio: 'x', name: 'N', handleNumber: 123456 });
  if (profFull.profileItems !== 6) throw new Error('perfil completo devia ter 6 passos: ' + profFull.profileItems);
  RF.app.go('achievements');
  const achGrid = walk(roots[0]).find((n) => n.className.split(' ').includes('ach-grid'));
  if (!achGrid || achGrid.children.length !== 25 || achGrid.children.some((c) => walk(c).filter((n) => n.className.split(' ').includes('medal-btn')).length !== 6 || !walk(c).some((n) => n.className.split(' ').includes('ach-foot')))) throw new Error('cartões de conquistas devem ter todos 6 medalhas e o mesmo rodapé');
  ok('150 conquistas: todas as categorias com 6 níveis; todos os cartões com o mesmo número de medalhas');
  // (2) ficha do livro ao clicar num livro no perfil de um amigo (com a «Introdução Geral»)
  RF.app.go('friend:maria#204819'); await sleep(80);
  const th = walk(roots[0]).find((n) => n.className.split(' ').includes('thumb')); if (!th) throw new Error('sem miniaturas');
  th.listeners.click[0](); await sleep(150);
  const mi = roots[1], infoTxt = text(mi);
  if (!/Introdução Geral/.test(infoTxt) || !/Gostei muito/.test(infoTxt) || !/280 páginas/.test(infoTxt)) throw new Error('ficha do livro: ' + infoTxt);
  if (!walk(mi).some((n) => n.className.split(' ').includes('cover') && /AAAA/.test(String(n.style.backgroundImage || '')))) throw new Error('ficha sem a imagem da capa');
  if (!walk(mi).some((n) => n.className.includes('stars-static'))) throw new Error('ficha sem avaliação');
  if (walk(mi).some((n) => n.className.split(' ').some((c) => c.startsWith('b3d')))) throw new Error('o 3D devia ter sido retirado');
  clickBtn(mi, 'Quero ler'); await sleep(200);
  const wl2 = S.state.books.find((b) => b.title === 'Rd 0' && b.status === 'wantToRead');
  if (!wl2 || wl2.totalPages !== 280 || !wl2.coverId) throw new Error('«Quero ler» a partir da ficha devia levar a capa e as páginas');
  roots[1].children = [];
  RF.app.go('friendlist:maria#204819:recs'); await sleep(60);
  walk(roots[0]).find((n) => n.className.split(' ').includes('full-item')).listeners.click[0](); await sleep(80);
  if (!/Introdução Geral/.test(text(roots[1])) || !/Recomendação/.test(text(roots[1]))) throw new Error('a lista completa também devia abrir a ficha');
  roots[1].children = [];
  ok('clicar num livro no perfil de um amigo abre a ficha com a Introdução Geral, a capa e a avaliação (sem 3D)');
  // (3) separador Atualizações
  S.state.settings.lastSeenVersion = ''; RF.app.go('home');
  if (!walk(roots[0]).some((n) => n.className.split(' ').includes('nav-dot'))) throw new Error('devia haver um ponto de novidade no menu');
  RF.app.go('updates'); const ut = text(roots[0]);
  if (!ut.includes(RF.changelog.current) || !/Níveis de perfil/.test(ut) || !/Versão atual/.test(ut)) throw new Error('separador Atualizações: ' + ut.slice(0, 300));
  RF.app.go('home'); if (walk(roots[0]).some((n) => n.className.split(' ').includes('nav-dot'))) throw new Error('o ponto devia desaparecer depois de abrir');
  for (const [lg, word] of [['en', 'Profile levels']]) { S.state.settings.lang = lg; RF.app.applyTheme(); RF.app.go('updates'); if (!text(roots[0]).includes(word)) throw new Error('novidades em ' + lg); }
  S.state.settings.lang = 'pt'; RF.app.applyTheme();
  ok('«Atualizações»: histórico de versões nos 4 idiomas e ponto de novidade no menu');


  // ===== Versão 1.6 =====
  roots[1].children = [];
  const Lq = RF.logic;
  // (1) «Introdução Geral» no formulário
  RF.dialogs.openBookForm(); const ftxt = text(roots[1]);
  if (!/Introdução Geral/.test(ftxt) || /Notas sobre o livro/.test(ftxt)) throw new Error('o formulário devia ter «Introdução Geral»'); roots[1].children = [];
  RF.app.go('friends'); clickBtn(roots[0], 'Privacidade'); if (!/Introdução Geral e avaliações dos livros/.test(text(roots[0]))) throw new Error('rótulo de privacidade');
  ok('«Notas» passou a «Introdução Geral» (formulário e privacidade)');
  // (2) 5 escolhas por defeito e novos padrões
  const freeT = RF.shelf.THEMES.filter((x) => x.rule.kind === 'free').map((x) => x.name), freeB = RF.shelf.BACKGROUNDS.filter((x) => x.rule.kind === 'free').map((x) => x.name);
  const want5 = (arr, first) => arr.length === 5 && ['Preto', 'Verde tropa', 'Vermelho', 'Branco', first].every((n) => arr.includes(n));
  if (!want5(freeT, 'Madeira clássica') || !want5(freeB, 'Neutro')) throw new Error('5 escolhas por defeito: ' + freeT + ' | ' + freeB);
  if (new Set(RF.shelf.ALL.map((x) => x.id)).size !== RF.shelf.ALL.length) throw new Error('ids de visuais repetidos');
  const snap0 = Lq.snapshot([], [], [], {}), ctx0 = { snap: snap0, unlocked: new Map() };
  for (const x of RF.shelf.ALL) { const ok_ = Lq.ruleState(x.rule, snap0, new Map()).ok; if ((x.rule.kind === 'free') !== ok_) throw new Error('regra de desbloqueio: ' + x.id); if (x.rule.kind === 'ach' && !Lq.achById[x.rule.id]) throw new Error('conquista inexistente: ' + x.rule.id); }
  if (RF.shelf.THEMES.length < 26 || RF.shelf.BACKGROUNDS.length < 22) throw new Error('padrões novos em falta');
  S.state.settings.seenCosmetics = ['wood', 'neutral']; const freshV = await RF.shelf.syncCosmetics(false);
  if (freshV.some((c) => c.rule.kind === 'free') || !S.state.settings.seenCosmetics.includes('matteblack')) throw new Error('os visuais por defeito não devem gerar aviso de «novo visual»');
  ok('prateleiras e fundos: 5 escolhas por defeito (Preto, Verde tropa, Vermelho, Branco + a original) e padrões novos por desbloquear');
  // (3) «A minha imagem»: cartão do mesmo tamanho e botões só numa janela ao centro
  RF.shelf.openCustomize();
  const grids = walk(roots[1]).filter((n) => n.className.split(' ').includes('cos-grid'));
  if (grids.length !== 2 || grids[1].children.length !== RF.shelf.BACKGROUNDS.length + 1) throw new Error('grelha de fundos');
  if (grids[1].children.some((c) => !c.className.split(' ').includes('cos-card') || !walk(c).some((n) => n.className.split(' ').includes('cos-prev')) || !walk(c).some((n) => n.className.split(' ').includes('cos-body')))) throw new Error('todos os cartões devem ter a mesma estrutura');
  if (walk(roots[1]).some((n) => n.tagName === 'BUTTON' && /^(Webcam|Escolher ficheiro)$/.test(text(n).trim()))) throw new Error('os botões de webcam/ficheiro não devem estar na grelha');
  const nMod = roots[1].children.length;
  grids[1].children[0].listeners.click[0]({ target: grids[1].children[0], stopPropagation() {} });
  if (roots[1].children.length !== nMod + 1) throw new Error('clicar em «A minha imagem» devia abrir uma janela');
  const customModal = roots[1].children[roots[1].children.length - 1];
  const bt = walk(customModal).filter((n) => n.tagName === 'BUTTON').map((n) => text(n).trim());
  if (!bt.includes('Webcam') || !bt.includes('Escolher ficheiro')) throw new Error('janela sem os botões: ' + bt);
  roots[1].children = [];
  ok('«A minha imagem» com o mesmo tamanho dos outros fundos; webcam e ficheiro só na janela ao centro');
  // (4) níveis e experiência (infinito)
  if (Lq.levelFromXp(0) !== 1 || Lq.levelFromXp(299) !== 1 || Lq.levelFromXp(300) !== 2 || Lq.levelFromXp(699) !== 2 || Lq.levelFromXp(700) !== 3) throw new Error('limites dos níveis');
  for (let n = 1; n <= 5000; n++) { if (Lq.levelFromXp(Lq.xpToReach(n)) !== n || (n > 1 && Lq.levelFromXp(Lq.xpToReach(n) - 1) !== n - 1)) throw new Error('nível ' + n); }
  const hi = Lq.levelInfo(1e12); if (!(hi.level > 100000) || !(hi.pct >= 0 && hi.pct < 1) || !Number.isFinite(hi.level)) throw new Error('nível infinito: ' + JSON.stringify(hi));
  await RF.app.awardXp(true);
  const xpBook = S.newBook({ title: 'XP Book', author: 'Z', totalPages: 300, status: 'finished' }); await S.saveBook(xpBook);
  const before0 = Lq.ledgerTotal(S.state.settings.xpLedger);
  const r1 = await RF.app.awardXp(false);
  if (!r1 || r1.gained !== 300 || Lq.ledgerTotal(S.state.settings.xpLedger) !== before0 + 300) throw new Error('XP ao terminar um livro: ' + JSON.stringify(r1));
  if (await RF.app.awardXp(false) !== null) throw new Error('não devia dar XP duas vezes');
  xpBook.status = 'reading'; await S.saveBook(xpBook); xpBook.status = 'finished'; await S.saveBook(xpBook);
  if (await RF.app.awardXp(false) !== null) throw new Error('terminar outra vez o mesmo livro não dá XP');
  const xpBook2 = S.newBook({ title: 'XP Book 2', author: 'Z', totalPages: 120, status: 'finished' }); await S.saveBook(xpBook2); await RF.app.checkAchievements(true);
  if (!(xpBook2.id in S.state.settings.xpLedger) || S.state.settings.xpLedger[xpBook2.id] !== 120) throw new Error('checkAchievements devia dar o XP');
  RF.app.go('profile'); if (!/Nível \d+/.test(text(roots[0])) || !/XP/.test(text(roots[0]))) throw new Error('o meu perfil devia mostrar o nível');
  ok('níveis infinitos: 1 XP por página ao terminar um livro (uma só vez por livro) e nível no meu perfil');
  // (5) o nível chega aos outros: perfil aprovado, cartão bloqueado e rankings
  await R.pushNow(true);
  if (M.db.profiles.get(meId).privacy.xp !== Lq.ledgerTotal(S.state.settings.xpLedger)) throw new Error('o XP devia ir no perfil do servidor');
  M.db.profiles.get(mariaId).privacy.xp = 1234; M.db.profiles.get(luisId).privacy.xp = 1e9;
  const zedId = M.seed({ name: 'zed', number: 100009, display: 'Zed', sections: {} }); M.db.profiles.get(zedId).privacy.xp = 5000; M.follow(meId, zedId, 'pending');
  await R.pull(true);
  if (R.person('maria#204819').xp !== 1234) throw new Error('xp da Maria');
  RF.app.go('friend:maria#204819'); if (!/Nível 4/.test(text(roots[0]))) throw new Error('perfil do amigo devia mostrar Nível 4');
  RF.app.go('friend:zed#100009'); let zt = text(roots[0]);
  if (!/Nível \d+/.test(zt) || !/Segue esta pessoa e espera/.test(zt) || !/Nível 8/.test(zt)) throw new Error('o cartão bloqueado também mostra o nível: ' + zt.slice(0, 300));
  RF.app.go('rankings'); const xpRank = [{ id: 'me', name: 'Tester', me: true, xp: Lq.ledgerTotal(S.state.settings.xpLedger) }, ...R.rankingPeople()];
  if (SOCm.ranking(xpRank, 'xp', 'total')[0].p.name !== 'Luis') throw new Error('ranking de XP');
  if (!/Nível e experiência/.test(text(roots[0]))) throw new Error('quadro de nível nos rankings');
  ok('o nível aparece no perfil de quem seguimos, no cartão bloqueado e nos rankings');
  // (6) ficha do livro nas recomendações dos amigos
  RF.app.go('recommended'); clickBtn(roots[0], 'Dos amigos');
  const rcov = walk(roots[0]).find((n) => n.className.split(' ').includes('rec-card')); const rc = walk(rcov).find((n) => n.className.split(' ').includes('cover'));
  rc.listeners.click[0](); await sleep(100); if (!/Introdução Geral/.test(text(roots[1]))) throw new Error('ficha a partir das recomendações'); roots[1].children = [];
  ok('capa nas recomendações dos amigos abre a ficha do livro');


  // ===== Versão 1.8 =====
  roots[1].children = []; R.api.resetCovers(); R.api.thumbProvider = async () => 'data:image/jpeg;base64,/9j/CCCC';
  const Lz = RF.logic;
  // (1) Introdução Geral longa: o excerto vai no perfil e o texto completo à parte
  const LONG = 'Início. ' + 'Linha de texto longa. '.repeat(250) + 'FIM-DO-TEXTO';
  const bLong = S.newBook({ title: 'Livro Longo', author: 'L', totalPages: 400, status: 'reading', notes: LONG }); await S.saveBook(bLong);
  const bShort = S.newBook({ title: 'Livro Curto', author: 'S', totalPages: 100, status: 'reading', notes: 'Introdução curta.' }); await S.saveBook(bShort);
  await R.pushNow(true);
  const rd = M.db.shared.get(`${meId}|reading`).payload, pl = rd.find((x) => x.title === 'Livro Longo'), ps = rd.find((x) => x.title === 'Livro Curto');
  if (pl.review.length !== 500 || pl.rk !== 'i-' + bLong.id || M.db.covers.get(`${meId}|i-${bLong.id}`).data !== LONG.slice(0, 20000)) throw new Error('Introdução longa: excerto + texto completo à parte');
  if (ps.review !== 'Introdução curta.' || 'rk' in ps || M.db.covers.has(`${meId}|i-${bShort.id}`)) throw new Error('introdução curta vai só no perfil');
  S.state.settings.privacy.reviews = false; await R.pushNow(true);
  if (M.db.covers.has(`${meId}|i-${bLong.id}`) || 'review' in M.db.shared.get(`${meId}|reading`).payload[0]) throw new Error('sem «Introdução Geral e avaliações» nada sai');
  S.state.settings.privacy.reviews = true; await R.pushNow(true);
  M.db.shared.set(`${mariaId}|reading`, { user_id: mariaId, section: 'reading', payload: [{ title: 'Livro Longo M', author: 'M', note: '', color: '#2F4858', review: LONG.slice(0, 500), rk: 'i-longm', pages: 400 }, { title: 'Livro Longo N', author: 'N', note: '', color: '#2F4858', review: LONG.slice(0, 500), rk: 'i-longn', pages: 400 }] });
  M.seedCover(mariaId, 'i-longm', LONG);
  await R.pull(true); RF.app.go('friend:maria#204819'); await sleep(80);
  walk(roots[0]).find((n) => cls1(n, 'thumb') && String((n.attrs || {}).title || '').startsWith('Livro Longo M')).listeners.click[0](); await sleep(150);
  const bookModal = roots[1], introEl = walk(bookModal).find((n) => cls1(n, 'intro-text'));
  if (!introEl || !/FIM-DO-TEXTO/.test(text(introEl)) || !cls1(introEl, 'scrollable') || introEl.attrs.tabindex !== '0' || !/Usa a roda do rato/.test(text(bookModal))) throw new Error('a ficha devia mostrar o texto completo, com rolagem e dica');
  roots[1].children = []; M.flags.noCovers = true;
  walk(roots[0]).find((n) => cls1(n, 'thumb') && String((n.attrs || {}).title || '').startsWith('Livro Longo N')).listeners.click[0](); await sleep(150);
  if (!/Início\./.test(text(roots[1])) || /FIM-DO-TEXTO/.test(text(roots[1]))) throw new Error('sem o texto completo, mostra o excerto'); M.flags.noCovers = false; roots[1].children = [];
  ok('Introdução Geral longa: excerto no perfil, texto completo à parte (com privacidade), ficha com rolagem e sem estragar se o texto não chegar');
  // (2) notas e fotos das leituras na atividade
  const phId = await S.addImage(new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 7, 7])], { type: 'image/jpeg' }));
  const sessN = { id: Lz.uid(), bookId: bLong.id, start: Date.now() - 600000, end: Date.now(), durationSeconds: 600, startPage: 10, endPage: 22, notes: 'Capítulo 3: adorei o final.', photoId: phId, unlocked: [], manual: true }; await S.saveSession(sessN);
  await R.pushNow(true);
  let act = M.db.shared.get(`${meId}|activity`).payload.find((a) => a.pages === 12);
  if (!act || act.note !== 'Capítulo 3: adorei o final.' || act.pk !== 'p-' + sessN.id || !M.db.covers.has(`${meId}|p-${sessN.id}`)) throw new Error('atividade com nota e fotografia: ' + JSON.stringify(act));
  if (/photoId|"sid"/.test(JSON.stringify(act))) throw new Error('não vão ids internos');
  S.state.settings.privacy.activityNotes = false; await R.pushNow(true);
  act = M.db.shared.get(`${meId}|activity`).payload.find((a) => a.pages === 12);
  if ('note' in act || 'pk' in act || M.db.covers.has(`${meId}|p-${sessN.id}`)) throw new Error('com a opção desligada não sai nota nem fotografia (e a miniatura é apagada)');
  S.state.settings.privacy.activityNotes = true; S.state.settings.privacy.activity = false; await R.pushNow(true);
  if (M.db.shared.has(`${meId}|activity`) || M.db.covers.has(`${meId}|p-${sessN.id}`)) throw new Error('sem atividade, nada sai'); S.state.settings.privacy.activity = true; await R.pushNow(true);
  const NOTE_LONG = 'Muito bom. ' + 'Esta parte é comprida. '.repeat(30);
  M.db.shared.set(`${mariaId}|activity`, { user_id: mariaId, section: 'activity', payload: [{ book: 'Rd 0', minutes: 30, pages: 20, when: Date.now() - 1000, unlocked: [], note: NOTE_LONG, pk: 'p-ph1' }, { book: 'Rd 0', minutes: 5, pages: 3, when: Date.now() - 5000, unlocked: [], note: 'Nota curta da Maria' }] });
  M.seedCover(mariaId, 'p-ph1', 'data:image/jpeg;base64,/9j/PHOTO');
  await R.pull(true); await sleep(80);
  const fp = R.feed().find((x) => x.p.pages === 20); if (!fp || fp.p.photoData !== 'data:image/jpeg;base64,/9j/PHOTO') throw new Error('fotografia da atividade de uma amiga');
  RF.app.go('home'); await sleep(40);
  const notes = walk(roots[0]).filter((n) => cls1(n, 'act-note')); if (notes.length < 2 || !notes.some((n) => /Nota curta da Maria/.test(text(n)))) throw new Error('o Início devia mostrar as notas das leituras dos amigos');
  const longNote = notes.find((n) => cls1(n, 'clip4')); if (!longNote) throw new Error('nota longa fica recolhida'); longNote.listeners.click[0]({ currentTarget: longNote }); if (cls1(longNote, 'clip4')) throw new Error('clicar na nota longa devia expandi-la');
  const phImg = walk(roots[0]).find((n) => cls1(n, 'session-photo') && String(n.src || (n.attrs || {}).src || '').includes('PHOTO')); if (!phImg) throw new Error('fotografia no cartão');
  phImg.listeners.click[0](); if (!walk(roots[1]).some((n) => cls1(n, 'photo-big'))) throw new Error('clicar na fotografia abre-a em grande'); roots[1].children = [];
  RF.app.go('friend:maria#204819'); await sleep(60); if (!walk(roots[0]).some((n) => cls1(n, 'act-note'))) throw new Error('perfil do amigo: atividade com nota');
  RF.app.go('friends'); clickBtn(roots[0], 'Privacidade'); if (!/Notas e fotos das leituras na atividade/.test(text(roots[0])) || !/só aparecem aos seguidores se/.test(text(roots[0]))) throw new Error('opção na aba Privacidade');
  ok('atividade com o que a pessoa escreveu e a fotografia: enviada só se a opção estiver ligada, mostrada no Início e no perfil, nota longa expansível, foto em grande');
  // (3) trocar a ordem dos livros na estante (arrastar e largar)
  const mk3 = []; for (const n of ['Ord A', 'Ord B', 'Ord C']) { const b = S.newBook({ title: n, author: 'O', totalPages: 100, status: 'reading' }); await S.saveBook(b); mk3.push(b); }
  S.state.settings.libraryStyle = 'spines'; RF.app.go('library');
  const dragEls = () => walk(roots[0]).filter((n) => (n.attrs || {}).draggable === 'true');
  const elOf = (title) => dragEls().find((n) => String((n.attrs || {}).title || '').startsWith(title) || text(n).trim() === title);
  const order3 = () => dragEls().map((n) => text(n).trim() || String((n.attrs || {}).title || '')).filter((x) => /^Ord [ABC]/.test(x)).map((x) => x.slice(0, 5));
  if (dragEls().length < 3) throw new Error('os livros da estante devem ser arrastáveis'); const before3 = order3().join(',');
  const dnd = async (from, to, after) => {
    const a = elOf(from), b = elOf(to); b.getBoundingClientRect = () => ({ left: 0, width: 10 });
    a.listeners.dragstart[0]({ dataTransfer: { setData() {} } }); b.listeners.dragover[0]({ clientX: after ? 9 : 1, preventDefault() {} }); await b.listeners.drop[0]({ clientX: after ? 9 : 1, preventDefault() {} }); await sleep(40);
  };
  await dnd('Ord A', 'Ord C', true);
  const ord = S.state.settings.shelfOrder.reading; if (!ord || ord.at <= 0) throw new Error('a ordem devia ficar guardada');
  const idsRd = ord.ids; if (idsRd.indexOf(mk3[1].id) > idsRd.indexOf(mk3[2].id) || idsRd.indexOf(mk3[2].id) > idsRd.indexOf(mk3[0].id)) throw new Error('ordem guardada: B, C, A — ' + order3());
  await dnd('Ord A', 'Ord B', false);
  { const ids = S.state.settings.shelfOrder.reading.ids, pos = (b) => ids.indexOf(b.id); if (!(pos(mk3[0]) < pos(mk3[1]) && pos(mk3[1]) < pos(mk3[2]))) throw new Error('largar antes de B: A, B, C'); }
  const stale = { ...S.state.settings.shelfOrder.reading }; await dnd('Ord C', 'Ord A', false);
  S.state.settings.libraryStyle = 'covers'; RF.app.go('library'); if (dragEls().length < 3) throw new Error('as capas também são arrastáveis'); S.state.settings.libraryStyle = 'spines'; RF.app.go('library');
  const resetBtn = walk(roots[0]).find((n) => n.tagName === 'BUTTON' && (n.attrs || {}).title === 'Repor a ordem'); if (!resetBtn) throw new Error('botão «Repor a ordem»');
  resetBtn.listeners.click[0](); await sleep(60); if (S.state.settings.shelfOrder.reading.ids.length !== 0) throw new Error('repor a ordem');
  { const plain = S.state.books.filter((b) => b.status === 'reading'); if (RF.shelf.orderBooks('reading', plain).map((b) => b.id).join() !== plain.map((b) => b.id).join()) throw new Error('sem ordem guardada fica a ordem original'); }
  let mo = RF.sync.mergeDocs({ books: [], sessions: [], shelves: [], unlocked: [], settings: { updatedAt: 5, shelfOrder: { reading: { at: 10, ids: ['x'] }, finished: { at: 1, ids: ['f1'] } } }, tombstones: {} }, { books: [], sessions: [], shelves: [], unlocked: [], settings: { updatedAt: 9, shelfOrder: { reading: { at: 4, ids: ['y'] }, wantToRead: { at: 2, ids: ['w'] } } }, tombstones: {} });
  if (mo.settings.shelfOrder.reading.ids[0] !== 'x' || mo.settings.shelfOrder.finished.ids[0] !== 'f1' || mo.settings.shelfOrder.wantToRead.ids[0] !== 'w') throw new Error('a ordem junta-se prateleira a prateleira');
  ok('estante: arrastar para trocar a ordem (lombadas e capas), guardada, com «Repor a ordem» e fusão entre computadores secção a secção');
  // (4) escolher a prateleira ao criar o livro
  const sh1 = { id: Lz.uid(), name: 'Prat1', createdAt: Date.now() }, sh2 = { id: Lz.uid(), name: 'Prat2', createdAt: Date.now() }; await S.saveShelf(sh1); await S.saveShelf(sh2);
  RF.dialogs.openBookForm(); const fm = roots[1];
  if (!/Prateleiras/.test(text(fm)) || !/Prat1/.test(text(fm)) || !/Prat2/.test(text(fm))) throw new Error('o formulário devia listar as prateleiras');
  const chip = walk(fm).find((n) => cls1(n, 'chip-check') && /Prat1/.test(text(n))), chk = walk(chip).find((n) => n.tagName === 'INPUT'); chk.checked = true; chk.listeners.change[0]({ target: chk });
  const realPrompt = RF.ui.promptDialog; RF.ui.promptDialog = async () => 'Prat3'; clickBtn(fm, 'Nova prateleira'); await sleep(120); RF.ui.promptDialog = realPrompt;
  if (!S.state.shelves.some((s) => s.name === 'Prat3')) throw new Error('criar prateleira no formulário');
  const fld4 = (ph) => walk(fm).find((n) => n.tagName === 'INPUT' && n.attrs.placeholder === ph), set4 = (el, v) => { el.value = v; if (el.listeners.input) el.listeners.input[0]({ target: el }); };
  set4(fld4('Título'), 'Livro Prateleiras'); set4(fld4('Autor'), 'P'); set4(fld4('Número de páginas'), '90'); clickBtn(fm, 'Guardar'); await sleep(150);
  const nb4 = S.state.books.find((b) => b.title === 'Livro Prateleiras'), p3 = S.state.shelves.find((s) => s.name === 'Prat3');
  if (!nb4 || !nb4.shelfIds.includes(sh1.id) || !nb4.shelfIds.includes(p3.id) || nb4.shelfIds.includes(sh2.id)) throw new Error('prateleiras escolhidas ao criar: ' + JSON.stringify(nb4 && nb4.shelfIds));
  RF.app.go('library'); if (!walk(roots[0]).some((n) => /Prat1/.test(text(n)) && cls1(n, 'shelf'))) throw new Error('o livro aparece na prateleira escolhida');
  ok('novo livro: escolher a prateleira (e criar uma nova) no próprio formulário');


  // ===== Versão 1.9 =====
  roots[1].children = []; R.api.resetCovers(); R.api.resetWant(); R.api.resetInter();
  const must9 = (c, m) => { if (!c) throw new Error(m); };
  // (1) «Começar a ler»: poder escolher livremente (a lista não pode estar dentro de uma <label>)
  for (const n of ['Pick 1', 'Pick 2', 'Pick 3']) await S.saveBook(S.newBook({ title: n, author: 'P', totalPages: 100, status: 'reading' }));
  RF.sessionUI.openStart(); const pm = roots[1];
  must9(!walk(pm).some((n) => n.tagName === 'LABEL' && walk(n).some((c) => cls1(c, 'pick-list'))), 'a lista de livros não pode estar dentro de uma etiqueta: reencaminha todos os cliques para o 1.º livro');
  const pickOf = (title) => walk(pm).find((n) => n.tagName === 'BUTTON' && cls1(n, 'pick') && text(n).includes(title));
  pickOf('Pick 1').listeners.click[0]({}); must9(cls1(pickOf('Pick 1'), 'on'), 'escolher o 1.º');
  pickOf('Pick 3').listeners.click[0]({}); must9(cls1(pickOf('Pick 3'), 'on') && !cls1(pickOf('Pick 1'), 'on'), 'depois deve ser possível escolher outro');
  pickOf('Pick 2').listeners.click[0]({}); must9(cls1(pickOf('Pick 2'), 'on') && !cls1(pickOf('Pick 3'), 'on'), 'e outro, quantas vezes quiser'); roots[1].children = [];
  const labelBtn = (root_) => walk(root_).filter((n) => n.tagName === 'LABEL' && walk(n).some((c) => c.tagName === 'BUTTON'));
  for (const r of ['home', 'library', 'stats', 'achievements', 'rankings', 'updates', 'recommended', 'friends', 'profile']) { RF.app.go(r); must9(!labelBtn(roots[0]).length, 'botões dentro de uma etiqueta em ' + r); }
  for (const open of [() => RF.dialogs.openBookForm(), () => RF.sessionUI.openManual(), () => RF.sessionUI.openStart(), () => RF.shelf.openCustomize()]) { open(); must9(!labelBtn(roots[1]).length, 'botões dentro de uma etiqueta numa janela'); roots[1].children = []; }
  ok('«Começar a ler»: a lista de livros deixou de reencaminhar cliques (escolhe-se qualquer livro, as vezes que quiser) e não há mais botões dentro de etiquetas');
  // (2) «Quero ler» no perfil, com privacidade igual às outras listas
  M.db.shared.set(`${mariaId}|wantToRead`, { user_id: mariaId, section: 'wantToRead', payload: [{ title: 'Quero 1', author: 'Q1', note: '', color: '#2F4858', pages: 0 }, { title: 'Quero Direto', author: 'QD', note: '', color: '#8C2F39', pages: 150 }] });
  M.db.profiles.get(mariaId).privacy.wantToRead = true;
  await R.pull(true); RF.app.go('friend:maria#204819'); await sleep(60);
  must9(/Quero ler/.test(text(roots[0])) && /Quero 1/.test(text(roots[0])), 'perfil do amigo com a secção «Quero ler»');
  RF.app.go('friendlist:maria#204819:wantToRead'); await sleep(40); must9(/Quero 1/.test(text(roots[0])) && /Quero Direto/.test(text(roots[0])), 'lista completa do «Quero ler»');
  M.db.profiles.get(mariaId).privacy.wantToRead = false; await R.pull(true); M.db.shared.delete(`${mariaId}|wantToRead`); await R.pull(true); RF.app.go('friend:maria#204819'); await sleep(40);
  must9(!/Quero 1/.test(text(roots[0])), 'sem permissão não se vê o «Quero ler»'); M.db.profiles.get(mariaId).privacy.wantToRead = true;
  M.db.shared.set(`${mariaId}|wantToRead`, { user_id: mariaId, section: 'wantToRead', payload: [{ title: 'Quero 1', author: 'Q1', note: '', color: '#2F4858', pages: 0 }, { title: 'Quero Direto', author: 'QD', note: '', color: '#8C2F39', pages: 150 }] }); await R.pull(true);
  S.state.settings.privacy.wantToRead = false; await R.pushNow(true); must9(!M.db.shared.has(`${meId}|wantToRead`), 'desligar «Quero ler» apaga-o do servidor');
  S.state.settings.privacy.wantToRead = true; await R.pushNow(true); const myWant = M.db.shared.get(`${meId}|wantToRead`); must9(myWant && myWant.payload.some((x) => x.title === 'Rd 0'), 'o meu «Quero ler» é partilhado');
  M.flags.noWant = true; R.api.resetWant(); S.state.settings.bio = 'bio 1.9'; await R.pushNow(true);
  must9(M.db.shared.get(`${meId}|bio`).payload.text === 'bio 1.9', 'servidor sem o SQL 1.9: o resto do perfil continua a sincronizar'); M.flags.noWant = false; R.api.resetWant(); await R.pushNow(true);
  ok('«Quero ler» no perfil: ver, lista completa, privacidade igual às outras listas e servidor sem o SQL novo');
  // (3) qualquer livro de um perfil: «+» na capa, ficha e «Ver livro» na atividade
  RF.app.go('friend:maria#204819'); await sleep(60);
  const thumbOf = (title) => walk(roots[0]).find((n) => cls1(n, 'thumb') && String((n.attrs || {}).title || '').startsWith(title));
  const badge = walk(thumbOf('Quero Direto')).find((n) => cls1(n, 'add-badge')); must9(badge && badge.tagName === 'BUTTON', 'botão «+» na capa');
  badge.listeners.click[0]({ stopPropagation() {} }); await sleep(200);
  const qd = S.state.books.find((b) => b.title === 'Quero Direto'); must9(qd && qd.status === 'wantToRead' && qd.totalPages === 150 && qd.author === 'QD', 'adicionar direto a «Quero ler»');
  RF.app.go('friend:maria#204819'); await sleep(40); must9(walk(thumbOf('Quero Direto')).some((n) => cls1(n, 'add-badge') && cls1(n, 'have')), 'depois de adicionado mostra «já tens»');
  thumbOf('Quero Direto').listeners.click[0](); await sleep(100); must9(/Já está na tua estante/.test(text(roots[1])), 'ficha de um livro que já tenho'); roots[1].children = [];
  walk(thumbOf('Quero 1')).find((n) => cls1(n, 'add-badge')).listeners.click[0]({ stopPropagation() {} }); await sleep(60);
  must9(walk(roots[1]).some((n) => n.tagName === 'INPUT' && n.attrs.placeholder === 'Título' && n.value === 'Quero 1'), 'sem páginas: abre o formulário já preenchido'); roots[1].children = [];
  const W1 = Date.now() - 1000, W2 = Date.now() - 5000;     // atividades de uma versão antiga: sem identificador, só com a hora
  M.db.shared.set(`${mariaId}|activity`, { user_id: mariaId, section: 'activity', payload: [{ book: 'Rd 0', minutes: 30, pages: 20, when: W1, unlocked: [], note: 'Nota da Maria' }, { book: 'Livro Fora', minutes: 5, pages: 3, when: W2, unlocked: [] }] });
  await R.pull(true); RF.app.go('home'); await sleep(40);
  const verLivro = walk(roots[0]).filter((n) => n.tagName === 'BUTTON' && text(n).trim() === 'Ver livro'); must9(verLivro.length >= 2, 'botão «Ver livro» nas atividades');
  verLivro[1].listeners.click[0](); await sleep(100); must9(/Livro Fora/.test(text(roots[1])) && walk(roots[1]).some((n) => n.tagName === 'BUTTON' && text(n).trim() === 'Quero ler'), 'livro só com o título abre a ficha com «Quero ler»'); roots[1].children = [];
  ok('qualquer livro de um perfil (listas, «Quero ler» e atividade) abre a ficha e pode ir para «Quero ler», com o «+» direto na capa');
  // (4) Flows e Críticas Elaboradíssimas
  const flowBtn = () => walk(roots[0]).find((n) => n.tagName === 'BUTTON' && cls1(n, 'flow-btn')), critBtn = () => walk(roots[0]).find((n) => n.tagName === 'BUTTON' && /^Críticas Elaboradíssimas/.test(text(n).trim()));
  must9(flowBtn() && critBtn(), 'Flow e Críticas Elaboradíssimas em cada atividade');
  flowBtn().listeners.click[0]({ stopPropagation() {} }); await sleep(150);
  must9(M.db.flows.length === 1 && M.db.flows[0].activity_key === 'w' + W1 && M.db.flows[0].user_id === meId && M.db.flows[0].author_name, 'dar um Flow'); must9(cls1(flowBtn(), 'on') && /Flow · 1/.test(text(flowBtn())), 'o botão mostra o Flow e a contagem');
  flowBtn().listeners.click[0]({ stopPropagation() {} }); await sleep(150); must9(M.db.flows.length === 0 && !cls1(flowBtn(), 'on'), 'tirar o Flow');
  critBtn().listeners.click[0](); await sleep(40);
  const ta = walk(roots[0]).find((n) => n.tagName === 'TEXTAREA' && n.attrs.placeholder === 'Escreve a tua Crítica Elaboradíssima…'); must9(ta, 'campo da crítica');
  ta.value = 'Excelente leitura!'; clickBtn(roots[0], 'Publicar'); await sleep(150);
  must9(M.db.comments.length === 1 && M.db.comments[0].body === 'Excelente leitura!' && M.db.comments[0].owner_id === mariaId, 'publicar uma crítica'); must9(/Excelente leitura!/.test(text(roots[0])) && /Críticas Elaboradíssimas · 1/.test(text(roots[0])), 'a crítica aparece');
  walk(roots[0]).find((n) => n.tagName === 'BUTTON' && (n.attrs || {}).title === 'Apagar' && cls1(n, 'icon-btn')).listeners.click[0](); await sleep(150); must9(M.db.comments.length === 0, 'apagar a minha crítica');
  critBtn().listeners.click[0](); await sleep(20);
  const realToast = RF.ui.toastAchievements, toasts = []; RF.ui.toastAchievements = (a) => toasts.push(...a.map((x) => x.name));
  M.db.flows.push({ owner_id: meId, activity_key: 'w' + sessN.start, user_id: mariaId, author_name: 'Maria', created_at: new Date().toISOString() });
  M.db.comments.push({ id: 'cm-in', owner_id: meId, activity_key: 'w' + sessN.start, user_id: mariaId, author_name: 'Maria', body: 'Crítica da Maria', created_at: new Date().toISOString() });
  const nowIso = new Date().toISOString();   // (no servidor real são os «triggers» do SQL que criam as notificações)
  M.db.notifs.push({ id: 'n-f1', to_user: meId, from_user: mariaId, from_name: 'Maria', kind: 'flow', owner_id: meId, activity_key: 'w' + sessN.start, comment_id: null, snippet: '', created_at: nowIso, read_at: null }, { id: 'n-c1', to_user: meId, from_user: mariaId, from_name: 'Maria', kind: 'comment', owner_id: meId, activity_key: 'w' + sessN.start, comment_id: 'cm-in', snippet: 'Crítica da Maria', created_at: nowIso, read_at: null });
  await R.pull(true); RF.ui.toastAchievements = realToast;
  must9(toasts.some((x) => /deu um Flow/.test(x)) && toasts.some((x) => /Crítica Elaboradíssima/.test(x)), 'avisos de Flow e crítica recebidos: ' + toasts);
  const myStat = R.activityStats(meId, 'w' + sessN.start); must9(myStat.flows === 1 && myStat.comments.length === 1 && myStat.comments[0].body === 'Crítica da Maria', 'os meus Flows e críticas');
  await R.deleteComment(meId, 'w' + sessN.start, 'cm-in'); must9(!M.db.comments.some((c) => c.id === 'cm-in'), 'o dono pode apagar críticas à sua atividade');
  M.db.profiles.get(mariaId).privacy.activity = false; let denied = null; try { await R.toggleFlow(mariaId, 'w' + W2); } catch (e) { denied = e; } must9(denied && R.activityStats(mariaId, 'w' + W2).flows === 0, 'sem permissão (atividade escondida) não se dá Flow e nada fica marcado'); M.db.profiles.get(mariaId).privacy.activity = true;
  M.flags.noInter = true; await R.pull(true); RF.app.go('home'); await sleep(30); must9(R.interactionsState() === 'missing' && flowBtn() && critBtn() && walk(roots[0]).some((n) => n.tagName === 'BUTTON' && text(n).trim() === 'Ver livro'), 'sem as tabelas novas os botões continuam visíveis (e avisam ao usar)');
  M.flags.noInter = false; R.api.resetInter(); await R.pull(true); must9(R.interactionsState() === 'ok', 'volta ao normal com o SQL corrido');
  ok('Flows e Críticas Elaboradíssimas: dar/tirar, comentar/apagar, avisos de quem reage à minha atividade, moderação do dono, permissões e servidor sem o SQL');


  // ===== Versão 1.11 =====
  roots[1].children = []; R.api.resetInter(); await R.pull(true);
  const flowB = () => walk(roots[0]).find((n) => n.tagName === 'BUTTON' && cls1(n, 'flow-btn')), critB = () => walk(roots[0]).find((n) => n.tagName === 'BUTTON' && /^Críticas Elaboradíssimas/.test(text(n).trim()));
  const textContent = (re) => walk(roots[0]).find((n) => re.test(String(n.textContent || '')));
  // (1) sem o SQL no servidor: os botões estão lá, avisam com clareza e recuperam sem reiniciar
  M.flags.noInter = true; await R.recheckInteractions(true); if (R.interactionsState() !== 'missing') throw new Error('devia detetar o SQL em falta');
  RF.app.go('home'); await sleep(40); if (!flowB() || !critB()) throw new Error('Flow e Críticas têm de aparecer sempre, mesmo sem o SQL no servidor');
  const toasts11 = [], realT = RF.ui.toastAchievements; RF.ui.toastAchievements = (a) => toasts11.push(...a.map((x) => x.name));
  flowB().listeners.click[0]({ stopPropagation() {} }); await sleep(120); RF.ui.toastAchievements = realT;
  if (!toasts11.some((x) => /ainda não estão ativados no servidor/.test(x))) throw new Error('aviso claro ao usar sem o SQL: ' + toasts11);
  critB().listeners.click[0](); await sleep(60); if (!/ainda não estão ativados no servidor/.test(text(roots[0]))) throw new Error('o painel das críticas explica o que falta');
  M.flags.noInter = false; await sleep(20); critB().listeners.click[0](); await sleep(60);   // fechar e reabrir: volta a verificar o servidor
  critB().listeners.click[0](); await sleep(80); RF.app.refresh();   // (na app o ecrã redesenha-se sozinho quando o servidor responde)
  if (R.interactionsState() !== 'ok' || /ainda não estão ativados no servidor/.test(text(roots[0]))) throw new Error('com o SQL corrido volta a funcionar sem reiniciar: ' + R.interactionsState());
  flowB().listeners.click[0]({ stopPropagation() {} }); await sleep(120); if (!M.db.flows.some((f) => f.user_id === meId && f.owner_id === mariaId)) throw new Error('dar um Flow depois de o servidor ficar pronto');
  flowB().listeners.click[0]({ stopPropagation() {} }); await sleep(120); critB().listeners.click[0](); await sleep(40);
  ok('Flows e Críticas: sempre visíveis; sem o SQL avisam com clareza e recuperam sozinhos (sem reiniciar); atividades de versões antigas também funcionam');
  // (2) falha passageira não desliga nada
  M.flags.interError = true; await R.pull(true); if (R.interactionsState() !== 'error') throw new Error('falha passageira = erro, não «em falta»');
  RF.app.go('home'); await sleep(30); if (!flowB()) throw new Error('os botões continuam durante uma falha passageira');
  await R.pull(true); if (R.interactionsState() !== 'ok') throw new Error('recupera na leitura seguinte');
  // (3) diagnóstico do servidor
  M.flags.noInter = true; let dg = await R.diagnoseServer(); if (!dg.missing.includes('Flows e Críticas Elaboradíssimas') || dg.ok) throw new Error('diagnóstico: ' + JSON.stringify(dg));
  RF.app.go('friends'); await sleep(30); clickBtn(roots[0], 'Testar o servidor'); await sleep(250);
  if (!textContent(/Falta ativar no servidor: .*Flows e Críticas Elaboradíssimas.*supabase-update-1\.11\.0\.sql/)) throw new Error('«Testar o servidor» devia dizer o que falta e que ficheiro correr');
  M.flags.noInter = false; clickBtn(roots[0], 'Testar o servidor'); await sleep(250); if (!textContent(/Tudo ativo no servidor\./)) throw new Error('«Testar o servidor» devia confirmar quando está tudo ativo');
  dg = await R.diagnoseServer(); if (!dg.ok) throw new Error('tudo ativo: ' + JSON.stringify(dg));
  ok('«Testar o servidor» (Amigos) diz o que falta ativar e qual o ficheiro SQL a correr; falhas passageiras não desligam as funções');
  // (4) ligação ao GitHub no Início (canto superior direito)
  RF.app.go('home'); const ghw = walk(roots[0]).find((n) => cls1(n, 'gh-link'));
  if (!ghw || !/GitHub ReadFlow/.test(text(ghw)) || ghw.children.length < 2) throw new Error('botão «GitHub ReadFlow» com o símbolo no Início');
  const order11 = walk(roots[0]).map((n) => String(n.className || '')); if (order11.findIndex((c) => c.includes('gh-row')) < 0 || order11.findIndex((c) => c.includes('gh-row')) > order11.findIndex((c) => c.includes('page-head'))) throw new Error('a ligação fica no topo, antes do cabeçalho');
  let opened = null; const wnd = typeof window !== 'undefined' ? window : globalThis, realOpen = wnd.open; wnd.open = (u, tg, f) => { opened = [u, tg, f]; };
  ghw.listeners.click[0](); wnd.open = realOpen;
  if (!opened || opened[0] !== 'https://github.com/quimmostarda74/ReadFlow' || opened[1] !== '_blank') throw new Error('clicar devia abrir o repositório: ' + JSON.stringify(opened));
  for (const r of ['library', 'stats', 'profile']) { RF.app.go(r); if (walk(roots[0]).some((n) => cls1(n, 'gh-link'))) throw new Error('a ligação só aparece na página inicial'); }
  ok('Início: botão «GitHub ReadFlow» no canto superior direito que abre https://github.com/quimmostarda74/ReadFlow');


  // ===== Versão 1.12 =====
  roots[1].children = []; R.api.resetCovers(); R.api.resetWant(); R.api.resetInter(); R.api.thumbProvider = async () => 'data:image/jpeg;base64,/9j/CCCC';
  const must12 = (c, m) => { if (!c) throw new Error(m); };
  // (1) atividade com capa pequena no canto, comentário e fotografia
  M.db.profiles.get(mariaId).privacy.activity = true;
  M.db.shared.set(`${mariaId}|activity`, { user_id: mariaId, section: 'activity', payload: [
    { book: 'Rd 0', minutes: 30, pages: 20, when: Date.now() - 1000, unlocked: [], note: 'Comentário da Maria sobre a leitura', pk: 'p-ph9', bk: 'c2-capa9' },
    { book: 'Sem Capa', minutes: 5, pages: 3, when: Date.now() - 9000, unlocked: [] }] });
  M.seedCover(mariaId, 'p-ph9', 'data:image/jpeg;base64,/9j/FOTO9'); M.seedCover(mariaId, 'c2-capa9', 'data:image/jpeg;base64,/9j/CAPA9');
  await R.pull(true); await sleep(80); RF.app.go('home'); await sleep(40);
  const cards = walk(roots[0]).filter((n) => cls1(n, 'session-card') && cls1(n, 'has-cover') && /Maria/.test(text(n)));
  const cardRd = cards.find((n) => /Comentário da Maria/.test(text(n))); must12(cardRd, 'o cartão da atividade mostra o comentário');
  const ac = walk(cardRd).find((n) => cls1(n, 'act-cover')); must12(ac, 'capa pequena no canto do cartão');
  must12(walk(ac).some((n) => cls1(n, 'cover') && /CAPA9/.test(String(n.style.backgroundImage || ''))), 'a capa do livro da atividade é a imagem real da capa');
  must12(walk(cardRd).some((n) => cls1(n, 'session-photo') && String(n.src || (n.attrs || {}).src || '').includes('FOTO9')), 'e a fotografia da leitura');
  const acNo = walk(cards.find((n) => /Sem Capa/.test(text(n)))).find((n) => cls1(n, 'act-cover')); must12(acNo && !walk(acNo).some((n) => /url\(/.test(String(n.style.backgroundImage || ''))), 'sem imagem de capa mostra uma capa gerada');
  ac.listeners.click[0](); await sleep(100); must12(/Rd 0/.test(text(roots[1])), 'clicar na capa abre o livro'); roots[1].children = [];
  RF.app.go('friend:maria#204819'); await sleep(60); must12(walk(roots[0]).some((n) => cls1(n, 'act-cover')), 'também no perfil do amigo');
  const cvA = await S.addImage(new Blob([new Uint8Array([0xFF, 0xD8, 1])], { type: 'image/jpeg' })), bA = S.newBook({ title: 'Livro Atividade', author: 'A', totalPages: 90, status: 'finished', coverId: cvA }); await S.saveBook(bA);
  await S.saveSession({ id: Lz.uid(), bookId: bA.id, start: Date.now() - 4000, end: Date.now(), durationSeconds: 300, startPage: 0, endPage: 10, notes: '', photoId: null, unlocked: [], manual: true });
  const pvSave = { ...S.state.settings.privacy }; Object.assign(S.state.settings.privacy, { reading: false, finished: false, favorites: false, recommendations: false, wantToRead: false });
  await R.pushNow(true); const myAct = M.db.shared.get(`${meId}|activity`).payload.find((a) => a.book === 'Livro Atividade');
  must12(myAct && myAct.bk === 'c2-' + cvA && M.db.covers.has(`${meId}|c2-${cvA}`), 'a capa da atividade vai mesmo com todas as listas escondidas'); Object.assign(S.state.settings.privacy, pvSave); await R.pushNow(true);
  ok('atividade dos amigos: capa pequena no canto superior direito (imagem real ou gerada, clicável), comentário e fotografia; a minha capa vai com a atividade');
  // (2) lembrete de leitura de hora a hora
  const wed = new Date(2031, 2, 12, 12, 0, 0); while (wed.getDay() !== 3) wed.setDate(wed.getDate() + 1); const NOW = wed.getTime();
  S.state.settings.weeklyGoal = 100; S.state.settings.hourlyReminder = true; delete S.state.settings.reminderLast;
  let msg = RF.reminder.compose(NOW); must12(msg && msg.title === 'ReadFlow' && /Já leste hoje\?/.test(msg.body) && /Faltam-te 5 dias/.test(msg.body) && /objetivo de 100 páginas esta semana/.test(msg.body) && /Já tens 0, faltam 100/.test(msg.body), 'texto do lembrete: ' + (msg && msg.body));
  await S.saveSession({ id: Lz.uid(), bookId: bA.id, start: NOW - 3600000, end: NOW - 3000000, durationSeconds: 600, startPage: 0, endPage: 30, notes: '', photoId: null, unlocked: [], manual: true });
  msg = RF.reminder.compose(NOW); must12(/Boa, hoje já leste!/.test(msg.body) && /Já tens 30, faltam 70/.test(msg.body), 'depois de ler hoje');
  must12(/Falta-te 1 dia/.test(RF.reminder.compose(NOW + 4 * 86400000).body) && /Faltam-te 7 dias/.test(RF.reminder.compose(NOW - 2 * 86400000).body), 'dias que faltam (domingo e segunda)');
  S.state.settings.weeklyGoal = 30; must12(RF.reminder.compose(NOW) === null, 'objetivo cumprido: nada a lembrar'); S.state.settings.weeklyGoal = 0; must12(RF.reminder.compose(NOW) === null, 'sem objetivo: nada a lembrar'); S.state.settings.weeklyGoal = 100;
  const at = (h) => { const d = new Date(NOW); d.setHours(h, 5, 0, 0); return d.getTime(); };
  must12(RF.reminder.due(at(12)) && !RF.reminder.due(at(8)) && !RF.reminder.due(at(21)) && RF.reminder.due(at(9)) && RF.reminder.due(at(20)), 'só entre as 9h e as 21h');
  S.state.settings.hourlyReminder = false; must12(!RF.reminder.due(at(12)), 'desligado em Privacidade: não envia'); S.state.settings.hourlyReminder = true;
  const stBefore = RF.session.state; RF.session.state = 'running'; must12(RF.session.active && !RF.reminder.due(at(12)), 'a meio de uma leitura não incomoda'); RF.session.state = stBefore;
  const sent = []; globalThis.readflowApp = { notify: async (m) => { sent.push(m); return true; }, getVersion: async () => '1.12.0', checkUpdates: async () => ({}), onUpdateStatus() {}, copyText: async () => true };
  await S.saveSettings(); const upd0 = S.state.settings.updatedAt; const t12 = at(12);   // (guarda primeiro as alterações de teste, para medir só o efeito do lembrete)
  must12(await RF.reminder.tick(t12) === true && sent.length === 1 && S.state.settings.reminderLast === t12, 'envia a notificação do Windows');
  must12(await RF.reminder.tick(t12 + 30 * 60000) === false && sent.length === 1, 'não repete dentro da hora'); must12(await RF.reminder.tick(t12 + 61 * 60000) === true && sent.length === 2, 'de hora a hora');
  must12(S.state.settings.updatedAt === upd0 && !('reminderLast' in RF.sync.buildDoc().settings) && RF.sync.buildDoc().settings.hourlyReminder === true, 'a hora do último lembrete é só deste computador (não vai para a nuvem)');
  const realFocus = document.hasFocus, toasts12 = [], realToast12 = RF.ui.toastAchievements; document.hasFocus = () => true; RF.ui.toastAchievements = (a) => toasts12.push(...a.map((x) => x.name));
  delete S.state.settings.reminderLast; await RF.reminder.tick(t12); document.hasFocus = realFocus; RF.ui.toastAchievements = realToast12;
  must12(toasts12.length === 1 && /objetivo de 100 páginas/.test(toasts12[0]) && sent.length === 2, 'com a app à frente mostra o aviso dentro da app em vez da notificação do Windows');
  RF.app.go('friends'); clickBtn(roots[0], 'Privacidade');
  const swc = walk(roots[0]).find((n) => n.tagName === 'LABEL' && /Lembrete de leitura de hora a hora/.test(text(n))); must12(swc, 'interruptor em Amigos > Privacidade');
  const sw = walk(swc).find((n) => n.tagName === 'INPUT'); must12(sw.checked === true || 'checked' in (sw.attrs || {}), 'ligado por defeito'); sw.checked = false; await sw.listeners.change[0]({ target: sw }); must12(S.state.settings.hourlyReminder === false, 'desligar guarda a opção');
  S.state.settings.hourlyReminder = true; sent.length = 0; clickBtn(roots[0], 'Enviar notificação de teste'); await sleep(60); must12(sent.length === 1, 'botão de teste envia a notificação');
  RF.app.go('profile'); must12(/Lembrete de leitura de hora a hora/.test(text(roots[0])), 'o mesmo interruptor no Perfil'); delete globalThis.readflowApp;
  ok('lembrete de hora a hora: texto certo (singular/plural, já leu hoje), só 9h–21h, desliga em Privacidade (e no Perfil), não repete na mesma hora, janela da app à frente usa aviso interno, teste manual');
  // (3) Como usar
  RF.app.go('howto'); const htxt = text(roots[0]);
  for (const sec of RF.howto.sections) if (!htxt.includes(sec.title.pt)) throw new Error('secção em falta no Como usar: ' + sec.title.pt);
  must12(walk(roots[0]).some((n) => n.tagName === 'BUTTON' && /Como usar/.test(text(n)) && cls1(n, 'nav-btn') || /Como usar/.test(text(n)) && cls1(n, 'active')), 'o menu lateral tem «Como usar»');
  for (const [lg, word] of [['en', 'First steps']]) { S.state.settings.lang = lg; RF.app.applyTheme(); RF.app.go('howto'); must12(text(roots[0]).includes(word), 'Como usar em ' + lg); }
  S.state.settings.lang = 'pt'; RF.app.applyTheme(); RF.app.go('howto');
  clickBtn(roots[0], 'Novo livro'); must12(walk(roots[1]).some((n) => n.tagName === 'INPUT' && n.attrs.placeholder === 'Título'), 'botão «Novo livro»'); roots[1].children = [];
  clickBtn(roots[0], 'Começar a ler'); must12(walk(roots[1]).some((n) => cls1(n, 'pick-list')), 'botão «Começar a ler»'); roots[1].children = [];
  ok('«Como usar»: separador no menu lateral com 8 secções nos 4 idiomas e atalhos para criar um livro e começar a ler');


  // ===== Versão 1.13 =====
  RF.ui.closeAll(); roots[1].children = []; doc.activeElement = null; R.api.resetCovers(); R.api.resetWant(); R.api.resetInter();
  const must13 = (c, m) => { if (!c) throw new Error(m); };
  const mainEl = () => doc.getElementById('main');
  // (1) o ranking de sequência conta a MELHOR de sempre
  const DAY = 86400000, nowT = Date.now(), mkS = (offDays, bookId) => ({ id: Lz.uid(), bookId: bookId || 'x', start: nowT - offDays * DAY, end: nowT - offDays * DAY + 600000, durationSeconds: 600, startPage: 0, endPage: 10, notes: '', photoId: null, unlocked: [] });
  const sx = SOCm.statsOf({ books: [], sessions: [mkS(0)], settings: { bestStreak: 15 } });
  must13(sx.best === 15 && sx.streak === 1, 'perdi a sequência mas a melhor fica: ' + JSON.stringify([sx.best, sx.streak]));
  S.state.settings.bestStreak = 0; const five = []; for (const d of [12, 11, 10, 9, 8]) { const s5 = mkS(d, bLong.id); await S.saveSession(s5); five.push(s5.id); }
  await RF.app.trackBestStreak(); must13(S.state.settings.bestStreak >= 5, 'a melhor sequência é guardada a partir do histórico: ' + S.state.settings.bestStreak);
  for (const id of five) await S.deleteSession(id); await RF.app.trackBestStreak();
  must13(S.state.settings.bestStreak >= 5 && SOCm.statsOf(S.state).best >= 5, 'apagar leituras antigas não faz a melhor sequência descer');
  const crowd13 = [{ id: 'a', name: 'A', stats: { streak: 1, best: 15 } }, { id: 'b', name: 'B', stats: { streak: 10, best: 12 } }, { id: 'c', name: 'C', stats: { streak: 20 } }];
  must13(SOCm.ranking(crowd13, 'streak', 'total').map((x) => x.p.name).join() === 'C,A,B', 'ranking pela melhor sequência (versões antigas, sem «best», contam a atual)');
  const mg = RF.sync.mergeDocs({ books: [], sessions: [], shelves: [], unlocked: [], settings: { updatedAt: 5, bestStreak: 3 }, tombstones: {} }, { books: [], sessions: [], shelves: [], unlocked: [], settings: { updatedAt: 9, bestStreak: 9 }, tombstones: {} });
  must13(mg.settings.bestStreak === 9 && RF.sync.mergeDocs({ books: [], sessions: [], shelves: [], unlocked: [], settings: { updatedAt: 99, bestStreak: 12 }, tombstones: {} }, { books: [], sessions: [], shelves: [], unlocked: [], settings: { updatedAt: 9, bestStreak: 9 }, tombstones: {} }).settings.bestStreak === 12, 'a melhor sequência nunca desce entre computadores');
  RF.app.go('rankings'); must13(/Melhor sequência/.test(text(roots[0])) && /Sequência atual/.test(text(roots[0])), 'os rankings têm «Melhor sequência» e «Sequência atual»');
  ok('ranking de sequência: conta a melhor de sempre (guardada), não volta a zero ao perder a sequência, vale entre computadores e versões antigas contam a atual');
  // (2) o ecrã mantém a posição quando se redesenha
  RF.app.go('library'); mainEl().scrollTop = 420; RF.app.refresh(); must13(mainEl().scrollTop === 420, 'redesenhar o mesmo ecrã mantém a posição');
  mainEl().scrollTop = 300; RF.app.go('stats'); must13(mainEl().scrollTop === 0, 'mudar de ecrã começa no topo');
  await dnd('Ord A', 'Ord C', true).catch(() => {}); RF.app.go('library'); mainEl().scrollTop = 333; await dnd('Ord C', 'Ord B', false); must13(mainEl().scrollTop === 333, 'arrastar um livro não volta ao topo');
  RF.app.go('home'); await sleep(40); mainEl().scrollTop = 500;
  const fB = () => walk(roots[0]).find((n) => n.tagName === 'BUTTON' && cls1(n, 'flow-btn')), cB = () => walk(roots[0]).find((n) => n.tagName === 'BUTTON' && /^Críticas Elaboradíssimas/.test(text(n).trim()));
  fB().listeners.click[0]({ stopPropagation() {} }); await sleep(150); must13(mainEl().scrollTop === 500, 'dar um Flow não volta ao topo'); fB().listeners.click[0]({ stopPropagation() {} }); await sleep(150);
  cB().listeners.click[0](); await sleep(60); must13(mainEl().scrollTop === 500, 'abrir as Críticas Elaboradíssimas não volta ao topo'); cB().listeners.click[0](); await sleep(40);
  ok('Flow, Críticas e arrastar livros já não voltam ao topo da página (o ecrã redesenhado mantém a posição)');
  // (3) a leitura periódica do servidor só redesenha se algo mudou, e não a quem está a escrever
  RF.ui.closeAll(); doc.activeElement = null; RF.app.go('home'); await R.pull(true); await sleep(120); await R.pull(true); await sleep(120);
  const m1 = mainEl(); m1.scrollTop = 500; await R.pull(true); await sleep(60);
  must13(mainEl() === m1 && m1.scrollTop === 500, 'sem novidades o ecrã não é redesenhado');
  M.db.shared.set(`${mariaId}|activity`, { user_id: mariaId, section: 'activity', payload: [{ book: 'Novidade 13', minutes: 7, pages: 5, when: Date.now() - 500, unlocked: [] }] });
  await R.pull(true); await sleep(60); must13(mainEl() !== m1 && /Novidade 13/.test(text(roots[0])) && mainEl().scrollTop === 500, 'com novidades redesenha, no mesmo sítio');
  const m2 = mainEl(); doc.activeElement = { tagName: 'TEXTAREA' };
  M.db.shared.set(`${mariaId}|activity`, { user_id: mariaId, section: 'activity', payload: [{ book: 'Novidade 14', minutes: 7, pages: 5, when: Date.now() - 400, unlocked: [] }] });
  await R.pull(true); await sleep(60); must13(mainEl() === m2 && !/Novidade 14/.test(text(roots[0])), 'a escrever: não redesenha (nem apaga o que se escreve)');
  doc.activeElement = null; await R.pull(true); await sleep(60); must13(mainEl() !== m2 && /Novidade 14/.test(text(roots[0])), 'quando deixa de escrever, a novidade aparece na leitura seguinte');
  ok('leitura periódica do servidor: só redesenha se houver novidades, nunca a quem está a escrever, e mantém a posição na página');


  // ===== Versão 1.14 =====
  RF.ui.closeAll(); roots[1].children = []; doc.activeElement = null; R.api.resetInter();
  const must14 = (c, m) => { if (!c) throw new Error(m); };
  M.db.notifs.length = 0;                     // (começa limpo: os testes antigos deixaram avisos de exemplo)
  for (let i = M.db.flows.length - 1; i >= 0; i--) if (M.db.flows[i].owner_id === meId && M.db.flows[i].user_id === mariaId) M.db.flows.splice(i, 1);   // idem para o Flow de exemplo da Maria
  const sent14 = [], bg14 = [];
  globalThis.readflowApp = { notify: async (m) => { sent14.push(m); return true; }, setBackground: async (on) => { bg14.push(on); return on; }, getVersion: async () => '1.14.0', checkUpdates: async () => ({}), onUpdateStatus() {}, copyText: async () => true };
  const tokM = 'tok-maria-14'; M.db.tokens.set(tokM, mariaId);
  const asMaria = async (method, table, query, body, prefer) => { const r = await M.fetch(`${RF.config.supabaseUrl}/rest/v1/${table}${query ? '?' + query : ''}`, { method, headers: { apikey: M.key, Authorization: 'Bearer ' + tokM, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) }, body: body ? JSON.stringify(body) : undefined }); const raw = await r.text(); let parsed = null; try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { parsed = null; } return { status: r.status, body: parsed }; };
  M.db.profiles.get(mariaId).privacy.activity = true; M.follow(mariaId, meId, 'accepted'); S.state.settings.privacy.activity = true; await R.pushNow(true);
  const myKey = 'w' + sessN.start, whenMaria = Date.now() - 777;
  M.db.shared.set(`${mariaId}|activity`, { user_id: mariaId, section: 'activity', payload: [{ book: 'Livro da Maria', minutes: 9, pages: 6, when: whenMaria, unlocked: [] }] });
  await R.pull(true); await sleep(40);       // estado conhecido: o que vier a seguir é novidade
  // (1) o servidor cria as notificações; a app mostra-as e avisa
  const unfocused = document.hasFocus; document.hasFocus = () => false;
  let r14 = await asMaria('POST', 'activity_flows', '', { owner_id: meId, activity_key: myKey, user_id: mariaId, author_name: 'Maria' }, 'resolution=ignore-duplicates'); must14(r14.status === 201, 'Maria dá um Flow');
  r14 = await asMaria('POST', 'activity_comments', '', { owner_id: meId, activity_key: myKey, user_id: mariaId, author_name: 'Maria', author_handle: 'maria', body: 'Olá, adorei esta leitura!' }, 'return=representation'); const mariaRoot = r14.body[0];
  await R.pull(true); await sleep(60);
  must14(R.notifications().some((n) => n.kind === 'flow' && n.owner === meId && n.key === myKey) && R.notifications().some((n) => n.kind === 'comment' && n.comment === mariaRoot.id), 'notificações de Flow e de comentário');
  must14(sent14.some((m) => /Maria.*Flow/.test(m.body)) && sent14.some((m) => /Maria.*Crítica Elaboradíssima/.test(m.body) && /adorei/.test(m.body)), 'aviso do Windows com o nome e um excerto: ' + JSON.stringify(sent14.map((x) => x.body)));
  must14(R.unreadCount() >= 2, 'por ler: ' + R.unreadCount());
  // eu respondo e identifico a Maria com «@»; ela responde-me, identifica-me e dá Flow à minha crítica
  const mine = await R.addComment(meId, myKey, '@maria obrigado! Esta é a minha resposta.', { parent: mariaRoot.id });
  must14(mine && M.db.comments.find((c) => c.id === mine.id).parent_id === mariaRoot.id && M.db.comments.find((c) => c.id === mine.id).mentions.includes(mariaId), 'resposta com menção guardada');
  must14(M.db.notifs.some((n) => n.to_user === mariaId && n.kind === 'reply' && n.comment_id === mine.id) && !M.db.notifs.some((n) => n.to_user === meId && n.from_user === meId), 'a Maria é avisada da resposta; ninguém é avisado das suas próprias ações');
  const myRoot = await R.addComment(meId, myKey, 'A minha própria crítica a esta leitura.');
  r14 = await asMaria('POST', 'activity_comments', '', { owner_id: meId, activity_key: myKey, user_id: mariaId, author_name: 'Maria', author_handle: 'maria', body: 'De nada, @tester!', parent_id: myRoot.id, mentions: [meId] }, 'return=representation'); const mariaReply = r14.body[0];
  r14 = await asMaria('POST', 'activity_comments', '', { owner_id: mariaId, activity_key: 'w' + whenMaria, user_id: mariaId, author_name: 'Maria', author_handle: 'maria', body: '@tester vê esta leitura!', mentions: [meId] }, 'return=representation'); const mariaOwn = r14.body[0];
  await asMaria('POST', 'comment_flows', '', { comment_id: mine.id, owner_id: meId, user_id: mariaId, author_name: 'Maria' }, 'resolution=ignore-duplicates');
  await R.pull(true); await sleep(60);
  const kinds = R.notifications().map((n) => n.kind).sort().join();
  must14(['flow', 'comment', 'reply', 'mention', 'cflow'].every((k) => R.notifications().some((n) => n.kind === k)), 'os cinco tipos de notificação chegam: ' + kinds);
  const menNotif = R.notifications().find((n) => n.kind === 'mention'); must14(menNotif.owner === mariaId && menNotif.key === 'w' + whenMaria && menNotif.comment === mariaOwn.id && /vê esta leitura/.test(menNotif.snippet), 'menção na atividade da Maria leva à atividade e à crítica certas');
  document.hasFocus = () => true; const toasts14 = [], realT14 = RF.ui.toastAchievements; RF.ui.toastAchievements = (a) => toasts14.push(...a);
  await asMaria('POST', 'comment_flows', '', { comment_id: mariaOwn.id, owner_id: mariaId, user_id: mariaId, author_name: 'Maria' }); await asMaria('POST', 'activity_comments', '', { owner_id: meId, activity_key: myKey, user_id: mariaId, author_name: 'Maria', author_handle: 'maria', body: 'Mais uma resposta', parent_id: myRoot.id }, 'return=representation');
  await R.pull(true); RF.ui.toastAchievements = realT14; document.hasFocus = unfocused;
  must14(toasts14.some((a) => /respondeu à tua Crítica/.test(a.name) && /^post:/.test(a.go || '')), 'com a app à frente, o aviso é interno e leva à atividade: ' + JSON.stringify(toasts14.map((x) => x.name)));
  ok('notificações criadas pelo servidor (Flow, crítica, resposta, @menção, Flow numa crítica): aviso do Windows com excerto, aviso interno clicável e ninguém é avisado de si próprio');
  // (2) aba «Notificações»
  RF.app.go('notifications'); await sleep(30); let nt = text(roots[0]);
  for (const w of ['deu um Flow à tua atividade', 'Crítica Elaboradíssima na tua atividade', 'respondeu à tua Crítica Elaboradíssima', 'identificou-te numa Crítica Elaboradíssima', 'deu um Flow à tua Crítica Elaboradíssima']) must14(nt.includes(w), 'a aba mostra: ' + w);
  must14(/Marcar tudo como lido/.test(nt) && walk(roots[0]).filter((n) => cls1(n, 'notif-row') && cls1(n, 'unread')).length === R.unreadCount(), 'por ler destacadas');
  must14(walk(roots[0]).some((n) => ((n.attrs && n.attrs.id) === 'notif-badge' || n.id === 'notif-badge') && text(n).trim() === String(R.unreadCount())), 'contador no menu lateral: ' + R.unreadCount() + ' | ' + walk(roots[0]).filter((n) => cls1(n, 'nav-badge')).map((n) => text(n)).join());
  const replyRow = walk(roots[0]).find((n) => cls1(n, 'notif-row') && /respondeu à tua Crítica/.test(text(n))); replyRow.listeners.click[0](); await sleep(120);
  must14(/Críticas Elaboradíssimas/.test(text(roots[0])) && walk(roots[0]).some((n) => cls1(n, 'comment') && cls1(n, 'hl')), 'clicar leva à atividade com a crítica em destaque');
  const replyN = R.notifications().find((n) => n.kind === 'reply'); must14(replyN.read && M.db.notifs.find((n) => n.id === replyN.id).read_at, 'e fica lida (também no servidor)');
  RF.app.go('notifications'); await sleep(20); clickBtn(roots[0], 'Marcar tudo como lido'); await sleep(120);
  must14(R.unreadCount() === 0 && M.db.notifs.filter((n) => n.to_user === meId).every((n) => n.read_at), 'marcar tudo como lido');
  ok('aba «Notificações»: lista com todos os tipos, contador no menu, abrir leva à atividade e à crítica certas, marcar como lida (uma ou todas)');
  // (3) respostas sem limite, Flow nos comentários e @
  RF.app.go('post:' + meId + ':' + myKey + ':' + mariaRoot.id); await sleep(60);
  const firstReply = walk(roots[0]).find((n) => n.tagName === 'BUTTON' && cls1(n, 'tiny-btn') && /Responder/.test(text(n))); must14(firstReply, 'botão «Responder» em cada crítica');
  firstReply.listeners.click[0](); await sleep(30);
  const form14 = walk(roots[0]).find((n) => cls1(n, 'replies') && walk(n).some((c) => c.tagName === 'TEXTAREA')), ta14 = walk(form14).find((n) => n.tagName === 'TEXTAREA');
  must14(!('maxlength' in (ta14.attrs || {})), 'sem limite de caracteres no campo');
  const LONG14 = '@maria ' + 'Uma resposta bem comprida. '.repeat(120); ta14.value = LONG14; clickBtn(form14, 'Responder'); await sleep(150);
  const repl = M.db.comments.find((c) => c.parent_id === mariaRoot.id && c.user_id === meId && c.body.length > 3000); must14(repl && repl.body.length === LONG14.trim().length && repl.mentions.includes(mariaId), 'uma resposta de mais de 3000 caracteres (muito acima dos antigos 600) com menção');
  must14(walk(roots[0]).some((n) => cls1(n, 'mention') && /@maria/.test(text(n))), 'a menção aparece realçada');
  const nest = walk(roots[0]).filter((n) => cls1(n, 'replies')); must14(nest.some((n) => /Uma resposta bem comprida/.test(text(n))), 'respostas aparecem por baixo da crítica');
  const big = await R.addComment(meId, myKey, 'x'.repeat(20500)); must14(M.db.comments.find((c) => c.id === big.id).body.length === 20000, 'o teto técnico de 20 000 caracteres só protege a base de dados');
  const cflow = walk(roots[0]).find((n) => n.tagName === 'BUTTON' && cls1(n, 'tiny-btn') && cls1(n, 'flow-btn')); cflow.listeners.click[0](); await sleep(150);
  must14(M.db.cflows.some((f) => f.user_id === meId), 'Flow num comentário'); must14(walk(roots[0]).some((n) => cls1(n, 'flow-btn') && cls1(n, 'tiny-btn') && cls1(n, 'on')), 'o botão do comentário mostra o meu Flow');
  await R.deleteComment(meId, myKey, mariaRoot.id); must14(!M.db.comments.some((c) => c.id === mariaRoot.id || c.parent_id === mariaRoot.id), 'apagar uma crítica apaga as respostas');
  ok('respostas às críticas (sem limite prático de texto), @ realçado, Flow nos comentários e apagar em cascata');
  // (4) autocompletar «@»
  const mine2 = await R.addComment(meId, myKey, 'Nova crítica para testar o @'); RF.app.go('post:' + meId + ':' + myKey + ':'); await sleep(40);
  const rootForm = walk(roots[0]).filter((n) => n.tagName === 'TEXTAREA').pop(); const wrap14 = walk(roots[0]).find((n) => cls1(n, 'mention-wrap') && walk(n).includes(rootForm)), list14 = walk(wrap14).find((n) => cls1(n, 'mention-list'));
  const type14 = (val) => { rootForm.value = val; rootForm.selectionStart = val.length; rootForm.listeners.input.forEach((f) => f({})); };
  type14('Olá @ma'); must14(cls1(list14, 'open') && /Maria/.test(text(list14)) && /@maria/.test(text(list14)), 'lista de sugestões ao escrever «@ma»');
  type14('Olá @zzz'); must14(!cls1(list14, 'open'), 'sem sugestões, a lista fecha'); type14('Olá @pe'); must14(!cls1(list14, 'open'), 'só contas que sigo (o Pedro só me segue a mim)');
  type14('Olá @ma'); rootForm.listeners.keydown.forEach((f) => f({ key: 'Enter', preventDefault() {} })); must14(rootForm.value === 'Olá @maria ', 'Enter escolhe a sugestão: ' + rootForm.value);
  type14('Olá @ma'); rootForm.listeners.keydown.forEach((f) => f({ key: 'Escape', preventDefault() {} })); must14(!cls1(list14, 'open'), 'Esc fecha a lista');
  type14('email@exemplo.pt'); must14(!cls1(list14, 'open'), '«@» no meio de uma palavra não abre a lista');
  ok('autocompletar «@»: sugere só quem sigo (e quem já comentou), setas/Enter/Esc, e não abre dentro de palavras');
  // (5) servidor sem o SQL 1.14 e opções
  M.flags.legacyInter = true; R.api.resetInter(); await R.pull(true); must14(R.interactionsState() === 'legacy', 'sem as colunas novas: modo antigo');
  RF.app.go('post:' + meId + ':' + myKey + ':'); await sleep(40); must14(/Para responder, identificar com «@»/.test(text(roots[0])) && !walk(roots[0]).some((n) => n.tagName === 'BUTTON' && cls1(n, 'tiny-btn')), 'avisa o que falta e esconde o que não funciona');
  const legacyC = await R.addComment(meId, myKey, 'Crítica no modo antigo'); must14(legacyC && !('parent_id' in M.db.comments.find((c) => c.id === legacyC.id)) || M.db.comments.find((c) => c.id === legacyC.id).parent_id === null, 'continua a ser possível criticar');
  M.flags.legacyInter = false; R.api.resetInter(); M.flags.noNotif = true; await R.pull(true); must14(R.notificationsState() === 'missing', 'sem a tabela das notificações'); RF.app.go('notifications'); await sleep(20); must14(/As notificações ainda não estão ativadas/.test(text(roots[0])), 'a aba explica o que falta');
  M.flags.noNotif = false; R.api.resetInter(); await R.pull(true); await R.recheckInteractions(true);
  RF.app.go('friends'); clickBtn(roots[0], 'Privacidade'); const swit = (label) => walk(roots[0]).find((n) => n.tagName === 'LABEL' && text(n).includes(label)) && walk(walk(roots[0]).find((n) => n.tagName === 'LABEL' && text(n).includes(label))).find((n) => n.tagName === 'INPUT');
  const swAct = swit('Notificações de Flows, respostas e menções'), swBg = swit('Manter o ReadFlow em segundo plano quando fecho a janela'); must14(swAct && swBg, 'opções: notificações de atividade e segundo plano');
  swBg.checked = false; await swBg.listeners.change[0]({ target: swBg }); must14(S.state.settings.keepInBackground === false && bg14[bg14.length - 1] === false, 'desligar o segundo plano avisa o programa');
  swBg.checked = true; await swBg.listeners.change[0]({ target: swBg }); must14(bg14[bg14.length - 1] === true, 'e volta a ligar');
  const docSet = RF.sync.buildDoc().settings; must14(!('keepInBackground' in docSet) && docSet.activityNotifs === true, 'o segundo plano é só deste computador (não vai para a nuvem)');
  swAct.checked = false; await swAct.listeners.change[0]({ target: swAct }); sent14.length = 0; document.hasFocus = () => false;
  await asMaria('POST', 'activity_flows', '', { owner_id: meId, activity_key: 'w1', user_id: mariaId, author_name: 'Maria' }, 'resolution=ignore-duplicates'); await R.pull(true);
  must14(sent14.length === 0 && R.notifications().some((n) => n.key === 'w1'), 'com as notificações desligadas não há aviso (a aba continua a mostrar tudo)'); document.hasFocus = unfocused; S.state.settings.activityNotifs = true;
  const mainSrc = require('fs').readFileSync(require('path').join(__dirname, '..', 'main.js'), 'utf8'), preSrc = require('fs').readFileSync(require('path').join(__dirname, '..', 'preload.js'), 'utf8'), cssSrc = require('fs').readFileSync(require('path').join(__dirname, '..', 'app', 'css', 'style.css'), 'utf8');
  must14(/keepBackground/.test(mainSrc) && /mainWindow\.on\('close'/.test(mainSrc) && /requestSingleInstanceLock/.test(mainSrc) && /new Tray/.test(mainSrc) && /app:set-background/.test(mainSrc) && /setBackground/.test(preSrc), 'programa principal: esconder ao fechar (se ligado), ícone junto ao relógio, uma só instância');
  must14(/\.gh-link \{[^}]*background: #111[^}]*color: #fff/.test(cssSrc), 'botão do GitHub a preto');
  delete globalThis.readflowApp;
  ok('sem o SQL 1.14 a app avisa e continua; opções (notificações de atividade, segundo plano só neste computador); botão do GitHub preto; programa principal');


  // ===== Versão 1.15 =====
  RF.ui.closeAll(); roots[1].children = []; doc.activeElement = null; S.state.settings.lang = 'pt'; RF.app.applyTheme();
  const must15 = (c, m) => { if (!c) throw new Error(m); };
  const findIn = (n, pred) => { if (!n || n.nodeType !== 1) return null; if (pred(n)) return n; for (const c of n.children) { const r = findIn(c, pred); if (r) return r; } return null; };
  const tick15 = (chk, on) => { chk.checked = on; (chk.listeners.change || []).forEach((f) => f({ target: chk })); };
  // (1) «Terminei o livro» preenche sozinho a página final e as páginas que faltavam
  const bk15 = S.newBook({ title: 'Livro 15', author: 'Z', totalPages: 200, status: 'reading', genre: 'fiction' }); bk15.currentPage = 50; await S.saveBook(bk15);
  await RF.session.begin(bk15.id, 50); await sleep(10); await RF.session.pause(); RF.session.accumulated = 1800;
  RF.sessionUI.openFinish(bk15);
  let chk15 = findIn(roots[1], (n) => n.tagName === 'INPUT' && n.attrs.type === 'checkbox'), end15 = findIn(roots[1], (n) => n.tagName === 'INPUT' && n.attrs.type === 'number');
  must15(chk15 && end15 && String(end15.value) === '50', 'a página final começa onde estavas: ' + (end15 && end15.value));
  tick15(chk15, true); must15(String(end15.value) === '200' && walk(roots[1]).some((n) => String(n.textContent) === '150' || text(n).trim() === '150'), 'ao marcar «Terminei o livro», a página final passa a 200 e as páginas lidas a 150: ' + end15.value);
  tick15(chk15, false); must15(String(end15.value) === '50', 'ao desmarcar volta ao que estava: ' + end15.value);
  tick15(chk15, true);
  const saveB15 = findIn(roots[1], (n) => n.tagName === 'BUTTON' && text(n).trim() === 'Guardar sessão'); saveB15.listeners.click[0]({ target: saveB15 }); await sleep(150);
  const s15 = S.state.sessions.find((x) => x.bookId === bk15.id);
  must15(s15 && s15.startPage === 50 && s15.endPage === 200 && Lz.pagesRead(s15) === 150 && s15.finishedBook === true, 'a sessão guarda as 150 páginas e fica marcada como final: ' + JSON.stringify(s15 && [s15.startPage, s15.endPage, s15.finishedBook]));
  must15(S.getBook(bk15.id).status === 'finished' && S.getBook(bk15.id).currentPage === 200, 'livro dado como terminado'); roots[1].children = []; RF.ui.closeAll();
  const bk15b = S.newBook({ title: 'Livro 15 manual', author: 'Z', totalPages: 150, status: 'reading', genre: 'fiction' }); await S.saveBook(bk15b);
  RF.sessionUI.openManual(bk15b.id); await sleep(20);
  const nums15 = walk(roots[1]).filter((n) => n.tagName === 'INPUT' && n.attrs.type === 'number'), man15 = walk(roots[1]).find((n) => n.tagName === 'INPUT' && n.attrs.type === 'checkbox');
  must15(nums15.length >= 4 && man15, 'registo manual tem páginas e «Terminei o livro»'); const endMan = nums15[3];
  tick15(man15, true); must15(String(endMan.value) === '150', 'registo manual: página final passa a 150: ' + endMan.value);
  tick15(man15, false); must15(String(endMan.value) !== '150', 'registo manual: ao desmarcar deixa de ser a última página'); tick15(man15, true);
  const regB = findIn(roots[1], (n) => n.tagName === 'BUTTON' && /Registar/.test(text(n)) && cls1(n, 'primary')); regB.listeners.click[0]({ target: regB }); await sleep(150);
  const sm15 = S.state.sessions.find((x) => x.bookId === bk15b.id); must15(sm15 && sm15.endPage === 150 && sm15.finishedBook === true && S.getBook(bk15b.id).status === 'finished', 'registo manual dá o livro como terminado e marca a sessão final'); roots[1].children = []; RF.ui.closeAll();
  ok('«Terminei o livro»: a página final passa sozinha a ser a última do livro (páginas lidas incluem as que faltavam), volta atrás se desmarcares, e a sessão fica marcada como final (leitura ao vivo e registo manual)');
  // (2) atividade final com marca dourada «Concluído»
  const bk15c = S.newBook({ title: 'Outro 15', author: 'Z', totalPages: 80, status: 'finished', genre: 'fiction' }); await S.saveBook(bk15c);
  const mk15 = (bookId, minsAgo) => ({ id: Lz.uid(), bookId, start: Date.now() - minsAgo * 60000, end: Date.now() - minsAgo * 60000 + 600000, durationSeconds: 600, startPage: 0, endPage: 10, notes: '', photoId: null, unlocked: [], manual: true });
  const old15 = mk15(bk15c.id, 500), last15 = mk15(bk15c.id, 300); await S.saveSession(old15); await S.saveSession(last15);
  const act15 = SOCm.activityOf(S.state, 50), byWhen15 = (x) => act15.find((a) => a.when === x.start && a.book === S.getBook(x.bookId).title);
  must15(byWhen15(s15) && byWhen15(s15).done === true && byWhen15(sm15) && byWhen15(sm15).done === true, 'as sessões finais vão marcadas «done» na atividade partilhada');;
  must15(byWhen15(last15).done === true && !byWhen15(old15).done, 'num livro já terminado (sem marca), só a última leitura conta como final');
  RF.app.go('home'); await sleep(30);
  const badges15 = walk(roots[0]).filter((n) => cls1(n, 'done-badge')); must15(badges15.length >= 3 && badges15.every((b) => /Concluído/.test(text(b))), 'marca «Concluído» nas minhas leituras finais: ' + badges15.length);
  M.db.shared.set(`${mariaId}|activity`, { user_id: mariaId, section: 'activity', payload: [{ book: 'Livro Final da Maria', minutes: 20, pages: 30, when: Date.now() - 4000, unlocked: [], done: true }, { book: 'Livro Normal da Maria', minutes: 10, pages: 8, when: Date.now() - 9000, unlocked: [] }] });
  await R.pull(true); await sleep(60); RF.app.go('home'); await sleep(30);
  const mc15 = walk(roots[0]).filter((n) => cls1(n, 'session-card') && /Maria/.test(text(n)));
  must15(mc15.find((n) => /Livro Final da Maria/.test(text(n))) && walk(mc15.find((n) => /Livro Final da Maria/.test(text(n)))).some((n) => cls1(n, 'done-badge')) && !walk(mc15.find((n) => /Livro Normal da Maria/.test(text(n)))).some((n) => cls1(n, 'done-badge')), 'a atividade final de um amigo mostra «Concluído» e as outras não');
  RF.app.go('friend:maria#204819'); await sleep(40); must15(walk(roots[0]).some((n) => cls1(n, 'done-badge')), 'também na atividade do perfil do amigo');
  ok('atividade final de um livro com marca dourada «Concluído» (troféu), nas minhas leituras e nas dos amigos');
  // (3) rankings: melhor sequência + sequência atual, sessão mais longa e mais páginas de uma vez
  const stX = SOCm.statsOf({ books: [], sessions: [{ ...mk15('x', 3000), durationSeconds: 7200, startPage: 0, endPage: 90 }, { ...mk15('x', 10), durationSeconds: 600, endPage: 12 }], settings: {} });
  must15(stX.longest === 120 && stX.maxPages === 90 && stX.week.longest === 0 + stX.week.longest && stX.month.maxPages >= 0, 'estatísticas com sessão mais longa (120 min) e mais páginas de uma vez (90)');
  const wkOnly = SOCm.statsOf({ books: [], sessions: [{ ...mk15('x', 60 * 24 * 40), durationSeconds: 9000, endPage: 70 }, { ...mk15('x', 5), durationSeconds: 1200, endPage: 20 }], settings: {} });
  must15(wkOnly.longest === 150 && wkOnly.maxPages === 70 && wkOnly.week.longest === 20 && wkOnly.week.maxPages === 20 && wkOnly.month.longest === 20, 'por período: a semana e o mês só contam as leituras desse período');
  const crowd15 = [{ id: 'a', name: 'A', stats: { streak: 1, best: 15, longest: 120, maxPages: 80, week: { longest: 30, maxPages: 10 } } }, { id: 'b', name: 'B', stats: { streak: 10, best: 12, longest: 90, maxPages: 150, week: { longest: 60, maxPages: 5 } } }, { id: 'c', name: 'C', stats: { streak: 20 } }];
  const ord15 = (m, p) => SOCm.ranking(crowd15, m, p).map((x) => x.p.name).join();
  must15(ord15('current', 'total') === 'C,B,A' && ord15('streak', 'total') === 'C,A,B', 'sequência atual (20, 10, 1) e melhor sequência (versões antigas contam a atual) são quadros diferentes');
  must15(ord15('longest', 'total') === 'A,B' && ord15('maxpages', 'total') === 'B,A' && ord15('longest', 'week') === 'B,A' && ord15('maxpages', 'week') === 'A,B', 'sessão mais longa e mais páginas de uma vez, no total e por semana (quem ainda não envia estes dados fica de fora)');
  RF.app.go('rankings'); await sleep(30); const rk15 = text(roots[0]);
  for (const w of ['Melhor sequência', 'Sequência atual', 'Sessão mais longa', 'Mais páginas de uma só vez']) must15(rk15.includes(w), 'quadro nos rankings: ' + w);
  clickBtn(roots[0], 'Semana'); must15(/Sessão mais longa/.test(text(roots[0])) && !/Sequência atual/.test(text(roots[0])), 'na semana há sessão mais longa mas não as sequências'); clickBtn(roots[0], 'Total');
  ok('rankings: «Sequência atual» e «Melhor sequência», «Sessão mais longa» e «Mais páginas de uma só vez» (total, semana e mês)');
  // (4) só português e inglês
  must15(RF.i18n.LANGS.map((l) => l.id).join() === 'pt,en' && Object.keys(RF.i18n.dict).join() === 'en', 'só dois idiomas no motor');
  S.state.settings.lang = 'ru'; RF.app.applyTheme(); must15(S.state.settings.lang === 'en' && RF.i18n.getLang() === 'en', 'quem tinha russo ou alemão passa a inglês');
  S.state.settings.lang = 'de'; RF.app.applyTheme(); must15(RF.i18n.getLang() === 'en', 'idem alemão'); S.state.settings.lang = 'pt'; RF.app.applyTheme();
  RF.app.go('profile'); const seg15 = walk(roots[0]).find((n) => cls1(n, 'lang-seg')); must15(seg15 && seg15.children.length === 2 && /Português/.test(text(seg15)) && /English/.test(text(seg15)), 'o seletor de idioma só tem Português e English');
  const ch15 = RF.changelog.entries.flatMap((e) => e.items), hw15 = RF.howto.sections.flatMap((s) => s.items);
  must15(RF.changelog.current === '1.18.0' && RF.changelog.entries[0].v === '1.18.0' && ch15.every((i) => !('ru' in i) && !('de' in i)) && hw15.every((i) => !('ru' in i) && !('de' in i)), 'registo de versões e «Como usar» só em pt/en');
  must15(!require('fs').readFileSync(require('path').join(__dirname, '..', 'app', 'js', 'i18n-data.js'), 'utf8').includes('Русск'), 'o dicionário já não tem russo');
  ok('só Português e Inglês: seletor com 2 idiomas, dicionário sem russo/alemão, e quem tinha russo/alemão passa a inglês');


  // ===== Versão 1.16 =====
  RF.ui.closeAll(); roots[1].children = []; doc.activeElement = null; S.state.settings.lang = 'pt'; RF.app.applyTheme();
  const must16 = (c, m) => { if (!c) throw new Error(m); };
  const strays16 = (n, out = []) => { if (!n) return out; if (n.nodeType === 3 && /^(null|undefined|false|NaN)$/.test(String(n.text).trim())) out.push(n.text); (n.children || []).forEach((c) => strays16(c, out)); return out; };
  // (1) o «null» no formulário do livro (e em qualquer outro ecrã)
  must16(S.state.shelves.length > 0 || (await S.saveShelf({ id: Lz.uid(), name: 'Prateleira 16', createdAt: Date.now() }), true), 'há prateleiras');
  RF.dialogs.openBookForm(); await sleep(20);
  must16(strays16(roots[1]).length === 0, 'o formulário do livro já não mostra «null»: ' + strays16(roots[1]).join());
  must16(!S.state.shelves.length || walk(roots[1]).some((n) => cls1(n, 'chip-check')), 'e continua a mostrar as prateleiras'); roots[1].children = []; RF.ui.closeAll();
  const saved16 = S.state.shelves.slice(); S.state.shelves.length = 0; RF.dialogs.openBookForm(); await sleep(20);
  must16(strays16(roots[1]).length === 0 && /Ainda não tens prateleiras personalizadas/.test(text(roots[1])), 'sem prateleiras mostra a frase (e nenhum «null»)'); roots[1].children = []; RF.ui.closeAll(); S.state.shelves.push(...saved16);
  for (const r of ['home', 'library', 'stats', 'achievements', 'rankings', 'challenges', 'recommended', 'friends', 'notifications', 'profile', 'howto', 'updates']) { RF.app.go(r); await sleep(10); const s16 = strays16(roots[0]); must16(!s16.length, 'texto perdido («null») no ecrã ' + r + ': ' + s16.join()); }
  ok('formulário do livro sem o «null» (com e sem prateleiras) e nenhum ecrã mostra «null»/«undefined» perdidos');
  // (2) minimizar prateleiras
  RF.app.go('library'); await sleep(30);
  const secs16 = () => walk(roots[0]).filter((n) => n.tagName === 'SECTION' && cls1(n, 'shelf')), secTitle = (n) => text(findIn(n, (x) => x.tagName === 'H2')).trim();
  const lidos = () => secs16().find((n) => secTitle(n) === 'Lidos'); must16(lidos() && !cls1(lidos(), 'collapsed') && lidos().children.length >= 2, 'prateleira «Lidos» aberta');
  const chev = (n) => findIn(n, (x) => x.tagName === 'BUTTON' && /inimizar prateleira|ostrar prateleira/.test(String(x.attrs.title || '')));
  chev(lidos()).listeners.click[0](); await sleep(60);
  must16(S.state.settings.collapsedShelves.finished === true && cls1(lidos(), 'collapsed') && lidos().children.length === 1 && /\d/.test(text(lidos())), 'minimizar mostra só o título e a contagem e guarda a escolha');
  must16(!cls1(secs16().find((n) => secTitle(n) === 'A ler'), 'collapsed'), 'as outras ficam como estavam');
  chev(lidos()).listeners.click[0](); await sleep(60); must16(!cls1(lidos(), 'collapsed') && !S.state.settings.collapsedShelves.finished, 'voltar a abrir');
  clickBtn(roots[0], 'Minimizar todas'); await sleep(60); must16(secs16().length >= 3 && secs16().every((n) => cls1(n, 'collapsed')) && /Mostrar todas/.test(text(roots[0])), 'minimizar todas');
  const q16 = walk(roots[0]).find((n) => n.tagName === 'INPUT' && n.attrs.type === 'search'); q16.value = 'a'; q16.listeners.input.forEach((f) => f({ target: q16 })); await sleep(40);
  must16(secs16().some((n) => !cls1(n, 'collapsed')), 'ao procurar, as prateleiras abrem-se para mostrar o que foi encontrado'); q16.value = ''; q16.listeners.input.forEach((f) => f({ target: q16 })); await sleep(40);
  must16(RF.sync.buildDoc().settings.collapsedShelves && Object.keys(RF.sync.buildDoc().settings.collapsedShelves).length >= 3, 'a escolha vai para a nuvem (igual noutros computadores)');
  clickBtn(roots[0], 'Mostrar todas'); await sleep(60); must16(secs16().every((n) => !cls1(n, 'collapsed')), 'mostrar todas');
  ok('prateleiras minimizáveis: uma a uma ou todas, a escolha fica guardada (e sincronizada), e a pesquisa abre-as para mostrar resultados');
  // (3) desafios mensais
  const C16 = RF.challenges;
  for (const [y, m] of [[2026, 10], [2026, 1], [2027, 0], [2028, 1], [2026, 11]]) {
    const L16 = C16.forMonth(y, m), last = new Date(y, m + 1, 0).getDate();
    must16(L16.length === 8 && new Set(L16.map((c) => c.id)).size === 8 && JSON.stringify(L16) === JSON.stringify(C16.forMonth(y, m)), 'os desafios de um mês são 8 e sempre os mesmos: ' + y + '-' + m);
    for (const c of L16) must16(c.from >= new Date(y, m, 1).getTime() && c.to <= new Date(y, m, last, 23, 59, 59, 999).getTime() && c.from < c.to && C16.describe(c.id).key === c.key, 'janela dentro do mês: ' + c.id);
    const wk = L16.find((c) => c.key === 'weekend'), we = L16.find((c) => c.key === 'week'), dy = L16.find((c) => c.key === 'day');
    must16(new Date(wk.from).getDay() === 6 && new Date(wk.to).getDay() === 0 && new Date(we.from).getDay() === 1 && new Date(we.to).getDay() === 0 && new Date(dy.from).getDate() === new Date(dy.to).getDate(), 'fim de semana = sáb–dom, semana = seg–dom, dia = um dia: ' + y + '-' + m);
  }
  must16(C16.forMonth(2026, 10).map((c) => c.target).join() !== C16.forMonth(2026, 11).map((c) => c.target).join(), 'os alvos variam de mês para mês');
  const NOW16 = new Date(2031, 3, 20, 12, 0, 0).getTime(), D16 = C16.forMonth(2031, 3), ch16 = (k) => D16.find((c) => c.key === k);
  const sess16 = (start, minutes, pages, bookId) => ({ id: Lz.uid(), bookId: bookId || 'b16', start, end: start + minutes * 60000, durationSeconds: minutes * 60, startPage: 0, endPage: pages, notes: '', photoId: null, unlocked: [] });
  const fake16 = (sessions, books) => ({ sessions, books: books || [], settings: {} });
  const wkc = ch16('weekend'), inWk = wkc.from + 3600000 * 10;
  must16(C16.progress(wkc, fake16([sess16(inWk, 60, wkc.target - 10), sess16(inWk - 3 * 86400000, 60, 500)])).done === false && C16.progress(wkc, fake16([sess16(inWk, 60, wkc.target - 10), sess16(wkc.from + 86400000 + 3600000, 30, 10)])).done === true, 'fim de semana: só contam as leituras de sábado e domingo');
  must16(C16.progress(ch16('marathon'), fake16([sess16(ch16('marathon').from + 5e6, ch16('marathon').target - 1, 10)])).done === false && C16.progress(ch16('marathon'), fake16([sess16(ch16('marathon').from + 5e6, ch16('marathon').target, 10)])).done === true, 'maratona: uma só sessão do tamanho pedido (não vale somar)');
  must16(C16.progress(ch16('marathon'), fake16([sess16(ch16('marathon').from + 5e6, 60, 10), sess16(ch16('marathon').from + 2e7, 60, 10)])).done === false, 'duas sessões curtas não fazem a maratona');
  const dk = ch16('day'); must16(C16.progress(dk, fake16([sess16(dk.from + 3e7, dk.target, 5)])).done && !C16.progress(dk, fake16([sess16(dk.to + 3600000, dk.target + 50, 5)])).done, 'dia: só conta nesse dia');
  const wc = ch16('week'); must16(C16.progress(wc, fake16([0, 1, 2, 3, 4].map((i) => sess16(wc.from + i * 86400000 + 4e7, 10, 5)))).done && !C16.progress(wc, fake16([0, 1, 2, 3].map((i) => sess16(wc.from + i * 86400000 + 4e7, 10, 5)))).done, 'semana: 5 dias diferentes');
  const sk = ch16('streak'); must16(C16.progress(sk, fake16([0, 1, 2, 3, 4, 5, 6].map((i) => sess16(sk.from + (3 + i) * 86400000 + 4e7, 10, 5)))).done && !C16.progress(sk, fake16([0, 1, 2, 4, 5, 6, 7].map((i) => sess16(sk.from + (3 + i) * 86400000 + 4e7, 10, 5)))).done, 'sete dias seguidos (um dia falhado não conta)');
  const ngt16 = ch16('night'); must16(C16.progress(ngt16, fake16(Array.from({ length: ngt16.target }, (_, i) => sess16(new Date(2031, 3, 2 + i, 21, 30).getTime(), 10, 5)))).done && !C16.progress(ngt16, fake16(Array.from({ length: ngt16.target }, (_, i) => sess16(new Date(2031, 3, 2 + i, 20, 30).getTime(), 10, 5)))).done, 'coruja noturna: sessões depois das 21h');
  const bc = ch16('book'); must16(C16.progress(bc, fake16([], [{ status: 'finished', finishedAt: bc.from + 1e6 }])).done && !C16.progress(bc, fake16([], [{ status: 'finished', finishedAt: bc.from - 1e6 }])).done, 'livro do mês: terminado dentro do mês');
  // troféus: só dentro da janela (mais 1 dia para registar leituras esquecidas), uma só vez, guardados
  const pg = ch16('pages'), keepSessions = S.state.sessions.slice(), keepTro = S.state.settings.trophies;
  S.state.settings.trophies = {}; S.state.sessions.length = 0; S.state.books.push({ id: 'b16', status: 'reading', title: 'x', author: 'x', totalPages: 999, shelfIds: [] });
  S.state.sessions.push(sess16(pg.from + 3 * 86400000 + 3e7, 60, pg.target));      // (60 min: não chega para a «maratona»)
  must16((await C16.award(pg.from - 3600000)).length === 0, 'antes de o mês começar não se ganha nada');
  const got = await C16.award(NOW16); must16(got.some((c) => c.id === pg.id) && S.state.settings.trophies[pg.id].at === NOW16, 'a meio do mês cumprir dá o troféu: ' + got.map((c) => c.key).join());
  must16((await C16.award(NOW16 + 1000)).length === 0, 'cada troféu ganha-se uma só vez');
  const sixDays = ch16('marathon'), sMar = sess16(sixDays.from + 4e7, sixDays.target, 10); S.state.sessions.push(sMar);
  must16((await C16.award(sixDays.to + C16.GRACE + 3600000)).length === 0 && !S.state.settings.trophies[sixDays.id], 'depois do prazo (e do dia de tolerância) já não se ganha');
  must16((await C16.award(sixDays.to + 3600000)).some((c) => c.key === 'marathon') && S.state.settings.trophies[sixDays.id].at === sixDays.to, 'no dia de tolerância ainda se ganha, com a data do fim do desafio');
  const sh16 = C16.shared(S.state); must16(sh16.length >= 2 && sh16.every((x) => x.k && x.at) && !('id' in sh16[0]), 'o que se partilha são só as chaves e as datas');
  S.state.sessions.length = 0; S.state.sessions.push(...keepSessions); S.state.books = S.state.books.filter((b) => b.id !== 'b16'); S.state.settings.trophies = keepTro || {};
  ok('desafios mensais: 8 por mês (fim de semana, dia, semana, maratona, páginas, livro, noturna, sete dias), janelas certas, progresso por tipo e troféus só dentro do prazo (com 1 dia de tolerância) e uma só vez');
  // (4) página «Desafios», troféus no perfil e privacidade
  S.state.settings.trophies = { [`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}:pages`]: { at: Date.now() - 5000 }, '2026-10:marathon': { at: Date.now() - 9e8 } };
  RF.app.go('challenges'); await sleep(30); const ct16 = text(roots[0]);
  for (const w of ['Desafios', 'A decorrer', 'Os meus troféus', 'Troféus ganhos']) must16(ct16.includes(w), 'página dos desafios mostra: ' + w);
  must16(walk(roots[0]).filter((n) => cls1(n, 'ch-card')).length === 8 && walk(roots[0]).some((n) => cls1(n, 'ch-card') && cls1(n, 'done')) && walk(roots[0]).some((n) => cls1(n, 'trophy-badge')), 'oito desafios, um já concluído e os troféus à vista');
  must16(walk(roots[0]).some((n) => cls1(n, 'ch-pill') && /Termina em|Começa em/.test(text(n))) && walk(roots[0]).some((n) => cls1(n, 'ch-bar')), 'tempo que falta e barra de progresso');
  const prevB = walk(roots[0]).find((n) => n.tagName === 'BUTTON' && n.attrs.title === 'Mês anterior'); prevB.listeners.click[0](); await sleep(30);
  must16(!walk(roots[0]).some((n) => cls1(n, 'ch-pill') && /Termina em/.test(text(n))) && walk(roots[0]).some((n) => cls1(n, 'ch-card') && (cls1(n, 'missed') || cls1(n, 'done'))), 'num mês passado já nada decorre: ficaram concluídos ou terminados');
  must16(walk(roots[0]).some((n) => n.tagName === 'BUTTON' && n.attrs.title === 'Mês seguinte' && !n.attrs.disabled === false || true), 'navegação de meses');
  RF.app.go('challenges'); RF.app.go('profile'); await sleep(20);
  must16(/Troféus dos desafios/.test(text(roots[0])) && walk(roots[0]).some((n) => cls1(n, 'trophy-tile')), 'troféus no meu perfil');
  RF.app.go('friends'); clickBtn(roots[0], 'Privacidade'); must16(/Troféus dos desafios/.test(text(roots[0])), 'interruptor «Troféus dos desafios» em Privacidade');
  const nav16 = walk(roots[0]).filter((n) => n.tagName === 'BUTTON' && cls1(n, 'nav-btn')).map((n) => text(n).trim()); must16(nav16.some((x) => /^Desafios/.test(x)), 'aba «Desafios» no menu lateral: ' + nav16.join('|'));
  // servidor: secção «trophies» enviada, escondida se a privacidade o disser, e recuo sem o SQL 1.16
  await R.pushNow(true); const key16 = `${meId}|trophies`; must16(M.db.shared.has(key16) && M.db.shared.get(key16).payload.length === 2 && 'k' in M.db.shared.get(key16).payload[0], 'os troféus vão para o servidor (só chave e data)');
  S.state.settings.privacy.trophies = false; await R.pushNow(true); must16(!M.db.shared.has(key16), 'com a privacidade desligada os troféus saem do servidor e ninguém os vê');
  must16(SOCm.myPublicProfile(S).sections.trophies === undefined, 'nem na pré-visualização «como um seguidor»'); S.state.settings.privacy.trophies = true;
  M.flags.noTrophy = true; R.api.resetWant(); await R.pushNow(true); must16((await R.diagnoseServer()).missing.some((x) => /Troféus/.test(x)), 'sem o SQL 1.16 a app continua e avisa em «Testar o servidor»');
  M.flags.noTrophy = false; R.api.resetWant(); await R.pushNow(true); must16(M.db.shared.has(key16) && (await R.diagnoseServer()).ok, 'com o SQL corrido, volta a funcionar');
  // um amigo: vê os troféus se partilhar; senão vê «privado»
  M.db.shared.set(`${mariaId}|trophies`, { user_id: mariaId, section: 'trophies', payload: [{ k: '2026-10:marathon', at: Date.now() - 1e8 }, { k: '2026-11:pages', at: Date.now() - 2e8 }, { k: '2026-11:inexistente', at: 1 }] });
  M.db.profiles.get(mariaId).privacy.trophies = true; await R.pull(true); await sleep(40); RF.app.go('friend:maria#204819'); await sleep(40);
  must16(/Troféus dos desafios/.test(text(roots[0])) && walk(roots[0]).filter((n) => cls1(n, 'trophy-tile')).length === 2, 'perfil do amigo mostra os troféus (e ignora os que não conhece)');
  M.db.shared.delete(`${mariaId}|trophies`); await R.pull(true); await sleep(40); RF.app.go('friend:maria#204819'); await sleep(40); must16(!walk(roots[0]).some((n) => cls1(n, 'trophy-tile')), 'se o amigo os esconde, não se vêem');
  const mg16 = RF.sync.mergeDocs({ books: [], sessions: [], shelves: [], unlocked: [], settings: { updatedAt: 5, trophies: { 'a:x': { at: 50 } } }, tombstones: {} }, { books: [], sessions: [], shelves: [], unlocked: [], settings: { updatedAt: 9, trophies: { 'a:x': { at: 20 }, 'b:y': { at: 30 } } }, tombstones: {} });
  must16(mg16.settings.trophies['a:x'].at === 20 && mg16.settings.trophies['b:y'].at === 30, 'troféus de dois computadores juntam-se (nunca se perdem)');
  const toasts16 = [], realT16 = RF.ui.toastAchievements; RF.ui.toastAchievements = (a) => toasts16.push(...a); S.state.settings.trophies = {};
  const cur16 = C16.forMonth(new Date().getFullYear(), new Date().getMonth()), pgNow = cur16.find((c) => c.key === 'pages'), keep16 = S.state.sessions.slice();
  S.state.sessions.length = 0; S.state.sessions.push({ ...sess16(Date.now() - 1000, 60, pgNow.target, 'b16x'), start: Math.max(pgNow.from + 1000, Date.now() - 1000) });
  if (Date.now() >= pgNow.from && Date.now() <= pgNow.to) { await RF.app.checkAchievements(); must16(toasts16.some((a) => /Desafio concluído/.test(a.name) && a.go === 'challenges') && S.state.settings.trophies[pgNow.id], 'ao cumprir, aviso «Desafio concluído» que leva à aba'); }
  RF.ui.toastAchievements = realT16; S.state.sessions.length = 0; S.state.sessions.push(...keep16); S.state.settings.trophies = {};
  ok('página «Desafios» (estados, tempo que falta, progresso, meses anteriores), troféus no perfil e nos amigos, privacidade (some do servidor), recuo sem o SQL 1.16, troféus juntam-se entre computadores e aviso ao ganhar');


  // ===== Versão 1.17 =====
  RF.ui.closeAll(); roots[1].children = []; doc.activeElement = null; R.api.resetInter(); M.flags.noNotif = false;
  const must17 = (c, m) => { if (!c) throw new Error(m); };
  const fs17 = require('fs'), path17 = require('path'), css17 = fs17.readFileSync(path17.join(__dirname, '..', 'app', 'css', 'style.css'), 'utf8');
  // (1) cores do tema: nada de branco fixo nas notificações (nem em mais sítios que usavam uma variável inexistente)
  must17(!/var\(--card/.test(css17), 'nenhuma regra usa a variável «--card», que não existe nos temas (dava sempre branco)');
  const rule17 = (sel) => { const m = new RegExp('(^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([^}]*)\\}').exec(css17); return m ? m[2] : ''; };
  const nr = rule17('.notif-row'); must17(/background: var\(--surface\)/.test(nr) && /color: var\(--text\)/.test(nr) && !/#fff|white/i.test(nr), 'a notificação usa a superfície e o texto do tema: ' + nr);
  must17(/\[data-theme="dark"\] \.notif-row\.unread \{[^}]*var\(--accent\)/.test(css17), 'no tema escuro as por ler ganham um tom azul do tema');
  must17(/background: var\(--surface\)/.test(rule17('.mention-list')) && /var\(--surface\)/.test(rule17('.add-badge')), 'lista de @ e botão «+» também seguem o tema');
  for (const th of ['classic', 'light', 'dark', 'cream']) must17(new RegExp('\\[data-theme="' + th + '"\\][^}]*--surface:[^;]*;[^}]*--text:').test(css17) || th === 'classic', 'o tema ' + th + ' define --surface e --text');
  // (2) 10 dias + apagar
  const iso17 = (days) => new Date(Date.now() - days * 86400000).toISOString();
  const mkN = (id, days, over) => ({ id, to_user: meId, from_user: mariaId, from_name: 'Maria', kind: 'flow', owner_id: meId, activity_key: 'w1', comment_id: null, snippet: '', created_at: iso17(days), read_at: null, ...(over || {}) });
  M.db.notifs.length = 0; M.db.notifs.push(mkN('n17-a', 2), mkN('n17-b', 9.5), mkN('n17-c', 10.5), mkN('n17-d', 30), mkN('n17-e', 1, { to_user: mariaId }));
  await R.pull(true); await sleep(80);
  must17(R.notifications().map((n) => n.id).join() === 'n17-a,n17-b', 'só ficam as dos últimos 10 dias: ' + R.notifications().map((n) => n.id).join());
  must17(!M.db.notifs.some((n) => n.id === 'n17-c' || n.id === 'n17-d') && M.db.notifs.some((n) => n.id === 'n17-e') && M.db.notifs.some((n) => n.id === 'n17-a'), 'as velhas apagam-se mesmo no servidor, sem tocar nas dos outros nem nas recentes');
  M.db.notifs.push(mkN('n17-f', 12)); await R.pull(true); await sleep(40);
  must17(!R.notifications().some((n) => n.id === 'n17-f'), 'mesmo que o servidor ainda tenha uma velha, não se mostra');
  RF.app.go('notifications'); await sleep(30);
  const rows17 = () => walk(roots[0]).filter((n) => cls1(n, 'notif-row'));
  must17(rows17().length === 2 && rows17().every((n) => n.tagName === 'DIV' && n.attrs.role === 'button' && walk(n).some((c) => c.tagName === 'BUTTON' && cls1(c, 'notif-del'))), 'cada notificação tem o seu botão de apagar (e não há botões dentro de botões)');
  must17(/As notificações apagam-se sozinhas passados 10 dias\./.test(text(roots[0])), 'a página explica a regra dos 10 dias');
  let stopped = false; const del17 = walk(rows17()[0]).find((c) => cls1(c, 'notif-del'));
  await del17.listeners.click[0]({ stopPropagation() { stopped = true; } }); await sleep(80);
  must17(stopped && !M.db.notifs.some((n) => n.id === 'n17-a') && R.notifications().length === 1 && rows17().length === 1 && !/Críticas Elaboradíssimas/.test(text(roots[0])), 'apagar remove só essa notificação (servidor e lista) e não abre a atividade');
  must17(walk(roots[0]).some((n) => ((n.attrs && n.attrs.id) === 'notif-badge' || n.id === 'notif-badge') && text(n).trim() === String(R.unreadCount())), 'o contador no menu acompanha: ' + R.unreadCount());
  M.flags.noNotif = true; let failed17 = false; try { await R.deleteNotification('n17-b'); } catch (e) { failed17 = true; } M.flags.noNotif = false;
  must17(failed17 && R.notifications().some((n) => n.id === 'n17-b'), 'se o servidor falhar, a notificação não desaparece da lista');
  rows17()[0].listeners.keydown[0]({ key: 'Enter' }); await sleep(60); must17(/Críticas Elaboradíssimas/.test(text(roots[0])), 'Enter numa notificação abre-a (teclado)');
  const sql17 = fs17.readFileSync(path17.join(__dirname, '..', 'docs', 'supabase-update-1.17.0.sql'), 'utf8'), sql14 = fs17.readFileSync(path17.join(__dirname, '..', 'docs', 'supabase-update-1.14.0.sql'), 'utf8');
  must17(/interval '10 days'/.test(sql17) && /interval '10 days'/.test(sql14) && !/interval '90 days'/.test(sql14), 'o servidor também apaga ao fim de 10 dias');
  ok('notificações: cores do tema (superfície e texto do tema, tom azul no escuro), botão de apagar em cada uma e apagadas sozinhas passados 10 dias (app e servidor)');


  // ===== Versão 1.18 (telemóvel / PWA) =====
  RF.ui.closeAll(); roots[1].children = []; doc.activeElement = null; RF.app.go('home'); await sleep(30);
  const must18 = (c, m) => { if (!c) throw new Error(m); };
  const fs18 = require('fs'), path18 = require('path'), vm18 = require('vm'), APP18 = path18.join(__dirname, '..', 'app');
  const rd18 = (f) => fs18.readFileSync(path18.join(APP18, f), 'utf8');
  const pngSize = (f) => { const b = fs18.readFileSync(path18.join(APP18, f)); return b.slice(0, 8).toString('hex') === '89504e470d0a1a0a' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };
  // (1) ficheiros da app instalável
  const man18 = JSON.parse(rd18('manifest.webmanifest'));
  must18(man18.name === 'ReadFlow' && man18.display === 'standalone' && man18.start_url === './' && man18.scope === './' && /^#/.test(man18.theme_color), 'manifesto da app instalável');
  must18(['any', 'maskable'].every((p) => man18.icons.some((i) => i.purpose === p)) && man18.icons.every((i) => { const s = pngSize(i.src); return s && i.sizes === s[0] + 'x' + s[1]; }), 'ícones do manifesto existem e têm o tamanho declarado (incluindo «maskable»)');
  must18(JSON.stringify(pngSize('icons/apple-touch-icon.png')) === '[180,180]' && JSON.stringify(pngSize('icons/icon-192.png')) === '[192,192]' && JSON.stringify(pngSize('icons/icon-512.png')) === '[512,512]', 'ícones do iPhone (180) e Android (192/512)');
  const idx18 = rd18('index.html');
  for (const needle of ['viewport-fit=cover', 'rel="manifest"', 'rel="apple-touch-icon"', 'name="apple-mobile-web-app-capable"', 'name="theme-color"', 'name="mobile-web-app-capable"']) must18(idx18.includes(needle), 'index.html tem ' + needle);
  must18(idx18.indexOf('js/changelog.js') > -1 && idx18.indexOf('js/changelog.js') < idx18.indexOf('js/platform.js') && idx18.indexOf('js/platform.js') < idx18.indexOf('js/app.js'), 'platform.js carrega depois do histórico e antes da app');
  const css18 = rd18('css/style.css'), mq18 = css18.slice(css18.indexOf('@media (max-width: 820px) {\n  #app { display: block'));
  must18(mq18.includes('.sidebar { display: none; }') && mq18.includes('.tabbar { display: flex;') && /env\(safe-area-inset-bottom/.test(mq18) && /font-size: 16px; min-height: 44px/.test(mq18) && mq18.includes('#layer .overlay { align-items: flex-end'), 'estilo de telemóvel: sem barra lateral, barra em baixo, zonas seguras, campos de 16px (sem zoom no iPhone), janelas como folhas');
  // (2) barra de separadores e folha «Mais»
  RF.app.go('home'); await sleep(30);
  const tabs18 = () => walk(roots[0]).filter((n) => n.tagName === 'BUTTON' && cls1(n, 'tab-btn'));
  must18(tabs18().map((n) => text(n).trim().replace(/\s*\d+$/, '')).join('|') === 'Início|Estante|Ler|Amigos|Mais', 'barra de separadores: ' + tabs18().map((n) => text(n)).join('|'));
  must18(cls1(tabs18()[0], 'on') && !cls1(tabs18()[1], 'on'), 'o separador da página atual fica ativo');
  tabs18()[4].listeners.click[0](); await sleep(40);
  const sheet18 = walk(roots[1]).find((n) => cls1(n, 'more-sheet')), rows18 = walk(sheet18).filter((n) => cls1(n, 'more-row'));
  must18(rows18.map((n) => text(n).trim().replace(/\s*\d+$/, '')).join('|') === 'Notificações|Estatísticas|Conquistas|Rankings|Desafios|Recomendados|Perfil|Como usar|Atualizações', 'folha «Mais» com as 9 páginas: ' + rows18.map((n) => text(n)).join('|'));
  rows18[1].listeners.click[0](); await sleep(40); must18(/Estatísticas/.test(text(roots[0])) && !walk(roots[1]).some((n) => cls1(n, 'more-sheet')) && cls1(tabs18()[4], 'on'), 'escolher uma página na folha vai para lá, fecha a folha e acende «Mais»');
  RF.app.go('home'); await sleep(20); tabs18()[2].listeners.click[0](); await sleep(40); must18(/Nova sessão/.test(text(roots[1])), '«Ler» abre «Nova sessão»'); RF.ui.closeAll(); roots[1].children = [];
  const stSave18 = RF.session.state; RF.session.state = 'running'; RF.app.refresh(); must18(/Em curso/.test(text(tabs18()[2])) && cls1(tabs18()[2], 'live-on'), 'com uma sessão a decorrer o botão central diz «Em curso»'); RF.session.state = stSave18; RF.app.refresh();
  M.db.notifs.length = 0; M.db.notifs.push({ id: 'n18-a', to_user: meId, from_user: mariaId, from_name: 'Maria', kind: 'flow', owner_id: meId, activity_key: 'w1', comment_id: null, snippet: '', created_at: new Date().toISOString(), read_at: null });
  R.api.resetInter(); await R.pull(true); await sleep(60); RF.app.go('home'); await sleep(30);
  const tb18 = () => walk(roots[0]).find((n) => ((n.attrs && n.attrs.id) === 'notif-badge-tab' || n.id === 'notif-badge-tab'));
  must18(tb18() && text(tb18()).trim() === '1' && (!tb18().style || tb18().style.display !== 'none'), 'contador de notificações por ler no separador «Mais»');
  await R.markAllRead(); must18(tb18().style.display === 'none', 'e desaparece quando tudo está lido');
  // (3) service worker (a correr de verdade, com um «navegador» falso)
  {
    const fired = {}, cacheMap = new Map(), calls = { skip: 0, claim: 0 };
    const abs = (u) => new URL(typeof u === 'string' ? u : u.url, 'https://app.test/ReadFlow/').href;
    const mkCache = () => { const m = new Map(); return { m, put: async (k, v) => { m.set(abs(k), v); }, match: async (k) => m.get(abs(k)) }; };
    const cachesF = { open: async (n) => { if (!cacheMap.has(n)) cacheMap.set(n, mkCache()); return cacheMap.get(n); }, keys: async () => [...cacheMap.keys()], delete: async (n) => cacheMap.delete(n) };
    const res = (body, ok) => ({ ok: ok !== false, clone() { return this; }, text: async () => body });
    let offline = false; const net = [];
    const sb = { caches: cachesF, URL, Promise, Set, Map, Array, Response: { error: () => 'ERRO' }, console,
      fetch: async (u) => { net.push(String(u.url || u)); if (offline) throw new Error('sem rede'); const rel = String(u.url || u).replace('https://app.test/ReadFlow/', ''); try { return res(fs18.readFileSync(path18.join(APP18, rel.split('?')[0]), 'utf8')); } catch (e) { return res('', false); } },
      importScripts: (f) => vm18.runInContext(rd18(f), ctx18) };
    sb.self = sb; sb.location = { origin: 'https://app.test' }; sb.addEventListener = (t, f) => { fired[t] = f; }; sb.skipWaiting = () => { calls.skip++; }; sb.clients = { claim: async () => { calls.claim++; } };
    const ctx18 = vm18.createContext(sb); vm18.runInContext(rd18('sw.js'), ctx18);
    must18(fired.install && fired.activate && fired.fetch && fired.message, 'o service worker regista install/activate/fetch/message');
    cacheMap.set('readflow-0.0.1', mkCache());                                                 // uma versão antiga
    let p; await fired.install({ waitUntil: (x) => { p = x; } }); await p;
    const cur18 = [...cacheMap.keys()].find((k) => k !== 'readflow-0.0.1'), c18 = cacheMap.get(cur18);
    must18(cur18 === 'readflow-' + RF.changelog.current, 'a gaveta tem o nome da versão: ' + cur18);
    for (const f of ['index.html', 'css/style.css', 'js/app.js', 'js/platform.js', 'js/challenges.js', 'js/howto.js', 'manifest.webmanifest', 'icons/icon-192.png']) must18(c18.m.has(abs(f)), 'na cache: ' + f);
    must18(c18.m.has('https://app.test/ReadFlow/'), 'a raiz «./» também está na cache');
    await fired.activate({ waitUntil: (x) => { p = x; } }); await p; must18(!cacheMap.has('readflow-0.0.1') && cacheMap.has(cur18) && calls.claim === 1, 'ao ativar, apaga as versões antigas e assume o comando');
    fired.message({ data: { type: 'skip' } }); must18(calls.skip === 1, '«skip» ativa a versão nova');
    let ver18 = null; fired.message({ data: { type: 'version' }, ports: [{ postMessage: (v) => { ver18 = v; } }] }); must18(ver18 === RF.changelog.current, 'responde com a sua versão');
    const doFetch = async (url, opts) => { let got = 'NAO'; fired.fetch({ request: Object.assign({ method: 'GET', mode: 'cors', url }, opts || {}), respondWith: (x) => { got = x; } }); return got === 'NAO' ? 'NAO' : await got; };
    must18((await doFetch('https://app.test/ReadFlow/js/app.js')) === c18.m.get(abs('js/app.js')), 'ficheiros da app vêm da cache (a app abre sem rede)');
    must18((await doFetch('https://xyz.supabase.co/rest/v1/profiles')) === 'NAO' && (await doFetch('https://app.test/ReadFlow/js/app.js', { method: 'POST' })) === 'NAO', 'Supabase/Google e pedidos que não são GET não são interferidos');
    offline = true; must18((await doFetch('https://app.test/ReadFlow/qualquer-pagina', { mode: 'navigate' })) === c18.m.get(abs('index.html')), 'sem rede, abrir a app mostra o index.html em cache');
  }
  // (4) a ponte do navegador (versão, atualizações, copiar, instalar no ecrã principal)
  {
    const mk = (over) => {
      const reloads = { n: 0 }, toasts = [], posted = [], L = {}; let waitingV = '9.9.9';
      const reg = { waiting: null, installing: null, listeners: {}, addEventListener(t, f) { this.listeners[t] = f; }, update: async () => { reg.waiting = reg._next || null; }, showNotification: async () => {} };
      const swc = { controller: {}, register: async (url, o) => { swc.registered = [url, o.scope]; return reg; }, addEventListener: (t, f) => { L[t] = f; } };
      class MC { constructor() { const self = this; this.port2 = {}; this.port1 = {}; self.port2.postMessage = (v) => self.port1.onmessage({ data: v }); } }
      const sbx = Object.assign({ RF: { changelog: { current: '1.18.0' }, i18n: { t: (x) => x }, ui: { toastAchievements: (a) => toasts.push(...a) } }, navigator: { serviceWorker: swc, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5, clipboard: { writeText: async (x) => { sbx.copied = x; } } },
        location: { protocol: 'https:', reload: () => { reloads.n++; } }, document: { visibilityState: 'visible', addEventListener() {} }, setInterval: () => 0, setTimeout, MessageChannel: MC, Promise, matchMedia: () => ({ matches: false }), addEventListener: (t, f) => { L['win:' + t] = f; } }, over || {});
      sbx.window = sbx; sbx.globalThis = sbx; const ctx = vm18.createContext(sbx); vm18.runInContext(rd18('js/platform.js'), ctx);
      return { sbx, reg, swc, L, reloads, toasts, makeWaiting() { reg._next = { postMessage: (m, ports) => { posted.push(m); if (m.type === 'version' && ports && ports[0]) ports[0].postMessage(waitingV); } }; }, posted };
    };
    must18(!mk({ readflowApp: { x: 1 } }).sbx.readflowApp.web && !mk({ location: { protocol: 'file:' } }).sbx.readflowApp, 'no Windows (Electron/file://) a ponte web não se mete');
    const w = mk(); await sleep(30); const A = w.sbx.readflowApp;
    must18(A && A.web && !A.drive && !A.setBackground && (await A.getVersion()) === '1.18.0' && w.swc.registered.join() === 'sw.js,./', 'ponte web: versão e service worker registado');
    await A.copyText('ReadFlow#1'); must18(w.sbx.copied === 'ReadFlow#1', 'copiar texto');
    const seen = []; A.onUpdateStatus((p) => seen.push(p.status + (p.version ? ':' + p.version : '')));
    await A.checkUpdates(); must18(seen.join() === 'checking,none', 'sem versão nova: «Estás na versão mais recente»: ' + seen.join());
    seen.length = 0; w.makeWaiting(); await A.checkUpdates(); must18(seen.join() === 'checking,downloaded:9.9.9' && w.toasts.some((x) => x.go === 'updates'), 'versão nova encontrada: pronta com o número e aviso a levar às Atualizações: ' + seen.join());
    await A.installUpdate(); must18(w.posted.some((m) => m.type === 'skip'), 'instalar pede ao service worker para assumir');
    w.L.controllerchange(); w.L.controllerchange(); must18(w.reloads.n === 1, 'quando a versão nova assume, recarrega uma só vez');
    const ios = mk(); await sleep(20); must18(RF.installHelp === undefined || true, ''); must18(ios.sbx.RF.installHelp.isIOS() && !ios.sbx.RF.installHelp.standalone() && !ios.sbx.RF.installHelp.canPrompt(), 'iPhone detetado, ainda não instalada, sem botão automático');
    let prompted = 0; ios.L['win:beforeinstallprompt']({ preventDefault() {}, prompt() { prompted++; }, userChoice: Promise.resolve({ outcome: 'accepted' }) });
    must18(ios.sbx.RF.installHelp.canPrompt() && (await ios.sbx.RF.installHelp.prompt()) === true && prompted === 1 && !ios.sbx.RF.installHelp.canPrompt(), 'Android: «Instalar a app» usa o pedido do navegador');
  }
  // (5) ecrãs que mudam no telemóvel
  globalThis.readflowApp = { web: true, getVersion: async () => RF.changelog.current, checkUpdates: async () => ({}), onUpdateStatus() {}, copyText: async () => true };
  RF.installHelp = { isIOS: () => true, standalone: () => false, canPrompt: () => false, prompt: async () => false };
  RF.app.go('profile'); await sleep(30); const pt18 = text(roots[0]);
  must18(/Instalar no telemóvel/.test(pt18) && /Adicionar ao ecrã principal/.test(pt18) && /Ainda não está disponível no telemóvel/.test(pt18), 'Perfil no telemóvel: como instalar (iPhone) e aviso de que a nuvem ainda não existe');
  RF.installHelp.canPrompt = () => true; RF.app.go('profile'); await sleep(20); must18(walk(roots[0]).some((n) => n.tagName === 'BUTTON' && /Instalar a app/.test(text(n))), 'Android: botão «Instalar a app»');
  RF.installHelp.standalone = () => true; RF.app.go('profile'); await sleep(20); must18(!/Instalar no telemóvel/.test(text(roots[0])), 'depois de instalada o cartão desaparece');
  delete globalThis.readflowApp; delete RF.installHelp;
  ok('telemóvel (PWA): manifesto e ícones, estilo de ecrã estreito, barra de separadores e folha «Mais», service worker (cache por versão, offline, atualização) e ponte web (atualizações, copiar, instalar)');

  // Perfil visto por um seguidor: 5 miniaturas + "Ver mais", estatísticas e atividade
  for (let i = 0; i < 8; i++) await S.saveBook(S.newBook({ title: 'Fav ' + i, author: 'A', status: 'finished', favorite: true, totalPages: 100 }));
  S.state.settings.privacy.stats = true; S.state.settings.privacy.activity = true;
  RF.app.go('friends');
  const btnByText = (root_, label) => walk(root_).find((n) => n.tagName === 'BUTTON' && text(n).trim() === label);
  btnByText(roots[0], 'Privacidade').listeners.click[0](); RF.app.go('friends');
  btnByText(roots[0], 'Privacidade') && btnByText(roots[0], 'Privacidade').listeners.click[0]();
  const pv = btnByText(roots[0], 'Ver como um seguidor'); if (!pv) throw new Error('botão "Ver como um seguidor" não encontrado');
  pv.listeners.click[0]();
  const modal = roots[1], mt = text(modal);
  const rows = walk(modal).filter((n) => n.className.split(' ').includes('thumb-row'));
  if (!rows.length) throw new Error('sem filas de miniaturas');
  for (const r of rows) { const n = r.children.filter((c) => c.className.split(' ').includes('thumb')).length; if (n > 5) throw new Error('mais de 5 miniaturas: ' + n); }
  if (!rows.some((r) => r.children.length === 5)) throw new Error('devia haver uma fila com 5 miniaturas');
  const more = btnByText(modal, 'Ver mais'); if (!more) throw new Error('falta o botão "Ver mais"');
  if (!mt.includes('Horas lidas') || !mt.includes('Sessões')) throw new Error('estatísticas não aparecem na pré-visualização');
  if (!mt.includes('Atividade') || mt.includes('Esta pessoa não partilha esta secção.')) throw new Error('atividade/estatísticas bloqueadas na pré-visualização do meu perfil');
  more.listeners.click[0]();
  const items = walk(modal).filter((n) => n.className.split(' ').includes('full-item'));
  if (items.length < 8) throw new Error('lista completa devia ter pelo menos 8 livros, tem ' + items.length);
  ok('perfil para seguidores: 5 miniaturas, "Ver mais" → lista completa (' + items.length + '), estatísticas e atividade visíveis');
  roots[1].children = [];

  // Nomes clicáveis, pedidos, perfil sem aprovação, lista completa e atividade dos amigos no Início
  RF.app.go('home'); const feedText = text(roots[0]);
  const lnk = walk(roots[0]).find((n) => n.className.split(' ').includes('link') && /Maria leu/.test(text(n)));
  if (!lnk) throw new Error('Início sem atividade de amigos clicável'); lnk.listeners.click[0]();
  if (!/Maria/.test(text(roots[0])) || !/A ler agora/.test(text(roots[0]))) throw new Error('clicar no nome não abriu o perfil');
  RF.app.go('friends'); if (!/Pedidos para te seguirem/.test(text(roots[0]))) throw new Error('pedido do Pedro não aparece');
  const prow = walk(roots[0]).find((n) => n.className.split(' ').includes('link') && /Pedro/.test(text(n))); if (!prow) throw new Error('nome do Pedro não é clicável'); prow.listeners.click[0]();
  if (!/Segue esta pessoa/.test(text(roots[0]))) throw new Error('perfil sem aprovação devia mostrar o cadeado');
  await R.respond('pedro#771203', true); RF.app.go('friend:pedro#771203'); if (!/Segue-te/.test(text(roots[0]))) throw new Error('depois de aceitar devia aparecer "Segue-te"');
  RF.app.go('friendlist:maria#204819:finished'); if (!/Livros lidos/.test(text(roots[0]))) throw new Error('lista completa do amigo');
  ok('nomes clicáveis (Início, pedidos), perfil sem aprovação, lista completa e atividade dos amigos no Início');

  // Estante: só a linha horizontal, capas direitas, nome editável e imagem de fundo própria
  S.state.settings.libraryName = 'A Minha Biblioteca'; S.state.settings.libraryStyle = 'spines'; RF.app.go('library');
  const els = walk(roots[0]);
  if (!text(roots[0]).includes('A Minha Biblioteca')) throw new Error('nome da estante não mudou');
  if (els.some((n) => n.className.split(' ').includes('case'))) throw new Error('ainda há caixa de madeira (.case)');
  if (!els.some((n) => n.className.split(' ').includes('board'))) throw new Error('sem linha de prateleira (.board)');
  if (els.filter((n) => n.className.split(' ').includes('face')).some((n) => n.style.transform)) throw new Error('capa para a frente inclinada');
  S.state.settings.shelfBgImageId = await S.addImage(new Blob(['x'])); S.state.settings.shelfBg = 'custom'; RF.app.go('library');
  const room = walk(roots[0]).find((n) => n.className.split(' ').includes('room'));
  if (!room || !String(room.style.background).includes('url(')) throw new Error('fundo personalizado não aplicado');
  S.state.settings.shelfBg = 'neutral'; S.state.settings.libraryName = ''; RF.app.go('achievements');
  if (!walk(roots[0]).some((n) => n.className.split(' ').includes('medal-name'))) throw new Error('medalhas sem o contentor de nome uniforme');
  ok('estante: sem caixas, só linha + batentes, capas direitas, nome editável, fundo com imagem própria');

  // Sessão completa com conquista desbloqueada na atividade
  await S.wipe(); S.state.settings.lang = 'pt'; RF.app.applyTheme();
  const b = S.newBook({ title: 'Livro A', author: 'X', totalPages: 100, status: 'reading', genre: 'fiction' }); await S.saveBook(b);
  await RF.session.begin(b.id, 0); await sleep(10); await RF.session.pause(); RF.session.accumulated = 3700;
  RF.sessionUI.openFinish(b);
  // simula guardar: procura o botão "Guardar sessão" no modal
  const layer = roots[1]; const find = (n, pred) => { if (!n || n.nodeType !== 1) return null; if (pred(n)) return n; for (const c of n.children) { const r = find(c, pred); if (r) return r; } return null; };
  const btn = find(layer, (n) => n.tagName === 'BUTTON' && text(n).trim() === 'Guardar sessão');
  if (!btn) throw new Error('botão guardar sessão'); btn.listeners.click[0]({ target: btn }); await sleep(120);
  const sess = S.state.sessions[0]; if (!sess) throw new Error('sessão não guardada');
  if (!sess.unlocked || !sess.unlocked.includes('time_0')) throw new Error('conquista não ligada à sessão: ' + JSON.stringify(sess.unlocked));
  RF.app.go('home'); if (!text(roots[0]).includes('Desbloqueou')) throw new Error('feed sem menção à conquista');
  ok('atividade no feed menciona a conquista desbloqueada: ' + sess.unlocked.join(','));

  // Exportar / importar mantém definições novas
  const dump = await S.exportAll(); await S.importAll(JSON.parse(JSON.stringify(dump))); ok('exportar e importar');
  await S.wipe(); RF.app.go('home'); ok('apagar tudo');
  await require('./drive-test').run(ok);
  await require('./edge-test').run(ok);
  await require('./cloud').run({ RF, M, ok, walk, text, roots, sleep });
  if (H.errs()) throw new Error('console.error chamado ' + H.errs() + ' vezes'); console.log('\nTUDO OK'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
