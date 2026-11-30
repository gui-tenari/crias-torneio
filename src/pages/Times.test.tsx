// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildFixtureWorld, fixtureState } from "../api.fixture";

vi.mock("../api", () => ({ api: { setCrest: vi.fn() } }));
vi.mock("../lib/image", () => ({ resizeToDataUrl: vi.fn(async () => "data:image/jpeg;base64,AAAA") }));
import { api } from "../api";
import type { Session } from "../session";
import { Times } from "./Times";

afterEach(cleanup);

const state = fixtureState(buildFixtureWorld());
const sessionFor = (playerId: string | null): Session => ({
  player: state.players.find((p) => p.id === playerId) ?? null,
  pin: playerId ? "1234" : null,
  signIn: () => {},
  signOut: vi.fn(),
});

describe("Times", () => {
  it("quem não entrou não vê Trocar brasão", () => {
    render(<Times state={state} crests={{}} offline={false} session={sessionFor(null)} />);
    expect(screen.queryByText("Trocar brasão")).toBeNull();
  });

  it("jogador logado vê Trocar brasão só no próprio time e envia com setCrest", async () => {
    const me = state.players[0];
    const refresh = vi.fn(async () => {});
    const { container } = render(<Times state={state} crests={{}} offline={false} session={sessionFor(me.id)} refresh={refresh} />);
    expect(screen.getAllByText("Trocar brasão")).toHaveLength(1);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.setup().upload(input, new File(["x"], "b.png", { type: "image/png" }));
    await waitFor(() => expect(api.setCrest).toHaveBeenCalledWith(me.id, "1234", me.team_id, "data:image/jpeg;base64,AAAA"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });
});
