import { Header } from "./components/Header";
import { TabBar } from "./components/TabBar";
import { EmBreve } from "./pages/EmBreve";
import { Jogos } from "./pages/Jogos";
import { Tabela } from "./pages/Tabela";
import { Times } from "./pages/Times";
import { useRoute } from "./useRoute";
import { useTournament } from "./useTournament";

export default function App() {
  const route = useRoute();
  const { state, crests, offline } = useTournament();

  let page;
  if (route === "votos") page = <EmBreve title="Meus votos" />;
  else if (route === "organizar") page = <EmBreve title="Organizar" />;
  else if (!state) page = <p className="empty page">Carregando…</p>;
  else if (route === "tabela") page = <Tabela state={state} crests={crests} offline={offline} />;
  else if (route === "times") page = <Times state={state} crests={crests} offline={offline} />;
  else page = <Jogos state={state} crests={crests} offline={offline} />;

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
    </div>
  );
}
