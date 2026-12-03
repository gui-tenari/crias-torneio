import type { Grp, Match, Team } from "../types";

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

  list.sort(
    (x, y) =>
      y.wins - x.wins ||
      y.pointDiff - x.pointDiff ||
      y.pointsFor - x.pointsFor ||
      x.name.localeCompare(y.name, "pt-BR"),
  );

  // Confronto direto só decide quando exatamente dois times empatam nos três critérios:
  // com três ou mais ele pode formar ciclo (não transitivo), então vale a ordem por nome.
  const tied = (x: StandingsRow, y: StandingsRow) =>
    x.wins === y.wins && x.pointDiff === y.pointDiff && x.pointsFor === y.pointsFor;
  for (let i = 0; i < list.length; ) {
    let end = i + 1;
    while (end < list.length && tied(list[i], list[end])) end++;
    if (end - i === 2) {
      const [x, y] = [list[i], list[i + 1]];
      const xWins = finished.filter((g) => g.winner === x.teamId && g.loser === y.teamId).length;
      const yWins = finished.filter((g) => g.winner === y.teamId && g.loser === x.teamId).length;
      if (yWins > xWins) [list[i], list[i + 1]] = [y, x];
    }
    i = end;
  }
  list.forEach((r, i) => {
    r.position = i + 1;
  });
  return list;
}

export type GroupStandings = Record<Grp, StandingsRow[]>;

// Os jogos da 1ª fase são sempre dentro do grupo, então basta filtrar os times.
export function groupStandings(teams: Team[], matches: Match[]): GroupStandings {
  const of = (g: Grp) => computeStandings(teams.filter((t) => t.grp === g), matches);
  return { A: of("A"), B: of("B") };
}
