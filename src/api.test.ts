import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

async function loadApi() {
  vi.resetModules();
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_KEY", "anon");
  return await import("./api");
}

beforeEach(() => {
  rpc.mockReset();
});

describe("api (Supabase)", () => {
  it("falha de transporte vira network", async () => {
    rpc.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
    const { api, ApiError } = await loadApi();
    const err = await api.login("p1", "1234").then(() => "ok", (e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("network");
  });

  it("erro do PostgREST (função ausente, permissão) vira server_error", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Could not find the function", details: "", hint: "" }, status: 404 });
    const { api, ApiError } = await loadApi();
    const err = await api.getState().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("server_error");
  });

  it("erro de rede devolvido como objeto (status 0) continua network", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "TypeError: Failed to fetch", details: "", hint: "", code: "" }, status: 0 });
    const { api } = await loadApi();
    const err = await api.getState().catch((e) => e);
    expect(err.code).toBe("network");
  });

  it("{ok:false,error} vira ApiError com o código", async () => {
    rpc.mockResolvedValue({ data: { ok: false, error: "wrong_pin" }, error: null });
    const { api, ApiError } = await loadApi();
    const err = await api.login("p1", "0000").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("wrong_pin");
  });

  it("{ok:true,data} devolve data", async () => {
    rpc.mockResolvedValue({ data: { ok: true, data: [{ match_id: "m1" }] }, error: null });
    const { api } = await loadApi();
    expect(await api.myVotes("p1", "1234")).toEqual([{ match_id: "m1" }]);
  });
});
