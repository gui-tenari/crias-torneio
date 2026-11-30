// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { buildFixtureWorld, fixtureState } from "../api.fixture";
import type { Match } from "../types";
import { Jogos } from "./Jogos";

afterEach(cleanup);

const state = () => fixtureState(buildFixtureWorld());
const section = (name: string) => within(screen.getByRole("region", { name }));

describe("Jogos", () => {
  it("mostra o jogo ao vivo em Agora e os agendados em ordem de seq", () => {
    render(<Jogos state={state()} crests={{}} offline={false} />);
    expect(section("Agora").getByText("Jogo 11")).toBeTruthy();

    const nums = section("Próximos")
      .getAllByText(/^Jogo \d+$/)
      .map((el) => Number(el.textContent!.replace("Jogo ", "")));
    expect(nums[0]).toBe(12);
    expect(nums).toEqual([...nums].sort((a, b) => a - b));
    expect(nums).toHaveLength(17);
  });

  it("mostra os encerrados do mais recente para o mais antigo", () => {
    render(<Jogos state={state()} crests={{}} offline={false} />);
    const nums = section("Encerrados")
      .getAllByText(/^Jogo \d+$/)
      .map((el) => Number(el.textContent!.replace("Jogo ", "")));
    expect(nums[0]).toBe(10);
    expect(nums[nums.length - 1]).toBe(1);
  });

  it("mostra o aviso quando offline", () => {
    render(<Jogos state={state()} crests={{}} offline />);
    expect(screen.getByText("Sem conexão, mostrando os últimos dados")).toBeTruthy();
  });

  it("estado sem jogos mostra o aviso de que ainda não foram montados", () => {
    render(<Jogos state={{ ...state(), matches: [] }} crests={{}} offline={false} />);
    expect(screen.getByText("Os jogos ainda não foram montados")).toBeTruthy();
  });

  it("final sem times mostra Vencedor da semi 1", () => {
    const final: Match = {
      id: "f", phase: "ouro", stage: "final", seq: 36,
      team_a: null, team_b: null, score_a: null, score_b: null, status: "agendado",
    };
    render(<Jogos state={{ ...state(), matches: [final] }} crests={{}} offline={false} />);
    expect(screen.getByText("Vencedor da semi 1")).toBeTruthy();
    expect(screen.getByText("Vencedor da semi 2")).toBeTruthy();
  });

  it("mostra os líderes de MVP no jogo encerrado com votos", () => {
    render(<Jogos state={state()} crests={{}} offline={false} />);
    expect(section("Encerrados").getAllByText("MVP F").length).toBeGreaterThan(0);
  });

  it("renderFooter só aparece nos cards de jogos encerrados", () => {
    render(<Jogos state={state()} crests={{}} offline={false} renderFooter={() => <button>Votar</button>} />);
    expect(screen.getAllByRole("button", { name: "Votar" })).toHaveLength(10);
  });
});
