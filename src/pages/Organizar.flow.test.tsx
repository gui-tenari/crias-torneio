// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Backend de verdade (fixture em memória): a correção de placar passa pela UI, pela API e pelo recarregamento.
vi.mock("../api", async () => {
  const { createFixtureApi } = await import("../api.fixture");
  return { api: createFixtureApi() };
});
import { api } from "../api";
import { bracketIsStale, seedBracket } from "../lib/bracket";
import { groupStandings } from "../lib/standings";
import type { State } from "../types";
import { Organizar } from "./Organizar";

const PIN = "organiza9999";
afterEach(cleanup);

function Harness() {
  const [state, setState] = useState<State | null>(null);
  const refresh = useCallback(async () => setState(await api.getState()), []);
  useEffect(() => void refresh(), [refresh]);
  return state ? <Organizar state={state} crests={{}} refresh={refresh} /> : null;
}

describe("Organizar com a fixture", () => {
  it("corrigir um placar da 1ª fase depois das chaves mostra o aviso de classificação", async () => {
    sessionStorage.setItem("crias.admin", PIN);
    let state = await api.getState();
    for (const m of state.matches.filter((x) => x.status !== "encerrado")) {
      await api.adminSetMatch(PIN, m.id, "encerrado", 21, 8 + ((m.seq * 5) % 12));
    }
    state = await api.getState();
    const seeds = seedBracket(groupStandings(state.teams, state.matches));
    await api.adminGenerateBracket(PIN, seeds.ouro, seeds.prata);
    state = await api.getState();
    expect(bracketIsStale(groupStandings(state.teams, state.matches), state.matches)).toBe(false);

    // Procura uma correção que troque o 2º com o 3º colocado do Grupo A (um sai da Ouro, o outro entra).
    const rows = groupStandings(state.teams, state.matches).A;
    const border = new Set([rows[1].teamId, rows[2].teamId]);
    let fix: { id: string; seq: number; a: number; b: number } | null = null;
    for (const m of state.matches.filter((x) => x.phase === "grupo" && (border.has(x.team_a!) || border.has(x.team_b!)))) {
      for (const [a, b] of [[21, 0], [0, 21]]) {
        const next = state.matches.map((x) => (x.id === m.id ? { ...x, score_a: a, score_b: b } : x));
        if (!fix && bracketIsStale(groupStandings(state.teams, next), state.matches)) fix = { id: m.id, seq: m.seq, a, b };
      }
    }
    expect(fix).not.toBeNull();

    const user = userEvent.setup();
    render(<Harness />);
    await screen.findByRole("tab", { name: "Jogos" });
    expect(screen.queryByText(/Veja a aba/)).toBeNull();

    const card = screen.getByText(`Jogo ${fix!.seq}`).closest("article")!;
    await user.click(within(card as HTMLElement).getByRole("button", { name: /^Corrigir placar/ }));
    const m = state.matches.find((x) => x.id === fix!.id)!;
    const nameA = state.teams.find((t) => t.id === m.team_a)!.name;
    const nameB = state.teams.find((t) => t.id === m.team_b)!.name;
    const a = within(card as HTMLElement).getByLabelText(`Placar de ${nameA}`);
    const b = within(card as HTMLElement).getByLabelText(`Placar de ${nameB}`);
    await user.clear(a);
    await user.type(a, String(fix!.a));
    await user.clear(b);
    await user.type(b, String(fix!.b));
    await user.click(within(card as HTMLElement).getByRole("button", { name: "Salvar correção" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sim, corrigir" }));

    // Aviso no topo, em qualquer aba.
    expect(await screen.findByText(/Veja a aba/)).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Chaves" }));
    await waitFor(() => expect(screen.getByText("A classificação mudou depois das chaves")).toBeTruthy());
    expect((screen.getByRole("button", { name: "Refazer chaves" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
