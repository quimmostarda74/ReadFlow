# Sistema de amigos: como funciona

## Visão geral
- **Conta:** nome de utilizador + palavra-passe. Cada conta recebe um ID único `nome#123456`
  (os 6 números são gerados e verificados no servidor). Não se pede e-mail.
- **Seguir com aprovação:** quem pede para seguir fica «pendente» até a outra pessoa **aceitar** ou recusar.
- **Privacidade por secção** (aplicada no servidor, não só na app): o que estou a ler, livros lidos, favoritos,
  recomendações, descrição, conquistas, atividade e estatísticas. Só um seguidor **aprovado** vê uma secção,
  e só se o dono a deixou ligada.
- **Ver como um seguidor:** pré-visualização exata do que os outros veem.
- **Atividade dos amigos** no Início (cada sessão mostra as conquistas que desbloqueou) e **recomendações dos amigos**.
- **Perfil dos outros:** clicar no nome ou na foto. Sem aprovação só se vê o cartão e a opção de seguir.
- **Capas, notas e avaliações:** um seguidor aprovado vê a imagem da capa de cada livro (miniatura), a avaliação em estrelas e a nota do livro, se estiverem ligadas.
- **Ficha do livro:** ao clicar num livro no perfil de alguém abre-se a ficha com a capa, o autor, as páginas, a avaliação e a **Introdução Geral** que a pessoa escreveu (e, se existir, a nota de recomendação). Daí pode-se adicionar a «Quero ler».
- **Nível e experiência:** cada livro terminado dá 1 XP por página (uma só vez por livro). O nível é infinito e vê-se no perfil de qualquer pessoa, mesmo antes de ela te aceitar. O XP viaja no campo `privacy` do perfil (`privacy.xp`), por isso não é preciso alterar a base de dados.
- **Rankings:** tempo de leitura, páginas, livros, ritmo e sequência, com top 3 e classificação, por semana, mês e total, entre ti e quem segues (e partilha estatísticas).
- **«Quero ler» a partir de um amigo:** leva a capa dele para a tua prateleira e pede os campos obrigatórios que faltem.

## O que vai para o servidor
Só o que a pessoa liga em Privacidade:
nome a mostrar, uma miniatura da foto de perfil (128 px), a descrição, listas de livros (título, autor, nota de recomendação, cor,
e, se «Notas e avaliações dos livros» estiver ligado, a avaliação em estrelas e a Introdução Geral do livro), miniaturas das capas (tabela `covers`),
ids das conquistas, as últimas 60 atividades (livro, minutos, páginas, quando, conquistas) e totais de estatísticas (também por semana e mês).
**Nunca saem do computador:** fotos das lombadas, notas das sessões, fotos das sessões, metas, e secções desligadas.
Ao desligar uma secção, ela é **apagada** do servidor; as miniaturas das capas que deixam de ser partilhadas também.
**Estatísticas:** livros lidos na totalidade contam as páginas (o tempo só conta quando há sessões).

## Como a app sincroniza
- Envia o teu perfil 2 a 3 segundos depois de uma alteração (e verifica de 20 em 20 segundos).
- Recebe pedidos, amigos e partilhas de 45 em 45 segundos, ou ao carregar em **Sincronizar agora**.
- Sem internet, a app continua a funcionar e sincroniza quando a ligação voltar.

## Segurança
- Contas geridas pelo Supabase Auth; palavras-passe nunca ficam no código nem em texto simples.
- As regras (Row Level Security) estão em `docs/supabase-schema.sql`: nenhuma pessoa lê dados de outra sem relação aprovada;
  o ID nunca pode ser alterado; os pedidos só se criam por funções do servidor, com limite de 30 por hora.
- A chave no `config.js` é pública por desenho. A *secret key* nunca entra no programa.
- Código de convite opcional para impedir contas de desconhecidos.

## Limitações atuais (ideias para o futuro)
- Sem recuperação de palavra-passe (não há e-mail). Possível: e-mail opcional ou código de recuperação.
- Sem bloquear/denunciar utilizadores (só «Remover» e «Deixar de seguir»).
- As capas dos livros dos amigos são geradas (cor + título); sincronizar capas reais exige armazenamento de ficheiros.
- Notificações só dentro da app (avisos quando alguém pede para seguir ou aceita).
- Plano gratuito do Supabase: 500 MB de base de dados e pausa após uma semana sem uso. Para uso contínuo, o plano Pro resolve.

