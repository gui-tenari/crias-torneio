import { describe, expect, it } from "vitest";
import { buildQueue } from "./queue";

const ids = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i));
const key = (p: [string, string]) => [...p].sort().join("-");

describe("buildQueue", () => {
  it("8 times: 28 pares distintos, cada time em exatamente 7", () => {
    const q = buildQueue(ids(8));
    expect(q).toHaveLength(28);
    expect(new Set(q.map(key)).size).toBe(28);
    for (const t of ids(8)) expect(q.filter((p) => p.includes(t))).toHaveLength(7);
  });

  it("8 times: nenhum time em dois jogos consecutivos", () => {
    const q = buildQueue(ids(8));
    for (let i = 1; i < q.length; i++) {
      expect(q[i].some((t) => q[i - 1].includes(t))).toBe(false);
    }
  });

  it("é determinístico", () => {
    expect(buildQueue(ids(8))).toEqual(buildQueue(ids(8)));
  });

  it("6 times: 15 pares, cada time em 5, nenhum em três consecutivos", () => {
    const q = buildQueue(ids(6));
    expect(q).toHaveLength(15);
    expect(new Set(q.map(key)).size).toBe(15);
    for (const t of ids(6)) expect(q.filter((p) => p.includes(t))).toHaveLength(5);
    for (let i = 2; i < q.length; i++) {
      for (const t of q[i]) {
        expect(q[i - 1].includes(t) && q[i - 2].includes(t)).toBe(false);
      }
    }
  });
});
