# Crias do Box 3ª edição: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App de um torneio só (8 times, fila única de jogos, chaves ouro e prata, voto de MVP com nome + PIN), no ar hoje.

**Architecture:** Site estático Vite + React que conversa com o Supabase só por funções RPC `security definer`. Todas as tabelas têm RLS ligada e nenhuma policy: o papel `anon` não lê nem escreve tabela nenhuma, só chama funções. Uma função `get_state()` devolve tudo que as telas públicas precisam e é consultada a cada 20 s.

**Tech Stack:** Vite 5, React 18, TypeScript, `@supabase/supabase-js` 2, Vitest, `@testing-library/react`, `@electric-sql/pglite` (roda o `schema.sql` de verdade nos testes), `gh-pages`.

**Spec:** `docs/superpowers/specs/2026-11-30-crias-torneio-design.md`

## Global Constraints

- Toda a interface em PT-BR. Identificadores de código em inglês; valores de enum do banco em português, como abaixo.
- Uma quadra: não existe campo de quadra nem de horário. Jogos têm `seq` (1 a 36).
- O nível dos jogadores nunca entra no banco nem no repositório.
- Nomes dos inscritos ficam fora do git (`supabase/seed.local.sql` no `.gitignore`).
- Sem Supabase Auth, Storage ou Realtime. Sem e-mail.
- PIN é texto de exatamente 4 dígitos (`^[0-9]{4}$`); zeros à esquerda valem. PIN de organizador: texto de 8 a 32 caracteres, sem bloqueio por tentativas (um bloqueio global deixaria qualquer visitante travar o lançamento de placar; o tamanho mínimo é o que protege contra força bruta). O bloqueio de 5 erros vale só para PIN de jogador.
- Hash: `encode(sha256(convert_to(<id ou 'admin'> || ':' || pin, 'utf8')), 'hex')`. Sem `pgcrypto` (o PGlite dos testes não precisa de extensão).
- Contrato de erro: toda função RPC, exceto `get_state` e `get_crests`, devolve `json` no envelope `{"ok": true, "data": <valor ou null>}` ou `{"ok": false, "error": "<code>"}`, com os códigos listados na Task 2. Nenhum erro de regra usa `raise exception`, porque o raise desfaz a transação e apagaria a contagem de PINs errados. A coluna "Devolve" da Task 2 descreve o conteúdo de `data`. O cliente lança `ApiError(code)` quando `ok` é falso e traduz em `src/messages.ts`.
- Cores e fontes: copiar `/Users/guilhermetenari/Documents/tenari/crias-do-box/src/styles/tokens.css`; fontes Anton (títulos, placar) e Poppins (texto) via Google Fonts. Logo: copiar `/Users/guilhermetenari/Desktop/volleyball-championship/src/assets/logo-crias.png` para `src/assets/`.
- Celular primeiro: largura base 390 px, sem rolagem horizontal.
- Vite com `base: './'` e navegação por hash (`#/jogos`, `#/tabela`, `#/times`, `#/votos`, `#/organizar`).
- Commits: mensagem em inglês, verbo `add`/`update`/`fix`, stage por nome de arquivo, terminando com `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Tipos compartilhados (`src/types.ts`, criado na Task 1)

```ts
export type Gender = "F" | "M";
export type Phase = "grupo" | "ouro" | "prata";
export type Stage = "grupo" | "semi1" | "semi2" | "terceiro" | "final";
export type Status = "agendado" | "ao_vivo" | "encerrado";
export type Team = { id: string; name: string; crest_v: number };
export type Player = { id: string; name: string; gender: Gender; team_id: string | null; registered: boolean };
export type Match = {
  id: string; phase: Phase; stage: Stage; seq: number;
  team_a: string | null; team_b: string | null;
  score_a: number | null; score_b: number | null; status: Status;
};
export type Tally = { match_id: string; player_id: string; votes: number };
export type MvpRow = { player_id: string; votes: number };
export type State = {
  teams: Team[]; players: Player[]; matches: Match[]; tallies: Tally[];
  mvp_revealed: boolean; mvp: MvpRow[]; // mvp vazio enquanto não revelado
};
export type MyVote = { match_id: string; female_player_id: string | null; male_player_id: string | null; created_at: string };
```

## Review Focus

1. **Placar da 1ª fase corrigido depois de gerar as chaves:** a classificação muda e as chaves ficam velhas. Esperado: aviso em Organizar ("A classificação mudou depois das chaves") com o botão Refazer chaves. Teste na Task 5.
2. **Sem sinal na quadra:** a busca falha. Esperado: a tela mantém o último estado e mostra "Sem conexão, mostrando os últimos dados"; nunca fica em branco. Teste na Task 3.
3. **Toque duplo em Votar:** dois envios do mesmo voto. Esperado: um voto gravado, o segundo recebe `already_voted` e a tela mostra o voto como dado, sem erro assustador. Testes nas Tasks 2 e 4.
4. **Jogo sem opção de um gênero** (time incompleto, ou a única mulher dos dois times é quem está votando): esperado que o voto aceite `null` naquele gênero em vez de travar. Testes nas Tasks 2 e 4.
5. **PIN com zero à esquerda** ("0042") e nomes com acento ou repetidos na lista: PIN tratado como texto do começo ao fim; a lista de registro mostra o time ao lado do nome para desambiguar. Testes nas Tasks 2 e 4.

---

### Task 1: Projeto base e regras puras

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.gitignore`, `src/main.tsx`, `src/types.ts`
- Create: `src/lib/standings.ts`, `src/lib/queue.ts`, `src/lib/bracket.ts`, `src/lib/mvp.ts`
- Test: `src/lib/standings.test.ts`, `src/lib/queue.test.ts`, `src/lib/bracket.test.ts`, `src/lib/mvp.test.ts`

