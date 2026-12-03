import { useEffect, useState } from "react";
import { Header } from "./components/Header";
import { LoginSheet } from "./components/LoginSheet";
import { TabBar } from "./components/TabBar";
import { VoteSheet } from "./components/VoteSheet";
import { AoVivo } from "./pages/AoVivo";
import { Jogos } from "./pages/Jogos";
import { MeusVotos } from "./pages/MeusVotos";
import { Organizar } from "./pages/Organizar";
import { Tabela } from "./pages/Tabela";
import { Times } from "./pages/Times";
import { useSession } from "./session";
import { useMyVotes } from "./useMyVotes";
import { useRoute } from "./useRoute";
import { useTournament } from "./useTournament";

type Flow = { kind: "login" | "vote"; matchId: string };

export default function App() {
  const route = useRoute();
  const { state, crests, offline, serverError, refresh } = useTournament();
  const session = useSession(state?.players ?? []);
  const myVotes = useMyVotes(session.player, session.pin, session.signOut);
  const [flow, setFlow] = useState<Flow | null>(null);

  // Cada busca bem-sucedida entrega um novo objeto de estado: se my_votes tinha falhado por rede, tenta de novo.
  const { networkError, reload: reloadVotes } = myVotes;
  useEffect(() => {
    if (state && networkError) reloadVotes();
  }, [state]);

  const votedIds = new Set((myVotes.votes ?? []).map((v) => v.match_id));
  const footer = (matchId: string) =>
    votedIds.has(matchId) ? (
      <p className="voted">Você já votou neste jogo</p>
    ) : (
      <button type="button" className="btn btn--primary" onClick={() => setFlow({ kind: session.player ? "vote" : "login", matchId })}>
        Votar
      </button>
    );

  let page;
  if (!state) {
    page = serverError ? (
      <p className="notice" role="alert">O app ainda não está configurado. Avise a organização.</p>
    ) : offline ? (
      <p className="notice" role="status">Sem conexão. Tentando de novo…</p>
    ) : (
      <p className="empty page">Carregando…</p>
    );
  } else if (route === "organizar") page = <Organizar state={state} offline={offline} crests={crests} refresh={refresh} />;
  else if (route === "votos") page = <MeusVotos state={state} offline={offline} crests={crests} session={session} myVotes={myVotes} refresh={refresh} />;
  else if (route === "aovivo") page = <AoVivo state={state} crests={crests} offline={offline} playerName={session.player?.name ?? null} />;
  else if (route === "tabela") page = <Tabela state={state} crests={crests} offline={offline} />;
  else if (route === "times") page = <Times state={state} crests={crests} offline={offline} session={session} refresh={refresh} />;
  else page = <Jogos state={state} crests={crests} offline={offline} renderFooter={footer} />;

  const voteMatch = state && flow ? state.matches.find((m) => m.id === flow.matchId) : undefined;

  return (
    <div className="app">
      <Header />
      <main className="main">
        {page}
        <footer className="foot">
          <a href="#/organizar">Organizar</a>
        </footer>
      </main>
      <TabBar route={route} />
      {state && flow?.kind === "login" && !session.player && (
        <LoginSheet
          players={state.players}
          teams={state.teams}
          onClose={() => setFlow(null)}
          onSignedIn={(id, pin) => {
            session.signIn(id, pin);
            setFlow({ kind: "vote", matchId: flow.matchId });
            void refresh();
          }}
        />
      )}
      {state && voteMatch && session.player && session.pin && flow?.kind !== "login" && (
        <VoteSheet
          match={voteMatch}
          state={state}
          crests={crests}
          player={session.player}
          pin={session.pin}
          onClose={() => setFlow(null)}
          onVoted={() => {
            setFlow(null);
            myVotes.reload();
            void refresh();
          }}
          onAuthFail={() => {
            session.signOut();
            setFlow({ kind: "login", matchId: voteMatch.id });
          }}
        />
      )}
    </div>
  );
}
