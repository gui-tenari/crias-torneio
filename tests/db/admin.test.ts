import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, allPairs, freshDb, matchesBySeq, register, rpc, seedTeams, type Envelope } from "./helpers";

let db: PGlite;
let teams: string[];
let players: string[][];
beforeEach(async () => {
  db = await freshDb();
  ({ teams, players } = await seedTeams(db));
});

const genGroup = () => admin(db, "admin_generate_group", { p_pairs: JSON.stringify(allPairs(teams)) });
const setMatch = (id: string, status: string, a: number | null, b: number | null) =>
  admin(db, "admin_set_match", { p_match: id, p_status: status, p_score_a: a, p_score_b: b });

async function closeGroup() {
  await genGroup();
  for (const m of await matchesBySeq(db)) await setMatch(m.id, "encerrado", 21, 15);
}

describe("PIN de organizador", () => {
  it("toda função admin_* com PIN errado dá wrong_admin_pin", async () => {
    const id = "00000000-0000-0000-0000-000000000000";
    const calls: [string, Record<string, unknown>][] = [
      ["admin_check", {}],
      ["admin_save_team", { p_id: null, p_name: "X" }],
      ["admin_delete_team", { p_id: id }],
      ["admin_set_crest", { p_team: id, p_crest: "x" }],
      ["admin_add_player", { p_name: "X", p_gender: "F" }],
      ["admin_set_player_team", { p_player: id, p_team: null }],
      ["admin_reset_player", { p_player: id }],
      ["admin_generate_group", { p_pairs: "[]" }],
      ["admin_reset_group", {}],
      ["admin_set_match", { p_match: id, p_status: "agendado", p_score_a: null, p_score_b: null }],
      ["admin_move_match", { p_match: id, p_dir: 1 }],
      ["admin_generate_bracket", { p_ouro: [], p_prata: [] }],
      ["admin_reset_bracket", {}],
      ["admin_mvp", {}],
      ["admin_reveal_mvp", { p_revealed: true }],
    ];
    for (const [name, args] of calls) {
      await db.exec("update settings set admin_failed = 0, admin_locked_until = null");
      expect(await admin(db, name, args, "0000"), name).toEqual({ ok: false, error: "wrong_admin_pin" });
    }
  });

  it("5 erros bloqueiam e o contador persiste", async () => {
    for (let i = 0; i < 5; i++) expect(await admin(db, "admin_check", {}, "1")).toEqual({ ok: false, error: "wrong_admin_pin" });
    expect(await admin(db, "admin_check")).toEqual({ ok: false, error: "locked" });
    await db.exec("update settings set admin_locked_until = now() - interval '1 minute'");
    expect(await admin(db, "admin_check")).toEqual({ ok: true, data: null });
  });
});

