import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { Shell } from "./shell/Shell";
import { Futuro } from "./modules/futuro/Futuro";
import { Consolidador } from "./modules/consolidador/Consolidador";
import { Pendente } from "./modules/pendente/Pendente";
import "./shell/shell.css";

// O leitor de PDF (pdf.js) só é baixado quando a tela de leitura é aberta.
const LeituraExtrato = lazy(() => import("./modules/consolidador/LeituraExtrato").then((m) => ({ default: m.LeituraExtrato })));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Navigate to="/consolidador/leitura" replace />} />
          <Route path="consultor/*" element={<Pendente modulo="consultor" />} />
          <Route path="consolidador" element={<Consolidador />}>
            <Route index element={<Navigate to="leitura" replace />} />
            <Route path="leitura" element={<Suspense fallback={<p className="mmut">Carregando o leitor de PDF…</p>}><LeituraExtrato /></Suspense>} />
            <Route path="*" element={<Pendente modulo="consolidador" embutido />} />
          </Route>
          <Route path="insights/*" element={<Pendente modulo="insights" />} />
          <Route path="futuro" element={<Futuro />} />
          <Route path="*" element={<Navigate to="/consultor" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
