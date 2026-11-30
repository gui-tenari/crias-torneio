import { api } from "../api";
import { ApiError } from "../apiTypes";
import { CrestUpload } from "../components/admin/CrestUpload";
import { Crest } from "../components/Crest";
import { OfflineNotice } from "../components/OfflineNotice";
import { messageFor } from "../messages";
import type { Session } from "../session";
import type { PageProps } from "./Jogos";

type Props = PageProps & { session?: Session; refresh?: () => Promise<void> };

export function Times({ state, crests, offline, session, refresh }: Props) {
  const { player, pin } = session ?? { player: null, pin: null };

  async function changeCrest(teamId: string, dataUrl: string): Promise<string | null> {
    if (!player || !pin) return messageFor("wrong_pin");
    try {
      await api.setCrest(player.id, pin, teamId, dataUrl);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "network";
      if (code === "wrong_pin") session?.signOut();
      return messageFor(code);
    }
    await refresh?.();
    return null;
  }

  return (
    <div className="page">
      <OfflineNotice offline={offline} />
      <h2 className="section-title">Times</h2>
      {state.teams.length === 0 && <p className="empty">Ainda não há times cadastrados</p>}
      <div className="teams">
        {state.teams.map((t) => (
          <article key={t.id} className="team">
            <div className="team__head">
              <Crest team={t} crests={crests} size="lg" />
              <h3 className="team__name">{t.name}</h3>
            </div>
            {player?.team_id === t.id && (
              <CrestUpload label="Trocar brasão" onUpload={(dataUrl) => changeCrest(t.id, dataUrl)} />
            )}
            <ul className="roster">
              {state.players
                .filter((p) => p.team_id === t.id)
                .map((p) => (
                  <li key={p.id}>
                    <span className={`gender gender--${p.gender}`} title={p.gender === "F" ? "Feminino" : "Masculino"}>
                      <span aria-hidden="true">{p.gender}</span>
                      <span className="sr-only">{p.gender === "F" ? "Feminino" : "Masculino"}</span>
                    </span>
                    {p.name}
                  </li>
                ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
