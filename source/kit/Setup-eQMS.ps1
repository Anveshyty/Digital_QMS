<#
.SYNOPSIS
  Installs eQMS on this Windows PC with its database in SQL Server 2025 Express, and sets up automatic, verified
  backups that are copied (encrypted) to Google Drive.

.DESCRIPTION
  Run in PowerShell as Administrator from the unzipped kit folder:
      Set-ExecutionPolicy -Scope Process Bypass -Force
      .\Setup-eQMS.ps1

  What it does (safe to run again; existing data is kept):
   1. Installs SQL Server 2025 Express (instance SQLEXPRESS), sqlcmd and Node.js LTS with winget when they are missing.
   2. Turns on TCP on a fixed port and SQL sign-in for the instance, so the eQMS server can connect.
   3. Creates the database eqms with its files in -DataFolder (a LOCAL disk), its tables, 101 views, roles and the login
      eqms_app (read, insert, update; no delete). An existing database is upgraded instead.
   4. Copies the eQMS server to -InstallFolder, writes its settings (.env, readable by administrators only) and runs it at
      start-up as a Windows scheduled task: http://localhost:8080
   5. Schedules a full backup every day and a log backup every 30 minutes into -BackupFolder, each verified and listed,
      and a copy of every backup, encrypted with a key kept on this PC, to -CloudFolder in Google Drive.
   6. Takes the first full backup and copies it, then prints a summary (also saved as C:\eQMS\SETUP-SUMMARY.txt).

  By default the live database stays on the local disk and Google Drive receives only finished, verified backup files,
  because syncing can lock or half-copy files SQL Server keeps open. -DatabaseInGoogleDrive keeps the live files in Google
  Drive instead (Mirror files mode, one PC only); the backups are made and copied in the same way.

.PARAMETER CloudFolder
  Folder in Google Drive for the backup copies. Default: "<Google Drive>\My Drive\eQMS Backups", found automatically.
.PARAMETER DatabaseInGoogleDrive
  Keep the LIVE database files in Google Drive (My Drive\eQMS\Database) instead of C:\eQMS\Data. Google Drive for desktop
  must be set to "Mirror files". You are asked to type I ACCEPT (or give -AcceptSyncRisk): SQL Server keeps these files open, so
  the copy in the cloud is only up to date after SQL Server stops, and a sync conflict or a second PC can damage them. The
  verified, encrypted backups stay the real protection. Only one PC may ever use the database (a lock file enforces it).
.PARAMETER NoEncryption
  Copy backups to Google Drive without encrypting them. Not recommended: the backups hold all GMP records and user accounts.
.PARAMETER AllowNetwork
  Open the Windows firewall for the eQMS port, so other PCs on the network can use http://<this PC>:8080.
