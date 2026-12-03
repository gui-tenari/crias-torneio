import { createClient } from "@supabase/supabase-js";
import { fixtureApi } from "./api.fixture";
import { ApiError, type Api } from "./apiTypes";

export { ApiError } from "./apiTypes";
export type { Api, CrestRow, GroupDraw, MvpRowApi } from "./apiTypes";

type Envelope<T> = { ok: true; data: T } | { ok: false; error: string };

function createSupabaseApi(url: string, key: string): Api {
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  // get_state e get_crests devolvem json cru; todas as outras devolvem o envelope {ok, data|error}.
  async function call<T>(name: string, args: Record<string, unknown> = {}, raw = false): Promise<T> {
    let res;
    try {
      res = await supabase.rpc(name, args);
    } catch {
      throw new ApiError("network");
    }
    const { data, error, status } = res;
    // postgrest-js devolve falha de fetch como erro com status 0; qualquer status HTTP real (404 de função ausente, 401/403) é o servidor recusando.
    if (error) throw new ApiError(status === 0 ? "network" : "server_error");
    if (raw) return data as T;
    const env = data as Envelope<T> | null;
    if (!env || typeof env !== "object") throw new ApiError("network");
    if (!env.ok) throw new ApiError(env.error);
    return env.data;
  }

  return {
    getState: () => call("get_state", {}, true),
    getCrests: () => call("get_crests", {}, true),
    register: (p, pin) => call("register", { p_player: p, p_pin: pin }),
    login: (p, pin) => call("login", { p_player: p, p_pin: pin }),
    castVote: (p, pin, match, female, male) =>
      call("cast_vote", { p_player: p, p_pin: pin, p_match: match, p_female: female, p_male: male }),
    myVotes: (p, pin) => call("my_votes", { p_player: p, p_pin: pin }),
    setCrest: (p, pin, team, crest) => call("set_crest", { p_player: p, p_pin: pin, p_team: team, p_crest: crest }),
    adminCheck: (a) => call("admin_check", { p_admin: a }),
    adminSaveTeam: (a, id, name) => call("admin_save_team", { p_admin: a, p_id: id, p_name: name }),
    adminDeleteTeam: (a, id) => call("admin_delete_team", { p_admin: a, p_id: id }),
    adminSetCrest: (a, team, crest) => call("admin_set_crest", { p_admin: a, p_team: team, p_crest: crest }),
    adminAddPlayer: (a, name, gender) => call("admin_add_player", { p_admin: a, p_name: name, p_gender: gender }),
    adminSetPlayerTeam: (a, player, team) => call("admin_set_player_team", { p_admin: a, p_player: player, p_team: team }),
    adminResetPlayer: (a, player) => call("admin_reset_player", { p_admin: a, p_player: player }),
    adminGenerateGroup: (a, draw) => call("admin_generate_group", { p_admin: a, p_pairs: draw }),
    adminResetGroup: (a) => call("admin_reset_group", { p_admin: a }),
    adminSetMatch: (a, match, status, scoreA, scoreB) =>
      call("admin_set_match", { p_admin: a, p_match: match, p_status: status, p_score_a: scoreA, p_score_b: scoreB }),
    adminMoveMatch: (a, match, dir) => call("admin_move_match", { p_admin: a, p_match: match, p_dir: dir }),
    adminGenerateBracket: (a, ouro, prata) => call("admin_generate_bracket", { p_admin: a, p_ouro: ouro, p_prata: prata }),
    adminResetBracket: (a) => call("admin_reset_bracket", { p_admin: a }),
    adminMvp: (a) => call("admin_mvp", { p_admin: a }),
    adminRevealMvp: (a, revealed) => call("admin_reveal_mvp", { p_admin: a, p_revealed: revealed }),
  };
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

export const api: Api = url ? createSupabaseApi(url, key ?? "") : fixtureApi;
