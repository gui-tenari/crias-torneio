import { useState } from "react";
import { api } from "../../api";
import { bracketIsStale, groupFinished, seedBracket } from "../../lib/bracket";
import { computeStandings } from "../../lib/standings";
import type { State } from "../../types";
import { ConfirmSheet } from "./ConfirmSheet";
import type { AdminRunner } from "./useAdminRunner";

type Props = { state: State; admin: AdminRunner };

export function BracketAdmin({ state, admin }: Props) {
  const [asking, setAsking] = useState<"generate" | "redo" | null>(null);

  const rows = computeStandings(state.teams, state.matches);
  const seeds = seedBracket(rows);
  const playoff = state.matches.filter((m) => m.phase !== "grupo");
  const hasBracket = playoff.length > 0;
  const finishedCount = state.matches.filter((m) => m.phase === "grupo" && m.status === "encerrado").length;
  const stale = hasBracket && bracketIsStale(rows, state.matches);
  const locked = playoff.some((m) => m.status === "encerrado");
  const name = (id: string) => state.teams.find((t) => t.id === id)?.name ?? id;

  const preview = (
    <div className="preview">
      {(["ouro", "prata"] as const).map((phase) => {
        const s = seeds[phase];
        return (
          <div key={phase} className="preview__group">
            <span className={`badge badge--${phase}`}>{phase === "ouro" ? "Ouro" : "Prata"}</span>
            <p>{name(s[0])} x {name(s[3])}</p>
            <p>{name(s[1])} x {name(s[2])}</p>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="stack">
      {!hasBracket && !groupFinished(state.matches) && (
        <p className="notice" role="status">
          As chaves ficam disponíveis quando os 28 jogos da 1ª fase terminarem ({finishedCount} de 28).
        </p>
      )}

      {!hasBracket && groupFinished(state.matches) && (
        <>
          <p>A 1ª fase terminou. Confira as chaves antes de gerar.</p>
          <button type="button" className="btn btn--primary btn--block" disabled={admin.busy} onClick={() => setAsking("generate")}>
            Gerar chaves
          </button>
        </>
      )}

      {hasBracket && !stale && <p className="notice" role="status">As chaves foram geradas. Lance os placares na aba Jogos.</p>}

      {stale && (
        <>
          <p className="form-error" role="alert">A classificação mudou depois das chaves</p>
          <p>Um placar da 1ª fase foi corrigido e os times das chaves não batem mais com a tabela.</p>
          <button type="button" className="btn btn--primary btn--block" disabled={admin.busy || locked} onClick={() => setAsking("redo")}>
            Refazer chaves
          </button>
          {locked && <p className="admin-hint">Já há jogo da 2ª fase encerrado, então as chaves não podem ser refeitas.</p>}
        </>
      )}

      {asking && (
        <ConfirmSheet
          title={asking === "generate" ? "Gerar chaves" : "Refazer chaves"}
          confirmLabel={asking === "generate" ? "Sim, gerar chaves" : "Sim, refazer chaves"}
          busy={admin.busy}
          onClose={() => setAsking(null)}
          onConfirm={() =>
            admin.run(async (pin) => {
              if (asking === "redo") await api.adminResetBracket(pin);
              await api.adminGenerateBracket(pin, seeds.ouro, seeds.prata);
            })
          }
        >
          <p>
            {asking === "generate"
              ? "As chaves saem da classificação atual e todo mundo vai ver. Confirme os jogos:"
              : "As chaves atuais serão apagadas e refeitas pela classificação atual. Confirme os jogos:"}
          </p>
          {preview}
        </ConfirmSheet>
      )}
    </div>
  );
}
