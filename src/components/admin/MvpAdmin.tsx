import { useEffect, useState } from "react";
import { api, type MvpRowApi } from "../../api";
import type { Gender, State } from "../../types";
import { ConfirmSheet } from "./ConfirmSheet";
import type { AdminRunner } from "./useAdminRunner";

type Props = { state: State; admin: AdminRunner };

const TOP = 5;

export function MvpAdmin({ state, admin }: Props) {
  const [rows, setRows] = useState<MvpRowApi[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const { pin, fail } = admin;

  useEffect(() => {
    let alive = true;
    api
      .adminMvp(pin)
      .then((r) => alive && setRows(r))
      .catch((err) => alive && setError(fail(err)));
    return () => {
      alive = false;
    };
  }, [pin, fail, state.matches]);

  const teamName = (id: string | null) => state.teams.find((t) => t.id === id)?.name ?? "Sem time";
  const ranking = (g: Gender) =>
    (rows ?? [])
      .map((r) => ({ ...r, player: state.players.find((p) => p.id === r.player_id) }))
      .filter((r) => r.player?.gender === g && r.votes > 0)
      .sort((x, y) => y.votes - x.votes);

  return (
    <div className="stack">
      {state.mvp_revealed ? (
        <>
          <p className="notice" role="status">O MVP já está visível para todos na aba Tabela.</p>
          <button type="button" className="btn btn--ghost btn--block" disabled={admin.busy} onClick={async () => setError(await admin.run((p) => api.adminRevealMvp(p, false)))}>
            Esconder MVP
          </button>
        </>
      ) : (
        <>
          <p>Só revele depois que todos os jogos terminaram e os votos fecharam.</p>
          <button type="button" className="btn btn--primary btn--block" disabled={admin.busy} onClick={() => setAsking(true)}>
            Revelar para todos
          </button>
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}

      {rows === null && !error && <p className="empty">Carregando…</p>}
      {rows !== null &&
        (["F", "M"] as const).map((g) => {
          const list = ranking(g);
          return (
            <section key={g} aria-label={g === "F" ? "Ranking feminino" : "Ranking masculino"}>
              <h3 className="section-title">{g === "F" ? "Feminino" : "Masculino"}</h3>
              {list.length === 0 && <p className="empty">Ainda sem votos</p>}
              <ol className="list stack">
                {list.slice(0, TOP).map((r) => (
                  <li key={r.player_id} className="row">
                    <span className="row__main">
                      <span className="row__line">{r.player?.name}</span>
                      <span className="row__time">{teamName(r.player?.team_id ?? null)}</span>
                    </span>
                    <strong>{r.votes} {r.votes === 1 ? "voto" : "votos"}</strong>
                  </li>
                ))}
              </ol>
              {list.length > TOP && <p className="admin-hint">Mostrando os {TOP} primeiros de {list.length}.</p>}
            </section>
          );
        })}

      {asking && (
        <ConfirmSheet
          title="Revelar MVP"
          confirmLabel="Sim, revelar"
          busy={admin.busy}
          onClose={() => setAsking(false)}
          onConfirm={() => admin.run((p) => api.adminRevealMvp(p, true))}
        >
          <p>O MVP do torneio vai aparecer para todos na aba Tabela. Dá para esconder depois. Revelar?</p>
        </ConfirmSheet>
      )}
    </div>
  );
}
