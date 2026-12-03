import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import { buildGroupQueue } from "../../lib/queue";
import { messageFor } from "../../messages";
import type { Grp, Match, State } from "../../types";
import { MatchCard } from "../MatchCard";
import { ConfirmSheet } from "./ConfirmSheet";
import type { AdminRunner } from "./useAdminRunner";

type Props = { state: State; crests: Record<string, string>; admin: AdminRunner };

const TIE = "Não pode terminar empatado";
// Ouro e prata formam uma fila só; a 1ª fase não troca de lugar com a 2ª.
const kind = (m: Match) => (m.phase === "grupo" ? "grupo" : "mata-mata");

export function MatchesAdmin({ state, crests, admin }: Props) {
  const matches = [...state.matches].sort((a, b) => a.seq - b.seq);
  const group = matches.filter((m) => m.phase === "grupo");
  const untouched = group.length > 0 && group.every((m) => m.status === "agendado") && matches.length === group.length;
  const [error, setError] = useState<string | null>(null);
  const [erasing, setErasing] = useState(false);
  const refs = useRef(new Map<string, HTMLDivElement>());

  // Ao abrir, leva o organizador ao jogo da vez: o primeiro que ainda não terminou.
  useEffect(() => {
    const next = matches.find((m) => m.status !== "encerrado");
    const el = next && refs.current.get(next.id);
    if (!el || next === matches[0]) return;
    el.scrollIntoView?.({ block: "center" });
    el.focus({ preventScroll: true });
  }, []);

  // Sorteio dos grupos: fica só na tela até gerar os jogos; aí o servidor grava o grupo de cada time.
  const [draw, setDraw] = useState<Record<string, Grp>>({});
  const inGroup = (g: Grp) => state.teams.filter((t) => draw[t.id] === g).map((t) => t.id);
  const drawReady = state.teams.length === 8 && inGroup("A").length === 4 && inGroup("B").length === 4;

  function shuffle() {
    const ids = state.teams.map((t) => t.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setDraw(Object.fromEntries(ids.map((id, i) => [id, i < ids.length / 2 ? "A" : "B"])));
  }

  async function generate() {
    const a = inGroup("A");
    const b = inGroup("B");
    setError(await admin.run((pin) => api.adminGenerateGroup(pin, { a, b, pairs: buildGroupQueue(a, b) })));
  }

  return (
    <div className="stack">
      {matches.length === 0 && (
        <>
          <p className="empty">Os jogos ainda não foram montados</p>
          {state.teams.length === 8 && (
            <>
              <h3 className="admin-sub">Grupos</h3>
              <p className="admin-hint">Marque o grupo de cada time (4 em cada) ou deixe o app sortear.</p>
              <ul className="draw">
                {state.teams.map((t) => (
                  <li key={t.id} className="draw__row">
                    <span className="draw__name">{t.name}</span>
                    {(["A", "B"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={`btn draw__pick${draw[t.id] === g ? " draw__pick--on" : ""}`}
                        aria-pressed={draw[t.id] === g}
                        aria-label={`${t.name} no Grupo ${g}`}
                        onClick={() => setDraw((d) => ({ ...d, [t.id]: g }))}
                      >
                        {g}
                      </button>
                    ))}
                  </li>
                ))}
              </ul>
              <p className="admin-hint" role="status">Grupo A: {inGroup("A").length} de 4 · Grupo B: {inGroup("B").length} de 4</p>
              <button type="button" className="btn btn--ghost btn--block" disabled={admin.busy} onClick={shuffle}>
                Sortear grupos
              </button>
            </>
          )}
          <button type="button" className="btn btn--primary btn--block" disabled={admin.busy || !drawReady} onClick={() => void generate()}>
            Gerar jogos da 1ª fase
          </button>
          {state.teams.length !== 8 && <p className="admin-hint">São necessários exatamente 8 times (hoje há {state.teams.length}). Cadastre em Times.</p>}
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}

      {matches.map((m, i) => (
        <div key={m.id} className="admin-match" tabIndex={-1} ref={(el) => void (el ? refs.current.set(m.id, el) : refs.current.delete(m.id))}>
          <MatchItem match={m} index={i} list={matches} state={state} crests={crests} admin={admin} />
        </div>
      ))}

      {untouched && (
        <button type="button" className="btn btn--ghost btn--block" disabled={admin.busy} onClick={() => setErasing(true)}>
          Apagar jogos da 1ª fase
        </button>
      )}
      {erasing && (
        <ConfirmSheet
          title="Apagar jogos da 1ª fase"
          confirmLabel="Sim, apagar jogos"
          busy={admin.busy}
          onClose={() => setErasing(false)}
          onConfirm={() => admin.run((pin) => api.adminResetGroup(pin), "reset_group")}
        >
          <p>Os 12 jogos da 1ª fase e os grupos serão apagados. Depois você pode sortear e gerar de novo. Apagar?</p>
        </ConfirmSheet>
      )}
    </div>
  );
}

type ItemProps = { match: Match; index: number; list: Match[]; state: State; crests: Record<string, string>; admin: AdminRunner };

const str = (n: number | null) => (n === null ? "" : String(n));
const parse = (v: string) => (v === "" ? null : Number(v));

function MatchItem({ match: m, index, list, state, crests, admin }: ItemProps) {
  const [a, setA] = useState(str(m.score_a));
  const [b, setB] = useState(str(m.score_b));
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ a: number; b: number } | null>(null);
  const [reverting, setReverting] = useState(false);

  useEffect(() => {
    setA(str(m.score_a));
    setB(str(m.score_b));
  }, [m.score_a, m.score_b, m.status]);

  const name = (id: string | null) => state.teams.find((t) => t.id === id)?.name ?? "A definir";
  const nameA = name(m.team_a);
  const nameB = name(m.team_b);
  const ready = m.team_a !== null && m.team_b !== null;
  const correction = m.status === "encerrado";

  const canMove = (dir: -1 | 1) => {
    const n = list[index + dir];
    return m.status === "agendado" && !!n && n.status === "agendado" && kind(n) === kind(m);
  };

  async function act(fn: (pin: string) => Promise<unknown>) {
    const message = await admin.run(fn);
    setError(message);
    return message === null;
  }

  function review() {
    const sa = parse(a);
    const sb = parse(b);
    if (sa === null || sb === null) return setError(messageFor("score_required"));
    if (sa === sb) return setError(TIE);
    setError(null);
    setConfirming({ a: sa, b: sb });
  }

  const digits = (set: (v: string) => void) => (e: { target: { value: string } }) => set(e.target.value.replace(/[^0-9]/g, "").slice(0, 3));

  const inputs = (
    <div className="score-edit">
      <label className="score-edit__col">
        <span className="score-edit__team">Placar de {nameA}</span>
        <input className="score-edit__input" inputMode="numeric" autoComplete="off" value={a} onChange={digits(setA)} />
      </label>
      <span className="match__x" aria-hidden="true">x</span>
      <label className="score-edit__col">
        <span className="score-edit__team">Placar de {nameB}</span>
        <input className="score-edit__input" inputMode="numeric" autoComplete="off" value={b} onChange={digits(setB)} />
      </label>
    </div>
  );

  return (
    <MatchCard match={m} state={state} crests={crests}>
      {m.status === "agendado" && (
        <div className="admin-actions">
          <button
            type="button"
            className="btn btn--primary admin-actions__main"
            disabled={admin.busy || !ready}
            onClick={() => void act((pin) => api.adminSetMatch(pin, m.id, "ao_vivo", null, null))}
          >
            Começar<span className="sr-only"> jogo {m.seq}</span>
          </button>
          <button type="button" className="btn btn--ghost btn--icon" aria-label={`Subir jogo ${m.seq}`} disabled={admin.busy || !canMove(-1)} onClick={() => void act((pin) => api.adminMoveMatch(pin, m.id, -1))}>
            <span aria-hidden="true">↑</span>
          </button>
          <button type="button" className="btn btn--ghost btn--icon" aria-label={`Descer jogo ${m.seq}`} disabled={admin.busy || !canMove(1)} onClick={() => void act((pin) => api.adminMoveMatch(pin, m.id, 1))}>
            <span aria-hidden="true">↓</span>
          </button>
        </div>
      )}
      {m.status === "agendado" && !ready && <p className="admin-hint">Aguardando o fim das semifinais.</p>}

      {m.status === "ao_vivo" && (
        <>
          {inputs}
          <button type="button" className="btn btn--primary btn--block" disabled={admin.busy} onClick={review}>
            Encerrar<span className="sr-only"> jogo {m.seq}</span>
          </button>
          <button type="button" className="btn-quiet" disabled={admin.busy} onClick={() => setReverting(true)}>
            Voltar para agendado<span className="sr-only"> o jogo {m.seq}</span>
          </button>
        </>
      )}

      {correction && !editing && (
        <button type="button" className="btn btn--ghost btn--block" disabled={admin.busy} onClick={() => setEditing(true)}>
          Corrigir placar<span className="sr-only"> do jogo {m.seq}</span>
        </button>
      )}
      {correction && editing && (
        <>
          {inputs}
          <div className="admin-actions">
            <button type="button" className="btn btn--primary admin-actions__main" disabled={admin.busy} onClick={review}>
              Salvar correção
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setEditing(false);
                setError(null);
                setA(str(m.score_a));
                setB(str(m.score_b));
              }}
            >
              Cancelar
            </button>
          </div>
        </>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}

      {reverting && (
        <ConfirmSheet
          title={`Jogo ${m.seq}`}
          confirmLabel="Sim, voltar para agendado"
          busy={admin.busy}
          onClose={() => setReverting(false)}
          onConfirm={() => admin.run((pin) => api.adminSetMatch(pin, m.id, "agendado", null, null))}
        >
          <p>{nameA} x {nameB} sai do ar e o placar parcial é apagado. Voltar para agendado?</p>
        </ConfirmSheet>
      )}

      {confirming && (
        <ConfirmSheet
          title={correction ? `Corrigir jogo ${m.seq}` : `Encerrar jogo ${m.seq}`}
          confirmLabel={correction ? "Sim, corrigir" : "Sim, encerrar"}
          busy={admin.busy}
          onClose={() => setConfirming(null)}
          onConfirm={async () => {
            const message = await admin.run((pin) => api.adminSetMatch(pin, m.id, "encerrado", confirming.a, confirming.b));
            if (!message) setEditing(false);
            return message;
          }}
        >
          <p>{nameA} {confirming.a} x {confirming.b} {nameB}. {correction ? "Salvar a correção?" : "Encerrar?"}</p>
        </ConfirmSheet>
      )}
    </MatchCard>
  );
}