#>
[CmdletBinding()]
param(
  [string]$DataFolder = 'C:\eQMS\Data',
  [string]$BackupFolder = 'C:\eQMS\Backup',
  [string]$CloudFolder,
  [string]$InstallFolder = 'C:\eQMS\App',
  [string]$Instance = 'SQLEXPRESS',
  [int]$SqlPort = 1433,
  [int]$AppPort = 8080,
  [string]$FullBackupTime = '22:00',
  [int]$LogBackupMinutes = 30,
  [int]$LocalKeepDays = 14,
  [int]$CloudKeepDays = 90,
  [switch]$DatabaseInGoogleDrive,
  [switch]$AcceptSyncRisk,
  [switch]$NoEncryption,
  [switch]$AllowNetwork,
  [switch]$SkipInstall
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\scripts\eQMS.Common.ps1"
$Root = 'C:\eQMS'; $KitHome = Join-Path $Root 'Kit'; $LogFolder = Join-Path $Root 'Logs'; $KeyFolder = Join-Path $Root 'Keys'
$KeyFile = Join-Path $KeyFolder 'eqms-backup.key'
$me = "$env:USERDOMAIN\$env:USERNAME"
function Step([string]$t) { Write-Host ''; Write-Host "== $t" -ForegroundColor Cyan }
function Get-RegValue([string]$Path, [string]$Name) { try { return (Get-ItemProperty -Path $Path -Name $Name -ErrorAction Stop).$Name } catch { return $null } }
function Refresh-Path { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }

# ---------------------------------------------------------------- checks
Step 'Checks'
if (-not (Test-IsAdmin)) { throw 'Run this script in PowerShell opened with "Run as administrator".' }
if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'This kit is for Windows 10, Windows 11 or Windows Server 2019 and later.' }
$gdRoot = Find-GoogleDrive
if ($DatabaseInGoogleDrive -and -not $PSBoundParameters.ContainsKey('DataFolder')) {
  if (-not $gdRoot) { throw 'Google Drive for desktop was not found. Install it, sign in, set it to "Mirror files", then run again; or give -DataFolder "C:\Users\<you>\My Drive\eQMS\Database".' }
  $DataFolder = Join-Path $gdRoot 'eQMS\Database'
}
$dbInDrive = Test-InGoogleDrive $DataFolder
foreach ($p in @($DataFolder, $BackupFolder, $InstallFolder)) {
  if ($p -match '^\\\\') { throw "$p is a network folder. Use a folder on a local disk of this PC." }
  if ($p -ne $DataFolder -and $p -match 'My Drive|Google Drive|OneDrive|Dropbox|iCloud') { throw "$p is inside a synced cloud folder. The local backups and the app must be on a local disk; the backup copies go to Google Drive through -CloudFolder." }
}
if ($DataFolder -match 'OneDrive|Dropbox|iCloud') { throw "$DataFolder is in OneDrive, Dropbox or iCloud. Only Google Drive (Mirror files) is supported for the live database." }
if ($dbInDrive) {
  $fs = Get-FolderFileSystem $DataFolder
  if ($fs -notin @('NTFS', 'ReFS')) { throw ("{0} is on a {1} drive. That is Google Drive's 'Stream files' drive, where SQL Server cannot keep a database. In Google Drive for desktop open Settings (gear) > Preferences > My Drive and choose 'Mirror files'; the folder is then C:\Users\{2}\My Drive. Run again." -f $DataFolder, $fs, $env:USERNAME) }
  Write-Warning 'You chose to keep the LIVE database in Google Drive.'
  Write-Host '  - SQL Server keeps the files open, so Google Drive copies them only when SQL Server stops; the Drive copy is not a backup.' -ForegroundColor Yellow
  Write-Host '  - Never open, move, copy over, or restore these files from Drive version history while SQL Server runs.' -ForegroundColor Yellow
  Write-Host '  - Only this PC may ever use them. A second PC syncing the same files would damage them; a lock file prevents it.' -ForegroundColor Yellow
  Write-Host '  - The verified, encrypted backups (daily full, every 30 minutes log) remain the protection.' -ForegroundColor Yellow
  if (-not $AcceptSyncRisk) { $ans = Read-Host 'Type I ACCEPT to keep the live database in Google Drive' ; if ($ans -cne 'I ACCEPT') { Write-Host 'Stopped. Run without -DatabaseInGoogleDrive to keep the database on C:\eQMS\Data.'; exit 1 } }
  if (Test-Path -LiteralPath $DataFolder) { $own = Test-EqmsOwner -Folder $DataFolder; if ($own) { throw $own } }
}
$drive = (Split-Path -Qualifier $DataFolder)
$free = (Get-PSDrive -Name $drive.TrimEnd(':')).Free / 1GB
if ($free -lt 10) { Write-Warning ("Only {0:N1} GB free on {1}. Allow at least 10 GB for the database and the local backups." -f $free, $drive) }
if (-not $CloudFolder) {
  $gd = Find-GoogleDrive
  if ($gd) { $CloudFolder = Join-Path $gd 'eQMS Backups'; Write-Host "Google Drive found: $gd" }
  else {
    Write-Warning 'Google Drive for desktop was not found from this administrator window (no "My Drive" folder). It must be installed and signed in: https://www.google.com/drive/download/'
    $typed = Read-Host 'Type your Google Drive folder (for example G:\My Drive), or press Enter to go on with backups on this PC only'
    if ($typed) { $CloudFolder = Join-Path $typed.Trim().Trim('"') 'eQMS Backups' } else { $ans = Read-Host 'Go on without the Google Drive copy for now? (y/N)'; if ($ans -notmatch '^[yY]') { exit 1 } }
  }
}
if ($CloudFolder -and ((Split-Path -Qualifier $CloudFolder) -eq $drive) -and ($CloudFolder -notmatch 'My Drive|Google Drive')) { Write-Warning "The cloud folder $CloudFolder is on the same disk as the database and is not a Google Drive folder. A copy on the same disk does not protect against disk failure." }

