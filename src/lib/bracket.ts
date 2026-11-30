import type { Match } from "../types";
import type { StandingsRow } from "./standings";

export function seedBracket(rows: StandingsRow[]): { ouro: string[]; prata: string[] } {
  const ids = [...rows].sort((a, b) => a.position - b.position).map((r) => r.teamId);
  return { ouro: ids.slice(0, 4), prata: ids.slice(4, 8) };
}

export function groupFinished(matches: Match[]): boolean {
  const group = matches.filter((m) => m.phase === "grupo");
  return group.length === 28 && group.every((m) => m.status === "encerrado");
}

export function bracketIsStale(rows: StandingsRow[], matches: Match[]): boolean {
  const seeded = seedBracket(rows);
  const pairKey = (a: string | null, b: string | null) => [a, b].sort().join("|");
  for (const phase of ["ouro", "prata"] as const) {
    const semi1 = matches.find((m) => m.phase === phase && m.stage === "semi1");
    const semi2 = matches.find((m) => m.phase === phase && m.stage === "semi2");
    if (!semi1 && !semi2) continue;
    const s = seeded[phase];
    // Semis seguem o seed: 1º x 4º e 2º x 3º dentro de cada fase.
    if (!semi1 || pairKey(semi1.team_a, semi1.team_b) !== pairKey(s[0], s[3])) return true;
    if (!semi2 || pairKey(semi2.team_a, semi2.team_b) !== pairKey(s[1], s[2])) return true;
  }
  return false;
}
