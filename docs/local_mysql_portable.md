# Portable MySQL 8.4 Without Administrator Rights

This project was set up on a machine without MySQL and without Windows admin rights. The
official MySQL MSI was **extracted**, not installed, and `mysqld` runs as a normal user
process. This is suitable for academic development only.

> If you already have a MySQL server, ignore this document and follow
> `README.md → Manual setup → Database`.

---

## 1. Requirements

- Windows x64
- Visual C++ 2015–2022 Redistributable (usually already present; `vcruntime140.dll` and
  `vcruntime140_1.dll` in `C:\Windows\System32`)
- ~1 GB free disk for binaries + data
- Port 3306 free

---

## 2. Files used on this machine

```
tools/mysql/
├── mysql-8.4.9-winx64.msi      # downloaded installer (can be deleted after extraction)
├── PFiles64/…                  # administrative-install output
├── server -> PFiles64/…        # junction for a short path
├── my.ini                      # local configuration
├── data/                       # created by --initialize-insecure
├── logs/mysql-error.log
└── root-credentials.txt        # gitignored
```

Start/stop and setup helpers live in `scripts/`.

The entire `tools/mysql/` directory is gitignored.

---

## 3. One-time setup (reproducible)

### 3.1 Download the official MSI

```powershell
New-Item -ItemType Directory -Force -Path tools | Out-Null
curl.exe -L --fail -o tools\mysql-8.4.9-winx64.msi `
  https://cdn.mysql.com/Downloads/MySQL-8.4/mysql-8.4.9-winx64.msi
```

Verify the SHA-256 from Oracle/winget before trusting the file:

```powershell
Get-FileHash tools\mysql-8.4.9-winx64.msi -Algorithm SHA256
```

Known SHA-256 for 8.4.9 (from the winget manifest):
`7c3caede97bb4af923505a92e0b9c9fab1e5074a841b632387af7fb059afbd1e`

### 3.2 Administrative extraction (no install)

```powershell
Start-Process msiexec.exe -ArgumentList '/a','tools\mysql-8.4.9-winx64.msi','/qn','TARGETDIR=C:\smart-traffic-system\tools\mysql' -Wait
```

This writes `tools/mysql/PFiles64/MySQL/MySQL Server 8.4/` without creating a service.

### 3.3 Short path and config

```powershell
New-Item -ItemType Junction -Path tools\mysql\server `
  -Target 'tools\mysql\PFiles64\MySQL\MySQL Server 8.4'
New-Item -ItemType Directory -Force tools\mysql\logs, tools\mysql\data
```

`tools/mysql/my.ini`:

```ini
[mysqld]
basedir=C:/smart-traffic-system/tools/mysql/server
datadir=C:/smart-traffic-system/tools/mysql/data
port=3306
bind-address=127.0.0.1
mysqlx=0
character-set-server=utf8mb4
collation-server=utf8mb4_0900_ai_ci
default-time-zone=+00:00
log-error=C:/smart-traffic-system/tools/mysql/logs/mysql-error.log
pid-file=C:/smart-traffic-system/tools/mysql/mysql.pid

[client]
port=3306
host=127.0.0.1
```

### 3.4 Initialise the data directory

```powershell
tools\mysql\server\bin\mysqld.exe `
  --defaults-file=tools\mysql\my.ini `
  --initialize-insecure --console
```

This creates `root@localhost` with an empty password. It must be secured immediately.

### 3.5 Start and configure

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start_mysql.ps1
backend\.venv\Scripts\python.exe scripts\setup_local_mysql.py
```

The setup script:

- sets a random root password and saves it to `tools/mysql/root-credentials.txt`
- creates `smart_traffic_db`
- creates `traffic_user` for `localhost` and `127.0.0.1` with a random password
- grants privileges only on `smart_traffic_db`
- writes `backend/.env` with a random `SECRET_KEY` and the real `DATABASE_URL`

No password is printed to the console.

### 3.6 Create tables

```powershell
cd backend
.venv\Scripts\python.exe init_db.py
```

Expected: 7 tables.

### 3.7 Create a local admin (optional)

With the API running:

```powershell
backend\.venv\Scripts\python.exe tools\create_dev_admin.py
```

Credentials are saved to the gitignored `tools/dev-admin-credentials.txt`.

---

## 4. Daily use

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start_all.ps1
powershell -ExecutionPolicy Bypass -File scripts\stop_all.ps1
```

MySQL is stopped gracefully with `mysqladmin shutdown` (using the saved root password).

---

## 5. Security notes

- This is a **local development** instance bound to `127.0.0.1`.
- Do not expose port 3306 to a network.
- Do not commit `tools/mysql/`, `.env`, or credential files.
- The root password and application password are random.
- The application user cannot access databases other than `smart_traffic_db`.
- For production, use a proper MySQL service/container with TLS, backups and secrets
  management.

---

## 6. Troubleshooting

| Problem | Fix |
|---|---|
| `mysqld` exits immediately | Read `tools/mysql/logs/mysql-error.log` |
| Missing VCRUNTIME140.dll | Install Microsoft Visual C++ Redistributable x64 |
| Port 3306 in use | Stop the other MySQL or change `port` in `my.ini` and `.env` |
| `Access denied for root` | Use the password in `tools/mysql/root-credentials.txt` |
| Forgot root password | Stop MySQL, re-initialise a new data directory (development only) |
| `mysqladmin` not found | Confirm the junction `tools/mysql/server` exists |

---

## 7. Removing the portable instance

```powershell
powershell -ExecutionPolicy Bypass -File scripts\stop_all.ps1
Remove-Item -Recurse -Force tools\mysql
```

This deletes all local database data. Back up first if needed.
