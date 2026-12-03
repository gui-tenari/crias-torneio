// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async () => {
  const { buildFixtureWorld, createFixtureApi } = await import("../api.fixture");
  return { api: createFixtureApi(buildFixtureWorld()) };
});
import { api } from "../api";
import type { State } from "../types";
import { AoVivo } from "./AoVivo";
import { Organizar } from "./Organizar";

afterEach(cleanup);

function Harness() {
  const [state, setState] = useState<State | null>(null);
  const refresh = useCallback(async () => setState(await api.getState()), []);
  useEffect(() => void refresh(), [refresh]);
  return state ? <Organizar state={state} crests={{}} refresh={refresh} /> : null;
}

describe("placar ao vivo", () => {
  it("a tela Ao vivo mostra o jogo em andamento com o placar e o próximo jogo", async () => {
    const state = await api.getState();
    const live = state.matches.find((m) => m.status === "ao_vivo")!;
    const name = (id: string | null) => state.teams.find((t) => t.id === id)!.name;
    render(<AoVivo state={state} crests={{}} offline={false} />);
    const card = screen.getByRole("article", { name: `Jogo ${live.seq} ao vivo` });
    expect(within(card).getByText(name(live.team_a))).toBeTruthy();
    expect(within(card).getByLabelText(`${name(live.team_a)}: ${live.score_a ?? 0} pontos`)).toBeTruthy();
    expect(within(card).getByLabelText(`${name(live.team_b)}: ${live.score_b ?? 0} pontos`)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Depois" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Último resultado" })).toBeTruthy();
  });

  it("sem jogo em andamento avisa e mostra o próximo", async () => {
    const state = await api.getState();
    const idle = { ...state, matches: state.matches.map((m) => (m.status === "ao_vivo" ? { ...m, status: "agendado" as const } : m)) };
    render(<AoVivo state={idle} crests={{}} offline={false} />);
    expect(screen.getByText("Nenhum jogo em andamento agora")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Próximo jogo" })).toBeTruthy();
  });

  it("cada +1 do organizador grava o placar sem encerrar o jogo; −1 desfaz", async () => {
    sessionStorage.setItem("crias.admin", "organiza9999");
    const user = userEvent.setup();
    render(<Harness />);
    await screen.findByRole("tab", { name: "Jogos" });

    const before = await api.getState();
    const live = before.matches.find((m) => m.status === "ao_vivo")!;
    const name = (id: string | null) => before.teams.find((t) => t.id === id)!.name;
    const [a0, b0] = [live.score_a ?? 0, live.score_b ?? 0];
    const saved = async () => (await api.getState()).matches.find((m) => m.id === live.id)!;

    const plusA = screen.getByRole("button", { name: `Ponto de ${name(live.team_a)}` });
    await user.click(plusA);
    await user.click(plusA);
    await user.click(plusA);
    await user.click(screen.getByRole("button", { name: `Ponto de ${name(live.team_b)}` }));
    await waitFor(async () => {
      const m = await saved();
      expect([m.status, m.score_a, m.score_b]).toEqual(["ao_vivo", a0 + 3, b0 + 1]);
    }, { timeout: 3000 });

    await user.click(screen.getByRole("button", { name: `Tirar ponto de ${name(live.team_a)}` }));
    await waitFor(async () => expect((await saved()).score_a).toBe(a0 + 2), { timeout: 3000 });
    expect((screen.getByLabelText(`Placar de ${name(live.team_a)}`) as HTMLInputElement).value).toBe(String(a0 + 2));
  });
});
