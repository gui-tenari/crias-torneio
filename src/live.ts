import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Reações e comentários do placar ao vivo. São mensagens passageiras entre quem está com a tela aberta:
// nada é gravado no banco, e quem entra depois não vê o que já passou.
export const EMOJIS = ["🔥", "👏", "😂", "😱", "💪", "❤️"] as const;
export const COMMENT_MAX = 60;
const NAME_MAX = 24;

export type LiveMessage = { kind: "emoji"; emoji: string } | { kind: "comment"; text: string; name: string };
export type LiveRoom = { send(message: LiveMessage): void; leave(): void };
export type JoinLive = (matchId: string, onMessage: (message: LiveMessage) => void) => LiveRoom;

// Tudo que chega veio de outro aparelho: só passa o que tem o formato esperado, já cortado no tamanho.
export function parseLiveMessage(raw: unknown): LiveMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  if (m.kind === "emoji") {
    return typeof m.emoji === "string" && (EMOJIS as readonly string[]).includes(m.emoji) ? { kind: "emoji", emoji: m.emoji } : null;
  }
  if (m.kind === "comment" && typeof m.text === "string" && typeof m.name === "string") {
    const text = m.text.replace(/\s+/g, " ").trim().slice(0, COMMENT_MAX);
    const name = m.name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
    return text && name ? { kind: "comment", text, name } : null;
  }
  return null;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
let client: SupabaseClient | null = null;

const joinSupabase: JoinLive = (matchId, onMessage) => {
  client ??= createClient(url!, key ?? "", { auth: { persistSession: false, autoRefreshToken: false } });
  const channel = client.channel(`aovivo:${matchId}`, { config: { broadcast: { self: true } } });
  channel
    .on("broadcast", { event: "msg" }, ({ payload }) => {
      const message = parseLiveMessage(payload);
      if (message) onMessage(message);
    })
    .subscribe();
  return {
    send: (message) => void channel.send({ type: "broadcast", event: "msg", payload: message }),
    leave: () => void client?.removeChannel(channel),
  };
};

// Sem Supabase (modo de demonstração): as mensagens circulam só entre as abas deste navegador.
const joinLocal: JoinLive = (matchId, onMessage) => {
  const bc = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(`aovivo:${matchId}`);
  const deliver = (raw: unknown) => {
    const message = parseLiveMessage(raw);
    if (message) onMessage(message);
  };
  if (bc) bc.onmessage = (e) => deliver(e.data);
  return {
    send: (message) => {
      deliver(message);
      bc?.postMessage(message);
    },
    leave: () => bc?.close(),
  };
};

export const joinLive: JoinLive = url ? joinSupabase : joinLocal;
