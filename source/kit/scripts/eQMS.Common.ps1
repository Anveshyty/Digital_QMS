# eQMS on SQL Server Express: shared functions for the setup, backup, copy, restore and check scripts.
# Works in Windows PowerShell 5.1 and PowerShell 7. Dot-source it:  . "$PSScriptRoot\eQMS.Common.ps1"
Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'

$script:KitRoot = Split-Path -Parent $PSScriptRoot
$script:SqlDir = Join-Path $script:KitRoot 'sql'
$script:ConfigFile = if ($env:EQMS_CONFIG) { $env:EQMS_CONFIG } elseif ($IsLinux) { '/var/opt/eqms/eqms-config.json' } else { 'C:\eQMS\eqms-config.json' }

function Write-EqmsLog {
  param([string]$Message, [string]$Level = 'INFO', [string]$LogFile)
  $line = '{0} [{1}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $Message
  if ($Level -eq 'ERROR') { Write-Host $line -ForegroundColor Red } elseif ($Level -eq 'WARN') { Write-Host $line -ForegroundColor Yellow } else { Write-Host $line }
  if ($LogFile) { Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8 }
}

function Get-EqmsConfig {
  if (-not (Test-Path -LiteralPath $script:ConfigFile)) { throw "eQMS configuration not found at $script:ConfigFile. Run Setup-eQMS.ps1 first." }
  return (Get-Content -LiteralPath $script:ConfigFile -Raw -Encoding UTF8 | ConvertFrom-Json)
}

function Save-EqmsConfig {
  param($Config)
  $dir = Split-Path -Parent $script:ConfigFile
  if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  $Config | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $script:ConfigFile -Encoding UTF8
}

# sqlcmd: the ODBC sqlcmd installed with SQL Server, the newer go-sqlcmd (winget Microsoft.Sqlcmd), or a path in EQMS_SQLCMD
function Find-Sqlcmd {
  if ($env:EQMS_SQLCMD -and (Test-Path -LiteralPath $env:EQMS_SQLCMD)) { return $env:EQMS_SQLCMD }
  # the path Setup-eQMS.ps1 found, so the scheduled tasks (SYSTEM) do not depend on PATH
  try { if (Test-Path -LiteralPath $script:ConfigFile) { $cf = Get-Content -LiteralPath $script:ConfigFile -Raw | ConvertFrom-Json; if (($cf.PSObject.Properties.Name -contains 'Sqlcmd') -and $cf.Sqlcmd -and (Test-Path -LiteralPath $cf.Sqlcmd)) { return $cf.Sqlcmd } } } catch { Write-Verbose 'config not readable' }
  $c = Get-Command sqlcmd -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  $roots = @("$env:ProgramFiles\Microsoft SQL Server\Client SDK\ODBC", "${env:ProgramFiles(x86)}\Microsoft SQL Server\Client SDK\ODBC", "$env:ProgramFiles\SqlCmd")
  foreach ($r in $roots) {
    if ($r -and (Test-Path -LiteralPath $r)) {
      $f = Get-ChildItem -LiteralPath $r -Recurse -Filter 'sqlcmd.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
      if ($f) { return $f.FullName }
    }
  }
  return $null
}

# Arguments that connect sqlcmd: Windows sign-in by default; EQMS_SQL_USER / EQMS_SQL_PASSWORD only for tests
function Get-SqlConnArgs {
  param([string]$Server)
  $a = @('-S', $Server, '-b', '-C')
  if ($env:EQMS_SQL_USER) { $a += @('-U', $env:EQMS_SQL_USER, '-P', $env:EQMS_SQL_PASSWORD) } else { $a += '-E' }
  return $a
}

function Invoke-SqlFile {
  param([string]$Server, [string]$File, [string]$Database = 'master', [hashtable]$Vars = @{}, [string]$LogFile)
  $sqlcmd = Find-Sqlcmd
  if (-not $sqlcmd) { throw 'sqlcmd was not found. Install it with:  winget install --id Microsoft.Sqlcmd -e' }
  $sargs = (Get-SqlConnArgs -Server $Server) + @('-d', $Database, '-i', $File)
  foreach ($k in $Vars.Keys) { $sargs += @('-v', ('{0}={1}' -f $k, $Vars[$k])) }
  # Windows PowerShell 5.1 turns text a program writes to stderr into a stopping error: let sqlcmd finish, then judge its exit code
  $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $out = & $sqlcmd @sargs 2>&1 | Out-String } finally { $ErrorActionPreference = $eap }
  if ($LASTEXITCODE -ne 0) { throw ("sqlcmd failed on {0}:`n{1}" -f (Split-Path -Leaf $File), $out.Trim()) }
  if ($LogFile) { Add-Content -LiteralPath $LogFile -Value $out.Trim() -Encoding UTF8 }
  return $out
}

