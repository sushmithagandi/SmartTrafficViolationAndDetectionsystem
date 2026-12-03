# Smart Traffic Violation Detection and Monitoring System

**Using Deep Learning, Computer Vision and Multi-Frame Intelligent Verification**

An advanced B.Tech Computer Science (AIML) major project that detects vehicles, tracks
them, recognises Indian number plates, identifies potential traffic violations, verifies
them across multiple frames, captures evidence and routes everything to a human review
dashboard.

> **Current status: Phase 1 complete — foundation only.**
> No AI detector is wired yet, and the dashboard intentionally contains no fake violation
> records. Computer vision begins in Phase 2. See [docs/PROJECT_STATE.md](docs/PROJECT_STATE.md).

---

## 1. What Phase 1 delivers

| Area | Implemented |
|---|---|
| Project structure | Backend, frontend, AI, training, datasets, docs, scripts |
| Backend | FastAPI app, settings, logging, CORS, Swagger docs |
| Database | MySQL `smart_traffic_db`, 7 relational tables, FKs and indexes |
| ORM | SQLAlchemy 2.0 models and session management |
| Authentication | bcrypt password hashing, JWT access tokens, role checks |
| API | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/health` |
| Frontend | React 19 + Vite 8 + Tailwind CSS 4, login, protected routes, responsive shell |
| Theme | Dark/light theme with persistence |
| Integration | React → Vite proxy → FastAPI → MySQL verified end-to-end |
| Tests | 11 passing backend tests (auth, roles, schema, health) |
| Local tooling | One-command start/stop/status PowerShell scripts |

---

## 2. Technology stack

| Layer | Technology |
|---|---|
| AI/CV (Phase 2+) | Python 3.11, YOLO11 (Ultralytics), OpenCV, ByteTrack, PaddleOCR/EasyOCR, PyTorch |
| Backend | FastAPI, SQLAlchemy 2.0, Pydantic v2, JWT, Uvicorn |
| Frontend | React 19, Vite 8, JavaScript, Tailwind CSS 4, Axios, React Router 7, Recharts, Lucide |
| Database | MySQL 8.4 |
| Tooling | Git, VS Code, Postman, Google Colab (optional GPU training) |

> **Python note:** the project targets **Python 3.11** because the computer-vision stack
> is best supported there. The included `uv` workflow installs 3.11 automatically even if
> another Python version is the system default.

---

## 3. Repository layout

```
smart-traffic-system/
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI entry point
│   │   ├── config.py             # typed environment settings
│   │   ├── database.py           # SQLAlchemy engine/session
│   │   ├── models/               # 7 ORM models
│   │   ├── schemas/              # Pydantic schemas
│   │   ├── routes/               # health + auth (more in later phases)
│   │   ├── core/                 # security + dependencies
│   │   └── utils/                # shared helpers (later phases)
│   ├── ai/                       # CV modules (Phase 2+)
│   ├── training/                 # training scripts (Phase 3)
│   ├── datasets/                 # local datasets only (gitignored)
│   ├── weights/                  # model weights (gitignored)
│   ├── uploads/                  # uploaded videos (gitignored)
│   ├── evidence/                 # evidence files (gitignored)
│   ├── tests/                    # pytest suite
│   ├── init_db.py                # create tables
│   ├── create_admin.py           # create an admin from CLI
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/           # shared UI
│   │   ├── context/              # auth context
│   │   ├── hooks/                # backend health hook
│   │   ├── layouts/              # dashboard shell
│   │   ├── pages/                # login, dashboard, module placeholders
│   │   ├── services/             # Axios client
│   │   └── App.jsx
│   ├── package.json
│   └── vite.config.js
├── docs/                         # architecture, schema, API, state, reports
├── scripts/                      # start/stop/status PowerShell helpers
├── tools/                        # portable MySQL + local dev helpers (gitignored data)
├── .gitignore
└── README.md
```

---

## 4. Prerequisites

- Windows 10/11 (commands below are PowerShell) or adapt for Linux/macOS
- Python 3.11 recommended (`uv` can install it)
- Node.js 20.19+ / 22.12+ (tested with Node 24)
- MySQL 8.x **or** the included portable local MySQL workflow
- 4 GB+ RAM; 8 GB recommended
- Optional NVIDIA GPU for training; CPU is enough for Phase 1

This machine was verified with Python 3.14 as the system interpreter, Node 24, 8 GB RAM,
and an NVIDIA 940MX. The backend runs in an isolated Python 3.11 virtual environment.

---

## 5. Quick start (this machine, PowerShell)

```powershell
cd C:\smart-traffic-system