# ---------------------------------------------------------------- 1. software
Step '1. SQL Server 2025 Express, sqlcmd and Node.js'
$winget = Get-Command winget -ErrorAction SilentlyContinue
$instKey = 'HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\Instance Names\SQL'
$instId = Get-RegValue $instKey $Instance
if (-not $instId) {
  if ($SkipInstall -or -not $winget) { throw "SQL Server instance $Instance is not installed. Download SQL Server 2025 Express from https://www.microsoft.com/en-us/sql-server/sql-server-downloads (Express, Basic installation), then run this script again." }
  Write-Host 'Installing SQL Server 2025 Express (about 10 minutes)...'
  & winget install --id Microsoft.SQLServer.2025.Express -e --silent --accept-package-agreements --accept-source-agreements
  $instId = Get-RegValue $instKey $Instance
  if (-not $instId) { throw "SQL Server 2025 Express did not install through winget (this happens when the Windows display language or region is not English (United States)). Download it from https://www.microsoft.com/en-us/sql-server/sql-server-downloads, choose Express, then Basic, and run this script again." }
}
Write-Host "SQL Server instance: $Instance ($instId)"
if (-not (Find-Sqlcmd)) {
  if (-not $winget) { throw 'sqlcmd is missing. Install it with: winget install --id Microsoft.Sqlcmd -e' }
  & winget install --id Microsoft.Sqlcmd -e --silent --accept-package-agreements --accept-source-agreements; Refresh-Path
  if (-not (Find-Sqlcmd)) { throw 'sqlcmd could not be installed. Install it with: winget install --id Microsoft.Sqlcmd -e' }
}
Write-Host "sqlcmd: $(Find-Sqlcmd)"
$node = Get-Command node -ErrorAction SilentlyContinue
$nodeOk = $false; if ($node) { try { $v = [version](((& $node.Source -v) -replace '^v', '') -replace '-.*$', ''); $nodeOk = $v -ge [version]'22.5.0' } catch { $nodeOk = $false } }
if (-not $nodeOk) {
  if (-not $winget) { throw 'Node.js 22.5 or later is needed. Install the LTS version from https://nodejs.org and run this script again.' }
  & winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements; Refresh-Path
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { throw 'Node.js could not be installed. Install the LTS version from https://nodejs.org and run this script again.' }
}
$nodeExe = $node.Source; Write-Host "Node.js: $(& $nodeExe -v) ($nodeExe)"

# ---------------------------------------------------------------- 2. instance settings
Step '2. SQL Server settings: TCP port and SQL sign-in'
$base = "HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\$instId\MSSQLServer"
$tcp = Join-Path $base 'SuperSocketNetLib\Tcp'
$changed = $false
if ((Get-RegValue $base 'LoginMode') -ne 2) { Set-ItemProperty $base -Name LoginMode -Value 2 -Type DWord; $changed = $true; Write-Host 'SQL Server and Windows sign-in turned on (the eQMS server signs in as eqms_app).' }
if ((Get-RegValue $tcp 'Enabled') -ne 1) { Set-ItemProperty $tcp -Name Enabled -Value 1 -Type DWord; $changed = $true }
$ipall = Join-Path $tcp 'IPAll'
if ((Get-RegValue $ipall 'TcpPort') -ne "$SqlPort" -or (Get-RegValue $ipall 'TcpDynamicPorts')) {
  $busy = Get-NetTCPConnection -LocalPort $SqlPort -State Listen -ErrorAction SilentlyContinue | Where-Object { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName -ne 'sqlservr' }
  if ($busy) { throw "Port $SqlPort is used by another program. Run again with -SqlPort 1434 (or another free port)." }
  Set-ItemProperty $ipall -Name TcpPort -Value "$SqlPort"; Set-ItemProperty $ipall -Name TcpDynamicPorts -Value ''; $changed = $true
  Write-Host "TCP turned on, fixed port $SqlPort (this PC only; the firewall stays closed for SQL Server)."
}
$svcName = 'MSSQL$' + $Instance
Set-Service -Name $svcName -StartupType Automatic
if ($changed) { Restart-Service -Name $svcName -Force; Start-Sleep -Seconds 5 } elseif ((Get-Service $svcName).Status -ne 'Running') { Start-Service $svcName }
$SqlServer = "localhost\$Instance"
Invoke-SqlQuery -Server $SqlServer -Query 'SELECT @@VERSION' | Select-Object -First 1 | Write-Host

