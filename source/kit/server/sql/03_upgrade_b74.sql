/*
  eQMS server database: upgrade to build b74 (26 December 2026), for a database set up with an earlier 02_views.sql.
  Changes views only; eqms.record_store and the logs are not touched. Run in SQLCMD mode: sqlcmd -b -d eqms -i 03_upgrade_b74.sql
  - file_store: rendition details (source file, pages, engine, resolution, tables fitted, time, who and when)
  - document_comments: placed_with (pointer, keyboard or general)
  - new: document_visibility, documents_effective, document_comments_effective, record_history_auditor, document_renditions
  - eqms_auditor reads effective document versions only (document visibility rule)
*/
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
-- b74: the mail log used by the server (POST /api/mail) was missing from earlier 01_schema.sql; create it when absent
IF OBJECT_ID(N'eqms.api_mail_log', N'U') IS NULL
BEGIN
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
END;
GO
IF OBJECT_ID(N'eqms.tr_api_mail_log_append_only', N'TR') IS NULL
  EXEC (N'CREATE TRIGGER [eqms].[tr_api_mail_log_append_only] ON [eqms].[api_mail_log] AFTER UPDATE, DELETE AS BEGIN SET NOCOUNT ON; THROW 51004, N''The mail log is append-only.'', 1; END;');
GRANT SELECT, INSERT ON [eqms].[api_mail_log] TO [eqms_api];
GO
-- Files (fsBin)
CREATE OR ALTER VIEW [eqms].[file_store] AS
SELECT rs.[record_id] AS [record_key],
  rs.[version] AS [row_version],
  rs.[changed_at] AS [changed_at],
  rs.[changed_by] AS [changed_by],
  j.[part_id],
  j.[file_id],
  TRY_CONVERT(BIGINT, j.[part_no]) AS [part_no],
  TRY_CONVERT(BIGINT, j.[parts]) AS [parts],
  TRY_CONVERT(DECIMAL(19,4), j.[file_size]) AS [file_size],
  j.[sha256],
  j.[source_file_id],
  TRY_CONVERT(BIGINT, j.[rendition_pages]) AS [rendition_pages],
  j.[rendition_engine],
  TRY_CONVERT(BIGINT, j.[rendition_dpi]) AS [rendition_dpi],
  TRY_CONVERT(BIGINT, j.[tables_fitted]) AS [tables_fitted],
  TRY_CONVERT(BIGINT, j.[convert_ms]) AS [convert_ms],
  j.[rendition_by],
  j.[rendition_at],
  j.[rendition_note]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body]) WITH ([part_id] NVARCHAR(MAX) '$."id"', [file_id] NVARCHAR(MAX) '$."f"', [part_no] NVARCHAR(MAX) '$."i"', [parts] NVARCHAR(MAX) '$."n"', [file_size] NVARCHAR(MAX) '$."z"', [sha256] NVARCHAR(MAX) '$."h"', [source_file_id] NVARCHAR(MAX) '$."src"', [rendition_pages] NVARCHAR(MAX) '$."pg"', [rendition_engine] NVARCHAR(MAX) '$."eng"', [rendition_dpi] NVARCHAR(MAX) '$."dpi"', [tables_fitted] NVARCHAR(MAX) '$."fit"', [convert_ms] NVARCHAR(MAX) '$."ms"', [rendition_by] NVARCHAR(MAX) '$."by"', [rendition_at] NVARCHAR(MAX) '$."at"', [rendition_note] NVARCHAR(MAX) '$."cv"') AS j
