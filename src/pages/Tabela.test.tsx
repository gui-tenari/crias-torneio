// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { buildFixtureWorld, fixtureState } from "../api.fixture";
import { groupStandings } from "../lib/standings";
import { Tabela } from "./Tabela";

afterEach(cleanup);

const state = () => fixtureState(buildFixtureWorld());

describe("Tabela", () => {
  it("mostra um quadro por grupo, na ordem de groupStandings", () => {
    const s = state();
    render(<Tabela state={s} crests={{}} offline={false} />);
    const g = groupStandings(s.teams, s.matches);
    const expected = [...g.A, ...g.B].map((r) => r.name);
    const shown = screen.getAllByRole("rowheader").map((el) => el.textContent);
    expect(shown).toEqual(expected);
    expect(screen.getByRole("heading", { name: "Grupo A" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Grupo B" })).toBeTruthy();
    expect(screen.getAllByText("Vão para a Ouro · 1º e 2º")).toHaveLength(2);
    expect(screen.getAllByText("Vão para a Prata · 3º e 4º")).toHaveLength(2);
  });

  it("antes do sorteio mostra os 8 times num quadro só, com o aviso", () => {
    const s = state();
    render(<Tabela state={{ ...s, matches: [], teams: s.teams.map((t) => ({ ...t, grp: null })) }} crests={{}} offline={false} />);
    expect(screen.getByText("Os grupos ainda não foram sorteados")).toBeTruthy();
    expect(screen.getAllByRole("rowheader")).toHaveLength(8);
    expect(screen.queryByRole("heading", { name: "Grupo A" })).toBeNull();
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
