import { useCallback, useState, type FormEvent } from "react";
import { api } from "../api";
import { BracketAdmin } from "../components/admin/BracketAdmin";
import { MatchesAdmin } from "../components/admin/MatchesAdmin";
import { MvpAdmin } from "../components/admin/MvpAdmin";
import { PlayersAdmin } from "../components/admin/PlayersAdmin";
import { TeamsAdmin } from "../components/admin/TeamsAdmin";
import { useAdminRunner } from "../components/admin/useAdminRunner";
import { ApiError } from "../apiTypes";
import { OfflineNotice } from "../components/OfflineNotice";
import { bracketIsStale } from "../lib/bracket";
import { computeStandings } from "../lib/standings";
import { messageFor } from "../messages";
import type { State } from "../types";

const KEY = "crias.admin";

// Se o sessionStorage falhar (modo privado), o PIN vive em memória até recarregar.
let memoryPin: string | null = null;

function readPin(): string | null {
  try {
    return sessionStorage.getItem(KEY) ?? memoryPin;
  } catch {
    return memoryPin;
  }
}

function writePin(pin: string | null) {
  memoryPin = pin;
  try {
    if (pin === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, pin);
  } catch {
    // sem armazenamento: fica a cópia em memória
  }
}

type Props = { state: State; offline?: boolean; crests: Record<string, string>; refresh(): Promise<void> };

const TABS = [
  { id: "jogos", label: "Jogos" },
  { id: "times", label: "Times" },
  { id: "jogadores", label: "Jogadores" },
  { id: "chaves", label: "Chaves" },
  { id: "mvp", label: "MVP" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function Organizar(props: Props) {
  const [pin, setPin] = useState<string | null>(readPin);
  const [lost, setLost] = useState(false);

  const signOut = useCallback(() => {
    writePin(null);
    setPin(null);
  }, []);
  const authLost = useCallback(() => {
    signOut();
    setLost(true);
  }, [signOut]);

  if (pin === null) {
    return (
      <PinEntry
        offline={props.offline ?? false}
        notice={lost ? "O PIN de organizador não vale mais. Entre de novo." : undefined}
        onEnter={(p) => {
          writePin(p);
          setLost(false);
          setPin(p);
        }}
      />
    );
  }
  return <Area {...props} pin={pin} onSignOut={signOut} onAuthLost={authLost} />;
}

function PinEntry({ onEnter, notice, offline }: { onEnter(pin: string): void; notice?: string; offline: boolean }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !value) return;
    setBusy(true);
    setError(null);
    try {
      await api.adminCheck(value);
      onEnter(value);
    } catch (err) {
      setError(messageFor(err instanceof ApiError ? err.code : "network"));
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <OfflineNotice offline={offline} />
      <h2 className="section-title">Organizar</h2>
      <form className="login" onSubmit={(e) => void submit(e)}>
        {notice && <p className="notice" role="status">{notice}</p>}
        <label className="field">
          <span className="field__label">PIN de organizador</span>
          <input className="field__input" type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--primary" disabled={busy || !value}>Entrar</button>
      </form>
    </div>
  );
}

function Area({ state, offline = false, crests, refresh, pin, onSignOut, onAuthLost }: Props & { pin: string; onSignOut(): void; onAuthLost(): void }) {
  const [tab, setTab] = useState<Tab>("jogos");
  const admin = useAdminRunner(pin, onAuthLost, refresh);
  const stale = bracketIsStale(computeStandings(state.teams, state.matches), state.matches);

  return (
    <div className="page">
      <OfflineNotice offline={offline} />
      <div className="page-head">
        <h2 className="section-title">Organizar</h2>
        <button type="button" className="btn btn--ghost" onClick={onSignOut}>Sair</button>
      </div>
      {stale && (
        <p className="form-error" role="alert">
          A classificação mudou depois das chaves. Veja a aba{" "}
          <button type="button" className="link" onClick={() => setTab("chaves")}>Chaves</button>.
        </p>
      )}
      <div className="subtabs" role="tablist" aria-label="Seções do organizador">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="admin-panel"
            className="subtab"
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div id="admin-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "jogos" && <MatchesAdmin state={state} crests={crests} admin={admin} />}
        {tab === "times" && <TeamsAdmin state={state} crests={crests} admin={admin} />}
        {tab === "jogadores" && <PlayersAdmin state={state} admin={admin} />}
        {tab === "chaves" && <BracketAdmin state={state} admin={admin} />}
        {tab === "mvp" && <MvpAdmin state={state} admin={admin} />}
      </div>
    </div>
  );
}
