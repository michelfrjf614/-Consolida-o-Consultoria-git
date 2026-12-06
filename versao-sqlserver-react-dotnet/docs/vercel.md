# Vercel — modo demonstração (sem servidor e sem banco)

A Vercel não roda .NET nem SQL Server. Por isso o que vai para a Vercel é o **portal React em modo
demonstração**: todas as telas funcionam inteiras no navegador, sem servidor e sem banco.

| Item | No modo demonstração |
|---|---|
| Login | qualquer usuário e senha entram (só ilustrativo — **não é proteção**) |
| Página V6 | enviada em **Versões da página** e guardada **só no navegador** (IndexedDB). Nenhum dado de cliente fica na Vercel |
| Dados da página e casos | ficam no navegador; sobrevivem a fechar e reabrir |
| Exportar / importar | mesmo formato das versões com servidor: dá para levar os dados para a versão SQL Server ou light |
| IA e Gorila | indisponíveis (exigem o servidor, onde ficam as chaves) |

Cada navegador/aparelho tem seus próprios dados: para usar em outro aparelho, envie a página de novo
(ou exporte/importe os dados).

## Configuração na Vercel

Já está em `frontend/vercel.json` (framework Vite, `npm run build:demo`, saída `dist`, todas as rotas
caem no `index.html`). No projeto da Vercel, o único ajuste é:

- **Root Directory:** `versao-sqlserver-react-dotnet/frontend`

## Testar localmente

```bash
cd frontend && npm run build:demo && cd ..
node --test e2e/demo.e2e.cjs     # precisa do Playwright
```