**Interfaces:**
- Produces:
  - `computeStandings(teams: Team[], matches: Match[]): StandingsRow[]` com `StandingsRow = { position: number; teamId: string; name: string; played: number; wins: number; losses: number; pointsFor: number; pointsAgainst: number; pointDiff: number }`. Só conta jogos `phase === "grupo"` e `status === "encerrado"`.
  - `buildQueue(teamIds: string[]): [string, string][]` (ordem da fila da 1ª fase).
  - `seedBracket(rows: StandingsRow[]): { ouro: string[]; prata: string[] }` (ids em ordem de posição, 4 e 4).
  - `groupFinished(matches: Match[]): boolean` (28 jogos de grupo, todos encerrados).
  - `bracketIsStale(rows: StandingsRow[], matches: Match[]): boolean` (os times das semis não batem com `seedBracket`).
  - `matchMvp(tallies: Tally[], players: Player[], matchId: string): { F: string[]; M: string[] }` (líderes por gênero; empate devolve todos).

- [ ] **Step 1: Scaffold.** `npm create vite@latest . -- --template react-ts` (a pasta já tem `docs/` e `.git`; manter os dois), instalar `@supabase/supabase-js`, e como dev `vitest @testing-library/react @testing-library/user-event jsdom @electric-sql/pglite gh-pages`. Scripts: `dev`, `build` (`tsc && vite build`), `test` (`vitest run`), `deploy` (`gh-pages -d dist`). `.gitignore`: `node_modules`, `dist`, `.env*.local`, `supabase/seed.local.sql`. Criar `src/types.ts` com o bloco acima.

- [ ] **Step 2: Testes de `standings` (falhando).** Partir de `/Users/guilhermetenari/Documents/tenari/crias-do-box/src/lib/standings.ts` e adaptar para placar único. Casos:
  - jogo `agendado`/`ao_vivo` e jogos de `ouro`/`prata` não contam;
  - ordem: vitórias, depois saldo, depois pontos feitos;
  - dois times empatados nos três critérios: fica na frente quem venceu o confronto direto;
  - empate total sem confronto encerrado: ordem por nome com `localeCompare(…, "pt-BR")`;
  - 8 times sem jogos: 8 linhas, tudo zero, posições 1 a 8.

- [ ] **Step 3: Implementar `computeStandings`; rodar `npx vitest run src/lib/standings.test.ts`; esperado PASS.**

