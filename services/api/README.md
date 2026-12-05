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

3. `0003_photo_storage.sql` adds the photo columns on artworks and the landscape print sizes (3:2 and 5:4). It also makes two Supabase photo stores; since 2026-12-05 the photos live in Cloudinary instead (see below), so those two stores stay empty and unused.
4. `0004_category_published.sql` adds the Published switch to categories. Until it is run the server treats every category as published, and the switch in the Atelier cannot save.
5. `0005_example_pictures.sql` adds `artworks.kind` (`print` or `example`). Until it is run every picture counts as a print and Mark as example cannot save; the server checks whether the column exists, so deploying and running it can happen in either order.
6. `0006_ai_naming.sql` adds `artworks.title_by` (who last named an artwork: upload, ai or staff), a short unique code per artwork (`UN-000412`, for staff only, never shown to customers) and the `app_settings` table that holds the Atelier-editable AI settings. Until it is run naming still works, but settings cannot be saved and every title counts as an upload name.

Public endpoints (no sign-in needed to browse): `GET /v1/examples` and `GET /v1/examples/{id}` (mock-up pictures for the app's "In a room" collection: id, title, imageUrl, ratio; no price, nothing to buy), `GET /v1/categories`, `GET /v1/artworks?category=&limit=&offset=`, `GET /v1/artworks/search?q=`, `GET /v1/artworks/{id}`, `GET /v1/artworks/{id}/similar`, `POST /v1/quote`. All prices come from `app/pricing.py`; the phone never works one out.


## Photo storage (Cloudinary, shared account)

Photos cost the most to store, so they go to the Cloudinary account shared with the other projects, never into this repo or the database. Everything of ours sits under one root folder, with one subfolder per kind of thing we save:

```
Uncollos/
  artworks/<id>    the 1600 px copy the app shows (public, served from Cloudinary's CDN; its address is saved on the row as image_url)
  originals/<id>   the untouched original for printing (type "private": it has no public address; the id is saved as original_path)
```

More subfolders (creators, orders, ...) are added the same way when those features exist. Because the account is shared, the server only ever creates files inside `Uncollos/` and only removes files inside `Uncollos/` (a test proves it refuses anything else). Requests are signed with the secret, which is never sent and never appears in a page or in the app. Rows written before this change (if any) keep the Supabase address they were saved with and still show. `app/cloudinary_store.py` is modelled on Vulttra's.

## The Atelier page (upload product photos)

Open `<your Railway address>/atelier`. It is a plain web page served by this same service: staff sign in with their Supabase email and password, then upload photos, add categories, edit titles and tags, and show or hide a piece in the app.

To switch it on:

1. Run `migrations/0003_photo_storage.sql` and `migrations/0004_category_published.sql` in Supabase.
   Then give the service the Cloudinary settings (the account shared with the other projects): in Railway Variables add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` (Cloudinary dashboard > Settings > API Keys; the same three Vulttra already uses). Optional: `CLOUDINARY_ROOT_FOLDER` (default `Uncollos`). Without them the page works but an upload says photo storage is not set up.
2. In Supabase, **Authentication > Users > Add user > Create new user**, with your email and a password, and tick **Auto Confirm User**. Do not use "Send invitation": an invited person has no password and an unconfirmed email, so the Atelier will not let them in. (If the email was already invited, delete that user first.)
3. In Railway Variables add `STAFF_EMAILS` = that same email (several allowed, comma-separated). Redeploy.

Everyone else, including a signed-in buyer, gets "Not found" from every `/v1/atelier` address. A staff email only counts if Supabase has confirmed it.

The page has a floating glass bar near the bottom with four sections and More (Orders, Creators and Prices and sizes sit greyed under More, marked Soon):

- **Overview:** counts of pictures, live, drafts and categories, and the latest uploads.
- **Upload:** pictures or whole folders. **Each folder becomes a category.** Choose or drop a folder, or a folder of folders: the folder a picture sits in names its category (a folder called `night_skies` becomes "Night Skies"), matched to an existing category without regard to capital letters and created if it is new. Pictures not in any folder go in the category chosen on the page. You see everything grouped by category (with a "New category" tag) before anything is sent, can rename or remove pictures, then upload. A picture already in the library (same name, same category) is skipped, so running the same folder twice does not duplicate it. Uploads can be stopped and the failed ones retried.
- **Library:** every picture in a grid, with search, category and live/draft filters (plus With a warning and Examples only), editing, and ticking several to show, hide, move, **Mark as example** or Mark as a print together. An **example** is a mock-up (art on a wall, in a room): the app shows it under "In a room", never on the shelves, in search, priced or bought, and it gets no print warnings. Upload has a tick "These are examples" to save a whole folder that way. Staff decide; nothing is guessed.
- **Categories:** each shelf with its counts, rename, add, a shortcut to its pictures, and a **Published** switch. Unpublished means the category and all its pictures are out of the app (shelves, All, search, a direct link, quotes) until it is published again; nothing is deleted. A category made by a new folder has its own Publish switch in the upload review (on to start), so a folder can be uploaded now and published later. The server does the hiding (`app/catalogue.py`); the app never sees an unpublished picture. Staff keep seeing everything in the Atelier. The server remembers categories for a minute, but a switch clears that at once on the same server.

What an upload does: checks the file is really a JPEG, PNG or WebP and at most 15 MB (these, and a file that is not a readable picture, are the only reasons a picture is refused), turns it the right way up, finds the print shape it matches (1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, within 4%), makes a 1600 px JPEG for the app and keeps the untouched original, both in Cloudinary, and saves the row as a draft or live. **Every picture is kept, whatever its shape or size.** A shape with no print size (such as 2794 x 4000), or a picture too small to print sharply at any size, is saved with a warning that it cannot be sold as a print; the warning is worked out by the server each time the library is read, so it stays visible later (the Overview counts them and the Library has a With a warning filter). Such a picture is hidden from the app's shelves by the existing rule (the app shows only what can be bought); mock-up pictures are to be shown in the app as examples (drawn in section 8, not built yet). One picture failing never stops the others. If anything fails after the first file is saved, the files are removed again. There is no delete button on purpose: hide a piece instead (SQL for a real delete).

## Naming artworks with AI (fal.ai)

Uploads never wait for this. In the Library, tick artworks (or filter **Needs a name**, which finds titles that still look like file codes such as IMG_8841) and press **Name with AI**; after an upload the page offers the same. Each artwork is its own request (`POST /v1/atelier/artworks/{id}/ai-name`), several at a time, saved as each answer arrives, with a Stop button. The server asks fal.ai's vision endpoint (`openrouter/router/vision`, which reaches many models with one key) to look at one 640 px copy of the artwork (made by Cloudinary on the fly, passed as an address) plus its category name, and sends nothing about any customer. A title a person typed is never overwritten (`title_by = 'staff'`), tags are added to the existing ones, and the words photo, image and picture are stripped from the result. One failure never stops the others; a problem with setup (no key, no model, a refused key, an unknown model) stops the run with a plain message.

What is where: only `FAL_KEY` is a Railway Variable. The model, the naming rules, how many run at once (1 to 16, default 8) and the auto-name switch are Atelier settings stored in `app_settings` (`GET` and `PATCH /v1/atelier/ai`, `POST /v1/atelier/ai/test` names one artwork and saves nothing). `FAL_MODEL` is only the starting model until one is saved (default `google/gemini-2.5-flash`; model names are fal/OpenRouter names such as `google/gemini-2.5-flash` or `qwen/...`). They are edited on the Atelier page **More > AI naming** (key found or not, model, how many at a time, auto-name switch, the rules with Put the rules back, and a Test button that shows the answer, the seconds and the cost). Saving needs migration 0006. fal has no JSON mode for this endpoint, so the rules ask for JSON and the server reads it leniently. The test endpoint also reports what the call cost (fal charges per token).

The page holds no secrets. It carries Supabase's public address and public key (the same ones any web app shows), and the browser only lets it talk to this service and to Supabase.
