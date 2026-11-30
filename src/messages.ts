const MESSAGES: Record<string, string> = {
  network: "Sem conexão. Tente de novo.",
  server_error: "O servidor recusou o pedido. Avise a organização.",
  invalid_pin: "O PIN precisa ter exatamente 4 números.",
  already_registered: "Este jogador já tem PIN. Use o login.",
  not_found: "Jogador não encontrado.",
  not_registered: "Este jogador ainda não criou um PIN.",
  wrong_pin: "PIN incorreto.",
  locked: "Muitas tentativas erradas. Espere 10 minutos e tente de novo.",
  match_not_finished: "Só dá para votar depois que o jogo termina.",
  already_voted: "Você já votou neste jogo.",
  invalid_choice: "Essa escolha não vale para este jogo.",
  self_vote: "Você não pode votar em si mesmo.",
  choice_required: "Escolha uma jogadora e um jogador.",
  not_your_team: "Você só pode trocar o brasão do seu time.",
  crest_too_large: "A imagem do brasão é grande demais.",
  invalid_input: "Dados inválidos. Confira e tente de novo.",
  wrong_admin_pin: "PIN de organizador incorreto.",
  too_many_teams: "O torneio já tem 8 times.",
  name_required: "Digite um nome.",
  team_has_matches: "Esse time já tem jogos. Apague os jogos da 1ª fase antes.",
  need_8_teams: "São necessários exatamente 8 times.",
  group_exists: "Os jogos da 1ª fase já foram gerados.",
  group_started: "Já há jogo em andamento ou encerrado na 1ª fase.",
  tie_not_allowed: "Não pode haver empate.",
  score_required: "Informe os dois placares.",
  teams_missing: "Este jogo ainda não tem os dois times definidos.",
  cannot_move: "Só dá para trocar a ordem de jogos agendados da mesma fase.",
  group_not_finished: "A 1ª fase ainda não terminou.",
  bracket_exists: "As chaves já foram geradas.",
  bracket_started: "Já há jogo encerrado na 2ª fase.",
};

// Mesmo código com sentido diferente conforme a operação (admin_reset_group também devolve bracket_exists).
const SCOPED: Record<string, Record<string, string>> = {
  reset_group: { bracket_exists: "Apague as chaves antes de apagar os jogos da 1ª fase." },
};

export function messageFor(code: string, scope?: string): string {
  return (scope && SCOPED[scope]?.[code]) ?? MESSAGES[code] ?? "Algo deu errado. Tente de novo.";
}
