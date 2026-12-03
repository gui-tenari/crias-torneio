// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { buildFixtureWorld, fixtureState } from "../api.fixture";
import type { Match, State } from "../types";
import { MyMatches, matchesAhead } from "./MyMatches";

afterEach(cleanup);

// Fixture: 12 jogos de grupo, 10 encerrados, o 11 ao vivo e o 12 agendado.
const base = fixtureState(buildFixtureWorld());
const bySeq = (s: State, seq: number) => s.matches.find((m) => m.seq === seq)!;
const playerOf = (s: State, teamId: string | null) => s.players.find((p) => p.team_id === teamId)!;
const withStatus = (s: State, change: (m: Match) => Match): State => ({ ...s, matches: s.matches.map(change) });

describe("MyMatches", () => {
  it("lista os jogos já jogados do time com placar e resultado, do mais recente para o mais antigo", () => {
    const m12 = bySeq(base, 12);
    const player = playerOf(base, m12.team_a);
    const played = base.matches.filter((m) => m.status === "encerrado" && (m.team_a === player.team_id || m.team_b === player.team_id));
    render(<MyMatches player={player} state={base} crests={{}} />);
    const done = screen.getByRole("region", { name: "Já joguei" });
    const items = within(done).getAllByRole("listitem");
    expect(items).toHaveLength(played.length);
    expect(items.map((li) => within(li).getByText(/^Jogo \d+$/).textContent)).toEqual(
      [...played].sort((a, b) => b.seq - a.seq).map((m) => `Jogo ${m.seq}`),
    );
    for (const m of played) {
      const li = items.find((x) => within(x).queryByText(`Jogo ${m.seq}`))!;
      const us = m.team_a === player.team_id ? m.score_a! : m.score_b!;
      const them = m.team_a === player.team_id ? m.score_b! : m.score_a!;
      expect(within(li).getByText(us > them ? "Vitória" : "Derrota")).toBeTruthy();
      expect(li.textContent).toContain(`${m.score_a} x ${m.score_b}`);
    }
  });

  it("conta os jogos não encerrados que vêm antes do próximo jogo do time", () => {
    const m12 = bySeq(base, 12);
    const player = playerOf(base, m12.team_a);
    render(<MyMatches player={player} state={base} crests={{}} />);
    const next = screen.getByRole("region", { name: "Meu próximo jogo" });
    expect(within(next).getByText("Falta 1 jogo antes do seu")).toBeTruthy();
    expect(within(next).getByText("Jogo 12")).toBeTruthy();

    // Com os jogos 9, 10 e 11 ainda por jogar, são 3 na frente do 12.
    const earlier = withStatus(base, (m) => (m.seq >= 9 && m.seq <= 11 ? { ...m, status: "agendado", score_a: null, score_b: null } : m));
    expect(matchesAhead(bySeq(earlier, 12), earlier.matches)).toBe(3);
  });

  it("avisa quando o time está jogando agora e quando é o próximo", () => {
    const live = bySeq(base, 11);
    render(<MyMatches player={playerOf(base, live.team_a)} state={base} crests={{}} />);
    expect(screen.getByText("Seu time está jogando agora")).toBeTruthy();
    cleanup();

    const after = withStatus(base, (m) => (m.seq === 11 ? { ...m, status: "encerrado", score_a: 21, score_b: 10 } : m));
    render(<MyMatches player={playerOf(after, bySeq(after, 12).team_a)} state={after} crests={{}} />);
    expect(screen.getByText("Seu time é o próximo a jogar")).toBeTruthy();
  });

  it("sem próximo jogo definido explica o motivo; jogador sem time vê o aviso", () => {
    const live = bySeq(base, 11);
    const m12 = bySeq(base, 12);
    const idle = base.players.find((p) => p.team_id && ![live.team_a, live.team_b, m12.team_a, m12.team_b].includes(p.team_id))!;
    render(<MyMatches player={idle} state={base} crests={{}} />);
    expect(screen.getByText("Seu próximo jogo depende dos resultados que faltam")).toBeTruthy();
    cleanup();

    render(<MyMatches player={{ ...idle, team_id: null }} state={base} crests={{}} />);
    expect(screen.getByText("Você ainda não está em um time")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Já joguei" })).toBeNull();
  });
});
