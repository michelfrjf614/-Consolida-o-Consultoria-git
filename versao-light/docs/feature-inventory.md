# Inventário de funcionalidades

Status: Pendente · Em desenvolvimento · Implementada · **Testada** (teste automatizado executado e aprovado) · Aprovada (pelo usuário).

## Servidor e plataforma

| Funcionalidade | Status | Teste |
|---|---|---|
| Servir a página V6 com o bridge injetado | Testada | e2e (Chromium, celular e desktop) |
| Login, sessão assinada, perfis admin/user, bloqueio por tentativas | Testada | unit + integração |
| Proteção CSRF nas escritas | Testada | integração |
| Versões da página: enviar, reaproveitar duplicata, ativar, baixar | Testada | integração |
| Dados da página (localStorage) salvos no PostgreSQL por usuário | Testada | integração + e2e |
| Restaurar dados em outro aparelho e após reabrir o navegador | Testada | e2e |
| Aviso e nova tentativa quando o servidor cai | Testada | e2e |
| Casos do Consultor salvos e reexibidos no Consolidador | Testada | integração + e2e |
| Dados sobrevivem a reinício do servidor | Testada | e2e + docker compose |
| Exportar / conferir / importar sem duplicar | Testada | unit + integração |
| IA pelo servidor (OCR/extração), chave fora do navegador | Testada | unit + e2e com API simulada |
| IA desativada sem chave (página mostra indisponível) | Testada | integração + e2e |
| Gorila (MCP) configurável e desativada por padrão | Testada | unit com servidor MCP simulado |
| Cliente MCP genérico (JSON e SSE), outros servidores MCP | Testada | unit |
| APIs REST configuráveis por JSON | Testada | unit |
| Timeout, novas tentativas e disjuntor nas integrações | Testada | unit |
| Migrações versionadas com trava | Testada | integração |
| Concorrência (gravações e ativações simultâneas) | Testada | integração |
| Tela /admin responsiva | Testada | e2e (celular) |
| Docker / docker compose (app + PostgreSQL) | Testada | build e execução reais |
| Deploy Heroku / Render | Implementada | não executado (exige sua conta) |
| HTTPS automático no VPS (Caddy) | Implementada | não executado (exige domínio) |
| Gorila com credencial real | Pendente | aguarda WebKey e documentação |
| Login com Microsoft Entra ID | Pendente | interface pronta |
| Reescrita das telas em React | Pendente | fase seguinte |

## Telas da página (comportamento herdado da V6)

Consultor (Início, Novo caso, Meus casos, Caso 360, Relatórios, Guias, Automações), Consolidador
(Documentação, Fila, Detalhe, Revisão, Biblioteca de ativos, Classificação), Insights e "Consolidador
do Futuro" funcionam como na V6. O que cada uma **salva** passa a ir para o servidor apenas quando ela
grava no `localStorage` ou envia um caso ao Consolidador.
