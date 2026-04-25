# DevVault

AI-powered personal knowledge management system. Store documents, ask questions, manage todos and projects — all in one place.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Browser / PWA                                                  │
└───────────────────────┬─────────────────────────────────────────┘
                        │  HTTPS
          ┌─────────────▼──────────────┐
          │  Next.js 14 (App Router)   │  ← Vercel (auto-deploy on push to main)
          │  /app  (frontend routes)   │
          └─────────────┬──────────────┘
                        │  REST /api/v1/**
          ┌─────────────▼──────────────┐
          │  FastAPI (Python 3.11)     │  ← Google Cloud Run (CI/CD via GH Actions)
          │  /backend/app              │
          └──────┬──────────┬──────────┘
                 │          │
    ┌────────────▼──┐  ┌────▼──────────────┐
    │  Supabase     │  │  Gemini API        │
    │  (Postgres +  │  │  (AI responses)    │
    │   Auth)       │  └───────────────────-┘
    └───────────────┘
```

**Key services**

| Layer | Tech | Hosting |
|-------|------|---------|
| Frontend | Next.js 14, Tailwind, shadcn/ui | Vercel |
| Backend API | FastAPI, uvicorn | Google Cloud Run |
| Database | Supabase (Postgres + Auth) | Supabase cloud |
| AI | Google Gemini | Google AI |
| Container registry | Google Artifact Registry | GCP us-central1 |
| Secrets | Google Secret Manager | GCP |
| Infra-as-code | Terraform | local / GCS state |

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | >= 18 | Next.js frontend |
| Python | >= 3.11 | FastAPI backend |
| Docker | >= 24 | Local container builds |
| Terraform | >= 1.6 | GCP infrastructure |
| gcloud CLI | latest | GCP auth & secret population |
| uv | latest | Python dependency management |

---

## Repository structure

```
.
├── app/                        # Next.js App Router pages & FastAPI source (hybrid)
│   ├── api/                    # FastAPI route handlers
│   ├── core/                   # FastAPI settings & security
│   ├── db/                     # Database session & queries
│   ├── models/                 # SQLAlchemy / Pydantic models
│   ├── schemas/                # Pydantic request/response schemas
│   ├── services/               # Business logic (AI, document processing)
│   ├── main.py                 # FastAPI application factory
│   ├── layout.tsx              # Next.js root layout
│   └── page.tsx                # Next.js home page
├── backend/
│   ├── Dockerfile              # Multi-stage image (builder + runtime, non-root)
│   └── .dockerignore
├── components/                 # Shared React components
├── infra/
│   ├── main.tf                 # All GCP resources
│   ├── variables.tf
│   └── terraform.tfvars.example
├── .github/
│   └── workflows/
│       └── deploy-api.yml      # CI/CD: build → push → Cloud Run deploy
├── requirements.txt            # Python deps for the FastAPI backend
└── README.md
```

> **Note on monorepo layout**: The FastAPI source currently lives in `app/` alongside the Next.js routes. To build the Docker image correctly, the `backend/Dockerfile` expects the FastAPI source at `backend/app/`. If you want a clean separation, move `app/main.py` and the FastAPI sub-packages (`api/`, `core/`, `db/`, `models/`, `schemas/`, `services/`) into `backend/app/`, and update the GitHub Actions `context` accordingly.

---

## Environment variables

### Frontend (Next.js) — `.env.local`

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_API_URL=https://devvault-api-xxxx-uc.a.run.app
```

### Backend (FastAPI) — `.env`

```env
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_KEY=your-supabase-service-role-key
GEMINI_API_KEY=your-gemini-api-key
ENVIRONMENT=development
```

Copy `.env.example` as a starting point.

---

## Local development

### 1. Frontend

```bash
npm install
npm run dev          # http://localhost:3000
```

### 2. Backend

```bash
# Install deps (uv recommended, pip works too)
uv venv .venv
source .venv/bin/activate
uv pip install -r requirements.txt

# Run with live reload
uvicorn app.main:app --reload --port 8080
```

API docs available at `http://localhost:8080/docs`.

### 3. Backend via Docker

```bash
# Build (from repo root; adjust context if backend code is in backend/)
docker build -t devvault-api ./backend

# Run with local .env
docker run --env-file .env -p 8080:8080 devvault-api
```

---

## Deployment

### Infrastructure (one-time, or on infra changes)

```bash
cd infra

# Copy and edit the vars file
cp terraform.tfvars.example terraform.tfvars
# edit terraform.tfvars: set your GCP project_id

# Authenticate with GCP
gcloud auth application-default login

# Init & apply
terraform init
terraform plan
terraform apply
```

After the first `apply`, populate the secret versions (Terraform creates the secret resources but not the values — secret values must not live in Terraform state):

```bash
echo -n "https://xxxx.supabase.co"          | gcloud secrets versions add SUPABASE_URL    --data-file=-
echo -n "your-supabase-service-role-key"     | gcloud secrets versions add SUPABASE_KEY    --data-file=-
echo -n "your-gemini-api-key"                | gcloud secrets versions add GEMINI_API_KEY  --data-file=-
```

### Backend — GitHub Actions (automatic on push to `main`)

The workflow `.github/workflows/deploy-api.yml` runs automatically when you push to `main` and any file under `backend/**` changes.

**Required GitHub repository secrets** (Settings → Secrets and variables → Actions):

| Secret | Description |
|--------|-------------|
| `GCP_SA_KEY` | Base64-encoded JSON service-account key with `roles/run.developer`, `roles/artifactregistry.writer`, `roles/iam.serviceAccountUser` |
| `GCP_PROJECT_ID` | Your GCP project ID |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_KEY` | Supabase service-role key |
| `GEMINI_API_KEY` | Google Gemini API key |

**Generating the service account key**:

```bash
# Create the SA (or reuse the one Terraform created)
gcloud iam service-accounts create github-actions-sa \
  --display-name "GitHub Actions Deploy SA"

# Grant required roles
PROJECT_ID=$(gcloud config get-value project)
SA_EMAIL="github-actions-sa@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud projects add-iam-policy-binding $PROJECT_ID --member="serviceAccount:${SA_EMAIL}" --role="roles/run.developer"
gcloud projects add-iam-policy-binding $PROJECT_ID --member="serviceAccount:${SA_EMAIL}" --role="roles/artifactregistry.writer"
gcloud projects add-iam-policy-binding $PROJECT_ID --member="serviceAccount:${SA_EMAIL}" --role="roles/iam.serviceAccountUser"

# Download key and base64-encode it for the secret
gcloud iam service-accounts keys create key.json --iam-account=$SA_EMAIL
base64 -w 0 key.json   # paste this value into GCP_SA_KEY GitHub secret
rm key.json            # delete the key file immediately
```

### Frontend — Vercel (automatic)

The frontend is deployed via Vercel's GitHub integration. Every push to `main` triggers a Vercel production deployment automatically. No workflow file needed.

Set the following environment variables in your Vercel project settings:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_API_URL` ← set this to the Cloud Run URL from `terraform output cloud_run_url`

---

## CI/CD flow (end to end)

```
git push origin main
        │
        ├─► Vercel detects changes → builds Next.js → deploys frontend
        │
        └─► GitHub Actions (backend/** changed)
                │
                ├─ Checkout code
                ├─ Authenticate to GCP (service account key)
                ├─ docker buildx build ./backend
                ├─ Push to Artifact Registry (:latest + :<sha>)
                └─ Deploy new revision to Cloud Run (zero-downtime rollout)
```

---

## Useful commands

```bash
# Check Cloud Run logs
gcloud run services logs read devvault-api --region us-central1 --limit 100

# List Cloud Run revisions
gcloud run revisions list --service devvault-api --region us-central1

# Roll back to previous revision
gcloud run services update-traffic devvault-api \
  --region us-central1 \
  --to-revisions PREV_REVISION=100

# Terraform destroy (careful in production)
cd infra && terraform destroy
```

---

## Health check

The API exposes a health endpoint:

```
GET /health
→ {"status": "ok", "environment": "production"}
```

Cloud Run uses this for readiness probing during rolling deployments.
