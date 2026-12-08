# Como o React lê um extrato em PDF

Tudo acontece no navegador. O arquivo não é enviado para servidor nenhum.

```
PDF ──► 1. texto com posição ──► 2. qual instituição? ──► 3. leitor da instituição ──► 4. conferência ──► 5. tela
         (pdf.js)                  (pontuação de sinais)     (BTG, Itaú, XP…)            (G1–G4)          (tabela + PDF destacado)
```

## 1. Texto com posição — `src/pdf/extract.ts`

O **pdf.js** (biblioteca da Mozilla, a mesma do Firefox) devolve cada pedaço de texto com a posição na
página. Montamos:

- **linhas**: textos na mesma altura (±2,5 pt);
- **células**: palavras vizinhas (espaço < 5 pt) viram uma só — "BANCO MASTER S/A";
- descartamos números de **nota de rodapé** (fonte bem menor que a da linha, como o "1" em "Preço R$:¹").

Se o PDF quase não tem texto, é **escaneado** (imagem): a tela avisa que precisa de OCR (item 6).

## 2. Qual é a instituição — `src/pdf/detect.ts`

Cada instituição tem **sinais** com pontos: nome ("BTG Pactual"), CNPJ, termos do layout ("Posição ›",
"AAI Contratado"), e um bônus quando o nome aparece no **cabeçalho de várias páginas**. Vence quem somar
mais, com um mínimo. Isso evita confusão quando outra instituição aparece de passagem — no extrato BTG,
"BANCO BRADESCO" é emissor de uma Letra Financeira, mas não ganha.

A tela mostra a instituição escolhida, as evidências e as outras candidatas com a pontuação.

## 3. Leitor da instituição — `src/pdf/readers/`

Cada instituição tem um leitor próprio, porque cada extrato tem um layout. Todos devolvem o mesmo
formato (`src/pdf/model.ts`): ativo com classe, tipo, código, emissor/CNPJ, emissão, vencimento, taxa,
quantidade, preço, saldo bruto, IR, IOF, saldo líquido e **onde estava no PDF** (página e altura).

O leitor do BTG entende:

| Parte do extrato | Como é lida |
|---|---|
| Sumário (p. 1) | saldo por mercado em duas datas; usa a mais recente como data de referência; total declarado |
| Fundos | linha do fundo na tabela "Portfólio de fundos"; CNPJ no título "Detalhamento › fundo – CNPJ" |
| Renda fixa e COE | "cartões": linha de rótulos (Ativo:, Emissão:, Vencimento:…) e valores logo abaixo, na mesma coluna |
| Conta corrente, valores em trânsito, swap | vêm do sumário como **itens que não são ativo** |

Regra importante: só contam os cartões sob **"Posição › …"**. Os de "Detalhamento" (lotes de compra,
ativos em garantia) repetem os mesmos títulos e somariam em dobro.

Resultado no extrato de referência: **16 ativos** — 1 fundo, 14 títulos de renda fixa e 1 COE —
exatamente o gabarito (`public/referencias/btg-posicao-consolidada-exemplo.md`), conferido em
`test/btg.test.ts`.

### Leitor "Portfólio de Investimentos" — `src/pdf/readers/vertice.ts`

Feito a partir de um PDF de teste do **Banco Vértice S.A.**, que o próprio documento declara ser uma instituição
fictícia ("DOCUMENTO DE TESTE", CNPJ fictício). **O PDF não está no Git**, nem nomes ou valores dele.

| Parte do extrato | Como é lida |
|---|---|
| Período "dd/mm/aaaa até dd/mm/aaaa" | a data final é a data de referência |
| Resumo › Posição da carteira | saldo bruto final de cada classe (Renda Fixa Pós CDI, Inflação, Pré…) e o TOTAL |
| Distribuição › "<Classe> \| Alocação: x%" | uma linha por ativo; nomes longos quebram acima e abaixo dos valores e são juntados |
| Posição (Títulos privados) | quantidade de CRA, CRI e debêntures (casada pelo saldo e pelo começo do nome) |

O tipo (CRA, CRI, Debênture, NTN-B, LCA, Poupança, Fundo…) sai do começo do nome, como impresso. O extrato traz
IR e IOF somados ("Provisão IR/IOF") e não tem emissão, vencimento, taxa nem CNPJ em campo próprio — a tela avisa.
Testes: `test/vertice.test.ts` monta as páginas à mão com nomes e valores inventados; com o PDF de teste fora do Git,
`EXTRATO_VERTICE=/caminho/arquivo.pdf npx vitest run test/vertice.test.ts` confere que todas as conferências fecham.

## 4. Conferência — `src/pdf/read.ts`

O próprio extrato permite conferir a leitura, sem outra fonte:

| Regra | O que confere |
|---|---|
| G1 | soma dos ativos + itens fora de ativos = patrimônio total declarado |
| G2 | subtotal por mercado (renda fixa, fundos, COE) = valor do sumário; quando o extrato agrupa por classe própria (ex.: Renda Fixa Pós CDI), confere cada classe declarada |
| G3 | quantidade × preço = saldo bruto, ativo a ativo |
| G4 | documento completo: páginas lidas e data de referência presente |

Se algo não fecha, a linha fica amarela e mostra onde.

## 5. Tela — `src/modules/consolidador/LeituraExtrato.tsx`

Instituição e evidências, resumo, conferência, tabela de ativos (filtro por classe e busca) e o
**documento original**: clicar em "p. 23" abre a página e destaca o trecho de onde o ativo foi lido.

## Para adicionar uma instituição (Itaú, XP, Safra…)

1. Conseguir um extrato real dela e fazer um gabarito (o que deveria ser lido).
2. Escrever `src/pdf/readers/<instituicao>.ts` com o mesmo formato de saída.
3. Registrar em `READERS` (`src/pdf/read.ts`) e conferir os sinais em `detect.ts`.
4. Escrever o teste contra o gabarito. As conferências G1–G4 já valem para todas.

Sem leitor, a tela já identifica a instituição e avisa que o leitor dela ainda não existe.

## 6. PDF escaneado (sem texto)

Precisa de **OCR** (ler a imagem). Duas opções, ainda não ligadas:

- **No navegador** (Tesseract.js): grátis, sem servidor, menos preciso em tabelas;
- **Por IA no servidor** (o que a V6 fazia pelo Claude): mais preciso, cobra por uso e exige um servidor
  com a chave (as versões em `versao-light/` e `versao-sqlserver-react-dotnet/` já têm essa rota).
