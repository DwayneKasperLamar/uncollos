# Uncollos build plan

Written 2026-12-04. Status: agreed in conversation with Dwayne; the mobile screens (step 1) are already started.
The drawing it follows: `docs/artifacts/2026-12-04-uncollos-store.html`. The study it learns from: Vulttra's `services/api`.

## What we are building

A phone app (Expo, Android first through EAS preview builds) where a buyer signs up with Google or email and password, turns on notifications, scrolls art in Pinterest-style columns, opens an artwork, sees it framed in 3D with its name, size and price, and buys it with a size, a frame colour and style, and a flat or 3D-depth print. Silkroad delivers. Behind it is one small Python service (FastAPI on Railway) with Postgres on Supabase. The server decides what art exists, what it costs and what has been paid for; the app only asks and shows.

Later, not now: creators uploading art and being paid, the frame designer, hanging a frame on your own wall (AR), uploading your own photo, crypto.

## Language we agreed on

- **Artwork**: one piece of art for sale, with a picture, a category, tags, a creator and the sizes it can be made in. It is data on the server, never a hard-coded screen.
- **Recipe**: one buyer's choice for one artwork: size, frame colour, frame style, flat or 3D-depth print. The cart and an order hold recipes, never prices.
- **Quote**: what the server says a recipe costs right now, line by line, plus the frame's outside size. The app shows it and never works it out.
- **Order**: recipes the buyer has paid for, with an address, a delivery by Silkroad, and a list of steps (paid, printed and framed, on its way, delivered).
- **Category**: a named group of art. Names come from the server, so staff can change them without a new app.

## Decisions made

| Decision | What and why |
|---|---|
| Stack | Expo SDK 58, expo-router, TypeScript, same as Vulttra and Selfie Burger. Sanity is dropped. |
| Layout | `apps/mobile` and `services/api` in this folder. A shared `packages/theme` only when a second client (web or staff site) exists. |
| Database | Postgres on Supabase, changes as plain SQL files that are safe to run twice, each ending with its undo (Vulttra's habit). |
| Backend | FastAPI, pydantic, pytest, `uv`. Tables read and written through a small Supabase REST helper with the server-only key. Row security on with no policies, so the phone can never reach tables directly. |
| Sign-in | Supabase sign-in for Google and email and password, behind one small wrapper. The phone sends the token; the server asks Supabase whose it is (Vulttra's `require_user`). |
| Rule: own things only | Every endpoint that touches a buyer's data checks the data is theirs. Someone else's answers like a missing one (404). |
| Prices | The server works out a quote from the recipe using rate tables in the database. The app's mock server copies the old sample rates and is deleted when the real one exists. |
| Orders and money | The order row is saved before payment starts. A payment is applied by claiming its reference in a table with a unique index, so the webhook and the app's verify call can never both apply it. The server confirms; the app waits. |
| Photo to 3D depth | A server job: start, then the app checks back. The result (a depth map) is stored beside the image. State only moves forward (queued, running, done or failed). |
| Delivery | Silkroad works out the fee from the address. Until the address is known the app shows a bracket, never a made-up number. |
| Notifications | Asked at sign-up with an honest explanation; saying no breaks nothing. Android 13 needs a channel created first. Push needs a development or preview build, not Expo Go. |
| Colours | Only through tokens (`src/lib/tokens.ts`), dark and light both first-class. Frame wood tones are product data, not UI colours. |
| 3D in the app | three.js through expo-gl, built from a few measurements, no model downloads. The engine is already written for the browser (`docs/artifacts/frame3d/frame3d.js`) and must be moved to React Native (step 6). |
| Honest UI | Anything not built is greyed out and says Soon. Placeholders in [brackets] are things only Dwayne or the workshop can supply. |

### Camera on the wall (AR): what Amazon and Snapchat do, and what that means for us

- **Amazon's "View in Your Room"** uses a 3D model for each product, shown through ARKit or ARCore on phones that support it, in true scale. It also has a mode that works from a photo of your room taken earlier. (Sources: Amazon's seller 3D/AR page and press coverage; I found nothing on how Amazon models wall art or frames.)
- **Snapchat** offers its AR to other apps through Camera Kit. Access is by application and approval, and the official React Native wrapper is described as basic. I could not confirm that it exposes wall tracking.
- **What follows for Uncollos.** Amazon needs a 3D model per product; we do not. Our frame is built from measurements and the art is just the image, so the frame is always exactly the real size. Our hard problem is only finding the wall. The plan therefore has two stages:
  1. **Photo of your wall** (works on every phone): take or choose a photo, set one known length (for example a door is about 2 m), then drag and resize the frame, with true scale from that length. Same idea as Amazon's saved-photo mode.
  2. **Live AR spike** on an Android EAS preview build: one screen that opens the camera, finds a vertical wall and hangs one frame. Libraries to try, in order: `react-native-ar-view`, then ViroReact. I could not confirm either is actively maintained, so the spike checks that first. ARCore says plain, shiny or single-colour walls are hard to detect, so the screen must say honestly when it cannot find a wall and offer stage 1. If the spike works it is built into the store; if not, stage 1 is the feature.

## Assumptions (not confirmed)

- Bundle ids are `com.uncollos.app` for both platforms (placeholder; app.json).
- Sizes are the three the old store had per shape of art, and prices use sample rates until the workshop gives real ones.
- Buyers must sign in before browsing (that is the flow Dwayne described). If guests should browse first, the route guard changes.
- Categories come from the server; the six drawn (Abstract, Landscape, Geometric, Nature, Minimal, Pattern) are only the seed.
- The onboarding screen design is coming from Dwayne; the Welcome screen is a stand-in.

## How to build it, in order

1. **Mobile screens against a mock server** (started). Welcome, sign up, log in, notifications, Home, Search, Saved, You, Artwork, Cart, Pay, Order placed, all in `apps/mobile`, reading from `src/lib/api.ts`, which points at `src/lib/mock/server.ts`.
2. **Backend walking skeleton.** `services/api` with `/health` (reports the Railway commit), config that refuses to start when a secret is missing, the `require_user` check, CORS strictness, and pytest. Deployed to Railway. Nothing useful yet; every layer proven.
3. **Catalogue.** Tables for categories, artworks, sizes, frame options and rates. Endpoints: list categories, list and search artworks, one artwork, similar artworks, quote. Tests for the quote rules. A staff way to add art (a FreszBasket-style staff site, or SQL first). The app's `api.ts` switches to the real service; the mock is deleted. *Status 2026-12-04: written and tested, not yet live (see TODO UN-011).*
4. **Account things.** Saved items and cart on the server, device push tokens, delete my account.
5. **Orders and payment.** Order saved first, Paystack or Flutterwave start and webhook, claim-by-reference payment, order steps, Silkroad delivery fee and hand-off. Crypto when the provider is chosen.
6. **3D in the app.** Move `frame3d.js` to expo-gl and three.js: the welcome frame and the artwork page (drag to turn; Front, Side, Corner). Fallback to the flat picture when 3D cannot run.
7. **Photo depth job.** Upload, depth map made on the server, 3D-depth print choice goes live with real depth.
8. **Wall stage 1, then the AR spike** as described above.
9. **Creators** (sign-up, upload, review, earnings) once the payout question is answered.

## Open questions for Dwayne

- Real frame styles, colours, widths and price per metre; delivery time ("[n] days").
- Onboarding screen design.
- Creator payout share, and whether each upload is reviewed.
- Which crypto service.
- Bundle id and the Expo account that owns the app (needed for `eas init`).
- Google sign-in needs OAuth client ids from Google Cloud.
