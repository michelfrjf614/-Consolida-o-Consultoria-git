# Coleta de posição · Carteira Diária (web scraping)

Aplicação de servidor que entra no portal com **usuário e senha guardados no servidor**, percorre
**Custódia › Contadoria de Ativos › Relatórios › Posição › Carteira Diária** e, para **cada conta** de uma lista:

1. preenche o filtro (grupo da carteira, carteira, formato **PDF**, data de início = **D-5 dias úteis**,
   segredo da conta **Sim**, moeda **Real**) e gera o relatório;
2. lê todas as páginas do relatório;
3. clica em **Salvar › PDF** e guarda o arquivo;
4. monta uma **página HTML** com duas seções separadas por um corte bem visível:
   - **Visão completa**: captura de tela e cópia do HTML de cada página, como o portal mostrou;
   - **Somente a posição**: ativos agrupados por **classe** (Ações, FII, Renda Fixa…) com todas as colunas
     (código, descrição, quantidade, preço médio, custo total, valor atual, resultado…), **sem** rentabilidade,
     evolução patrimonial ou outras seções; logo abaixo, a mesma posição em **Markdown**;
5. grava também `posicao.md`, `posicao.json` e `posicao.csv` (para Data Lake e Power BI).

Há duas implementações com o **mesmo comportamento, os mesmos arquivos e a mesma API**:

| | Python | C# / .NET |
|---|---|---|
| Pasta | [`python/`](python) | [`dotnet/`](dotnet) |
| Navegador | Playwright + Chromium | Microsoft.Playwright + Chromium |
| Servidor web | FastAPI + Uvicorn | ASP.NET Core (.NET 10) |
| Testes | `pytest`: 55 testes | `dotnet test`: 56 testes |

O código **não cita nenhuma instituição** e **não tem contas reais**. A conta de exemplo é `70241XX`: os dois
últimos dígitos estão mascarados, e por isso a aplicação a recusa. Use as contas reais só no servidor.

## Arquitetura

```mermaid
flowchart LR
  U[Operador<br/>navegador] -- "HTTPS + login da página<br/>(WEB_USUARIO/WEB_SENHA)" --> W[Servidor web<br/>página + API REST]
  W -- "lote em 2º plano<br/>(1 por vez)" --> S[Sessão Playwright<br/>Chromium headless]
  KV[(Cofre de segredos<br/>Key Vault / secret)] -. "PORTAL_USUARIO<br/>PORTAL_SENHA" .-> W
  S -- "login → menu → filtro → relatório<br/>→ Salvar › PDF" --> P[Portal]
  S --> F[(Pasta de saída<br/>volume / Azure Files)]
  F --> W
  W -- "logs JSON (stderr)" --> D[Dynatrace]
  F -- "posicao.json / .csv" --> DL[(Data Lake)] --> BI[Power BI]
```

```
login (1 vez) ──► para cada conta:
   menu (só se o filtro não estiver na tela) ─► filtro {conta, grupo, data_br} ─► Gerar
   ─► espera o relatório MUDAR (evita ler o relatório da conta anterior)
   ─► página 1..N: captura + cópia HTML + tabelas ─► "Próxima" enquanto existir
   ─► Salvar › PDF ─► transforma ─► posicao.html / .md / .json / .csv
   (erro numa conta não interrompe as demais)
```

## Regras de negócio implementadas

