// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildFixtureWorld, fixtureState } from "../api.fixture";

vi.mock("../api", () => ({
  api: {
    adminCheck: vi.fn(),
    adminGenerateGroup: vi.fn(),
    adminSetMatch: vi.fn(),
    adminGenerateBracket: vi.fn(),
    adminResetBracket: vi.fn(),
    adminMvp: vi.fn(),
  },
}));
import { api } from "../api";
import { ApiError } from "../apiTypes";
import { seedBracket } from "../lib/bracket";
import { groupStandings } from "../lib/standings";
import type { Match, State } from "../types";
import { Organizar } from "./Organizar";

const PIN = "organiza9999";
const refresh = vi.fn(async () => {});

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(api.adminMvp).mockResolvedValue([]);
  for (const fn of [api.adminCheck, api.adminGenerateGroup, api.adminSetMatch, api.adminGenerateBracket, api.adminResetBracket]) {
    vi.mocked(fn).mockReset().mockResolvedValue(undefined as never);
  }
  refresh.mockClear();
});
afterEach(cleanup);

const base = (): State => fixtureState(buildFixtureWorld());
const signedIn = () => sessionStorage.setItem("crias.admin", PIN);
const mount = (state: State) => {
  const user = userEvent.setup();
  render(<Organizar state={state} crests={{}} refresh={refresh} />);
  return user;
};

function allGroupFinished(state: State): State {
  const matches = state.matches.map((m) =>
    m.status === "encerrado" ? m : { ...m, status: "encerrado" as const, score_a: 21, score_b: 10 + (m.seq % 9) },
  );
  return { ...state, matches };
}

function withBracket(state: State, ouro: string[], prata: string[]): State {
  const mk = (phase: Match["phase"], stage: Match["stage"], seq: number, a: string | null, b: string | null): Match => ({
    id: `b${seq}`, phase, stage, seq, team_a: a, team_b: b, score_a: null, score_b: null, status: "agendado",
  });
  return {
    ...state,
    matches: [
      ...state.matches,
      mk("prata", "semi1", 29, prata[0], prata[3]), mk("prata", "semi2", 30, prata[1], prata[2]),
      mk("ouro", "semi1", 31, ouro[0], ouro[3]), mk("ouro", "semi2", 32, ouro[1], ouro[2]),
    ],
  };
}

