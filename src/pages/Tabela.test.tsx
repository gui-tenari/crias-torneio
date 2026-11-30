// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { buildFixtureWorld, fixtureState } from "../api.fixture";
import { computeStandings } from "../lib/standings";
import { Tabela } from "./Tabela";

afterEach(cleanup);

const state = () => fixtureState(buildFixtureWorld());

describe("Tabela", () => {
  it("ordena as linhas conforme computeStandings", () => {
    const s = state();
    render(<Tabela state={s} crests={{}} offline={false} />);
    const expected = computeStandings(s.teams, s.matches).map((r) => r.name);
    const shown = screen.getAllByRole("rowheader").map((el) => el.textContent);
    expect(shown).toEqual(expected);
  });

  it("não mostra o MvpBoard com mvp_revealed falso", () => {
    render(<Tabela state={state()} crests={{}} offline={false} />);
    expect(screen.queryByText("MVP do torneio")).toBeNull();
  });

  it("mostra o MvpBoard quando revelado", () => {
    const s = state();
    const mvp = [{ player_id: s.players[0].id, votes: 3 }, { player_id: s.players[2].id, votes: 2 }];
    render(<Tabela state={{ ...s, mvp_revealed: true, mvp }} crests={{}} offline={false} />);
    expect(screen.getByText("MVP do torneio")).toBeTruthy();
    expect(screen.getByText(s.players[0].name)).toBeTruthy();
  });
});
