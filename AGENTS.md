# Uncollos: working agreement

Uncollos is a phone app for buying framed art. Name and company are both Uncollos; the logo is the yellow "shh" face. Dwayne is the solo founder. Read `docs/architecture/2026-12-04-uncollos-build-plan.md` first, then `TODO.md`.

## How we build (same as Dwayne's other projects)

- Drawing first, approved before screen code. Drawings are one HTML page in `docs/artifacts/`, published as an artifact.
- The server decides money, stock and what art exists. The app only asks and shows. Prices are never worked out in the app.
- Colours only through `apps/mobile/src/lib/tokens.ts`. Dark and light are both first-class. Flat colour by default; the yellow of the logo is the main accent. Dwayne never made a "yellow only" rule (2026-12-11): other colours are fine where a drawing he approved shows them.
- Honest UI: anything not built is greyed out and says Soon. Placeholders are written in [brackets].
- Plain words with Dwayne. New concepts get one plain sentence the first time.
- Backend is Python (FastAPI, pydantic, pytest, uv) in `services/api`, modelled on Vulttra's `services/api`.
- Database changes are numbered SQL files in `services/api/migrations` (safe to run twice, with a `.down.sql`). The server applies new ones itself on start (`app/migrate.py`, needs `DATABASE_URL`). Never ask Dwayne to paste SQL into Supabase; add the file and push.
- JavaScript-only changes reach phones without a rebuild: from `apps/mobile` run `EXPO_PUBLIC_API_BASE_URL=https://api.uncollos.site APP_VARIANT=preview npx eas-cli update --channel preview --environment preview --message "..."` (the address must be set or the update falls back to the mock). The phone picks it up on its next launch (the second one after opening). A NATIVE change (a new native package, a plugin, app.json permissions, an Expo SDK bump) needs a new build, and `runtimeVersion` in `app.json` must be bumped by one first, so an old build never receives JS that needs native code it lacks.
- Expo changes every release: read the matching docs (https://docs.expo.dev/versions/v58.0.0/) before using an Expo API. Run `npx tsc --noEmit` and `npx expo lint` in `apps/mobile` before calling anything done.

## Where things are

- `apps/mobile`: the app (Expo SDK 58, expo-router, routes in `src/app`). `src/lib/api.ts` is the only door to the server; today it points at `src/lib/mock/server.ts`, which is deleted when the real service exists.
- `docs/artifacts`: the drawings and the browser 3D frame engine (`frame3d/frame3d.js`) that is to be moved into the app.
- `skills`: the workflow skills (architect, review, imprint, recover, remember).
