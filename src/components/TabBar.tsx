import type { Route } from "../useRoute";

const TABS: { route: Route; label: string }[] = [
  { route: "jogos", label: "Jogos" },
  { route: "aovivo", label: "Ao vivo" },
  { route: "tabela", label: "Tabela" },
  { route: "times", label: "Times" },
  { route: "votos", label: "Minha área" },
];

export function TabBar({ route }: { route: Route }) {
  return (
    <nav className="tabbar" aria-label="Seções">
      <div className="tabbar__inner">
        {TABS.map((t) => (
          <a key={t.route} href={`#/${t.route}`} className="tabbar__tab" aria-current={route === t.route ? "page" : undefined}>
            {t.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
