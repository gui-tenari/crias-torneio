import type { Player, Tally } from "../types";

export function matchMvp(tallies: Tally[], players: Player[], matchId: string): { F: string[]; M: string[] } {
  const gender = new Map(players.map((p) => [p.id, p.gender]));
  const result: { F: string[]; M: string[] } = { F: [], M: [] };
  for (const g of ["F", "M"] as const) {
    const votes = tallies.filter((t) => t.match_id === matchId && gender.get(t.player_id) === g && t.votes > 0);
    const top = Math.max(0, ...votes.map((t) => t.votes));
    result[g] = votes.filter((t) => t.votes === top).map((t) => t.player_id);
  }
  return result;
}
