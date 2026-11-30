# Crias do Box 3ª edição: app do torneio (design)

Data: 2026-11-30. Prazo: no ar hoje; torneio no fim de semana de 05-06/12/2026.

## Por quê

O app de novembro (`~/Documents/tenari/crias-do-box`) virou plataforma (organizadores, locações, senhas, sorteio) e ficou pesado. Este app serve a um único torneio: a galera abre no celular, vê os próximos jogos, a tabela e os times, e vota no MVP. Nada além disso.

## Objetivos

- Qualquer pessoa com o link vê jogos, tabela, chaves e times, sem login.
- Cada inscrito faz um registro de segundos (sem e-mail) e vota em 1 MVP feminino e 1 masculino por jogo encerrado.
- "Meus votos": histórico do que a pessoa votou.
- Organizadores (Gui e Ale) lançam placar, montam times e geram as chaves pelo celular.
- Marca Crias do Box: logo, cores e fontes do app anterior.

## Fora de escopo

Vários eventos, inscrição e pagamento, nível dos jogadores, sorteio de times, placar ponto a ponto, PWA/offline, notificações, e-mail, login Google.

## Anti-objetivos

- Alguém ficar sem conseguir entrar na beira da quadra (por isso não há e-mail).
- Organizador precisar de computador ou de SQL durante o torneio.
- O nível dos jogadores aparecer em qualquer lugar (a planilha tem a coluna; ela não é importada).

## Formato do torneio

- 8 times de 4 (misto). 1ª fase: todos contra todos em turno único, cada time joga 7 vezes, 28 jogos.
- Uma quadra só [definido pelo Guilherme]: os jogos formam uma fila única numerada (Jogo 1 a 28, depois os 8 da 2ª fase). A fila é montada para espalhar os descansos: nenhum time joga três seguidas e, sempre que possível, nem duas. "Próximos jogos" é essa fila. O organizador pode subir ou descer um jogo na fila. [decisão do builder]
- Ordem da 2ª fase na fila: semis prata, semis ouro, 3º prata, 3º ouro, final prata, final ouro. [decisão do builder]
- MVP do torneio [definido pelo Guilherme]: soma dos votos de todos os jogos, um feminino e um masculino. O ranking geral fica visível só para o organizador até ele tocar em "Revelar MVP do torneio"; depois aparece para todos na aba Tabela. [revelar no fim é leitura do builder de "ao final do torneio"]
- Jogo: 1 set. O organizador lança o placar final (pontos A x pontos B). [decisão do builder: 1 set único, herdado da 2ª edição]
- Classificação: vitórias, depois saldo de pontos, depois pontos feitos, depois confronto direto, depois nome. [decisão do builder]
- 2ª fase: ouro (1º-4º) e prata (5º-8º). Em cada chave: semi 1 (melhor x pior), semi 2 (os dois do meio), disputa de 3º e final. 8 jogos no total.

## Abordagens consideradas

| | Abordagem | Troca |
|---|---|---|
| A (escolhida pelo Guilherme) | App novo de uma página + Supabase com poucas tabelas, login por nome + PIN | Exige criar um projeto Supabase e rodar um SQL |
| B | Enxugar o app de novembro | Carrega a complexidade; login por e-mail limitado a ~2 envios/hora sem SMTP próprio |
| C | Planilha Google + Forms | Sem login real, sem "meus votos", sem marca |

A foi escolhida porque B contraria o motivo de recomeçar e C não entrega voto nem marca.

## Como funciona

### Stack [decisões do builder]

- Vite + React + TypeScript, site estático, navegação por abas com hash (`#/jogos`).
- CSS próprio a partir de `tokens.css` do app anterior (lima `#A0FF0F`, verde-petróleo `#225657`, creme `#FBFAF5`; fontes Anton e Poppins). Logo: `~/Desktop/volleyball-championship/src/assets/logo-crias.png`.
- Supabase só como Postgres + funções (sem Auth, sem Storage, sem Realtime).
- Hospedagem: GitHub Pages pelo `gh` (já logado). Alternativa se der atrito: Vercel.
- Atualização dos dados: nova busca a cada 20 s e ao voltar para a aba.
- Lógica pura copiada e adaptada do app anterior: `standings.ts`, `roundrobin.ts`, `mvp.ts` (com testes Vitest). Nova: montagem das chaves.