| Regra | Como funciona |
|---|---|
| **Data D-5** | Hoje menos 5 **dias úteis**, sem contar hoje. Sáb 05/12/2026 → 04, 03, 02, 01 → **30/11/2026**. Seg 07/12/2026 → também 30/11. |
| Dias úteis | Seg–sex, exceto feriados nacionais: 1/1, Carnaval (2ª e 3ª), Sexta-feira Santa, 21/4, 1/5, Corpus Christi, 7/9, 12/10, 2/11, 15/11, 20/11 (desde 2024) e 25/12. Outros feriados vão em `calendario.feriados_extras`. |
| Outra data | `--data 30/11/2026` (linha de comando) ou o campo "Outra data" na página. |
| Filtro fixo | Formato PDF, segredo da conta Sim, moeda Real (em `config.json` › `formulario`). |
| Grupo da carteira | Padrão em `parametros_padrao.grupo`; por conta com `conta;grupo`. |
| Login | Sempre feito pela aplicação no início do lote. Se o login for recusado, **não tenta de novo** (para não bloquear o usuário). Na linha de comando, `--login-manual` abre o navegador para **você** entrar. |
| Corte da posição | Saem da seção 2 as tabelas ou grupos cujo título combina com `secoes_fora_da_posicao` (padrão: rentabilidade, evolução patrimonial, performance, histórico). |
| Classe de ativo | Linha de grupo dentro da tabela (ex.: "AÇÕES") ou, se não houver, o título da tabela. |
| Números | `R$ 1.234,56`, `(R$ 100,00)`, `-10,00%`, `1.234,56-` viram número no JSON/CSV; HTML e Markdown mostram o texto original. |
| Conta mascarada | `1234567` → `12345XX` nos nomes de pasta, logs, resumo, página da posição, Markdown, JSON e CSV. |

> **Atenção:** a seção "Visão completa" e o PDF são **cópias fiéis** do portal. Eles contêm a conta completa e
> todos os dados exibidos. Por isso a página do servidor exige login, os arquivos ficam só no servidor e as
> execuções antigas são apagadas depois de `RETENCAO_HORAS` (padrão 72 h).

## Ajustar ao portal real (uma vez)

O `config.exemplo.json` funciona com o portal fictício dos testes. No portal real, copie o arquivo para
`config.json`, que fica fora do Git, e confira os seletores. Abra o portal no Chrome, clique com o botão direito
no campo e escolha **Inspecionar**:

| Item | Campo no config | Exemplo |
|---|---|---|
| Página de login | `url_login` | `https://…/login` |
| Usuário / senha / botão entrar | `seletores_login.usuario/senha/entrar` | `#usuario`, `input[name=senha]`, `button[type=submit]` |
| Algo que só aparece logado | `seletores_login.login_ok` | `#menu-principal`, `text="Sair"` |
| Mensagem de erro de login | `seletores_login.erro_login` | `.alert-danger` |
| Menu até Carteira Diária | `navegacao_ate_formulario` | `text="Custódia"` … `text="Carteira Diária"` |
| Campos do filtro | `formulario` | `selecionar` para listas, `preencher` para texto, `marcar` para caixas |
| Botão gerar | último passo de `formulario` | `text="Gerar"`, `#btnConsultar` |
| Relatório em iframe? | `relatorio.frame` | `iframe#ReportViewer` (`null` se não houver) |
| Relatório pronto | `relatorio.aguardar` | `table`, `#relatorio table` |
| Sem registros | `relatorio.sem_dados` | `text="Nenhum registro"` |
| Tabelas / títulos | `relatorio.tabelas`, `relatorio.titulos` | `table.posicao`, `h2, h3` |
| Próxima página | `relatorio.proxima_pagina` | `a[title="Próxima página"]:not(.disabled)` |
| Salvar › PDF | `baixar_pdf` | `clicar` em "Salvar", depois `baixar` em "PDF" |

Valores aceitos em `valor`: `{conta}`, `{conta_digitos}`, `{grupo}`, `{data_br}` (30/11/2026) e `{data_iso}` (2026-11-30).
Ações possíveis: `clicar`, `preencher`, `selecionar`, `marcar`, `desmarcar`, `pressionar`, `aguardar`, `navegar`, `baixar`.

Para depurar: `--visivel --evidencia-erro evidencias` mostra o navegador e salva a tela de cada falha
(as capturas contêm dados sensíveis: apague depois).

## Como rodar

### Linha de comando (um lote)

