import type { ReactNode } from "react";
import { MatchCard } from "../components/MatchCard";
import { OfflineNotice } from "../components/OfflineNotice";
import type { State } from "../types";

export type PageProps = { state: State; crests: Record<string, string>; offline: boolean };

export function Jogos({ state, crests, offline, renderFooter }: PageProps & { renderFooter?: (matchId: string) => ReactNode }) {
  const live = state.matches.filter((m) => m.status === "ao_vivo").sort((a, b) => a.seq - b.seq);
  const upcoming = state.matches.filter((m) => m.status === "agendado").sort((a, b) => a.seq - b.seq);
  const done = state.matches.filter((m) => m.status === "encerrado").sort((a, b) => b.seq - a.seq);

  const card = (m: (typeof live)[number], featured = false) => (
    <MatchCard key={m.id} match={m} state={state} crests={crests} featured={featured}>
      {m.status === "encerrado" && renderFooter?.(m.id)}
    </MatchCard>
  );

  return (
    <div className="page">
      <OfflineNotice offline={offline} />
      {state.matches.length === 0 ? (
        <p className="empty">Os jogos ainda não foram montados</p>
      ) : (
        <>
          {live.length > 0 && (
            <section aria-labelledby="sec-agora">
              <h2 id="sec-agora" className="section-title">Agora</h2>
              <div className="stack">{live.map((m) => card(m))}</div>
            </section>
          )}
          {upcoming.length > 0 && (
            <section aria-labelledby="sec-proximos">
              <h2 id="sec-proximos" className="section-title">Próximos</h2>
              <div className="stack">{upcoming.map((m, i) => card(m, i === 0))}</div>
            </section>
          )}
          {done.length > 0 && (
            <section aria-labelledby="sec-encerrados">
              <h2 id="sec-encerrados" className="section-title">Encerrados</h2>
              <div className="stack">{done.map((m) => card(m))}</div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
