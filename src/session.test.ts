// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";
import { useSession } from "./session";
import type { Player } from "./types";

const players: Player[] = [{ id: "p1", name: "Ana", gender: "F", team_id: null, registered: true }];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("useSession", () => {
  it("setItem falha mas getItem funciona: a sessão fica legível e some no signOut", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const { result } = renderHook(() => useSession(players));
    act(() => result.current.signIn("p1", "0042"));
    expect(result.current.player?.id).toBe("p1");
    expect(result.current.pin).toBe("0042");
    act(() => result.current.signOut());
    expect(result.current.player).toBeNull();
    expect(result.current.pin).toBeNull();
  });
});
