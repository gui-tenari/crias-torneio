import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { ApiError } from "./apiTypes";
import type { State } from "./types";

const POLL_MS = 20_000;
// Com jogo ao vivo o placar muda ponto a ponto, então a busca fica mais frequente.
const LIVE_POLL_MS = 4_000;

export function useTournament(): {
  state: State | null;
  crests: Record<string, string>;
  offline: boolean;
  /** O servidor respondeu mas recusou (schema ausente ou sem permissão): não é problema de conexão. */
  serverError: boolean;
  refresh(): Promise<void>;
} {
  const [state, setState] = useState<State | null>(null);
  const [crests, setCrests] = useState<Record<string, string>>({});
  const [offline, setOffline] = useState(false);
  const [serverError, setServerError] = useState(false);
  const crestKey = useRef("");
  const live = useRef(false);
  const lastFetch = useRef(0);

  const refresh = useCallback(async () => {
    let next: State;
    lastFetch.current = Date.now();
    try {
      next = await api.getState();
    } catch (err) {
      setOffline(true);
      setServerError(err instanceof ApiError && err.code === "server_error");
      return;
    }
    setState(next);
    live.current = next.matches.some((m) => m.status === "ao_vivo");
    setOffline(false);
    setServerError(false);

    const key = next.teams.map((t) => `${t.id}:${t.crest_v}`).join("|");
    if (key === crestKey.current) return;
    try {
      const rows = await api.getCrests();
      setCrests(Object.fromEntries(rows.map((r) => [r.team_id, r.crest])));
      crestKey.current = key;
    } catch {
      // Brasões são decorativos: falhar aqui não deixa o app offline; tenta de novo na próxima busca.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (live.current || Date.now() - lastFetch.current >= POLL_MS - 100) void refresh();
    }, LIVE_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  return { state, crests, offline, serverError, refresh };
}
