# Medical Bill Analyzer

## Why you got `Failed to fetch`
This error happens when frontend cannot reach backend API. In this project the upload flow needs:
- frontend running on `http://localhost:5173`
- backend running on `http://localhost:8000`

If backend is down, wrong port, blocked by browser mixed-content/CORS, or API URL is wrong, browser throws `TypeError: Failed to fetch`.

## Fix included
- Frontend now calls API via `VITE_API_BASE_URL` (default `/api`).
- Vite dev server proxies `/api/*` to `http://localhost:8000/*`.
- When fetch fails, UI now shows a clear backend connection hint.


## Frontend-only quick start (no local backend needed)
```bash
npm install
npm run dev -- --host
```
By default, the app now tries the hosted backend first (`https://billscan-api.onrender.com`) so you can test upload from frontend directly.

## Run locally
### 1) Start backend
```bash
cd backend
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 2) Start frontend
```bash
npm install
npm run dev -- --host
```

### 3) Optional custom API URL
Create `.env.local` in repo root:
```bash
VITE_API_BASE_URL=http://localhost:8000
```

## Quick checks
```bash
npm run lint
npm run typecheck
npm run build
python3 backend/test_pipeline_local.py
```


## Production note

- In GitHub Codespaces forwarded URLs, frontend may run on `...-5173.app.github.dev` and backend on `...-8000.app.github.dev`; the app now auto-tries that backend URL.
If frontend is hosted on `*.github.dev` or any remote URL, do not point API to `http://localhost:8000` because browser localhost is your own machine. Set `VITE_API_BASE_URL` to a public backend URL (example: `https://billscan-api.onrender.com`).
