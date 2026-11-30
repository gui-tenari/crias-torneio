// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { resizeToDataUrl } from "./image";

afterEach(() => vi.restoreAllMocks());

// Canvas falso: o tamanho do resultado cresce com a área e a qualidade, como um JPEG de verdade.
function mockCanvas(source: { width: number; height: number }) {
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ ...source, close: () => {} })));
  const real = document.createElement.bind(document);
  const drawn: { w: number; h: number }[] = [];
  vi.spyOn(document, "createElement").mockImplementation(((tag: string) => {
    if (tag !== "canvas") return real(tag);
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ fillRect: () => {}, drawImage: (_i: unknown, _x: number, _y: number, w: number, h: number) => drawn.push({ w, h }) }),
      toDataURL: (type: string, q: number) => `data:${type};base64,${"A".repeat(Math.round(canvas.width * canvas.height * q * 2))}`,
    };
    return canvas as unknown as HTMLCanvasElement;
  }) as typeof document.createElement);
  return drawn;
}

describe("resizeToDataUrl", () => {
  it("devolve JPEG abaixo de 60000 caracteres mesmo para imagem grande", async () => {
    const drawn = mockCanvas({ width: 4000, height: 3000 });
    const url = await resizeToDataUrl(new File(["x"], "foto.png", { type: "image/png" }));
    expect(url.startsWith("data:image/jpeg")).toBe(true);
    expect(url.length).toBeLessThan(60000);
    expect(Math.max(drawn[0].w, drawn[0].h)).toBe(256);
  });

  it("não amplia imagem pequena", async () => {
    const drawn = mockCanvas({ width: 100, height: 80 });
    await resizeToDataUrl(new File(["x"], "p.png"));
    expect(drawn[0]).toEqual({ w: 100, h: 80 });
  });

  it("reduz também as dimensões quando só a qualidade não basta", async () => {
    mockCanvas({ width: 2000, height: 2000 });
    const url = await resizeToDataUrl(new File(["x"], "g.png"), 1000);
    expect(url.length).toBeLessThan(60000);
  });
});
