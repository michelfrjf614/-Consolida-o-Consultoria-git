import { Link, useParams } from "react-router";
import { INVENTARIO } from "../inventario";
import "../modulo.css";

/** Tela ainda não convertida: mostra o que existe no módulo e o que já pode ser usado. */
export function Pendente({ modulo, embutido }: { modulo: keyof typeof INVENTARIO; embutido?: boolean }) {
  const inv = INVENTARIO[modulo];
  const atual = useParams()["*"];
  const tela = inv.telas.find((t) => t.id === atual);
  return (
    <div className={embutido ? "" : "modpage"}>
      <section className="mcard">
        <span className="mtag">Conversão para React</span>
        <h1>{tela ? tela.nome : inv.titulo}</h1>
        <p className="mmut">
          {tela ? "Esta tela ainda está sendo convertida da página V6 para React." : `As telas do módulo ${inv.titulo} estão sendo convertidas da página V6 para React, uma por vez.`}{" "}
          Já disponível: <Link to="/consolidador/leitura">Leitura de extrato (PDF)</Link> e <Link to="/futuro">Consolidador do Futuro</Link>.
        </p>
        <ul className="minv">
          {inv.telas.map((t) => (
            <li key={t.id} className={t.id === atual ? "on" : ""}>
              <span className={`mst ${t.status === "convertida" ? "ok" : t.status === "em conversão" ? "wip" : ""}`}>{t.status}</span>
              {t.status === "convertida" ? <Link to={`/${modulo}/${t.id}`}>{t.nome}</Link> : <span>{t.nome}</span>}
              {t.obs && <small> — {t.obs}</small>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
