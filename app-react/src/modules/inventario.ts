/* Inventário das telas da V6_23 e situação da conversão para React. */
/** "página da V6": a página original roda no app (quadro), sem reescrita em React. */
export type Status = "convertida" | "página da V6" | "em conversão" | "pendente";
export interface Tela { id: string; nome: string; status: Status; obs?: string }

export const INVENTARIO: Record<"consultor" | "consolidador" | "insights", { titulo: string; telas: Tela[] }> = {
  consultor: {
    titulo: "Consultor",
    telas: [
      { id: "inicio", nome: "Início", status: "convertida", obs: "com as visões “Nova proposta” e “Hub”, o Mapa de integração e o Desenho Arquitetural" },
      { id: "nova", nome: "Novo caso (assistente: cliente, envio em lote, conferência, relatório de agregação, envio)", status: "convertida", obs: "todas as etapas convertidas (leitura de PDF, planilha, CSV e .zip no navegador, sem o OCR do servidor da V6); Relatório de agregação com o HTML da V6" },
      { id: "casos", nome: "Meus casos", status: "convertida" },
      { id: "caso", nome: "Caso 360 (cabeçalho, indicadores, conferência de ativos, documento original, visão geral, PDF gerado, entrevista)", status: "convertida", obs: "conferência só leitura, como na V6; dados de cada caso extraídos da V6 em /consultor/caso/<id>.json; Fluxograma da jornada e linha do tempo com a página do Consolidador da V6, como na V6" },
      { id: "relatorio", nome: "Relatório consolidado", status: "convertida" },
      { id: "estrategico", nome: "Relatório Estratégico de Patrimônio (apresentação gerada no Novo caso)", status: "convertida", obs: "na etapa Relatório de agregação do Novo caso, com o HTML da V6 (slides, navegação e download)" },
      { id: "guias", nome: "Guias por instituição", status: "convertida" },
      { id: "automacoes", nome: "Automações", status: "convertida" },
      { id: "gerencial", nome: "Visão gerencial (aberta pelos insights do Início)", status: "convertida" },
      { id: "okrs", nome: "OKRs do negócio", status: "convertida" },
    ],
  },
  consolidador: {
    titulo: "Consolidador",
    telas: [
      { id: "leitura", nome: "Leitura de extrato (PDF): instituição, ativos e conferência", status: "convertida", obs: "nova em React; leitores: BTG Pactual (extrato de referência) e Portfólio de Investimentos (Banco Vértice, documento de teste fictício, PDF fora do Git)" },
      { id: "documentacao", nome: "Document Manager (Documentação, Biblioteca de ativos, Versão 1)", status: "página da V6" },
      { id: "fila", nome: "Fila de Consolidação", status: "página da V6" },
      { id: "detalhe", nome: "Detalhe da consolidação (jornada, linha do tempo, conferência de ativos do Caso 360)", status: "página da V6" },
      { id: "revisao", nome: "Revisão lado a lado", status: "página da V6" },
      { id: "classificacao", nome: "Classificação - Regra (Classificação XP)", status: "página da V6" },
      { id: "match", nome: "Score - Regra (Match de ativos PDF × Open Finance)", status: "página da V6" },
      { id: "equalizer", nome: "Equalizer", status: "página da V6" },
      { id: "teste-classificacao", nome: "Teste de classificação", status: "página da V6" },
      { id: "atividades", nome: "Atividades", status: "página da V6" },
    ],
  },
  insights: {
    titulo: "Insights",
    telas: [
      { id: "visao", nome: "Visão Geral", status: "página da V6" },
      { id: "gestao", nome: "Insights Gestão", status: "página da V6" },
      { id: "okr", nome: "OKR", status: "página da V6" },
      { id: "ia", nome: "Qualidade da IA (leitura de PDFs)", status: "página da V6" },
    ],
  },
};
