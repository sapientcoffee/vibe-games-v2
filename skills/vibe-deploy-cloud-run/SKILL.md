---
name: vibe-deploy-cloud-run
description: >-
  Packages and deploys a full-stack Vite plus FastAPI, ADK, or Node web app as
  a single Google Cloud Run service with multi-stage Docker builds, structured
  JSON logging, Cloud-safe /api/health and /api/version endpoints, Secret
  Manager hygiene, live curl smoke checks, and teardown commands.
---

# Vibe Deploy Cloud Run

Use this skill to ship a Vibe Games web application (Vite frontend + Python FastAPI/ADK or Node backend) as a single, production-clean Google Cloud Run service.

## Step 1: Prepare `.dockerignore` and Multi-Stage `Dockerfile`

Create `.dockerignore` so local secrets, virtual environments, and build artifacts never leak into container layers:

```dockerignore
.env
.env.*
!.env.example
.git
.venv
node_modules
frontend/node_modules
frontend/dist
__pycache__
*.pyc
```

### Multi-Stage `Dockerfile` (Vite Frontend + Python FastAPI/ADK Backend)

Stage 1 compiles the Vite bundle (`dist/`). Stage 2 runs the backend on `0.0.0.0:$PORT` (default `8080`) and serves static files from `static/` on the same origin.

```dockerfile
# Stage 1: Build Vite frontend
FROM node:22-slim AS web-builder
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Serve Python FastAPI / ADK backend + static SPA bundle
FROM python:3.12-slim AS runtime
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

COPY backend/pyproject.toml backend/requirements.txt* ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./
COPY --from=web-builder /web/dist ./static

EXPOSE 8080
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080} --proxy-headers"]
```

*(For a Node/Express backend, replace Stage 2 with `node:22-slim`, copy compiled backend output + `dist/`, and listen on `0.0.0.0` and `Number(process.env.PORT ?? 8080)`.)*

## Step 2: Mandatory Endpoints and Structured JSON Logging

### 1. Cloud-Safe Health and Version Routes

> **Critical Cloud Run rule:** NEVER expose `/healthz`, `/readyz`, `/livez`, or any path ending in `z`. Google Front End (GFE) intercepts `*z` paths on Cloud Run before they reach your container. Always use `/api/health` and `/api/version`.

```python
import json
import os
import sys
from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

APP_VERSION = os.getenv("APP_VERSION", "dev")
APP_MODE = os.getenv("APP_MODE", "live")
MODEL_ID = os.getenv("MODEL_ID", "unset")

def log_json(severity: str, message: str, **fields: object) -> None:
    record = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "severity": severity.upper(),
        "message": message,
        **fields,
    }
    print(json.dumps(record, default=str), file=sys.stdout, flush=True)

app = FastAPI()

@app.get("/api/health")
def api_health() -> dict[str, str]:
    return {"status": "ok", "mode": APP_MODE}

@app.get("/api/version")
def api_version() -> dict[str, str]:
    return {"version": APP_VERSION, "model": MODEL_ID, "mode": APP_MODE}

# Mount built Vite bundle last so /api/* routes take precedence.
if os.path.isdir("static"):
    app.mount("/", StaticFiles(directory="static", html=True), name="static")
```

### 2. Single-Line JSON Logs to `stdout`
- Write one JSON object per line to `stdout` using Cloud Logging's `severity` field (`DEBUG`, `INFO`, `WARNING`, `ERROR`).
- Never log raw API keys, bearer tokens, or ephemeral auth tokens.

## Step 3: Environment Variable and Secret Manager Hygiene

- Never bake `.env`, service account JSON keys, or `GEMINI_API_KEY` into the Docker image or commit them to git.
- Pass non-secret configuration via `--set-env-vars` (including `GOOGLE_CLOUD_LOCATION=global`, `MODEL_ID`, `APP_MODE=live`, and `APP_VERSION`).
- Mount secrets via `--set-secrets` from Google Cloud Secret Manager (for example `GEMINI_API_KEY=gemini-api-key:latest`), or use Vertex AI via the Cloud Run service account IAM role (`roles/aiplatform.user`) with `GOOGLE_GENAI_USE_VERTEXAI=TRUE`.

## Step 4: Deploy to Cloud Run

Set explicit target variables and deploy from source:

```bash
export PROJECT_ID="<your-gcp-project-id>"
export REGION="us-central1"
export SERVICE_NAME="<your-service-name>"
export MODEL_ID="gemini-4-neon"
export FAST_MODEL_ID="gemini-4-hydrogen"
export THINKING_LEVEL="medium"
export APP_VERSION="$(git rev-parse --short HEAD 2>/dev/null || echo '0.1.0')"

gcloud run deploy "${SERVICE_NAME}" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --source . \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "GOOGLE_CLOUD_LOCATION=global,MODEL_ID=${MODEL_ID},FAST_MODEL_ID=${FAST_MODEL_ID},THINKING_LEVEL=${THINKING_LEVEL},MAX_OUTPUT_TOKENS=8192,APP_MODE=live,APP_VERSION=${APP_VERSION}" \
  --set-secrets "GEMINI_API_KEY=gemini-api-key:latest"
```

*(If running via Vertex AI IAM instead of an API key, omit `--set-secrets` and add `GOOGLE_CLOUD_PROJECT=${PROJECT_ID},GOOGLE_GENAI_USE_VERTEXAI=TRUE` to `--set-env-vars`.)*

## Step 5: Post-Deploy Smoke Test and Mandatory Teardown Command

Fetch the deployed URL and verify both `/api/health` and `/api/version` return HTTP `200` JSON:

```bash
SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --format='value(status.url)')"

curl -fsS "${SERVICE_URL}/api/health" && echo ""
curl -fsS "${SERVICE_URL}/api/version" && echo ""
```

**Mandatory reporting rule:** Always print the exact teardown command immediately next to the live URL in your summary, deck notes, and handoff message:

```text
Live URL: https://<service>-<hash>-uc.a.run.app
Teardown: gcloud run services delete <service> --region <region> --quiet
```
