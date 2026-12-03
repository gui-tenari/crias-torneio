import type { Gender, MyVote, State, Status } from "./types";

export class ApiError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = "ApiError";
    this.code = code;
  }
}

/** Sorteio da 1ª fase: os 4 times de cada grupo e a fila de jogos (todos contra todos dentro do grupo). */
export type GroupDraw = { a: string[]; b: string[]; pairs: [string, string][] };
export type CrestRow = { team_id: string; crest: string };
export type MvpRowApi = { player_id: string; votes: number };

export interface Api {
  getState(): Promise<State>;
  getCrests(): Promise<CrestRow[]>;
  register(playerId: string, pin: string): Promise<void>;
  login(playerId: string, pin: string): Promise<void>;
  castVote(playerId: string, pin: string, matchId: string, femaleId: string | null, maleId: string | null): Promise<void>;
  myVotes(playerId: string, pin: string): Promise<MyVote[]>;
  setCrest(playerId: string, pin: string, teamId: string, crest: string): Promise<void>;
  adminCheck(adminPin: string): Promise<void>;
  adminSaveTeam(adminPin: string, id: string | null, name: string): Promise<string>;
  adminDeleteTeam(adminPin: string, id: string): Promise<void>;
  adminSetCrest(adminPin: string, teamId: string, crest: string): Promise<void>;
  adminAddPlayer(adminPin: string, name: string, gender: Gender): Promise<string>;
  adminSetPlayerTeam(adminPin: string, playerId: string, teamId: string | null): Promise<void>;
  adminResetPlayer(adminPin: string, playerId: string): Promise<void>;
  adminGenerateGroup(adminPin: string, draw: GroupDraw): Promise<void>;
  adminResetGroup(adminPin: string): Promise<void>;
  adminSetMatch(adminPin: string, matchId: string, status: Status, scoreA: number | null, scoreB: number | null): Promise<void>;
  adminMoveMatch(adminPin: string, matchId: string, dir: -1 | 1): Promise<void>;
  adminGenerateBracket(adminPin: string, ouro: string[], prata: string[]): Promise<void>;
  adminResetBracket(adminPin: string): Promise<void>;
  adminMvp(adminPin: string): Promise<MvpRowApi[]>;
  adminRevealMvp(adminPin: string, revealed: boolean): Promise<void>;
}
