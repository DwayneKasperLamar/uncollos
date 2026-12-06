# Uncollos TODO

One task per line: a tick box, a UN number, a short title, (added YYYY-MM-DD) and !high or !med.
[ ] to do   [~] started   [x] done. Lines indented two spaces under a task are its details.
What is already built is described in docs/architecture/2026-12-04-uncollos-build-plan.md.

## Mobile app (apps/mobile)

- [x] UN-001 Draw the store (drawing approved by Dwayne 2026-12-04) (added 2026-12-04)
- [~] UN-002 Build the store screens against the mock server (added 2026-12-04) !high
  Done: welcome, sign up, log in, notifications, Home, Search, Saved, You, Artwork, Cart, Pay, Order placed. Checked in a browser (light and dark) with no console errors. Not yet checked on a phone.
- [ ] UN-003 Replace the Welcome screen with Dwayne's onboarding design (added 2026-12-04) !high
- [~] UN-004 Run the first Android preview build with EAS and test on a real phone (added 2026-12-04) !high
  2026-12-04: first dev and preview builds installed on Dwayne's phone; they had Expo's template icon and shared one app id. 2026-12-05: fixed with real icons and per-build ids (app.config.ts, APP_VARIANT in eas.json: Uncollos, Uncollos Preview, Uncollos Dev; com.blaxksheep.uncollos[.preview|.dev]); new builds queued. Uninstall the two older installs first.
