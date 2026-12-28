/* ReadFlow: «Como usar» — explicação geral da app para quem chega de novo. Cada texto está em português e em inglês. */
(function (root) {
  'use strict';
  root.RF = root.RF || {};
  const X = (pt, en) => ({ pt, en });
  const sections = [
    { id: "start", icon: "play", title: X("Primeiros passos", "First steps"), items: [
      X("Adiciona o teu primeiro livro em Estante > «Novo livro». Título, autor e número de páginas são obrigatórios; podes juntar capa, lombada, género, onde o compraste e uma Introdução Geral.",
        "Add your first book in Bookshelf > «New book». Title, author and number of pages are required; you can add a cover, spine, genre, where you bought it and a General Introduction."),
      X("Carrega em «Começar a ler», escolhe o livro e usa o cronómetro. Ao terminar, indicas a página em que paraste e podes deixar uma nota e uma fotografia.",
        "Press «Start reading», pick the book and use the timer. When you finish you enter the page you stopped at and can leave a note and a photo."),
      X("Leste sem ter o cronómetro ligado? Usa o registo manual: indicas o dia, a duração e as páginas.",
        "Read without the timer running? Use manual logging: enter the day, the duration and the pages."),
      X("O teu progresso aparece no Início, em Estatísticas e em Conquistas.",
        "Your progress shows on Home, in Statistics and in Achievements.")
    ] },
    { id: "shelf", icon: "book", title: X("A tua estante", "Your bookshelf"), items: [
      X("Alterna entre «Lombadas» (todos os livros com a lombada à vista) e «Capas» (todos com a capa).",
        "Switch between «Spines» (every book showing its spine) and «Covers» (every book showing its cover)."),
      X("Arrasta os livros para mudar a ordem; «Repor a ordem» volta ao original.",
        "Drag books to change their order; «Reset the order» goes back to the original."),
      X("Cria prateleiras (por exemplo «Ficção científica») e escolhe-as logo ao criar um livro. Um livro pode estar em várias.",
        "Create shelves (for example «Science fiction») and choose them right when creating a book. A book can be on several."),
      X("Em «Personalizar» escolhes o material das prateleiras e o fundo da parede, incluindo uma imagem tua. Há 5 escolhas por defeito e muitas outras que se desbloqueiam com conquistas.",
        "In «Customise» you choose the shelf material and the wall background, including your own image. There are 5 choices by default and many more unlocked with achievements."),
      X("Usa a pesquisa para encontrar um livro pelo título ou pelo autor.",
        "Use search to find a book by title or author.")
    ] },
    { id: "reading", icon: "clock", title: X("Ler e registar", "Reading and logging"), items: [
      X("Cada leitura guarda a duração, as páginas, as notas e a fotografia. Podes editá-la mais tarde.",
        "Each reading keeps its duration, pages, notes and photo. You can edit it later."),
      X("Define as tuas metas em Perfil > Metas (minutos por dia e páginas por semana). O Início mostra o progresso e a tua sequência de dias seguidos.",
        "Set your goals in Profile > Goals (minutes per day and pages per week). Home shows your progress and your streak of consecutive days."),
      X("Quando terminas um livro, ganhas experiência (XP): 1 XP por página. O nível é infinito e aparece no teu perfil.",
        "When you finish a book you earn experience (XP): 1 XP per page. Levels are endless and shown on your profile.")
    ] },
    { id: "stats", icon: "trophy", title: X("Estatísticas, conquistas e rankings", "Statistics, achievements and rankings"), items: [
      X("Estatísticas mostra tempo, páginas, ritmo e sequência por semana, mês ou ano.",
        "Statistics shows time, pages, pace and streak by week, month or year."),
      X("Conquistas tem 150 medalhas em 25 categorias, cada uma com 6 níveis. Passa o rato por cima de uma medalha para ver o que é preciso fazer.",
        "Achievements has 150 medals in 25 categories, each with 6 levels. Hover over a medal to see what it takes."),
      X("Rankings compara-te com os amigos que segues: tempo, páginas, livros, ritmo, sequência e nível, por semana, mês ou total.",
        "Rankings compares you with the friends you follow: time, pages, books, pace, streak and level, by week, month or total."),
      X("Em «Desafios» há todos os meses vários desafios com tempo limite (um fim de semana, um dia, uma semana ou o mês todo), ao estilo dos da Garmin: só os consegues ganhar enquanto decorrem. Cada um que cumprires dá um troféu, que fica no teu perfil (podes escondê-lo em Amigos > Privacidade).",
        "In «Challenges» there are several time-limited challenges every month (a weekend, a day, a week or the whole month), Garmin-style: you can only win them while they are running. Each one you complete earns a trophy that appears on your profile (you can hide it in Friends > Privacy).")
    ] },
    { id: "reco", icon: "gift", title: X("Recomendados", "Recommended"), items: [
      X("Descobre livros em alta (referência Wook), do catálogo e recomendados pelos amigos. O botão «Quero ler» leva-os para a tua estante.",
        "Discover trending books (Wook reference), from the catalogue and recommended by friends. The «Want to read» button puts them on your shelf.")
    ] },
    { id: "friends", icon: "users", title: X("Amigos", "Friends"), items: [
      X("Em Amigos crias uma conta só com um nome de utilizador e uma palavra-passe (sem e-mail). Recebes um ID como nome#123456. Guarda bem a palavra-passe: não há recuperação.",
        "In Friends you create an account with just a username and a password (no e-mail). You get an ID like name#123456. Keep the password safe: there is no recovery."),
      X("Segue alguém pelo ID dessa pessoa; ela tem de aceitar o pedido. Depois vês o perfil, o que está a ler e a atividade.",
        "Follow someone by their ID; they have to accept the request. Then you see their profile, what they are reading and their activity."),
      X("Em Privacidade escolhes o que mostras (listas, conquistas, estatísticas, atividade, notas e fotos das leituras). «Ver como um seguidor» mostra exatamente o que os outros veem.",
        "In Privacy you choose what you show (lists, achievements, statistics, activity, reading notes and photos). «View as a follower» shows exactly what others see."),
      X("Na aba «Notificações» vês quem te deu um Flow, comentou, respondeu ou te identificou com «@» (escreve «@» e escolhe entre as contas que segues). Clica numa notificação para ir direto à atividade.",
        "The «Notifications» tab shows who gave you a Flow, commented, replied or mentioned you with «@» (type «@» and pick from the accounts you follow). Click a notification to go straight to the activity."),
      X("Em cada atividade podes dar um Flow e deixar uma Crítica Elaboradíssima. Clica num livro de alguém para o ler e, com o «+», adicioná-lo ao teu «Quero ler».",
        "On every activity you can give a Flow and leave a Super-Elaborate Critique. Click someone’s book to read about it and use the «+» to add it to your «Want to read».")
    ] },
    { id: "data", icon: "upload", title: X("Os teus dados e vários computadores", "Your data and several computers"), items: [
      X("Os teus dados ficam guardados no teu computador. Em Perfil > Dados podes exportar e importar uma cópia de segurança.",
        "Your data is stored on your computer. In Profile > Data you can export and import a backup."),
      X("Para os teres em qualquer computador, liga o Google Drive em Perfil > Cópia na nuvem. Tudo fica numa pasta privada do teu Drive e aparece quando entras na tua conta noutro computador.",
        "To have them on any computer, connect Google Drive in Profile > Cloud copy. Everything is kept in a private folder in your Drive and appears when you sign in on another computer.")
    ] },
    { id: "tips", icon: "bell", title: X("Lembretes e atualizações", "Reminders and updates"), items: [
      X("De hora a hora (entre as 9h e as 21h) o ReadFlow lembra-te do teu objetivo semanal de páginas. Desliga em Amigos > Privacidade ou no Perfil.",
        "Every hour (between 9 am and 9 pm) ReadFlow reminds you of your weekly page goal. Turn it off in Friends > Privacy or in Profile."),
      X("O separador «Atualizações» mostra as novidades de cada versão. A versão instalada atualiza-se sozinha.",
        "The «Updates» tab shows what is new in each version. The installed version updates itself.")
    ] }
  ];
  root.RF.howto = { sections };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RF.howto;
})(typeof window !== 'undefined' ? window : globalThis);
