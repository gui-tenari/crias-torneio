import { Crest } from "../components/Crest";
import { OfflineNotice } from "../components/OfflineNotice";
import type { PageProps } from "./Jogos";

export function Times({ state, crests, offline }: PageProps) {
  return (
    <div className="page">
      <OfflineNotice offline={offline} />
      <h2 className="section-title">Times</h2>
      {state.teams.length === 0 && <p className="empty">Ainda não há times cadastrados</p>}
      <div className="teams">
        {state.teams.map((t) => (
          <article key={t.id} className="team">
            <div className="team__head">
              <Crest team={t} crests={crests} size="lg" />
              <h3 className="team__name">{t.name}</h3>
            </div>
            <ul className="roster">
              {state.players
                .filter((p) => p.team_id === t.id)
                .map((p) => (
                  <li key={p.id}>
                    <span className={`gender gender--${p.gender}`} title={p.gender === "F" ? "Feminino" : "Masculino"}>
                      <span aria-hidden="true">{p.gender}</span>
                      <span className="sr-only">{p.gender === "F" ? "Feminino" : "Masculino"}</span>
                    </span>
                    {p.name}
                  </li>
                ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
