// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({ api: { register: vi.fn(), login: vi.fn() } }));
import { api } from "../api";
import { ApiError } from "../apiTypes";
import type { Player, Team } from "../types";
import { LoginSheet } from "./LoginSheet";

const register = vi.mocked(api.register);
const login = vi.mocked(api.login);

const teams: Team[] = [
  { id: "t1", name: "Areia Quente", crest_v: 0 },
  { id: "t2", name: "Maré Alta", crest_v: 0 },
];
const players: Player[] = [
  { id: "p1", name: "Ana Souza", gender: "F", team_id: "t1", registered: false },
  { id: "p2", name: "Bia Lima", gender: "F", team_id: "t1", registered: false },
  { id: "p3", name: "Bia Lima", gender: "F", team_id: "t2", registered: false },
  { id: "p4", name: "Caio Reis", gender: "M", team_id: "t2", registered: true },
];

const setup = () => {
  const onSignedIn = vi.fn();
  render(<LoginSheet players={players} teams={teams} onClose={vi.fn()} onSignedIn={onSignedIn} />);
  return { onSignedIn, user: userEvent.setup() };
};

beforeEach(() => {
  register.mockReset();
  login.mockReset();
});
afterEach(cleanup);

describe("LoginSheet", () => {
  it("registra com PIN 0042 enviando texto com os zeros", async () => {
    register.mockResolvedValue(undefined);
    const { user, onSignedIn } = setup();
    await user.click(screen.getByRole("button", { name: /Ana Souza/ }));
    expect(screen.getByText("Crie um PIN de 4 dígitos")).toBeTruthy();
    await user.type(screen.getByLabelText("PIN"), "0042");
    await user.type(screen.getByLabelText("Repita o PIN"), "0042");
    await user.click(screen.getByRole("button", { name: "Criar PIN" }));
    await waitFor(() => expect(register).toHaveBeenCalledWith("p1", "0042"));
    expect(onSignedIn).toHaveBeenCalledWith("p1", "0042");
  });

  it("PINs diferentes mostram aviso e não chamam a API", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: /Ana Souza/ }));
    await user.type(screen.getByLabelText("PIN"), "1111");
    await user.type(screen.getByLabelText("Repita o PIN"), "2222");
    await user.click(screen.getByRole("button", { name: "Criar PIN" }));
    expect(screen.getByText("Os PINs não batem")).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
  });

  it("wrong_pin mostra a mensagem do código", async () => {
    login.mockRejectedValue(new ApiError("wrong_pin"));
    const { user, onSignedIn } = setup();
    await user.click(screen.getByRole("button", { name: /Caio Reis/ }));
    expect(screen.getByText("Digite seu PIN")).toBeTruthy();
    await user.type(screen.getByLabelText("PIN"), "9999");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("PIN incorreto.")).toBeTruthy();
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("mostra o time ao lado de jogadores com o mesmo nome", () => {
    setup();
    const bias = screen.getAllByRole("button", { name: /Bia Lima/ });
    expect(bias).toHaveLength(2);
    expect(bias[0].textContent).toContain("Areia Quente");
    expect(bias[1].textContent).toContain("Maré Alta");
  });

  it("mostra o rodapé de PIN esquecido", () => {
    setup();
    expect(screen.getByText("Esqueceu o PIN? Fale com o Gui ou a Ale.")).toBeTruthy();
  });
});
