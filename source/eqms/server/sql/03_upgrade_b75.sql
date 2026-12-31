/*
  eQMS server database: upgrade to build b75 (29 December 2026), for a database set up with the b74 scripts.
  Changes views only; eqms.record_store and the logs are not touched. Run in SQLCMD mode: sqlcmd -b -d eqms -i 03_upgrade_b75.sql
  - audit_trail_reviews: source, unusual entries, justified, raised as deviation, refused actions, signature meaning, comment and time
  - new: audit_trail_flag_dispositions (signed disposition of each unusual audit trail entry), audit_trail_rules (detection rules and versions)
  - new: document_templates, document_template_sections, document_template_layout (document templates and their approval)
*/
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
-- ALCOA++ data integrity (alRev)
CREATE OR ALTER VIEW [eqms].[audit_trail_reviews] AS
SELECT rs.[record_id] AS [record_key],
  rs.[version] AS [row_version],
  rs.[changed_at] AS [changed_at],
  rs.[changed_by] AS [changed_by],
  j.[id],
  j.[mod],
  TRY_CONVERT(DATE, j.[from_date]) AS [from_date],
  TRY_CONVERT(DATE, j.[to_date]) AS [to_date],
  TRY_CONVERT(BIGINT, j.[entries]) AS [entries],
  j.[out],
  j.[dev],
  j.[note],
  j.[by_user],
  TRY_CONVERT(DATE, j.[when_at]) AS [when_at],
  j.[source],
  TRY_CONVERT(BIGINT, j.[unusual_entries]) AS [unusual_entries],
  TRY_CONVERT(BIGINT, j.[justified]) AS [justified],
  TRY_CONVERT(BIGINT, j.[raised_as_deviation]) AS [raised_as_deviation],
  TRY_CONVERT(BIGINT, j.[refused_actions]) AS [refused_actions],
  j.[signature_meaning],
  j.[signature_comment],
  j.[signed_at]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body]) WITH ([id] NVARCHAR(MAX) '$."id"', [mod] NVARCHAR(MAX) '$."mod"', [from_date] NVARCHAR(MAX) '$."from"', [to_date] NVARCHAR(MAX) '$."to"', [entries] NVARCHAR(MAX) '$."entries"', [out] NVARCHAR(MAX) '$."out"', [dev] NVARCHAR(MAX) '$."dev"', [note] NVARCHAR(MAX) '$."note"', [by_user] NVARCHAR(MAX) '$."by"', [when_at] NVARCHAR(MAX) '$."when"', [source] NVARCHAR(MAX) '$."src"', [unusual_entries] NVARCHAR(MAX) '$."flags"', [justified] NVARCHAR(MAX) '$."just"', [raised_as_deviation] NVARCHAR(MAX) '$."devFlags"', [refused_actions] NVARCHAR(MAX) '$."refused"', [signature_meaning] NVARCHAR(MAX) '$."meaning"', [signature_comment] NVARCHAR(MAX) '$."comment"', [signed_at] NVARCHAR(MAX) '$."at"') AS j
WHERE rs.[coll] = N'alRev' AND rs.[kind] IN ('R', 'L', 'V') AND rs.[deleted] = 0;
GO
-- Audit trail (awFlg)
CREATE OR ALTER VIEW [eqms].[audit_trail_flag_dispositions] AS
SELECT rs.[record_id] AS [record_key],
  rs.[version] AS [row_version],
  rs.[changed_at] AS [changed_at],
  rs.[changed_by] AS [changed_by],
  j.[id],
  j.[flag_key],
  j.[rule_id],
  j.[severity],
  TRY_CONVERT(DATETIME2(0), j.[entry_at]) AS [entry_at],
  j.[entry_user],
  j.[record_ref],
  j.[module],
  j.[action],
  j.[why_flagged],
  j.[disposition],
  j.[deviation_id],
  j.[justification],
  j.[by_user],
  j.[signed_at],
  j.[signature_meaning],
  j.[signature_comment]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body]) WITH ([id] NVARCHAR(MAX) '$."id"', [flag_key] NVARCHAR(MAX) '$."key"', [rule_id] NVARCHAR(MAX) '$."rule"', [severity] NVARCHAR(MAX) '$."sev"', [entry_at] NVARCHAR(MAX) '$."when"', [entry_user] NVARCHAR(MAX) '$."actor"', [record_ref] NVARCHAR(MAX) '$."record"', [module] NVARCHAR(MAX) '$."mod"', [action] NVARCHAR(MAX) '$."action"', [why_flagged] NVARCHAR(MAX) '$."why"', [disposition] NVARCHAR(MAX) '$."disp"', [deviation_id] NVARCHAR(MAX) '$."dev"', [justification] NVARCHAR(MAX) '$."note"', [by_user] NVARCHAR(MAX) '$."by"', [signed_at] NVARCHAR(MAX) '$."at"', [signature_meaning] NVARCHAR(MAX) '$."meaning"', [signature_comment] NVARCHAR(MAX) '$."comment"') AS j
