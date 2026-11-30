import type { Match, Team } from "../types";

export type StandingsRow = {
  position: number;
  teamId: string;
  name: string;
  played: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
};

export function computeStandings(teams: Team[], matches: Match[]): StandingsRow[] {
  const rows = new Map<string, StandingsRow>();
  for (const t of teams) {
    rows.set(t.id, {
      position: 0, teamId: t.id, name: t.name,
      played: 0, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0, pointDiff: 0,
    });
  }

  const finished: { winner: string; loser: string }[] = [];
  for (const m of matches) {
    if (m.phase !== "grupo" || m.status !== "encerrado") continue;
    if (m.team_a == null || m.team_b == null || m.score_a == null || m.score_b == null) continue;
    const rowA = rows.get(m.team_a);
    const rowB = rows.get(m.team_b);
    if (!rowA || !rowB) continue;

    rowA.played++;
    rowB.played++;
    rowA.pointsFor += m.score_a;
    rowA.pointsAgainst += m.score_b;
    rowB.pointsFor += m.score_b;
    rowB.pointsAgainst += m.score_a;

    if (m.score_a === m.score_b) continue;
    const aWon = m.score_a > m.score_b;
    (aWon ? rowA : rowB).wins++;
    (aWon ? rowB : rowA).losses++;
    finished.push(aWon ? { winner: m.team_a, loser: m.team_b } : { winner: m.team_b, loser: m.team_a });
  }

  const list = [...rows.values()];
  for (const r of list) r.pointDiff = r.pointsFor - r.pointsAgainst;

  // Confronto direto só vale entre dois times; empate triplo cai no nome.
  const headToHead = (x: string, y: string) =>
    finished.filter((g) => g.winner === y && g.loser === x).length -
    finished.filter((g) => g.winner === x && g.loser === y).length;

  list.sort(
    (x, y) =>
      y.wins - x.wins ||
      y.pointDiff - x.pointDiff ||
      y.pointsFor - x.pointsFor ||
      headToHead(x.teamId, y.teamId) ||
      x.name.localeCompare(y.name, "pt-BR"),
  );
  list.forEach((r, i) => {
    r.position = i + 1;
  });
  return list;
}
