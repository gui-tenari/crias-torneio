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
