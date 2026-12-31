/*
  eQMS server database: upgrade to build b78 (30 December 2026), for a database set up with the b75 scripts.
  Changes views only; eqms.record_store and the logs are not touched. Run in SQLCMD mode: sqlcmd -b -d eqms -i 03_upgrade_b78.sql
  - master_batch_records: ai_design_id, source_document, bom_auto_mapping (bill of materials linked automatically on its QA approval)
  - new: batch_record_designs (eBMR and eBPR designed by AI from a draft BMR or BPR, uploaded or pushed from DMS)
  - new: batch_record_design_steps (each proposed step with confidence, source reference and whether it was included)
*/
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
-- eBMR and eBPR (bpMbr)
CREATE OR ALTER VIEW [eqms].[master_batch_records] AS
SELECT rs.[record_id] AS [record_key],
  rs.[version] AS [row_version],
  rs.[changed_at] AS [changed_at],
  rs.[changed_by] AS [changed_by],
  j.[id],
  j.[ver],
  j.[kind],
  j.[product],
  j.[title],
  j.[dept],
  TRY_CONVERT(BIGINT, j.[min_y]) AS [min_y],
  j.[steps],
  j.[status],
  j.[by_user],
  j.[rev],
  j.[qa],
  TRY_CONVERT(DATE, j.[eff]) AS [eff],
  j.[sigs],
  j.[bom_id],
  j.[pcode],
  j.[line],
  TRY_CONVERT(BIGINT, j.[std]) AS [std],
  TRY_CONVERT(DECIMAL(19,4), j.[fill]) AS [fill],
  j.[hdr],
  j.[bom],
  j.[equip],
  j.[revs],
  j.[enc],
  j.[ai_design_id],
  j.[source_document],
  j.[bom_auto_mapping]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body]) WITH ([id] NVARCHAR(MAX) '$."id"', [ver] NVARCHAR(MAX) '$."ver"', [kind] NVARCHAR(MAX) '$."kind"', [product] NVARCHAR(MAX) '$."product"', [title] NVARCHAR(MAX) '$."title"', [dept] NVARCHAR(MAX) '$."dept"', [min_y] NVARCHAR(MAX) '$."minY"', [steps] NVARCHAR(MAX) '$."steps"' AS JSON, [status] NVARCHAR(MAX) '$."status"', [by_user] NVARCHAR(MAX) '$."by"', [rev] NVARCHAR(MAX) '$."rev"', [qa] NVARCHAR(MAX) '$."qa"', [eff] NVARCHAR(MAX) '$."eff"', [sigs] NVARCHAR(MAX) '$."sigs"' AS JSON, [bom_id] NVARCHAR(MAX) '$."bomId"', [pcode] NVARCHAR(MAX) '$."pcode"', [line] NVARCHAR(MAX) '$."line"', [std] NVARCHAR(MAX) '$."std"', [fill] NVARCHAR(MAX) '$."fill"', [hdr] NVARCHAR(MAX) '$."hdr"' AS JSON, [bom] NVARCHAR(MAX) '$."bom"' AS JSON, [equip] NVARCHAR(MAX) '$."equip"' AS JSON, [revs] NVARCHAR(MAX) '$."revs"' AS JSON, [enc] NVARCHAR(MAX) '$."enc"' AS JSON, [ai_design_id] NVARCHAR(MAX) '$."aiDesign"', [source_document] NVARCHAR(MAX) '$."srcDoc"' AS JSON, [bom_auto_mapping] NVARCHAR(MAX) '$."bomAuto"' AS JSON) AS j
