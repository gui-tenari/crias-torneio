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

const set = (state: State | null, offline: boolean, serverError = false) => {
  tournament.value = { state, crests: {}, offline, serverError, refresh: async () => {} };
};

describe("App", () => {
  it("em #/votos, rede que volta (nova busca do estado) refaz my_votes uma vez", async () => {
    const state = fixtureState(buildFixtureWorld());
    set(state, true);
    localStorage.setItem("crias.session", JSON.stringify({ playerId: state.players[0].id, pin: "1234" }));
    window.location.hash = "#/votos";
    myVotes.mockRejectedValueOnce(new ApiError("network"));
    myVotes.mockResolvedValue([]);
    const { rerender } = render(<App />);
    expect(await screen.findByText("Sem conexão. Tente de novo.")).toBeTruthy();
    expect(myVotes).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Sem conexão, mostrando os últimos dados")).toBeTruthy();

    set({ ...state }, false);
    rerender(<App />);
    expect(await screen.findByRole("region", { name: "Faltam votar" })).toBeTruthy();
    expect(myVotes).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Sem conexão. Tente de novo.")).toBeNull();
  });

  it("em #/organizar offline mostra o aviso de conexão", () => {
    set(fixtureState(buildFixtureWorld()), true);
    window.location.hash = "#/organizar";
    render(<App />);
    expect(screen.getByText("Sem conexão, mostrando os últimos dados")).toBeTruthy();
  });

  it("primeira busca falhou: mostra aviso de conexão em vez de Carregando", () => {
    set(null, true);
    render(<App />);
    expect(screen.getByText("Sem conexão. Tentando de novo…")).toBeTruthy();
    expect(screen.queryByText("Carregando…")).toBeNull();
  });

  it("primeira busca recusada pelo servidor: diz que o app não está configurado", () => {
    set(null, true, true);
    render(<App />);
    expect(screen.getByText("O app ainda não está configurado. Avise a organização.")).toBeTruthy();
    expect(screen.queryByText("Sem conexão. Tentando de novo…")).toBeNull();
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
