import { useState, type FormEvent } from "react";
import { api } from "../api";
import { ApiError } from "../apiTypes";
import { messageFor } from "../messages";
import type { Player, Team } from "../types";
import { Sheet } from "./Sheet";

type FormProps = {
  players: Player[];
  teams: Team[];
  onSignedIn(playerId: string, pin: string): void;
  notice?: string;
};

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function LoginForm({ players, teams, onSignedIn, notice }: FormProps) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Player | null>(null);
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const teamName = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "Sem time";
  const q = fold(query.trim());
  const shown = players.filter((p) => fold(p.name).includes(q)).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const pick = (p: Player | null) => {
    setChosen(p);
    setPin("");
    setAgain("");
    setError(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!chosen || busy) return;
    if (!/^[0-9]{4}$/.test(pin)) return setError(messageFor("invalid_pin"));
    if (!chosen.registered && pin !== again) return setError("Os PINs não batem");
    setBusy(true);
    setError(null);
    try {
      if (chosen.registered) await api.login(chosen.id, pin);
      else await api.register(chosen.id, pin);
      onSignedIn(chosen.id, pin);
    } catch (err) {
      setError(messageFor(err instanceof ApiError ? err.code : "network"));
      setBusy(false);
    }
  }

  const digits = (set: (v: string) => void) => (e: { target: { value: string } }) =>
    set(e.target.value.replace(/[^0-9]/g, "").slice(0, 4));

  return (
    <div className="login">
      {notice && <p className="notice" role="status">{notice}</p>}
      {chosen ? (
        <form className="login__pin" onSubmit={submit} noValidate>
          <p className="login__who">
            <strong>{chosen.name}</strong>
            <span>{teamName(chosen.team_id)}</span>
          </p>
          <p className="login__hint">{chosen.registered ? "Digite seu PIN" : "Crie um PIN de 4 dígitos"}</p>
          <label className="field">
            <span className="field__label">PIN</span>
            <input className="field__input field__input--pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={digits(setPin)} autoFocus />
          </label>
          {!chosen.registered && (
            <label className="field">
              <span className="field__label">Repita o PIN</span>
              <input className="field__input field__input--pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={again} onChange={digits(setAgain)} />
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="login__actions">
            <button type="submit" className="btn btn--primary" disabled={busy}>{chosen.registered ? "Entrar" : "Criar PIN"}</button>
            <button type="button" className="btn btn--ghost" onClick={() => pick(null)}>Trocar jogador</button>
          </div>
        </form>
      ) : (
        <>
          <label className="field">
            <span className="field__label">Buscar seu nome</span>
            <input className="field__input" type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {shown.length === 0 ? (
            <p className="empty">Nenhum jogador com esse nome</p>
          ) : (
            <ul className="picker">
              {shown.map((p) => (
                <li key={p.id}>
                  <button type="button" className="picker__item" onClick={() => pick(p)}>
                    <span className="picker__name">{p.name}</span>
                    <span className="picker__team">{teamName(p.team_id)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="login__foot">Esqueceu o PIN? Fale com o Gui ou a Ale.</p>
    </div>
  );
}

type SheetProps = FormProps & { onClose(): void };

export function LoginSheet({ onClose, ...form }: SheetProps) {
  return (
    <Sheet title="Entrar para votar" onClose={onClose}>
      <LoginForm {...form} />
    </Sheet>
  );
}