describe("times e jogadores", () => {
  it("cria, renomeia e limita a 8 times", async () => {
    await db.exec("delete from votes; delete from players; delete from teams");
    const ids: string[] = [];
    for (let i = 0; i < 8; i++) {
      const r = (await admin<string>(db, "admin_save_team", { p_id: null, p_name: `T${i}` })) as any;
      expect(r.ok).toBe(true);
      ids.push(r.data);
    }
    expect(await admin(db, "admin_save_team", { p_id: null, p_name: "T9" })).toEqual({ ok: false, error: "too_many_teams" });
    expect(await admin(db, "admin_save_team", { p_id: ids[0], p_name: "  " })).toEqual({ ok: false, error: "name_required" });
    expect(await admin(db, "admin_save_team", { p_id: ids[0], p_name: "Novo" })).toEqual({ ok: true, data: ids[0] });
    const s = await rpc<any>(db, "get_state");
    expect(s.teams.map((t: any) => t.name)).toContain("Novo");
  });

  it("adiciona jogador, move de time e remove do time", async () => {
    expect(await admin(db, "admin_add_player", { p_name: " ", p_gender: "F" })).toEqual({ ok: false, error: "name_required" });
    const r = (await admin<string>(db, "admin_add_player", { p_name: "Extra", p_gender: "M" })) as any;
    expect(r.ok).toBe(true);
    await admin(db, "admin_set_player_team", { p_player: r.data, p_team: teams[0] });
    let s = await rpc<any>(db, "get_state");
    expect(s.players.find((x: any) => x.id === r.data).team_id).toBe(teams[0]);
    await admin(db, "admin_set_player_team", { p_player: r.data, p_team: null });
    s = await rpc<any>(db, "get_state");
    expect(s.players.find((x: any) => x.id === r.data).team_id).toBeNull();
  });

  it("não apaga time com jogos; apaga time sem jogos", async () => {
    await genGroup();
    expect(await admin(db, "admin_delete_team", { p_id: teams[0] })).toEqual({ ok: false, error: "team_has_matches" });
    await admin(db, "admin_reset_group");
    expect(await admin(db, "admin_delete_team", { p_id: teams[0] })).toEqual({ ok: true, data: null });
    const s = await rpc<any>(db, "get_state");
    expect(s.teams).toHaveLength(7);
    expect(s.players.filter((p: any) => p.team_id === null)).toHaveLength(4);
  });

  it("brasão: 60001 caracteres dá crest_too_large; válido sobe crest_v", async () => {
    expect(await admin(db, "admin_set_crest", { p_team: teams[0], p_crest: "x".repeat(60001) })).toEqual({ ok: false, error: "crest_too_large" });
    expect(await admin(db, "admin_set_crest", { p_team: teams[0], p_crest: "x".repeat(60000) })).toEqual({ ok: true, data: null });
    await admin(db, "admin_set_crest", { p_team: teams[0], p_crest: "data:abc" });
    const s = await rpc<any>(db, "get_state");
    expect(s.teams.find((t: any) => t.id === teams[0]).crest_v).toBe(2);
    expect(await rpc(db, "get_crests")).toEqual([{ team_id: teams[0], crest: "data:abc" }]);
  });

  it("admin_reset_player permite novo register e mantém os votos", async () => {
    const voter = players[0][0];
    await register(db, voter, "1111");
    await genGroup();
    const m = (await matchesBySeq(db))[0];
    await setMatch(m.id, "encerrado", 21, 10);
    const v = await rpc<Envelope>(db, "cast_vote", {
      p_player: voter, p_pin: "1111", p_match: m.id, p_female: players[0][1], p_male: players[0][2],
    });
    expect(v.ok).toBe(true);
    await db.exec(`update players set failed_attempts = 3 where id = '${voter}'`);
    expect(await admin(db, "admin_reset_player", { p_player: voter })).toEqual({ ok: true, data: null });
    expect(await register(db, voter, "2222")).toEqual({ ok: true, data: null });
    const c = await db.query<{ n: number }>("select count(*)::int n from votes");
    expect(c.rows[0].n).toBe(1);
  });
});

describe("1ª fase", () => {
  it("exige 8 times, grava seq 1..28 e recusa segunda geração", async () => {
    await db.exec(`delete from players where team_id = '${teams[7]}'; delete from teams where id = '${teams[7]}'`);
    expect(await genGroup()).toEqual({ ok: false, error: "need_8_teams" });
    ({ teams, players } = await (async () => {
      await db.exec("delete from players; delete from teams");
      return seedTeams(db);
    })());
    expect(await genGroup()).toEqual({ ok: true, data: null });
    const ms = await matchesBySeq(db);
    expect(ms.map((m) => m.seq)).toEqual(Array.from({ length: 28 }, (_, i) => i + 1));
    expect(ms.every((m) => m.phase === "grupo" && m.stage === "grupo" && m.status === "agendado")).toBe(true);
    expect(await genGroup()).toEqual({ ok: false, error: "group_exists" });
  });

  it("reset_group funciona enquanto tudo agendado e dá group_started depois", async () => {
    await genGroup();
    expect(await admin(db, "admin_reset_group")).toEqual({ ok: true, data: null });
    expect(await matchesBySeq(db)).toHaveLength(0);
    await genGroup();
    const m = (await matchesBySeq(db))[0];
    await setMatch(m.id, "ao_vivo", 0, 0);
    expect(await admin(db, "admin_reset_group")).toEqual({ ok: false, error: "group_started" });
  });

  it("set_match: empate, placar ausente e times ausentes", async () => {
    await genGroup();
    const m = (await matchesBySeq(db))[0];
    expect(await setMatch(m.id, "encerrado", 21, 21)).toEqual({ ok: false, error: "tie_not_allowed" });
    expect(await setMatch(m.id, "encerrado", null, 3)).toEqual({ ok: false, error: "score_required" });
    expect(await setMatch(m.id, "encerrado", 21, 19)).toEqual({ ok: true, data: null });
    await db.exec(`insert into matches (phase, stage, seq) values ('ouro','final',99)`);
    const f = (await matchesBySeq(db)).find((x) => x.seq === 99)!;
    expect(await setMatch(f.id, "ao_vivo", 0, 0)).toEqual({ ok: false, error: "teams_missing" });
  });

  it("move_match troca seq entre agendados e recusa com encerrado", async () => {
    await genGroup();
    const [m1, m2, m3] = await matchesBySeq(db);
    expect(await admin(db, "admin_move_match", { p_match: m2.id, p_dir: -1 })).toEqual({ ok: true, data: null });
    const after = await matchesBySeq(db);
    expect([after[0].id, after[1].id]).toEqual([m2.id, m1.id]);
    await setMatch(m3.id, "encerrado", 21, 10);
    expect(await admin(db, "admin_move_match", { p_match: m1.id, p_dir: 1 })).toEqual({ ok: false, error: "cannot_move" });
    expect(await admin(db, "admin_move_match", { p_match: m2.id, p_dir: -1 })).toEqual({ ok: false, error: "cannot_move" });
  });
});

