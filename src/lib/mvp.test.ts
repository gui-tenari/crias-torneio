import { describe, expect, it } from "vitest";
import { matchMvp } from "./mvp";
import type { Player, Tally } from "../types";

const player = (id: string, gender: "F" | "M"): Player => ({
  id, name: id, gender, team_id: null, registered: true,
});
const players = [player("f1", "F"), player("f2", "F"), player("m1", "M"), player("m2", "M")];
const tally = (player_id: string, votes: number, match_id = "x"): Tally => ({ match_id, player_id, votes });

describe("matchMvp", () => {
  it("devolve o líder de cada gênero", () => {
    const t = [tally("f1", 3), tally("f2", 1), tally("m1", 2), tally("m2", 5)];
    expect(matchMvp(t, players, "x")).toEqual({ F: ["f1"], M: ["m2"] });
  });

  it("empate devolve os dois", () => {
    const t = [tally("f1", 2), tally("f2", 2), tally("m1", 1)];
    const r = matchMvp(t, players, "x");
    expect([...r.F].sort()).toEqual(["f1", "f2"]);
    expect(r.M).toEqual(["m1"]);
  });

  it("jogo sem votos devolve listas vazias", () => {
    expect(matchMvp([], players, "x")).toEqual({ F: [], M: [] });
    expect(matchMvp([tally("f1", 4, "outro")], players, "x")).toEqual({ F: [], M: [] });
  });
});
