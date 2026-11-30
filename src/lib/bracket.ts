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
  for (const phase of ["ouro", "prata"] as const) {
    const semis = matches.filter((m) => m.phase === phase && (m.stage === "semi1" || m.stage === "semi2"));
    if (semis.length === 0) continue;
    const inBracket = semis.flatMap((m) => [m.team_a, m.team_b]).filter((t): t is string => t != null);
    const expected = new Set(seeded[phase]);
    if (inBracket.length !== expected.size || inBracket.some((t) => !expected.has(t))) return true;
  }
  return false;
}
