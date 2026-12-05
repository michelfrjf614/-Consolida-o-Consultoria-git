# Coleta do relatório de posição (web scraping)

Ferramenta de servidor que entra num portal web com **seu usuário e senha**, abre o relatório de posição
e grava o resultado em **JSON** e **CSV**. Há duas versões com o mesmo comportamento, os mesmos parâmetros
e o mesmo formato de saída:

| | Python | C# / .NET |
|---|---|---|
| Pasta | [`python/`](python) | [`dotnet/`](dotnet) |
| Requisitos | Python 3.10+ e Playwright | .NET 10 e Microsoft.Playwright |
| Navegador | Chromium headless (Playwright) | Chromium headless (Playwright) |
| Testes | `pytest` (36 testes) | `dotnet test` (36 testes) |

O código é **genérico**: não contém o nome de nenhuma instituição, URL real nem dado de cliente. O portal
é descrito num arquivo `config.json` (URLs e seletores CSS), que fica **fora do Git**.

## Fluxo

```
parâmetros (usuário, senha, código MFA)        config.json (URLs + seletores)
                │                                        │
                ▼                                        ▼
  ┌──────────────────────────────────────────────────────────────────┐
  │ 1. abre url_login (até 3 tentativas, espera 1s, 2s)              │
  │ 2. preenche usuário/senha → clica em entrar                      │
  │ 3. espera: login_ok │ erro_login │ codigo_mfa (se configurado)   │
  │    └ recusa = código 3, SEM nova tentativa (evita bloqueio)      │
  │ 4. url_relatorio e/ou passos (clicar, aguardar, navegar)         │
  │ 5. lê conta, data de referência e todas as tabelas               │
  │ 6. normaliza colunas, converte números pt-BR, mascara a conta    │
  └──────────────────────────────────────────────────────────────────┘
                │                                        │
                ▼                                        ▼
   saida/posicao_<data>_<id>.json / .csv        logs JSON em stderr (Dynatrace)
```

## Segurança e dados sensíveis

- **Conta mascarada**: os 2 últimos dígitos viram `XX` (`1234567` → `12345XX`), no arquivo, nas células
  da tabela que citarem a conta (com ou sem separadores) e nos logs.
- **Credenciais nunca em arquivo**: o `config.json` é recusado se tiver campos como `usuario`/`senha`.
  Usuário, senha e conta são apagados (`***`) de qualquer linha de log.
- **Senha**, em ordem de preferência:
  1. variável de ambiente `PORTAL_SENHA` (vinda de um cofre: Azure Key Vault, secret do Kubernetes etc.);
  2. `--senha-stdin` (ex.: `cofre-cli get senha | coleta ... --senha-stdin`);
  3. digitada no terminal (pedido interativo, sem eco);
  4. `--senha` na linha de comando — funciona, mas fica visível no `ps` e no histórico do shell (gera aviso no log).
- Sessão do navegador descartada a cada execução (nenhum cookie salvo em disco).
- `url_login` precisa ser `https://` (http só para `localhost` nos testes).
- `--evidencia-erro` salva captura de tela quando falha: útil para ajustar seletores, mas **contém dados
  sensíveis** — use só em depuração e apague depois.

## Configuração do portal

Copie [`config.exemplo.json`](config.exemplo.json) para `config.json` e troque URLs e seletores pelos do seu
portal (para descobrir os seletores: botão direito → *Inspecionar* no navegador). O exemplo funciona com o
portal fictício de testes em [`teste/portal-ficticio/`](teste/portal-ficticio).

| Campo | O que é |
|---|---|
| `url_login` | página de login |
| `seletores_login.usuario` / `senha` / `entrar` | campos e botão do formulário |
| `seletores_login.login_ok` | elemento que só aparece depois do login (ex.: menu) |
| `seletores_login.erro_login` | mensagem de erro de login (opcional, recomendado) |
| `seletores_login.codigo_mfa` / `confirmar_mfa` | etapa de código de verificação (opcional) |
| `url_relatorio` | URL direta do relatório (opcional) |
| `passos_ate_relatorio` | lista de `{ "acao": "clicar"\|"aguardar", "seletor": ... }` ou `{ "acao": "navegar", "url": ... }` |
| `relatorio.conta` / `data_referencia` | elementos com o número da conta e a data da posição |
| `relatorio.tabelas` | seletor das tabelas (pode casar várias; o `<caption>` vira a coluna `secao`) |
| `relatorio.colunas` | cabeçalho da página → nome da coluna na saída (os não mapeados viram `snake_case` sem acento) |
| `relatorio.colunas_numericas` | colunas convertidas para número (`R$ 1.234,56`, `(1,50)`, `12,5%`, `1.234,56-`) |
| `tempo_limite_ms` | tempo máximo de cada espera (1.000 a 300.000) |

## Como rodar

### Python

```bash
cd python
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python -m playwright install --with-deps chromium      # uma vez por servidor

export PORTAL_USUARIO='seu-usuario'
read -rs PORTAL_SENHA && export PORTAL_SENHA          # digita sem aparecer na tela
python -m coleta_posicao --config ../config.json --saida ../saida
```

### C# / .NET

