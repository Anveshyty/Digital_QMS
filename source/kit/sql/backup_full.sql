/*
  eQMS: full backup with page checksums, then a verification read of the backup.
  SQLCMD variable: BACKUP_FILE (a folder the SQL Server service can write, on a local disk).
*/
SET NOCOUNT ON;
BACKUP DATABASE [eqms] TO DISK = N'$(BACKUP_FILE)' WITH CHECKSUM, INIT, FORMAT, NAME = N'eqms full backup', STATS = 25;
RESTORE VERIFYONLY FROM DISK = N'$(BACKUP_FILE)' WITH CHECKSUM;
GO
