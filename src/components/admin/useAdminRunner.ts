import { useCallback, useMemo, useRef, useState } from "react";
import { ApiError } from "../../apiTypes";
import { messageFor } from "../../messages";

export const BUSY_MESSAGE = "Aguarde a ação anterior terminar.";

export type AdminRunner = {
  pin: string;
  busy: boolean;
  /** Traduz o erro e, se o PIN de organizador deixou de valer, volta para a tela de entrada. */
  fail(err: unknown, scope?: string): string;
  /** Executa uma escrita. Devolve a mensagem de erro, ou null se deu certo (e o estado já foi recarregado). */
  run(fn: (pin: string) => Promise<unknown>, scope?: string): Promise<string | null>;
};

export function useAdminRunner(pin: string, onAuthFail: () => void, refresh: () => Promise<void>): AdminRunner {
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const fail = useCallback(
    (err: unknown, scope?: string) => {
      const code = err instanceof ApiError ? err.code : "network";
      if (code === "wrong_admin_pin") onAuthFail();
      return messageFor(code, scope);
    },
    [onAuthFail],
  );

  const run = useCallback(
    async (fn: (pin: string) => Promise<unknown>, scope?: string) => {
      if (inFlight.current) return BUSY_MESSAGE;
      inFlight.current = true;
      setBusy(true);
      let message: string | null = null;
      let authLost = false;
      try {
        await fn(pin);
      } catch (err) {
        authLost = err instanceof ApiError && err.code === "wrong_admin_pin";
        message = fail(err, scope);
      }
      try {
        // Recarrega mesmo após erro: uma escrita em duas etapas (refazer chaves) pode ter feito metade.
        if (!authLost) await refresh();
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
      return message;
    },
    [pin, fail, refresh],
  );

  return useMemo(() => ({ pin, busy, fail, run }), [pin, busy, fail, run]);
}