# ---------------------------------------------------------------- 3. folders and database
Step '3. Folders and the eqms database'
foreach ($f in @($DataFolder, $BackupFolder, $LogFolder, $KeyFolder, $InstallFolder, $KitHome)) { if (-not (Test-Path $f)) { New-Item -ItemType Directory -Path $f -Force | Out-Null } }
$svcAcct = "NT SERVICE\MSSQL`$$Instance"
& icacls $DataFolder /grant "${svcAcct}:(OI)(CI)M" /Q | Out-Null
& icacls $BackupFolder /grant "${svcAcct}:(OI)(CI)M" "${me}:(OI)(CI)M" /Q | Out-Null
& icacls $LogFolder /grant "${me}:(OI)(CI)M" /Q | Out-Null
& icacls $KeyFolder /inheritance:r /grant:r 'BUILTIN\Administrators:(OI)(CI)F' 'NT AUTHORITY\SYSTEM:(OI)(CI)F' "${me}:(OI)(CI)F" /Q | Out-Null
# the kit's scripts and SQL go to C:\eQMS\Kit, so the scheduled tasks do not depend on the download folder
& robocopy (Join-Path $PSScriptRoot 'scripts') (Join-Path $KitHome 'scripts') /MIR /NJH /NJS /NFL /NDL /NP | Out-Null
& robocopy (Join-Path $PSScriptRoot 'sql') (Join-Path $KitHome 'sql') /MIR /NJH /NJS /NFL /NDL /NP | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'Setup-eQMS.ps1') $KitHome -Force
$sqlDir = Join-Path $KitHome 'sql'
$mdf = Join-Path $DataFolder 'eqms.mdf'; $ldf = Join-Path $DataFolder 'eqms_log.ldf'
$exists = (Invoke-SqlQuery -Server $SqlServer -Query "SELECT COUNT(*) FROM sys.databases WHERE name = N'eqms'")[0] -eq '1'
if (-not $exists -and (Test-Path -LiteralPath $mdf) -and (Test-Path -LiteralPath $ldf)) {
  # database files already in the folder (this PC's own, e.g. after reinstalling SQL Server): attach them
  Invoke-SqlQuery -Server $SqlServer -Query ("CREATE DATABASE [eqms] ON (FILENAME = N'{0}'), (FILENAME = N'{1}') FOR ATTACH;" -f $mdf, $ldf) | Out-Null
  Write-Host "Existing database files attached from $DataFolder."
} elseif ($exists) {
  if (Move-EqmsDatabase -Server $SqlServer -Instance $Instance -NewFolder $DataFolder -LogFile (Join-Path $LogFolder 'setup.log')) { Write-Host "Database files moved to $DataFolder and checked." -ForegroundColor Green }
} else {
  Invoke-SqlFile -Server $SqlServer -File (Join-Path $sqlDir '00_create_database.sql') -Vars @{ DATA_FILE = $mdf; LOG_FILE = $ldf } | Write-Host
}
if ($dbInDrive) { [void](Test-EqmsOwner -Folder $DataFolder -Claim); & icacls $DataFolder /grant "${svcAcct}:(OI)(CI)M" /T /Q | Out-Null }
$hasStore = (Invoke-SqlQuery -Server $SqlServer -Database 'eqms' -Query "SELECT COUNT(*) FROM sys.tables WHERE name = N'record_store' AND schema_id = SCHEMA_ID(N'eqms')")[0]
if ($hasStore -eq '0') {
  Invoke-SqlFile -Server $SqlServer -Database 'eqms' -File (Join-Path $sqlDir '01_schema.sql') | Out-Null
  Invoke-SqlFile -Server $SqlServer -Database 'eqms' -File (Join-Path $sqlDir '02_views.sql') | Out-Null
  Write-Host 'Tables, views and roles created.'
} else {
  foreach ($up in @('03_upgrade_b74.sql', '03_upgrade_b75.sql', '03_upgrade_b78.sql', '03_upgrade_b79.sql', '03_upgrade_b80.sql')) { Invoke-SqlFile -Server $SqlServer -Database 'eqms' -File (Join-Path $sqlDir $up) | Out-Null }
  Write-Host 'Existing database kept and upgraded to the current views (records are not touched).'
}
$appPwd = New-RandomSecret -Bytes 24 -Password
Invoke-SqlFile -Server $SqlServer -File (Join-Path $sqlDir '04_app_login.sql') -Vars @{ APP_PASSWORD = $appPwd } | Write-Host
# the scheduled backups run as SYSTEM: allowed to back up eqms and to verify backups, nothing more
Invoke-SqlQuery -Server $SqlServer -Query "IF SUSER_ID(N'NT AUTHORITY\SYSTEM') IS NULL CREATE LOGIN [NT AUTHORITY\SYSTEM] FROM WINDOWS; IF IS_SRVROLEMEMBER(N'dbcreator', N'NT AUTHORITY\SYSTEM') = 0 ALTER SERVER ROLE [dbcreator] ADD MEMBER [NT AUTHORITY\SYSTEM];" | Out-Null
Invoke-SqlQuery -Server $SqlServer -Database 'eqms' -Query "IF USER_ID(N'NT AUTHORITY\SYSTEM') IS NULL CREATE USER [NT AUTHORITY\SYSTEM] FOR LOGIN [NT AUTHORITY\SYSTEM]; IF IS_ROLEMEMBER(N'db_backupoperator', N'NT AUTHORITY\SYSTEM') = 0 ALTER ROLE [db_backupoperator] ADD MEMBER [NT AUTHORITY\SYSTEM];" | Out-Null
Invoke-SqlQuery -Server $SqlServer -Database 'msdb' -Query "IF USER_ID(N'NT AUTHORITY\SYSTEM') IS NULL CREATE USER [NT AUTHORITY\SYSTEM] FOR LOGIN [NT AUTHORITY\SYSTEM]; GRANT SELECT ON dbo.backupset TO [NT AUTHORITY\SYSTEM];" | Out-Null

