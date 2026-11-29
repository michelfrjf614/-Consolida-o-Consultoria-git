# Onde hospedar e como

O código é o mesmo em todas as opções (Node.js 22 + PostgreSQL). Mudar de hospedagem é exportar os dados
em /admin, subir no novo lugar e importar.

## Comparação (preços pesquisados em novembro/2026 — confira antes de contratar)

| Opção | Custo aproximado | Fica no ar sempre? | Trabalho de manutenção | Indicado para |
|---|---|---|---|---|
| **Render (grátis) + Neon (grátis)** | US$ 0 | Não: "dorme" após ~15 min sem uso e leva ~1 min para acordar | Mínimo | Começar e testar |
| **Heroku Basic + Postgres Essential-0** | ~US$ 7 + US$ 5 = **~US$ 12/mês** | Sim | Mínimo | Uso diário sem administrar servidor |
| Heroku Eco + Postgres Essential-0 | ~US$ 5 + US$ 5 = ~US$ 10/mês | Não (dorme após 30 min) | Mínimo | Uso esporádico |
| **VPS (ex.: Hetzner CX23)** com Docker | **~€ 6/mês** (tudo incluso) | Sim | Médio: você cuida de atualizações e backups | Menor custo com servidor sempre ligado |

Observações:
- O banco gratuito do Render **expira em 30 dias**; por isso a recomendação é o **Neon** (plano gratuito
  permanente, 1 GB por projeto).
- Em 2026 alguns planos baratos da Hetzner ficaram temporariamente indisponíveis. DigitalOcean, Vultr,
  Contabo e Oracle Cloud (Always Free) servem do mesmo jeito: qualquer VPS Linux com Docker.
- **Recomendação:** comece com **Render + Neon (grátis)**. Se o "dormir" incomodar, vá para
  **Heroku Basic** (simples) ou **VPS** (mais barato, exige um pouco de administração).

---

## Opção A — Render + Neon (grátis)

1. **Banco (Neon):** crie conta em https://neon.com → *New project* → copie a *connection string*
   (`postgresql://...?sslmode=require`).
2. **Servidor (Render):** crie conta em https://render.com com o GitHub → *New* → *Blueprint* →
   escolha este repositório. O arquivo `render.yaml` já configura tudo.
3. Preencha quando pedir: `ADMIN_PASSWORD` (10+ caracteres), `DATABASE_URL` (do Neon) e, se quiser IA,
   `ANTHROPIC_API_KEY`.
4. Abra `https://<seu-app>.onrender.com/admin`, entre com `admin` e a senha, e **envie a página HTML**.
5. Pronto: `https://<seu-app>.onrender.com` funciona no celular e no computador.

## Opção B — Heroku (~US$ 12/mês)

Instale o Heroku CLI (https://devcenter.heroku.com/articles/heroku-cli) e rode:

```bash
heroku login
heroku create nome-do-app
heroku addons:create heroku-postgresql:essential-0
heroku config:set NODE_ENV=production DATABASE_SSL=require \
  ADMIN_PASSWORD='uma-senha-forte' SESSION_SECRET="$(openssl rand -hex 32)"
# opcional: heroku config:set ANTHROPIC_API_KEY=...
# a versão light fica na pasta versao-light/ do repositório:
git subtree push --prefix versao-light heroku main
heroku ps:scale web=1:basic
heroku open
```

Depois, em `https://nome-do-app.herokuapp.com/admin`, envie a página HTML.
(O `DATABASE_URL` é criado pelo add-on; as migrações rodam sozinhas a cada início.)

## Opção C — VPS com Docker (~€ 6/mês)

1. Crie um servidor Ubuntu 24.04 (2 GB de RAM bastam) e aponte um domínio para o IP dele
   (registro DNS tipo **A**).
2. No servidor:

```bash
curl -fsSL https://get.docker.com | sh
git clone https://github.com/michelfrjf614/-Consolida-o-Consultoria-git.git repo && cd repo/versao-light
cp .env.example .env
nano .env   # ADMIN_PASSWORD, SESSION_SECRET (openssl rand -hex 32), POSTGRES_PASSWORD, DOMAIN
docker compose --profile https up -d --build
```

3. Abra `https://seu-dominio/admin` e envie a página (ou copie para `app-html/app.html` e
   rode `chmod 644 app-html/app.html` antes de subir).
4. Firewall: libere só as portas 22, 80 e 443 (`ufw allow 22,80,443/tcp && ufw enable`).
5. **Backup diário do banco** (crontab):

```bash
0 3 * * * cd /root/repo/versao-light && docker compose exec -T db pg_dump -U consolidacao consolidacao | gzip > /root/backup-$(date +\%F).sql.gz
```

Atualizar para uma versão nova do código: `git pull && docker compose --profile https up -d --build`.

## Futuro: Azure

A mesma imagem Docker roda em **Azure App Service (Linux)** ou **Azure Container Apps**, com
**Azure Database for PostgreSQL – Flexible Server**. Usar **Azure SQL (SQL Server)** exige escrever o
adaptador de repositórios correspondente (ver docs/architecture.md). Nada é criado na Azure sem autorização.
