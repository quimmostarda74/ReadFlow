/* ReadFlow: histórico de versões (mostrado no separador «Atualizações»). Acrescenta uma entrada nova no topo a cada versão. */
(function (root) {
  'use strict';
  root.RF = root.RF || {};
  // k: new (novo) | imp (melhorado) | fix (corrigido). Cada item tem o texto em português e em inglês.
  const E = [
    { v: '1.18.0', date: '2026-12', items: [
      { k: 'new', pt: 'ReadFlow no telemóvel (iPhone e Android): a mesma app, instalável no ecrã principal, com barra de separadores em baixo, janelas que sobem de baixo e a funcionar sem rede.',
        en: 'ReadFlow on your phone (iPhone and Android): the same app, installable on the home screen, with a tab bar at the bottom, sheets that slide up from the bottom and offline support.' },
      { k: 'new', pt: 'No telemóvel a app atualiza-se sozinha sempre que publicas uma versão nova no GitHub: aparece «Nova versão pronta» e tocas para instalar.',
        en: 'On your phone the app updates itself whenever you publish a new version on GitHub: «New version ready» appears and you tap to install.' },
      { k: 'fix', pt: 'Estante: o botão «Minimizar todas» aparecia duas vezes.',
        en: 'Bookshelf: the «Minimise all» button was showing twice.' }
    ] },
    { v: '1.17.0', date: '2026-12', items: [
      { k: 'fix', pt: 'A aba «Notificações» passou a seguir o tema escolhido: no tema escuro os balões ficam num azul escuro com o texto claro, em vez de brancos.',
        en: 'The «Notifications» tab now follows your chosen theme: in the dark theme the bubbles are dark blue with light text instead of white.' },
      { k: 'new', pt: 'Cada notificação tem um botão para a apagar.',
        en: 'Every notification has a button to delete it.' },
      { k: 'new', pt: 'As notificações apagam-se sozinhas passados 10 dias.',
        en: 'Notifications delete themselves after 10 days.' }
    ] },
    { v: '1.16.0', date: '2026-12', items: [
      { k: 'new', pt: 'Nova aba «Desafios»: todos os meses há desafios de leitura com tempo limite (um fim de semana, um dia, uma semana, o mês todo…). Só os consegues ganhar enquanto estão a decorrer, e cada um dá um troféu bronze, prata ou ouro.',
        en: 'New «Challenges» tab: every month brings time-limited reading challenges (a weekend, a day, a week, the whole month…). You can only win them while they are running, and each one earns a bronze, silver or gold trophy.' },
      { k: 'new', pt: 'Os troféus ganhos aparecem no teu perfil e no dos teus amigos. Podes escondê-los em Amigos > Privacidade («Troféus dos desafios»).',
        en: 'Trophies you win show on your profile and your friends’ profiles. You can hide them in Friends > Privacy («Challenge trophies»).' },
      { k: 'new', pt: 'Podes minimizar as prateleiras da estante (e «Minimizar todas») para ver só as que queres. A escolha fica guardada.',
        en: 'You can minimise the shelves in your bookshelf (and «Minimise all») to see only the ones you want. Your choice is remembered.' },
      { k: 'fix', pt: 'Ao adicionar um livro já não aparece a palavra «null» por baixo de «Nova prateleira».',
        en: 'When adding a book, the word «null» no longer shows under «New shelf».' }
    ] },
    { v: "1.15.0", date: "2026-12", items: [
      { k: "new", pt: "Rankings: «Sequência atual» (volta a zero se falhares um dia) ao lado da «Melhor sequência» de sempre, «Sessão mais longa» e «Mais páginas de uma só vez».",
        en: "Rankings: «Current streak» (resets if you miss a day) next to your all-time «Best streak», plus «Longest session» and «Most pages in one go»." },
      { k: "new", pt: "A atividade que conclui um livro mostra uma marca dourada «Concluído», com um troféu, nas tuas leituras e nas dos amigos.",
        en: "The activity that completes a book now shows a golden «Completed» badge with a trophy, in your readings and your friends’." },
      { k: "fix", pt: "Ao terminar uma leitura e marcar «Terminei o livro», a página final passa a ser a última do livro e as páginas que faltavam contam automaticamente (também no registo manual).",
        en: "When you finish a reading and tick «I finished the book», the end page becomes the book’s last page and the remaining pages are counted automatically (also in manual logging)." },
      { k: "imp", pt: "A app passa a ter só dois idiomas: Português e Inglês.",
        en: "The app now has just two languages: Portuguese and English." }
    ] },
    { v: "1.14.0", date: "2026-12", items: [
      { k: "new", pt: "Nova aba «Notificações»: vês quem te deu um Flow, comentou, respondeu ou te identificou numa atividade tua (ou numa crítica tua) e, ao clicar, vais direto à atividade e à crítica. Há um contador no menu e um aviso do Windows.",
        en: "New «Notifications» tab: see who gave you a Flow, commented, replied or mentioned you on one of your activities (or critiques); click to jump straight to the activity and the critique. There is a counter in the menu and a Windows notification." },
      { k: "new", pt: "Podes responder às Críticas Elaboradíssimas (sem limite de palavras), identificar alguém com «@» (a lista das contas que segues vai aparecendo enquanto escreves) e dar Flow a comentários.",
        en: "You can reply to Super-Elaborate Critiques (with no word limit), mention someone with «@» (a list of the accounts you follow appears as you type) and give Flows to comments." },
      { k: "new", pt: "Nova opção para o ReadFlow ficar (ou não) em segundo plano quando fechas a janela, junto das outras opções de notificações.",
        en: "New option to keep ReadFlow running in the background (or not) when you close the window, next to the other notification options." },
      { k: "fix", pt: "O botão «GitHub ReadFlow» passou a preto.",
        en: "The «GitHub ReadFlow» button is now black." }
    ] },
    { v: "1.13.0", date: "2026-11", items: [
      { k: "fix", pt: "Rankings: a «Melhor sequência» conta o máximo de dias seguidos a que chegaste e já não volta a zero quando falhas um dia.",
        en: "Rankings: «Best streak» counts the most consecutive days you ever reached and no longer resets to zero when you miss a day." },
      { k: "fix", pt: "A página já não volta ao topo: ao dar um Flow, abrir as Críticas, arrastar um livro ou quando chegam novidades dos amigos ficas exatamente no mesmo sítio.",
        en: "The page no longer jumps back to the top: when you give a Flow, open the Critiques, drag a book or when news from friends arrives, you stay exactly where you were." },
      { k: "imp", pt: "A app só se redesenha quando há mesmo novidades dos amigos, e nunca enquanto estás a escrever.",
        en: "The app only redraws when there is genuinely news from friends, and never while you are typing." }
    ] },
    { v: "1.12.0", date: "2026-11", items: [
      { k: "new", pt: "Atividades dos amigos: a capa do livro aparece pequenina no canto superior direito de cada publicação, e o comentário e a fotografia da leitura leem-se no próprio cartão.",
        en: "Friends’ activity: the book cover shows small in the top-right corner of every post, and the reading’s comment and photo can be read right on the card." },
      { k: "new", pt: "Lembrete de leitura de hora a hora (entre as 9h e as 21h) com o que falta para o teu objetivo semanal. Desliga em Amigos > Privacidade ou no Perfil.",
        en: "Hourly reading reminder (between 9 am and 9 pm) showing what is left of your weekly goal. Turn it off in Friends > Privacy or in Profile." },
      { k: "new", pt: "Nova secção «Como usar» no menu lateral, com uma volta geral pela app para quem chega de novo.",
        en: "New «How to use» section in the side menu with a general tour of the app for newcomers." }
    ] },
    { v: "1.11.0", date: "2026-11", items: [
      { k: "fix", pt: "Flows e Críticas Elaboradíssimas: os botões aparecem sempre em cada atividade. Se o servidor ainda não estiver pronto, a app diz o que falta; não desaparecem em silêncio e recuperam sozinhos.",
        en: "Flows and Super-Elaborate Critiques: the buttons now always show on every activity. If the server is not ready yet, the app tells you what is missing; they no longer vanish silently and recover on their own." },
      { k: "fix", pt: "Os Flows e as Críticas funcionam também em atividades de amigos que ainda não atualizaram a app.",
        en: "Flows and Critiques also work on activities from friends who have not updated the app yet." },
      { k: "new", pt: "Em Amigos há agora «Testar o servidor», que diz que funcionalidades faltam ativar e que ficheiro SQL correr.",
        en: "Friends now has «Test the server», which tells you which features still need enabling and which SQL file to run." },
      { k: "new", pt: "Página inicial: botão «GitHub ReadFlow» no canto superior direito, que abre o repositório do projeto.",
        en: "Home page: a «GitHub ReadFlow» button in the top-right corner that opens the project repository." }
    ] },
    { v: "1.10.0", date: "2026-11", items: [
      { k: "imp", pt: "Segurança: o segredo do cliente do Google deixou de estar no programa e no GitHub. Fica guardado numa função privada no servidor, e a cópia na nuvem funciona exatamente como antes.",
        en: "Security: the Google client secret is no longer in the program or on GitHub. It is kept in a private function on the server, and the cloud copy works exactly as before." },
      { k: "imp", pt: "Mensagens mais claras quando a ligação ao Google ou ao servidor precisa de atenção.",
        en: "Clearer messages when the connection to Google or to the server needs attention." }
    ] },
    { v: "1.9.0", date: "2026-11", items: [
      { k: "fix", pt: "Em «Começar a ler» já podes escolher qualquer livro, as vezes que quiseres (a lista ficava presa no primeiro).",
        en: "In «Start reading» you can now pick any book, as many times as you like (the list used to get stuck on the first one)." },
      { k: "new", pt: "Os perfis mostram também «Quero ler» (com a mesma privacidade das outras listas) e qualquer livro tem um «+» para o adicionares ao teu «Quero ler».",
        en: "Profiles now also show «Want to read» (with the same privacy as the other lists) and any book has a «+» to add it to your «Want to read»." },
      { k: "new", pt: "Flows e Críticas Elaboradíssimas em cada atividade: dá um Flow, deixa a tua crítica e recebe um aviso quando alguém reage às tuas leituras.",
        en: "Flows and Super-Elaborate Critiques on every activity: give a Flow, leave your critique and get a notice when someone reacts to your readings." }
    ] },
    { v: "1.8.0", date: "2026-11", items: [
      { k: "new", pt: "A «Introdução Geral» de um livro lê-se completa: o texto já não é cortado e percorre-se com a roda do rato.",
        en: "A book’s «General Introduction» now reads in full: the text is no longer cut off and scrolls with the mouse wheel." },
      { k: "new", pt: "Arrasta os livros na estante para mudar a ordem. Há «Repor a ordem» e a ordem acompanha-te noutros computadores.",
        en: "Drag the books on the shelf to change their order. There is «Reset the order», and the order follows you to other computers." },
      { k: "new", pt: "A atividade dos amigos mostra o que escreveste numa leitura e a fotografia. Podes desligar em Amigos > Privacidade.",
        en: "Friends’ activity shows what you wrote in a reading and its photo. You can turn it off in Friends > Privacy." },
      { k: "new", pt: "Ao criar ou editar um livro escolhes logo a prateleira (e podes criar uma nova).",
        en: "When creating or editing a book you choose its shelf right away (and can create a new one)." }
    ] },
    { v: "1.7.0", date: "2026-11", items: [
      { k: "new", pt: "Cópia na nuvem com o Google Drive: tudo o que registas (livros, leituras, estantes, conquistas, definições e imagens) fica guardado numa pasta privada do teu Google Drive e aparece em qualquer computador onde entres na tua conta.",
        en: "Cloud copy with Google Drive: everything you record (books, readings, shelves, achievements, settings and images) is saved in a private folder in your Google Drive and appears on any computer where you sign in to your account." },
      { k: "new", pt: "Podes usar vários computadores: as alterações juntam-se sozinhas e o que apagas não volta.",
        en: "You can use several computers: changes merge on their own and what you delete does not come back." },
      { k: "imp", pt: "Entrar noutro computador restaura tudo sozinho. A ligação ao Google viaja cifrada e só abre com a tua palavra-passe do ReadFlow.",
        en: "Signing in on another computer restores everything on its own. The Google connection travels encrypted and only opens with your ReadFlow password." },
      { k: "imp", pt: "Novo cartão «Cópia na nuvem» no Perfil, com o estado, «Sincronizar agora», desligar e apagar a cópia.",
        en: "New «Cloud copy» card in Profile with its status, «Sync now», disconnect and delete the copy." }
    ] },
    { v: "1.6.0", date: "2026-11", items: [
      { k: "new", pt: "Níveis de perfil: ganhas 1 XP por cada página dos livros que terminas. O nível é infinito e aparece no teu perfil, visível para toda a gente que o abrir.",
        en: "Profile levels: you earn 1 XP for every page of the books you finish. Levels are endless and shown on your profile, visible to everyone who opens it." },
      { k: "new", pt: "Ao clicar num livro no perfil de alguém abre-se a ficha com a «Introdução Geral» que a pessoa escreveu. O livro em 3D foi retirado.",
        en: "Clicking a book on someone’s profile opens its card with the «General Introduction» the person wrote. The 3D book was removed." },
      { k: "imp", pt: "Em cada livro, a caixa «Notas» passou a chamar-se «Introdução Geral».",
        en: "In each book, the «Notes» box is now called «General Introduction»." },
      { k: "new", pt: "Todos têm 5 escolhas por defeito para prateleiras e fundos, incluindo Preto, Verde tropa, Vermelho e Branco. Novos padrões desbloqueáveis com conquistas.",
        en: "Everyone gets 5 default choices for shelves and backgrounds, including Black, Army green, Red and White. New patterns unlockable with achievements." },
      { k: "fix", pt: "Nos fundos, «A minha imagem» tem o mesmo tamanho dos outros; os botões de webcam e ficheiro só aparecem numa janela ao centro quando a escolhes.",
        en: "In backgrounds, «My image» is the same size as the others; the webcam and file buttons only appear in a window in the centre when you choose it." }
    ] },
    { v: "1.5.0", date: "2026-11", items: [
      { k: "new", pt: "Livros em 3D nos perfis dos amigos: clica num livro e roda-o com o rato. A frente usa a capa, a lombada usa a foto da lombada e o verso mostra a anotação da pessoa.",
        en: "Books in 3D on friends’ profiles: click a book and rotate it with the mouse. The front uses the cover, the spine uses the spine photo and the back shows the person’s annotation." },
      { k: "new", pt: "52 níveis novos de conquistas: todas as categorias têm agora 6 níveis, de Bronze a Lenda (150 conquistas no total).",
        en: "52 new achievement levels: every category now has 6 levels, from Bronze to Legend (150 achievements in total)." },
      { k: "new", pt: "Nova aba «Atualizações» com a descrição das novidades de cada versão e o botão «Reiniciar e atualizar».",
        en: "New «Updates» tab describing what is new in each version, with a «Restart and update» button." },
      { k: "imp", pt: "Conquistas: todos os cartões têm o mesmo tamanho e as medalhas ficam alinhadas.",
        en: "Achievements: all cards are the same size and the medals are aligned." },
      { k: "imp", pt: "Capas mais nítidas nos perfis dos amigos. As fotos das lombadas também são partilhadas (só com quem aceitaste e só se a lista de livros estiver ligada).",
        en: "Sharper covers on friends’ profiles. Spine photos are shared too (only with people you accepted and only if the book list is turned on)." }
    ] },
    { v: "1.4.0", date: "2026-11", items: [
      { k: "new", pt: "Os amigos veem a imagem da capa, a nota e a avaliação dos livros. «Quero ler» a partir de um amigo leva a capa para a tua prateleira.",
        en: "Friends see the cover image, the note and the rating of books. «Want to read» from a friend brings the cover to your shelf." },
      { k: "new", pt: "Rankings entre amigos: tempo de leitura, páginas, livros, ritmo e sequência, com top 3 em cada um.",
        en: "Rankings among friends: reading time, pages, books, pace and streak, with a top 3 in each." },
      { k: "new", pt: "Campo «Onde compraste» nos livros. Título, autor e páginas passam a ser obrigatórios.",
        en: "New «Where you bought it» field on books. Title, author and pages are now required." },
      { k: "imp", pt: "A vista «Lombadas» mostra sempre a lombada e a vista «Capas» mostra sempre a capa. Livros lidos na totalidade contam as páginas nas estatísticas.",
        en: "The «Spines» view always shows the spine and the «Covers» view always shows the cover. Fully read books count their pages in the statistics." },
      { k: "fix", pt: "Botão de copiar o ID corrigido, o «null» no formulário desapareceu e as medalhas dos perfis mostram como se desbloqueiam.",
        en: "Fixed the copy-ID button, the «null» in the form is gone and profile medals show how they are unlocked." }
    ] },
    { v: "1.3.0", date: "2026-10", items: [
      { k: "new", pt: "Amigos a sério: contas, ID nome#123456, pedidos de seguir com aprovação e privacidade por secção aplicada no servidor.",
        en: "Real friends: accounts, name#123456 IDs, follow requests with approval and per-section privacy enforced on the server." },
      { k: "new", pt: "Atividade e recomendações dos amigos, «Testar ligação» e código de convite opcional.",
        en: "Friends’ activity and recommendations, «Test connection» and an optional invite code." },
      { k: "new", pt: "Atualizações automáticas através do GitHub.",
        en: "Automatic updates through GitHub." }
    ] },
    { v: "1.2.0", date: "2026-10", items: [
      { k: "fix", pt: "Registo manual corrigido (página inicial sugerida) e atividades editáveis.",
        en: "Manual logging fixed (suggested starting page) and activities can be edited." },
      { k: "new", pt: "Estante só com a linha horizontal, 19 materiais e fundo com imagem própria.",
        en: "Bookshelf with just the horizontal line, 19 materials and a background with your own image." },
      { k: "imp", pt: "Perfil visto por um seguidor com estatísticas e atividade; 5 miniaturas com «Ver mais».",
        en: "Profile as seen by a follower with statistics and activity; 5 thumbnails with «See more»." }
    ] }
  ];
  root.RF.changelog = { current: '1.18.0', entries: E };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RF.changelog;
})(typeof window !== 'undefined' ? window : globalThis);
