// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({ api: { myVotes: vi.fn() } }));
vi.mock("./useTournament", () => ({
  useTournament: () => ({ state: null, crests: {}, offline: true, refresh: async () => {} }),
}));
import App from "./App";

afterEach(cleanup);

describe("App", () => {
  it("primeira busca falhou: mostra aviso de conexão em vez de Carregando", () => {
    render(<App />);
    expect(screen.getByText("Sem conexão. Tentando de novo…")).toBeTruthy();
    expect(screen.queryByText("Carregando…")).toBeNull();
  });
});