- [ ] UN-005 Make the floating tab bar blur on Android (BlurTargetView) (added 2026-12-04) !med
- [~] UN-006 Add the You screen's Orders, Addresses, Notifications switch and Appearance (added 2026-12-04) !med
  Done 2026-12-04: Appearance (System, Light, Dark; kept on the phone) and Notifications (shows the phone's real permission, turn on, open phone settings). Checked in a browser; the real permission prompt is not checked on a phone. Left: Orders (needs plan step 5) and Delivery addresses (belong on the server, plan step 4).
- [ ] UN-007 Replace every [bracket] placeholder with real data (added 2026-12-04) !med

## Backend (services/api)

- [~] UN-010 Walking skeleton: /health, config, require_user, CORS, pytest, deployed on Railway (added 2026-12-04) !high
  Done (2026-12-04): the code and tests; deployed on Railway (https://uncollos-production.up.railway.app), /health returns the commit, /v1/me with no or a fake token gives 401 (so Supabase is reached). Not done: /v1/me with a real signed-in token (needs the app's sign-in wired up); the Docker image was never built locally (Railway builds it).
- [~] UN-011 Catalogue tables and endpoints, then switch the app off the mock (added 2026-12-04) !high
  Written 2026-12-04, not yet live: migrations 0001 and 0002 in services/api/migrations (checked on a throwaway Postgres: run twice, bad data rejected, undo works); endpoints /v1/categories, /v1/artworks, /v1/artworks/search, /v1/artworks/{id}, /v1/artworks/{id}/similar, POST /v1/quote; price rules in app/pricing.py with hand-worked tests (62 tests pass); the app's api.ts uses the server when EXPO_PUBLIC_API_BASE_URL is set (checked in a browser against a local copy of the server fed with the real sample rows).
  Live 2026-12-04 (commit db4a565): migrations run in Supabase; every endpoint checked on the Railway address (14 artworks, category filter, search by word and by category, similar, quote 66400 for 45x60 classic oak, bad size 422, bad id 404, injection-style search harmless). Left: delete src/lib/mock/server.ts once the app is checked on a phone. Also: a staff way to add art (SQL first), real rates and delivery days (UN-030).
- [~] UN-038 Atelier page: upload product photos, categories, publish or hide (added 2026-12-05) !high
  2026-12-05 latest 4: AI naming built (fal.ai): migration 0006 (title_by, staff-only code UN-000412, app_settings), /v1/atelier/ai settings + test + per-artwork ai-name, Library Name with AI / Needs a name filter / Stop / offer after upload; 209 tests pass; tried in a browser against stand-ins (run, Stop, staff-typed left alone, offer card). Not tried against real fal.ai: needs FAL_KEY in Railway (model starts as google/gemini-2.5-flash), and 0006 run in Supabase. Settings page (drawing section 14) waits for approval. Not committed.
  2026-12-05 latest 3: examples built: migration 0005 (artworks.kind), /v1/examples, Atelier Mark as example + upload tick + filter, app 'In a room' chip + viewer (157 tests, tsc and lint clean, tried in a browser in dark and light). Run 0005.
  2026-12-05 latest 2: no picture is refused for shape or size any more (warnings that stay: tile, Library, Overview, filter; 144 tests). Mock-ups to become 'examples' shown in the app (drawing section 8 awaiting approval): server kind column, Mark as example, In a room chip and viewer in the app. Formats (HEIC, AVIF, converting) later.
  2026-12-05 latest: photos now go to the shared Cloudinary account under Uncollos/artworks (public) and Uncollos/originals (private) instead of Supabase Storage (app/cloudinary_store.py; 139 tests pass; tried in a browser against a stand-in Cloudinary). Needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET in Railway; real upload not yet tried. Not committed yet.
  2026-12-05 later: drawing approved with changes (docs/artifacts/2026-12-05-uncollos-atelier.html); sidebar replaced by a floating glass bar below; Published switch per category (migration 0004, server hides unpublished categories and their pictures everywhere); 122 tests pass; tried in a browser (upload folder with one category held back, publish, unpublish) against the stand-in. Dwayne must run 0004 (and 0003 if not yet) in Supabase.
  Built 2026-12-05 (services/api: /v1/atelier endpoints, app/static/atelier.html and atelier.js, migration 0003). Rebuilt 2026-12-05 after Dwayne's first look: sidebar, grid sections, folder upload that makes categories from folder names, library search/filters/bulk, category rename, paging; 115 tests pass; tried end to end in a browser against a stand-in Supabase (including a folder of folders). Dwayne signed in on the live page. Not yet tried against real storage: an actual upload on the live site. Not tried: dropping a folder by drag (only Choose a folder). Not live: Dwayne runs 0003, makes his Supabase user, sets STAFF_EMAILS in Railway; then push and try /atelier on the real address. Not built: delete a piece, reorder, edit creator, bulk edit, own-photo uploads by buyers.
- [ ] UN-012 Saved items, cart, push tokens, delete account (added 2026-12-04) !med
- [ ] UN-013 Orders, payment claim-by-reference, Paystack or Flutterwave, Silkroad (added 2026-12-04) !high
- [x] UN-039 AI naming settings page in the Atelier (More > AI naming): key found, model, per batch, auto-name, editable rules, Test (built 2026-12-05 from drawing section 14, approved; tried in a browser: save, reload, test, guards, no-key and no-migration states; not yet pushed) (added 2026-12-05) !high
- [x] UN-040 Every button see-through glass, main one yellow glass: built 2026-12-05 in the app (ui.tsx GlassFill; Button, Chip, RoundButton, cart bag, heart, steppers, search circle) and in the Atelier; tsc and lint clean, tried on web in dark and light; Android has no blur yet (UN-005); not pushed
- [x] UN-045 Framed pictures: a per-folder 'Already framed' switch at upload, Framed/Unframed tag and bulk marks in the Library, the app shows a framed picture as it is with no frame choices and never adds a frame; needs migration 0007; price shows [price to be set] and Add to cart is greyed Soon until the price list exists (UN-047) (built 2026-12-05, not pushed) (added 2026-12-05) !high
- [x] UN-046 AI naming during upload, not after: names found while each folder uploads, the AI also sees other pictures from the same folder; settings and model dropdown inside Upload, More > AI naming removed (built 2026-12-05, not pushed; real fal.ai not yet tried: use the Test button) (added 2026-12-05) !high
- [x] UN-047 Price list (built 2026-12-05, needs migration 0008; real fal.ai and the phone check still to do). Answered 2026-12-05, framed and unframed have SEPARATE price lists: Dwayne sets prices in the Atelier per size (the same sizes for both), per category and per picture (own price wins); the frame colour and frame style change the price (set in the Atelier too); 3D depth has no price: it is the interactive preview on every artwork. Replaces the cost formula. Unpriced pictures are hidden from the app and listed in the Atelier under Unpriced (drawn in sections 18 and 19). The Atelier now has a side menu, a Library list view with inline rename, and "About this page" notes.
- [x] UN-041 (done inside UN-047) Sizes and prices page: 5 to 6 inch sizes per shape edited in the Atelier, default 16x20, odd shapes stay unsellable with the warning (replaces the pixel rule) (added 2026-12-05) !high
- [x] UN-048 (now done by migration 0011, applied automatically once DATABASE_URL is set; no longer needs Dwayne to run SQL) was: REMIND DWAYNE: record each picture's pixel size and private-original path (columns width_px, height_px, original_path from migration 0003 are missing in the live database). Uploads work without them (fixed 2026-12-05), but without them the Atelier cannot give print-sharpness advice and the original is only findable by its id. Needs the three alter-table lines of 0003 run once in Supabase; keep reminding him until done (added 2026-12-05) !high
- [x] UN-049 Smooth scrolling and lighter media (built 2026-12-05, not committed; modelled on Vulttra's MasonryGrid): the grid is a FlashList masonry (only cards near the screen exist) instead of a ScrollView that mounted every picture; pictures use expo-image (memory+disk cache, fade-in) and the server's small copy (thumbUrl, Cloudinary w_640) in lists; Home, Search and Saved load a page at a time (server header X-Next-Offset; before this the app silently stopped at 50 pictures); pull to refresh; Android back goes category->All and clears a search before leaving the app. Needs the server deployed together with the app (an old server has no paging header, so the app would stop at 24). Still to try on a real phone (FlashList on Android, Cloudinary small copies, back button). The cut-off note about navigation is open: ask Dwayne (added 2026-12-05) !high
- [x] UN-042 Frames page (four colours: Black default, White, Gold, Grey; Oak/Walnut off) and Shipping page (₦1,000 Port Harcourt/Rivers same day or 24 h; ₦2,500 rest of Nigeria about 14 days); the app reads both from the server; needs migration 0009 run in Supabase + `notify pgrst, 'reload schema';` (built 2026-12-05, pushed after Dwayne said to push) !high
- [x] UN-050 Reports, marketing, Events and Library folders (drawing section 21, corrected by Dwayne: Library shows folders only; Events are the app's own screens, not a web page). Built 2026-12-05: Library opens on folder cards with Add a folder; Overview report tabs Sales / App / Marketing (Sales and Marketing show [0], honest, nothing to count yet); Events page in the Atelier with tickets and a Home strip + event screen in the app (Get tickets greyed Soon); Email and Notifications pages (write and preview, Send greyed Soon). Needs migration 0010 for events. Not yet on a phone. !high
- [ ] UN-055 Sides gallery: BUILT and sent to phones (flat picture first, up to 5 more of the same piece). Films CHANGED 2026-12-06: not products, no tiles/page/slide; only a silent looping banner at the top of Home (built in code with expo-video, runtimeVersion 2, needs a new native BUILD to see it). Redraw section 22 to match (film tiles/page are no longer wanted) and add the Home banner !high
- [ ] UN-056 Editions / shared ownership / scan-to-see-owners and artist revenue share (50%, 20-30% recurring): idea only, not drawn; licence and resale/investment-wording questions raised, awaiting Dwayne's scope answer (added 2026-12-06) !med
- [ ] UN-057 Delivery is by Silkroad (Dwayne's own delivery service, folder silkroad): the app says so; passing ready orders to Silkroad and showing the rider are Soon (need orders and payment). Confirm the fees/times are Silkroad's rates for Uncollos (added 2026-12-06) !med
- [ ] UN-054 New Preview build (Dwayne's installed Preview is from commit df38add, 2026-12-04: it crashes opening a product because that old app reads `withFrameCm`, which the reworked server no longer sends; it also lacks the FlashList scrolling). The new build adds expo-updates (channel preview, runtimeVersion "1") and expo-gl (for the 3D frame), so later JS-only changes, including the 3D page, ship with `eas update` and no rebuild (started 2026-12-05) !high
- [ ] UN-053 Dwayne adds ONE Railway variable, DATABASE_URL (Supabase > Connect > Session pooler > URI): after that migrations 0009, 0010, 0011 apply themselves on the next deploy and every future one too; check /health shows migrations.status "up to date" (built 2026-12-05) !high
- [ ] UN-052 Sending email and notifications, selling tickets, and real Sales/App-usage numbers: need real sign-in, an email service, push, payment and order storage (Soon) !med
- [ ] UN-051 Delivery fee is shown but not yet added into cart/pay totals (needs a delivery address and area match; server adds it) (added 2026-12-05) !med
- [ ] UN-043 Home landing page of events, Art tab (tabs Home, Art, Saved, You), Events page in the Atelier, tickets bought in the app and My tickets under You; door check-in Soon (added 2026-12-05) !high
- [ ] UN-044 Memes: upload kind Memes in the Atelier, Memes chip in Art, same grid, no frame or price (added 2026-12-05) !med

## 3D and AR

- [ ] UN-020 Move the three.js frame into the app with expo-gl (added 2026-12-04) !high
- [ ] UN-021 Server job that makes the depth map for 3D-depth prints (added 2026-12-04) !med
- [ ] UN-022 Photo-of-your-wall placement (works on every phone) (added 2026-12-04) !med
- [ ] UN-023 Live AR spike on Android: find a wall, hang one frame (added 2026-12-04) !med

## Questions for Dwayne

- [ ] UN-036 Push this project to a GitHub repo (Railway deploys from one) (added 2026-12-04) !high
- [ ] UN-037 Create the Uncollos Supabase project and give its three values to Railway (added 2026-12-04) !high
- [ ] UN-030 Real frame styles, colours, widths, price per metre and delivery days (added 2026-12-04) !high
- [ ] UN-031 Creator payout share, and is each upload reviewed? (added 2026-12-04) !med
- [ ] UN-032 Which crypto service? (added 2026-12-04) !med
- [ ] UN-033 Bundle id and Expo account for the app (added 2026-12-04) !high
- [ ] UN-034 Google Cloud OAuth client ids for Google sign-in (added 2026-12-04) !high
- [ ] UN-035 Check client_secret json files in the sibling project folders are git-ignored or moved (added 2026-12-04) !med

- [ ] UN-058 Build the app again (EAS, runtimeVersion 2) so phones get the Home film banner; until then phones stay on runtime 1 and get no more updates !high
- [ ] UN-059 Users page in the Atelier (who signed up, when, last seen; read-only first). Cost talked through 2026-12-06; needs a drawing first, and a privacy line (Nigeria Data Protection Act) !med
- [x] UN-060 Delete in the Atelier: a picture (panel), many pictures (bulk), a folder (empty, or with its pictures after a warning); migration 0013 sets Port Harcourt delivery to N1,500 to match Silkroad (2026-12-06)
