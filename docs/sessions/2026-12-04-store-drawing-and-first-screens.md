# 2026-12-04: the store drawing is approved, first screens built

**What happened.** Dwayne rejected the dark-glass gradient drawing ("the worst screen") and sent a video and three reference images. The drawing was rebuilt as a flat black-and-white store with Pinterest-style columns, and he approved it ("excellent"). He asked for a study of Vulttra's backend, a build plan, and to start the mobile screens.

**Dwayne's approach.** He steered on look and flow, not code: simple dark and white, art in columns, one clear path from sign-up to artwork page to buying. He said where 3D goes and keeps the rest for later. He wants to explore camera-on-wall AR and asked how Snapchat and Amazon do it.

**Claude's approach.** Read the video frames to find the real pattern. Checked the drawing in a real browser before publishing (found invisible button text, missing padding, noisy wood texture, a washed-out art print). Read Vulttra's backend and took its habits (server-only database key, token check, own-data check, record before spending, claim-by-reference payments, SQL files with undo). Built the app against a clearly marked mock server so the screens are written the way they will work against the real one. Rejected: NativeWind (extra setup for no gain), a shared theme package (no second client yet), real AR as a promise (unproven).

**Not verified.** Nothing has run on a phone. Android blur is not wired. Real AR is untested. Prices are sample rates.
