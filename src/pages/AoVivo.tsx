import { Crest } from "../components/Crest";
import { LiveReactions } from "../components/LiveReactions";
import type { JoinLive } from "../live";
import { MatchCard } from "../components/MatchCard";
import { OfflineNotice } from "../components/OfflineNotice";
import type { Match, State } from "../types";
import type { PageProps } from "./Jogos";

const STAGE: Record<Match["stage"], string> = { grupo: "", semi1: "Semifinal 1", semi2: "Semifinal 2", terceiro: "3º lugar", final: "Final" };

function label(m: Match, state: State): string {
  if (m.phase === "grupo") {
    const grp = state.teams.find((t) => t.id === m.team_a)?.grp;
    return grp ? `Grupo ${grp}` : "1ª fase";
  }
  return `${m.phase === "ouro" ? "Ouro" : "Prata"} · ${STAGE[m.stage]}`;
}

// Placar grande do jogo em andamento, para acompanhar pelo celular ou deixar aberto numa tela.
export function AoVivo({ state, crests, offline, playerName = null, join }: PageProps & { playerName?: string | null; join?: JoinLive }) {
  const bySeq = [...state.matches].sort((a, b) => a.seq - b.seq);
  const live = bySeq.filter((m) => m.status === "ao_vivo");
  const next = bySeq.find((m) => m.status === "agendado");
  const last = [...bySeq].reverse().find((m) => m.status === "encerrado");

  const side = (id: string | null, score: number | null) => {
    const team = state.teams.find((t) => t.id === id);
    return (
      <div className="live__side">
        {team ? <Crest team={team} crests={crests} size="xl" /> : <span className="crest crest--xl crest--empty" aria-hidden="true" />}
        <span className="live__team">{team?.name ?? "A definir"}</span>
        <span className="live__score" aria-label={`${team?.name ?? "Time"}: ${score ?? 0} pontos`}>{score ?? 0}</span>
      </div>
    );
  };

  return (
    <div className="page">
      <OfflineNotice offline={offline} />
      {live.length === 0 && <p className="empty">Nenhum jogo em andamento agora</p>}
      {live.map((m) => (
        <article key={m.id} className="live" aria-label={`Jogo ${m.seq} ao vivo`}>
          <header className="live__meta">
            <span>Jogo {m.seq} · {label(m, state)}</span>
            <span className="badge badge--live">Ao vivo</span>
          </header>
          <div className="live__body">
            {side(m.team_a, m.score_a)}
            <span className="live__x" aria-hidden="true">x</span>
            {side(m.team_b, m.score_b)}
          </div>
          <p className="live__hint">O placar atualiza sozinho</p>
          <LiveReactions matchId={m.id} playerName={playerName} join={join} />
        </article>
      ))}
      {next && (
        <section aria-labelledby="sec-depois">
          <h2 id="sec-depois" className="section-title">{live.length > 0 ? "Depois" : "Próximo jogo"}</h2>
          <MatchCard match={next} state={state} crests={crests} />
        </section>
      )}
      {last && (
        <section aria-labelledby="sec-ultimo">
          <h2 id="sec-ultimo" className="section-title">Último resultado</h2>
          <MatchCard match={last} state={state} crests={crests} />
        </section>
      )}
    </div>
  );
}
