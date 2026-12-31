<#
.SYNOPSIS
  eQMS: copies verified local backups to the Google Drive folder (encrypted with the eQMS backup key unless set up without it),
  checks each copy after writing it, and removes cloud copies older than CloudKeepDays.
.DESCRIPTION
  Runs as the signed-in Windows user (Google Drive for desktop works only in that user's session): at sign-in and every
  30 minutes. Backups made while nobody was signed in are copied at the next run. Each copy is listed in copy_log.csv.
#>
param([int]$CloudKeepDays = 0)
. "$PSScriptRoot\eQMS.Common.ps1"
$cfg = Get-EqmsConfig
if ($CloudKeepDays -le 0) { $CloudKeepDays = [int]$cfg.CloudKeepDays }
$log = Join-Path $cfg.LogFolder 'copy.log'
$cloud = $cfg.CloudFolder
if (-not $cloud) { Write-EqmsLog 'No cloud folder is set; nothing to copy.' 'WARN' $log; exit 0 }
if (-not (Test-Path -LiteralPath (Split-Path -Parent $cloud))) { Write-EqmsLog ("The Google Drive folder is not available now ({0}). Is Google Drive for desktop running and signed in? The backups stay in {1} and are copied at the next run." -f $cloud, $cfg.BackupFolder) 'WARN' $log; exit 0 }
if (-not (Test-Path -LiteralPath $cloud)) { New-Item -ItemType Directory -Path $cloud -Force | Out-Null }
$csv = Join-Path $cloud 'copy_log.csv'
if (-not (Test-Path -LiteralPath $csv)) { Set-Content -LiteralPath $csv -Value 'copied,source,copy,source_sha256,copy_sha256,encrypted,computer' -Encoding UTF8 }
$enc = [bool]$cfg.EncryptCloud
$done = 0; $failed = 0
Get-ChildItem -LiteralPath $cfg.BackupFolder -File | Where-Object { $_.Name -match '^eqms_(full|log)_\d{8}_\d{6}\.(bak|trn)$' } | Sort-Object Name | ForEach-Object {
  $src = $_.FullName; $name = $_.Name; $dst = Join-Path $cloud ($(if ($enc) { $name + '.aes' } else { $name }))
  if (Test-Path -LiteralPath ($dst + '.sha256')) { return }
  try {
    $shaFile = $src + '.sha256'
    $ssha = if (Test-Path -LiteralPath $shaFile) { ((Get-Content -LiteralPath $shaFile -Raw) -split '\s+')[0] } else { Get-FileSha256 $src }
    if ((Get-FileSha256 $src) -ne $ssha) { throw "the local backup no longer matches its SHA-256; it is not copied" }
    $tmp = Join-Path $cfg.BackupFolder ($name + '.copy.tmp')
    if ($enc) { Protect-EqmsFile -Source $src -Target $tmp -KeyFile $cfg.KeyFile } else { Copy-Item -LiteralPath $src -Destination $tmp -Force }
    $tsha = Get-FileSha256 $tmp
    Copy-Item -LiteralPath $tmp -Destination $dst -Force
    $csha = Get-FileSha256 $dst
    if ($csha -ne $tsha) { throw "the copy in Google Drive does not match what was written" }
    if ($enc) { $chk = $tmp + '.chk'; Unprotect-EqmsFile -Source $dst -Target $chk -KeyFile $cfg.KeyFile; $ok = ((Get-FileSha256 $chk) -eq $ssha); Remove-Item -LiteralPath $chk -Force; if (-not $ok) { throw "the encrypted copy does not decrypt to the backup" } }
    Remove-Item -LiteralPath $tmp -Force
    Set-Content -LiteralPath ($dst + '.sha256') -Value ('{0}  {1}  (backup {2})' -f $csha, (Split-Path -Leaf $dst), $ssha) -Encoding ASCII
    Add-Content -LiteralPath $csv -Value ('{0},{1},{2},{3},{4},{5},{6}' -f (Get-Date -Format s), $name, (Split-Path -Leaf $dst), $ssha, $csha, $enc, $env:COMPUTERNAME) -Encoding UTF8
    Write-EqmsLog ("Copied to Google Drive and checked: {0}" -f (Split-Path -Leaf $dst)) 'INFO' $log; $done++
  } catch { Write-EqmsLog ("Copy of {0} FAILED: {1}" -f $name, $_.Exception.Message) 'ERROR' $log; $failed++ }
}
# cloud retention: keep the latest full backup and the log backups after it, whatever their age
$fulls = @(Get-ChildItem -LiteralPath $cloud -File | Where-Object { $_.Name -match '^eqms_full_\d{8}_\d{6}\.bak(\.aes)?$' } | Sort-Object Name)
if ($fulls.Count) {
  $latest = $fulls[-1].Name.Substring(10, 15); $cut = (Get-Date).AddDays(-$CloudKeepDays)
  Get-ChildItem -LiteralPath $cloud -File | Where-Object { $_.Name -match '^eqms_(full|log)_(\d{8}_\d{6})\.(bak|trn)(\.aes)?$' } | ForEach-Object {
    if ($_.LastWriteTime -lt $cut -and $Matches[2] -lt $latest) { Remove-Item -LiteralPath $_.FullName -Force; Remove-Item -LiteralPath ($_.FullName + '.sha256') -Force -ErrorAction SilentlyContinue; Write-EqmsLog ("Removed Google Drive copy older than {0} days: {1}" -f $CloudKeepDays, $_.Name) 'INFO' $log }
  }
}
Write-EqmsLog ("Copy run finished: {0} copied, {1} failed." -f $done, $failed) $(if ($failed) { 'ERROR' } else { 'INFO' }) $log
if ($failed) { exit 1 } else { exit 0 }
