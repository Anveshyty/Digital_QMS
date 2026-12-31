<#
.SYNOPSIS
  eQMS health check: SQL Server service, eQMS server, database size against the 50 GB Express limit, last backups and
  Google Drive copies, and (with -Integrity) a full DBCC CHECKDB. Prints OK, WARN or FAIL per line; exit code 1 on any FAIL.
#>
param([switch]$Integrity)
. "$PSScriptRoot\eQMS.Common.ps1"
$cfg = Get-EqmsConfig
$fail = 0; $warn = 0
function Say([string]$st, [string]$msg) { $c = @{ OK = 'Green'; WARN = 'Yellow'; FAIL = 'Red' }[$st]; Write-Host ('{0,-5} {1}' -f $st, $msg) -ForegroundColor $c; if ($st -eq 'FAIL') { $script:fail++ } elseif ($st -eq 'WARN') { $script:warn++ } }
if (-not ($IsLinux -or $IsMacOS)) {
  $svc = Get-Service -Name ('MSSQL$' + $cfg.Instance) -ErrorAction SilentlyContinue
  if ($svc -and $svc.Status -eq 'Running') { Say OK "SQL Server ($($cfg.Instance)) is running" } else { Say FAIL "SQL Server ($($cfg.Instance)) is not running" }
}
try { $h = Invoke-RestMethod -Uri ("http://localhost:{0}/api/health" -f $cfg.AppPort) -TimeoutSec 10; if ($h.ok -and $h.store -eq 'mssql') { Say OK ("eQMS server answers on port {0} ({1} rows)" -f $cfg.AppPort, $h.rows) } else { Say FAIL 'eQMS server answers but not with SQL Server' } } catch { Say FAIL ("eQMS server does not answer on http://localhost:{0}" -f $cfg.AppPort) }
try {
  $r = (Invoke-SqlQuery -Server $cfg.SqlServer -Database 'eqms' -Query "SELECT CONCAT(CAST(SUM(CASE WHEN type = 0 THEN size END) * 8.0 / 1024 AS DECIMAL(12,1)), '|', (SELECT COUNT(*) FROM eqms.record_store), '|', (SELECT COUNT(*) FROM sys.views WHERE schema_id = SCHEMA_ID(N'eqms')), '|', (SELECT recovery_model_desc FROM sys.databases WHERE name = N'eqms')) FROM sys.database_files")[0].Split('|')
  $pct = [double]$r[0] / 51200 * 100
  if ($pct -ge 90) { Say FAIL ("Database is {0} MB, {1:N0}% of the 50 GB Express limit: move to SQL Server Standard now" -f $r[0], $pct) } elseif ($pct -ge 70) { Say WARN ("Database is {0} MB, {1:N0}% of the 50 GB Express limit: plan the move to SQL Server Standard" -f $r[0], $pct) } else { Say OK ("Database is {0} MB ({1:N1}% of the 50 GB Express limit), {2} records, {3} views, recovery {4}" -f $r[0], $pct, $r[1], $r[2], $r[3]) }
} catch { Say FAIL ("Database eqms cannot be read: {0}" -f $_.Exception.Message) }
if (($cfg.PSObject.Properties.Name -contains 'DatabaseInGoogleDrive') -and $cfg.DatabaseInGoogleDrive) {
  $fs = Get-FolderFileSystem $cfg.DataFolder
  if ($fs -in @('NTFS', 'ReFS')) { Say OK ("Live database in Google Drive (Mirror files, {0}): {1}" -f $fs, $cfg.DataFolder) } else { Say FAIL ("The live database folder is on a {0} drive; Google Drive must be in Mirror files mode" -f $fs) }
  $own = Test-EqmsOwner -Folder $cfg.DataFolder; if ($own) { Say FAIL $own } else { Say OK 'This PC owns the database (one PC only)' }
  $cf = @(Get-SyncConflicts $cfg.DataFolder)
  if ($cf.Count) { Say FAIL ("Google Drive made conflict copies next to the database: {0}. Do not open them; restore from the verified backups if the database misbehaves, then delete them." -f (($cf | ForEach-Object Name) -join ', ')) } else { Say OK 'No Google Drive conflict copies next to the database' }
  Say WARN 'The Google Drive copy of the live files is not a backup; restores use the verified backups'
}
$csv = Join-Path $cfg.BackupFolder 'backup_log.csv'
if (Test-Path -LiteralPath $csv) {
  $rows = @(Import-Csv -LiteralPath $csv)
  $lf = $rows | Where-Object { $_.type -eq 'Full' -and $_.result -eq 'verified' } | Select-Object -Last 1
  $ll = $rows | Where-Object { $_.type -eq 'Log' -and $_.result -eq 'verified' } | Select-Object -Last 1
  $lastFail = $rows | Select-Object -Last 1
  if ($lf) { $age = ((Get-Date) - [datetime]$lf.finished).TotalHours; if ($age -gt 26) { Say FAIL ("Last full backup is {0:N0} hours old ({1})" -f $age, $lf.file) } else { Say OK ("Last full backup {0} ({1:N1} hours ago)" -f $lf.file, $age) } } else { Say FAIL 'No verified full backup yet' }
  if ($ll) { $age = ((Get-Date) - [datetime]$ll.finished).TotalMinutes; if ($age -gt 75) { Say WARN ("Last log backup is {0:N0} minutes old" -f $age) } else { Say OK ("Last log backup {0} ({1:N0} minutes ago)" -f $ll.file, $age) } }
  if ($lastFail -and $lastFail.result -eq 'FAILED') { Say FAIL ("The last backup run failed ({0}); see {1}" -f $lastFail.finished, (Join-Path $cfg.LogFolder 'backup.log')) }
} else { Say FAIL 'No backup has run yet' }
if ($cfg.CloudFolder) {
  $cc = Join-Path $cfg.CloudFolder 'copy_log.csv'
  if (Test-Path -LiteralPath $cc) { $last = @(Import-Csv -LiteralPath $cc) | Select-Object -Last 1; if ($last) { $age = ((Get-Date) - [datetime]$last.copied).TotalHours; if ($age -gt 26) { Say WARN ("Last copy to Google Drive was {0:N0} hours ago" -f $age) } else { Say OK ("Last copy to Google Drive: {0} ({1:N1} hours ago, encrypted: {2})" -f $last.copy, $age, $last.encrypted) } } else { Say WARN 'Nothing copied to Google Drive yet' } }
  else { Say WARN ("Google Drive folder not reachable or nothing copied yet: {0}" -f $cfg.CloudFolder) }
  $pending = @(Get-ChildItem -LiteralPath $cfg.BackupFolder -File | Where-Object { $_.Name -match '^eqms_(full|log)_\d{8}_\d{6}\.(bak|trn)$' } | Where-Object { -not (Test-Path -LiteralPath (Join-Path $cfg.CloudFolder ($_.Name + $(if ($cfg.EncryptCloud) { '.aes' } else { '' }) + '.sha256'))) })
  if ($pending.Count) { Say WARN ("{0} backup(s) not yet copied to Google Drive" -f $pending.Count) }
}
if ($cfg.EncryptCloud) { if (Test-Path -LiteralPath $cfg.KeyFile) { Say OK "Backup key present ($($cfg.KeyFile)); keep its second copy outside this PC" } else { Say FAIL "Backup key missing: $($cfg.KeyFile). Encrypted backups cannot be opened without it" } }
$rl = Join-Path $cfg.BackupFolder 'restore_log.csv'
if (Test-Path -LiteralPath $rl) { $last = @(Import-Csv -LiteralPath $rl) | Select-Object -Last 1; $age = ((Get-Date) - [datetime]$last.finished).TotalDays; if ($age -gt 95) { Say WARN ("Last restore test was {0:N0} days ago: run Restore-eQMS.ps1 (quarterly)" -f $age) } else { Say OK ("Last restore test {0:N0} days ago ({1})" -f $age, $last.result) } } else { Say WARN 'No restore test recorded yet: run Restore-eQMS.ps1' }
if ($Integrity) { try { Invoke-SqlQuery -Server $cfg.SqlServer -Database 'eqms' -Query "DBCC CHECKDB (N'eqms') WITH NO_INFOMSGS;" | Out-Null; Say OK 'DBCC CHECKDB found no errors' } catch { Say FAIL ("DBCC CHECKDB reported errors: {0}" -f $_.Exception.Message) } }
Write-Host ''; Write-Host ('{0} failed, {1} warnings' -f $fail, $warn)
if ($fail) { exit 1 } else { exit 0 }