## Cópia dos dados na nuvem
Os dados de cada pessoa (livros, leituras, estantes, imagens) não passam pelo servidor dos amigos: ficam no Google Drive dela. Ver `docs/NUVEM-GOOGLE-DRIVE.md`. O servidor guarda apenas, para a ligação ao Google noutro computador, um texto cifrado no computador da pessoa (tabela `vault`).

## Introdução Geral, notas e fotografias das leituras (1.8)
- O que a pessoa escreve na **Introdução Geral** de um livro viaja completo (até 20 000 caracteres): um excerto de 500 caracteres no perfil e o texto inteiro na tabela `covers` (chave `i-<livro>`), que o leitor descarrega ao abrir a ficha do livro.
- A **atividade** pode incluir a nota escrita numa leitura (até 1 500 caracteres) e uma fotografia reduzida (chave `p-<leitura>`, até 420 px). Opção **Notas e fotos das leituras na atividade** em Amigos > Privacidade (ligada por defeito; só funciona com «Atividade de leitura» ligada). Ao desligar, as notas deixam de ir e as miniaturas são apagadas do servidor.

## «Quero ler», Flows e Críticas Elaboradíssimas (1.9)
- **Quero ler** é mais uma secção do perfil, com a mesma privacidade das outras listas (Amigos > Privacidade > «Quero ler»). Em qualquer livro de um perfil há um «+» para o adicionares ao teu «Quero ler».
- **Flows** (gostos) e **Críticas Elaboradíssimas** (comentários, até 600 caracteres) aplicam-se a cada atividade de leitura. Só o dono e os seguidores aprovados que podem ver a atividade reagem e leem. O dono pode apagar qualquer crítica à sua atividade; cada pessoa apaga as suas. Quem reage à tua atividade gera um aviso.
- Tabelas `activity_flows` e `activity_comments`, com limites por hora. Correr `docs/supabase-update-1.9.0.sql`; sem isso a app funciona na mesma, só sem estas funções.

## Se os Flows e as Críticas não funcionam (1.11)
É quase sempre o SQL por correr no Supabase. Em **Amigos > Testar o servidor** a app diz o que falta. Corre `docs/supabase-update-1.11.0.sql` (SQL Editor) e carrega outra vez em «Testar o servidor». O ficheiro é seguro de repetir e termina com um pedido para o servidor reconhecer logo as tabelas novas.
As atividades identificam-se pela hora de início da leitura, por isso as reações funcionam também em atividades de quem ainda não atualizou a app.

## Atividade com capa, lembrete e «Como usar» (1.12)
- Cada atividade de um amigo mostra a **capa do livro** (pequena, no canto superior direito), o **comentário** e a **fotografia** da leitura. A capa e a fotografia vão na tabela `covers` (chaves `c2-…` e `p-…`); o comentário e a fotografia dependem da opção «Notas e fotos das leituras na atividade» do dono.
- O **lembrete de leitura** é local (não passa pelo servidor nem pela nuvem): de hora a hora, entre as 9h e as 21h, e só se houver um objetivo semanal por cumprir (Perfil > Metas). Liga/desliga em Amigos > Privacidade ou no Perfil.
- **Como usar** é uma página no menu lateral com a explicação geral da app (8 secções, em português e inglês); para utilizadores novos, o Início mostra uma dica que leva até lá.

## Melhor sequência e ecrã estável (1.13)
- O quadro «Melhor sequência» dos Rankings usa o **máximo de dias seguidos de sempre**, guardado nas definições (`bestStreak`) e juntado entre computadores pelo maior valor. Perder a sequência não o faz descer. Versões antigas dos amigos (que só enviam a sequência atual) contam pela atual até atualizarem.
- O ecrã redesenhado **mantém a posição** na página, e a leitura periódica do servidor (45 s) só redesenha se algo mudou e nunca a quem está a escrever ou com uma janela aberta (tenta outra vez na leitura seguinte).

