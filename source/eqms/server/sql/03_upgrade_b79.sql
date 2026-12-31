/*
  eQMS server database: upgrade to build b79 (30 December 2026), for a database set up with the b78 scripts.
  Changes views only; eqms.record_store and the logs are not touched. Run in SQLCMD mode: sqlcmd -b -d eqms -i 03_upgrade_b79.sql
  - documents: file_made_with (Word editor or upload) and file_history (earlier files of the version, kept when the file is edited or replaced)
  - documents_effective: the same columns for the effective versions
  - document_templates: word_file, word_sha256, word_edited_by, word_edited_at, word_history (Word layout edited in eQMS)
*/
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
-- DMS (dcDocs)
CREATE OR ALTER VIEW [eqms].[documents] AS
SELECT rs.[record_id] AS [record_key],
  rs.[version] AS [row_version],
  rs.[changed_at] AS [changed_at],
  rs.[changed_by] AS [changed_by],
  j.[sub],
  j.[num],
  j.[ver],
  j.[type_id],
  j.[title],
  j.[dept],
  j.[author],
  TRY_CONVERT(BIGINT, j.[stage]) AS [stage],
  TRY_CONVERT(DATE, j.[eff]) AS [eff],
  TRY_CONVERT(BIT, j.[obsolete]) AS [obsolete],
  j.[log],
  j.[comments],
  j.[binds],
  j.[file_name],
  TRY_CONVERT(BIGINT, j.[file_size]) AS [file_size],
  j.[file_by],
  TRY_CONVERT(DATE, j.[file_when]) AS [file_when],
  TRY_CONVERT(BIT, j.[file_example]) AS [file_example],
  j.[reviews],
  j.[file_made_with],
  j.[file_history]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body]) WITH ([sub] NVARCHAR(MAX) '$."sub"' AS JSON, [num] NVARCHAR(MAX) '$."num"', [ver] NVARCHAR(MAX) '$."ver"', [type_id] NVARCHAR(MAX) '$."typeId"', [title] NVARCHAR(MAX) '$."title"', [dept] NVARCHAR(MAX) '$."dept"', [author] NVARCHAR(MAX) '$."author"', [stage] NVARCHAR(MAX) '$."stage"', [eff] NVARCHAR(MAX) '$."eff"', [obsolete] NVARCHAR(MAX) '$."obsolete"', [log] NVARCHAR(MAX) '$."log"' AS JSON, [comments] NVARCHAR(MAX) '$."comments"' AS JSON, [binds] NVARCHAR(MAX) '$."binds"' AS JSON, [file_name] NVARCHAR(MAX) '$."file"."name"', [file_size] NVARCHAR(MAX) '$."file"."size"', [file_by] NVARCHAR(MAX) '$."file"."by"', [file_when] NVARCHAR(MAX) '$."file"."when"', [file_example] NVARCHAR(MAX) '$."file"."example"', [reviews] NVARCHAR(MAX) '$."reviews"' AS JSON, [file_made_with] NVARCHAR(MAX) '$."file"."how"', [file_history] NVARCHAR(MAX) '$."fileHist"' AS JSON) AS j
WHERE rs.[coll] = N'dcDocs' AND rs.[kind] IN ('R', 'L', 'V') AND rs.[deleted] = 0;
GO
-- Effective document versions only (what viewer-only and external accounts see)
CREATE OR ALTER VIEW [eqms].[documents_effective] AS
SELECT d.* FROM [eqms].[documents] AS d JOIN [eqms].[document_visibility] AS v ON v.[record_key] = d.[record_key] WHERE v.[is_effective] = 1;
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
