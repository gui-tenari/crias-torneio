import { BracketView } from "../components/BracketView";
import { MvpBoard } from "../components/MvpBoard";
import { OfflineNotice } from "../components/OfflineNotice";
import { StandingsTable } from "../components/StandingsTable";
import { computeStandings, groupStandings } from "../lib/standings";
import type { PageProps } from "./Jogos";

export function Tabela({ state, crests, offline }: PageProps) {
  const drawn = state.teams.some((t) => t.grp);
  const groups = groupStandings(state.teams, state.matches);
  const rows = computeStandings(state.teams, state.matches);
  return (
    <div className="page">
      <OfflineNotice offline={offline} />
      <section aria-labelledby="sec-class">
        <h2 id="sec-class" className="section-title">Classificação</h2>
        {rows.length === 0 ? (
          <p className="empty">Ainda não há times cadastrados</p>
        ) : drawn ? (
          (["A", "B"] as const).map((g) => (
            <div key={g} className="group">
              <h3 className="group__title">Grupo {g}</h3>
              <StandingsTable rows={groups[g]} teams={state.teams} crests={crests} caption={`Classificação do Grupo ${g}`} cut={2} />
            </div>
          ))
        ) : (
          <>
            <p className="notice" role="status">Os grupos ainda não foram sorteados</p>
            <StandingsTable rows={rows} teams={state.teams} crests={crests} />
          </>
        )}
      </section>
      <BracketView phase="ouro" state={state} crests={crests} />
      <BracketView phase="prata" state={state} crests={crests} />
      <MvpBoard state={state} />
    </div>
  );
}