WHERE rs.[coll] = N'fsBin' AND rs.[kind] IN ('R', 'L', 'V') AND rs.[deleted] = 0;
GO
-- Review comments kept with each document version (placed on a page or general), one row per comment
CREATE OR ALTER VIEW [eqms].[document_comments] AS
SELECT rs.[record_id] AS [record_key], JSON_VALUE(rs.[body], '$."num"') AS [document_number], JSON_VALUE(rs.[body], '$."ver"') AS [version], c.[comment_id], c.[kind],
  COALESCE(c.[status], CASE WHEN c.[done] = N'true' THEN N'Resolved' ELSE N'Open' END) AS [status], c.[page_no], c.[place_x], c.[place_y], COALESCE(c.[via], CASE WHEN ISNULL(c.[page_no], 0) > 0 THEN N'pointer' ELSE N'general' END) AS [placed_with], c.[quote_text], c.[comment_text], c.[author], c.[at_text],
  c.[resolved_by], c.[resolved_at], c.[resolution], c.[withdrawn_by], c.[withdrawal_reason], c.[replies], rs.[changed_at], rs.[changed_by]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body], '$."comments"') WITH ([comment_id] NVARCHAR(40) '$."id"', [kind] NVARCHAR(40) '$."kind"', [status] NVARCHAR(40) '$."status"', [done] NVARCHAR(10) '$."done"', [page_no] INT '$."page"', [place_x] FLOAT '$."x"', [place_y] FLOAT '$."y"', [via] NVARCHAR(10) '$."via"', [quote_text] NVARCHAR(400) '$."quote"', [comment_text] NVARCHAR(MAX) '$."text"', [author] NVARCHAR(200) '$."who"', [at_text] NVARCHAR(40) '$."when"', [resolved_by] NVARCHAR(200) '$."res"."who"', [resolved_at] NVARCHAR(40) '$."res"."when"', [resolution] NVARCHAR(MAX) '$."res"."text"', [withdrawn_by] NVARCHAR(200) '$."wd"."who"', [withdrawal_reason] NVARCHAR(MAX) '$."wd"."text"', [replies] NVARCHAR(MAX) '$."rep"' AS JSON) AS c
WHERE rs.[coll] = N'dcDocs' AND rs.[kind] = 'R' AND rs.[deleted] = 0 AND ISJSON(rs.[body]) = 1;
GO
-- Which document versions are effective (b74): effective at the stage named Effective of the document type, else the last stage that is not obsolete or superseded; never when obsolete
CREATE OR ALTER VIEW [eqms].[document_visibility] AS
SELECT rs.[record_id] AS [record_key], JSON_VALUE(rs.[body], '$."num"') AS [document_number], JSON_VALUE(rs.[body], '$."ver"') AS [version], JSON_VALUE(rs.[body], '$."typeId"') AS [type_id],
  TRY_CONVERT(INT, JSON_VALUE(rs.[body], '$."stage"')) AS [stage], t.[effective_stage], CAST(CASE WHEN ISNULL(JSON_VALUE(rs.[body], '$."obsolete"'), N'false') <> N'true' AND t.[effective_stage] IS NOT NULL AND TRY_CONVERT(INT, JSON_VALUE(rs.[body], '$."stage"')) >= t.[effective_stage] THEN 1 ELSE 0 END AS BIT) AS [is_effective], CAST(CASE WHEN ISNULL(JSON_VALUE(rs.[body], '$."obsolete"'), N'false') <> N'true' AND t.[effective_stage] IS NOT NULL AND TRY_CONVERT(INT, JSON_VALUE(rs.[body], '$."stage"')) >= t.[effective_stage] THEN 1 ELSE 0 END AS BIT) AS [visible_to_auditors], rs.[changed_at], rs.[changed_by]
FROM [eqms].[record_store] AS rs
OUTER APPLY (SELECT TOP 1 COALESCE(
    (SELECT MIN(CAST(s.[key] AS INT)) FROM OPENJSON(lt.[body], '$."stages"') AS s WHERE JSON_VALUE(s.[value], '$."name"') = N'Effective'),
    (SELECT MAX(CAST(s.[key] AS INT)) FROM OPENJSON(lt.[body], '$."stages"') AS s WHERE ISNULL(JSON_VALUE(s.[value], '$."name"'), N'') NOT LIKE N'%obsolete%' AND ISNULL(JSON_VALUE(s.[value], '$."name"'), N'') NOT LIKE N'%superseded%')) AS [effective_stage]
  FROM [eqms].[record_store] AS lt
  WHERE lt.[coll] = N'lcTypes' AND lt.[kind] = 'R' AND lt.[deleted] = 0 AND ISJSON(lt.[body]) = 1 AND JSON_VALUE(lt.[body], '$."id"') = JSON_VALUE(rs.[body], '$."typeId"')) AS t
