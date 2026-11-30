# Crias Torneio

App do torneio de vôlei da Crias do Box: tabela, jogos, times e votação de MVP, pelo celular.
O organizador monta os times, lança os placares e revela o MVP na aba Organizar.

## Colocar no ar

1. Crie um projeto no [Supabase](https://supabase.com).
2. No projeto, abra o SQL Editor, cole todo o conteúdo de `supabase/schema.sql` e clique em Run. Pode rodar de novo sem risco.
3. Cole o conteúdo de `supabase/seed.local.sql` (lista de jogadores, gerada fora do git) e clique em Run. Rodar duas vezes não duplica ninguém.
4. Defina o PIN de organizador (mínimo 8 caracteres) rodando no SQL Editor, trocando `SEU_PIN`:

   ```sql
   update settings set admin_hash = encode(sha256(convert_to('admin:' || 'SEU_PIN', 'utf8')), 'hex');
   ```

5. Copie `.env.example` para `.env.production.local` e preencha a URL e a chave pública (Project Settings > API).
6. No terminal, na pasta do projeto:

   ```
   npm install
   npm run build
   npm run deploy
   ```

## No dia do torneio

1. Abra a aba Organizar e entre com o PIN de organizador.
2. Crie os 8 times e distribua os jogadores.
3. Gere os jogos da 1ª fase.
4. Em cada jogo: Começar, lance o placar e Encerrar.
5. Quando os 28 jogos da 1ª fase estiverem encerrados, gere as chaves.
6. Encerre as semifinais, o 3º lugar e a final.
7. Revele o MVP do torneio.

## Se der problema

| Situação | O que fazer |
|---|---|
| Alguém esqueceu o PIN | Organizar > Jogadores > Zerar PIN |
| Placar errado | Corrigir placar no jogo |
| A classificação mudou depois de gerar as chaves | Refazer chaves (só funciona antes de qualquer jogo do mata-mata terminar) |

## Desenvolvimento

- `npm run dev` abre o app com dados de exemplo quando não há variáveis de ambiente.
- `npm test` roda os testes.