### Dados

| Tabela | Campos principais |
|---|---|
| `teams` | id, name, crest (imagem pequena em data URL, ~256 px) |
| `players` | id, name, gender (F/M), team_id, pin_hash, registered_at, tentativas/bloqueio |
| `matches` | id, phase (`grupo`/`ouro`/`prata`), stage (`rodada`/`semi1`/`semi2`/`terceiro`/`final`), round, seq, court (texto opcional), team_a, team_b, score_a, score_b, status (`agendado`/`ao_vivo`/`encerrado`) |
| `votes` | id, match_id, voter_id, female_player_id, male_player_id, created_at; único por (match_id, voter_id) |
| `settings` | hash do PIN de organizador |

Jogadores são carregados da planilha `Inscritos_Crias_do_Box.xlsx` (nome e gênero apenas).

### Acesso

- Leitura pública: times, jogos, jogadores (sem `pin_hash`) e a contagem de votos por jogo.
- A tabela `votes` não é legível diretamente. Toda escrita passa por funções do banco que recebem `player_id + PIN` (ou o PIN de organizador) e validam lá dentro.
- 5 PINs errados bloqueiam aquele nome por 10 minutos.
- A sessão fica no `localStorage` do aparelho (id + PIN).
- Segurança é leve de propósito: impede votar no nome de outro; não protege contra alguém registrar o nome de um colega antes dele. O organizador pode zerar o registro de qualquer jogador.

### Telas

| Aba | O que mostra |
|---|---|
| Jogos | Ao vivo, próximos e encerrados, por fase e rodada. Jogo encerrado mostra placar, MVPs e o botão Votar |
| Tabela | Classificação da 1ª fase; depois, chaves ouro e prata |
| Times | 8 times com brasão e os 4 integrantes |
| Meus votos | Entrar/registrar; lista dos votos dados (jogo, MVP F, MVP M, hora) e jogos pendentes de voto |
| Organizar | Com PIN de organizador: times, jogos, placares, chaves, jogadores |

### Regras de voto

- Abre quando o jogo é marcado como encerrado e fica aberto até o fim do torneio. [decisão do builder]
- Só em jogadores dos dois times daquele jogo: 1 feminino e 1 masculino. Não vale votar em si mesmo. [decisão do builder]
- Um voto por pessoa por jogo; não dá para trocar.
- Qualquer inscrito registrado vota em qualquer jogo, tenha jogado ou não.
- A contagem parcial é pública no card do jogo. [decisão do builder]

### Organizador

- Criar/renomear os 8 times e distribuir jogadores; adicionar jogador que não está na lista; zerar registro.
- "Gerar jogos da 1ª fase" (exige 8 times) cria os 28 jogos na fila única.
- Em cada jogo: marcar ao vivo, lançar placar, encerrar, corrigir placar, editar quadra.
- "Gerar chaves" aparece quando os 28 jogos estão encerrados. É um botão, não automático, para dar chance de corrigir placar antes. [decisão do builder] Cria os 8 jogos; final e 3º lugar recebem os times quando as duas semis encerram.
- "Refazer chaves" só enquanto nenhum jogo da 2ª fase estiver encerrado.
- Brasão: enviado pelo organizador ou por um integrante registrado do time; a imagem é reduzida no aparelho antes de salvar.

## Decisões após a revisão [do builder]

- Tamanho do time: o app não trava em 4. A planilha tem cerca de 30 nomes, então pode haver time incompleto ou jogador adicionado na hora. "Gerar jogos" exige 8 times com nome, não elenco completo.
- Troca de jogador depois de votos: o jogador muda de time, os votos já dados nele continuam valendo.
- Ordem de entrega: primeiro a leitura pública com placar e tabela, depois registro e voto. As duas fatias saem hoje; se o banco atrasar, a primeira não fica esperando a segunda.
- Nomes dos inscritos ficam no banco, fora do repositório público.

## Fica para o builder

Layout exato das telas, textos, forma do componente de chave, nomes de função SQL, estrutura de pastas.

## Depende do Guilherme

1. Criar um projeto Supabase novo (região São Paulo) e passar a URL e a chave pública.
2. Rodar no SQL Editor o arquivo único que o builder entrega.
3. Escolher o PIN de organizador.
