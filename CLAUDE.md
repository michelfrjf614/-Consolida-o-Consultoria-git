# CLAUDE.md — repositório

- `app-react/` — **o que vai para a Vercel**: conversão da página V6 para React (Vite + TypeScript), sem servidor.
  Converter tela por tela, fiel à V6_23; motor de leitura de PDF em `src/pdf/` (testes em `test/`).
  O único PDF permitido no Git é `public/referencias/btg-posicao-consolidada-exemplo.pdf` (sem número de conta);
  qualquer outro extrato real fica fora do Git.

Versões com servidor (mantidas no repositório, fora do site), cada uma com seu próprio CLAUDE.md:

- `versao-light/` — Node.js + TypeScript + PostgreSQL (Render/Heroku/VPS).
- `versao-sqlserver-react-dotnet/` — React + ASP.NET Core .NET 10 + SQL Server (VPS/Azure).

Regras comuns:
- **Mesmo contrato de API e mesmo `bridge.js`** nas duas versões. Ao mudar um, mude o outro ou documente a diferença.
- **Mesmo formato de exportação** (`consolidacao-export` v1, mesmo checksum) — há teste conferindo.
- **Nunca** commitar a página HTML, `.env` ou dados de clientes.
- **Nunca** colocar segredos no código, na página ou no navegador.
- Não publicar nada nem criar recursos pagos sem autorização expressa do usuário.
- Não inventar regras de negócio. Testes executados antes de afirmar que algo funciona.
- Textos para o usuário em português.