## Notificações, respostas, @menções e Flows nos comentários (1.14)
**Passo obrigatório no Supabase:** corre `docs/supabase-update-1.14.0.sql` (SQL Editor). É seguro repetir. Cria as respostas (`parent_id`), as menções, os Flows nos comentários (`comment_flows`) e as **notificações** (`notifications`).
- As notificações são criadas **pelo servidor** (triggers), por isso não se podem falsificar: Flow na tua atividade, crítica na tua atividade, resposta a uma crítica tua, menção com `@nome` e Flow numa crítica tua. Cada pessoa só lê as suas. Um Flow repetido (dar, tirar, dar) conta uma vez por dia.
- A aba **Notificações** (menu lateral) mostra tudo, com contador de por ler. Clicar abre a atividade com as críticas abertas e a crítica em destaque. Com a app em segundo plano, o Windows mostra um aviso (desliga em Amigos > Privacidade ou no Perfil: «Notificações de Flows, respostas e menções»).
- As críticas deixaram o limite de 600 caracteres (agora 20 000 só como proteção da base de dados). Respostas ficam num nível, por baixo da crítica; se respondes a uma resposta, a app põe `@nome` no início.
- **«@»**: ao escrever `@` aparece a lista das contas que segues e de quem já escreveu na atividade; só é avisado quem consegue ver essa atividade.
- **Segundo plano (só neste computador):** com a opção ligada, fechar a janela esconde o ReadFlow (ícone junto ao relógio; «Sair» no menu desse ícone) para continuarem os lembretes e as notificações. Desligada, fechar a janela fecha o programa de vez.
- Sem o SQL 1.14, a app continua a funcionar como antes (Flows e críticas simples) e diz o que falta em «Testar o servidor».

## Rankings, «Concluído» e idiomas (1.15)
- **Rankings novos:** «Sequência atual» (volta a zero se falhares um dia) ao lado da «Melhor sequência» de sempre; «Sessão mais longa» (minutos numa só leitura) e «Mais páginas de uma só vez», estes dois também por semana e por mês. Quem ainda não atualizou a app não aparece nos dois quadros novos até atualizar (versões antigas contam a sequência atual na «Melhor sequência»).
- **«Terminei o livro»:** ao marcar a caixa, a página final passa a ser a última do livro e as páginas que faltavam contam sozinhas (leitura ao vivo e registo manual). A leitura fica marcada como a **atividade final** do livro e aparece com um troféu dourado «Concluído» (também nos amigos). Livros já terminados antes desta versão mostram a marca na sua última leitura.
- **Idiomas:** só Português e Inglês. Quem tinha russo ou alemão passa automaticamente a inglês. Não é preciso SQL nem alterar o Supabase.

## Desafios mensais e troféus (1.16)
- A aba **Desafios** mostra, para cada mês, 8 desafios de leitura com **janela de tempo própria** (fim de semana, um dia, uma semana, o mês todo). Só se ganham dentro da janela (mais 1 dia de tolerância para registares uma leitura esquecida) e cada um dá um **troféu** bronze, prata ou ouro. Os desafios são os mesmos para o mesmo mês e variam de mês para mês (metas, fim de semana, dia e semana).
- Os troféus ficam em `settings.trophies` (juntam-se entre computadores) e aparecem no **teu perfil** e no dos amigos. A secção `trophies` vai para o servidor só se a privacidade «Troféus dos desafios» estiver ligada; ao desligar, deixa de existir no servidor.
- **SQL (opcional, para os amigos verem os troféus):** `docs/supabase-update-1.16.0.sql`. Sem ele, os desafios e os troféus funcionam no teu computador e «Testar o servidor» diz «Troféus dos desafios nos perfis».
- **Prateleiras:** cada prateleira (A ler, Lidos, Quero ler e as tuas) tem uma seta para minimizar; «Minimizar todas» / «Mostrar todas»; ao procurar um livro as minimizadas abrem-se sozinhas.

## Notificações com as cores do tema, apagar e 10 dias (1.17)
- A aba **Notificações** usa as cores do tema escolhido (no tema escuro, balões em azul escuro com texto claro; as por ler ganham um tom do azul do tema).
- Cada notificação tem um botão de **apagar** (só apaga a tua).
- As notificações **apagam-se sozinhas passados 10 dias**: a app deixa de as mostrar e apaga-as do servidor quando a abres (no máximo de 6 em 6 horas). **SQL opcional:** `docs/supabase-update-1.17.0.sql` faz o mesmo no servidor sempre que chega uma notificação nova e limpa já as existentes.