WHERE rs.[coll] = N'bpMbr' AND rs.[kind] IN ('R', 'L', 'V') AND rs.[deleted] = 0;
GO
-- eBMR and eBPR (bdRecs)
CREATE OR ALTER VIEW [eqms].[batch_record_designs] AS
SELECT rs.[record_id] AS [record_key],
  rs.[version] AS [row_version],
  rs.[changed_at] AS [changed_at],
  rs.[changed_by] AS [changed_by],
  j.[id],
  j.[kind],
  j.[title],
  j.[product],
  j.[pcode],
  j.[line],
  j.[dept],
  TRY_CONVERT(DECIMAL(19,4), j.[min_yield]) AS [min_yield],
  TRY_CONVERT(DECIMAL(19,4), j.[std]) AS [std],
  j.[status],
  j.[engine],
  j.[model],
  j.[by_user],
  j.[created_at],
  j.[source_kind],
  j.[source_file],
  j.[source_sha256],
  j.[source_file_id],
  j.[dms_document],
  j.[dms_version],
  j.[bom_id],
  j.[bom_version],
  j.[bom_auto_mapping],
  j.[master_record],
  j.[steps],
  j.[warnings],
  j.[header_fields],
  j.[draft_materials],
  j.[draft_equipment],
  j.[bom_mapping],
  j.[ai_trace],
  j.[source_text],
  j.[sigs]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body]) WITH ([id] NVARCHAR(MAX) '$."id"', [kind] NVARCHAR(MAX) '$."kind"', [title] NVARCHAR(MAX) '$."title"', [product] NVARCHAR(MAX) '$."product"', [pcode] NVARCHAR(MAX) '$."pcode"', [line] NVARCHAR(MAX) '$."line"', [dept] NVARCHAR(MAX) '$."dept"', [min_yield] NVARCHAR(MAX) '$."minY"', [std] NVARCHAR(MAX) '$."std"', [status] NVARCHAR(MAX) '$."status"', [engine] NVARCHAR(MAX) '$."engine"', [model] NVARCHAR(MAX) '$."model"', [by_user] NVARCHAR(MAX) '$."by"', [created_at] NVARCHAR(MAX) '$."at"', [source_kind] NVARCHAR(MAX) '$."src"."how"', [source_file] NVARCHAR(MAX) '$."src"."name"', [source_sha256] NVARCHAR(MAX) '$."src"."hash"', [source_file_id] NVARCHAR(MAX) '$."src"."fid"', [dms_document] NVARCHAR(MAX) '$."src"."dms"."num"', [dms_version] NVARCHAR(MAX) '$."src"."dms"."ver"', [bom_id] NVARCHAR(MAX) '$."map"."bomId"', [bom_version] NVARCHAR(MAX) '$."map"."bomVer"', [bom_auto_mapping] NVARCHAR(MAX) '$."map"."bomAuto"' AS JSON, [master_record] NVARCHAR(MAX) '$."mbr"', [steps] NVARCHAR(MAX) '$."steps"' AS JSON, [warnings] NVARCHAR(MAX) '$."warn"' AS JSON, [header_fields] NVARCHAR(MAX) '$."hdr"' AS JSON, [draft_materials] NVARCHAR(MAX) '$."bomDoc"' AS JSON, [draft_equipment] NVARCHAR(MAX) '$."equip"' AS JSON, [bom_mapping] NVARCHAR(MAX) '$."map"' AS JSON, [ai_trace] NVARCHAR(MAX) '$."trace"' AS JSON, [source_text] NVARCHAR(MAX) '$."text"' AS JSON, [sigs] NVARCHAR(MAX) '$."sigs"' AS JSON) AS j
WHERE rs.[coll] = N'bdRecs' AND rs.[kind] IN ('R', 'L', 'V') AND rs.[deleted] = 0;
GO
-- Steps proposed by the AI designer for each eBMR or eBPR design, with confidence, source reference and review notes (b78)
CREATE OR ALTER VIEW [eqms].[batch_record_design_steps] AS
SELECT rs.[record_id] + N'|' + CAST(CAST(s.[key] AS INT) + 1 AS NVARCHAR(10)) AS [step_key], rs.[record_id] AS [record_key], JSON_VALUE(rs.[body], '$."id"') AS [design_id], JSON_VALUE(rs.[body], '$."status"') AS [design_status],
  CAST(s.[key] AS INT) + 1 AS [seq], j.[section], j.[title], j.[step_type], j.[unit], TRY_CONVERT(DECIMAL(19,4), j.[min_limit]) AS [min_limit], TRY_CONVERT(DECIMAL(19,4), j.[max_limit]) AS [max_limit], j.[material_id],
  TRY_CONVERT(DECIMAL(19,4), j.[theoretical_qty]) AS [theoretical_qty], TRY_CONVERT(DECIMAL(19,4), j.[tolerance_pct]) AS [tolerance_pct], CAST(ISNULL(j.[is_critical], 0) AS BIT) AS [is_critical], j.[done_by], j.[checked_by], j.[confidence], CAST(ISNULL(j.[is_included], 0) AS BIT) AS [is_included], j.[source_ref], j.[source_text], rs.[changed_at], rs.[changed_by]
FROM [eqms].[record_store] AS rs
CROSS APPLY OPENJSON(rs.[body], '$."steps"') AS s
CROSS APPLY OPENJSON(s.[value]) WITH ([section] NVARCHAR(80) '$."sec"', [title] NVARCHAR(200) '$."title"', [step_type] NVARCHAR(10) '$."t"', [unit] NVARCHAR(30) '$."unit"', [min_limit] NVARCHAR(40) '$."min"', [max_limit] NVARCHAR(40) '$."max"', [material_id] NVARCHAR(20) '$."mat"', [theoretical_qty] NVARCHAR(40) '$."theo"', [tolerance_pct] NVARCHAR(40) '$."tol"', [is_critical] BIT '$."crit"', [done_by] NVARCHAR(6) '$."who"', [checked_by] NVARCHAR(6) '$."chk"', [confidence] NVARCHAR(10) '$."conf"', [is_included] BIT '$."inc"', [source_ref] NVARCHAR(60) '$."srcAt"', [source_text] NVARCHAR(300) '$."srcTxt"') AS j
WHERE rs.[coll] = N'bdRecs' AND rs.[kind] = 'R' AND rs.[deleted] = 0 AND ISJSON(rs.[body]) = 1;
GO
