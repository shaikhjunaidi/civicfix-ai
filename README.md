# CivicFix AI

**AI-Powered Smart Community Problem Detection and Resolution Platform**

*Report. Detect. Resolve. Improve.*

CivicFix AI is a full-stack MERN + Python FastAPI platform connecting citizens, administrators, municipal authorities, field workers, and verification officers to detect, triage, dispatch, repair, and verify community infrastructure problems.

> **Scope Notice:** CivicFix AI facilitates complaint management, AI-assisted triage, and verification tracking. Physical infrastructure repairs are performed by authorised municipal authorities and maintenance crews.

---

## Architecture & Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Motion (`motion/react`), Leaflet.js + OpenStreetMap, Chart.js
- **Backend:** Node.js, Express.js REST API, `express-session` + `connect-mongo` HTTP-only cookies, `bcrypt`, `multer` (MIME + magic-byte validation), `helmet`, `express-rate-limit`, `node-cron` SLA escalation scheduler
- **Database:** MongoDB + Mongoose (15 normalized collections with indexes and 2dsphere geospatial indexing)
- **AI & ML Service:** Python FastAPI, OpenCV, PyTorch / TorchVision (`MobileNetV3-Small` when cached + OpenCV CV fallback), Scikit-learn (TF-IDF cosine similarity, DBSCAN hotspot clustering, LinearRegression trend estimation)

---

## Project Folder Structure

```text
civicfix/
├── frontend/               # React 19 + TypeScript + Vite application
│   └── src/
│       ├── api/            # Fetch client & role redirect helpers
│       ├── components/     # Navbar, CivicMap (Leaflet), StatusBadge
│       ├── context/        # AuthContext & notifications
│       └── pages/          # Landing, Auth, Report, Track, and 5 Role Dashboards
├── backend/                # Node.js + Express REST API
│   ├── config/             # MongoDB connection
│   ├── controllers/        # Auth, Complaints, Admin, Municipal, Worker, Verification, AI, Analytics
│   ├── middleware/         # RBAC auth, Multer + magic-byte validation, error handler
│   ├── models/             # 15 Mongoose schemas
│   ├── routes/             # Modular Express routers
│   ├── scripts/            # Database seed script (seed.js)
│   ├── services/           # FastAPI client (with fallbacks) & SLA escalation cron job
│   ├── uploads/            # Uploaded complaint & repair images
│   ├── app.js
│   └── server.js
├── ai-service/             # Python FastAPI AI microservice
│   ├── app/
│   │   ├── schemas.py
│   │   └── services/       # Image classifier, NLP, duplicates, priority, verifier, analytics
│   ├── main.py
│   └── requirements.txt
├── tests/
│   ├── ai/                 # Python unittest suite (FastAPI TestClient)
│   └── backend/            # Node node:test + supertest integration suite
├── .env.example
├── docker-compose.yml
└── package.json
```

---

## Prerequisites

- Node.js 20+ (tested on Node v24.22.2)
- Python 3.10+ (tested on Python 3.12.3)
- MongoDB 7+ or 8+ (tested on MongoDB Community Server v8.3.4)

---

## Installation & Local Setup

### 1. Environment Variables
Copy `.env.example` to `.env` and customize values if needed:

```bash
cp .env.example .env
```

Key variables in `.env`:
- `PORT=5000`
- `FRONTEND_URL=http://localhost:5173`
- `MONGODB_URI=mongodb://127.0.0.1:27017/civicfix_db`
- `AI_SERVICE_URL=http://127.0.0.1:8000`
- `SESSION_SECRET=<random-secret>`

