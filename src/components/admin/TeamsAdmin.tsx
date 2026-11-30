import { useState, type FormEvent } from "react";
import { api } from "../../api";
import type { Player, State, Team } from "../../types";
import { Crest } from "../Crest";
import { ConfirmSheet } from "./ConfirmSheet";
import { CrestUpload } from "./CrestUpload";
import type { AdminRunner } from "./useAdminRunner";

type Props = { state: State; crests: Record<string, string>; admin: AdminRunner };

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "pt-BR");

export function TeamsAdmin({ state, crests, admin }: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const full = state.teams.length >= 8;
  const free = state.players.filter((p) => p.team_id === null).sort(byName);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || full) return;
    const message = await admin.run((pin) => api.adminSaveTeam(pin, null, name.trim()));
    setError(message);
    if (!message) setName("");
  }

  return (
    <div className="stack">
      <form className="stack" onSubmit={(e) => void create(e)}>
        <label className="field">
          <span className="field__label">Novo time ({state.teams.length} de 8)</span>
          <input className="field__input" value={name} maxLength={40} autoComplete="off" disabled={full} onChange={(e) => setName(e.target.value)} />
        </label>
        {full && <p className="admin-hint">O torneio já tem 8 times.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--primary" disabled={admin.busy || full || !name.trim()}>Criar time</button>
      </form>
      {state.teams.map((t) => (
        <TeamCard
          key={t.id}
          team={t}
          members={state.players.filter((p) => p.team_id === t.id).sort(byName)}
          free={free}
          crests={crests}
          admin={admin}
        />
      ))}
    </div>
  );
}

type CardProps = { team: Team; members: Player[]; free: Player[]; crests: Record<string, string>; admin: AdminRunner };

function TeamCard({ team, members, free, crests, admin }: CardProps) {
  const [draft, setDraft] = useState(team.name);
  const [pick, setPick] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const renamed = draft.trim() !== "" && draft.trim() !== team.name;

  async function act(fn: (pin: string) => Promise<unknown>) {
    const message = await admin.run(fn);
    setError(message);
    return message === null;
  }

  return (
    <article className="team">
      <div className="team__head">
        <Crest team={team} crests={crests} size="lg" />
        <label className="field team__rename">
          <span className="sr-only">Nome do time {team.name}</span>
          <input className="field__input" value={draft} maxLength={40} autoComplete="off" onChange={(e) => setDraft(e.target.value)} />
        </label>
      </div>
      <div className="admin-actions">
        {renamed && (
          <button type="button" className="btn btn--primary" disabled={admin.busy} onClick={() => void act((pin) => api.adminSaveTeam(pin, team.id, draft.trim()))}>
            Salvar nome
          </button>
        )}
        <CrestUpload
          label={crests[team.id] ? "Trocar brasão" : "Enviar brasão"}
          srSuffix={`do time ${team.name}`}
          onUpload={(dataUrl) => admin.run((pin) => api.adminSetCrest(pin, team.id, dataUrl))}
        />
      </div>

      <h4 className="admin-sub">Integrantes ({members.length})</h4>
      {members.length === 0 && <p className="admin-hint">Sem integrantes.</p>}
      <ul className="roster">
        {members.map((p) => (
          <li key={p.id}>
            <span className={`gender gender--${p.gender}`} aria-hidden="true">{p.gender}</span>
            <span className="roster__name">{p.name}</span>
            <button type="button" className="btn btn--ghost roster__action" disabled={admin.busy} onClick={() => void act((pin) => api.adminSetPlayerTeam(pin, p.id, null))}>
              tirar<span className="sr-only"> {p.name} do time {team.name}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="inline-form">
        <label className="field">
          <span className="sr-only">Adicionar jogador ao time {team.name}</span>
          <select className="field__input" value={pick} onChange={(e) => setPick(e.target.value)} disabled={free.length === 0}>
            <option value="">{free.length === 0 ? "Todos já têm time" : "Adicionar jogador"}</option>
            {free.map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({p.gender})</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn btn--primary"
          disabled={admin.busy || !pick}
          onClick={() => void act((pin) => api.adminSetPlayerTeam(pin, pick, team.id)).then((ok) => ok && setPick(""))}
        >
          Adicionar
        </button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="button" className="btn btn--ghost team__delete" disabled={admin.busy} onClick={() => setAsking(true)}>
        Apagar time<span className="sr-only">{` ${team.name}`}</span>
      </button>
      {asking && (
        <ConfirmSheet
          title="Apagar time"
          confirmLabel="Sim, apagar time"
          busy={admin.busy}
          onClose={() => setAsking(false)}
          onConfirm={() => admin.run((pin) => api.adminDeleteTeam(pin, team.id))}
        >
          <p>Apagar o time {team.name} e deixar os integrantes sem time?</p>
        </ConfirmSheet>
      )}
    </article>
  );
}