- [ ] **Step 4: Testes de `queue` (falhando).** Para `buildQueue(["a".."h"])`:
  - 28 pares, todos distintos, cada time em exatamente 7;
  - nenhum time aparece em dois jogos consecutivos (para 8 times isso é sempre possível: rodadas do método do círculo têm 4 jogos sem time repetido, e basta ordenar cada rodada para que seu primeiro jogo não tenha time do último jogo da rodada anterior);
  - determinístico: mesma entrada, mesma saída;
  - `buildQueue` com 6 times: 15 pares, cada time em 5, nenhum time em três consecutivos.

- [ ] **Step 5: Implementar `buildQueue`** reutilizando o método do círculo de `/Users/guilhermetenari/Documents/tenari/crias-do-box/src/lib/roundrobin.ts`; rodar o teste; PASS.

- [ ] **Step 6: Testes e implementação de `bracket` e `mvp`.**
  - `seedBracket`: 8 linhas devolvem `ouro` = posições 1-4 e `prata` = posições 5-8, na ordem;
  - `groupFinished`: falso com 27 encerrados, verdadeiro com 28;
  - `bracketIsStale`: falso logo após gerar; verdadeiro quando a correção de um placar troca o 4º com o 5º; falso quando não há jogos de 2ª fase;
  - `matchMvp`: líder por gênero; empate devolve os dois; jogo sem votos devolve listas vazias.

- [ ] **Step 7: `npm test` inteiro verde e `npm run build` sem erro. Commit.**

---

### Task 2: Banco (schema, funções e testes com PGlite)

**Files:**
- Create: `supabase/schema.sql` (arquivo único, colável no SQL Editor do Supabase)
- Create: `tests/db/helpers.ts`
- Test: `tests/db/public.test.ts`, `tests/db/votes.test.ts`, `tests/db/admin.test.ts`

**Interfaces:**
- Consumes: tipos `State`, `MyVote` da Task 1 (o JSON devolvido tem exatamente esses formatos).
- Produces (todas `security definer`, `set search_path = public`, `grant execute … to anon`):

| Função | Devolve | Erros |
|---|---|---|
| `get_state()` | `json` no formato `State` | |
| `get_crests()` | `json` `[{team_id, crest}]` | |
| `register(p_player uuid, p_pin text)` | `void` | `invalid_pin`, `already_registered`, `not_found` |
| `login(p_player uuid, p_pin text)` | `void` | `not_registered`, `wrong_pin`, `locked` |
| `cast_vote(p_player, p_pin, p_match uuid, p_female uuid, p_male uuid)` | `void` | os de `login` + `match_not_finished`, `already_voted`, `invalid_choice`, `self_vote`, `choice_required` |
| `my_votes(p_player, p_pin)` | `json` `MyVote[]` | os de `login` |
| `set_crest(p_player, p_pin, p_team uuid, p_crest text)` | `void` | os de `login` + `not_your_team`, `crest_too_large` |
| `admin_check(p_admin text)` | `void` | `wrong_admin_pin`, `locked` |
| `admin_save_team(p_admin, p_id uuid, p_name text)` | `uuid` (`p_id` nulo cria) | `too_many_teams` (máx. 8), `name_required` |
| `admin_delete_team(p_admin, p_id)` | `void` | `team_has_matches` |
| `admin_set_crest(p_admin, p_team, p_crest)` | `void` | `crest_too_large` |
| `admin_add_player(p_admin, p_name text, p_gender text)` | `uuid` | `name_required` |
| `admin_set_player_team(p_admin, p_player, p_team uuid)` | `void` (`p_team` nulo tira do time) | |
| `admin_reset_player(p_admin, p_player)` | `void` (apaga PIN e bloqueio; mantém votos) | |
| `admin_generate_group(p_admin, p_pairs json)` | `void` (`[[a,b],…]`, grava `seq` 1..n) | `need_8_teams`, `group_exists` |
| `admin_reset_group(p_admin)` | `void` | `group_started` (algum jogo não está `agendado`) |
| `admin_set_match(p_admin, p_match, p_status text, p_score_a int, p_score_b int)` | `void` | `tie_not_allowed`, `score_required`, `teams_missing` |
| `admin_move_match(p_admin, p_match, p_dir int)` | `void` (troca `seq` com o vizinho; `p_dir` é -1 ou 1) | `cannot_move` (jogo ou vizinho não `agendado`, ou fases diferentes) |
| `admin_generate_bracket(p_admin, p_ouro uuid[], p_prata uuid[])` | `void` | `group_not_finished`, `bracket_exists` |
| `admin_reset_bracket(p_admin)` | `void` | `bracket_started` (algum jogo de 2ª fase `encerrado`) |
| `admin_mvp(p_admin)` | `json` `MvpRow[]` | |
| `admin_reveal_mvp(p_admin, p_revealed bool)` | `void` | |

