import type { Match, State } from "../types";
import { MatchCard } from "./MatchCard";

const ORDER: Match["stage"][] = ["semi1", "semi2", "terceiro", "final"];

type Props = { phase: "ouro" | "prata"; state: State; crests: Record<string, string> };

export function BracketView({ phase, state, crests }: Props) {
  const matches = state.matches
    .filter((m) => m.phase === phase)
    .sort((a, b) => ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage));
  if (matches.length === 0) return null;

  const final = matches.find((m) => m.stage === "final");
  let champion: string | null = null;
  if (final && final.status === "encerrado" && final.score_a != null && final.score_b != null) {
    const id = final.score_a > final.score_b ? final.team_a : final.team_b;
    champion = state.teams.find((t) => t.id === id)?.name ?? null;
  }

  return (
    <section className={`bracket bracket--${phase}`} aria-labelledby={`bracket-${phase}`}>
      <h3 id={`bracket-${phase}`} className="section-title">
        Chave {phase === "ouro" ? "Ouro" : "Prata"}
      </h3>
      {champion && <p className="champion">Campeão {phase === "ouro" ? "Ouro" : "Prata"}: {champion}</p>}
      <div className="stack">
        {matches.map((m) => (
          <MatchCard key={m.id} match={m} state={state} crests={crests} />
        ))}
      </div>
    </section>
  );
}
