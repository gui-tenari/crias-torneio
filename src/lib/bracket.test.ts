import { describe, expect, it } from "vitest";
import { bracketIsStale, groupFinished, seedBracket } from "./bracket";
import type { StandingsRow } from "./standings";
import type { Match, Phase, Stage, Status } from "../types";

const rows = (order: string[]): StandingsRow[] =>
  order.map((teamId, i) => ({
    position: i + 1, teamId, name: teamId, played: 7, wins: 7 - i, losses: i,
    pointsFor: 0, pointsAgainst: 0, pointDiff: 0,
  }));

const ORDER = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"];

const groupMatch = (n: number, status: Status = "encerrado"): Match => ({
  id: `g${n}`, phase: "grupo", stage: "grupo", seq: n,
  team_a: "t1", team_b: "t2", score_a: 25, score_b: 20, status,
});

const semi = (phase: Phase, stage: Stage, a: string, b: string): Match => ({
  id: `${phase}-${stage}`, phase, stage, seq: 29,
  team_a: a, team_b: b, score_a: null, score_b: null, status: "agendado",
});

describe("seedBracket", () => {
  it("ouro = posições 1-4 e prata = posições 5-8, na ordem", () => {
    expect(seedBracket(rows(ORDER))).toEqual({
      ouro: ["t1", "t2", "t3", "t4"],
      prata: ["t5", "t6", "t7", "t8"],
    });
  });
});

describe("groupFinished", () => {
  it("falso com 27 encerrados, verdadeiro com 28", () => {
    const all = Array.from({ length: 28 }, (_, i) => groupMatch(i + 1));
    expect(groupFinished(all.slice(0, 27))).toBe(false);
    expect(groupFinished(all)).toBe(true);
  });

  it("falso com 28 jogos e um deles não encerrado", () => {
    const all = Array.from({ length: 28 }, (_, i) => groupMatch(i + 1, i === 5 ? "ao_vivo" : "encerrado"));
    expect(groupFinished(all)).toBe(false);
  });

  it("jogos de ouro/prata não entram na contagem", () => {
    const all = Array.from({ length: 27 }, (_, i) => groupMatch(i + 1));
    all.push(semi("ouro", "semi1", "t1", "t4"));
    expect(groupFinished(all)).toBe(false);
  });
});

describe("bracketIsStale", () => {
  const semis = [
    semi("ouro", "semi1", "t1", "t4"),
    semi("ouro", "semi2", "t2", "t3"),
    semi("prata", "semi1", "t5", "t8"),
    semi("prata", "semi2", "t6", "t7"),
  ];

  it("falso logo após gerar", () => {
    expect(bracketIsStale(rows(ORDER), semis)).toBe(false);
  });

  it("verdadeiro quando a correção de um placar troca o 4º com o 5º", () => {
    const swapped = rows(["t1", "t2", "t3", "t5", "t4", "t6", "t7", "t8"]);
    expect(bracketIsStale(swapped, semis)).toBe(true);
  });

  it("verdadeiro quando 1º e 3º trocam (mesmos times, confrontos errados)", () => {
    const swapped = rows(["t3", "t2", "t1", "t4", "t5", "t6", "t7", "t8"]);
    expect(bracketIsStale(swapped, semis)).toBe(true);
  });

  it("verdadeiro quando a ordem muda dentro do 5º ao 8º", () => {
    const swapped = rows(["t1", "t2", "t3", "t4", "t7", "t6", "t5", "t8"]);
    expect(bracketIsStale(swapped, semis)).toBe(true);
  });

  it("falso quando só a ordem dos times dentro do mesmo confronto muda", () => {
    const flipped = [
      semi("ouro", "semi1", "t4", "t1"),
      semi("ouro", "semi2", "t3", "t2"),
      semi("prata", "semi1", "t8", "t5"),
      semi("prata", "semi2", "t7", "t6"),
    ];
    expect(bracketIsStale(rows(ORDER), flipped)).toBe(false);
  });

  it("falso quando não há jogos de 2ª fase", () => {
    const swapped = rows(["t1", "t2", "t3", "t5", "t4", "t6", "t7", "t8"]);
    expect(bracketIsStale(swapped, [groupMatch(1)])).toBe(false);
  });
});
