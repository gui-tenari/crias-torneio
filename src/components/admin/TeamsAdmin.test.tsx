// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../api", () => ({ api: { adminDeleteTeam: vi.fn() } }));
import { api } from "../../api";
import { buildFixtureWorld, fixtureState } from "../../api.fixture";
import { ApiError } from "../../apiTypes";
import { messageFor } from "../../messages";
import { TeamsAdmin } from "./TeamsAdmin";
import type { AdminRunner } from "./useAdminRunner";

const del = vi.mocked(api.adminDeleteTeam);
const state = fixtureState(buildFixtureWorld());
const team = state.teams[0];

const admin: AdminRunner = {
  pin: "organiza9999",
  busy: false,
  fail: (err) => messageFor(err instanceof ApiError ? err.code : "network"),
  run: async (fn) => {
    try {
      await fn("organiza9999");
      return null;
    } catch (err) {
      return messageFor(err instanceof ApiError ? err.code : "network");
    }
  },
};

beforeEach(() => {
  del.mockReset();
});
afterEach(cleanup);

describe("TeamsAdmin: apagar time", () => {
  it("pede confirmação e só então chama adminDeleteTeam", async () => {
    del.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<TeamsAdmin state={state} crests={{}} admin={admin} />);
    await user.click(screen.getByRole("button", { name: new RegExp(`^Apagar time\\s*${team.name}`) }));
    const dialog = screen.getByRole("dialog");
    expect(del).not.toHaveBeenCalled();
    expect(within(dialog).getByText(new RegExp(team.name))).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Sim, apagar time" }));
    expect(del).toHaveBeenCalledWith("organiza9999", team.id);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Voltar fecha sem apagar", async () => {
    const user = userEvent.setup();
    render(<TeamsAdmin state={state} crests={{}} admin={admin} />);
    await user.click(screen.getByRole("button", { name: new RegExp(`^Apagar time\\s*${team.name}`) }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Voltar" }));
    expect(del).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("time com jogos mostra a mensagem clara de team_has_matches", async () => {
    del.mockImplementation(() => Promise.reject(new ApiError("team_has_matches")));
    const user = userEvent.setup();
    render(<TeamsAdmin state={state} crests={{}} admin={admin} />);
    await user.click(screen.getByRole("button", { name: new RegExp(`^Apagar time\\s*${team.name}`) }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sim, apagar time" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Esse time já tem jogos. Apague os jogos da 1ª fase antes.");
  });
});
