import { BracketView } from "../components/BracketView";
import { MvpBoard } from "../components/MvpBoard";
import { OfflineNotice } from "../components/OfflineNotice";
import { StandingsTable } from "../components/StandingsTable";
import { computeStandings } from "../lib/standings";
import type { PageProps } from "./Jogos";

export function Tabela({ state, crests, offline }: PageProps) {
  const rows = computeStandings(state.teams, state.matches);
  return (
    <div className="page">
      <OfflineNotice offline={offline} />
      <section aria-labelledby="sec-class">
        <h2 id="sec-class" className="section-title">Classificação</h2>
        {rows.length === 0 ? (
          <p className="empty">Ainda não há times cadastrados</p>
        ) : (
          <StandingsTable rows={rows} teams={state.teams} crests={crests} />
        )}
      </section>
      <BracketView phase="ouro" state={state} crests={crests} />
      <BracketView phase="prata" state={state} crests={crests} />
      <MvpBoard state={state} />
    </div>
  );
}
