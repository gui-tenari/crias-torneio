import { buildGroupQueue } from "./lib/queue";
import { ApiError, type Api } from "./apiTypes";
import type { Gender, Match, MyVote, Player, State, Status, Team } from "./types";

// Estado em memória para desenvolver e testar sem banco. Imita as regras de erro básicas das funções SQL.

const TEAM_NAMES = [
  "Areia Quente", "Maré Alta", "Onda Verde", "Sol Poente",
  "Coco Gelado", "Pé na Areia", "Saque Viagem", "Bloqueio Total",
];
const FEMALE = [
  "Marina Costa", "Juliana Prado", "Camila Duarte", "Beatriz Lemos", "Larissa Matos", "Fernanda Rocha",
  "Aline Barros", "Renata Vidal", "Carolina Neves", "Patrícia Souza", "Bruna Teixeira", "Letícia Freitas",
  "Gabriela Pinto", "Amanda Ribeiro", "Daniela Campos", "Priscila Moura",
];
const MALE = [
  "Rafael Andrade", "Thiago Moreira", "Bruno Carvalho", "Felipe Azevedo", "Lucas Batista", "Diego Nogueira",
  "Gustavo Ramos", "André Cardoso", "Rodrigo Farias", "Matheus Lopes", "Vinícius Gomes", "Leandro Pires",
  "Caio Medeiros", "Henrique Dias", "Eduardo Santana", "Marcelo Bastos",
];

// Brasão de exemplo para um time, para exercitar os dois caminhos do componente Crest.
const SAMPLE_CREST =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#ffbc7d"/><circle cx="50" cy="50" r="36" fill="#225657"/><path d="M20 60 Q50 30 80 60" stroke="#a0ff0f" stroke-width="8" fill="none"/></svg>`,
  );

type Vote = { match_id: string; voter_id: string; female: string | null; male: string | null; created_at: string };

type World = {
  teams: Team[];
  players: Player[];
  matches: Match[];
  votes: Vote[];
  crests: Record<string, string>;
  pins: Record<string, string>;
  attempts: Record<string, { fails: number; lockedUntil: number }>;
  mvpRevealed: boolean;
  adminPin: string;
  seq: number;
};

export function buildFixtureWorld(): World {
  const teams: Team[] = TEAM_NAMES.map((name, i) => ({ id: `t${i + 1}`, name, crest_v: i === 0 ? 1 : 0, grp: i < 4 ? "A" : "B" }));
  const players: Player[] = [];
  teams.forEach((t, i) => {
    for (const [list, gender] of [[FEMALE, "F"], [MALE, "M"]] as const) {
      for (let k = 0; k < 2; k++) {
        players.push({
          id: `p${players.length + 1}`,
          name: list[i * 2 + k],
          gender,
          team_id: t.id,
          registered: false,
        });
      }
    }
  });

  const pins: Record<string, string> = {};
  for (const p of players.slice(0, 3)) {
    p.registered = true;
    pins[p.id] = "1234";
  }

  const ids = teams.map((t) => t.id);
  const queue = buildGroupQueue(ids.slice(0, 4), ids.slice(4));
  const matches: Match[] = queue.map(([a, b], i) => {
    const m: Match = {
      id: `m${i + 1}`, phase: "grupo", stage: "grupo", seq: i + 1,
      team_a: a, team_b: b, score_a: null, score_b: null, status: "agendado",
    };
    if (i < 10) {
      const aWins = i % 3 !== 0;
      const loser = 9 + ((i * 3) % 10);
      m.status = "encerrado";
      m.score_a = aWins ? 21 : loser;
      m.score_b = aWins ? loser : 21;
    } else if (i === 10) {
      m.status = "ao_vivo";
      m.score_a = 9;
      m.score_b = 7;
    }
    return m;
  });

  const world: World = {
    teams, players, matches, votes: [], crests: { t1: SAMPLE_CREST }, pins,
    attempts: {}, mvpRevealed: false, adminPin: "organiza9999", seq: 1,
  };

  for (const m of matches.slice(0, 6)) {
    const voters = players.filter((p) => p.team_id !== m.team_a && p.team_id !== m.team_b).slice(0, 3);
    voters.forEach((voter, k) => {
      const team = (m.score_a ?? 0) > (m.score_b ?? 0) ? m.team_a : m.team_b;
      const other = team === m.team_a ? m.team_b : m.team_a;
      const pick = (g: Gender, t: string | null, n: number) => players.filter((p) => p.team_id === t && p.gender === g)[n];
      world.votes.push({
        match_id: m.id,
        voter_id: voter.id,
        female: pick("F", k === 2 ? other : team, k % 2)?.id ?? null,
        male: pick("M", k === 2 ? other : team, 0)?.id ?? null,
        created_at: new Date(Date.UTC(2026, 11, 5, 10, k)).toISOString(),
      });
    });
  }
  return world;
}