**Regras que o SQL fixa:**
- Tabelas `teams`, `players`, `matches`, `votes`, `settings` como no spec, sem coluna de quadra. `teams.crest_v int` sobe a cada troca de brasão. `votes` tem `unique (match_id, voter_id)`. RLS ligada em todas, nenhuma policy.
- Bloqueio: 5 erros seguidos de PIN bloqueiam aquele jogador por 10 minutos; acerto zera a contagem. O PIN de organizador não tem bloqueio; as funções `admin_*` nunca devolvem `locked`.
- `admin_move_match` troca vizinhos quando os dois são da 1ª fase ou os dois são da 2ª fase (ouro e prata podem trocar entre si); 1ª fase com 2ª fase dá `cannot_move`.
- O arquivo pode ser executado mais de uma vez no mesmo banco sem erro e sem apagar dados.
- `cast_vote`: jogo precisa estar `encerrado`; escolhido precisa ser do gênero certo e de um dos dois times do jogo; não pode ser o próprio votante. `null` num gênero só é aceito se não houver ninguém elegível daquele gênero (descontado o próprio votante); senão `choice_required`.
- `admin_set_match` com `encerrado` exige placares diferentes. Ao encerrar uma semi, se as duas semis daquela fase estiverem encerradas, preenche `final` (vencedores) e `terceiro` (perdedores). Reabrir ou corrigir uma semi refaz esse preenchimento se final e 3º ainda estiverem `agendado`.
- `admin_generate_bracket` cria 8 jogos com `seq` 29..36 nesta ordem: prata semi1, prata semi2, ouro semi1, ouro semi2, prata terceiro, ouro terceiro, prata final, ouro final. Semi1 = posição 1 x 4 do array, semi2 = 2 x 3.
- `get_state().tallies` soma por jogador separando o voto feminino e o masculino. `mvp` só vem preenchido se `settings.mvp_revealed`.
- `crest_too_large`: mais de 60000 caracteres.
- O arquivo termina com um bloco comentado mostrando como definir o PIN de organizador: `update settings set admin_hash = encode(sha256(convert_to('admin:' || 'SEU_PIN', 'utf8')), 'hex');`.

- [ ] **Step 1: `tests/db/helpers.ts`.** `freshDb(): Promise<PGlite>` cria os papéis `anon` e `authenticated` se não existirem, executa `supabase/schema.sql` e define o PIN de organizador `"9999"`. `rpc<T>(db, name, args): Promise<T>` executa `set role anon`, chama `select name(…)` com parâmetros nomeados e volta o papel. `seedTeams(db)`: 8 times com 2 F e 2 M cada, devolvendo ids.

- [ ] **Step 2: `tests/db/public.test.ts` (falhando).**
  - como `anon`, `select * from votes` e `select * from players` dão erro de permissão;
  - `get_state()` devolve as chaves `teams, players, matches, tallies, mvp_revealed, mvp` e nenhum jogador tem `pin_hash`;
  - `register` com `"12"`, `"abcd"`, `"12345"` dá `invalid_pin`; com `"0042"` funciona e `login` com `"0042"` passa, com `"42"` dá `wrong_pin`;
  - segundo `register` no mesmo jogador dá `already_registered`;
  - 5 `login` errados e o sexto, mesmo com o PIN certo, dá `locked`.

