/* Inventário das telas da V6_23 e situação da conversão para React. */
export type Status = "convertida" | "em conversão" | "pendente";
export interface Tela { id: string; nome: string; status: Status; obs?: string }

export const INVENTARIO: Record<"consultor" | "consolidador" | "insights", { titulo: string; telas: Tela[] }> = {
  consultor: {
    titulo: "Consultor",
    telas: [
      { id: "inicio", nome: "Início", status: "convertida", obs: "as visões alternativas “Nova proposta” e “Hub” ainda não" },
      { id: "nova", nome: "Novo caso (assistente: cliente, envio em lote, conferência, relatório de agregação, envio)", status: "em conversão", obs: "Cliente, Envio em lote, Conferência de ativos e Envio convertidos (leitura de PDF, planilha, CSV e .zip no navegador, sem o OCR do servidor da V6); faltam o Relatório de agregação e a Visão geral da carteira na conferência" },
      { id: "casos", nome: "Meus casos", status: "convertida" },
      { id: "caso", nome: "Caso 360 (cabeçalho, indicadores, conferência de ativos, documento original, visão geral, PDF gerado, entrevista)", status: "convertida", obs: "conferência só leitura, como na V6; dados de cada caso extraídos da V6 em /consultor/caso/<id>.json; falta o Fluxograma da jornada e linha do tempo" },
      { id: "relatorio", nome: "Relatório consolidado", status: "convertida" },
      { id: "estrategico", nome: "Relatório Estratégico de Patrimônio (apresentação gerada no Novo caso)", status: "pendente" },
      { id: "guias", nome: "Guias por instituição", status: "convertida" },
      { id: "automacoes", nome: "Automações", status: "convertida" },
      { id: "gerencial", nome: "Visão gerencial (aberta pelos insights do Início)", status: "convertida" },
      { id: "okrs", nome: "OKRs do negócio", status: "convertida" },
    ],
  },
  consolidador: {
    titulo: "Consolidador",
    telas: [
      { id: "leitura", nome: "Leitura de extrato (PDF): instituição, ativos e conferência", status: "convertida", obs: "nova em React, com o extrato BTG de referência" },
      { id: "documentacao", nome: "Documentação · Document Manager · Posição de investimentos", status: "pendente" },
      { id: "fila", nome: "Fila de Consolidação", status: "pendente" },
      { id: "detalhe", nome: "Detalhe da consolidação (jornada, linha do tempo, ativos)", status: "pendente" },
      { id: "revisao", nome: "Revisão lado a lado", status: "pendente" },
      { id: "biblioteca", nome: "Biblioteca de ativos", status: "pendente" },
      { id: "classificacao", nome: "Classificação XP e Teste de classificação", status: "pendente" },
      { id: "match", nome: "Match de ativos (PDF × fontes)", status: "pendente" },
      { id: "atividades", nome: "Atividades", status: "pendente" },
    ],
  },
  insights: {
    titulo: "Insights",
    telas: [
      { id: "visao", nome: "Visão Geral", status: "pendente" },
      { id: "gestao", nome: "Insights Gestão", status: "pendente" },
      { id: "okr", nome: "OKR", status: "pendente" },
      { id: "ia", nome: "Qualidade da IA (leitura de PDFs)", status: "pendente" },
    ],
  },
};
