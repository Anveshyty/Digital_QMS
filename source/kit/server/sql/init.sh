#!/bin/bash
# One-time database set-up used by docker compose: creates the eqms database, its tables and views,
# and the application login eqms_app (member of eqms_api only). Safe to re-run: it stops if eqms exists.
set -euo pipefail
SQLCMD=/opt/mssql-tools18/bin/sqlcmd
S="$SQLCMD -C -S mssql -U sa -P $MSSQL_SA_PASSWORD -b"
if [ "$($S -h -1 -W -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM sys.databases WHERE name = N'eqms'")" != "0" ]; then echo "Database eqms exists; nothing to do."; exit 0; fi
$S -Q "CREATE DATABASE [eqms]; ALTER DATABASE [eqms] SET READ_COMMITTED_SNAPSHOT ON;"
$S -d eqms -i /sql/01_schema.sql
$S -d eqms -i /sql/02_views.sql
$S -Q "IF SUSER_ID(N'eqms_app') IS NULL CREATE LOGIN [eqms_app] WITH PASSWORD = N'$EQMS_DB_PASSWORD', CHECK_POLICY = ON;"
$S -d eqms -Q "CREATE USER [eqms_app] FOR LOGIN [eqms_app]; ALTER ROLE [eqms_api] ADD MEMBER [eqms_app];"
echo "Database eqms created."