# Start MySQL + FastAPI + Vite in the background
powershell -ExecutionPolicy Bypass -File .\scripts\start_all.ps1

# Check everything
powershell -ExecutionPolicy Bypass -File .\scripts\status.ps1
```

Open:

- **Dashboard:** http://127.0.0.1:5173
- **API docs:** http://127.0.0.1:8000/docs
- **Health:** http://127.0.0.1:8000/api/health

On first use, click **“Create the first administrator”** on the login page. The first
registered account automatically becomes an **admin**. On this development machine a local
admin was also created through the real API; credentials are stored in the gitignored
`tools/dev-admin-credentials.txt`.

Stop everything:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\stop_all.ps1
```

---

## 6. Manual setup (new machine)

### 6.1 Database

Create `smart_traffic_db` and an application user in MySQL:

```sql
CREATE DATABASE smart_traffic_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

CREATE USER 'traffic_user'@'localhost' IDENTIFIED BY 'use-a-strong-password';
CREATE USER 'traffic_user'@'127.0.0.1' IDENTIFIED BY 'use-a-strong-password';
GRANT ALL PRIVILEGES ON smart_traffic_db.* TO 'traffic_user'@'localhost';
GRANT ALL PRIVILEGES ON smart_traffic_db.* TO 'traffic_user'@'127.0.0.1';
FLUSH PRIVILEGES;
```

Then configure the backend:

```powershell
cd backend
Copy-Item .env.example .env
# Edit .env: SECRET_KEY and DATABASE_URL
```

Generate a secret key:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

`DATABASE_URL` example:

```
mysql+pymysql://traffic_user:YOUR_PASSWORD@127.0.0.1:3306/smart_traffic_db
```

If the password contains `@`, `:`, `/` or `#`, URL-encode it first.

### 6.2 Backend

```powershell
cd C:\smart-traffic-system\backend
uv venv .venv --python 3.11
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
.venv\Scripts\python.exe init_db.py
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Expected `init_db.py` output lists: `users`, `cameras`, `vehicles`, `violations`,
`detection_logs`, `review_history`, `processing_jobs`.

### 6.3 Frontend

In a second terminal:

```powershell
cd C:\smart-traffic-system\frontend
npm install
npm run dev
```

The Vite dev server proxies `/api` to `http://127.0.0.1:8000`, so no frontend CORS
workaround is needed.

### 6.4 Create an administrator from the CLI (alternative to the UI)

```powershell
cd backend
.venv\Scripts\python.exe create_admin.py --name "Your Name" --email you@example.com
```

You will be prompted for a password (not echoed).

---

## 7. Portable MySQL (no administrator rights)

The development machine had no MySQL and no Windows admin rights, so MySQL 8.4.9 was
extracted from the official MSI into `tools/mysql/` and runs as a normal user process.
The binary/data directories are **gitignored**.

The one-time setup is automated:

```powershell
backend\.venv\Scripts\python.exe scripts\setup_local_mysql.py
```

This writes random credentials to:

- `backend/.env`
- `tools/mysql/root-credentials.txt`
- `tools/dev-admin-credentials.txt` (created separately by `tools/create_dev_admin.py`)

Never commit those files. For a normal installation with an existing MySQL server, skip
this section and use section 6.1.

---

## 8. API (Phase 1)

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/` | No | App metadata |
| GET | `/api/health` | No | API + database health |
| POST | `/api/auth/register` | Conditional | First user = admin; afterwards admin-only |
| POST | `/api/auth/login` | No | JSON email/password → JWT |
| POST | `/api/auth/token` | No | OAuth2 form login for Swagger |
| GET | `/api/auth/me` | Bearer | Current user |

Example:

```powershell
$body = @{ email = "admin@example.com"; password = "YourPassword123!" } | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/auth/login `
  -ContentType 'application/json' -Body $body
$headers = @{ Authorization = "Bearer $($login.access_token)" }
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/auth/me -Headers $headers
```

Full details: [docs/API_documentation.md](docs/API_documentation.md).

---

## 9. Tests

```powershell
cd backend
.venv\Scripts\python.exe -m pytest -q
```

