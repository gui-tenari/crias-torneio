import { describe, expect, it } from "vitest";
import { computeStandings } from "./standings";
import type { Match, Phase, Status, Team } from "../types";

const team = (id: string, name = id.toUpperCase()): Team => ({ id, name, crest_v: 0 });

let seq = 0;
const game = (
  a: string,
  b: string,
  sa: number,
  sb: number,
  over: Partial<{ phase: Phase; status: Status }> = {},
): Match => ({
  id: `m${++seq}`,
  phase: over.phase ?? "grupo",
  stage: "grupo",
  seq,
  team_a: a,
  team_b: b,
  score_a: sa,
  score_b: sb,
  status: over.status ?? "encerrado",
});

describe("computeStandings", () => {
  it("ignora jogos agendados, ao vivo e de ouro/prata", () => {
    const teams = [team("a"), team("b")];
    const rows = computeStandings(teams, [
      game("a", "b", 25, 10, { status: "agendado" }),
      game("a", "b", 25, 10, { status: "ao_vivo" }),
      game("a", "b", 25, 10, { phase: "ouro" }),
      game("a", "b", 25, 10, { phase: "prata" }),
    ]);
    expect(rows.every((r) => r.played === 0 && r.wins === 0 && r.pointsFor === 0)).toBe(true);
  });

  it("conta vitórias, derrotas e pontos de um jogo encerrado", () => {
    const rows = computeStandings([team("a"), team("b")], [game("a", "b", 25, 20)]);
    expect(rows[0]).toMatchObject({
      teamId: "a", position: 1, played: 1, wins: 1, losses: 0, pointsFor: 25, pointsAgainst: 20, pointDiff: 5,
    });
    expect(rows[1]).toMatchObject({
      teamId: "b", position: 2, played: 1, wins: 0, losses: 1, pointsFor: 20, pointsAgainst: 25, pointDiff: -5,
    });
  });

  it("vence o time com mais pontos mesmo quando está do lado B", () => {
    const rows = computeStandings([team("a"), team("b")], [game("a", "b", 10, 25)]);
    expect(rows[0].teamId).toBe("b");
  });

  it("ordena por vitórias, depois saldo, depois pontos feitos", () => {
    const teams = [team("a"), team("b"), team("c"), team("d"), team("e")];
    const rows = computeStandings(teams, [
      game("a", "e", 25, 24), // a: 1 vitória, saldo +1
      game("b", "e", 25, 10), // b: 1 vitória, saldo +15
      game("c", "e", 40, 25), // c: 1 vitória, saldo +15, mais pontos feitos
    ]);
    expect(rows.slice(0, 3).map((r) => r.teamId)).toEqual(["c", "b", "a"]);
    expect(rows[3].teamId).toBe("d"); // 0 vitórias, saldo 0 fica acima de e (saldo negativo)
    expect(rows[4].teamId).toBe("e");
  });

  it("empate exato nos três critérios: quem venceu o confronto direto fica na frente", () => {
    const teams = [team("a", "Alfa"), team("b", "Beta"), team("x"), team("y")];
    const rows = computeStandings(teams, [
      game("a", "b", 20, 25), // b vence o direto: b +5, a -5
      game("a", "x", 25, 20), // a +5
      game("b", "y", 20, 25), // b -5
    ]);
    const a = rows.find((r) => r.teamId === "a")!;
    const b = rows.find((r) => r.teamId === "b")!;
    expect([a.wins, a.pointDiff, a.pointsFor]).toEqual([b.wins, b.pointDiff, b.pointsFor]);
    expect(b.position).toBeLessThan(a.position);
  });

  it("ciclo de três times empatados: ordem por nome, independente da ordem de entrada", () => {
    const games = [
      game("a", "b", 25, 20), // a vence b
      game("b", "c", 25, 20), // b vence c
      game("c", "a", 25, 20), // c vence a
    ];
    const names = { a: "Carla", b: "Ana", c: "Bia" };
    const mk = (ids: string[]) => ids.map((id) => team(id, names[id as keyof typeof names]));
    const expected = ["Ana", "Bia", "Carla"];
    expect(computeStandings(mk(["a", "b", "c"]), games).map((r) => r.name)).toEqual(expected);
    expect(computeStandings(mk(["c", "b", "a"]), games).map((r) => r.name)).toEqual(expected);
  });

  it("jogo encerrado com placar igual conta como disputado, sem vitória nem derrota", () => {
    const rows = computeStandings([team("a"), team("b")], [game("a", "b", 20, 20)]);
    for (const r of rows) {
      expect([r.played, r.wins, r.losses, r.pointsFor, r.pointsAgainst]).toEqual([1, 0, 0, 20, 20]);
    }
  });

  it("empate total sem confronto encerrado: ordena por nome em pt-BR", () => {
    const teams = [team("1", "Zeca"), team("2", "Ágata"), team("3", "Bia")];
    const rows = computeStandings(teams, []);
    expect(rows.map((r) => r.name)).toEqual(["Ágata", "Bia", "Zeca"]);
  });

  it("empate total com confronto só agendado também cai no nome", () => {
    const teams = [team("a", "Zeca"), team("b", "Bia")];
    const rows = computeStandings(teams, [game("a", "b", 0, 0, { status: "agendado" })]);
    expect(rows.map((r) => r.name)).toEqual(["Bia", "Zeca"]);
  });

  it("8 times sem jogos: 8 linhas zeradas, posições 1 a 8", () => {
    const teams = "abcdefgh".split("").map((id) => team(id));
    const rows = computeStandings(teams, []);
    expect(rows).toHaveLength(8);
    expect(rows.map((r) => r.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const r of rows) {
      expect([r.played, r.wins, r.losses, r.pointsFor, r.pointsAgainst, r.pointDiff]).toEqual([0, 0, 0, 0, 0, 0]);
    }
  });
});

describe("groupStandings", () => {
  it("classifica cada grupo só com os próprios times e jogos", async () => {
    const { groupStandings } = await import("./standings");
    const teams = [
      { id: "a1", name: "A1", crest_v: 0, grp: "A" as const }, { id: "a2", name: "A2", crest_v: 0, grp: "A" as const },
      { id: "b1", name: "B1", crest_v: 0, grp: "B" as const }, { id: "b2", name: "B2", crest_v: 0, grp: "B" as const },
      { id: "x", name: "Sem grupo", crest_v: 0, grp: null },
    ];
    const mk = (id: string, a: string, b: string, sa: number, sb: number) => ({
      id, phase: "grupo" as const, stage: "grupo" as const, seq: 1, team_a: a, team_b: b, score_a: sa, score_b: sb, status: "encerrado" as const,
    });
    const g = groupStandings(teams, [mk("m1", "a1", "a2", 10, 21), mk("m2", "b1", "b2", 21, 5)]);
    expect(g.A.map((r) => [r.position, r.teamId, r.wins])).toEqual([[1, "a2", 1], [2, "a1", 0]]);
    expect(g.B.map((r) => [r.position, r.teamId, r.wins])).toEqual([[1, "b1", 1], [2, "b2", 0]]);
  });
});
