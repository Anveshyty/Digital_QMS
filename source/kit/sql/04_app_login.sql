/*
  eQMS on SQL Server Express: the login the eQMS server uses (member of eqms_api only: read, insert, update; no delete).
  SQLCMD variable: APP_PASSWORD. Safe to re-run: the password is reset to the value given.
*/
SET NOCOUNT ON;
IF SUSER_ID(N'eqms_app') IS NULL
  EXEC (N'CREATE LOGIN [eqms_app] WITH PASSWORD = N''$(APP_PASSWORD)'', DEFAULT_DATABASE = [eqms], CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;');
ELSE
  EXEC (N'ALTER LOGIN [eqms_app] WITH PASSWORD = N''$(APP_PASSWORD)'';');
GO
USE [eqms];
GO
IF USER_ID(N'eqms_app') IS NULL CREATE USER [eqms_app] FOR LOGIN [eqms_app];
GO
IF IS_ROLEMEMBER(N'eqms_api', N'eqms_app') = 0 ALTER ROLE [eqms_api] ADD MEMBER [eqms_app];
GO
PRINT 'Login eqms_app ready (role eqms_api).';
GO
