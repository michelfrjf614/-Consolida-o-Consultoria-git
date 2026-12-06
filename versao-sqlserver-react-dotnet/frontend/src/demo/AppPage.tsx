import { useEffect, useState } from "react";
import { Link } from "react-router";
import { demoActiveVersion, demoCases, demoPageHtml } from "./demoApi";

/*
 * /app no modo demonstração: abre a página V6 guardada NESTE navegador (IndexedDB) como documento
 * principal, com um bridge local no lugar do servidor:
 *   - o que a página grava no localStorage já fica salvo (mesmo site, mesmo navegador);
 *   - casos enviados do Consultor ao Consolidador ("c1-case") são guardados e reenviados ao reabrir;
 *   - window.claude: downloads funciona; IA fica indisponível (a página já trata isso).
 */
const DEMO_BRIDGE = (cases: unknown[]) => `<script>(function(){
if(window.__bridgeLoaded)return;window.__bridgeLoaded=true;
var K="demo:cases";
function rd(){try{return JSON.parse(localStorage.getItem(K)||"{}")||{}}catch(e){return {}}}
var dl={save:function(o){return new Promise(function(res){var d=o&&o.data;var b=d instanceof Blob?d:new Blob([d==null?"":d],{type:(o&&o.type)||"application/octet-stream"});var a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=(o&&o.filename)||"arquivo";document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();res()},1000)})}};
window.claude={use:function(n){return Promise.resolve(n==="downloads"?dl:null)}};
var by=(function(){try{return (JSON.parse(localStorage.getItem("demo:user")||"{}")||{}).username||"demo"}catch(e){return "demo"}})();
window.addEventListener("message",function(e){var d=e.data;if(!d||d.type!=="c1-case"||e.source===window||!d.payload||!d.payload.id)return;
 var id=String(d.payload.id);if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(id))return;
 var c=rd(),p=c[id],t=new Date().toISOString();
 c[id]=p?Object.assign({},p,{clientName:String(d.payload.cli||""),payload:d.payload,version:p.version+1,updatedAt:t}):{id:id,clientName:String(d.payload.cli||""),payload:d.payload,version:1,createdBy:by,createdAt:t,updatedAt:t};
 try{localStorage.setItem(K,JSON.stringify(c))}catch(_){}});
var saved=${JSON.stringify(cases).replace(/</g, "\\u003c")};
function replay(){saved.forEach(function(p){try{window.postMessage({type:"c1-case",payload:p,replay:true},location.origin)}catch(_){}})}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",replay);else replay();
})();</script>`;

export function DemoAppPage() {
  const [state, setState] = useState<"loading" | "missing" | "error">("loading");

  useEffect(() => {
    const v = demoActiveVersion();
    if (!v) return setState("missing");
    demoPageHtml(v.id)
      .then((html) => {
        if (!html) return setState("missing");
        const tag = DEMO_BRIDGE(demoCases().map((c) => c.payload));
        const m = /<head(\s[^>]*)?>/i.exec(html);
        const page = m ? html.slice(0, m.index + m[0].length) + tag + html.slice(m.index + m[0].length) : tag + html;
        document.open();
        document.write(page);
        document.close();
      })
      .catch(() => setState("error"));
  }, []);

  if (state === "loading") return <p className="center muted">Abrindo a aplicação…</p>;
  return (
    <div className="content">
      <section className="card">
        <h2>{state === "missing" ? "Nenhuma página enviada neste navegador" : "Não foi possível abrir a página"}</h2>
        <p className="muted">
          No modo demonstração, a página da aplicação (o arquivo HTML) fica guardada só no seu navegador. Envie o arquivo em{" "}
          <Link to="/versoes">Versões da página</Link> e depois clique em Abrir aplicação.
        </p>
      </section>
    </div>
  );
}
