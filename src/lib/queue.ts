type Round = [string, string][];

// Método do círculo: o primeiro time fica fixo e os demais giram uma posição por rodada.
function circleRounds(teamIds: string[]): Round[] {
  const slots: (string | null)[] = [...teamIds];
  if (slots.length % 2 === 1) slots.push(null);
  const n = slots.length;
  const rounds: Round[] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: Round = [];
    for (let i = 0; i < n / 2; i++) {
      const a = slots[i];
      const b = slots[n - 1 - i];
      if (a === null || b === null) continue;
      pairs.push([a, b]);
    }
    rounds.push(pairs);
    slots.splice(1, 0, slots.pop() as string | null);
  }
  return rounds;
}

export function buildQueue(teamIds: string[]): [string, string][] {
  const queue: [string, string][] = [];
  for (const round of circleRounds(teamIds)) {
    const prev = queue.length ? queue[queue.length - 1] : null;
    const ordered = [...round];
    // Dentro da rodada ninguém repete; só o 1º jogo pode colidir com o último da rodada anterior.
    const first = prev ? ordered.findIndex((p) => !p.some((t) => prev.includes(t))) : 0;
    if (first > 0) ordered.unshift(...ordered.splice(first, 1));
    queue.push(...ordered);
  }
  return queue;
}

// Dois grupos numa quadra só: alterna um jogo de cada grupo, então ninguém joga duas vezes seguidas.
export function buildGroupQueue(a: string[], b: string[]): [string, string][] {
  const ra = circleRounds(a);
  const rb = circleRounds(b);
  const queue: [string, string][] = [];
  for (let r = 0; r < Math.max(ra.length, rb.length); r++) {
    const x = ra[r] ?? [];
    const y = rb[r] ?? [];
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i]) queue.push(x[i]);
      if (y[i]) queue.push(y[i]);
    }
  }
  return queue;
}
