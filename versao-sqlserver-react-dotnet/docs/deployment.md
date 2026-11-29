# Publicar num VPS (SQL Server + React + .NET)

## Que VPS contratar

O SQL Server para Linux exige **no mínimo 2 GB de RAM** só para ele. Com a aplicação, contrate
**4 GB de RAM, 2 vCPUs e 40 GB de disco**, Ubuntu 24.04.

| Provedor (exemplos) | Plano com 4 GB | Preço aproximado (nov/2026, confira) |
|---|---|---|
| Hetzner | CX23 (2 vCPU, 4 GB, 40 GB) | ~€ 6/mês (alguns planos às vezes ficam indisponíveis) |
| Contabo, Vultr, DigitalOcean, Hostinger | planos de 4 GB | de ~US$ 6 a ~US$ 24/mês |

A edição **Express** do SQL Server é gratuita (limite de 10 GB por banco — muito acima do necessário aqui).

## Passo a passo

1. **Domínio:** crie um registro DNS tipo **A** (ex.: `consolidacao.seudominio.com.br`) apontando para o IP do VPS.
2. **Entrar no VPS** e instalar o Docker:

   ```bash
   ssh root@IP-DO-VPS
   curl -fsSL https://get.docker.com | sh
   ufw allow 22,80,443/tcp && ufw --force enable
   ```

3. **Baixar o código e configurar:**

   ```bash
   git clone https://github.com/michelfrjf614/-Consolida-o-Consultoria-git.git repo
   cd repo/versao-sqlserver-react-dotnet
   cp .env.example .env
   nano .env
   ```

   Preencha: `ADMIN_PASSWORD` (10+ caracteres), `SQLSERVER_SA_PASSWORD` (8+ caracteres com maiúscula,
   minúscula, número e símbolo) e `DOMAIN`.

4. **Subir tudo:**

   ```bash
   docker compose --profile https up -d --build
   ```

   A primeira vez leva alguns minutos (baixa o SQL Server e compila a aplicação).
   Acompanhe com `docker compose logs -f app` até aparecer "Banco SQL Server atualizado".

5. **Enviar a página:** abra `https://seu-dominio`, entre com `admin` e a senha, vá em
   **Versões da página** e envie o `Product_Setup_V6_18_1.html`.
   (Alternativa: copiar o arquivo para `app-html/app.html`, rodar `chmod 644 app-html/app.html` e reiniciar.)

6. Pronto: `https://seu-dominio` funciona no celular e no computador.

## Atualizar para uma versão nova do código

```bash
cd repo && git pull && cd versao-sqlserver-react-dotnet
docker compose --profile https up -d --build
```

As migrações do banco rodam sozinhas ao iniciar.

## Backup do SQL Server

Backup diário às 3h (crontab -e):

```bash
0 3 * * * cd /root/repo/versao-sqlserver-react-dotnet && docker compose exec -T sqlserver /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "$(grep SQLSERVER_SA_PASSWORD .env | cut -d= -f2)" -Q "BACKUP DATABASE consolidacao TO DISK='/var/opt/mssql/backup-$(date +\%a).bak' WITH INIT"
```

Isso mantém 7 backups (um por dia da semana) dentro do volume do SQL Server. Copie-os para fora do VPS
de tempos em tempos (`docker compose cp sqlserver:/var/opt/mssql/backup-Mon.bak .`).
Além disso, a tela **Dados → Exportar** gera um arquivo com tudo, a qualquer momento.

## Sem domínio (só para testar)

`docker compose up -d --build` (sem `--profile https`) e acesse `http://IP-DO-VPS:8080`.
Sem HTTPS, use só para teste: a senha trafega sem criptografia.

## Banco na nuvem da Microsoft (Azure SQL Database)

O mesmo código funciona com o **Azure SQL Database**: basta trocar `DATABASE_CONNECTION` pela conexão do
Azure e remover o serviço `sqlserver` do compose. A Microsoft tem uma oferta gratuita
(100 mil vCore-segundos, 32 GB de dados por banco, renovados todo mês — confira as condições atuais).
Nada é criado na Azure sem a sua autorização.

A imagem Docker também roda no **Azure App Service (Linux)** ou no **Azure Container Apps**.
