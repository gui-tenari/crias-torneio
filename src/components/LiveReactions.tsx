import { useEffect, useRef, useState, type FormEvent } from "react";
import { COMMENT_MAX, EMOJIS, joinLive, type JoinLive, type LiveMessage, type LiveRoom } from "../live";

type Floating = { id: number; message: LiveMessage; left: number };

const EMOJI_LABEL: Record<string, string> = { "🔥": "Fogo", "👏": "Palmas", "😂": "Risada", "😱": "Susto", "💪": "Força", "❤️": "Coração" };
const EMOJI_MS = 2600;
const COMMENT_MS = 6000;
const MAX_ON_SCREEN = 40;
const EMOJI_GAP_MS = 120;
const COMMENT_GAP_MS = 3000;

type Props = { matchId: string; playerName: string | null; join?: JoinLive };

// Reações que sobem pela tela e somem. `playerName` nulo = visitante: reage com emoji, mas não comenta.
export function LiveReactions({ matchId, playerName, join = joinLive }: Props) {
  const [items, setItems] = useState<Floating[]>([]);
  const [text, setText] = useState("");
  const [cooling, setCooling] = useState(false);
  const room = useRef<LiveRoom | null>(null);
  const nextId = useRef(0);
  const lastEmoji = useRef(0);

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const r = join(matchId, (message) => {
      const id = nextId.current++;
      const left = message.kind === "emoji" ? 6 + Math.random() * 80 : 4;
      setItems((list) => [...list.slice(-(MAX_ON_SCREEN - 1)), { id, message, left }]);
      const timer = setTimeout(() => {
        timers.delete(timer);
        setItems((list) => list.filter((i) => i.id !== id));
      }, message.kind === "emoji" ? EMOJI_MS : COMMENT_MS);
      timers.add(timer);
    });
    room.current = r;
    return () => {
      r.leave();
      room.current = null;
      timers.forEach(clearTimeout);
      setItems([]);
    };
  }, [matchId, join]);

  function react(emoji: string) {
    const now = Date.now();
    if (now - lastEmoji.current < EMOJI_GAP_MS) return;
    lastEmoji.current = now;
    room.current?.send({ kind: "emoji", emoji });
  }

  function comment(e: FormEvent) {
    e.preventDefault();
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean || !playerName || cooling) return;
    room.current?.send({ kind: "comment", text: clean, name: playerName.split(" ")[0] });
    setText("");
    setCooling(true);
    setTimeout(() => setCooling(false), COMMENT_GAP_MS);
  }

  return (
    <>
      <div className="floats" aria-hidden="true">
        {items.map((i) =>
          i.message.kind === "emoji" ? (
            <span key={i.id} className="float float--emoji" style={{ left: `${i.left}%` }}>{i.message.emoji}</span>
          ) : (
            <span key={i.id} className="float float--comment">
              <b>{i.message.name}</b> {i.message.text}
            </span>
          ),
        )}
      </div>
      <div className="react">
        <div className="react__emojis" role="group" aria-label="Reagir ao jogo">
          {EMOJIS.map((e) => (
            <button key={e} type="button" className="react__btn" aria-label={EMOJI_LABEL[e]} onClick={() => react(e)}>
              <span aria-hidden="true">{e}</span>
            </button>
          ))}
        </div>
        {playerName ? (
          <form className="react__form" onSubmit={comment}>
            <label className="sr-only" htmlFor="live-comment">Comentário</label>
            <input
              id="live-comment"
              className="react__input"
              value={text}
              maxLength={COMMENT_MAX}
              autoComplete="off"
              placeholder="Manda um comentário"
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="btn btn--primary" disabled={cooling || !text.trim()}>Enviar</button>
          </form>
        ) : (
          <p className="react__hint">
            Para comentar, entre em <a href="#/votos">Minha área</a>
          </p>
        )}
        {/* Leitores de tela não acompanham a animação: o último comentário é anunciado aqui. */}
        <p className="sr-only" role="log" aria-live="polite">
          {items.filter((i) => i.message.kind === "comment").slice(-1).map((i) => (i.message.kind === "comment" ? `${i.message.name}: ${i.message.text}` : ""))}
        </p>
      </div>
    </>
  );
}
