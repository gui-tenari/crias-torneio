import { useState, type ChangeEvent } from "react";
import { resizeToDataUrl } from "../../lib/image";

type Props = {
  label: string;
  /** Texto só para leitor de tela, para distinguir vários botões iguais na mesma tela. */
  srSuffix?: string;
  /** Devolve a mensagem de erro, ou null se deu certo. */
  onUpload(dataUrl: string): Promise<string | null>;
};

export function CrestUpload({ label, srSuffix, onUpload }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    setDone(false);
    let dataUrl: string;
    try {
      dataUrl = await resizeToDataUrl(file);
    } catch {
      setError("Não consegui ler essa imagem. Tente outra.");
      setBusy(false);
      return;
    }
    const message = await onUpload(dataUrl);
    setError(message);
    setDone(message === null);
    setBusy(false);
  }

  return (
    <div className="crest-upload">
      <label className="btn btn--ghost" aria-disabled={busy}>
        <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => void pick(e)} />
        {busy ? "Enviando…" : label}
        {srSuffix && <span className="sr-only"> {srSuffix}</span>}
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {done && <p className="voted" role="status">Brasão atualizado</p>}
    </div>
  );
}
