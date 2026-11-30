export function OfflineNotice({ offline }: { offline: boolean }) {
  if (!offline) return null;
  return (
    <p className="notice" role="status">
      Sem conexão, mostrando os últimos dados
    </p>
  );
}
