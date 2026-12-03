import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, groupDraw, freshDb, matchesBySeq, register, rpc, seedTeams, type Envelope } from "./helpers";

let db: PGlite;
let teams: string[];
let players: string[][];
let m: { id: string; team_a: string | null; team_b: string | null };
// match seq 1 is teams[0] x teams[1]; voter is a member of teams[2] (not playing) unless stated
let voter: string;

afterEach(async () => {
  await db.close();
});
beforeEach(async () => {
  db = await freshDb();
  ({ teams, players } = await seedTeams(db));
  await admin(db, "admin_generate_group", { p_pairs: JSON.stringify(groupDraw(teams)) });
  m = (await matchesBySeq(db))[0];
  voter = players[2][0];
  await register(db, voter, "1234");
});

const close = () =>
  admin(db, "admin_set_match", { p_match: m.id, p_status: "encerrado", p_score_a: 21, p_score_b: 10 });
const vote = (f: string | null, ml: string | null, who = voter, pin = "1234") =>
  rpc<Envelope>(db, "cast_vote", { p_player: who, p_pin: pin, p_match: m.id, p_female: f, p_male: ml });
const F = (t: number, i = 0) => players[t][i];
const M = (t: number, i = 0) => players[t][2 + i];

describe("cast_vote", () => {
  it("jogo agendado dá match_not_finished", async () => {
    expect(await vote(F(0), M(0))).toEqual({ ok: false, error: "match_not_finished" });
  });

  it("PIN errado devolve wrong_pin", async () => {
    await close();
    expect(await vote(F(0), M(0), voter, "0000")).toEqual({ ok: false, error: "wrong_pin" });
  });

  it("voto válido grava; repetir dá already_voted e continua um voto só", async () => {
    await close();
    expect(await vote(F(0), M(1))).toEqual({ ok: true, data: null });
    expect(await vote(F(1), M(0))).toEqual({ ok: false, error: "already_voted" });
    const c = await db.query<{ n: number }>("select count(*)::int n from votes");
    expect(c.rows[0].n).toBe(1);
  });

  it("gênero errado ou time fora do jogo dá invalid_choice", async () => {
    await close();
    expect(await vote(M(0), M(0))).toEqual({ ok: false, error: "invalid_choice" });
    expect(await vote(F(0), F(0))).toEqual({ ok: false, error: "invalid_choice" });
    expect(await vote(F(5), M(0))).toEqual({ ok: false, error: "invalid_choice" });
    expect(await vote(F(0), M(5))).toEqual({ ok: false, error: "invalid_choice" });
  });

  it("votar em si mesmo dá self_vote", async () => {
    await close();
    const v = F(0);
    await register(db, v, "5555");
    expect(await vote(v, M(0), v, "5555")).toEqual({ ok: false, error: "self_vote" });
  });

  it("nulo com elegíveis dá choice_required; nulo sem elegíveis é aceito", async () => {
    await close();
    expect(await vote(null, M(0))).toEqual({ ok: false, error: "choice_required" });
    expect(await vote(F(0), null)).toEqual({ ok: false, error: "choice_required" });
    // remove todas as mulheres dos dois times exceto a própria votante
    const v = F(0);
    await register(db, v, "5555");
    await db.exec(`update players set team_id = null where gender = 'F' and team_id in ('${teams[0]}','${teams[1]}') and id <> '${v}'`);
    expect(await vote(null, M(1), v, "5555")).toEqual({ ok: true, data: null });
  });

  it("tallies refletem o voto e my_votes devolve só os do jogador", async () => {
    await close();
    await vote(F(0), M(1));
    const other = players[3][0];
    await register(db, other, "4321");
    await vote(F(0), M(0), other, "4321");
    const s = await rpc<any>(db, "get_state");
    const t = (pid: string) => s.tallies.find((x: any) => x.match_id === m.id && x.player_id === pid)?.votes;
    expect(t(F(0))).toBe(2);
    expect(t(M(1))).toBe(1);
    expect(t(M(0))).toBe(1);
    const mine = (await rpc<Envelope<any[]>>(db, "my_votes", { p_player: voter, p_pin: "1234" })) as any;
    expect(mine.ok).toBe(true);
    expect(mine.data).toHaveLength(1);
    expect(mine.data[0]).toMatchObject({ match_id: m.id, female_player_id: F(0), male_player_id: M(1) });
    expect(typeof mine.data[0].created_at).toBe("string");
    expect(await rpc(db, "my_votes", { p_player: voter, p_pin: "0000" })).toEqual({ ok: false, error: "wrong_pin" });
  });
});

describe("MVP", () => {
  it("mvp vem vazio até revelar; admin_mvp devolve o ranking antes", async () => {
    await close();
    await vote(F(0), M(1));
    let s = await rpc<any>(db, "get_state");
    expect(s.mvp_revealed).toBe(false);
    expect(s.mvp).toEqual([]);
    const r = (await admin<any[]>(db, "admin_mvp")) as any;
    expect(r.ok).toBe(true);
    expect(r.data).toHaveLength(2);
    expect(r.data[0]).toMatchObject({ votes: 1 });
    expect(await admin(db, "admin_reveal_mvp", { p_revealed: true })).toEqual({ ok: true, data: null });
    s = await rpc<any>(db, "get_state");
    expect(s.mvp_revealed).toBe(true);
    expect(s.mvp).toHaveLength(2);
    await admin(db, "admin_reveal_mvp", { p_revealed: false });
    expect((await rpc<any>(db, "get_state")).mvp).toEqual([]);
  });
});

describe("set_crest", () => {
  it("jogador de outro time dá not_your_team; do próprio time funciona", async () => {
    expect(await rpc(db, "set_crest", { p_player: voter, p_pin: "1234", p_team: teams[0], p_crest: "x" })).toEqual({
      ok: false,
      error: "not_your_team",
    });
    expect(await rpc(db, "set_crest", { p_player: voter, p_pin: "1234", p_team: teams[2], p_crest: "x".repeat(60001) })).toEqual({
      ok: false,
      error: "crest_too_large",
    });
    expect(await rpc(db, "set_crest", { p_player: voter, p_pin: "1234", p_team: teams[2], p_crest: "https://evil.example/pixel.png" })).toEqual({
      ok: false,
      error: "invalid_input",
    });
    expect(await rpc(db, "set_crest", { p_player: voter, p_pin: "1234", p_team: teams[2], p_crest: "data:image/jpeg;base64,/9j/4AAQ" })).toEqual({
      ok: true,
      data: null,
    });
    const s = await rpc<any>(db, "get_state");
    expect(s.teams.find((t: any) => t.id === teams[2]).crest_v).toBe(1);
  });
});