- [ ] **Step 3: Escrever tabelas, `get_state`, `get_crests`, `register`, `login` em `schema.sql`; rodar `npx vitest run tests/db/public.test.ts`; PASS.**

- [ ] **Step 4: `tests/db/admin.test.ts` (falhando).**
  - toda função `admin_*` com PIN errado dá `wrong_admin_pin`;
  - `admin_generate_group` com 7 times dá `need_8_teams`; com 8 e 28 pares grava `seq` 1..28; segunda chamada dá `group_exists`;
  - `admin_set_match` encerrando com 21x21 dá `tie_not_allowed`;
  - `admin_move_match` troca o `seq` de dois jogos `agendado` e recusa (`cannot_move`) se um deles estiver `encerrado`;
  - `admin_generate_bracket` antes dos 28 encerrados dá `group_not_finished`; depois cria `seq` 29..36 na ordem fixada, com semi1 = 1º x 4º e semi2 = 2º x 3º;
  - encerrar as duas semis do ouro preenche final com os vencedores e 3º com os perdedores; a prata continua com final vazia;
  - `admin_reset_bracket` funciona sem jogo encerrado e dá `bracket_started` depois;
  - `admin_reset_player` permite novo `register` e mantém os votos já dados;
  - `admin_set_crest` com 60001 caracteres dá `crest_too_large`; com valor válido sobe `crest_v`.

- [ ] **Step 5: Implementar as funções `admin_*`; rodar o teste; PASS.**

- [ ] **Step 6: `tests/db/votes.test.ts` (falhando).**
  - voto em jogo `agendado` dá `match_not_finished`;
  - voto válido grava; repetir dá `already_voted` e continua existindo um voto só;
  - escolher homem no campo feminino, ou jogador de time que não está no jogo, dá `invalid_choice`;
  - votar em si mesmo dá `self_vote`;
  - `p_female` nulo com mulheres elegíveis dá `choice_required`; nulo quando a única mulher dos dois times é a própria votante é aceito;
  - `get_state().tallies` reflete o voto; `my_votes` devolve só os votos daquele jogador;
  - `mvp` vem vazio até `admin_reveal_mvp(true)`; `admin_mvp` devolve o ranking antes de revelar;
  - `set_crest` por jogador de outro time dá `not_your_team`.

- [ ] **Step 7: Implementar `cast_vote`, `my_votes`, `set_crest`, `admin_mvp`, `admin_reveal_mvp`; `npm test` inteiro verde. Commit.**

---

### Task 3: Casca do app, marca e telas públicas

**Files:**
- Create: `src/api.ts`, `src/api.fixture.ts`, `src/messages.ts`, `src/useTournament.ts`
- Create: `src/App.tsx`, `src/styles/tokens.css`, `src/styles/app.css`, `src/assets/logo-crias.png`
- Create: `src/components/Header.tsx`, `TabBar.tsx`, `Crest.tsx`, `MatchCard.tsx`, `StandingsTable.tsx`, `BracketView.tsx`, `MvpBoard.tsx`
- Create: `src/pages/Jogos.tsx`, `Tabela.tsx`, `Times.tsx`
- Test: `src/pages/Jogos.test.tsx`, `src/pages/Tabela.test.tsx`, `src/useTournament.test.tsx`

**Interfaces:**
- Consumes: tudo que a Task 1 produz; nomes e formatos das funções da Task 2.
- Produces:
  - `api`: um método por função RPC, mesmo nome em camelCase (`getState()`, `castVote(playerId, pin, matchId, femaleId, maleId)`, `adminSetMatch(adminPin, matchId, status, scoreA, scoreB)`, …). Erro vira `throw new ApiError(code)`.
  - Sem `VITE_SUPABASE_URL` definido, `api` usa `api.fixture.ts`: estado em memória com 8 times, jogos nos três status e votos de exemplo, com as mesmas regras de erro básicas. Serve para desenvolver e testar sem banco; nunca é usado no build de produção (o build falha se a variável faltar).
  - `messageFor(code: string): string` em PT-BR para todos os códigos da Task 2; código desconhecido vira "Algo deu errado. Tente de novo.".
  - `useTournament(): { state: State | null; crests: Record<string, string>; offline: boolean; refresh(): Promise<void> }`: busca ao montar, a cada 20 s e no evento `visibilitychange`; rebusca brasões só quando algum `crest_v` muda.
  - `<MatchCard match state crests />` aceita um `children` opcional no rodapé (a Task 4 põe o botão Votar ali).

