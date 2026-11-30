import { useState, type ReactNode } from "react";
import { Sheet } from "../Sheet";

type Props = {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busy: boolean;
  /** Devolve a mensagem de erro, ou null se deu certo (a folha fecha). */
  onConfirm(): Promise<string | null>;
  onClose(): void;
};

export function ConfirmSheet({ title, children, confirmLabel, busy, onConfirm, onClose }: Props) {
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setError(null);
    const message = await onConfirm();
    if (message) setError(message);
    else onClose();
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="confirm">{children}</div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="login__actions">
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void confirm()}>{confirmLabel}</button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>Voltar</button>
      </div>
    </Sheet>
  );
}