```bash
cd dotnet
dotnet publish src/ColetaPosicao -c Release -o publicado
dotnet publicado/ColetaPosicao.dll instalar-navegador --with-deps   # uma vez por servidor

export PORTAL_USUARIO='seu-usuario'
read -rs PORTAL_SENHA && export PORTAL_SENHA
dotnet publicado/ColetaPosicao.dll --config ../config.json --saida ../saida
```

### Parâmetros (iguais nas duas versões)

| Parâmetro | Variável de ambiente | Padrão |
|---|---|---|
| `--config ARQ` | `COLETA_CONFIG` | `config.json` |
| `--usuario U` | `PORTAL_USUARIO` | — (obrigatório) |
| `--senha S` / `--senha-stdin` | `PORTAL_SENHA` | pede no terminal |
| `--codigo-mfa C` | `PORTAL_CODIGO_MFA` | — |
| `--saida PASTA` | `COLETA_SAIDA` | `saida` |
| `--formato json\|csv\|ambos` | — | `ambos` |
| `--stdout` | — | grava arquivos; com a opção, escreve o JSON na saída padrão |
| `--visivel` | — | headless; com a opção, abre a janela (depuração) |
| `--chromium CAMINHO` | `CHROMIUM_PATH` | Chromium do Playwright |
| `--evidencia-erro PASTA` | — | desligado |

**Códigos de saída** (para agendador, cron, Kubernetes CronJob ou Azure Container Apps Job):
`0` sucesso · `1` inesperado · `2` parâmetros/configuração · `3` autenticação · `4` extração · `5` navegação/portal indisponível.

### Docker

```bash
docker build -t coleta-posicao-py   python
docker build -t coleta-posicao-net  dotnet
docker run --rm -e PORTAL_USUARIO -e PORTAL_SENHA \
  -v "$PWD/config.json:/config/config.json:ro" -v "$PWD/saida:/saida" coleta-posicao-net
```

> Os Dockerfiles não foram construídos no ambiente onde o código foi escrito (sem Docker disponível);
> valide o build na sua esteira antes de usar.

## Saída

JSON (`formato: posicao-coleta`, `versao: 1`):

```json
{
  "formato": "posicao-coleta", "versao": 1,
  "execucao_id": "8f56cbf8-...", "coletado_em": "2026-12-05T12:04:45+00:00",
  "conta": "12345XX", "data_referencia": "2026-11-28", "total_linhas": 4,
  "colunas": ["secao", "ativo", "quantidade", "preco", "valor_bruto", "percentual_carteira", "observacao"],
  "linhas": [
    { "secao": "Renda Fixa", "ativo": "CDB EXEMPLO 2028", "quantidade": 10, "preco": 1050.25,
      "valor_bruto": 10502.50, "percentual_carteira": 41.2, "observacao": "Conta 12345XX" }
  ]
}
```

CSV: mesmas colunas, precedidas de `execucao_id;coletado_em;conta;data_referencia` — separador `;`,
vírgula decimal, UTF-8 com BOM (abre direto no Excel em português e no Power BI).

Diferença conhecida: o Python escreve `10502.5` e o .NET `10502.50` no JSON (mesmo valor numérico).

## Observabilidade, KPIs e Data Lake

Cada execução escreve **uma linha JSON por evento em stderr** com `timestamp`, `level`, `service.name`,
`execucao_id`, `evento` e `content` — formato que o Dynatrace (OneAgent/log ingest) indexa sem parser.

| Evento | Quando | Campos úteis |
|---|---|---|
| `coleta.inicio` | início | — |
| `login.ok` / `login.mfa` | login | `duracao_ms` |
| `navegacao.falha` | cada tentativa falha | `tentativa`, `erro` |
| `extracao.valor_invalido` / `extracao.vazia` | dados suspeitos | tabela, linha, coluna |
| `coleta.concluida` | sucesso | `linhas`, `tabelas`, `valores_invalidos`, `duracao_ms`, `conta` (mascarada) |
| `coleta.falha` | erro | `tipo_erro`, `codigo_saida`, `duracao_ms` |

Indicadores sugeridos a partir desses eventos: taxa de sucesso das coletas, tempo médio de coleta e de login,
falhas por tipo (autenticação × portal indisponível × mudança de layout), linhas coletadas por execução e
valores inválidos (sinal de que o portal mudou). Os arquivos JSON/CSV, com `execucao_id` e `coletado_em`,
podem ser enviados à camada *raw* do Data Lake e consumidos pelo Power BI.

## Testes

```bash
cd python && pip install -r requirements-dev.txt && python -m pytest -q
cd dotnet && dotnet test
```

Os testes de ponta a ponta sobem o portal fictício local e executam a coleta real com Chromium: sucesso,
senha pela entrada padrão, senha errada (código 3), código de verificação ausente e presente, configuração
ausente (código 2), e conferem que conta completa, usuário e senha não aparecem em nenhuma saída.

## Uso responsável

Use apenas com as suas próprias credenciais e em portais cujos termos de uso permitam acesso automatizado.
Se o portal oferecer API ou exportação oficial do relatório, prefira esse caminho. Agende com intervalos
razoáveis (ex.: uma vez por dia) para não sobrecarregar o portal nem disparar bloqueios.