# ---------------------------------------------------------------- 4. eQMS server
Step '4. eQMS server'
& robocopy (Join-Path $PSScriptRoot 'server') $InstallFolder /MIR /XF .env /XD data private /NJH /NJS /NFL /NDL /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw 'Copying the eQMS server files failed.' }
$envFile = Join-Path $InstallFolder '.env'
# b80: the first password of superadmin is written by the server into this folder, readable by administrators only
$privDir = Join-Path $InstallFolder 'private'
New-Item -ItemType Directory -Force -Path $privDir | Out-Null
& icacls $privDir /inheritance:r /grant:r 'BUILTIN\Administrators:(OI)(CI)F' 'NT AUTHORITY\SYSTEM:(OI)(CI)F' /Q | Out-Null
$keep = @{}
if (Test-Path $envFile) { Get-Content $envFile | Where-Object { $_ -match '^\s*([A-Z0-9_]+)\s*=(.*)$' } | ForEach-Object { $k = $Matches[1]; $v = $Matches[2].Trim(); if ($v -match '^"(.*)"$' -or $v -match "^'(.*)'$") { $v = $Matches[1] }; $keep[$k] = $v } }
$set = [ordered]@{
  EQMS_DB = 'mssql'; MSSQL_SERVER = 'localhost'; MSSQL_PORT = "$SqlPort"; MSSQL_DATABASE = 'eqms'; MSSQL_USER = 'eqms_app'; MSSQL_PASSWORD = $appPwd
  MSSQL_ENCRYPT = 'true'; MSSQL_TRUST_CERT = 'true'; PORT = "$AppPort"
  EQMS_SECRET = $(if ($keep['EQMS_SECRET']) { $keep['EQMS_SECRET'] } else { New-RandomSecret -Bytes 32 })
  EQMS_SESSION_MINUTES = $(if ($keep['EQMS_SESSION_MINUTES']) { $keep['EQMS_SESSION_MINUTES'] } else { '480' })
  EQMS_IDLE_MINUTES = $(if ($keep['EQMS_IDLE_MINUTES']) { $keep['EQMS_IDLE_MINUTES'] } else { '15' })
  EQMS_PRIVATE_DIR = $privDir
}
$lines = @('# eQMS server settings, written by Setup-eQMS.ps1. Readable by administrators only. Optional settings (email, AI, LibreOffice) are described in .env.example.')
# values are quoted: in a .env file an unquoted # starts a comment
foreach ($k in $set.Keys) { $lines += ('{0}="{1}"' -f $k, $set[$k]) }
foreach ($k in $keep.Keys) { if (-not $set.Contains($k)) { $lines += ('{0}="{1}"' -f $k, $keep[$k]) } }
Set-Content -Path $envFile -Value $lines -Encoding ASCII
& icacls $envFile /inheritance:r /grant:r 'BUILTIN\Administrators:F' 'NT AUTHORITY\SYSTEM:F' /Q | Out-Null
$srvLog = Join-Path $LogFolder 'server.log'
$act = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ("/c `"`"{0}`" --env-file=.env src\server.js >> `"{1}`" 2>&1`"" -f $nodeExe, $srvLog) -WorkingDirectory $InstallFolder
$set1 = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
$sys = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\SYSTEM' -LogonType ServiceAccount -RunLevel Highest
Stop-ScheduledTask -TaskName 'eQMS server' -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName 'eQMS server' -Description ('eQMS server (http://localhost:{0}) on SQL Server Express' -f $AppPort) -Action $act -Trigger (New-ScheduledTaskTrigger -AtStartup) -Settings $set1 -Principal $sys -Force | Out-Null
Start-ScheduledTask -TaskName 'eQMS server'
if ($AllowNetwork) {
  if (-not (Get-NetFirewallRule -DisplayName 'eQMS server' -ErrorAction SilentlyContinue)) { New-NetFirewallRule -DisplayName 'eQMS server' -Direction Inbound -Protocol TCP -LocalPort $AppPort -Action Allow -Profile Domain, Private | Out-Null }
  Write-Host "Firewall opened for port $AppPort (domain and private networks)."
}
$up = $false
for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 2; try { $h = Invoke-RestMethod -Uri "http://localhost:$AppPort/api/health" -TimeoutSec 5; if ($h.ok) { $up = $true; break } } catch { } }
if ($up) { Write-Host ("eQMS server running on http://localhost:{0} with {1}." -f $AppPort, $h.store) -ForegroundColor Green } else { Write-Warning "The eQMS server did not answer yet. See $srvLog" }