```bash
# Python
cd python && python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt && python -m playwright install --with-deps chromium
export PORTAL_USUARIO='seu-usuario'; read -rs PORTAL_SENHA; export PORTAL_SENHA
python -m coleta_posicao --config ../config.json --arquivo-contas ../contas.txt --saida ../saida

# C# / .NET
cd dotnet && dotnet publish src/ColetaPosicao -c Release -o publicado
dotnet publicado/ColetaPosicao.dll instalar-navegador --with-deps
dotnet publicado/ColetaPosicao.dll --config ../config.json --arquivo-contas ../contas.txt --saida ../saida

# Você mesmo faz o login no navegador (sem senha guardada):
python -m coleta_posicao --config ../config.json --contas 1234567 --login-manual
```

`contas.txt` (fora do Git): uma conta por linha, opcionalmente `conta;grupo`. Veja [`contas.exemplo.txt`](contas.exemplo.txt).

| Parâmetro | Variável | Padrão |
|---|---|---|
| `--config` | `COLETA_CONFIG` | `config.json` |
| `--contas C1,C2` / `--arquivo-contas ARQ` | `COLETA_CONTAS` | — |
| `--grupo` | — | `parametros_padrao.grupo` |
| `--data` | — | D-`dias_uteis_atras` |
| `--usuario` | `PORTAL_USUARIO` | — |
| `--senha` / `--senha-stdin` | `PORTAL_SENHA` | pede no terminal |
| `--codigo-mfa` | `PORTAL_CODIGO_MFA` | — |
| `--login-manual [S]` | — | desligado (300 s quando ligado) |
| `--saida` | `COLETA_SAIDA` | `saida` |
| `--visivel`, `--chromium`, `--evidencia-erro` | `CHROMIUM_PATH` | — |

Códigos de saída: `0` ok · `1` inesperado · `2` parâmetros · `3` autenticação · `4` extração · `5` navegação ·
`6` lote concluído com erro em alguma conta.

### Servidor web

```bash
export WEB_USUARIO='operador' WEB_SENHA='…'           # acesso à página
export PORTAL_USUARIO='…' PORTAL_SENHA='…'            # login no portal (do cofre de segredos)
python -m coleta_posicao servidor --host 0.0.0.0 --porta 8080 --config config.json --saida saida
# ou: dotnet publicado/ColetaPosicao.dll servidor --host 0.0.0.0 --porta 8080 …
```

Abra `http://servidor:8080`, cole as contas e clique em **Coletar posição**. A página mostra o andamento de cada
conta e os links para PDF, HTML, MD, JSON, CSV e o `.zip` com tudo.

| Método e rota | Descrição |
|---|---|
| `GET /saude` | `{"status":"ok","executando":false}`, sem login (para *probe* do Kubernetes/Container Apps) |
| `GET /` | página da aplicação |
| `GET /api/configuracao` | `{data_referencia, dias_uteis_atras, grupo_padrao}` |
| `POST /api/execucoes` | `{"contas":["…"], "grupo":null, "data":null, "codigo_mfa":null}` → `202 {"id"}` · `400` dados inválidos · `409` já há uma em andamento |
| `GET /api/execucoes` | últimas 20 execuções |
| `GET /api/execucoes/{id}` | `resumo.json` (situação por conta, conta mascarada) |
| `GET /api/execucoes/{id}/arquivos/{NN_conta}/posicao.{pdf\|html\|md\|json\|csv}` | arquivo (`indice.html` e `resumo.json` também) |
| `GET /api/execucoes/{id}/zip` | tudo compactado |

Todas as rotas, menos `/saude`, exigem login (HTTP Basic). Roda **uma coleta por vez**: uma só sessão no portal,
sem logins em paralelo. Python publica a documentação OpenAPI em `/api/docs`.

### Docker / Azure

```bash
docker build -f python/Dockerfile -t coleta-posicao-py .      # a partir desta pasta
docker build -f dotnet/Dockerfile -t coleta-posicao-net .
docker run -p 8080:8080 -e WEB_USUARIO -e WEB_SENHA -e PORTAL_USUARIO -e PORTAL_SENHA \
  -v "$PWD/config.json:/config/config.json:ro" -v "$PWD/saida:/saida" coleta-posicao-net
```

