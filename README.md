# Consolidação · Consultoria — Product Setup

> **O que está publicado na Vercel é o [`app-react/`](app-react)**: a página Product Setup V6 sendo convertida
> para React, com a leitura de extratos em PDF (instituição, ativos e conferência). Veja
> [app-react/README.md](app-react/README.md) e [app-react/docs/leitura-pdf.md](app-react/docs/leitura-pdf.md).
> As duas versões abaixo (com servidor e banco) continuam no repositório, mas não estão no site.

Este repositório tem **duas versões** da mesma aplicação. As duas publicam a página **Product Setup**
(Consultor · Consolidador · Insights) com login, banco de dados e chamadas de API no servidor, usam o
**mesmo contrato de API** e o **mesmo formato de exportação** — dá para levar os dados de uma para a outra.

| | [**Versão light**](versao-light) | [**Versão SQL Server · React · .NET**](versao-sqlserver-react-dotnet) |
|---|---|---|
| Front-end | página HTML + telas simples de login/admin | página HTML + **portal React + TypeScript** |
| Back-end | Node.js 22 + TypeScript (Fastify) | **C# / ASP.NET Core .NET 10** |
| Banco | PostgreSQL | **SQL Server 2022** (ou Azure SQL Database) |
| Onde roda | Render + Neon (grátis), Heroku, VPS pequeno | **VPS com 4 GB de RAM** (Docker), Azure |
| Custo típico | US$ 0 a ~US$ 12/mês | ~€ 6/mês (VPS) — SQL Server Express é gratuito |
| Indicada para | começar rápido e barato | ficar próximo do padrão da empresa (Microsoft) |

## Como o Git está organizado

- **Uma pasta por versão** no mesmo branch (`versao-light/` e `versao-sqlserver-react-dotnet/`): cada uma
  tem seu próprio README, CLAUDE.md, Dockerfile, testes e documentação, e evolui sem quebrar a outra.
- O commit **`93d07de`** marca o estado exato da versão light antes da reorganização (quando ela ainda ficava na raiz).
  Se quiser uma etiqueta fixa, crie a tag `versao-light-v1` nesse commit pelo GitHub (Releases → Draft a new release).
- A página HTML (com dados de clientes) **não fica no Git** em nenhuma das versões: ela é enviada pela
  tela de administração/portal e guardada no banco.

## Começar

- Versão light: [versao-light/README.md](versao-light/README.md)
- Versão SQL Server · React · .NET: [versao-sqlserver-react-dotnet/README.md](versao-sqlserver-react-dotnet/README.md)
