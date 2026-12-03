// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseLiveMessage, type JoinLive, type LiveMessage } from "../live";
import { LiveReactions } from "./LiveReactions";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// Sala falsa: o que é enviado volta para a própria tela, como no canal de verdade.
function fakeRoom() {
  const sent: LiveMessage[] = [];
  let deliver: (m: LiveMessage) => void = () => {};
  const leave = vi.fn();
  const join: JoinLive = (_id, onMessage) => {
    deliver = onMessage;
    return { send: (m) => { sent.push(m); onMessage(m); }, leave };
  };
  return { join, sent, leave, receive: (m: LiveMessage) => act(() => deliver(m)) };
}

describe("LiveReactions", () => {
  it("tocar num emoji envia a reação e ela aparece subindo na tela", async () => {
    const room = fakeRoom();
    const { container } = render(<LiveReactions matchId="m1" playerName={null} join={room.join} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Fogo" }));
    expect(room.sent).toEqual([{ kind: "emoji", emoji: "🔥" }]);
    expect(container.querySelector(".float--emoji")?.textContent).toBe("🔥");
  });

  it("visitante não tem campo de comentário; jogador logado comenta com o primeiro nome", async () => {
    const room = fakeRoom();
    const { rerender, container } = render(<LiveReactions matchId="m1" playerName={null} join={room.join} />);
    expect(screen.queryByLabelText("Comentário")).toBeNull();
    expect(screen.getByRole("link", { name: "Minha área" })).toBeTruthy();

    rerender(<LiveReactions matchId="m1" playerName="Marina Costa" join={room.join} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Comentário"), "  que   ponto!  ");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(room.sent).toEqual([{ kind: "comment", text: "que ponto!", name: "Marina" }]);
    expect(container.querySelector(".float--comment")?.textContent).toBe("Marina que ponto!");
    expect((screen.getByLabelText("Comentário") as HTMLInputElement).value).toBe("");
    // Intervalo entre comentários: o botão fica travado logo depois de enviar.
    await user.type(screen.getByLabelText("Comentário"), "outro");
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("o que chega de outros aparelhos aparece e some sozinho; sair da tela deixa a sala", () => {
    vi.useFakeTimers();
    const room = fakeRoom();
    const { container, unmount } = render(<LiveReactions matchId="m1" playerName={null} join={room.join} />);
    room.receive({ kind: "emoji", emoji: "👏" });
    room.receive({ kind: "comment", text: "vamooo", name: "Leo" });
    expect(container.querySelectorAll(".float")).toHaveLength(2);
    act(() => void vi.advanceTimersByTime(3000));
    expect(container.querySelectorAll(".float--emoji")).toHaveLength(0);
    expect(container.querySelectorAll(".float--comment")).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(4000));
    expect(container.querySelectorAll(".float")).toHaveLength(0);
    unmount();
    expect(room.leave).toHaveBeenCalledOnce();
  });
});

describe("parseLiveMessage", () => {
  it("aceita só emoji da lista e comentário com nome, cortando o tamanho", () => {
    expect(parseLiveMessage({ kind: "emoji", emoji: "🔥" })).toEqual({ kind: "emoji", emoji: "🔥" });
    expect(parseLiveMessage({ kind: "emoji", emoji: "<img>" })).toBeNull();
    expect(parseLiveMessage({ kind: "comment", text: "x".repeat(500), name: "Leo" })).toEqual({ kind: "comment", text: "x".repeat(60), name: "Leo" });
    expect(parseLiveMessage({ kind: "comment", text: "   ", name: "Leo" })).toBeNull();
    expect(parseLiveMessage({ kind: "comment", text: "oi" })).toBeNull();
    expect(parseLiveMessage("oi")).toBeNull();
    expect(parseLiveMessage(null)).toBeNull();
  });
});
