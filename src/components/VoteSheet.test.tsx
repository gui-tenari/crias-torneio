// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({ api: { castVote: vi.fn() } }));
import { api } from "../api";
import { ApiError } from "../apiTypes";
import { buildFixtureWorld, fixtureState } from "../api.fixture";
import type { State } from "../types";
import { VoteSheet } from "./VoteSheet";

const castVote = vi.mocked(api.castVote);

const base = () => fixtureState(buildFixtureWorld());
const matchOf = (s: State) => s.matches.find((m) => m.seq === 1)!;
const voterOf = (s: State) => s.players.find((p) => p.team_id === matchOf(s).team_a && p.gender === "F")!;

function setup(state: State) {
  const onClose = vi.fn();
  const onVoted = vi.fn();
  const onAuthFail = vi.fn();
  const voter = voterOf(state);
  render(
    <VoteSheet match={matchOf(state)} state={state} crests={{}} player={voter} pin="1234" onClose={onClose} onVoted={onVoted} onAuthFail={onAuthFail} />,
  );
  return { voter, onClose, onVoted, onAuthFail, user: userEvent.setup() };
}
const group = (name: string) => within(screen.getByRole("group", { name }));

beforeEach(() => {
  castVote.mockReset();
});
afterEach(cleanup);

describe("VoteSheet", () => {
  it("lista só jogadores dos dois times e não inclui o votante", () => {
    const state = base();
    const { voter } = setup(state);
    const m = matchOf(state);
    const expected = (g: "F" | "M") =>
      state.players
        .filter((p) => p.gender === g && (p.team_id === m.team_a || p.team_id === m.team_b) && p.id !== voter.id)
        .map((p) => p.id)
        .sort();
    const values = (name: string) => group(name).getAllByRole("radio").map((r) => (r as HTMLInputElement).value).sort();
    expect(values("MVP feminino")).toEqual(expected("F"));
    expect(values("MVP masculino")).toEqual(expected("M"));
    expect(values("MVP feminino")).not.toContain(voter.id);
  });

  it("lista feminina vazia permite confirmar e envia null", async () => {
    const state = base();
    const m = matchOf(state);
    const noWomen: State = { ...state, players: state.players.filter((p) => !(p.gender === "F" && (p.team_id === m.team_a || p.team_id === m.team_b))) };
    const voter = noWomen.players.find((p) => p.team_id === m.team_a)!;
    castVote.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<VoteSheet match={m} state={noWomen} crests={{}} player={voter} pin="1234" onClose={vi.fn()} onVoted={vi.fn()} onAuthFail={vi.fn()} />);
    expect(screen.getByText("Sem opções neste jogo")).toBeTruthy();
    const male = group("MVP masculino").getAllByRole("radio")[0] as HTMLInputElement;
    await user.click(male);
    await user.click(screen.getByRole("button", { name: "Confirmar voto" }));
    await waitFor(() => expect(castVote).toHaveBeenCalledWith(voter.id, "1234", m.id, null, male.value));
  });

  it("dois cliques rápidos geram uma chamada só", async () => {
    const state = base();
    const { user, voter } = setup(state);
    castVote.mockReturnValue(new Promise(() => {}));
    await user.click(group("MVP feminino").getAllByRole("radio")[0]);
    await user.click(group("MVP masculino").getAllByRole("radio")[0]);
    const btn = screen.getByRole("button", { name: "Confirmar voto" });
    await user.dblClick(btn);
    expect(castVote).toHaveBeenCalledTimes(1);
    expect(castVote.mock.calls[0][0]).toBe(voter.id);
  });

  it("already_voted fecha como sucesso, sem erro", async () => {
    castVote.mockRejectedValue(new ApiError("already_voted"));
    const { user, onVoted } = setup(base());
    await user.click(group("MVP feminino").getAllByRole("radio")[0]);
    await user.click(group("MVP masculino").getAllByRole("radio")[0]);
    await user.click(screen.getByRole("button", { name: "Confirmar voto" }));
    await waitFor(() => expect(onVoted).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("wrong_pin avisa o pai para sair da sessão", async () => {
    castVote.mockRejectedValue(new ApiError("wrong_pin"));
    const { user, onAuthFail } = setup(base());
    await user.click(group("MVP feminino").getAllByRole("radio")[0]);
    await user.click(group("MVP masculino").getAllByRole("radio")[0]);
    await user.click(screen.getByRole("button", { name: "Confirmar voto" }));
    await waitFor(() => expect(onAuthFail).toHaveBeenCalled());
  });

  it("mostra o texto fixo e fecha com Escape", async () => {
    const { user, onClose } = setup(base());
    expect(screen.getByText("Depois de confirmar não dá para trocar.")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});
