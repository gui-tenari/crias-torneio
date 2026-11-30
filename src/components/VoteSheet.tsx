import { useRef, useState } from "react";
import { api } from "../api";
import { ApiError } from "../apiTypes";
import { messageFor } from "../messages";
import type { Gender, Match, Player, State } from "../types";
import { Sheet } from "./Sheet";

type Props = {
  match: Match;
  state: State;
  crests: Record<string, string>;
  player: Player;
  pin: string;
  onClose(): void;
  onVoted(): void;
  onAuthFail(): void;
};

export function VoteSheet({ match, state, player, pin, onClose, onVoted, onAuthFail }: Props) {
  const [choice, setChoice] = useState<Record<Gender, string | null>>({ F: null, M: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // O estado `busy` só vale no próximo render; o ref barra o segundo toque que chega antes dele.
  const sending = useRef(false);

  const teamName = (id: string | null) => state.teams.find((t) => t.id === id)?.name ?? "";
  const eligible = (g: Gender) =>
    state.players.filter(
      (p) => p.gender === g && p.id !== player.id && (p.team_id === match.team_a || p.team_id === match.team_b),
    );
  const lists: { gender: Gender; title: string; items: Player[] }[] = [
    { gender: "F", title: "MVP feminino", items: eligible("F") },
    { gender: "M", title: "MVP masculino", items: eligible("M") },
  ];
  const ready = lists.every((l) => l.items.length === 0 || choice[l.gender] !== null);

  async function confirm() {
    if (sending.current || !ready) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await api.castVote(player.id, pin, match.id, choice.F, choice.M);
      onVoted();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "network";
      if (code === "already_voted") return onVoted();
      if (code === "wrong_pin" || code === "not_registered") return onAuthFail();
      setError(messageFor(code));
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <Sheet title={`Votar no jogo ${match.seq}`} onClose={onClose}>
      <p className="vote__teams">
        {teamName(match.team_a)} x {teamName(match.team_b)}
      </p>
      {lists.map((l) => (
        <fieldset key={l.gender} className="vote__group">
          <legend className="vote__legend">{l.title}</legend>
          {l.items.length === 0 ? (
            <p className="vote__none">Sem opções neste jogo</p>
          ) : (
            l.items.map((p) => (
              <label key={p.id} className="vote__option">
                <input type="radio" name={`mvp-${l.gender}`} value={p.id} checked={choice[l.gender] === p.id} onChange={() => setChoice({ ...choice, [l.gender]: p.id })} />
                <span className="vote__name">{p.name}</span>
                <span className="vote__team">{teamName(p.team_id)}</span>
              </label>
            ))
          )}
        </fieldset>
      ))}
      <p className="vote__fixed">Depois de confirmar não dá para trocar.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="button" className="btn btn--primary btn--block" disabled={!ready || busy} onClick={confirm}>
        Confirmar voto
      </button>
    </Sheet>
  );
}
