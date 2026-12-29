<#
.SYNOPSIS
  eQMS: restores the eqms database from its backups (local folder or Google Drive), encrypted or not.
.DESCRIPTION
  -Mode Test (default): restores into a separate database, eqms_restore_test, checks its integrity and compares it with the
  live database, then removes it (keep it with -Keep). Use this for the periodic restore test; the live database is not touched.
  -Mode Replace: puts the backups back over the live database after a failure. You must type REPLACE to confirm. The eQMS
  server is stopped, the latest changes still in the live log are saved first (tail-log backup) when the database can be read
  and restored last, so nothing is lost (unless -StopAt asks for an earlier moment), and the server is started again afterwards.
  The latest full backup is used with every log backup after it, in order. -StopAt restores to an earlier moment.
.EXAMPLE
  .\Restore-eQMS.ps1                                  # test restore from Google Drive
  .\Restore-eQMS.ps1 -From C:\eQMS\Backup -Mode Replace
  .\Restore-eQMS.ps1 -Mode Replace -StopAt '2026-12-28 14:30'
#>
param(
  [string]$From,
  [ValidateSet('Test', 'Replace')][string]$Mode = 'Test',
  [datetime]$StopAt,
  [switch]$Keep,
  [string]$KeyFile,
  [switch]$Yes
)
. "$PSScriptRoot\eQMS.Common.ps1"
$cfg = Get-EqmsConfig
$log = Join-Path $cfg.LogFolder 'restore.log'
if (-not $From) { $From = if ($cfg.CloudFolder -and (Test-Path -LiteralPath $cfg.CloudFolder)) { $cfg.CloudFolder } else { $cfg.BackupFolder } }
if (-not $KeyFile) { $KeyFile = $cfg.KeyFile }
Write-EqmsLog ("Restore ({0}) from {1}" -f $Mode, $From) 'INFO' $log
$all = @(Get-ChildItem -LiteralPath $From -File | Where-Object { $_.Name -match '^eqms_(full|log)_(\d{8}_\d{6})\.(bak|trn)(\.aes)?$' } | ForEach-Object { [pscustomobject]@{ File = $_; Kind = $Matches[1]; Stamp = $Matches[2]; Enc = [bool]$Matches[4] } } | Sort-Object Stamp)
$limit = if ($PSBoundParameters.ContainsKey('StopAt')) { $StopAt.ToString('yyyyMMdd_HHmmss') } else { '99999999_999999' }
$full = @($all | Where-Object { $_.Kind -eq 'full' -and $_.Stamp -le $limit })
if (-not $full.Count) { Write-EqmsLog "No full backup found in $From (before the time asked)." 'ERROR' $log; exit 1 }
$full = $full[-1]
$logs = @($all | Where-Object { $_.Kind -eq 'log' -and $_.Stamp -gt $full.Stamp })
if ($PSBoundParameters.ContainsKey('StopAt')) { $after = @($logs | Where-Object { $_.Stamp -gt $limit }); $logs = @($logs | Where-Object { $_.Stamp -le $limit }) + @($after | Select-Object -First 1) }
Write-EqmsLog ("Using full backup {0} and {1} log backup(s)." -f $full.File.Name, $logs.Count) 'INFO' $log
# files SQL Server reads must be in a folder its service can read: the local backup folder
$work = Join-Path $cfg.BackupFolder ('restore_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
if (-not ($IsLinux -or $IsMacOS)) { & icacls $work /grant ('NT SERVICE\MSSQL$' + $cfg.Instance + ':(OI)(CI)R') /T /Q | Out-Null }
$prep = {
  param($item)
  $plainName = $item.File.Name -replace '\.aes$', ''
  $target = Join-Path $work $plainName
  if ($item.Enc) { Unprotect-EqmsFile -Source $item.File.FullName -Target $target -KeyFile $KeyFile } else { Copy-Item -LiteralPath $item.File.FullName -Destination $target }
  $side = $item.File.FullName + '.sha256'; $want = $null
  if (Test-Path -LiteralPath $side) { $t = Get-Content -LiteralPath $side -Raw; if ($t -match '\(backup ([0-9a-f]{64})\)') { $want = $Matches[1] } elseif (-not $item.Enc) { $want = ($t -split '\s+')[0] } }
  if ($want -and (Get-FileSha256 $target) -ne $want) { throw "$plainName does not match its recorded SHA-256; it is not used." }
  return $target
}
$db = if ($Mode -eq 'Test') { 'eqms_restore_test' } else { 'eqms' }
try {
  $files = @(& $prep $full) + @($logs | ForEach-Object { & $prep $_ })
  if (-not ($IsLinux -or $IsMacOS)) { & icacls $work /grant ('NT SERVICE\MSSQL$' + $cfg.Instance + ':(OI)(CI)R') /T /Q | Out-Null } else { & chmod -R a+rX $work }
  if ($Mode -eq 'Replace' -and ($cfg.PSObject.Properties.Name -contains 'DatabaseInGoogleDrive') -and $cfg.DatabaseInGoogleDrive) { $own = Test-EqmsOwner -Folder $cfg.DataFolder; if ($own) { throw $own } }
  if ($Mode -eq 'Replace') {
    if (-not $Yes) { $ans = Read-Host "This replaces the live eQMS database with the backup of $($full.Stamp)$(if ($logs.Count) { ' plus ' + $logs.Count + ' log backup(s)' }). Type REPLACE to go on"; if ($ans -cne 'REPLACE') { Write-EqmsLog 'Restore cancelled.' 'WARN' $log; exit 1 } }
    if (-not ($IsLinux -or $IsMacOS)) { Stop-ScheduledTask -TaskName 'eQMS server' -ErrorAction SilentlyContinue; Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'server\.js' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Seconds 2 }
    $online = (Invoke-SqlQuery -Server $cfg.SqlServer -Query "SELECT COUNT(*) FROM sys.databases WHERE name = N'eqms' AND state_desc = N'ONLINE'")[0]
    if ($online -eq '1') {
      $tail = Join-Path $cfg.BackupFolder ('eqms_tail_' + (Get-Date -Format 'yyyyMMdd_HHmmss') + '.trn')
      Invoke-SqlQuery -Server $cfg.SqlServer -Query ("ALTER DATABASE [eqms] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; BACKUP LOG [eqms] TO DISK = N'{0}' WITH CHECKSUM, INIT, NORECOVERY, NAME = N'eqms tail-log before restore';" -f $tail) | Out-Null
      Write-EqmsLog "Latest changes saved first (tail-log backup): $tail" 'INFO' $log
      if (-not $PSBoundParameters.ContainsKey('StopAt')) { $files += $tail; if (-not ($IsLinux -or $IsMacOS)) { & icacls $tail /grant ('NT SERVICE\MSSQL$' + $cfg.Instance + ':R') /Q | Out-Null } ; Write-EqmsLog 'The tail-log backup is restored last, so no change is lost.' 'INFO' $log }
    }
  }
  # the test copy goes to the local backup folder, never into Google Drive
  $testDir = Join-Path $cfg.BackupFolder 'restore_test_db'; if (-not (Test-Path -LiteralPath $testDir)) { New-Item -ItemType Directory -Path $testDir -Force | Out-Null }
  if ($IsLinux) { & chown mssql:mssql $testDir } elseif (-not $IsMacOS) { & icacls $testDir /grant ('NT SERVICE\MSSQL$' + $cfg.Instance + ':(OI)(CI)M') /Q | Out-Null }
  $dataFile = Join-Path $testDir ($db + '.mdf'); $logFile = Join-Path $testDir ($db + '_log.ldf')
  if ($Mode -eq 'Replace') { $dataFile = Join-Path $cfg.DataFolder 'eqms.mdf'; $logFile = Join-Path $cfg.DataFolder 'eqms_log.ldf' }
  $q = "RESTORE DATABASE [$db] FROM DISK = N'$($files[0])' WITH MOVE N'eqms_data' TO N'$dataFile', MOVE N'eqms_log' TO N'$logFile', REPLACE, CHECKSUM, NORECOVERY;"
  for ($i = 1; $i -lt $files.Count; $i++) {
    $stop = if ($PSBoundParameters.ContainsKey('StopAt') -and $i -eq $files.Count - 1) { ", STOPAT = N'" + $StopAt.ToString('yyyy-MM-ddTHH:mm:ss') + "'" } else { '' }
    $q += " RESTORE LOG [$db] FROM DISK = N'$($files[$i])' WITH CHECKSUM, NORECOVERY$stop;"
  }
  $q += " RESTORE DATABASE [$db] WITH RECOVERY; ALTER DATABASE [$db] SET MULTI_USER;"
  Invoke-SqlQuery -Server $cfg.SqlServer -Query $q | Out-Null
  Write-EqmsLog ("Database {0} restored." -f $db) 'INFO' $log
  Invoke-SqlQuery -Server $cfg.SqlServer -Database $db -Query "DBCC CHECKDB (N'$db') WITH NO_INFOMSGS;" | Out-Null
  $r = (Invoke-SqlQuery -Server $cfg.SqlServer -Database $db -Query "SELECT CONCAT((SELECT COUNT(*) FROM eqms.record_store), '|', (SELECT COUNT(*) FROM eqms.record_store_history), '|', (SELECT CONVERT(varchar(19), MAX(changed_at), 120) FROM eqms.record_store), '|', (SELECT COUNT(*) FROM sys.views WHERE schema_id = SCHEMA_ID(N'eqms')))")[0].Split('|')
  Write-EqmsLog ("Integrity check passed. {0}: {1} records, {2} earlier versions, last change {3} UTC, {4} views." -f $db, $r[0], $r[1], $r[2], $r[3]) 'INFO' $log
  if ($Mode -eq 'Test') {
    $live = (Invoke-SqlQuery -Server $cfg.SqlServer -Database 'eqms' -Query "SELECT COUNT(*) FROM eqms.record_store")[0]
    Write-EqmsLog ("Live database now: {0} records (changes after the last backup are not in the test copy)." -f $live) 'INFO' $log
    if (-not $Keep) { Invoke-SqlQuery -Server $cfg.SqlServer -Query "ALTER DATABASE [eqms_restore_test] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [eqms_restore_test];" | Out-Null; Write-EqmsLog 'Test copy removed.' 'INFO' $log }
  }
  $csv = Join-Path $cfg.BackupFolder 'restore_log.csv'
  if (-not (Test-Path -LiteralPath $csv)) { Set-Content -LiteralPath $csv -Value 'finished,mode,full_backup,log_backups,records,result' -Encoding UTF8 }
  Add-Content -LiteralPath $csv -Value ('{0},{1},{2},{3},{4},passed' -f (Get-Date -Format s), $Mode, $full.File.Name, $logs.Count, $r[0]) -Encoding UTF8
} catch {
  Write-EqmsLog ("Restore FAILED: {0}" -f $_.Exception.Message) 'ERROR' $log
  if ($Mode -eq 'Replace') { Write-EqmsLog 'The live database may be in RESTORING state. Run the restore again with another backup, or ask the administrator.' 'ERROR' $log }
  exit 1
} finally {
  Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
  if ($Mode -eq 'Replace' -and -not ($IsLinux -or $IsMacOS)) { Start-ScheduledTask -TaskName 'eQMS server' -ErrorAction SilentlyContinue }
}
exit 0