**O que as telas mostram:**
- Cabeçalho com o logo e "3ª edição". Barra de abas fixa embaixo: Jogos, Tabela, Times, Meus votos, e Organizar como link discreto no rodapé.
- **Jogos:** blocos "Agora" (jogo `ao_vivo`), "Próximos" (os `agendado` por `seq`, o primeiro em destaque), "Encerrados" (mais recente primeiro). Cada card: "Jogo 12", selo da fase (1ª fase / Ouro / Prata e a etapa), brasões, nomes, placar; encerrado mostra os líderes de MVP F e M quando houver votos. Semi/final sem time definido mostra "Vencedor da semi 1" etc. Antes de gerar os jogos: estado vazio "Os jogos ainda não foram montados".
- **Tabela:** classificação (posição, brasão, time, J, V, D, saldo, pontos feitos) com faixa visual separando 1º-4º (Ouro) de 5º-8º (Prata); abaixo, `BracketView` de cada chave quando existir; `MvpBoard` com o MVP do torneio F e M quando `mvp_revealed`.
- **Times:** 8 cards com brasão (ou iniciais do time se não houver), nome e integrantes com marcador F/M.

- [ ] **Step 1: `src/useTournament.test.tsx` (falhando).** Com `api.getState` mockado: carrega o estado; quando uma busca seguinte rejeita, `state` mantém o valor anterior e `offline` vira `true`; busca seguinte bem-sucedida volta `offline` para `false`; `getCrests` só é chamado de novo quando um `crest_v` muda.

- [ ] **Step 2: Implementar `api.ts`, `api.fixture.ts`, `messages.ts`, `useTournament.ts`; teste PASS.**

- [ ] **Step 3: `Jogos.test.tsx` e `Tabela.test.tsx` (falhando)** com o estado da fixture:
  - Jogos mostra o jogo ao vivo em "Agora", os agendados em ordem de `seq` e o aviso "Sem conexão, mostrando os últimos dados" quando `offline`;
  - estado sem jogos mostra "Os jogos ainda não foram montados";
  - final sem times mostra "Vencedor da semi 1";
  - Tabela ordena conforme `computeStandings` e não mostra `MvpBoard` com `mvp_revealed: false`.

- [ ] **Step 4: Implementar casca, estilos e as três telas; testes PASS.**

- [ ] **Step 5: Conferência visual.** `npm run dev` (modo fixture), abrir em 390 px e 1280 px, tema claro e escuro; tirar screenshot das três abas e conferir: sem rolagem horizontal, logo nítido, contraste do texto sobre lima. Corrigir o que aparecer.

- [ ] **Step 6: `npm test` e `npm run build` (com `VITE_SUPABASE_URL` fictícia) verdes. Commit.**

---

### Task 4: Registro, voto e Meus votos

**Files:**
- Create: `src/session.ts`, `src/components/LoginSheet.tsx`, `src/components/VoteSheet.tsx`, `src/pages/MeusVotos.tsx`
- Modify: `src/pages/Jogos.tsx` (botão Votar no rodapé do card encerrado), `src/App.tsx` (rota `#/votos`)
- Test: `src/components/LoginSheet.test.tsx`, `src/components/VoteSheet.test.tsx`, `src/pages/MeusVotos.test.tsx`

**Interfaces:**
- Consumes: `api`, `ApiError`, `messageFor`, `useTournament`, `MatchCard` (Task 3).
- Produces: `useSession(): { player: Player | null; pin: string | null; signIn(playerId, pin): void; signOut(): void }` guardando `{ playerId, pin }` em `localStorage` na chave `crias.session` (leitura e escrita em try/catch).

