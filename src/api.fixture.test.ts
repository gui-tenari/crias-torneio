import { describe, expect, it } from "vitest";
import { buildFixtureWorld, createFixtureApi } from "./api.fixture";
import { ApiError } from "./apiTypes";
import { buildQueue } from "./lib/queue";

const PIN = "organiza9999";
const setup = () => {
  const world = buildFixtureWorld();
  world.matches = [];
  return { api: createFixtureApi(world), ids: world.teams.map((t) => t.id) };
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
    const queue = buildQueue(ids);
    expect(queue).toHaveLength(28);
    expect(new Set(queue.map(([a, b]) => [a, b].sort().join("|"))).size).toBe(28);
    expect(await code(api.adminGenerateGroup(PIN, queue.slice(0, 27)))).toBe("invalid_input");
    expect(await code(api.adminGenerateGroup(PIN, [...queue.slice(0, 27), queue[0]]))).toBe("invalid_input");
    const reversedDup = [...queue.slice(0, 27), [queue[0][1], queue[0][0]]] as [string, string][];
    expect(await code(api.adminGenerateGroup(PIN, reversedDup))).toBe("invalid_input");
    expect(await code(api.adminGenerateGroup(PIN, [...queue.slice(0, 27), [ids[0], ids[0]]]))).toBe("invalid_input");
    expect(await code(api.adminGenerateGroup(PIN, [...queue.slice(0, 27), [ids[0], "nao-existe"]]))).toBe("invalid_input");
    expect(await code(api.adminGenerateGroup(PIN, queue))).toBe("ok");
  });

  it("adminSetMatch: partida desconhecida ou status fora dos três valores é invalid_input", async () => {
    const { api, ids } = setup();
    await api.adminGenerateGroup(PIN, buildQueue(ids));
    const id = (await api.getState()).matches[0].id;
    expect(await code(api.adminSetMatch(PIN, "nao-existe", "ao_vivo", null, null))).toBe("invalid_input");
    expect(await code(api.adminSetMatch(PIN, id, "pausado" as never, null, null))).toBe("invalid_input");
    expect(await code(api.adminSetMatch(PIN, id, "ao_vivo", null, null))).toBe("ok");
  });

  it("adminMoveMatch: dir diferente de -1/1 é invalid_input", async () => {
    const { api, ids } = setup();
    await api.adminGenerateGroup(PIN, buildQueue(ids));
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
