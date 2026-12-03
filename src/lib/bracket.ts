import type { Match } from "../types";
import type { GroupStandings } from "./standings";

export const GROUP_MATCHES = 12;

// Ouro: 1º e 2º de cada grupo; Prata: 3º e 4º. A ordem [A, B, A, B] faz as semis cruzarem
// os grupos: semi 1 = 1º do A x 2º do B, semi 2 = 1º do B x 2º do A (e o mesmo na Prata com 3º e 4º).
export function seedBracket(g: GroupStandings): { ouro: string[]; prata: string[] } {
  const id = (rows: GroupStandings["A"], pos: number) => rows[pos - 1]?.teamId;
  const pick = (first: number) => [id(g.A, first), id(g.B, first), id(g.A, first + 1), id(g.B, first + 1)];
  const clean = (ids: (string | undefined)[]) => (ids.every(Boolean) ? (ids as string[]) : []);
  return { ouro: clean(pick(1)), prata: clean(pick(3)) };
}

export function groupFinished(matches: Match[]): boolean {
  const group = matches.filter((m) => m.phase === "grupo");
  return group.length === GROUP_MATCHES && group.every((m) => m.status === "encerrado");
}

export function bracketIsStale(g: GroupStandings, matches: Match[]): boolean {
  const seeded = seedBracket(g);
  const pairKey = (a: string | null, b: string | null) => [a, b].sort().join("|");
  for (const phase of ["ouro", "prata"] as const) {
    const semi1 = matches.find((m) => m.phase === phase && m.stage === "semi1");
    const semi2 = matches.find((m) => m.phase === phase && m.stage === "semi2");
    if (!semi1 && !semi2) continue;
    const s = seeded[phase];
    if (s.length !== 4) return true;
    if (!semi1 || pairKey(semi1.team_a, semi1.team_b) !== pairKey(s[0], s[3])) return true;
    if (!semi2 || pairKey(semi2.team_a, semi2.team_b) !== pairKey(s[1], s[2])) return true;
  }
  return false;
}
