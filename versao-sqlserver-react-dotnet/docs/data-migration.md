# Migração de dados

## Da versão light (PostgreSQL) para esta (SQL Server)

As duas versões usam **o mesmo formato de exportação**, com o mesmo checksum (há um teste automatizado
que confere isso).

1. Na versão light, entre em **/admin → Dados → Exportar (.json)**.
2. Nesta versão, no portal: **Dados → escolher o arquivo → Conferir antes** (mostra o que mudaria, sem gravar).
3. **Importar.** Importar duas vezes não duplica; nada é apagado.

Faça isso com o mesmo nome de usuário nas duas versões: os dados da página são guardados por usuário.

## Backup e restauração

- Arquivo de exportação (portal → Dados): portátil entre versões e servidores.
- Backup nativo do SQL Server (`BACKUP DATABASE`): ver docs/deployment.md.
  Restaurar: `RESTORE DATABASE consolidacao FROM DISK='/var/opt/mssql/backup-Mon.bak' WITH REPLACE`.

## Para o Azure SQL Database

1. Exporte pelo portal (ou faça um `.bacpac` com o SqlPackage).
2. Suba a aplicação com `DATABASE_CONNECTION` apontando para o Azure SQL — as migrações criam as tabelas.
3. Importe o arquivo pelo portal.

## Regras de consistência

Iguais às da versão light: cada chave é gravada inteira (vale a última gravação); casos são identificados
pelo número e reenviar incrementa `Version`; sem conexão, o bridge guarda as alterações e tenta de novo.
