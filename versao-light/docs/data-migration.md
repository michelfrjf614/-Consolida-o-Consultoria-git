# Backup e migração de dados

## Exportar / importar (pela tela /admin)

- **Exportar (.json):** baixa tudo o que a página salvou para o seu usuário (favoritos, regras,
  biblioteca de ativos, conferências) e todos os casos enviados ao Consolidador, com um **checksum**.
- **Conferir antes:** mostra quantos itens seriam novos, atualizados ou iguais, **sem gravar nada**.
- **Importar:** grava por chave/número do caso. Importar o mesmo arquivo duas vezes **não duplica**,
  e **nada é apagado**. Arquivo alterado à mão é recusado (checksum não confere).

Uso típico: levar os dados do Render para o Heroku ou para um VPS, ou guardar um backup manual.

## Dados que já estavam no navegador

Na primeira vez que alguém abre a aplicação no servidor, o que já existia no `localStorage` daquele
navegador (uso anterior do HTML solto) é enviado automaticamente para o servidor.
Depois disso, o servidor é a fonte da verdade.

## Regras de consistência

- Cada chave é gravada inteira; se dois aparelhos alteram a mesma chave, **vale a última gravação**.
- Casos: o número do caso é a chave; reenviar atualiza e incrementa `version`.
- Sem conexão, o bridge guarda as alterações e tenta de novo (2 s, 4 s, 8 s… até 60 s), avisando na tela.

## Backup do banco

- Heroku: `heroku pg:backups:schedule DATABASE_URL --at '03:00 America/Sao_Paulo'`.
- Neon: histórico de restauração incluso no plano.
- VPS: `pg_dump` diário (ver docs/deployment.md).

## Trocar de banco

O formato de exportação independe do banco. Para outro banco (ex.: Azure SQL): implementar
`src/ports/repositories.ts`, registrar em `src/compose.ts`, subir o novo servidor e importar o arquivo exportado.
