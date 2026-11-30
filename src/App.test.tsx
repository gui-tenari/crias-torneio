// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildFixtureWorld, fixtureState } from "./api.fixture";
import type { State } from "./types";

vi.mock("./api", () => ({ api: { myVotes: vi.fn() } }));
const tournament = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("./useTournament", () => ({ useTournament: () => tournament.value }));
import { api } from "./api";
import { ApiError } from "./apiTypes";
import App from "./App";

const myVotes = vi.mocked(api.myVotes);

beforeEach(() => {
  localStorage.clear();
  myVotes.mockReset();
});
afterEach(() => {
  cleanup();
  window.location.hash = "";
});

const set = (state: State | null, offline: boolean) => {
  tournament.value = { state, crests: {}, offline, refresh: async () => {} };
};

describe("App", () => {
  it("primeira busca falhou: mostra aviso de conexão em vez de Carregando", () => {
    set(null, true);
    render(<App />);
    expect(screen.getByText("Sem conexão. Tentando de novo…")).toBeTruthy();
    expect(screen.queryByText("Carregando…")).toBeNull();
  });

  it("em #/votos, PIN guardado recusado chama myVotes uma vez, limpa a sessão e mostra o login", async () => {
    const state = fixtureState(buildFixtureWorld());
    set(state, false);
    localStorage.setItem("crias.session", JSON.stringify({ playerId: state.players[0].id, pin: "1234" }));
    window.location.hash = "#/votos";
    myVotes.mockRejectedValue(new ApiError("wrong_pin"));
    render(<App />);
    expect(await screen.findByLabelText("Buscar seu nome")).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem("crias.session")).toBeNull());
    expect(myVotes).toHaveBeenCalledTimes(1);
  });
});
