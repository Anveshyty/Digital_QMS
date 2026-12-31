/*
  eQMS server database, part 1 of 2: the record store and its logs, for Microsoft SQL Server 2016 SP1 or later
  or Azure SQL Database. Run once on an empty database in SQLCMD mode (sqlcmd -b -i 01_schema.sql), then 02_views.sql.

  eqms.record_store   one row per record (and per audit trail entry), with version, time and user of the last change.
                      System-versioned: every earlier version is kept in eqms.record_store_history (21 CFR 11.10(e),
                      EU GMP Annex 11 section 9). Rows are never deleted; the app marks a record deleted with a new version.
  eqms.api_write_log  every write through the server: who, when, which record, which version, from where. Append-only.
  eqms.api_session_log every sign-in, failure and sign-out. Append-only.
*/
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
GO
IF SCHEMA_ID(N'eqms') IS NULL EXEC(N'CREATE SCHEMA [eqms] AUTHORIZATION [dbo]');
GO
IF OBJECT_ID(N'[eqms].[record_store]', N'U') IS NOT NULL THROW 50001, N'eqms.record_store already exists. Run this script on an empty database.', 1;
GO
CREATE SEQUENCE [eqms].[change_seq] AS BIGINT START WITH 1 INCREMENT BY 1 CACHE 50;
GO
CREATE TABLE [eqms].[record_store] (
    [doc_id] NVARCHAR(450) NOT NULL,
    [coll] NVARCHAR(100) NOT NULL,
    [kind] CHAR(1) NOT NULL CONSTRAINT [CK_record_store_kind] CHECK ([kind] IN ('R', 'V', 'L', 'O')),
    [record_id] NVARCHAR(400) NULL,
    [version] INT NOT NULL CONSTRAINT [CK_record_store_version] CHECK ([version] >= 1),
    [deleted] BIT NOT NULL CONSTRAINT [DF_record_store_deleted] DEFAULT 0,
    [body] NVARCHAR(MAX) NOT NULL,
    [sort_key] FLOAT NOT NULL CONSTRAINT [DF_record_store_sort_key] DEFAULT 0,
    [changed_at] DATETIME2(3) NOT NULL,
    [changed_by] NVARCHAR(200) NOT NULL,
    [seq] BIGINT NOT NULL,
    [valid_from] DATETIME2(3) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL CONSTRAINT [DF_record_store_valid_from] DEFAULT SYSUTCDATETIME(),
    [valid_to] DATETIME2(3) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL CONSTRAINT [DF_record_store_valid_to] DEFAULT CONVERT(DATETIME2(3), '9999-12-31 23:59:59.999'),
    PERIOD FOR SYSTEM_TIME ([valid_from], [valid_to]),
    CONSTRAINT [PK_record_store] PRIMARY KEY CLUSTERED ([doc_id]),
    CONSTRAINT [CK_record_store_json] CHECK ([kind] = 'V' OR ISJSON([body]) = 1)
) WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = [eqms].[record_store_history], DATA_CONSISTENCY_CHECK = ON));
GO
CREATE UNIQUE NONCLUSTERED INDEX [IX_record_store_seq] ON [eqms].[record_store] ([seq]);
GO
CREATE NONCLUSTERED INDEX [IX_record_store_coll] ON [eqms].[record_store] ([coll], [kind], [deleted]) INCLUDE ([record_id], [version], [changed_at]);
GO
CREATE TRIGGER [eqms].[tr_record_store_no_delete] ON [eqms].[record_store] AFTER DELETE AS
BEGIN
    SET NOCOUNT ON;
    THROW 51001, N'Records are never deleted. The app marks a record deleted with a new version (21 CFR 11.10(e)).', 1;
END;
GO
CREATE TABLE [eqms].[api_write_log] (
    [log_id] BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT [PK_api_write_log] PRIMARY KEY CLUSTERED,
    [at] DATETIME2(3) NOT NULL,
    [user_login] NVARCHAR(100) NOT NULL,
    [user_name] NVARCHAR(200) NOT NULL,
    [doc_id] NVARCHAR(450) NOT NULL,
    [version] INT NOT NULL,
    [action] NVARCHAR(20) NOT NULL,
    [client_ip] NVARCHAR(64) NULL
);
GO
CREATE NONCLUSTERED INDEX [IX_api_write_log_doc] ON [eqms].[api_write_log] ([doc_id], [version]);
GO
CREATE TABLE [eqms].[api_session_log] (
    [log_id] BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT [PK_api_session_log] PRIMARY KEY CLUSTERED,
    [at] DATETIME2(3) NOT NULL,
    [user_login] NVARCHAR(100) NOT NULL,
    [ok] BIT NOT NULL,
    [client_ip] NVARCHAR(64) NULL,
    [note] NVARCHAR(400) NULL
);
GO
CREATE TABLE [eqms].[api_mail_log] (
    [log_id] BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT [PK_api_mail_log] PRIMARY KEY CLUSTERED,
    [at] DATETIME2(3) NOT NULL,
    [user_login] NVARCHAR(100) NOT NULL,
    [to_addr] NVARCHAR(320) NOT NULL,
    [subject] NVARCHAR(200) NOT NULL,
    [ok] BIT NOT NULL,
    [error] NVARCHAR(400) NULL,
    [client_ip] NVARCHAR(64) NULL
);
GO
CREATE TRIGGER [eqms].[tr_api_write_log_append_only] ON [eqms].[api_write_log] AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    THROW 51002, N'The write log is append-only.', 1;
END;
GO
CREATE TRIGGER [eqms].[tr_api_session_log_append_only] ON [eqms].[api_session_log] AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    THROW 51003, N'The sign-in log is append-only.', 1;
END;
GO
CREATE TRIGGER [eqms].[tr_api_mail_log_append_only] ON [eqms].[api_mail_log] AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    THROW 51004, N'The mail log is append-only.', 1;
END;
GO
-- Database roles: the server's login is a member of eqms_api only.
IF DATABASE_PRINCIPAL_ID(N'eqms_api') IS NULL CREATE ROLE [eqms_api];
IF DATABASE_PRINCIPAL_ID(N'eqms_reader') IS NULL CREATE ROLE [eqms_reader];
IF DATABASE_PRINCIPAL_ID(N'eqms_auditor') IS NULL CREATE ROLE [eqms_auditor];
GO
GRANT SELECT, INSERT, UPDATE ON [eqms].[record_store] TO [eqms_api];
GRANT SELECT, INSERT ON [eqms].[api_write_log] TO [eqms_api];
GRANT SELECT, INSERT ON [eqms].[api_session_log] TO [eqms_api];
GRANT SELECT, INSERT ON [eqms].[api_mail_log] TO [eqms_api];
GRANT UPDATE ON [eqms].[change_seq] TO [eqms_api];
DENY DELETE ON SCHEMA::[eqms] TO [eqms_api];
DENY UPDATE ON [eqms].[api_write_log] TO [eqms_api];
DENY UPDATE ON [eqms].[api_session_log] TO [eqms_api];
GRANT SELECT ON SCHEMA::[eqms] TO [eqms_auditor];
DENY INSERT, UPDATE, DELETE ON SCHEMA::[eqms] TO [eqms_auditor];
DENY INSERT, UPDATE, DELETE ON SCHEMA::[eqms] TO [eqms_reader];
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
