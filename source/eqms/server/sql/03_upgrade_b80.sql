/*
  eQMS server database: upgrade to build b80 (31 December 2026), server-side security.
  Adds, without touching eqms.record_store: the event column of eqms.api_session_log; schema eqms_rt with the server sessions and
  single sign-on codes; eqms.api_signature (password checks for electronic signatures, bound to the log entry, its meaning and the
  SHA-256 of what was signed); eqms.api_audit (the server audit trail, append-only and hash-chained) and the views
  eqms.server_audit_trail and eqms.server_signatures. Safe to run twice. Run in SQLCMD mode: sqlcmd -b -d eqms -i 03_upgrade_b80.sql
*/
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
GO
-- b80: server sessions (schema eqms_rt, not GxP data), password checks for electronic signatures bound to what was signed,
-- the server audit trail (append-only, hash-chained, server time) and single sign-on codes.
IF SCHEMA_ID(N'eqms_rt') IS NULL EXEC(N'CREATE SCHEMA [eqms_rt] AUTHORIZATION [dbo]');
GO
IF COL_LENGTH(N'eqms.api_session_log', N'event') IS NULL ALTER TABLE [eqms].[api_session_log] ADD [event] NVARCHAR(10) NULL;
GO
IF OBJECT_ID(N'[eqms_rt].[api_session]', N'U') IS NULL
CREATE TABLE [eqms_rt].[api_session] (
    [token_hash] CHAR(64) NOT NULL CONSTRAINT [PK_api_session] PRIMARY KEY CLUSTERED,
    [user_login] NVARCHAR(100) NOT NULL,
    [password_hash] NVARCHAR(100) NOT NULL,
    [created_at] DATETIME2(3) NOT NULL,
    [last_seen] DATETIME2(3) NOT NULL,
    [expires_at] DATETIME2(3) NOT NULL,
    [client_ip] NVARCHAR(64) NULL,
    [via] NVARCHAR(10) NOT NULL CONSTRAINT [DF_api_session_via] DEFAULT N'password'
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_api_session_login' AND object_id = OBJECT_ID(N'[eqms_rt].[api_session]'))
    CREATE NONCLUSTERED INDEX [IX_api_session_login] ON [eqms_rt].[api_session] ([user_login]);
GO
IF OBJECT_ID(N'[eqms_rt].[api_sso_code]', N'U') IS NULL
CREATE TABLE [eqms_rt].[api_sso_code] (
    [code_hash] CHAR(64) NOT NULL CONSTRAINT [PK_api_sso_code] PRIMARY KEY CLUSTERED,
    [user_login] NVARCHAR(100) NOT NULL,
    [expires_at] DATETIME2(3) NOT NULL,
    [client_ip] NVARCHAR(64) NULL
);
GO
IF OBJECT_ID(N'[eqms].[api_signature]', N'U') IS NULL
CREATE TABLE [eqms].[api_signature] (
    [signature_id] BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT [PK_api_signature] PRIMARY KEY CLUSTERED,
    [at] DATETIME2(3) NOT NULL,
    [signer_login] NVARCHAR(100) NOT NULL,
    [signer_name] NVARCHAR(200) NOT NULL,
    [session_login] NVARCHAR(100) NOT NULL,
    [client_ip] NVARCHAR(64) NULL,
    [token_hash] CHAR(64) NOT NULL,
    [method] NVARCHAR(10) NOT NULL CONSTRAINT [DF_api_signature_method] DEFAULT N'password',
    [used_at] DATETIME2(3) NULL,
    [doc_id] NVARCHAR(450) NULL,
    [meaning] NVARCHAR(400) NULL,
    [entry_sha256] CHAR(64) NULL,
    [signed_docs] NVARCHAR(MAX) NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_api_signature_token' AND object_id = OBJECT_ID(N'[eqms].[api_signature]'))
    CREATE NONCLUSTERED INDEX [IX_api_signature_token] ON [eqms].[api_signature] ([token_hash], [signer_name], [used_at]);
GO
CREATE OR ALTER TRIGGER [eqms].[tr_api_signature_guard] ON [eqms].[api_signature] AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted) THROW 51005, N'Signatures are never deleted.', 1;
    IF EXISTS (SELECT 1 FROM deleted WHERE [signed_docs] IS NOT NULL) THROW 51006, N'A used signature cannot be changed.', 1;
END;
GO
IF OBJECT_ID(N'[eqms].[api_audit]', N'U') IS NULL
CREATE TABLE [eqms].[api_audit] (
    [audit_id] BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT [PK_api_audit] PRIMARY KEY CLUSTERED,
    [at] DATETIME2(3) NOT NULL,
    [user_login] NVARCHAR(100) NOT NULL,
    [user_name] NVARCHAR(200) NOT NULL,
    [doc_id] NVARCHAR(450) NOT NULL,
    [coll] NVARCHAR(100) NOT NULL,
    [record_id] NVARCHAR(400) NULL,
    [version] INT NOT NULL,
    [action] NVARCHAR(20) NOT NULL,
    [changes] NVARCHAR(MAX) NOT NULL CONSTRAINT [CK_api_audit_json] CHECK (ISJSON([changes]) = 1),
    [signature_ids] NVARCHAR(400) NULL,
    [client_ip] NVARCHAR(64) NULL,
    [prev_hash] CHAR(64) NOT NULL,
    [row_hash] CHAR(64) NOT NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_api_audit_doc' AND object_id = OBJECT_ID(N'[eqms].[api_audit]'))
    CREATE NONCLUSTERED INDEX [IX_api_audit_doc] ON [eqms].[api_audit] ([doc_id], [version]);
GO
CREATE OR ALTER TRIGGER [eqms].[tr_api_audit_append_only] ON [eqms].[api_audit] AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    THROW 51007, N'The server audit trail is append-only.', 1;
END;
GO
CREATE OR ALTER VIEW [eqms].[server_audit_trail] AS
SELECT [audit_id], [at] AS [at_utc], [user_login], [user_name], [doc_id], [coll] AS [collection], [record_id], [version], [action], [changes], [signature_ids], [client_ip], [prev_hash], [row_hash]
FROM [eqms].[api_audit];
GO
CREATE OR ALTER VIEW [eqms].[server_signatures] AS
SELECT [signature_id], [at] AS [password_checked_at_utc], [signer_login], [signer_name], [session_login], [method], [used_at] AS [used_at_utc], [doc_id] AS [log_entry], [meaning], [entry_sha256], [signed_docs], [client_ip]
FROM [eqms].[api_signature];
GO
GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::[eqms_rt] TO [eqms_api];
GRANT SELECT, INSERT, UPDATE ON [eqms].[api_signature] TO [eqms_api];
GRANT SELECT, INSERT ON [eqms].[api_audit] TO [eqms_api];
DENY UPDATE ON [eqms].[api_audit] TO [eqms_api];
DENY SELECT ON SCHEMA::[eqms_rt] TO [eqms_auditor];
DENY SELECT ON SCHEMA::[eqms_rt] TO [eqms_reader];
DENY SELECT ON [eqms].[api_signature] ([token_hash]) TO [eqms_auditor];
GO

