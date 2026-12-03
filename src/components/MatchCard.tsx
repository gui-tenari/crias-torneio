import type { ReactNode } from "react";
import { matchMvp } from "../lib/mvp";
import type { Match, State, Team } from "../types";
import { Crest } from "./Crest";

const STAGE_LABEL: Record<Match["stage"], string> = {
  grupo: "",
  semi1: "Semifinal 1",
  semi2: "Semifinal 2",
  terceiro: "3º lugar",
  final: "Final",
};
const PHASE_LABEL: Record<Match["phase"], string> = { grupo: "1ª fase", ouro: "Ouro", prata: "Prata" };

function placeholder(m: Match, side: "a" | "b"): string {
  const n = side === "a" ? 1 : 2;
  if (m.stage === "final") return `Vencedor da semi ${n}`;
  if (m.stage === "terceiro") return `Perdedor da semi ${n}`;
  return "A definir";
}

type Props = { match: Match; state: State; crests: Record<string, string>; featured?: boolean; children?: ReactNode };

export function MatchCard({ match: m, state, crests, featured = false, children }: Props) {
  const teamOf = (id: string | null): Team | undefined => state.teams.find((t) => t.id === id);
  const names = new Map(state.players.map((p) => [p.id, p.name]));
  const showScore = m.status !== "agendado" && m.score_a != null && m.score_b != null;
  const stage = STAGE_LABEL[m.stage];
  const grp = m.phase === "grupo" ? teamOf(m.team_a)?.grp : null;
  const phase = grp ? `Grupo ${grp}` : PHASE_LABEL[m.phase];

  let mvpLine: ReactNode = null;
  if (m.status === "encerrado") {
    const mvp = matchMvp(state.tallies, state.players, m.id);
    const f = mvp.F.map((id) => names.get(id)).filter(Boolean).join(", ");
    const g = mvp.M.map((id) => names.get(id)).filter(Boolean).join(", ");
    if (f || g) {
      mvpLine = (
        <dl className="match__mvp">
          {f && (
            <div>
              <dt>MVP F</dt>
              <dd>{f}</dd>
            </div>
          )}
          {g && (
            <div>
              <dt>MVP M</dt>
              <dd>{g}</dd>
            </div>
          )}
        </dl>
      );
    }
  }

  const side = (id: string | null, which: "a" | "b") => {
    const team = teamOf(id);
    const score = which === "a" ? m.score_a : m.score_b;
    const other = which === "a" ? m.score_b : m.score_a;
    const lost = m.status === "encerrado" && score != null && other != null && score < other;
    return (
      <div className={`match__side${lost ? " match__side--lost" : ""}`}>
        {team ? <Crest team={team} crests={crests} size={featured ? "lg" : "md"} /> : <span className="crest crest--empty" aria-hidden="true" />}
        <span className="match__team">{team ? team.name : placeholder(m, which)}</span>
      </div>
    );
  };

  return (
    <article className={`match match--${m.status}${featured ? " match--featured" : ""}`}>
      <header className="match__meta">
        <span className="match__num">Jogo {m.seq}</span>
        <span className={`badge badge--${m.phase}`}>
          {phase}
          {stage && ` · ${stage}`}
        </span>
        {m.status === "ao_vivo" && <span className="badge badge--live">Ao vivo</span>}
      </header>
      <div className="match__body">
        {side(m.team_a, "a")}
        <div className="match__score" aria-label={showScore ? `Placar ${m.score_a} a ${m.score_b}` : "Ainda não começou"}>
          {showScore ? (
            <>
              <span className={m.status === "encerrado" && m.score_a! < m.score_b! ? "dim" : ""}>{m.score_a}</span>
              <span className="match__x">x</span>
              <span className={m.status === "encerrado" && m.score_b! < m.score_a! ? "dim" : ""}>{m.score_b}</span>
            </>
          ) : (
            <span className="match__x match__x--idle">x</span>
          )}
        </div>
        {side(m.team_b, "b")}
      </div>
      {mvpLine}
      {children && <footer className="match__footer">{children}</footer>}
    </article>
  );
}
