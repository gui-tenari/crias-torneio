import { useState, type FormEvent } from "react";
import { api } from "../../api";
import type { Gender, Player, State } from "../../types";
import { ConfirmSheet } from "./ConfirmSheet";
import type { AdminRunner } from "./useAdminRunner";

type Props = { state: State; admin: AdminRunner };

export function PlayersAdmin({ state, admin }: Props) {
  const [name, setName] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState<Player | null>(null);

  const teamName = (id: string | null) => state.teams.find((t) => t.id === id)?.name ?? "Sem time";
  const players = [...state.players].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !gender) return;
    const message = await admin.run((pin) => api.adminAddPlayer(pin, name.trim(), gender));
    setError(message);
    if (!message) {
      setName("");
      setGender(null);
    }
  }

  return (
    <div className="stack">
      <form className="stack" onSubmit={(e) => void add(e)}>
        <label className="field">
          <span className="field__label">Nome do jogador</span>
          <input className="field__input" value={name} maxLength={60} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        </label>
        <fieldset className="vote__group">
          <legend className="field__label">Gênero</legend>
          {(["F", "M"] as const).map((g) => (
            <label key={g} className="vote__option">
              <input type="radio" name="novo-genero" checked={gender === g} onChange={() => setGender(g)} />
              <span className="vote__name">{g === "F" ? "Feminino" : "Masculino"}</span>
            </label>
          ))}
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--primary" disabled={admin.busy || !name.trim() || !gender}>Adicionar jogador</button>
      </form>

      <h3 className="section-title">Jogadores ({players.length})</h3>
      <ul className="list stack">
        {players.map((p) => (
          <li key={p.id} className="row">
            <span className={`gender gender--${p.gender}`} title={p.gender === "F" ? "Feminino" : "Masculino"}>
              <span aria-hidden="true">{p.gender}</span>
              <span className="sr-only">{p.gender === "F" ? "Feminino" : "Masculino"}</span>
            </span>
            <span className="row__main">
              <span className="row__line">{p.name}</span>
              <span className="row__time">{teamName(p.team_id)} · {p.registered ? "tem PIN" : "sem PIN"}</span>
            </span>
            {p.registered && (
              <button type="button" className="btn btn--ghost row__action" disabled={admin.busy} onClick={() => setResetting(p)}>
                Zerar PIN<span className="sr-only"> de {p.name}</span>
              </button>
            )}
          </li>
        ))}
      </ul>

      {resetting && (
        <ConfirmSheet
          title="Zerar PIN"
          confirmLabel="Sim, zerar PIN"
          busy={admin.busy}
          onClose={() => setResetting(null)}
          onConfirm={() => admin.run((pin) => api.adminResetPlayer(pin, resetting.id))}
        >
          <p>O PIN de {resetting.name} será apagado. A pessoa vai precisar criar um novo PIN para votar. Zerar?</p>
        </ConfirmSheet>
      )}
    </div>
  );
}