describe("Organizar", () => {
  it("PIN errado mostra a mensagem e não entra", async () => {
    vi.mocked(api.adminCheck).mockRejectedValue(new ApiError("wrong_admin_pin"));
    const user = mount(base());
    await user.type(screen.getByLabelText("PIN de organizador"), "senha-errada-1");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("PIN de organizador incorreto.")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Jogos" })).toBeNull();
    expect(sessionStorage.getItem("crias.admin")).toBeNull();
  });

  it("PIN certo guarda em sessionStorage e abre a área", async () => {
    const user = mount(base());
    await user.type(screen.getByLabelText("PIN de organizador"), PIN);
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("tab", { name: "Jogos" })).toBeTruthy();
    expect(sessionStorage.getItem("crias.admin")).toBe(PIN);
  });

  it("wrong_admin_pin em qualquer chamada limpa o PIN e volta para a entrada", async () => {
    signedIn();
    vi.mocked(api.adminSetMatch).mockRejectedValue(new ApiError("wrong_admin_pin"));
    const user = mount(base());
    await user.click(screen.getAllByRole("button", { name: /^Começar/ })[0]);
    expect(await screen.findByLabelText("PIN de organizador")).toBeTruthy();
    expect(sessionStorage.getItem("crias.admin")).toBeNull();
  });

  it("Gerar jogos fica desabilitado com 7 times", async () => {
    signedIn();
    const s = base();
    mount({ ...s, teams: s.teams.slice(0, 7), matches: [] });
    expect((screen.getByRole("button", { name: "Gerar jogos da 1ª fase" }) as HTMLButtonElement).disabled).toBe(true);
  });

  const undrawn = (): State => {
    const s = base();
    return { ...s, matches: [], teams: s.teams.map((t) => ({ ...t, grp: null })) };
  };

  it("Gerar jogos só libera com 4 times em cada grupo e envia os grupos marcados à mão", async () => {
    signedIn();
    const state8 = undrawn();
    const user = mount(state8);
    const generate = screen.getByRole("button", { name: "Gerar jogos da 1ª fase" }) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
    // Os 4 últimos no A e os 4 primeiros no B, para não coincidir com nenhuma ordem padrão.
    for (const [i, t] of state8.teams.entries()) {
      await user.click(screen.getByRole("button", { name: `${t.name} no Grupo ${i < 4 ? "B" : "A"}` }));
      expect(generate.disabled).toBe(i < 7);
    }
    expect(screen.getByText("Grupo A: 4 de 4 · Grupo B: 4 de 4")).toBeTruthy();
    await user.click(generate);
    expect(api.adminGenerateGroup).toHaveBeenCalledTimes(1);
    const [pin, draw] = vi.mocked(api.adminGenerateGroup).mock.calls[0];
    expect(pin).toBe(PIN);
    const ids = state8.teams.map((t) => t.id);
    expect(draw.a).toEqual(ids.slice(4));
    expect(draw.b).toEqual(ids.slice(0, 4));
    expect(draw.pairs).toHaveLength(12);
    expect(new Set(draw.pairs.map(([a, b]) => [a, b].sort().join("|"))).size).toBe(12);
    expect(draw.pairs.every(([a, b]) => draw.a.includes(a) === draw.a.includes(b))).toBe(true);
    expect(refresh).toHaveBeenCalled();
  });

  it("Sortear grupos distribui os 8 times em 4 e 4 e libera Gerar jogos", async () => {
    signedIn();
    const state8 = undrawn();
    const user = mount(state8);
    await user.click(screen.getByRole("button", { name: "Sortear grupos" }));
    expect(screen.getByText("Grupo A: 4 de 4 · Grupo B: 4 de 4")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Gerar jogos da 1ª fase" }));
    const [, draw] = vi.mocked(api.adminGenerateGroup).mock.calls[0];
    expect(new Set([...draw.a, ...draw.b])).toEqual(new Set(state8.teams.map((t) => t.id)));
    expect([draw.a.length, draw.b.length]).toEqual([4, 4]);
  });

  it("encerrar 21 x 21 mostra Não pode terminar empatado e não chama a API", async () => {
    signedIn();
    const state = base();
    const live = state.matches.find((m) => m.status === "ao_vivo")!;
    const nameA = state.teams.find((t) => t.id === live.team_a)!.name;
    const nameB = state.teams.find((t) => t.id === live.team_b)!.name;
    const user = mount(state);
    const a = screen.getByLabelText(`Placar de ${nameA}`);
    const b = screen.getByLabelText(`Placar de ${nameB}`);
    await user.clear(a);
    await user.type(a, "21");
    await user.clear(b);
    await user.type(b, "21");
    await user.click(screen.getByRole("button", { name: /^Encerrar/ }));
    expect(screen.getByText("Não pode terminar empatado")).toBeTruthy();
    expect(api.adminSetMatch).not.toHaveBeenCalled();

    await user.clear(b);
    await user.type(b, "18");
    await user.click(screen.getByRole("button", { name: /^Encerrar/ }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(`${nameA} 21 x 18 ${nameB}. Encerrar?`)).toBeTruthy();
    expect(api.adminSetMatch).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: "Sim, encerrar" }));
    expect(api.adminSetMatch).toHaveBeenCalledWith(PIN, live.id, "encerrado", 21, 18);
  });

  it("Voltar para agendado pede confirmação e devolve o jogo ao vivo para agendado", async () => {
    signedIn();
    const state = base();
    const live = state.matches.find((m) => m.status === "ao_vivo")!;
    const user = mount(state);
    await user.click(screen.getByRole("button", { name: /^Voltar para agendado/ }));
    expect(api.adminSetMatch).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sim, voltar para agendado" }));
    expect(api.adminSetMatch).toHaveBeenCalledWith(PIN, live.id, "agendado", null, null);
  });

  it("encerrar com placar vazio mostra a mensagem de placar obrigatório", async () => {
    signedIn();
    const state = base();
    const live = state.matches.find((m) => m.status === "ao_vivo")!;
    const user = mount({ ...state, matches: state.matches.map((m) => (m.id === live.id ? { ...m, score_a: null, score_b: null } : m)) });
    await user.click(screen.getByRole("button", { name: /^Encerrar/ }));
    expect(screen.getByText("Informe os dois placares.")).toBeTruthy();
  });

  it("Gerar chaves não aparece antes dos 12 encerrados", async () => {
    signedIn();
    const user = mount(base());
    await user.click(screen.getByRole("tab", { name: "Chaves" }));
    expect(screen.queryByRole("button", { name: "Gerar chaves" })).toBeNull();
  });

  it("Gerar chaves com os 12 encerrados mostra a prévia e envia os arrays de seedBracket", async () => {
    signedIn();
    const state = allGroupFinished(base());
    const seeds = seedBracket(groupStandings(state.teams, state.matches));
    const user = mount(state);
    await user.click(screen.getByRole("tab", { name: "Chaves" }));
    await user.click(screen.getByRole("button", { name: "Gerar chaves" }));
    const dialog = within(screen.getByRole("dialog"));
    const name = (id: string) => state.teams.find((t) => t.id === id)!.name;
    expect(dialog.getByText(`${name(seeds.ouro[0])} x ${name(seeds.ouro[3])}`)).toBeTruthy();
    expect(dialog.getByText(`${name(seeds.prata[1])} x ${name(seeds.prata[2])}`)).toBeTruthy();
    expect(api.adminGenerateBracket).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: "Sim, gerar chaves" }));
    expect(api.adminGenerateBracket).toHaveBeenCalledWith(PIN, seeds.ouro, seeds.prata);
  });

  it("classificação mudou depois das chaves: mostra o aviso e Refazer chaves", async () => {
    signedIn();
    const finished = allGroupFinished(base());
    const seeds = seedBracket(groupStandings(finished.teams, finished.matches));
    const state = withBracket(finished, seeds.prata, seeds.ouro);
    const user = mount(state);
    await user.click(screen.getByRole("tab", { name: "Chaves" }));
    expect(screen.getByText("A classificação mudou depois das chaves")).toBeTruthy();
    expect(screen.getByText(/Veja a aba/)).toBeTruthy();
    const redo = screen.getByRole("button", { name: "Refazer chaves" }) as HTMLButtonElement;
    expect(redo.disabled).toBe(false);
    await user.click(redo);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sim, refazer chaves" }));
    expect(api.adminResetBracket).toHaveBeenCalledWith(PIN);
    expect(api.adminGenerateBracket).toHaveBeenCalledWith(PIN, seeds.ouro, seeds.prata);
  });

  it("Refazer chaves fica desabilitado e explicado com jogo da 2ª fase encerrado", async () => {
    signedIn();
    const finished = allGroupFinished(base());
    const seeds = seedBracket(groupStandings(finished.teams, finished.matches));
    const state = withBracket(finished, seeds.prata, seeds.ouro);
    state.matches = state.matches.map((m) => (m.id === "b29" ? { ...m, status: "encerrado", score_a: 21, score_b: 15 } : m));
    const user = mount(state);
    await user.click(screen.getByRole("tab", { name: "Chaves" }));
    expect((screen.getByRole("button", { name: "Refazer chaves" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/já há jogo da 2ª fase encerrado/i)).toBeTruthy();
  });
});