No Azure, o caminho sugerido é o **Azure Container Apps**:
- `PORTAL_*` e `WEB_*` como *secrets* que referenciam o **Key Vault** (identidade gerenciada);
- `config.json` montado como *secret volume*;
- `/saida` num volume do **Azure Files**;
- *probe* em `/saude`;
- **uma réplica** (a coleta é serial);
- acesso pela rede interna ou com Entra ID na frente.

Os Dockerfiles **não foram construídos** no ambiente onde o código foi escrito, porque não havia Docker; valide o
build na esteira.

## Arquivos gerados

```
saida/<data>_<execução>/         (CLI)   ou   saida/<id-da-execução>/   (servidor)
├── indice.html                  tabela com a situação de cada conta e links
├── resumo.json                  formato posicao-coleta-lote v1
└── 01_70241XX/
    ├── posicao.pdf              PDF baixado pelo botão Salvar › PDF
    ├── posicao.html             visão completa + ✂ corte + somente a posição + Markdown
    ├── posicao.md               posição por classe de ativo
    ├── posicao.json             formato posicao-coleta v2 (números convertidos)
    └── posicao.csv              ';' e vírgula decimal, UTF-8 com BOM
```

## Observabilidade e KPIs

Logs em JSON, uma linha por evento, em stderr: `timestamp`, `level`, `service.name`, `execucao_id`, `evento` e
`content`. O OneAgent do Dynatrace ingere esse formato sem parser.

| Evento | Campos |
|---|---|
| `lote.inicio` / `lote.concluido` | `total_contas`, `contas_sucesso`, `contas_sem_dados`, `contas_erro`, `duracao_ms` |
| `login.ok` / `login.mfa` / `login.manual` | `duracao_ms` |
| `conta.inicio` / `conta.concluida` / `conta.falha` | `conta` (mascarada), `linhas`, `paginas`, `pdf`, `secoes_excluidas`, `tipo_erro`, `duracao_ms` |
| `navegacao.falha`, `extracao.valor_invalido`, `relatorio.max_paginas` | sinais de instabilidade do portal ou de mudança de layout |
| `http.requisicao` (servidor) | `metodo`, `caminho` (sem ids), `status`, `duracao_ms` |

Indicadores sugeridos:
- taxa de contas coletadas com sucesso por dia;
- tempo médio por conta e por lote;
- falhas por tipo: autenticação, portal indisponível ou extração (um aumento sugere mudança de layout);
- contas sem dados.

Os arquivos `posicao.json`/`.csv` e o `resumo.json` têm `execucao_id` e datas, prontos para a camada *raw* do Data Lake.

## Testes

```bash
cd python && pip install -r requirements-dev.txt && python -m pytest -q     # 55 testes
cd dotnet && dotnet test                                                   # 56 testes
```

O [portal fictício](teste/portal-ficticio) reproduz o fluxo:
- login, com e sem código de verificação;
- menu em cascata até Carteira Diária;
- filtro com grupo, carteira, formato, data, segredo e moeda;
- relatório num iframe, com 2 páginas, linhas de grupo por classe, Rentabilidade e Evolução Patrimonial;
- Salvar › PDF;
- conta sem registros.

Os testes executam a coleta real com o Chromium e conferem:
- a data D-5 e os feriados;
- o corte das seções;
- os PDFs baixados;
- a cópia da página;
- a conversão de números;
- o servidor web (login, 409, zip, caminhos inválidos);
- que conta completa, usuário e senha **não aparecem** em logs nem nos arquivos gerados pela aplicação.

**Não testado contra o portal real**: o código foi escrito sem acesso a ele. Na primeira execução real, ajuste os
seletores do `config.json` e rode com `--visivel` para acompanhar.

## Uso responsável

Use apenas com as suas próprias credenciais e dentro das regras de uso do portal e da empresa. Se o portal
oferecer exportação oficial ou API, prefira esse caminho. Agende com moderação, por exemplo uma vez por dia.