Current result: **11 passed**. The suite uses an isolated in-memory SQLite database so it
does not touch development data. MySQL connectivity is verified separately by
`init_db.py`, `/api/health`, and the end-to-end login test.

Phase 1 report: [docs/phase1_testing_report.md](docs/phase1_testing_report.md).

---

## 10. Configuration reference (`backend/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `SECRET_KEY` | dev placeholder | JWT signing key — change in production |
| `DATABASE_URL` | MySQL URL | SQLAlchemy connection string |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | 60 | JWT lifetime |
| `CORS_ORIGINS` | localhost:5173 | Allowed frontend origins |
| `MAX_UPLOAD_SIZE_MB` | 200 | Video upload limit (used in Phase 2) |
| `UPLOAD_DIR` / `EVIDENCE_DIR` | `uploads` / `evidence` | Storage roots |
| `AUTO_CREATE_TABLES` | true | Dev convenience; use migrations in production |
| `DEVICE` | cpu | `cpu` or `cuda` for later AI modules |
| `DETECTION_CONFIDENCE` | 0.45 | YOLO confidence threshold (Phase 2) |

---

## 11. Common errors and fixes

| Symptom | Fix |
|---|---|
| `pip` not recognised | Use `.venv\Scripts\python.exe -m pip` or `uv pip` |
| Login page says **API Offline** | Start FastAPI; confirm port 8000 |
| `/api/health` shows `database: unavailable` | Start MySQL; check `DATABASE_URL`; run `init_db.py` |
| `Access denied for user 'traffic_user'` | Re-run `setup_local_mysql.py` or fix `.env` |
| `1045 Access denied for root` | Read the password in `tools/mysql/root-credentials.txt` |
| Port 3306/8000/5173 already in use | Run `scripts\stop_all.ps1` or change the port |
| `413`/file upload rejected (later phase) | Increase `MAX_UPLOAD_SIZE_MB` |
| CORS error in browser | Add the frontend origin to `CORS_ORIGINS` |
| `401 Could not validate credentials` | Token expired — sign in again |
| Password rejected | Must be 8–72 bytes; bcrypt limit is 72 bytes |
| `Email already registered` | Use another email or sign in |
| `Only an administrator can create additional users` | Sign in as admin or use the first-account flow |

Logs:

- Backend: `tools/logs/api.out.log`, `tools/logs/api.err.log`
- Frontend: `tools/logs/frontend.out.log`, `tools/logs/frontend.err.log`
- MySQL: `tools/mysql/logs/mysql-error.log`

---

## 12. Security and responsible use

- Passwords are hashed with bcrypt (cost 12); plaintext is never stored.
- JWT tokens are signed; role checks are dependency-enforced.
- Secrets live in `.env` / local credential files, both gitignored.
- Uploads in later phases will be type- and size-validated and stored with generated names.
- Evidence access will be role-restricted and hashed with SHA-256.
- **The system is an academic decision-support prototype.** Detections are potential
  violations, not legal proof. No fines are issued automatically. Footage must be
  consented, public, or otherwise authorised.

---

## 13. Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation, database, auth, dashboard shell | ✅ Complete |
| 2 | Video upload, YOLO11 detection, ByteTrack, live stream | ⬜ Next |
| 3 | Helmet/plate datasets, training, evaluation | ⬜ Planned |
| 4 | Helmet, triple-riding, red-light, wrong-side, stop-line engines | ⬜ Planned |
| 5 | Multi-frame verification research + comparison | ⬜ Planned |
| 6 | Indian ANPR, evidence packages, SHA-256 | ⬜ Planned |
| 7 | Full API, jobs, violations, review workflow | ⬜ Planned |
| 8 | Full analytics dashboard & evidence gallery | ⬜ Planned |
| 9 | Testing, optimization, real benchmark results | ⬜ Planned |
| 10 | Academic report, PPT, viva, demo script | ⬜ Planned |

---

## 14. Documentation

- [Project state & checklist](docs/PROJECT_STATE.md)
- [Architecture](docs/architecture.md)
- [Database schema & ER diagram](docs/database_schema.md)
- [API documentation](docs/API_documentation.md)
- [Model training plan](docs/model_training.md)
- [Phase 1 testing report](docs/phase1_testing_report.md)

---

## 15. Academic note

Results and metrics in later phases will be computed from actual runs on held-out test
videos. No accuracy, precision, recall or improvement figures are claimed until they are
measured. Dataset licences will be checked before use.
