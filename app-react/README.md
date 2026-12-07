# Product Setup em React

Conversão da página **Product Setup V6_23** (HTML de ~10 MB) para **React + TypeScript + Vite**.
É este app que fica publicado na Vercel. Não precisa de servidor nem de banco: roda inteiro no navegador.

## Situação da conversão

| Módulo | Tela | Situação |
|---|---|---|
| Consolidador | **Leitura de extrato (PDF)** — instituição, ativos, conferência, destaque no PDF | ✅ pronta (nova, em React) |
| Consolidador do Futuro | Pilares 1, 2 e 3 completos, com todas as interações | ✅ convertida |
| Consultor | Início, Novo caso, Meus casos, Caso 360, Relatórios, Guias, Automações | pendente |
| Consolidador | Documentação, Fila, Detalhe, Revisão, Biblioteca de ativos, Classificação, Match, Atividades | pendente |
| Insights | Visão Geral, Insights Gestão, OKR, Qualidade da IA | pendente |

As telas pendentes já aparecem no menu e mostram o inventário; cada uma vira React em etapas seguintes.
O inventário fica em `src/modules/inventario.ts`.

## Rodar

```bash
cd app-react
npm install
npm run dev        # http://localhost:5173
npm test           # leitor de PDF contra o extrato de referência
npm run build && node --test e2e/app.e2e.cjs   # navegador (celular e computador); precisa do Playwright
```

## Estrutura

```
src/shell/                 barra de módulos (igual à V6)
src/modules/futuro/        Consolidador do Futuro (convertido)
src/modules/consolidador/  Leitura de extrato e submenu do Consolidador
src/modules/pendente/      telas ainda não convertidas (inventário)
src/pdf/                   motor de leitura de extratos (sem React; testável)
public/referencias/        extrato BTG de referência (sem identificação do cliente)
```

## Extrato de referência

`public/referencias/btg-posicao-consolidada-exemplo.pdf` é o extrato BTG que estava embutido na V6,
**sem o número da conta** (ele só aparecia no título dos metadados e no Markdown; foi removido e conferido
byte a byte, inclusive nas partes comprimidas do PDF). O PDF não tem imagens e não traz nome, CPF, e-mail
ou telefone do titular. `btg-posicao-consolidada-exemplo.md` é o gabarito usado nos testes.

Como funciona a leitura: [docs/leitura-pdf.md](docs/leitura-pdf.md).