describe("2ª fase", () => {
  const ouro = () => [teams[0], teams[1], teams[2], teams[3]];
  const prata = () => [teams[4], teams[5], teams[6], teams[7]];
  const genBracket = () => admin(db, "admin_generate_bracket", { p_ouro: ouro(), p_prata: prata() });

  it("gerar antes do fim da 1ª fase dá group_not_finished", async () => {
    await genGroup();
    expect(await genBracket()).toEqual({ ok: false, error: "group_not_finished" });
  });

  it("cria 8 jogos seq 29..36 na ordem fixada; semi1 = 1x4, semi2 = 2x3", async () => {
    await closeGroup();
    expect(await genBracket()).toEqual({ ok: true, data: null });
    expect(await genBracket()).toEqual({ ok: false, error: "bracket_exists" });
    const ms = (await matchesBySeq(db)).filter((m) => m.seq >= 29);
    expect(ms.map((m) => [m.seq, m.phase, m.stage])).toEqual([
      [29, "prata", "semi1"], [30, "prata", "semi2"], [31, "ouro", "semi1"], [32, "ouro", "semi2"],
      [33, "prata", "terceiro"], [34, "ouro", "terceiro"], [35, "prata", "final"], [36, "ouro", "final"],
    ]);
    expect([ms[2].team_a, ms[2].team_b]).toEqual([teams[0], teams[3]]);
    expect([ms[3].team_a, ms[3].team_b]).toEqual([teams[1], teams[2]]);
    expect([ms[0].team_a, ms[0].team_b]).toEqual([teams[4], teams[7]]);
    expect([ms[1].team_a, ms[1].team_b]).toEqual([teams[5], teams[6]]);
  });

  it("encerrar as duas semis do ouro preenche final e 3º; prata fica vazia; reabrir refaz", async () => {
    await closeGroup();
    await genBracket();
    const get = async () => (await matchesBySeq(db)).filter((x) => x.seq >= 29);
    let ms = await get();
    const [s1, s2] = [ms[2], ms[3]];
    await setMatch(s1.id, "encerrado", 25, 20); // teams[0] vence
    ms = await get();
    expect(ms[7].team_a).toBeNull();
    await setMatch(s2.id, "encerrado", 18, 25); // teams[2] vence
    ms = await get();
    expect([ms[7].team_a, ms[7].team_b]).toEqual([teams[0], teams[2]]);
    expect([ms[5].team_a, ms[5].team_b]).toEqual([teams[3], teams[1]]);
    expect([ms[6].team_a, ms[6].team_b]).toEqual([null, null]);
    await setMatch(s2.id, "encerrado", 25, 18); // correção: teams[1] vence
    ms = await get();
    expect([ms[7].team_a, ms[7].team_b]).toEqual([teams[0], teams[1]]);
    await setMatch(s2.id, "agendado", null, null);
    ms = await get();
    expect([ms[7].team_a, ms[7].team_b]).toEqual([null, null]);
  });

  it("não refaz a final se ela já saiu de agendado", async () => {
    await closeGroup();
    await genBracket();
    const bracket = async () => (await matchesBySeq(db)).filter((x) => x.seq >= 29);
    const ms = await bracket();
    await setMatch(ms[2].id, "encerrado", 25, 20);
    await setMatch(ms[3].id, "encerrado", 25, 20);
    const fin = (await bracket())[7];
    expect([fin.team_a, fin.team_b]).toEqual([teams[0], teams[1]]);
    await setMatch(fin.id, "ao_vivo", 0, 0);
    await setMatch(ms[3].id, "encerrado", 20, 25);
    const after = (await bracket())[7];
    expect([after.team_a, after.team_b]).toEqual([fin.team_a, fin.team_b]);
  });

  it("reset_bracket funciona sem encerrado e dá bracket_started depois", async () => {
    await closeGroup();
    await genBracket();
    expect(await admin(db, "admin_reset_bracket")).toEqual({ ok: true, data: null });
    expect((await matchesBySeq(db)).filter((m) => m.seq >= 29)).toHaveLength(0);
    await genBracket();
    const ms = await matchesBySeq(db);
    expect(ms[28].seq).toBe(29);
    await setMatch(ms[28].id, "encerrado", 25, 20);
    expect(await admin(db, "admin_reset_bracket")).toEqual({ ok: false, error: "bracket_started" });
  });
});
