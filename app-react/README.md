# Product Setup em React

Conversão da página **Product Setup V6_23** (HTML de ~10 MB) para **React + TypeScript + Vite**.
É este app que fica publicado na Vercel. Não precisa de servidor nem de banco: roda inteiro no navegador.

## Situação da conversão

| Módulo | Tela | Situação |
|---|---|---|
| Consolidador | **Leitura de extrato (PDF)** — instituição, ativos, conferência, destaque no PDF | ✅ pronta (nova, em React) |
| Consolidador do Futuro | Pilares 1, 2 e 3 completos, com todas as interações | ✅ convertida |
| Consultor | Início, Meus casos, Caso 360 (com a conferência de ativos), Relatório consolidado, Guias, Automações, Visão gerencial, OKRs | ✅ convertida |
| Consultor | Novo caso: **Cliente**, **Envio em lote**, **Conferência de ativos**, **Relatório de agregação** (insights, Markowitz, rebalanceamento, incluir e excluir linhas, Relatório Estratégico) e **Envio** | ✅ convertida |
| Consultor | Início: visões **Nova proposta** e **Hub** (Home Consultoria), **Mapa de integração** e **Desenho Arquitetural** | ✅ convertida |
| Consultor | Fluxograma da jornada (Caso 360) — na V6 ele embute a própria página do Consolidador | pendente (vem com o Consolidador) |
| Consolidador | Documentação, Fila, Detalhe, Revisão, Biblioteca de ativos, Classificação, Match, Atividades | pendente |
| Insights | Visão Geral, Insights Gestão, OKR, Qualidade da IA | pendente |

As telas pendentes já aparecem no menu e mostram o inventário; cada uma vira React em etapas seguintes.
O inventário fica em `src/modules/inventario.ts`.

### Como o Consultor foi convertido

- Mesmas classes e textos da V6_23; o CSS original fica em `src/modules/consultor/consultor.css`, limitado à classe `.consultor`.
- Os dados de demonstração do Consultor são os da V6 (fictícios) e ficam em `src/modules/consultor/data.ts`.
- **Caso 360:** na V6 a conferência de ativos do caso é só leitura. Os dados de cada um dos 16 casos foram extraídos
  da V6 e ficam em `public/consultor/caso/<id>.json`, baixados só quando o caso é aberto. Tabela, filtros, ordenação,
  agrupamento, chips, troca de documento e prévia são React; blocos só de exibição (cabeçalho, prévia do documento,
  visão geral da carteira, PDF gerado, conversa, entrevista) usam a marcação original já calculada.
- **Novo caso** (`src/modules/consultor/nova/`): o estado do assistente (o `W` da V6) fica na memória da sessão
  (`estado.ts`). O Envio em lote (`lote.ts`) lê os arquivos **no próprio navegador**: descompacta .zip (JSZip),
  extrai o texto do PDF (pdf.js), lê planilhas e CSV, identifica instituição e documento e aponta erros e alertas
  com as mesmas regras da V6. O botão do selo “PDF BTG” usa o extrato de exemplo do repositório.
- Diferenças documentadas do Novo caso: (1) a V6 também mandava cada arquivo para OCR/Markdown por um agente no
  servidor; o site não tem servidor, então isso não acontece aqui; (2) os botões “Novo caso” e “Começar uma
  consolidação” sempre abrem um rascunho limpo; (3) ao corrigir a instituição, a mensagem também troca o nome do
  documento (a V6 trocava só o da instituição).
- **Páginas embutidas** (`src/modules/consultor/paginas/`): na V6, a Home Consultoria (visões Hub e Nova proposta)
  e os Detalhes da integração (Desenho Arquitetural) são páginas completas, guardadas em base64 e abertas num iframe.
  Aqui elas rodam com o HTML, o CSS e o script originais dentro de um Shadow DOM (`PaginaEmbutida.tsx`), sem iframe:
  o CSS fica isolado do resto do app e o script enxerga só a própria página. Os dados dessas páginas são os
  fictícios da V6.
- **Conferência de ativos** (`nova/conf.ts`): monta os ativos com as mesmas camadas da V6 (arquivos do lote → contas XP
  marcadas, travadas → conexões de Open Finance ligadas) e aplica as mesmas regras de célula (baixa confiança,
  informação de outras fontes, matriz de campos por classe, conta e titular). A tabela é a mesma do Caso 360, em modo
  de edição; comparada com a V6 no lote de exemplo da Marina Duarte, as 26 linhas × 32 colunas batem (classe, dica,
  valor, desabilitado, somente leitura). A caixa da primeira coluna marca o ativo como revisado (contado no Envio).
  Diferenças documentadas: (1) o lote de exemplo usa os ativos de demonstração da V6; **arquivos reais** passam pelo
  leitor de PDF do site (`src/pdf`) e só trazem o que foi lido de fato (nada de ativos fictícios), e o Markdown
  mostra o texto extraído; (2) ao focar um valor em R$ o campo mantém o texto formatado (a V6 trocava pelo número cru);
  (3) a Visão geral da carteira (indicadores, cartões por instituição, percentuais e liquidez) é gerada aqui e o HTML
  bate com o da V6; o destaque dos gráficos ao passar o mouse ainda não foi convertido.
- **Relatório de agregação** (`nova/agg.ts` + `Agregacao.tsx`): as funções da V6 que montam o HTML (insights,
  rebalanceamento com alvo arrastável e “Manter”, fronteira eficiente de Markowitz, sugestões de ativos por grupo,
  Relatório Estratégico em slides e o arquivo baixado) foram copiadas sem mudar regras nem textos, e as seções são
  atualizadas no lugar como na V6. Comparado com a V6 no lote de exemplo, o HTML de Insights, Markowitz e Relatório
  Estratégico é idêntico, e as linhas do rebalanceamento também. A tabela “incluir e excluir linhas” é a mesma da
  Conferência, com exclusão de linha e as contas XP editáveis (como na V6). Diferenças documentadas: (1) a tabela do
  rebalanceamento não tem o padrão único de ordenar/filtrar colunas que a V6 aplicava a ela; (2) o download gera o
  arquivo .html pelo navegador (a V6 tentava antes o recurso de downloads da página-mãe).
- **Envio**: mesmo resumo da V6 (revisados, editados, incluídos, excluídos, SLA e previsão). Enviar cria o caso
  (C1-próximo número, Julia Domeles, Em consolidação) na memória da sessão, destaca a linha em Meus casos e mostra o
  número do caso; o Caso 360 desse caso mostra a conferência enviada. O botão “Ver na Fila de Consolidação” avisa que
  essa tela do Consolidador ainda está em conversão (na V6 ele avisava a página-mãe).
- Diferença documentada: no Início, clicar num filtro leva a Meus casos com o filtro aplicado (na V6 o clique não mudava nada visível).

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
src/modules/consultor/     Consultor (Início, Meus casos, Caso 360, relatórios, apoio)
public/consultor/          dados de cada caso e logotipos das instituições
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