### 2. Install Dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
pip install -r ai-service/requirements.txt
```

### 3. Start MongoDB & Seed Initial Data

Start MongoDB locally (example on Windows pointing to `./data/db`):

```powershell
& "C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --dbpath .\data\db --port 27017 --bind_ip 127.0.0.1
```

Seed departments, categories, escalation rules, 8 demo accounts across all 5 roles, and sample complaints:

```bash
npm run seed:db
```

**Seeded Local Demo Credentials** (Password for all: `CivicFix@2026`):
- **Citizen:** `citizen@civicfix.local`
- **Administrator:** `admin@civicfix.local`
- **Municipal Authority (Roads):** `municipal@civicfix.local`
- **Field Worker (Roads):** `worker@civicfix.local`
- **Verification Officer:** `verifier@civicfix.local`

### 4. Start All Services

**Terminal 1 — Python FastAPI AI Service (port 8000):**
```bash
uvicorn main:app --app-dir ai-service --host 127.0.0.1 --port 8000
```

> **AI Model Note:** `image_classifier.py` checks `ai-service/models_cache` for cached ImageNet `MobileNet_V3_Small` weights. When weights are not cached locally (or `CIVICFIX_DOWNLOAD_WEIGHTS=1` is not enabled), it transparently runs the OpenCV computer-vision feature classifier fallback (`is_fallback: true`) and allows citizens to adjust the suggested category.

**Terminal 2 — Express Backend (port 5000):**
```bash
npm run start:backend
```

**Terminal 3 — React Frontend Dev Server (port 5173):**
```bash
npm run dev:frontend
```

Open **http://localhost:5173** in your browser.

---

## Automated Testing

Run Python AI service tests (7 tests covering all 6 AI modules):
```bash
npm run test:ai
```

Run Express + MongoDB end-to-end API workflow tests:
```bash
npm run test:backend
```

Build and typecheck frontend:
```bash
npm run build:frontend
```

---

## REST API Reference

- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Complaints:** `POST /api/complaints`, `GET /api/complaints`, `GET /api/complaints/:id`, `PATCH /api/complaints/:id/status`, `POST /api/complaints/:id/images`, `GET /api/complaints/:id/history`, `POST /api/complaints/:id/feedback`
- **Admin:** `GET /api/admin/dashboard`, `GET /api/admin/complaints`, `POST /api/admin/complaints/:id/approve`, `POST /api/admin/complaints/:id/assign`, `POST /api/admin/complaints/:id/reject`, `POST /api/admin/complaints/:id/merge`, `PATCH /api/admin/complaints/:id/priority`, `GET/POST/PATCH /api/admin/escalations` & `/escalation-rules`, `GET/POST/PATCH /api/admin/users`, `GET/POST/PATCH /api/admin/categories`
- **Municipal:** `GET /api/municipal/dashboard`, `POST /api/municipal/complaints/:id/assign-worker`, `POST /api/municipal/complaints/:id/escalate`
- **Field Worker:** `GET /api/worker/tasks`, `PATCH /api/worker/tasks/:id/status`, `POST /api/worker/tasks/:id/completion`
- **Verification:** `GET /api/verification/pending`, `POST /api/verification/:id/approve`, `POST /api/verification/:id/reject`
- **AI:** `POST /api/ai/classify-image`, `POST /api/ai/analyse-description`, `POST /api/ai/detect-duplicates`, `POST /api/ai/recommend-priority`, `POST /api/ai/verify-repair`
- **Analytics:** `GET /api/analytics/public-overview`, `GET /api/analytics/overview`, `GET /api/analytics/categories`, `GET /api/analytics/areas`, `GET /api/analytics/departments`

---

## Deployment

Use `docker-compose.yml` for containerized deployment of MongoDB, the FastAPI AI service, and the unified Express + built React backend:

```bash
docker compose up --build -d
```

For separate cloud hosting:
1. Deploy `ai-service/` using `ai-service/Dockerfile` (e.g., Render / Fly.io / Railway) and record its internal/HTTPS URL.
2. Deploy `backend/` + built `frontend/dist` using `backend/Dockerfile` (or Node 20+ host running `npm run build:frontend && npm run start:backend`), setting `MONGODB_URI`, `AI_SERVICE_URL`, `SESSION_SECRET`, and `FRONTEND_URL`.
