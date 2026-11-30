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

O PIN de organizador é o que você definiu no passo 4 de "Colocar no ar".

1. No rodapé de qualquer tela, toque em Organizar (o endereço direto termina em `#/organizar`) e entre com o PIN de organizador.
2. Na seção Times, toque em Criar time até ter 8 times. Em cada time, escolha o jogador em Adicionar jogador e toque em Adicionar.
3. Na seção Jogos, toque em Gerar jogos da 1ª fase.
4. Ainda em Jogos, em cada partida: toque em Começar (os campos de placar só aparecem depois disso), digite o placar e toque em Encerrar.
5. Quando os 28 jogos da 1ª fase estiverem encerrados, abra a seção Chaves e toque em Gerar chaves.
6. Volte a Jogos e encerre as semifinais, o 3º lugar e a final.
7. Na seção MVP, confira o ranking e toque em Revelar para todos.

## Se der problema

| Situação | O que fazer |
|---|---|
| Alguém esqueceu o PIN | Organizar > Jogadores > Zerar PIN, ao lado do nome da pessoa |
| Jogador duplicado ou cadastrado errado (não existe apagar jogador) | Em Organizar > Times, toque em tirar ao lado do nome para deixar a pessoa sem time. Quem está sem time não aparece como opção em nenhuma votação de jogo. Votos que ela já recebeu continuam contando |
| Placar errado | Em Jogos, toque em Corrigir placar no jogo |
| Aparece o aviso de que a classificação mudou depois das chaves (um placar da 1ª fase foi corrigido depois de gerar as chaves) | Em Chaves, toque em Refazer chaves. Só funciona antes de qualquer jogo da 2ª fase terminar |

## Desenvolvimento

- `npm run dev` abre o app com dados de exemplo quando não há variáveis de ambiente.
- `npm test` roda os testes.
- Para gerar a lista de jogadores a partir da planilha: `python3 -I scripts/seed-from-xlsx.py <planilha.xlsx> supabase/seed.local.sql`.
