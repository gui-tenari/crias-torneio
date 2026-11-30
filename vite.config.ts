import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "VITE_");
  if (mode === "production" && !env.VITE_SUPABASE_URL) {
    throw new Error("VITE_SUPABASE_URL é obrigatória no build de produção (sem ela o app usaria dados de exemplo).");
  }
  if (mode === "production" && !env.VITE_SUPABASE_KEY) {
    throw new Error("VITE_SUPABASE_KEY é obrigatória no build de produção (sem ela a página abre em branco).");
  }
  return {
    base: "./",
    plugins: [react()],
    test: { environment: "node" },
  };
});
