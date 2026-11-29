-- 001_init: estrutura inicial
-- Versões da página HTML da aplicação. Só uma fica ativa.
CREATE TABLE IF NOT EXISTS app_versions (
  id           BIGSERIAL PRIMARY KEY,
  label        TEXT        NOT NULL,
  filename     TEXT        NOT NULL,
  sha256       CHAR(64)    NOT NULL UNIQUE,
  size_bytes   INTEGER     NOT NULL CHECK (size_bytes > 0),
  html         TEXT        NOT NULL,
  uploaded_by  TEXT        NOT NULL,
  uploaded_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_active    BOOLEAN     NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS app_versions_one_active ON app_versions (is_active) WHERE is_active;

-- Dados que a página guardava no navegador (localStorage), agora no servidor, por usuário.
CREATE TABLE IF NOT EXISTS kv_entries (
  owner       TEXT        NOT NULL,
  key         TEXT        NOT NULL,
  value       TEXT        NOT NULL,
  version     INTEGER     NOT NULL DEFAULT 1,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner, key)
);

-- Casos enviados do Consultor para o Consolidador. O número do caso é a chave:
-- reenviar o mesmo caso atualiza em vez de duplicar.
CREATE TABLE IF NOT EXISTS cases (
  id           TEXT        PRIMARY KEY,
  client_name  TEXT        NOT NULL DEFAULT '',
  payload      JSONB       NOT NULL,
  version      INTEGER     NOT NULL DEFAULT 1,
  created_by   TEXT        NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Registro de chamadas de IA e de integrações (sem conteúdo dos documentos).
CREATE TABLE IF NOT EXISTS ai_requests (
  id             BIGSERIAL PRIMARY KEY,
  username       TEXT        NOT NULL,
  model          TEXT        NOT NULL,
  status         TEXT        NOT NULL,
  latency_ms     INTEGER     NOT NULL,
  input_tokens   INTEGER,
  output_tokens  INTEGER,
  error          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS integration_logs (
  id           BIGSERIAL PRIMARY KEY,
  integration  TEXT        NOT NULL,
  operation    TEXT        NOT NULL,
  status       TEXT        NOT NULL,
  latency_ms   INTEGER     NOT NULL,
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integration_logs_by_time ON integration_logs (integration, created_at DESC);