WHERE rs.[coll] = N'dcDocs' AND rs.[kind] = 'R' AND rs.[deleted] = 0 AND ISJSON(rs.[body]) = 1;
GO
-- Effective document versions only (what viewer-only and external accounts see)
CREATE OR ALTER VIEW [eqms].[documents_effective] AS
SELECT d.* FROM [eqms].[documents] AS d JOIN [eqms].[document_visibility] AS v ON v.[record_key] = d.[record_key] WHERE v.[is_effective] = 1;
GO
-- Review comments of effective document versions only
CREATE OR ALTER VIEW [eqms].[document_comments_effective] AS
SELECT c.* FROM [eqms].[document_comments] AS c JOIN [eqms].[document_visibility] AS v ON v.[record_key] = c.[record_key] WHERE v.[is_effective] = 1;
GO
-- Record history without the history of document versions that are not effective
CREATE OR ALTER VIEW [eqms].[record_history_auditor] AS
SELECT h.* FROM [eqms].[record_history] AS h
WHERE h.[collection] <> N'dcDocs' OR EXISTS (SELECT 1 FROM [eqms].[document_visibility] AS v WHERE v.[record_key] = h.[record_key] AND v.[is_effective] = 1);
GO
-- PDF renditions of uploaded files (b74): engine (browser page renderer, eQMS server with LibreOffice, or simplified), resolution, pages, tables fitted to the page, time taken, and the document version
CREATE OR ALTER VIEW [eqms].[document_renditions] AS
SELECT j.[rendition_file_id], j.[source_file_id], d.[document_number], d.[version],
  COALESCE(j.[engine], CASE WHEN j.[note] LIKE N'%eQMS server%' THEN N'server' WHEN j.[note] LIKE N'%as it is laid out%' THEN N'browser' ELSE N'simplified' END) AS [engine],
  NULLIF(j.[dpi], 0) AS [dpi], j.[pages], j.[bytes], j.[sha256], ISNULL(j.[tables_fitted], 0) AS [tables_fitted], j.[convert_ms], j.[made_by], j.[made_at], j.[note], rs.[changed_at], rs.[changed_by]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body]) WITH ([rendition_file_id] NVARCHAR(60) '$."f"', [part_no] INT '$."i"', [source_file_id] NVARCHAR(60) '$."src"', [engine] NVARCHAR(12) '$."eng"', [dpi] INT '$."dpi"', [pages] INT '$."pg"', [bytes] BIGINT '$."z"', [sha256] NVARCHAR(64) '$."h"', [tables_fitted] INT '$."fit"', [convert_ms] INT '$."ms"', [made_by] NVARCHAR(200) '$."by"', [made_at] NVARCHAR(40) '$."at"', [note] NVARCHAR(1000) '$."cv"') AS j
OUTER APPLY (SELECT TOP 1 JSON_VALUE(dd.[body], '$."num"') AS [document_number], JSON_VALUE(dd.[body], '$."ver"') AS [version] FROM [eqms].[record_store] AS dd
  WHERE dd.[coll] = N'dcDocs' AND dd.[kind] = 'R' AND dd.[deleted] = 0 AND ISJSON(dd.[body]) = 1 AND JSON_VALUE(dd.[body], '$."file"."fid"') = j.[source_file_id]) AS d
WHERE rs.[coll] = N'fsBin' AND rs.[kind] = 'R' AND rs.[deleted] = 0 AND ISJSON(rs.[body]) = 1 AND j.[part_no] = 0 AND j.[rendition_file_id] LIKE N'%-PDF';
GO
-- b74: auditor accounts (eqms_auditor, for example an external inspector with database access) read effective document versions only,
-- as viewer and external accounts do in the app; they do not read user accounts, reset requests, stored file contents or the server logs.
DENY SELECT ON [eqms].[record_store] TO [eqms_auditor];
DENY SELECT ON [eqms].[record_store_history] TO [eqms_auditor];
DENY SELECT ON [eqms].[documents] TO [eqms_auditor];
DENY SELECT ON [eqms].[document_comments] TO [eqms_auditor];
DENY SELECT ON [eqms].[record_history] TO [eqms_auditor];
DENY SELECT ON [eqms].[record_versions] TO [eqms_auditor];
DENY SELECT ON [eqms].[users] TO [eqms_auditor];
DENY SELECT ON [eqms].[password_reset_requests] TO [eqms_auditor];
DENY SELECT ON [eqms].[file_store] TO [eqms_auditor];
DENY SELECT ON [eqms].[api_write_log] TO [eqms_auditor];
DENY SELECT ON [eqms].[api_session_log] TO [eqms_auditor];
DENY SELECT ON [eqms].[api_mail_log] TO [eqms_auditor];
GRANT SELECT ON [eqms].[documents_effective] TO [eqms_auditor];
GRANT SELECT ON [eqms].[document_comments_effective] TO [eqms_auditor];
GRANT SELECT ON [eqms].[record_history_auditor] TO [eqms_auditor];
GO
