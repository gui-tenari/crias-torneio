import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { ApiError } from "./apiTypes";
import { messageFor } from "./messages";
import type { MyVote, Player } from "./types";

export type MyVotes = { votes: MyVote[] | null; error: string | null; networkError: boolean; reload(): void };

export function useMyVotes(
  player: Player | null,
  pin: string | null,
  onAuthFail: () => void,
): MyVotes {
  const [votes, setVotes] = useState<MyVote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState(false);
  const [tick, setTick] = useState(0);
  const authFail = useRef(onAuthFail);
  authFail.current = onAuthFail;
  const playerId = player?.id ?? null;

  useEffect(() => {
    setVotes(null);
    setError(null);
    setNetworkError(false);
  }, [playerId, pin]);

  useEffect(() => {
    if (!playerId || !pin) return;
    let stale = false;
    api.myVotes(playerId, pin).then(
      (v) => {
        if (stale) return;
        setVotes(v);
        setError(null);
        setNetworkError(false);
      },
      (err) => {
        if (stale) return;
        const code = err instanceof ApiError ? err.code : "network";
        if (code === "wrong_pin" || code === "not_registered") authFail.current();
        else {
          setError(messageFor(code));
          setNetworkError(code === "network");
        }
      },
    );
    return () => {
      stale = true;
    };
  }, [playerId, pin, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { votes, error, networkError, reload };
}
