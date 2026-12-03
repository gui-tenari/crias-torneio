import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const ADMIN = "organiza9999";

export const schemaSql = () => readFileSync(resolve(process.cwd(), "supabase/schema.sql"), "utf8");

export type Envelope<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

export async function freshDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    do $$ begin
      if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
      if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    end $$;
    -- imitate Supabase, which grants new tables and functions to anon/authenticated by default
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
  `);
  await db.exec(schemaSql());
  await db.exec(
    `update settings set admin_hash = encode(sha256(convert_to('admin:' || '${ADMIN}', 'utf8')), 'hex');`,
  );
  return db;
}

export async function rpc<T = unknown>(
  db: PGlite,
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const keys = Object.keys(args);
  const params = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
  const values = keys.map((k) => args[k]);
  await db.exec("set role anon");
  try {
    const res = await db.query<{ r: T }>(`select ${name}(${params}) as r`, values);
    return res.rows[0].r;
  } finally {
    await db.exec("reset role");
  }
}

export const admin = <T = unknown>(
  db: PGlite,
  name: string,
  args: Record<string, unknown> = {},
  pin = ADMIN,
) => rpc<Envelope<T>>(db, name, { p_admin: pin, ...args });

/** 8 teams with 2 F and 2 M each. players[i] = [F1, F2, M1, M2] of teams[i]. */
export async function seedTeams(db: PGlite): Promise<{ teams: string[]; players: string[][] }> {
  const teams: string[] = [];
  const players: string[][] = [];
  for (let i = 1; i <= 8; i++) {
    const t = await db.query<{ id: string }>(`insert into teams (name) values ($1) returning id`, [`Time ${i}`]);
    const tid = t.rows[0].id;
    teams.push(tid);
    const row: string[] = [];
    for (const [n, g] of [["F1", "F"], ["F2", "F"], ["M1", "M"], ["M2", "M"]]) {
      const p = await db.query<{ id: string }>(
        `insert into players (name, gender, team_id) values ($1, $2, $3) returning id`,
        [`T${i} ${n}`, g, tid],
      );
      row.push(p.rows[0].id);
    }
    players.push(row);
  }
  return { teams, players };
}

export function allPairs(teams: string[]): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < teams.length; i++) for (let j = i + 1; j < teams.length; j++) out.push([teams[i], teams[j]]);
  return out;
}

// Sorteio usado nos testes: times 0-3 no grupo A, 4-7 no B, todos contra todos dentro do grupo.
export function groupDraw(teams: string[]) {
  const a = teams.slice(0, 4);
  const b = teams.slice(4, 8);
  return { a, b, pairs: [...allPairs(a), ...allPairs(b)] };
}

export async function matchesBySeq(db: PGlite) {
  const r = await db.query<{
    id: string; seq: number; phase: string; stage: string;
    team_a: string | null; team_b: string | null; status: string;
  }>(`select id, seq, phase, stage, team_a, team_b, status from matches order by seq`);
  return r.rows;
}

export const register = (db: PGlite, player: string, pin: string) =>
  rpc<Envelope>(db, "register", { p_player: player, p_pin: pin });
