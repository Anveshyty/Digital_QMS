/*
  eQMS on SQL Server Express: create the database with its files in the folder you chose.
  SQLCMD variables: DATA_FILE, LOG_FILE (full paths on a LOCAL disk; never a Google Drive, OneDrive or network folder).
  Run as a Windows administrator of the instance:  sqlcmd -S localhost\SQLEXPRESS -E -b -i 00_create_database.sql -v DATA_FILE="C:\eQMS\Data\eqms.mdf" LOG_FILE="C:\eQMS\Data\eqms_log.ldf"
*/
SET NOCOUNT ON;
IF DB_ID(N'eqms') IS NOT NULL
BEGIN
  PRINT 'Database eqms exists; nothing to create.';
  SET NOEXEC ON;
END
GO
CREATE DATABASE [eqms]
  ON PRIMARY (NAME = N'eqms_data', FILENAME = N'$(DATA_FILE)', SIZE = 256MB, FILEGROWTH = 256MB)
  LOG ON (NAME = N'eqms_log', FILENAME = N'$(LOG_FILE)', SIZE = 128MB, FILEGROWTH = 128MB);
GO
-- Readers never block writers; full recovery so log backups allow restore to any point between backups; checksums on every page
ALTER DATABASE [eqms] SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
ALTER DATABASE [eqms] SET RECOVERY FULL;
ALTER DATABASE [eqms] SET PAGE_VERIFY CHECKSUM;
ALTER DATABASE [eqms] SET AUTO_CLOSE OFF;
ALTER DATABASE [eqms] SET AUTO_SHRINK OFF;
GO
PRINT 'Database eqms created.';
GO
SET NOEXEC OFF;
GO
