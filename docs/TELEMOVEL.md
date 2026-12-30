# ReadFlow no telemóvel (iPhone e Android)

A app de telemóvel é **a mesma app** do Windows, instalada no ecrã principal (uma «PWA»). Não precisa de Mac, nem de conta Apple Developer, nem de loja de apps, e **atualiza-se sozinha** sempre que publicas uma versão nova no GitHub.

## 1. Ativar a publicação (uma vez, no computador)
1. Copia `docs\pages.yml` para `.github\workflows\pages.yml` (a pasta `workflows` já existe).
2. No GitHub, no repositório: **Settings > Pages > Build and deployment > Source: GitHub Actions**.
3. Faz **Commit e Push** (no GitHub Desktop). Em **Actions** vês o trabalho «Publicar para telemóvel» a correr (corre os testes e publica).
4. O endereço fica: `https://quimmostarda74.github.io/ReadFlow/` (confirma em Settings > Pages).

## 2. Instalar no telemóvel
- **iPhone (Safari):** abre o endereço > toca em **Partilhar** (quadrado com a seta) > **Adicionar ao ecrã principal** > Adicionar. Abre sempre pelo ícone novo (não pelo Safari).
- **Android (Chrome):** abre o endereço > menu (três pontos) > **Instalar aplicação** (ou «Adicionar ao ecrã principal»). Em Perfil há também o botão **Instalar a app**.

## 3. Como as atualizações funcionam
| Onde | Como atualiza |
|---|---|
| **Windows** | Como sempre: crias a release `vX.Y.Z` no GitHub e a app instalada atualiza-se. |
| **Telemóvel** | **Cada Push** para o ramo principal volta a publicar o site (o GitHub demora 1 a 10 minutos a servir a versão nova). Ao abrir a app (e de 30 em 30 minutos), o telemóvel procura a versão nova, descarrega-a em segundo plano e mostra **«Há uma nova versão… Toca para a instalar»**. Em **Mais > Atualizações > Reiniciar e atualizar** muda para a nova. |

Cada versão tem a sua «gaveta» no telemóvel, por isso nunca fica meio atualizada e continua a abrir **sem rede**. Os teus dados no telemóvel não são apagados numa atualização.

## 4. O que já funciona e o que falta
**Já funciona** (tudo local no telemóvel): sessões com cronómetro e registo manual, estante, prateleiras minimizáveis, estatísticas, conquistas, níveis, desafios mensais e troféus, recomendados, perfil, «Como usar», 2 idiomas, 4 temas, cópia de segurança. **Com a tua conta online** (a mesma do Windows): amigos, feed, Flows, críticas, @menções, notificações, rankings e troféus nos perfis.

**Ainda não existe no telemóvel** (próximas fases):
- **Cópia na nuvem (Google Drive):** precisa de um novo cliente «Aplicação Web» no Google Cloud e de testes no aparelho. Até lá, leva os dados do computador para o telemóvel (e vice-versa) com **Perfil > Dados > Exportar / Importar cópia de segurança**.
- **Lembretes e notificações com a app fechada:** num telemóvel precisam de «Web Push» (um servidor a enviar o aviso). Com a app aberta, os avisos aparecem dentro da app.
- **Arrastar livros para mudar a ordem** com o dedo: no iPhone pode não funcionar bem; vai ser trocado por botões de mover.

## 5. Notas
- Os dados do telemóvel ficam **só nesse aparelho** (como no Windows ficam só no computador) até haver a cópia no Drive. Faz uma cópia de segurança de vez em quando.
- No iPhone, se apagares o ícone da app, apagas também os dados que estavam nela.
- O endereço da app é público (é o mesmo repositório público). A tua conta e os teus dados continuam protegidos pelo Supabase, como no Windows.
