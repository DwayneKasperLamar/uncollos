# Uncollos API

The Uncollos server. It decides what art exists, what it costs and what has been paid for; the phone app only asks.
Python 3.12, FastAPI, pydantic, pytest, `uv`. Modelled on Vulttra's `services/api`.

What exists now (the walking skeleton, plan step 2):

| Endpoint | What it does |
|---|---|
| `GET /health` | `{"status":"ok"}`, plus `commit` (the commit Railway built) so "is the new version live?" can be answered from outside |
| `GET /v1/me` | The signed-in buyer's id and email. Proves sign-in works from the phone to Supabase. Plain 401 without a live sign-in |

Nothing else yet. The catalogue is plan step 3.

## Run it on your computer

```
cd services/api
copy .env.example .env      (then fill in the three Supabase values)
uv sync
uv run fastapi dev app/main.py        # http://localhost:8000/health
uv run pytest                          # 24 tests, no real keys needed
```

Set `ENABLE_DOCS=true` in `.env` to get the interactive page at `/docs` while developing. Keep it `false` on Railway.

## Put it on Railway (no domain needed)

Railway reads the `Dockerfile` in this folder. It gives every service its own free address that ends in `.up.railway.app` and serves it over https, so you do not need to buy a domain to start.

1. Railway deploys from a GitHub repository, so this project must be pushed to one first.
2. In Railway: New Project, Deploy from GitHub repo, pick the repo.
3. Service Settings: set **Root Directory** to `services/api`.
4. Variables, add: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`. Paste each as one line. (The service strips stray spaces and line breaks, but a wrong value still fails.) Do not set `ENABLE_DOCS`. Leave `CORS_ORIGINS` out until there is a staff website.
5. Settings, Networking: **Generate Domain**. That is your address, for example `https://uncollos-api-production.up.railway.app`.
6. Settings, Deploy: set **Healthcheck Path** to `/health`, so Railway only switches traffic to a copy that is really running.
7. Check it from outside: open `<your address>/health`. You should see `{"status":"ok","commit":"..."}`.

Railway's screens may be labelled a little differently from the names above; the five things to find are Root Directory, Variables, Generate Domain, Healthcheck Path, and the deploy log.

**If the first deploy fails with a message naming `supabase_url` or `supabase_service_key`:** that is the "refuses to start when a secret is missing" check doing its job. Add the variable and redeploy.

### What "no domain" means for the app

The phone app will call the Railway address. When you later buy a domain, point it at the same service. Keep the Railway address working too: phones that already installed an older build still use it.

The app reads the address from one setting, `EXPO_PUBLIC_API_BASE_URL`: set per build profile in `apps/mobile/eas.json` for phone builds, and in a git-ignored `apps/mobile/.env.local` for `npx expo start` (see `.env.example`). Left empty, the app shows sample data instead.

## The catalogue (store data)

The store's data lives in Supabase tables made by the SQL files in `migrations/`. Run them in order in Supabase, **SQL Editor > New query > paste > Run** (each is safe to run twice):

1. `0001_catalogue.sql` makes the tables (categories, artworks, print sizes, frame styles and colours, price rates) and locks them so only this server can read them.
2. `0002_sample_catalogue.sql` fills them with sample art and sample rates, so the app has something to show. Replace these with real values before launch.

Each has a `.down.sql` that undoes it. Real rates are changed in place, for example `update price_settings set print_per_m2 = 28000, ready_in_days = 7;`. Settings are kept for a minute by the server, so a change shows within about a minute.

Public endpoints (no sign-in needed to browse): `GET /v1/categories`, `GET /v1/artworks?category=&limit=&offset=`, `GET /v1/artworks/search?q=`, `GET /v1/artworks/{id}`, `GET /v1/artworks/{id}/similar`, `POST /v1/quote`. All prices come from `app/pricing.py`; the phone never works one out.