function Invoke-SqlQuery {
  param([string]$Server, [string]$Query, [string]$Database = 'master')
  $sqlcmd = Find-Sqlcmd
  if (-not $sqlcmd) { throw 'sqlcmd was not found.' }
  $sargs = (Get-SqlConnArgs -Server $Server) + @('-d', $Database, '-h', '-1', '-W', '-s', '|', '-Q', ('SET NOCOUNT ON; ' + $Query))
  $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $out = & $sqlcmd @sargs 2>&1 } finally { $ErrorActionPreference = $eap }
  if ($LASTEXITCODE -ne 0) { throw ("sqlcmd query failed:`n{0}" -f (($out | Out-String).Trim())) }
  $lines = [string[]]@($out | Where-Object { $_ -and $_.ToString().Trim() -ne '' } | ForEach-Object { $_.ToString().Trim() })
  return , $lines
}

function Get-FileSha256 {
  param([string]$Path)
  $sha = [System.Security.Cryptography.SHA256]::Create(); $fs = [System.IO.File]::OpenRead($Path)
  try { return ([System.BitConverter]::ToString($sha.ComputeHash($fs)) -replace '-', '').ToLowerInvariant() } finally { $fs.Dispose(); $sha.Dispose() }
}

function New-EqmsKeyFile {
  param([string]$Path)
  if (Test-Path -LiteralPath $Path) { throw "A key file already exists at $Path. It is not replaced, because backups made with it would no longer open." }
  $b = New-Object byte[] 64; $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($b); $rng.Dispose()
  $dir = Split-Path -Parent $Path; if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  [System.IO.File]::WriteAllText($Path, [Convert]::ToBase64String($b))
}

function Read-EqmsKey {
  param([string]$Path)
  $b = [Convert]::FromBase64String(([System.IO.File]::ReadAllText($Path)).Trim())
  if ($b.Length -ne 64) { throw "The key file $Path is not an eQMS backup key (64 bytes expected)." }
  return , $b
}

# Encrypted copy: 'EQMSAES1' + 16-byte IV + AES-256-CBC ciphertext + HMAC-SHA256 (32 bytes) over everything before it
function Protect-EqmsFile {
  param([string]$Source, [string]$Target, [string]$KeyFile)
  $key = Read-EqmsKey $KeyFile; $ek = $key[0..31]; $mk = $key[32..63]
  $aes = [System.Security.Cryptography.Aes]::Create(); $aes.KeySize = 256; $aes.Mode = 'CBC'; $aes.Padding = 'PKCS7'; $aes.Key = [byte[]]$ek; $aes.GenerateIV()
  $tmp = $Target + '.part'
  $out = [System.IO.File]::Create($tmp)
  try {
    $hdr = [System.Text.Encoding]::ASCII.GetBytes('EQMSAES1'); $out.Write($hdr, 0, 8); $out.Write($aes.IV, 0, 16)
    $cs = New-Object System.Security.Cryptography.CryptoStream($out, $aes.CreateEncryptor(), [System.Security.Cryptography.CryptoStreamMode]::Write)
    $in = [System.IO.File]::OpenRead($Source)
    try { $in.CopyTo($cs, 1048576) } finally { $in.Dispose() }
    $cs.FlushFinalBlock()
  } finally { $out.Dispose(); $aes.Dispose() }
  $h = New-Object System.Security.Cryptography.HMACSHA256 (, [byte[]]$mk)
  $fs = [System.IO.File]::OpenRead($tmp); try { $mac = $h.ComputeHash($fs) } finally { $fs.Dispose(); $h.Dispose() }
  $fa = [System.IO.File]::Open($tmp, 'Append'); try { $fa.Write($mac, 0, 32) } finally { $fa.Dispose() }
  if (Test-Path -LiteralPath $Target) { Remove-Item -LiteralPath $Target -Force }
  Move-Item -LiteralPath $tmp -Destination $Target
}

