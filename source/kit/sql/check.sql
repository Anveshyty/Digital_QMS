/* eQMS health: size against the Express limit, last backups, row counts, integrity */
SET NOCOUNT ON;
USE [eqms];
SELECT CAST(SUM(CASE WHEN type = 0 THEN size END) * 8.0 / 1024 AS DECIMAL(12,1)) AS data_mb, CAST(SUM(CASE WHEN type = 1 THEN size END) * 8.0 / 1024 AS DECIMAL(12,1)) AS log_mb,
  CAST(SUM(CASE WHEN type = 0 THEN size END) * 8.0 / 1024 / 51200 * 100 AS DECIMAL(5,1)) AS pct_of_express_50gb FROM sys.database_files;
SELECT (SELECT COUNT(*) FROM eqms.record_store) AS records, (SELECT COUNT(*) FROM eqms.record_store_history) AS earlier_versions, (SELECT COUNT(*) FROM eqms.api_write_log) AS writes_logged;
SELECT TOP (3) CASE type WHEN 'D' THEN 'Full' WHEN 'L' THEN 'Log' ELSE type END AS backup_type, backup_finish_date, CAST(backup_size / 1048576.0 AS DECIMAL(12,1)) AS size_mb, has_backup_checksums
FROM msdb.dbo.backupset WHERE database_name = N'eqms' ORDER BY backup_finish_date DESC;
DBCC CHECKDB (N'eqms') WITH NO_INFOMSGS;
PRINT 'Integrity check finished (no messages above means no errors).';
GO
