<#
.SYNOPSIS
  eQMS on SQL Server Express: full or transaction-log backup of the eqms database to the local backup folder,
  with page checksums, a verification read, a SHA-256 file and a line in backup_log.csv.
.DESCRIPTION
  Run by the scheduled tasks "eQMS full backup" (daily) and "eQMS log backup" (every 30 minutes) that Setup-eQMS.ps1 creates.
  SQL Server Express has no SQL Agent, so Windows Task Scheduler starts the backups. A log backup is turned into a full
  backup when no full backup exists yet. Local backups older than KeepDays are removed, but never the latest full backup or the
  log backups after it. Copy-eQMSBackups.ps1 then copies them to Google Drive.
.EXAMPLE
  .\Backup-eQMS.ps1 -Type Full
#>
param(
  [ValidateSet('Full', 'Log')][string]$Type = 'Full',
  [int]$KeepDays = 0
)
. "$PSScriptRoot\eQMS.Common.ps1"
$cfg = Get-EqmsConfig
$dir = $cfg.BackupFolder; if ($KeepDays -le 0) { $KeepDays = [int]$cfg.LocalKeepDays }
$log = Join-Path $cfg.LogFolder 'backup.log'
$csv = Join-Path $dir 'backup_log.csv'
if (-not (Test-Path -LiteralPath $csv)) { Set-Content -LiteralPath $csv -Value 'finished,type,file,bytes,sha256,result' -Encoding UTF8 }
$hasFull = @(Get-ChildItem -LiteralPath $dir -Filter 'eqms_full_*.bak' -ErrorAction SilentlyContinue).Count -gt 0
if ($Type -eq 'Log' -and -not $hasFull) { $Type = 'Full'; Write-EqmsLog 'No full backup yet: taking a full backup instead of a log backup.' 'WARN' $log }
$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$file = if ($Type -eq 'Full') { Join-Path $dir "eqms_full_$stamp.bak" } else { Join-Path $dir "eqms_log_$stamp.trn" }
$sqlFile = if ($Type -eq 'Full') { Join-Path $script:SqlDir 'backup_full.sql' } else { Join-Path $script:SqlDir 'backup_log.sql' }
try {
  Invoke-SqlFile -Server $cfg.SqlServer -File $sqlFile -Vars @{ BACKUP_FILE = $file } -LogFile $log | Out-Null
  $sha = Get-FileSha256 $file; $len = (Get-Item -LiteralPath $file).Length
  Set-Content -LiteralPath ($file + '.sha256') -Value ('{0}  {1}' -f $sha, (Split-Path -Leaf $file)) -Encoding ASCII
  Add-Content -LiteralPath $csv -Value ('{0},{1},{2},{3},{4},verified' -f (Get-Date -Format s), $Type, (Split-Path -Leaf $file), $len, $sha) -Encoding UTF8
  Write-EqmsLog ("{0} backup verified: {1} ({2:N1} MB)" -f $Type, (Split-Path -Leaf $file), ($len / 1MB)) 'INFO' $log
} catch {
  Add-Content -LiteralPath $csv -Value ('{0},{1},{2},,,FAILED' -f (Get-Date -Format s), $Type, (Split-Path -Leaf $file)) -Encoding UTF8
  Write-EqmsLog ("{0} backup FAILED: {1}" -f $Type, $_.Exception.Message) 'ERROR' $log
  exit 1
}
# retention: keep the latest full backup and every log backup after it, whatever their age
$fulls = @(Get-ChildItem -LiteralPath $dir -Filter 'eqms_full_*.bak' | Sort-Object Name)
$latestFull = $fulls[-1].Name.Substring(10, 15)
$cut = (Get-Date).AddDays(-$KeepDays)
Get-ChildItem -LiteralPath $dir -File | Where-Object { $_.Name -match '^eqms_(full|log)_(\d{8}_\d{6})\.(bak|trn)$' } | ForEach-Object {
  $ts = $Matches[2]
  if ($_.LastWriteTime -lt $cut -and $ts -lt $latestFull) {
    Remove-Item -LiteralPath $_.FullName -Force; Remove-Item -LiteralPath ($_.FullName + '.sha256') -Force -ErrorAction SilentlyContinue
    Write-EqmsLog ("Removed local backup older than {0} days: {1}" -f $KeepDays, $_.Name) 'INFO' $log
  }
}
exit 0
