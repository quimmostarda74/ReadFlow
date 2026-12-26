/* ReadFlow: «Como usar» — explicação geral da app para quem chega de novo. Cada texto está nos 4 idiomas. */
(function (root) {
  'use strict';
  root.RF = root.RF || {};
  const X = (pt, en, ru, de) => ({ pt, en, ru, de });
  const sections = [
    { id: 'start', icon: 'play', title: X('Primeiros passos', 'First steps', 'Первые шаги', 'Erste Schritte'), items: [
      X('Adiciona o teu primeiro livro em Estante > «Novo livro». Título, autor e número de páginas são obrigatórios; podes juntar capa, lombada, género, onde o compraste e uma Introdução Geral.',
        'Add your first book in Bookshelf > «New book». Title, author and number of pages are required; you can add a cover, spine, genre, where you bought it and a General Introduction.',
        'Добавь первую книгу: Полка > «Новая книга». Название, автор и число страниц обязательны; можно добавить обложку, корешок, жанр, где куплена и Общее введение.',
        'Füge dein erstes Buch unter Regal > «Neues Buch» hinzu. Titel, Autor und Seitenzahl sind Pflicht; du kannst Cover, Rücken, Genre, Kaufort und eine Allgemeine Einführung ergänzen.'),
      X('Carrega em «Começar a ler», escolhe o livro e usa o cronómetro. Ao terminar, indicas a página em que paraste e podes deixar uma nota e uma fotografia.',
        'Press «Start reading», pick the book and use the timer. When you finish you enter the page you stopped at and can leave a note and a photo.',
        'Нажми «Начать чтение», выбери книгу и используй таймер. В конце укажешь страницу, на которой остановился(ась), и можешь оставить заметку и фото.',
        'Tippe auf «Lesen beginnen», wähle das Buch und nutze den Timer. Am Ende gibst du die Seite an, bei der du aufgehört hast, und kannst eine Notiz und ein Foto hinterlassen.'),
      X('Leste sem ter o cronómetro ligado? Usa o registo manual: indicas o dia, a duração e as páginas.',
        'Read without the timer running? Use manual logging: enter the day, the duration and the pages.',
        'Читал(а) без таймера? Используй ручную запись: укажи день, длительность и страницы.',
        'Ohne Timer gelesen? Nutze den manuellen Eintrag: Tag, Dauer und Seiten angeben.'),
      X('O teu progresso aparece no Início, em Estatísticas e em Conquistas.',
        'Your progress shows on Home, in Statistics and in Achievements.',
        'Твой прогресс виден на главной, в «Статистике» и в «Достижениях».',
        'Dein Fortschritt erscheint auf Start, in Statistiken und in Erfolgen.')
    ] },
    { id: 'shelf', icon: 'book', title: X('A tua estante', 'Your bookshelf', 'Твоя полка', 'Dein Regal'), items: [
      X('Alterna entre «Lombadas» (todos os livros com a lombada à vista) e «Capas» (todos com a capa).',
        'Switch between «Spines» (every book showing its spine) and «Covers» (every book showing its cover).',
        'Переключайся между «Корешки» (у всех книг виден корешок) и «Обложки» (у всех обложка).',
        'Wechsle zwischen «Buchrücken» (alle Bücher mit sichtbarem Rücken) und «Cover» (alle mit Cover).'),
      X('Arrasta os livros para mudar a ordem; «Repor a ordem» volta ao original.',
        'Drag books to change their order; «Reset the order» goes back to the original.',
        'Перетаскивай книги, чтобы менять порядок; «Сбросить порядок» возвращает исходный.',
        'Ziehe Bücher, um die Reihenfolge zu ändern; «Reihenfolge zurücksetzen» stellt die ursprüngliche wieder her.'),
      X('Cria prateleiras (por exemplo «Ficção científica») e escolhe-as logo ao criar um livro. Um livro pode estar em várias.',
        'Create shelves (for example «Science fiction») and choose them right when creating a book. A book can be on several.',
        'Создавай полки (например, «Фантастика») и выбирай их прямо при создании книги. Книга может быть на нескольких.',
        'Lege Regale an (zum Beispiel «Science-Fiction») und wähle sie gleich beim Erstellen eines Buches. Ein Buch kann in mehreren stehen.'),
      X('Em «Personalizar» escolhes o material das prateleiras e o fundo da parede, incluindo uma imagem tua. Há 5 escolhas por defeito e muitas outras que se desbloqueiam com conquistas.',
        'In «Customise» you choose the shelf material and the wall background, including your own image. There are 5 choices by default and many more unlocked with achievements.',
        'В «Настроить» выбираешь материал полок и фон стены, в том числе своё изображение. По умолчанию доступно 5 вариантов, остальные открываются достижениями.',
        'Unter «Anpassen» wählst du das Regalmaterial und den Wandhintergrund, auch mit eigenem Bild. Standardmäßig gibt es 5 Auswahlen, viele weitere schaltest du mit Erfolgen frei.'),
      X('Usa a pesquisa para encontrar um livro pelo título ou pelo autor.',
        'Use search to find a book by title or author.',
        'Используй поиск, чтобы найти книгу по названию или автору.',
        'Nutze die Suche, um ein Buch nach Titel oder Autor zu finden.')
    ] },
    { id: 'reading', icon: 'clock', title: X('Ler e registar', 'Reading and logging', 'Чтение и записи', 'Lesen und Erfassen'), items: [
      X('Cada leitura guarda a duração, as páginas, as notas e a fotografia. Podes editá-la mais tarde.',
        'Each reading keeps its duration, pages, notes and photo. You can edit it later.',
        'Каждое чтение хранит длительность, страницы, заметки и фото. Позже его можно изменить.',
        'Jede Lesesitzung speichert Dauer, Seiten, Notizen und Foto. Du kannst sie später bearbeiten.'),
      X('Define as tuas metas em Perfil > Metas (minutos por dia e páginas por semana). O Início mostra o progresso e a tua sequência de dias seguidos.',
        'Set your goals in Profile > Goals (minutes per day and pages per week). Home shows your progress and your streak of consecutive days.',
        'Задай цели в «Профиль» > «Цели» (минуты в день и страницы в неделю). Главная показывает прогресс и серию дней подряд.',
        'Lege deine Ziele unter Profil > Ziele fest (Minuten pro Tag und Seiten pro Woche). Der Start zeigt Fortschritt und deine Serie aufeinanderfolgender Tage.'),
      X('Quando terminas um livro, ganhas experiência (XP): 1 XP por página. O nível é infinito e aparece no teu perfil.',
        'When you finish a book you earn experience (XP): 1 XP per page. Levels are endless and shown on your profile.',
        'Когда заканчиваешь книгу, получаешь опыт (XP): 1 XP за страницу. Уровни бесконечны и видны в твоём профиле.',
        'Wenn du ein Buch beendest, erhältst du Erfahrung (XP): 1 XP pro Seite. Die Stufen sind unendlich und stehen in deinem Profil.')
    ] },
    { id: 'stats', icon: 'trophy', title: X('Estatísticas, conquistas e rankings', 'Statistics, achievements and rankings', 'Статистика, достижения и рейтинги', 'Statistiken, Erfolge und Ranglisten'), items: [
      X('Estatísticas mostra tempo, páginas, ritmo e sequência por semana, mês ou ano.',
        'Statistics shows time, pages, pace and streak by week, month or year.',
        'Статистика показывает время, страницы, темп и серию по неделям, месяцам и годам.',
        'Statistiken zeigen Zeit, Seiten, Tempo und Serie pro Woche, Monat oder Jahr.'),
      X('Conquistas tem 150 medalhas em 25 categorias, cada uma com 6 níveis. Passa o rato por cima de uma medalha para ver o que é preciso fazer.',
        'Achievements has 150 medals in 25 categories, each with 6 levels. Hover over a medal to see what it takes.',
        'В «Достижениях» 150 медалей в 25 категориях, по 6 уровней в каждой. Наведи курсор на медаль, чтобы увидеть, что нужно сделать.',
        'Erfolge hat 150 Medaillen in 25 Kategorien mit je 6 Stufen. Fahre mit der Maus über eine Medaille, um zu sehen, was dafür nötig ist.'),
      X('Rankings compara-te com os amigos que segues: tempo, páginas, livros, ritmo, sequência e nível, por semana, mês ou total.',
        'Rankings compares you with the friends you follow: time, pages, books, pace, streak and level, by week, month or total.',
        'Рейтинги сравнивают тебя с друзьями, на которых ты подписан: время, страницы, книги, темп, серия и уровень — за неделю, месяц или всё время.',
        'Ranglisten vergleichen dich mit den Freunden, denen du folgst: Zeit, Seiten, Bücher, Tempo, Serie und Stufe, pro Woche, Monat oder gesamt.')
    ] },
    { id: 'reco', icon: 'gift', title: X('Recomendados', 'Recommended', 'Рекомендации', 'Empfohlen'), items: [
      X('Descobre livros em alta (referência Wook), do catálogo e recomendados pelos amigos. O botão «Quero ler» leva-os para a tua estante.',
        'Discover trending books (Wook reference), from the catalogue and recommended by friends. The «Want to read» button puts them on your shelf.',
        'Находи популярные книги (по данным Wook), из каталога и рекомендованные друзьями. Кнопка «Хочу прочитать» добавляет их на твою полку.',
        'Entdecke angesagte Bücher (Wook-Referenz), aus dem Katalog und von Freunden empfohlene. Mit «Möchte ich lesen» kommen sie in dein Regal.')
    ] },
    { id: 'friends', icon: 'users', title: X('Amigos', 'Friends', 'Друзья', 'Freunde'), items: [
      X('Em Amigos crias uma conta só com um nome de utilizador e uma palavra-passe (sem e-mail). Recebes um ID como nome#123456. Guarda bem a palavra-passe: não há recuperação.',
        'In Friends you create an account with just a username and a password (no e-mail). You get an ID like name#123456. Keep the password safe: there is no recovery.',
        'В «Друзьях» создаёшь аккаунт только с именем пользователя и паролем (без e-mail). Получаешь ID вида имя#123456. Береги пароль: восстановления нет.',
        'Unter Freunde legst du ein Konto nur mit Benutzernamen und Passwort an (ohne E-Mail). Du erhältst eine ID wie name#123456. Bewahre das Passwort gut auf: Es gibt keine Wiederherstellung.'),
      X('Segue alguém pelo ID dessa pessoa; ela tem de aceitar o pedido. Depois vês o perfil, o que está a ler e a atividade.',
        'Follow someone by their ID; they have to accept the request. Then you see their profile, what they are reading and their activity.',
        'Подпишись на человека по его ID; он должен принять запрос. Тогда ты увидишь его профиль, что он читает и его активность.',
        'Folge jemandem über seine ID; die Person muss die Anfrage annehmen. Dann siehst du Profil, aktuelle Lektüre und Aktivität.'),
      X('Em Privacidade escolhes o que mostras (listas, conquistas, estatísticas, atividade, notas e fotos das leituras). «Ver como um seguidor» mostra exatamente o que os outros veem.',
        'In Privacy you choose what you show (lists, achievements, statistics, activity, reading notes and photos). «View as a follower» shows exactly what others see.',
        'В «Приватности» выбираешь, что показывать (списки, достижения, статистику, активность, заметки и фото чтения). «Вид глазами подписчика» показывает именно то, что видят другие.',
        'Unter Datenschutz wählst du, was du zeigst (Listen, Erfolge, Statistiken, Aktivität, Notizen und Fotos). «Als Follower ansehen» zeigt genau, was andere sehen.'),
      X('Na aba «Notificações» vês quem te deu um Flow, comentou, respondeu ou te identificou com «@» (escreve «@» e escolhe entre as contas que segues). Clica numa notificação para ir direto à atividade.',
        'The «Notifications» tab shows who gave you a Flow, commented, replied or mentioned you with «@» (type «@» and pick from the accounts you follow). Click a notification to go straight to the activity.',
        'Во вкладке «Уведомления» видно, кто поставил тебе Flow, прокомментировал, ответил или отметил тебя через «@» (набери «@» и выбери из тех, на кого ты подписан). Нажми на уведомление, чтобы сразу перейти к активности.',
        'Im Tab «Benachrichtigungen» siehst du, wer dir einen Flow gegeben, kommentiert, geantwortet oder dich mit «@» erwähnt hat (tippe «@» und wähle unter den Konten, denen du folgst). Klicke auf eine Benachrichtigung, um direkt zur Aktivität zu gelangen.'),
      X('Em cada atividade podes dar um Flow e deixar uma Crítica Elaboradíssima. Clica num livro de alguém para o ler e, com o «+», adicioná-lo ao teu «Quero ler».',
        'On every activity you can give a Flow and leave a Super-Elaborate Critique. Click someone’s book to read about it and use the «+» to add it to your «Want to read».',
        'К каждой активности можно поставить Flow и оставить сверхподробную рецензию. Нажми на чужую книгу, чтобы прочитать о ней, а «+» добавит её в твой «Хочу прочитать».',
        'Zu jeder Aktivität kannst du einen Flow geben und eine hochelaborierte Kritik hinterlassen. Klicke auf das Buch von jemandem, um darüber zu lesen, und füge es mit dem «+» zu «Möchte ich lesen» hinzu.')
    ] },
    { id: 'data', icon: 'upload', title: X('Os teus dados e vários computadores', 'Your data and several computers', 'Твои данные и несколько компьютеров', 'Deine Daten und mehrere Computer'), items: [
      X('Os teus dados ficam guardados no teu computador. Em Perfil > Dados podes exportar e importar uma cópia de segurança.',
        'Your data is stored on your computer. In Profile > Data you can export and import a backup.',
        'Твои данные хранятся на твоём компьютере. В «Профиль» > «Данные» можно экспортировать и импортировать резервную копию.',
        'Deine Daten liegen auf deinem Computer. Unter Profil > Daten kannst du ein Backup exportieren und importieren.'),
      X('Para os teres em qualquer computador, liga o Google Drive em Perfil > Cópia na nuvem. Tudo fica numa pasta privada do teu Drive e aparece quando entras na tua conta noutro computador.',
        'To have them on any computer, connect Google Drive in Profile > Cloud copy. Everything is kept in a private folder in your Drive and appears when you sign in on another computer.',
        'Чтобы данные были на любом компьютере, подключи Google Диск в «Профиль» > «Облачная копия». Всё хранится в закрытой папке твоего Диска и появляется, когда ты входишь в аккаунт на другом компьютере.',
        'Damit du sie auf jedem Computer hast, verbinde Google Drive unter Profil > Cloud-Kopie. Alles liegt in einem privaten Ordner in deinem Drive und erscheint, wenn du dich auf einem anderen Computer anmeldest.')
    ] },
    { id: 'tips', icon: 'bell', title: X('Lembretes e atualizações', 'Reminders and updates', 'Напоминания и обновления', 'Erinnerungen und Updates'), items: [
      X('De hora a hora (entre as 9h e as 21h) o ReadFlow lembra-te do teu objetivo semanal de páginas. Desliga em Amigos > Privacidade ou no Perfil.',
        'Every hour (between 9 am and 9 pm) ReadFlow reminds you of your weekly page goal. Turn it off in Friends > Privacy or in Profile.',
        'Каждый час (с 9:00 до 21:00) ReadFlow напоминает о недельной цели по страницам. Отключается в «Друзья» > «Приватность» или в профиле.',
        'Stündlich (zwischen 9 und 21 Uhr) erinnert dich ReadFlow an dein Wochenziel an Seiten. Ausschalten unter Freunde > Datenschutz oder im Profil.'),
      X('O separador «Atualizações» mostra as novidades de cada versão. A versão instalada atualiza-se sozinha.',
        'The «Updates» tab shows what is new in each version. The installed version updates itself.',
        'Вкладка «Обновления» показывает новинки каждой версии. Установленная версия обновляется сама.',
        'Der Tab «Updates» zeigt die Neuerungen jeder Version. Die installierte Version aktualisiert sich selbst.')
    ] }
  ];
  root.RF.howto = { sections };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RF.howto;
})(typeof window !== 'undefined' ? window : globalThis);
