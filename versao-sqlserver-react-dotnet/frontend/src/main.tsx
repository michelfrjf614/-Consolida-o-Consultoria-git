import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import { AuthProvider, RequireAuth } from "./auth";
import { Layout } from "./Layout";
import { Cases, CaseDetail } from "./pages/Cases";
import { Data } from "./pages/Data";
import { Home } from "./pages/Home";
import { Integrations } from "./pages/Integrations";
import { Login } from "./pages/Login";
import { Versions } from "./pages/Versions";
import "./styles.css";
import { DEMO, installDemoApi } from "./demo/demoApi";
import { DemoAppPage } from "./demo/AppPage";

installDemoApi();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          {DEMO && (
            <Route
              path="/app"
              element={
                <RequireAuth>
                  <DemoAppPage />
                </RequireAuth>
              }
            />
          )}
          <Route
            element={
              <RequireAuth>
                <Layout />
              </RequireAuth>
            }
          >
            <Route index element={<Home />} />
            <Route path="versoes" element={<Versions />} />
            <Route path="casos" element={<Cases />} />
            <Route path="casos/:id" element={<CaseDetail />} />
            <Route path="dados" element={<Data />} />
            <Route path="integracoes" element={<Integrations />} />
            <Route path="*" element={<p className="card">Página não encontrada.</p>} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