# ---------------------------------------------------------------- 5. backups
Step '5. Backups'
$encrypt = -not $NoEncryption -and [bool]$CloudFolder
$newKey = $false
if ($encrypt -and -not (Test-Path $KeyFile)) { New-EqmsKeyFile -Path $KeyFile; $newKey = $true }
$cfg = [ordered]@{ SqlServer = $SqlServer; Sqlcmd = (Find-Sqlcmd); DatabaseInGoogleDrive = $dbInDrive; Instance = $Instance; DataFolder = $DataFolder; BackupFolder = $BackupFolder; LogFolder = $LogFolder; CloudFolder = $CloudFolder; EncryptCloud = $encrypt; KeyFile = $KeyFile; LocalKeepDays = $LocalKeepDays; CloudKeepDays = $CloudKeepDays; AppPort = $AppPort; InstallFolder = $InstallFolder; SetUpOn = (Get-Date -Format s); SetUpBy = $me }
Save-EqmsConfig ([pscustomobject]$cfg)
$ps = (Get-Command powershell.exe).Source
$sd = Join-Path $KitHome 'scripts'
$bset = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 4) -MultipleInstances IgnoreNew
$aFull = New-ScheduledTaskAction -Execute $ps -Argument ("-NoProfile -ExecutionPolicy Bypass -File `"{0}`" -Type Full" -f (Join-Path $sd 'Backup-eQMS.ps1'))
Register-ScheduledTask -TaskName 'eQMS full backup' -Description 'Daily full backup of the eqms database, verified, to the local backup folder' -Action $aFull -Trigger (New-ScheduledTaskTrigger -Daily -At $FullBackupTime) -Settings $bset -Principal $sys -Force | Out-Null
$aLog = New-ScheduledTaskAction -Execute $ps -Argument ("-NoProfile -ExecutionPolicy Bypass -File `"{0}`" -Type Log" -f (Join-Path $sd 'Backup-eQMS.ps1'))
$tLog = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes($LogBackupMinutes) -RepetitionInterval (New-TimeSpan -Minutes $LogBackupMinutes)
Register-ScheduledTask -TaskName 'eQMS log backup' -Description "Transaction log backup of eqms every $LogBackupMinutes minutes" -Action $aLog -Trigger $tLog -Settings $bset -Principal $sys -Force | Out-Null
if ($CloudFolder) {
  $aCopy = New-ScheduledTaskAction -Execute $ps -Argument ("-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"{0}`"" -f (Join-Path $sd 'Copy-eQMSBackups.ps1'))
  $tCopy = @((New-ScheduledTaskTrigger -AtLogOn -User $me), (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Minutes $LogBackupMinutes)))
  $usr = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName 'eQMS copy backups to Google Drive' -Description 'Copies verified eQMS backups to Google Drive (runs in your Windows session, where Google Drive is signed in)' -Action $aCopy -Trigger $tCopy -Settings $bset -Principal $usr -Force | Out-Null
}
Write-Host 'Taking the first full backup (as the scheduled task does)...'
Start-ScheduledTask -TaskName 'eQMS full backup'
for ($i = 0; $i -lt 90; $i++) { Start-Sleep -Seconds 2; if ((Get-ScheduledTask -TaskName 'eQMS full backup').State -ne 'Running') { break } }
$res = (Get-ScheduledTaskInfo -TaskName 'eQMS full backup').LastTaskResult
if (-not @(Get-ChildItem -LiteralPath $BackupFolder -Filter 'eqms_full_*.bak' -ErrorAction SilentlyContinue).Count) { $res = 1 }
if ($res -ne 0) { Write-Warning ("The first backup did not succeed (result {0}). See {1}" -f $res, (Join-Path $LogFolder 'backup.log')) } else { Write-Host 'First full backup verified.' -ForegroundColor Green }
if ($CloudFolder) { & $ps -NoProfile -ExecutionPolicy Bypass -File (Join-Path $sd 'Copy-eQMSBackups.ps1') }

# ---------------------------------------------------------------- 6. summary
Step '6. Summary'
$sum = @(
  "eQMS on SQL Server Express - set up $(Get-Date -Format 'dd MMM yyyy HH:mm') by $me on $env:COMPUTERNAME",
  '',
  "App:                 http://localhost:$AppPort   (first sign-in: superadmin with the temporary password in $privDir\eqms-first-password.txt, then set a new password and delete the file)",
  "Live database:       $DataFolder\eqms.mdf and eqms_log.ldf  (SQL Server 2025 Express, instance $Instance, port $SqlPort, 50 GB limit)$(if ($dbInDrive) { '  IN GOOGLE DRIVE: this PC only; the Drive copy is not a backup' })",
  "Local backups:       $BackupFolder  (full daily at $FullBackupTime, log every $LogBackupMinutes minutes, kept $LocalKeepDays days)",
  "Google Drive copies: $(if ($CloudFolder) { $CloudFolder + $(if ($encrypt) { '  (encrypted, kept ' + $CloudKeepDays + ' days)' } else { '  (NOT encrypted)' }) } else { 'none' })",
  "Backup key:          $(if ($encrypt) { $KeyFile } else { 'not used' })",
  "Logs:                $LogFolder",
  "Scripts:             $KitHome\scripts  (Check-eQMS.ps1, Restore-eQMS.ps1, Backup-eQMS.ps1)",
  '',
  'Scheduled tasks: eQMS server, eQMS full backup, eQMS log backup' + $(if ($CloudFolder) { ', eQMS copy backups to Google Drive' } else { '' }),
  'Check the set-up at any time:  powershell -ExecutionPolicy Bypass -File C:\eQMS\Kit\scripts\Check-eQMS.ps1',
  'Test a restore every quarter:  powershell -ExecutionPolicy Bypass -File C:\eQMS\Kit\scripts\Restore-eQMS.ps1'
)
Set-Content -Path (Join-Path $Root 'SETUP-SUMMARY.txt') -Value $sum -Encoding UTF8
$sum | ForEach-Object { Write-Host $_ }
if ($newKey) {
  Write-Host ''
  Write-Host '*** IMPORTANT: a new backup key was made. ***' -ForegroundColor Yellow
  Write-Host "Copy $KeyFile now to a USB stick or another safe place OUTSIDE this PC and outside Google Drive" -ForegroundColor Yellow
  Write-Host '(for example a sealed envelope in the QA safe). Without this key the Google Drive backups cannot be opened.' -ForegroundColor Yellow
  Start-Process explorer.exe $KeyFolder
}
if ($up) { Start-Process "http://localhost:$AppPort" }
