import type { StandingsRow } from "../lib/standings";
import type { Team } from "../types";
import { Crest } from "./Crest";

type Props = { rows: StandingsRow[]; teams: Team[]; crests: Record<string, string> };

export function StandingsTable({ rows, teams, crests }: Props) {
  const team = (id: string) => teams.find((t) => t.id === id);
  return (
    <div className="table-wrap">
      <table className="standings">
        <caption className="sr-only">Classificação da 1ª fase</caption>
        <thead>
          <tr>
            <th scope="col" className="num">#</th>
            <th scope="col" colSpan={2}>Time</th>
            <th scope="col" className="num" title="Jogos">J</th>
            <th scope="col" className="num" title="Vitórias">V</th>
            <th scope="col" className="num" title="Derrotas">D</th>
            <th scope="col" className="num" title="Saldo de pontos">Saldo</th>
            <th scope="col" className="num" title="Pontos feitos">PF</th>
          </tr>
        </thead>
        {rows.map((r, i) => {
          const t = team(r.teamId);
          const zone = r.position <= 4 ? "ouro" : "prata";
          const first = i === 0 || (rows[i - 1].position <= 4) !== (r.position <= 4);
          return (
            <tbody key={r.teamId} className={`zone zone--${zone}`}>
              {first && (
                <tr className="zone__label">
                  <th colSpan={8} scope="colgroup">
                    {zone === "ouro" ? "Zona Ouro · 1º ao 4º" : "Zona Prata · 5º ao 8º"}
                  </th>
                </tr>
              )}
              <tr>
                <td className="num pos">{r.position}</td>
                <td className="crest-cell">{t && <Crest team={t} crests={crests} size="sm" />}</td>
                <th scope="row" className="name">{r.name}</th>
                <td className="num">{r.played}</td>
                <td className="num">{r.wins}</td>
                <td className="num">{r.losses}</td>
                <td className="num">{r.pointDiff > 0 ? `+${r.pointDiff}` : r.pointDiff}</td>
                <td className="num">{r.pointsFor}</td>
              </tr>
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
