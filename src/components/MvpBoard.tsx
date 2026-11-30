import type { State } from "../types";

export function MvpBoard({ state }: { state: State }) {
  if (!state.mvp_revealed || state.mvp.length === 0) return null;
  const teamName = (teamId: string | null) => state.teams.find((t) => t.id === teamId)?.name;

  const winners = (["F", "M"] as const).map((g) => {
    const rows = state.mvp
      .map((r) => ({ ...r, player: state.players.find((p) => p.id === r.player_id) }))
      .filter((r) => r.player?.gender === g && r.votes > 0);
    const top = Math.max(0, ...rows.map((r) => r.votes));
    return { gender: g, rows: rows.filter((r) => r.votes === top) };
  });

  return (
    <section className="mvp" aria-labelledby="mvp-title">
      <h3 id="mvp-title" className="section-title">MVP do torneio</h3>
      <div className="mvp__grid">
        {winners.map(({ gender, rows }) => (
          <div key={gender} className="mvp__card">
            <span className="mvp__label">{gender === "F" ? "MVP feminino" : "MVP masculino"}</span>
            {rows.length === 0 && <span className="mvp__name">Sem votos</span>}
            {rows.map((r) => (
              <div key={r.player_id}>
                <span className="mvp__name">{r.player?.name}</span>
                <span className="mvp__meta">
                  {teamName(r.player?.team_id ?? null)} · {r.votes} {r.votes === 1 ? "voto" : "votos"}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
