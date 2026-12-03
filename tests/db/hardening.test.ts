import { describe, expect, it } from "vitest";
import { admin, groupDraw, freshDb, matchesBySeq, register, rpc, schemaSql, seedTeams, type Envelope } from "./helpers";

describe("privilégios como no Supabase", () => {
  it("anon não executa helpers internos", async () => {
    const db = await freshDb();
    const id = "00000000-0000-0000-0000-000000000000";
    await db.exec("set role anon");
    try {
      for (const q of [
        "select _mvp()",
        "select _sync_bracket('ouro')",
        `select _player_auth('${id}', '1234')`,
        "select _admin_auth('x')",
        "select _ok(null)",
        "select _err('x')",
      ]) {
        await expect(db.query(q), q).rejects.toThrow(/permission denied/);
      }
      for (const t of ["settings", "teams", "matches", "players", "votes"]) {
        await expect(db.query(`select * from ${t}`), t).rejects.toThrow(/permission denied/);
      }
    } finally {
      await db.exec("reset role");
      await db.close();
    }
  });
});

describe("schema.sql é re-executável", () => {
  it("rodar duas vezes mantém dados e RPCs", async () => {
    const db = await freshDb();
    const { teams, players } = await seedTeams(db);
    const voter = players[2][0];
    await register(db, voter, "1234");
    await admin(db, "admin_generate_group", { p_pairs: JSON.stringify(groupDraw(teams)) });
    const m = (await matchesBySeq(db))[0];
    await admin(db, "admin_set_match", { p_match: m.id, p_status: "encerrado", p_score_a: 21, p_score_b: 10 });
    const v = await rpc<Envelope>(db, "cast_vote", {
      p_player: voter, p_pin: "1234", p_match: m.id, p_female: players[0][0], p_male: players[0][2],
    });
    expect(v.ok).toBe(true);

    await db.exec(schemaSql());

    const s = await rpc<any>(db, "get_state");
    expect(s.teams).toHaveLength(8);
    expect(s.players).toHaveLength(32);
    expect(s.players.find((p: any) => p.id === voter).registered).toBe(true);
    expect(s.matches).toHaveLength(12);
    expect(s.teams.filter((t: any) => t.grp === "A")).toHaveLength(4);
    expect(s.matches.find((x: any) => x.id === m.id).status).toBe("encerrado");
    expect(s.tallies).toHaveLength(2);
    expect(await rpc(db, "login", { p_player: voter, p_pin: "1234" })).toEqual({ ok: true, data: null });
    expect(await admin(db, "admin_check")).toEqual({ ok: true, data: null });
    const c = await db.query<{ n: number }>("select count(*)::int n from settings");
    expect(c.rows[0].n).toBe(1);
    await db.close();
  });
});
