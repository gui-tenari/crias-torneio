import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb, register, rpc, seedTeams, type Envelope } from "./helpers";

let db: PGlite;
let p: string;
afterEach(async () => {
  await db.close();
});
beforeEach(async () => {
  db = await freshDb();
  const { players } = await seedTeams(db);
  p = players[0][0];
});

const login = (pin: string) => rpc<Envelope>(db, "login", { p_player: p, p_pin: pin });

describe("acesso público", () => {
  it("anon não lê votes nem players direto", async () => {
    await db.exec("set role anon");
    try {
      await expect(db.query("select * from votes")).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from players")).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
  });

  it("get_state devolve as chaves esperadas e nenhum pin_hash", async () => {
    const s = await rpc<any>(db, "get_state");
    expect(Object.keys(s).sort()).toEqual(["matches", "mvp", "mvp_revealed", "players", "teams", "tallies"].sort());
    expect(s.players).toHaveLength(32);
    for (const pl of s.players) expect(pl).not.toHaveProperty("pin_hash");
    expect(s.players[0]).toHaveProperty("registered", false);
  });

  it("get_crests começa vazio", async () => {
    expect(await rpc(db, "get_crests")).toEqual([]);
  });
});

describe("register e login", () => {
  it("rejeita PIN inválido", async () => {
    for (const pin of ["12", "abcd", "12345"]) {
      expect(await register(db, p, pin)).toEqual({ ok: false, error: "invalid_pin" });
    }
  });

  it("jogador inexistente dá not_found", async () => {
    const r = await register(db, "00000000-0000-0000-0000-000000000000", "1234");
    expect(r).toEqual({ ok: false, error: "not_found" });
  });

  it("aceita zeros à esquerda", async () => {
    expect(await register(db, p, "0042")).toEqual({ ok: true, data: null });
    expect(await login("0042")).toEqual({ ok: true, data: null });
    expect(await login("42")).toEqual({ ok: false, error: "wrong_pin" });
  });

  it("login antes de registrar dá not_registered", async () => {
    expect(await login("0042")).toEqual({ ok: false, error: "not_registered" });
  });

  it("segundo register dá already_registered", async () => {
    await register(db, p, "1111");
    expect(await register(db, p, "2222")).toEqual({ ok: false, error: "already_registered" });
  });

  it("5 erros bloqueiam; o contador persiste e o bloqueio expira", async () => {
    await register(db, p, "1111");
    for (let i = 0; i < 5; i++) expect(await login("0000")).toEqual({ ok: false, error: "wrong_pin" });
    expect(await login("1111")).toEqual({ ok: false, error: "locked" });
    await db.exec(`update players set locked_until = now() - interval '1 minute' where id = '${p}'`);
    expect(await login("1111")).toEqual({ ok: true, data: null });
  });

  it("acerto zera a contagem de erros", async () => {
    await register(db, p, "1111");
    for (let i = 0; i < 4; i++) await login("0000");
    expect(await login("1111")).toEqual({ ok: true, data: null });
    for (let i = 0; i < 4; i++) expect(await login("0000")).toEqual({ ok: false, error: "wrong_pin" });
    expect(await login("1111")).toEqual({ ok: true, data: null });
  });
});
