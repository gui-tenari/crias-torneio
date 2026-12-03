import type { Match, Player, State } from "../types";
import { MatchCard } from "./MatchCard";

type Props = { player: Player; state: State; crests: Record<string, string> };

// Quantos jogos ainda precisam acabar antes do próximo jogo do time, na ordem da fila.
export function matchesAhead(next: Match, matches: Match[]): number {
  return matches.filter((m) => m.status !== "encerrado" && m.seq < next.seq).length;
}

function waitText(next: Match, matches: Match[]): string {
  if (next.status === "ao_vivo") return "Seu time está jogando agora";
  const ahead = matchesAhead(next, matches);
  if (ahead === 0) return "Seu time é o próximo a jogar";
  return ahead === 1 ? "Falta 1 jogo antes do seu" : `Faltam ${ahead} jogos antes do seu`;
}

export function MyMatches({ player, state, crests }: Props) {
  const teamId = player.team_id;
  const mine = state.matches.filter((m) => teamId !== null && (m.team_a === teamId || m.team_b === teamId)).sort((a, b) => a.seq - b.seq);
  const next = mine.find((m) => m.status !== "encerrado");
  const played = mine.filter((m) => m.status === "encerrado").reverse();
  const open = state.matches.some((m) => m.status !== "encerrado");
  const teamName = (id: string | null) => state.teams.find((t) => t.id === id)?.name ?? "A definir";

  return (
    <>
      <section aria-labelledby="sec-meu-proximo">
        <h2 id="sec-meu-proximo" className="section-title">Meu próximo jogo</h2>
        {teamId === null ? (
          <p className="empty">Você ainda não está em um time</p>
        ) : next ? (
          <div className="stack">
            <p className="wait" role="status">{waitText(next, state.matches)}</p>
            <MatchCard match={next} state={state} crests={crests} featured />
          </div>
        ) : (
          <p className="empty">
            {state.matches.length === 0
              ? "Os jogos ainda não foram montados"
              : open
                ? "Seu próximo jogo depende dos resultados que faltam"
                : "Seu time não tem mais jogos"}
          </p>
        )}
      </section>
      {teamId !== null && (
        <section aria-labelledby="sec-ja-joguei">
          <h2 id="sec-ja-joguei" className="section-title">Já joguei</h2>
          {played.length === 0 ? (
            <p className="empty">Seu time ainda não jogou</p>
          ) : (
            <ul className="stack list">
              {played.map((m) => {
                const home = m.team_a === teamId;
                const [us, them] = home ? [m.score_a, m.score_b] : [m.score_b, m.score_a];
                const won = (us ?? 0) > (them ?? 0);
                return (
                  <li key={m.id} className="row">
                    <div className="row__main">
                      <span className="row__num">Jogo {m.seq}</span>
                      <span className="row__line">
                        {teamName(m.team_a)} {m.score_a ?? ""} x {m.score_b ?? ""} {teamName(m.team_b)}
                      </span>
                    </div>
                    <span className={`result result--${won ? "win" : "loss"}`}>{won ? "Vitória" : "Derrota"}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
