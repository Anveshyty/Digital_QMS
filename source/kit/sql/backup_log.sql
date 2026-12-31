/*
  eQMS: transaction log backup (between full backups), then a verification read.
  SQLCMD variable: BACKUP_FILE.
*/
SET NOCOUNT ON;
BACKUP LOG [eqms] TO DISK = N'$(BACKUP_FILE)' WITH CHECKSUM, INIT, FORMAT, NAME = N'eqms log backup';
RESTORE VERIFYONLY FROM DISK = N'$(BACKUP_FILE)' WITH CHECKSUM;
GO