WHERE rs.[coll] = N'awFlg' AND rs.[kind] IN ('R', 'L', 'V') AND rs.[deleted] = 0;
GO
-- Audit trail (awRules)
CREATE OR ALTER VIEW [eqms].[audit_trail_rules] AS
SELECT rs.[record_id] AS [record_key],
  rs.[version] AS [row_version],
  rs.[changed_at] AS [changed_at],
  rs.[changed_by] AS [changed_by],
  j.[id],
  j.[name],
  j.[severity],
  TRY_CONVERT(BIT, j.[is_on]) AS [is_on],
  TRY_CONVERT(BIGINT, j.[count_limit]) AS [count_limit],
  TRY_CONVERT(BIGINT, j.[window_minutes]) AS [window_minutes],
  j.[from_date],
  j.[to_date],
  TRY_CONVERT(BIT, j.[flag_weekends]) AS [flag_weekends],
  TRY_CONVERT(BIGINT, j.[ver]) AS [ver],
  j.[by_user],
  TRY_CONVERT(DATE, j.[when_at]) AS [when_at],
  j.[hist]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body]) WITH ([id] NVARCHAR(MAX) '$."id"', [name] NVARCHAR(MAX) '$."name"', [severity] NVARCHAR(MAX) '$."sev"', [is_on] NVARCHAR(MAX) '$."live"', [count_limit] NVARCHAR(MAX) '$."n"', [window_minutes] NVARCHAR(MAX) '$."m"', [from_date] NVARCHAR(MAX) '$."from"', [to_date] NVARCHAR(MAX) '$."to"', [flag_weekends] NVARCHAR(MAX) '$."wk"', [ver] NVARCHAR(MAX) '$."ver"', [by_user] NVARCHAR(MAX) '$."by"', [when_at] NVARCHAR(MAX) '$."when"', [hist] NVARCHAR(MAX) '$."hist"' AS JSON) AS j
WHERE rs.[coll] = N'awRules' AND rs.[kind] IN ('R', 'L', 'V') AND rs.[deleted] = 0;
GO
-- Document templates (tpRecs)
CREATE OR ALTER VIEW [eqms].[document_templates] AS
SELECT rs.[record_id] AS [record_key],
  rs.[version] AS [row_version],
  rs.[changed_at] AS [changed_at],
  rs.[changed_by] AS [changed_by],
  j.[id],
  j.[ver],
  j.[type],
  j.[title],
  j.[dept],
  j.[purpose],
  j.[status],
  j.[author],
  j.[reviewer],
  j.[approver],
  TRY_CONVERT(DATE, j.[on_date]) AS [on_date],
  TRY_CONVERT(DATE, j.[eff]) AS [eff],
  j.[eff_by],
  TRY_CONVERT(DATE, j.[next]) AS [next],
  j.[cc],
  j.[reason],
  j.[prev],
  j.[sections],
  j.[layout_hdr],
  j.[layout_ftr],
  j.[layout_sig],
  j.[sigs],
  j.[hist],
  j.[word_file],
  j.[word_sha256],
  j.[word_edited_by],
  j.[word_edited_at],
  j.[word_history]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body]) WITH ([id] NVARCHAR(MAX) '$."id"', [ver] NVARCHAR(MAX) '$."ver"', [type] NVARCHAR(MAX) '$."type"', [title] NVARCHAR(MAX) '$."title"', [dept] NVARCHAR(MAX) '$."dept"', [purpose] NVARCHAR(MAX) '$."purpose"', [status] NVARCHAR(MAX) '$."status"', [author] NVARCHAR(MAX) '$."author"', [reviewer] NVARCHAR(MAX) '$."reviewer"', [approver] NVARCHAR(MAX) '$."approver"', [on_date] NVARCHAR(MAX) '$."on"', [eff] NVARCHAR(MAX) '$."eff"', [eff_by] NVARCHAR(MAX) '$."effBy"', [next] NVARCHAR(MAX) '$."next"', [cc] NVARCHAR(MAX) '$."cc"', [reason] NVARCHAR(MAX) '$."reason"', [prev] NVARCHAR(MAX) '$."prev"', [sections] NVARCHAR(MAX) '$."sections"' AS JSON, [layout_hdr] NVARCHAR(MAX) '$."layout"."hdr"' AS JSON, [layout_ftr] NVARCHAR(MAX) '$."layout"."ftr"' AS JSON, [layout_sig] NVARCHAR(MAX) '$."layout"."sig"' AS JSON, [sigs] NVARCHAR(MAX) '$."sigs"' AS JSON, [hist] NVARCHAR(MAX) '$."hist"' AS JSON, [word_file] NVARCHAR(MAX) '$."word"."name"', [word_sha256] NVARCHAR(MAX) '$."word"."hash"', [word_edited_by] NVARCHAR(MAX) '$."word"."by"', [word_edited_at] NVARCHAR(MAX) '$."word"."when"', [word_history] NVARCHAR(MAX) '$."wordHist"' AS JSON) AS j
