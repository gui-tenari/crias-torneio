import { describe, expect, it } from "vitest";
import { bracketIsStale, groupFinished, seedBracket } from "./bracket";
import type { GroupStandings, StandingsRow } from "./standings";
import type { Match, Phase, Stage, Status } from "../types";

const rows = (order: string[]): StandingsRow[] =>
  order.map((teamId, i) => ({
    position: i + 1, teamId, name: teamId, played: 3, wins: 3 - i, losses: i,
    pointsFor: 0, pointsAgainst: 0, pointDiff: 0,
  }));
const groups = (a: string[], b: string[]): GroupStandings => ({ A: rows(a), B: rows(b) });

const A = ["a1", "a2", "a3", "a4"];
const B = ["b1", "b2", "b3", "b4"];

const groupMatch = (n: number, status: Status = "encerrado"): Match => ({
  id: `g${n}`, phase: "grupo", stage: "grupo", seq: n,
  team_a: "a1", team_b: "a2", score_a: 25, score_b: 20, status,
});

const semi = (phase: Phase, stage: Stage, a: string, b: string): Match => ({
  id: `${phase}-${stage}`, phase, stage, seq: 13,
  team_a: a, team_b: b, score_a: null, score_b: null, status: "agendado",
});

describe("seedBracket", () => {
  it("ouro = 1º e 2º de cada grupo, prata = 3º e 4º, na ordem que cruza os grupos nas semis", () => {
    expect(seedBracket(groups(A, B))).toEqual({
      ouro: ["a1", "b1", "a2", "b2"],
      prata: ["a3", "b3", "a4", "b4"],
    });
  });

  it("devolve listas vazias enquanto um grupo não tem os 4 times", () => {
    expect(seedBracket(groups(A, []))).toEqual({ ouro: [], prata: [] });
  });
});

describe("groupFinished", () => {
  it("falso com 11 encerrados, verdadeiro com 12", () => {
    const all = Array.from({ length: 12 }, (_, i) => groupMatch(i + 1));
    expect(groupFinished(all.slice(0, 11))).toBe(false);
    expect(groupFinished(all)).toBe(true);
  });

  it("falso com 12 jogos e um deles não encerrado", () => {
    const all = Array.from({ length: 12 }, (_, i) => groupMatch(i + 1, i === 5 ? "ao_vivo" : "encerrado"));
    expect(groupFinished(all)).toBe(false);
  });

  it("jogos de ouro/prata não entram na contagem", () => {
    const all = Array.from({ length: 11 }, (_, i) => groupMatch(i + 1));
    all.push(semi("ouro", "semi1", "a1", "b2"));
    expect(groupFinished(all)).toBe(false);
  });
});

describe("bracketIsStale", () => {
  // semi 1 = 1º do A x 2º do B; semi 2 = 1º do B x 2º do A (na prata, 3º e 4º).
  const semis = [
    semi("ouro", "semi1", "a1", "b2"),
    semi("ouro", "semi2", "b1", "a2"),
    semi("prata", "semi1", "a3", "b4"),
    semi("prata", "semi2", "b3", "a4"),
  ];

  it("falso logo após gerar", () => {
    expect(bracketIsStale(groups(A, B), semis)).toBe(false);
  });

  it("verdadeiro quando a correção de um placar troca o 2º com o 3º de um grupo", () => {
    expect(bracketIsStale(groups(["a1", "a3", "a2", "a4"], B), semis)).toBe(true);
  });

  it("verdadeiro quando 1º e 2º do grupo trocam (mesmos times, confrontos errados)", () => {
    expect(bracketIsStale(groups(["a2", "a1", "a3", "a4"], B), semis)).toBe(true);
  });

  it("verdadeiro quando a ordem muda entre o 3º e o 4º", () => {
    expect(bracketIsStale(groups(A, ["b1", "b2", "b4", "b3"]), semis)).toBe(true);
  });

  it("falso quando só a ordem dos times dentro do mesmo confronto muda", () => {
    const flipped = [
      semi("ouro", "semi1", "b2", "a1"),
      semi("ouro", "semi2", "a2", "b1"),
      semi("prata", "semi1", "b4", "a3"),
      semi("prata", "semi2", "a4", "b3"),
    ];
    expect(bracketIsStale(groups(A, B), flipped)).toBe(false);
  });

  it("falso quando não há jogos de 2ª fase", () => {
    expect(bracketIsStale(groups(["a1", "a3", "a2", "a4"], B), [groupMatch(1)])).toBe(false);
  });
});
