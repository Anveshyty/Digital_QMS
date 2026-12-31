eQMS on SQL Server Express - installation kit (build b81, 31 December 2026)
===========================================================================

What it sets up on this Windows PC
  - SQL Server 2025 Express (free, up to 50 GB per database) with the eQMS database "eqms"
    in C:\eQMS\Data on the local disk
  - the eQMS server at http://localhost:8080, started with Windows
  - a full backup every day at 22:00 and a log backup every 30 minutes in C:\eQMS\Backup,
    each verified, and an encrypted copy of every backup in Google Drive\My Drive\eQMS Backups

Before you start
  1. Windows 10 or 11 (64-bit), an administrator account, at least 10 GB free on C:
  2. Google Drive for desktop installed and signed in (https://www.google.com/drive/download/)
  3. Internet access for the first run (SQL Server Express, sqlcmd and Node.js are installed with winget)

Install
  1. Unzip this kit, for example to C:\Users\<you>\Downloads\eQMS-SQLExpress-Kit
  2. Right-click Start > Terminal (Admin)  or  Windows PowerShell (Admin)
  3. cd "C:\Users\<you>\Downloads\eQMS-SQLExpress-Kit"
     Set-ExecutionPolicy -Scope Process Bypass -Force
     .\Setup-eQMS.ps1 -DatabaseInGoogleDrive
       live database in Google Drive\My Drive\eQMS\Database (Google Drive must be set to
       "Mirror files"; you type I ACCEPT). Without the switch it stays in C:\eQMS\Data.
     (other folders:  .\Setup-eQMS.ps1 -DataFolder D:\eQMS\Data -BackupFolder D:\eQMS\Backup)
     An existing eqms database is moved into the new folder and checked.
  4. When it finishes, copy C:\eQMS\Keys\eqms-backup.key to a USB stick kept outside the PC
     and outside Google Drive. Without it the Google Drive backups cannot be opened.
  5. Sign in at http://localhost:8080 as superadmin with the temporary password in <install folder>\private\eqms-first-password.txt (the summary shows the path), set a new password and delete the file.

Every day / every quarter
  Check:          powershell -ExecutionPolicy Bypass -File C:\eQMS\Kit\scripts\Check-eQMS.ps1
  Restore test:   powershell -ExecutionPolicy Bypass -File C:\eQMS\Kit\scripts\Restore-eQMS.ps1
  Real restore:   powershell -ExecutionPolicy Bypass -File C:\eQMS\Kit\scripts\Restore-eQMS.ps1 -Mode Replace

Live database in Google Drive: the rules
  - Google Drive for desktop in "Mirror files" mode (Settings > Preferences > My Drive). The G: drive
    of "Stream files" cannot hold a SQL Server database; the setup refuses it.
  - SQL Server keeps the files open, so Google Drive uploads them only after SQL Server stops.
    The Drive copy of the live files is NOT a backup: restores use the verified backups.
  - One PC only. A lock file (eqms.owner.json) stops a second PC; never set the kit up on another
    PC signed in to the same Google account.
  - Never open, move, copy over or restore these files from Drive version history.
  - Check-eQMS.ps1 reports Google Drive conflict copies (for example "eqms (1).mdf").

The full guide: "eQMS on SQL Server Express: installation and backup guide".