function Unprotect-EqmsFile {
  param([string]$Source, [string]$Target, [string]$KeyFile)
  $key = Read-EqmsKey $KeyFile; $ek = $key[0..31]; $mk = $key[32..63]
  $len = (Get-Item -LiteralPath $Source).Length
  if ($len -lt 8 + 16 + 16 + 32) { throw "$Source is too short to be an encrypted eQMS backup." }
  $fs = [System.IO.File]::OpenRead($Source)
  try {
    $hdr = New-Object byte[] 8; [void]$fs.Read($hdr, 0, 8)
    if ([System.Text.Encoding]::ASCII.GetString($hdr) -ne 'EQMSAES1') { throw "$Source is not an encrypted eQMS backup." }
    $h = New-Object System.Security.Cryptography.HMACSHA256 (, [byte[]]$mk)
    $fs.Position = 0; $buf = New-Object byte[] 1048576; $left = $len - 32
    while ($left -gt 0) { $n = $fs.Read($buf, 0, [int][Math]::Min($buf.Length, $left)); [void]$h.TransformBlock($buf, 0, $n, $null, 0); $left -= $n }
    [void]$h.TransformFinalBlock((New-Object byte[] 0), 0, 0); $calc = $h.Hash; $h.Dispose()
    $mac = New-Object byte[] 32; $fs.Position = $len - 32; [void]$fs.Read($mac, 0, 32)
    $diff = 0; for ($i = 0; $i -lt 32; $i++) { $diff = $diff -bor ($calc[$i] -bxor $mac[$i]) }
    if ($diff -ne 0) { throw "$Source failed its integrity check (wrong key, or the file was changed or damaged)." }
    $iv = New-Object byte[] 16; $fs.Position = 8; [void]$fs.Read($iv, 0, 16)
    $aes = [System.Security.Cryptography.Aes]::Create(); $aes.KeySize = 256; $aes.Mode = 'CBC'; $aes.Padding = 'PKCS7'; $aes.Key = [byte[]]$ek; $aes.IV = $iv
    $out = [System.IO.File]::Create($Target)
    try {
      $cs = New-Object System.Security.Cryptography.CryptoStream($out, $aes.CreateDecryptor(), [System.Security.Cryptography.CryptoStreamMode]::Write)
      $fs.Position = 24; $left = $len - 32 - 24
      while ($left -gt 0) { $n = $fs.Read($buf, 0, [int][Math]::Min($buf.Length, $left)); $cs.Write($buf, 0, $n); $left -= $n }
      $cs.FlushFinalBlock()
    } finally { $out.Dispose(); $aes.Dispose() }
  } finally { $fs.Dispose() }
}

# Google Drive for desktop: G:\My Drive (stream files), %USERPROFILE%\My Drive (mirror files), or another drive letter
function Find-GoogleDrive {
  $c = @()
  foreach ($d in (Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue)) { $c += (Join-Path $d.Root 'My Drive') }
  if ($env:USERPROFILE) { $c += @((Join-Path $env:USERPROFILE 'My Drive'), (Join-Path $env:USERPROFILE 'Google Drive\My Drive'), (Join-Path $env:USERPROFILE 'Google Drive')) }
  foreach ($p in $c) { if ($p -and (Test-Path -LiteralPath $p)) { return $p } }
  return $null
}