**Comportamento:**
- **Entrar/registrar (uma tela só):** busca por nome na lista de jogadores, cada item mostra o time ao lado. Jogador com `registered: false` vê "Crie um PIN de 4 dígitos" (digitar duas vezes); com `registered: true` vê "Digite seu PIN". Teclado numérico (`inputMode="numeric"`), valor sempre tratado como texto. Rodapé: "Esqueceu o PIN? Fale com o Gui ou a Ale."
- **Votar:** abre do card do jogo encerrado. Duas listas, "MVP feminino" e "MVP masculino", só com jogadores dos dois times, sem o próprio votante. Lista sem ninguém elegível mostra "Sem opções neste jogo" e manda `null`. Botão "Confirmar voto" desabilita ao primeiro toque. `already_voted` é tratado como sucesso (fecha e mostra o voto). Texto fixo: "Depois de confirmar não dá para trocar." Sem sessão, o botão Votar abre o login e volta para o voto.
- **Meus votos:** sem sessão, mostra o login. Com sessão: nome e time, "Sair", bloco "Faltam votar" (jogos encerrados sem voto, com botão Votar) e a lista "Votei" (Jogo N, times e placar, MVP F e M escolhidos, hora).

- [ ] **Step 1: `LoginSheet.test.tsx` (falhando).** Registro com `0042` chama `api.register(id, "0042")` (string, com os zeros); PINs diferentes nos dois campos mostram "Os PINs não batem" e não chamam a API; `wrong_pin` mostra a mensagem de `messageFor`; dois jogadores com o mesmo nome aparecem com times diferentes ao lado.

- [ ] **Step 2: Implementar `session.ts` e `LoginSheet`; PASS.**

- [ ] **Step 3: `VoteSheet.test.tsx` (falhando).** Só aparecem jogadores dos dois times; o votante não aparece; lista feminina vazia permite confirmar e envia `null`; dois cliques rápidos geram uma chamada só; resposta `already_voted` fecha sem mostrar erro.

- [ ] **Step 4: Implementar `VoteSheet` e ligar em `Jogos`; PASS.**

- [ ] **Step 5: `MeusVotos.test.tsx` (falhando) e implementação.** Mostra os votos de `api.myVotes` com os nomes resolvidos; jogo encerrado sem voto aparece em "Faltam votar"; "Sair" limpa `crias.session`.

- [ ] **Step 6: Conferência visual do fluxo completo no modo fixture (registrar, votar, ver em Meus votos) em 390 px. `npm test` verde. Commit.**

---

### Task 5: Organizar

**Files:**
- Create: `src/pages/Organizar.tsx`, `src/components/admin/TeamsAdmin.tsx`, `MatchesAdmin.tsx`, `PlayersAdmin.tsx`, `CrestUpload.tsx`, `src/lib/image.ts`
- Modify: `src/pages/Times.tsx` (integrante logado troca o brasão do próprio time), `src/App.tsx` (rota `#/organizar`)
- Test: `src/pages/Organizar.test.tsx`, `src/lib/image.test.ts`

**Interfaces:**
- Consumes: `api.admin*`, `buildQueue`, `computeStandings`, `seedBracket`, `groupFinished`, `bracketIsStale`, `useSession`.
- Produces: `resizeToDataUrl(file: File, max = 256): Promise<string>` (canvas, JPEG qualidade 0.8, sempre abaixo de 60000 caracteres; reduz a qualidade até caber).

