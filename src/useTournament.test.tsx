// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./apiTypes";
import type { State } from "./types";

vi.mock("./api", () => ({ api: { getState: vi.fn(), getCrests: vi.fn() } }));
import { api } from "./api";
import { useTournament } from "./useTournament";

const getState = vi.mocked(api.getState);
const getCrests = vi.mocked(api.getCrests);

const make = (crestV: number): State => ({
  teams: [{ id: "t1", name: "Areia", crest_v: crestV }],
  players: [], matches: [], tallies: [], mvp_revealed: false, mvp: [],
});

beforeEach(() => {
  vi.useFakeTimers();
  getState.mockReset();
  getCrests.mockReset();
  getCrests.mockResolvedValue([{ team_id: "t1", crest: "data:x" }]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useTournament", () => {
  it("carrega o estado ao montar e os brasões", async () => {
    getState.mockResolvedValue(make(0));
    const { result } = renderHook(() => useTournament());
    await act(async () => {});
    expect(result.current.state?.teams[0].name).toBe("Areia");
    expect(result.current.crests).toEqual({ t1: "data:x" });
    expect(result.current.offline).toBe(false);
  });

  it("mantém o estado anterior e marca offline quando a busca falha, e volta online depois", async () => {
    getState.mockResolvedValueOnce(make(0));
    const { result } = renderHook(() => useTournament());
    await act(async () => {});

    getState.mockRejectedValueOnce(new Error("rede"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(result.current.offline).toBe(true);
    expect(result.current.state?.teams[0].name).toBe("Areia");

    getState.mockResolvedValueOnce(make(0));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(result.current.offline).toBe(false);
  });

  it("server_error marca serverError, e some quando a busca volta a funcionar", async () => {
    getState.mockRejectedValueOnce(new ApiError("server_error"));
    const { result } = renderHook(() => useTournament());
    await act(async () => {});
    expect(result.current.offline).toBe(true);
    expect(result.current.serverError).toBe(true);

    getState.mockResolvedValueOnce(make(0));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(result.current.serverError).toBe(false);
    expect(result.current.offline).toBe(false);
  });

  it("só rebusca brasões quando algum crest_v muda", async () => {
    getState.mockResolvedValue(make(0));
    renderHook(() => useTournament());
    await act(async () => {});
    expect(getCrests).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(getState).toHaveBeenCalledTimes(2);
    expect(getCrests).toHaveBeenCalledTimes(1);

    getState.mockResolvedValue(make(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(getCrests).toHaveBeenCalledTimes(2);
  });

  it("rebusca ao voltar para a aba (visibilitychange)", async () => {
    getState.mockResolvedValue(make(0));
    renderHook(() => useTournament());
    await act(async () => {});
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(getState).toHaveBeenCalledTimes(2);
  });
});