WHERE rs.[coll] = N'tpRecs' AND rs.[kind] IN ('R', 'L', 'V') AND rs.[deleted] = 0;
GO
-- Sections of each document template with guidance and whether the section is required (b75)
CREATE OR ALTER VIEW [eqms].[document_template_sections] AS
SELECT rs.[record_id] + N'|' + CAST(CAST(s.[key] AS INT) + 1 AS NVARCHAR(10)) AS [section_key], rs.[record_id] AS [record_key], JSON_VALUE(rs.[body], '$."id"') AS [template_id], JSON_VALUE(rs.[body], '$."ver"') AS [version], JSON_VALUE(rs.[body], '$."type"') AS [type_id], JSON_VALUE(rs.[body], '$."status"') AS [template_status],
  CAST(s.[key] AS INT) + 1 AS [seq], j.[section_no], j.[heading], j.[guidance], CAST(ISNULL(j.[is_required], 0) AS BIT) AS [is_required], rs.[changed_at], rs.[changed_by]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body], '$."sections"') AS s
CROSS APPLY OPENJSON(s.[value]) WITH ([section_no] NVARCHAR(10) '$."no"', [heading] NVARCHAR(200) '$."head"', [guidance] NVARCHAR(2000) '$."guide"', [is_required] BIT '$."req"') AS j
WHERE rs.[coll] = N'tpRecs' AND rs.[kind] = 'R' AND rs.[deleted] = 0 AND ISJSON(rs.[body]) = 1;
GO
-- Header, footer and signature block fields of each document template (b75)
CREATE OR ALTER VIEW [eqms].[document_template_layout] AS
SELECT rs.[record_id] AS [record_key], JSON_VALUE(rs.[body], '$."id"') AS [template_id], JSON_VALUE(rs.[body], '$."ver"') AS [version], p.[part], CAST(f.[key] AS INT) + 1 AS [seq], f.[value] AS [field],
  CAST(CASE WHEN p.[part] = N'Header' AND f.[value] IN (N'Document number', N'Version', N'Effective date') THEN 1 WHEN p.[part] = N'Footer' AND f.[value] IN (N'Page x of y', N'Format number of this template') THEN 1 WHEN p.[part] = N'Signature block' AND f.[value] IN (N'Prepared by', N'Reviewed by', N'Approved by (QA)') THEN 1 ELSE 0 END AS BIT) AS [is_required], rs.[changed_at], rs.[changed_by]
FROM [eqms].[record_store] AS rs
CROSS APPLY (VALUES (N'Header', '$."layout"."hdr"'), (N'Footer', '$."layout"."ftr"'), (N'Signature block', '$."layout"."sig"')) AS p([part], [path])
CROSS APPLY OPENJSON(rs.[body], p.[path]) AS f
WHERE rs.[coll] = N'tpRecs' AND rs.[kind] = 'R' AND rs.[deleted] = 0 AND ISJSON(rs.[body]) = 1;
GO
