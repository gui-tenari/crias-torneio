import { useSyncExternalStore } from "react";
import type { Player } from "./types";

const KEY = "crias.session";

type Stored = { playerId: string; pin: string };

// Se o localStorage falhar na leitura ou na escrita (modo privado, cota), a sessão vive em memória até recarregar.
let memory: string | null = null;
const listeners = new Set<() => void>();

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function writeRaw(raw: string | null) {
  memory = raw;
  try {
    if (raw === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, raw);
  } catch {
    // sem armazenamento: fica a cópia em memória
  }
  listeners.forEach((l) => l());
}

let cachedRaw: string | null = null;
let cached: Stored | null = null;

function snapshot(): Stored | null {
  const raw = readRaw();
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  cached = null;
  if (raw) {
    try {
      const v = JSON.parse(raw);
      if (typeof v?.playerId === "string" && typeof v?.pin === "string") cached = { playerId: v.playerId, pin: v.pin };
    } catch {
      // valor corrompido vale como sem sessão
    }
  }
  return cached;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export type Session = {
  player: Player | null;
  pin: string | null;
  signIn(playerId: string, pin: string): void;
  signOut(): void;
};

// Recebe a lista de jogadores porque o jogador vem do estado do torneio, não do armazenamento.
export function useSession(players: Player[]): Session {
  const stored = useSyncExternalStore(subscribe, snapshot);
  const player = stored ? (players.find((p) => p.id === stored.playerId) ?? null) : null;
  return {
    player,
    pin: player && stored ? stored.pin : null,
    signIn: (playerId, pin) => writeRaw(JSON.stringify({ playerId, pin })),
    signOut: () => writeRaw(null),
  };
}
