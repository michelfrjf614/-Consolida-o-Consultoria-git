import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { Shell } from "./shell/Shell";
import { Futuro } from "./modules/futuro/Futuro";
import { Consolidador } from "./modules/consolidador/Consolidador";
import { Pendente } from "./modules/pendente/Pendente";
import { ConsultorShell } from "./modules/consultor/ConsultorShell";
import { Inicio } from "./modules/consultor/Inicio";
import { Casos } from "./modules/consultor/Casos";
import { Relatorio } from "./modules/consultor/Relatorio";
import { Caso360 } from "./modules/consultor/Caso360";
import { Nova } from "./modules/consultor/nova/Nova";
import { Automacoes, Gerencial, Guias, Okrs } from "./modules/consultor/Apoio";
import "./shell/shell.css";

// O leitor de PDF (pdf.js) só é baixado quando a tela de leitura é aberta.
const LeituraExtrato = lazy(() => import("./modules/consolidador/LeituraExtrato").then((m) => ({ default: m.LeituraExtrato })));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Navigate to="/consolidador/leitura" replace />} />
          <Route path="consultor" element={<ConsultorShell />}>
            <Route index element={<Navigate to="inicio" replace />} />
            <Route path="inicio" element={<Inicio />} />
            <Route path="casos" element={<Casos />} />
            <Route path="guias" element={<Guias />} />
            <Route path="automacoes" element={<Automacoes />} />
            <Route path="gerencial" element={<Gerencial />} />
            <Route path="okrs" element={<Okrs />} />
            <Route path="relatorio" element={<Relatorio />} />
            <Route path="caso/:id?" element={<Caso360 />} />
            <Route path="nova" element={<Nova />} />
            <Route path="*" element={<Pendente modulo="consultor" embutido />} />
          </Route>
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