**Comportamento:**
- Entrada pede o PIN de organizador (`admin_check`), guardado em `sessionStorage` na chave `crias.admin`.
- **Times:** criar e renomear até 8; para cada time, lista de integrantes com "tirar" e um seletor "adicionar jogador" (só quem está sem time); enviar brasão.
- **Jogadores:** adicionar nome + gênero; "Zerar PIN" com confirmação.
- **Jogos:** "Gerar jogos da 1ª fase" (ativo com 8 times; usa `buildQueue` e `admin_generate_group`); "Apagar jogos da 1ª fase" só enquanto todos estão `agendado`. Lista por `seq`; cada jogo tem "Começar" (vira `ao_vivo`), dois campos de placar e "Encerrar", "Corrigir placar" em jogo encerrado, e setas subir/descer em jogo `agendado`. Encerrar com placares iguais mostra "Não pode terminar empatado".
- **Chaves:** "Gerar chaves" aparece quando `groupFinished`; mostra antes a prévia (Ouro: 1º x 4º, 2º x 3º; Prata: 5º x 8º, 6º x 7º) e pede confirmação. Se `bracketIsStale`, aviso "A classificação mudou depois das chaves" com "Refazer chaves" (desabilitado e explicado se já houver jogo de 2ª fase encerrado).
- **MVP do torneio:** ranking de `admin_mvp` (F e M) e o interruptor "Revelar para todos".

- [ ] **Step 1: `image.test.ts` e `resizeToDataUrl`.** Com canvas mockado: resultado começa com `data:image/jpeg` e tem menos de 60000 caracteres mesmo para entrada grande.

- [ ] **Step 2: `Organizar.test.tsx` (falhando).**
  - PIN errado mostra a mensagem e não entra;
  - "Gerar jogos" desabilitado com 7 times; com 8, chama `adminGenerateGroup` com 28 pares;
  - encerrar com 21x21 mostra "Não pode terminar empatado";
  - "Gerar chaves" só aparece com os 28 encerrados e envia os arrays de `seedBracket`;
  - com estado em que `bracketIsStale` é verdadeiro, o aviso e "Refazer chaves" aparecem.

- [ ] **Step 3: Implementar as telas; PASS.**

- [ ] **Step 4: Brasão pelo integrante em `Times.tsx`:** jogador logado vê "Trocar brasão" só no próprio time (`set_crest`).

- [ ] **Step 5: Conferência visual em 390 px no modo fixture: um torneio inteiro (montar times, gerar jogos, lançar placares, gerar chaves, encerrar finais, revelar MVP). `npm test` e build verdes. Commit.**

---

### Task 6: Dados reais, publicação e passo a passo

**Files:**
- Create: `scripts/seed-from-xlsx.py`, `README.md`, `.env.example`
- Gera (fora do git): `supabase/seed.local.sql`, `.env.production.local`

**Interfaces:**
- Consumes: `supabase/schema.sql` (Task 2), `npm run build`/`deploy` (Task 1).

- [ ] **Step 1: `scripts/seed-from-xlsx.py <xlsx> <saida.sql>`.** Só biblioteca padrão (`zipfile` + `xml`). Lê a aba de inscritos, pega as colunas Nome e Gênero, ignora linhas sem nome e os rótulos de resumo, e gera `insert into players (name, gender)`. Não lê a coluna Nível. Rodar com `python3 -I` sobre `/Users/guilhermetenari/Downloads/Inscritos_Crias_do_Box.xlsx` e imprimir a contagem por gênero para o Guilherme conferir.

- [ ] **Step 2: `README.md` em PT-BR**, curto: criar o projeto Supabase, colar `schema.sql`, colar `seed.local.sql`, definir o PIN de organizador, preencher `.env.production.local`, `npm run build && npm run deploy`, e o roteiro do dia (montar times, gerar jogos, lançar placar, gerar chaves, revelar MVP).

- [ ] **Step 3 (precisa do Guilherme): banco real.** Ele cria o projeto, roda os dois SQLs e passa a URL e a chave pública. Conferir com uma chamada real a `get_state()` que os jogadores vieram.

- [ ] **Step 4 (confirmar com o Guilherme antes): publicar.** Criar o repositório público `crias-torneio` no GitHub dele e ativar o Pages exige confirmação explícita, porque fica visível para qualquer um. Depois: `npm run build`, `npm run deploy`, abrir a URL pública no celular.

- [ ] **Step 5: Fumaça no ar.** Na URL pública, com o banco real: registrar um jogador de teste criado pelo Organizar, votar num jogo de teste, conferir Meus votos; depois apagar os dados de teste (`admin_reset_group` e remover o jogador de teste pelo SQL Editor). Commit do que mudou.
