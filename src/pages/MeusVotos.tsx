import { useState } from "react";
import { OfflineNotice } from "../components/OfflineNotice";
import { LoginForm } from "../components/LoginSheet";
import { MyMatches } from "../components/MyMatches";
import { VoteSheet } from "../components/VoteSheet";
import type { Session } from "../session";
import type { Match, State } from "../types";
import type { MyVotes } from "../useMyVotes";

type Props = { state: State; offline?: boolean; crests: Record<string, string>; session: Session; myVotes: MyVotes; refresh(): Promise<void> };

const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function MeusVotos({ state, offline = false, crests, session, myVotes, refresh }: Props) {
  const { player, pin, signIn, signOut } = session;
  const { votes, error, reload } = myVotes;
  const [voting, setVoting] = useState<Match | null>(null);

  if (!player || !pin) {
    return (
      <div className="page">
        <OfflineNotice offline={offline} />
        <h2 className="section-title">Minha área</h2>
        <LoginForm
          notice="Entre com seu nome e PIN para ver seus jogos e votar no MVP."
          players={state.players}
          teams={state.teams}
          onSignedIn={(id, p) => {
            signIn(id, p);
            void refresh();
          }}
        />
      </div>
    );
  }

  const teamName = (id: string | null) => state.teams.find((t) => t.id === id)?.name ?? "A definir";
  const names = new Map(state.players.map((p) => [p.id, p.name]));
  const matchById = new Map(state.matches.map((m) => [m.id, m]));
  const votedIds = new Set((votes ?? []).map((v) => v.match_id));
  const missing = state.matches.filter((m) => m.status === "encerrado" && !votedIds.has(m.id)).sort((a, b) => b.seq - a.seq);
  const cast = (votes ?? [])
    .filter((v) => matchById.has(v.match_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const line = (m: Match) => `${teamName(m.team_a)} ${m.score_a ?? ""} x ${m.score_b ?? ""} ${teamName(m.team_b)}`;

  return (
    <div className="page">
      <OfflineNotice offline={offline} />
      <header className="me">
        <div>
          <h2 className="me__name">{player.name}</h2>
          <p className="me__team">{teamName(player.team_id)}</p>
        </div>
        <button type="button" className="btn btn--ghost" onClick={signOut}>Sair</button>
      </header>
      <MyMatches player={player} state={state} crests={crests} />
      {error && (
        <div className="stack">
          <p className="notice" role="alert">{error}</p>
          <button type="button" className="btn btn--ghost" onClick={reload}>Tentar de novo</button>
        </div>
      )}
      {votes && (
        <>
          <section aria-labelledby="sec-faltam">
            <h2 id="sec-faltam" className="section-title">Faltam votar</h2>
            {missing.length === 0 ? (
              <p className="empty">Nenhum jogo esperando seu voto</p>
            ) : (
              <ul className="stack list">
                {missing.map((m) => (
                  <li key={m.id} className="row">
                    <div className="row__main">
                      <span className="row__num">Jogo {m.seq}</span>
                      <span className="row__line">{line(m)}</span>
                    </div>
                    <button type="button" className="btn btn--primary" onClick={() => setVoting(m)}>Votar</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="sec-votei">
            <h2 id="sec-votei" className="section-title">Votei</h2>
            {cast.length === 0 ? (
              <p className="empty">Você ainda não votou</p>
            ) : (
              <ul className="stack list">
                {cast.map((v) => {
                  const m = matchById.get(v.match_id)!;
                  const f = v.female_player_id ? names.get(v.female_player_id) : null;
                  const g = v.male_player_id ? names.get(v.male_player_id) : null;
                  return (
                    <li key={v.match_id} className="row row--col">
                      <div className="row__main">
                        <span className="row__num">Jogo {m.seq}</span>
                        <span className="row__line">{line(m)}</span>
                      </div>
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
                      <time className="row__time" dateTime={v.created_at}>{when(v.created_at)}</time>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
      {voting && (
        <VoteSheet
          match={voting}
          state={state}
          crests={crests}
          player={player}
          pin={pin}
          onClose={() => setVoting(null)}
          onVoted={() => {
            setVoting(null);
            reload();
            void refresh();
          }}
          onAuthFail={signOut}
        />
      )}
    </div>
  );
}
