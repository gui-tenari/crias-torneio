const LIMIT = 60000;

async function load(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; release(): void }> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close?.() };
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
}

export async function resizeToDataUrl(file: File, max = 256): Promise<string> {
  const img = await load(file);
  try {
    let scale = Math.min(1, max / Math.max(img.width, img.height));
    // Primeiro baixa a qualidade; se ainda não couber (imagem com muito detalhe), encolhe e recomeça.
    for (let round = 0; round < 8; round++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas_unavailable");
      // JPEG não tem transparência: sem o fundo branco um PNG transparente ficaria preto.
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img.source, 0, 0, canvas.width, canvas.height);
      for (let q = 0.8; q >= 0.3; q -= 0.1) {
        const url = canvas.toDataURL("image/jpeg", q);
        if (url.length < LIMIT) return url;
      }
      scale *= 0.75;
    }
    throw new Error("image_too_large");
  } finally {
    img.release();
  }
}
