// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Torneio inteiro pela tela do organizador, do sorteio dos grupos até as finais, contra a fixture em memória.
vi.mock("../api", async () => {
  const { buildFixtureWorld, createFixtureApi } = await import("../api.fixture");
  const world = buildFixtureWorld();
  world.matches = [];
  world.votes = [];
  for (const t of world.teams) t.grp = null;
  return { api: createFixtureApi(world) };
});
import { api } from "../api";
import { groupStandings } from "../lib/standings";
import type { Match, State } from "../types";
import { Organizar } from "./Organizar";
import { Tabela } from "./Tabela";

const PIN = "organiza9999";
afterEach(cleanup);

function Harness() {
  const [state, setState] = useState<State | null>(null);
  const refresh = useCallback(async () => setState(await api.getState()), []);
  useEffect(() => void refresh(), [refresh]);
  return state ? <Organizar state={state} crests={{}} refresh={refresh} /> : null;
}

describe("torneio completo com 2 grupos", () => {
  it("sorteia, joga os 12 jogos, gera Ouro e Prata cruzando os grupos e chega aos campeões", async () => {
    sessionStorage.setItem("crias.admin", PIN);
    const user = userEvent.setup();
    render(<Harness />);
    await screen.findByRole("tab", { name: "Jogos" });

    await user.click(screen.getByRole("button", { name: "Sortear grupos" }));
    await user.click(screen.getByRole("button", { name: "Gerar jogos da 1ª fase" }));
    await screen.findByText("Jogo 12");

    let state = await api.getState();
    expect(state.matches).toHaveLength(12);
    const grpOf = (id: string | null) => state.teams.find((t) => t.id === id)!.grp;
    expect(state.teams.filter((t) => t.grp === "A")).toHaveLength(4);
    expect(state.teams.filter((t) => t.grp === "B")).toHaveLength(4);
    for (const t of state.teams) {
      expect(state.matches.filter((m) => m.team_a === t.id || m.team_b === t.id)).toHaveLength(3);
    }
    expect(state.matches.every((m) => grpOf(m.team_a) === grpOf(m.team_b))).toBe(true);
    state.matches.forEach((m, i) => {
      if (i > 0) expect(grpOf(m.team_a)).not.toBe(grpOf(state.matches[i - 1].team_a));
    });

    // Joga o próximo jogo agendado pela tela: Começar, placar, Encerrar, confirmar.
    async function play(seq: number, loserScore: number) {
      const card = () => screen.getByText(`Jogo ${seq}`).closest("article") as HTMLElement;
      await user.click(within(card()).getByRole("button", { name: /^Começar/ }));
      const [a, b] = await within(card()).findAllByRole("textbox");
      // O placar começa em 0 x 0 quando o jogo vai ao vivo.
      await user.clear(a);
      await user.type(a, "21");
      await user.clear(b);
      await user.type(b, String(loserScore));
      await user.click(within(card()).getByRole("button", { name: /^Encerrar/ }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sim, encerrar" }));
      await within(card()).findByRole("button", { name: /^Corrigir placar/ });
    }

    for (let seq = 1; seq <= 12; seq++) await play(seq, 5 + seq);

    state = await api.getState();
    const g = groupStandings(state.teams, state.matches);
    expect(g.A.every((r) => r.played === 3) && g.B.every((r) => r.played === 3)).toBe(true);

    await user.click(screen.getByRole("tab", { name: "Chaves" }));
    await user.click(screen.getByRole("button", { name: "Gerar chaves" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sim, gerar chaves" }));
    await screen.findByText("As chaves foram geradas. Lance os placares na aba Jogos.");

    state = await api.getState();
    const find = (phase: Match["phase"], stage: Match["stage"]) => state.matches.find((m) => m.phase === phase && m.stage === stage)!;
    const pair = (m: Match) => [m.team_a, m.team_b];
    expect(pair(find("ouro", "semi1"))).toEqual([g.A[0].teamId, g.B[1].teamId]);
    expect(pair(find("ouro", "semi2"))).toEqual([g.B[0].teamId, g.A[1].teamId]);
    expect(pair(find("prata", "semi1"))).toEqual([g.A[2].teamId, g.B[3].teamId]);
    expect(pair(find("prata", "semi2"))).toEqual([g.B[2].teamId, g.A[3].teamId]);
    expect(state.matches.map((m) => m.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));

    await user.click(screen.getByRole("tab", { name: "Jogos" }));
    for (let seq = 13; seq <= 20; seq++) await play(seq, seq - 5);

    state = await api.getState();
    expect(state.matches.every((m) => m.status === "encerrado")).toBe(true);
    // O time A sempre venceu: final = vencedores das semis, 3º lugar = perdedores.
    expect(pair(find("ouro", "final"))).toEqual([g.A[0].teamId, g.B[0].teamId]);
    expect(pair(find("ouro", "terceiro"))).toEqual([g.B[1].teamId, g.A[1].teamId]);
    expect(pair(find("prata", "final"))).toEqual([g.A[2].teamId, g.B[2].teamId]);
    expect(pair(find("prata", "terceiro"))).toEqual([g.B[3].teamId, g.A[3].teamId]);

    cleanup();
    render(<Tabela state={state} crests={{}} offline={false} />);
    expect(screen.getByText(`Campeão Ouro: ${g.A[0].name}`)).toBeTruthy();
    expect(screen.getByText(`Campeão Prata: ${g.A[2].name}`)).toBeTruthy();
  }, 120_000);
});
