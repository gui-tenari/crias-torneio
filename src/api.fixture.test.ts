import { describe, expect, it } from "vitest";
import { buildFixtureWorld, createFixtureApi } from "./api.fixture";
import { ApiError } from "./apiTypes";
import { buildGroupQueue } from "./lib/queue";

const PIN = "organiza9999";
const setup = () => {
  const world = buildFixtureWorld();
  world.matches = [];
  return { api: createFixtureApi(world), ids: world.teams.map((t) => t.id) };
};
const drawOf = (ids: string[]) => {
  const a = ids.slice(0, 4);
  const b = ids.slice(4, 8);
  return { a, b, pairs: buildGroupQueue(a, b) };
};
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof ApiError ? e.code : "other";
  }
  return "ok";
};

describe("fixture mirrors server input validation", () => {
  it("adminGenerateGroup aceita buildQueue e recusa pares inválidos com invalid_input", async () => {
    const { api, ids } = setup();
    const draw = drawOf(ids);
    const { a, b, pairs: queue } = draw;
    const gen = (pairs: [string, string][], ga = a, gb = b) => code(api.adminGenerateGroup(PIN, { a: ga, b: gb, pairs }));
    expect(queue).toHaveLength(12);
    expect(new Set(queue.map(([x, y]) => [x, y].sort().join("|"))).size).toBe(12);
    expect(await gen(queue.slice(0, 11))).toBe("invalid_input");
    expect(await gen([...queue.slice(0, 11), queue[0]])).toBe("invalid_input");
    expect(await gen([...queue.slice(0, 11), [queue[0][1], queue[0][0]]])).toBe("invalid_input");
    expect(await gen([...queue.slice(0, 11), [ids[0], ids[0]]])).toBe("invalid_input");
    expect(await gen([...queue.slice(0, 11), [ids[0], "nao-existe"]])).toBe("invalid_input");
    expect(await gen([...queue.slice(0, 11), [ids[0], ids[4]]])).toBe("invalid_input");
    expect(await gen(queue, ids.slice(0, 5), ids.slice(5))).toBe("invalid_input");
    expect(await gen(queue, a, [ids[0], ...ids.slice(5)])).toBe("invalid_input");
    expect(await code(api.adminGenerateGroup(PIN, queue as never))).toBe("invalid_input");
    expect((await api.getState()).matches).toHaveLength(0);
    expect(await code(api.adminGenerateGroup(PIN, draw))).toBe("ok");
    const state = await api.getState();
    expect(state.matches).toHaveLength(12);
    expect(state.teams.filter((t) => t.grp === "A").map((t) => t.id).sort()).toEqual([...a].sort());
  });

  it("adminSetMatch: partida desconhecida ou status fora dos três valores é invalid_input", async () => {
    const { api, ids } = setup();
    await api.adminGenerateGroup(PIN, drawOf(ids));
    const id = (await api.getState()).matches[0].id;
    expect(await code(api.adminSetMatch(PIN, "nao-existe", "ao_vivo", null, null))).toBe("invalid_input");
    expect(await code(api.adminSetMatch(PIN, id, "pausado" as never, null, null))).toBe("invalid_input");
    expect(await code(api.adminSetMatch(PIN, id, "ao_vivo", null, null))).toBe("ok");
  });

  it("adminMoveMatch: dir diferente de -1/1 é invalid_input", async () => {
    const { api, ids } = setup();
    await api.adminGenerateGroup(PIN, drawOf(ids));
    const id = (await api.getState()).matches[1].id;
    expect(await code(api.adminMoveMatch(PIN, id, 2 as never))).toBe("invalid_input");
    expect(await code(api.adminMoveMatch(PIN, id, 1))).toBe("ok");
  });

  it("adminGenerateBracket: arrays com tamanho errado, repetidos ou desconhecidos são invalid_input", async () => {
    const world = buildFixtureWorld();
    for (const m of world.matches) Object.assign(m, { status: "encerrado", score_a: 21, score_b: 10 });
    const api = createFixtureApi(world);
    const ids = world.teams.map((t) => t.id);
    expect(await code(api.adminGenerateBracket(PIN, ids.slice(0, 3), ids.slice(3, 8)))).toBe("invalid_input");
    expect(await code(api.adminGenerateBracket(PIN, ids.slice(0, 4), [ids[0], ...ids.slice(5, 8)]))).toBe("invalid_input");
    expect(await code(api.adminGenerateBracket(PIN, ids.slice(0, 4), [...ids.slice(4, 7), "nao-existe"]))).toBe("invalid_input");
    expect(await code(api.adminGenerateBracket(PIN, ids.slice(0, 4), ids.slice(4, 8)))).toBe("ok");
  });

  it("adminAddPlayer: gênero fora de F/M é invalid_input", async () => {
    const { api } = setup();
    expect(await code(api.adminAddPlayer(PIN, "Fulano", "X" as never))).toBe("invalid_input");
    expect(await code(api.adminAddPlayer(PIN, "Fulano", "M"))).toBe("ok");
  });

  it("adminSetCrest: só data:image é aceito; URL externa é invalid_input", async () => {
    const { api, ids } = setup();
    expect(await code(api.adminSetCrest(PIN, ids[0], "https://evil.example/pixel.png"))).toBe("invalid_input");
    expect(await code(api.adminSetCrest(PIN, ids[0], "data:image/jpeg;base64,AAAA"))).toBe("ok");
  });
});