function Test-IsAdmin {
  if ($IsLinux -or $IsMacOS) { return $true }
  $id = [Security.Principal.WindowsIdentity]::GetCurrent(); return (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function New-RandomSecret {
  param([int]$Bytes = 32, [switch]$Password)
  $b = New-Object byte[] $Bytes; $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($b); $rng.Dispose()
  # no # (comment in .env files), no quotes or semicolons; upper, lower, digit and symbol for the SQL Server password policy
  if ($Password) { return ('Eq-' + ([Convert]::ToBase64String($b) -replace '[+/=]', 'x') + '9a!') }
  return (([System.BitConverter]::ToString($b)) -replace '-', '').ToLowerInvariant()
}

# ---- live database in Google Drive (chosen by the user, 28 Dec 2026): checks and moving the files
# SQL Server needs NTFS or ReFS. Google Drive for desktop must be in "Mirror files" mode (files on the local disk under
# %USERPROFILE%\My Drive); its "Stream files" drive (G:) is a virtual drive SQL Server cannot keep a database on safely.
function Test-InGoogleDrive([string]$Path) { return ($Path -match '[\\/](My Drive|Google Drive)([\\/]|$)') }

function Get-FolderFileSystem([string]$Path) {
  if ($IsLinux -or $IsMacOS) { return 'NTFS' }
  try { $q = Split-Path -Qualifier $Path; return ([System.IO.DriveInfo]::new($q)).DriveFormat } catch { return 'unknown' }
}

# one PC per database: a second PC syncing the same files would open them too and damage them
function Test-EqmsOwner([string]$Folder, [switch]$Claim) {
  $f = Join-Path $Folder 'eqms.owner.json'
  $me = if ($env:COMPUTERNAME) { $env:COMPUTERNAME } else { [System.Net.Dns]::GetHostName() }
  if (Test-Path -LiteralPath $f) {
    $o = Get-Content -LiteralPath $f -Raw | ConvertFrom-Json
    if ($o.Computer -ne $me) { return ("This database belongs to the PC {0} (set up {1}). Two PCs must never open the same database files: they would damage them." -f $o.Computer, $o.Since) }
    return $null
  }
  if ($Claim) { [pscustomobject]@{ Computer = $me; Since = (Get-Date -Format 'dd MMM yyyy HH:mm'); Note = 'eQMS live database. Do not open, copy over, restore from Drive version history, or move these files while SQL Server runs.' } | ConvertTo-Json | Set-Content -LiteralPath $f -Encoding UTF8 }
  return $null
}

# Google Drive marks sync conflicts with copies such as "eqms (1).mdf" or "eqms_conflict ..."
function Get-SyncConflicts([string]$Folder) {
  return @(Get-ChildItem -LiteralPath $Folder -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^eqms' -and $_.Name -notmatch '^(eqms\.mdf|eqms_log\.ldf|eqms\.owner\.json|eqms_restore_test(_log)?\.(mdf|ldf))$' -and $_.Extension -match '\.(mdf|ldf|json)$' })
}

# moves the eqms data and log files to another folder: offline, new paths, copy and compare SHA-256, online, integrity check
function Move-EqmsDatabase {
  param([string]$Server, [string]$Instance, [string]$NewFolder, [string]$LogFile)
  $rows = Invoke-SqlQuery -Server $Server -Query "SELECT name + N'|' + physical_name FROM sys.master_files WHERE database_id = DB_ID(N'eqms')"
  $files = @($rows | ForEach-Object { $p = $_.Split('|'); [pscustomobject]@{ Name = $p[0]; Old = $p[1]; New = (Join-Path $NewFolder (Split-Path -Leaf $p[1])) } })
  if (-not $files.Count) { throw 'Database eqms not found.' }
  if (@($files | Where-Object { $_.Old -ne $_.New }).Count -eq 0) { return $false }
  if (-not (Test-Path -LiteralPath $NewFolder)) { New-Item -ItemType Directory -Path $NewFolder -Force | Out-Null }
  foreach ($x in $files) { if (Test-Path -LiteralPath $x.New) { throw ("{0} already exists. Move or delete it first (it may be a copy synced from another PC)." -f $x.New) } }
  Write-EqmsLog ("Moving the eqms database files to {0}" -f $NewFolder) 'INFO' $LogFile
  if (-not ($IsLinux -or $IsMacOS)) { Stop-ScheduledTask -TaskName 'eQMS server' -ErrorAction SilentlyContinue; Start-Sleep -Seconds 2 }
  Invoke-SqlQuery -Server $Server -Query "ALTER DATABASE [eqms] SET OFFLINE WITH ROLLBACK IMMEDIATE;" | Out-Null
  $moved = @()
  try {
    foreach ($x in $files) {
      Copy-Item -LiteralPath $x.Old -Destination $x.New
      if ((Get-FileSha256 $x.Old) -ne (Get-FileSha256 $x.New)) { throw ("The copy of {0} does not match the original." -f (Split-Path -Leaf $x.Old)) }
      $moved += $x
    }
    if ($IsLinux) { & chown -R mssql:mssql $NewFolder } elseif (-not $IsMacOS) { & icacls $NewFolder /grant ("NT SERVICE\MSSQL`$" + $Instance + ':(OI)(CI)M') /T /Q | Out-Null }
    foreach ($x in $files) { Invoke-SqlQuery -Server $Server -Query ("ALTER DATABASE [eqms] MODIFY FILE (NAME = N'{0}', FILENAME = N'{1}');" -f $x.Name, $x.New) | Out-Null }
    Invoke-SqlQuery -Server $Server -Query "ALTER DATABASE [eqms] SET ONLINE;" | Out-Null
    Invoke-SqlQuery -Server $Server -Database 'eqms' -Query "DBCC CHECKDB (N'eqms') WITH NO_INFOMSGS;" | Out-Null
  } catch {
    Write-EqmsLog ("Move failed, going back to the old files: {0}" -f $_.Exception.Message) 'ERROR' $LogFile
    foreach ($x in $files) { Invoke-SqlQuery -Server $Server -Query ("ALTER DATABASE [eqms] MODIFY FILE (NAME = N'{0}', FILENAME = N'{1}');" -f $x.Name, $x.Old) | Out-Null }
    Invoke-SqlQuery -Server $Server -Query "ALTER DATABASE [eqms] SET ONLINE;" | Out-Null
    foreach ($x in $moved) { Remove-Item -LiteralPath $x.New -Force -ErrorAction SilentlyContinue }
    throw
  }
  foreach ($x in $files) { Remove-Item -LiteralPath $x.Old -Force }
  Write-EqmsLog 'Database moved, online and checked (DBCC CHECKDB).' 'INFO' $LogFile
  return $true
}
