import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// O build vai direto para o wwwroot da API .NET, que serve o portal.
// Em desenvolvimento (npm run dev), as chamadas são repassadas para a API em http://localhost:5080.
const api = "http://localhost:5080";
export default defineConfig({
  plugins: [react()],
  build: { outDir: "../backend/src/Consolidacao.Api/wwwroot", emptyOutDir: true },
  server: { port: 5173, proxy: { "/api": api, "/app": api, "/runtime": api, "/healthz": api } },
});