function tallyVotes(w: World) {
  const counts = new Map<string, number>();
  for (const v of w.votes) {
    for (const pid of [v.female, v.male]) {
      if (pid) counts.set(`${v.match_id}|${pid}`, (counts.get(`${v.match_id}|${pid}`) ?? 0) + 1);
    }
  }
  return [...counts].map(([k, votes]) => {
    const [match_id, player_id] = k.split("|");
    return { match_id, player_id, votes };
  });
}

function mvpRanking(w: World) {
  const totals = new Map<string, number>();
  for (const t of tallyVotes(w)) totals.set(t.player_id, (totals.get(t.player_id) ?? 0) + t.votes);
  return [...totals].map(([player_id, votes]) => ({ player_id, votes })).sort((a, b) => b.votes - a.votes);
}

export function fixtureState(w: World): State {
  return structuredClone({
    teams: w.teams,
    players: w.players,
    matches: [...w.matches].sort((a, b) => a.seq - b.seq),
    tallies: tallyVotes(w),
    mvp_revealed: w.mvpRevealed,
    mvp: w.mvpRevealed ? mvpRanking(w) : [],
  });
}

export function createFixtureApi(world: World = buildFixtureWorld()): Api {
  const w = world;
  const player = (id: string) => w.players.find((p) => p.id === id);
  const match = (id: string) => w.matches.find((m) => m.id === id);

  function login(playerId: string, pin: string) {
    const p = player(playerId);
    if (!p) throw new ApiError("not_found");
    if (!p.registered) throw new ApiError("not_registered");
    const att = (w.attempts[playerId] ??= { fails: 0, lockedUntil: 0 });
    if (att.lockedUntil > Date.now()) throw new ApiError("locked");
    if (w.pins[playerId] !== pin) {
      att.fails++;
      if (att.fails >= 5) {
        att.fails = 0;
        att.lockedUntil = Date.now() + 10 * 60_000;
      }
      throw new ApiError("wrong_pin");
    }
    att.fails = 0;
    return p;
  }

  const admin = (pin: string) => {
    if (pin !== w.adminPin) throw new ApiError("wrong_admin_pin");
  };

  // Semis encerradas alimentam final (vencedores) e 3º lugar (perdedores) enquanto ainda estão agendados.
  function refillFinals(phase: "ouro" | "prata") {
    const get = (stage: string) => w.matches.find((m) => m.phase === phase && m.stage === stage);
    const [s1, s2, fin, third] = [get("semi1"), get("semi2"), get("final"), get("terceiro")];
    if (!s1 || !s2 || !fin || !third) return;
    if (fin.status !== "agendado" || third.status !== "agendado") return;
    const done = s1.status === "encerrado" && s2.status === "encerrado";
    const winner = (m: Match) => ((m.score_a ?? 0) > (m.score_b ?? 0) ? m.team_a : m.team_b);
    const loser = (m: Match) => ((m.score_a ?? 0) > (m.score_b ?? 0) ? m.team_b : m.team_a);
    fin.team_a = done ? winner(s1) : null;
    fin.team_b = done ? winner(s2) : null;
    third.team_a = done ? loser(s1) : null;
    third.team_b = done ? loser(s2) : null;
  }

  return {
    async getState() {
      return fixtureState(w);
    },
    async getCrests() {
      return Object.entries(w.crests).map(([team_id, crest]) => ({ team_id, crest }));
    },
    async register(playerId, pin) {
      const p = player(playerId);
      if (!p) throw new ApiError("not_found");
      if (!/^[0-9]{4}$/.test(pin)) throw new ApiError("invalid_pin");
      if (p.registered) throw new ApiError("already_registered");
      p.registered = true;
      w.pins[playerId] = pin;
    },
    async login(playerId, pin) {
      login(playerId, pin);
    },
    async castVote(playerId, pin, matchId, femaleId, maleId) {
      login(playerId, pin);
      const m = match(matchId);
      if (!m || m.status !== "encerrado") throw new ApiError("match_not_finished");
      if (w.votes.some((v) => v.match_id === matchId && v.voter_id === playerId)) throw new ApiError("already_voted");
      for (const [gender, chosen] of [["F", femaleId], ["M", maleId]] as const) {
        const eligible = w.players.filter(
          (p) => p.gender === gender && (p.team_id === m.team_a || p.team_id === m.team_b) && p.id !== playerId,
        );
        if (chosen === null) {
          if (eligible.length > 0) throw new ApiError("choice_required");
          continue;
        }
        if (chosen === playerId) throw new ApiError("self_vote");
        if (!eligible.some((p) => p.id === chosen)) throw new ApiError("invalid_choice");
      }
      w.votes.push({ match_id: matchId, voter_id: playerId, female: femaleId, male: maleId, created_at: new Date().toISOString() });
    },
    async myVotes(playerId, pin): Promise<MyVote[]> {
      login(playerId, pin);
      return w.votes
        .filter((v) => v.voter_id === playerId)
        .map((v) => ({ match_id: v.match_id, female_player_id: v.female, male_player_id: v.male, created_at: v.created_at }));
    },
    async setCrest(playerId, pin, teamId, crest) {
      const p = login(playerId, pin);
      if (p.team_id !== teamId) throw new ApiError("not_your_team");
      if (crest.length > 60000) throw new ApiError("crest_too_large");
      if (!crest.startsWith("data:image/")) throw new ApiError("invalid_input");
      w.crests[teamId] = crest;
      w.teams.find((t) => t.id === teamId)!.crest_v++;
    },
    async adminCheck(pin) {
      admin(pin);
    },
    async adminSaveTeam(pin, id, name) {
      admin(pin);
      if (!name.trim()) throw new ApiError("name_required");
      if (id) {
        const t = w.teams.find((x) => x.id === id);
        if (!t) throw new ApiError("not_found");
        t.name = name.trim();
        return id;
      }
      if (w.teams.length >= 8) throw new ApiError("too_many_teams");
      const created: Team = { id: `t${++w.seq}x`, name: name.trim(), crest_v: 0, grp: null };
      w.teams.push(created);
      return created.id;
    },
    async adminDeleteTeam(pin, id) {
      admin(pin);
      if (w.matches.some((m) => m.team_a === id || m.team_b === id)) throw new ApiError("team_has_matches");
      w.teams = w.teams.filter((t) => t.id !== id);
      for (const p of w.players) if (p.team_id === id) p.team_id = null;
    },
    async adminSetCrest(pin, teamId, crest) {
      admin(pin);
      if (crest.length > 60000) throw new ApiError("crest_too_large");
      if (!crest.startsWith("data:image/")) throw new ApiError("invalid_input");
      w.crests[teamId] = crest;
      const t = w.teams.find((x) => x.id === teamId);
      if (t) t.crest_v++;
    },
    async adminAddPlayer(pin, name, gender) {
      admin(pin);
      if (!name.trim()) throw new ApiError("name_required");
      if (gender !== "F" && gender !== "M") throw new ApiError("invalid_input");
      const p: Player = { id: `p${++w.seq}x`, name: name.trim(), gender, team_id: null, registered: false };
      w.players.push(p);
      return p.id;
    },
    async adminSetPlayerTeam(pin, playerId, teamId) {
      admin(pin);
      const p = player(playerId);
      if (!p) throw new ApiError("not_found");
      p.team_id = teamId;
    },
    async adminResetPlayer(pin, playerId) {
      admin(pin);
      const p = player(playerId);
      if (!p) throw new ApiError("not_found");
      p.registered = false;
      delete w.pins[playerId];
      delete w.attempts[playerId];
    },
    async adminGenerateGroup(pin, draw) {
      admin(pin);
      if (w.teams.length !== 8) throw new ApiError("need_8_teams");
      if (w.matches.some((m) => m.phase === "grupo")) throw new ApiError("group_exists");
      // Espelha o servidor: dois grupos de 4 cobrindo os 8 times e 12 pares distintos, sempre dentro do mesmo grupo.
      const known = new Set(w.teams.map((t) => t.id));
      const { a, b, pairs } = draw ?? ({} as Partial<typeof draw>);
      const groupsOk =
        Array.isArray(a) && Array.isArray(b) && a.length === 4 && b.length === 4 &&
        new Set([...a, ...b]).size === 8 && [...a, ...b].every((id) => known.has(id));
      if (!groupsOk || !Array.isArray(pairs)) throw new ApiError("invalid_input");
      const same = (x: string, y: string) => (a!.includes(x) && a!.includes(y)) || (b!.includes(x) && b!.includes(y));
      const valid =
        pairs.length === 12 &&
        pairs.every((p) => Array.isArray(p) && p.length === 2 && p[0] !== p[1] && same(p[0], p[1]));
      if (!valid || new Set(pairs.map(([x, y]) => [x, y].sort().join("|"))).size !== 12) throw new ApiError("invalid_input");
      for (const t of w.teams) t.grp = a!.includes(t.id) ? "A" : "B";
      pairs.forEach(([x, y], i) => {
        w.matches.push({
          id: `m${++w.seq}g`, phase: "grupo", stage: "grupo", seq: i + 1,
          team_a: x, team_b: y, score_a: null, score_b: null, status: "agendado",
        });
      });
    },
    async adminResetGroup(pin) {
      admin(pin);
      const group = w.matches.filter((m) => m.phase === "grupo");
      if (w.matches.some((m) => m.phase !== "grupo")) throw new ApiError("bracket_exists");
      if (group.some((m) => m.status !== "agendado")) throw new ApiError("group_started");
      w.matches = w.matches.filter((m) => m.phase !== "grupo");
      for (const t of w.teams) t.grp = null;
    },
    async adminSetMatch(pin, matchId, status: Status, scoreA, scoreB) {
      admin(pin);
      if (!["agendado", "ao_vivo", "encerrado"].includes(status)) throw new ApiError("invalid_input");
      const m = match(matchId);
      if (!m) throw new ApiError("invalid_input");
      if (status !== "agendado" && (m.team_a == null || m.team_b == null)) throw new ApiError("teams_missing");
      if (status === "encerrado") {
        if (scoreA == null || scoreB == null) throw new ApiError("score_required");
        if (scoreA === scoreB) throw new ApiError("tie_not_allowed");
      }
      m.status = status;
      m.score_a = status === "agendado" ? null : scoreA;
      m.score_b = status === "agendado" ? null : scoreB;
      if (m.stage === "semi1" || m.stage === "semi2") refillFinals(m.phase as "ouro" | "prata");
    },
    async adminMoveMatch(pin, matchId, dir) {
      admin(pin);
      if (dir !== -1 && dir !== 1) throw new ApiError("invalid_input");
      const m = match(matchId);
      const neighbor = m && w.matches.find((x) => x.seq === m.seq + dir);
      // Ouro e prata trocam entre si (a ordem da 2ª fase é uma fila só); 1ª fase e 2ª fase não se misturam.
      const kind = (x: Match) => (x.phase === "grupo" ? "grupo" : "mata-mata");
      if (!m || !neighbor || m.status !== "agendado" || neighbor.status !== "agendado" || kind(m) !== kind(neighbor)) {
        throw new ApiError("cannot_move");
      }
      [m.seq, neighbor.seq] = [neighbor.seq, m.seq];
    },
    async adminGenerateBracket(pin, ouro, prata) {
      admin(pin);
      const group = w.matches.filter((m) => m.phase === "grupo");
      if (group.length !== 12 || group.some((m) => m.status !== "encerrado")) throw new ApiError("group_not_finished");
      if (w.matches.some((m) => m.phase !== "grupo")) throw new ApiError("bracket_exists");
      const ids = [...ouro, ...prata];
      const known = new Set(w.teams.map((t) => t.id));
      if (ouro.length !== 4 || prata.length !== 4 || new Set(ids).size !== 8 || !ids.every((id) => known.has(id))) {
        throw new ApiError("invalid_input");
      }
      const mk = (phase: "ouro" | "prata", stage: Match["stage"], a: string | null, b: string | null): Match => ({
        id: `m${++w.seq}b`, phase, stage, seq: 0, team_a: a, team_b: b, score_a: null, score_b: null, status: "agendado",
      });
      const order = [
        mk("prata", "semi1", prata[0], prata[3]), mk("prata", "semi2", prata[1], prata[2]),
        mk("ouro", "semi1", ouro[0], ouro[3]), mk("ouro", "semi2", ouro[1], ouro[2]),
        mk("prata", "terceiro", null, null), mk("ouro", "terceiro", null, null),
        mk("prata", "final", null, null), mk("ouro", "final", null, null),
      ];
      const base = Math.max(...w.matches.map((m) => m.seq));
      order.forEach((m, i) => {
        m.seq = base + 1 + i;
        w.matches.push(m);
      });
    },
    async adminResetBracket(pin) {
      admin(pin);
      const second = w.matches.filter((m) => m.phase !== "grupo");
      if (second.some((m) => m.status === "encerrado")) throw new ApiError("bracket_started");
      w.matches = w.matches.filter((m) => m.phase === "grupo");
    },
    async adminMvp(pin) {
      admin(pin);
      return mvpRanking(w);
    },
    async adminRevealMvp(pin, revealed) {
      admin(pin);
      w.mvpRevealed = revealed;
    },
  };
}

export const fixtureApi: Api = createFixtureApi();
