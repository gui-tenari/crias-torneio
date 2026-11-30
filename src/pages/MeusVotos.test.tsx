// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({ api: { myVotes: vi.fn(), castVote: vi.fn(), register: vi.fn(), login: vi.fn() } }));
import { api } from "../api";
import { ApiError } from "../apiTypes";
import { buildFixtureWorld, fixtureState } from "../api.fixture";
import { useSession } from "../session";
import { useMyVotes } from "../useMyVotes";
import { MeusVotos } from "./MeusVotos";

const myVotes = vi.mocked(api.myVotes);
const state = fixtureState(buildFixtureWorld());
const voter = state.players[0];
const m1 = state.matches.find((m) => m.seq === 1)!;
const pick = (g: "F" | "M") => state.players.find((p) => p.gender === g && (p.team_id === m1.team_a || p.team_id === m1.team_b) && p.id !== voter.id)!;

function Harness() {
  const session = useSession(state.players);
  const myVotes = useMyVotes(session.player, session.pin, session.signOut);
  return <MeusVotos state={state} crests={{}} session={session} myVotes={myVotes} refresh={async () => {}} />;
}

beforeEach(() => {
  localStorage.clear();
  myVotes.mockReset();
  localStorage.setItem("crias.session", JSON.stringify({ playerId: voter.id, pin: "1234" }));
});
afterEach(cleanup);

describe("MeusVotos", () => {
  it("mostra os votos com nomes resolvidos e os jogos sem voto em Faltam votar", async () => {
    myVotes.mockResolvedValue([
      { match_id: m1.id, female_player_id: pick("F").id, male_player_id: pick("M").id, created_at: "2026-12-05T10:00:00.000Z" },
    ]);
    render(<Harness />);
    const done = await screen.findByRole("region", { name: "Votei" });
    expect(within(done).getByText("Jogo 1")).toBeTruthy();
    expect(within(done).getByText(pick("F").name)).toBeTruthy();
    expect(within(done).getByText(pick("M").name)).toBeTruthy();
    const todo = screen.getByRole("region", { name: "Faltam votar" });
    expect(within(todo).getByText("Jogo 2")).toBeTruthy();
    expect(within(todo).queryByText("Jogo 1")).toBeNull();
    expect(myVotes).toHaveBeenCalledWith(voter.id, "1234");
  });

  it("Sair limpa a sessão e mostra o login", async () => {
    myVotes.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(await screen.findByRole("button", { name: "Sair" }));
    expect(localStorage.getItem("crias.session")).toBeNull();
    expect(screen.getByLabelText("Buscar seu nome")).toBeTruthy();
  });

  it("falha de rede mostra Tentar de novo, que refaz a chamada e limpa o aviso", async () => {
    myVotes.mockRejectedValueOnce(new ApiError("network"));
    myVotes.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<Harness />);
    expect(await screen.findByText("Sem conexão. Tente de novo.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("region", { name: "Faltam votar" })).toBeTruthy();
    expect(myVotes).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Sem conexão. Tente de novo.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
  });

  it("sem sessão mostra o login", () => {
    localStorage.clear();
    render(<Harness />);
    expect(screen.getByLabelText("Buscar seu nome")).toBeTruthy();
  });

  it("PIN guardado recusado desloga e mostra o login, sem repetir a chamada", async () => {
    myVotes.mockRejectedValue(new ApiError("wrong_pin"));
    render(<Harness />);
    expect(await screen.findByLabelText("Buscar seu nome")).toBeTruthy();
    expect(localStorage.getItem("crias.session")).toBeNull();
    expect(myVotes).toHaveBeenCalledTimes(1);
  });
});
