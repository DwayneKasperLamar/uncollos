Uncollos sells numbered, framed art through a phone app, with a website at uncollos.site. When every copy of a piece is sold, it is gone.

## Voice

- Say it plainly and briefly. Talk to "you"; Uncollos speaks as "we" and "the team".
- Name the real thing: "Add to cart", "Choose your tickets", "Write an email instead".
- Anything not built is greyed out and says **Soon**. Never a button that pretends.
- A placeholder is written in square brackets: [Venue]. Never invent a price, a count, a date or a claim.
- Errors say what happened and what to do: "That email and password do not match."
- Money is written with the naira sign and grouped digits: ₦35,000.
- "Shh" is the wink that belongs to the logo. Use it sparingly, on the website.

## Colour

- Black, white and flat. The logo's yellow, `accent`, is the main colour and means "this is the action" or "this is where you are".
- Light and dark are equals. Every screen takes its colours by name from the theme.
- `ink` and `muted` sit on `bg`, `card` and `soft`. On a solid yellow fill use `onAccent`.
- `pink`, `blue`, `red`, `green` and `lime` are for the website's playful parts (pills, the sentence, stickers). The app stays black, white and yellow unless an approved drawing shows otherwise.
- The art is the colourful thing on screen. Keep what surrounds it quiet.

## Type

One family, Epilogue, everywhere in the app and on the website. Weight carries the hierarchy: 900 and 800 for headings and buttons, 700 and 600 for rows and body, 500 for hints. In the app the line height is 1.3 times the size.

## Shape and depth

- Everything you press is a pill (`radius-pill`) or a circle.
- Buttons are glass: a see-through fill, a thin edge, a blur behind. The main action is yellow glass (`glassAccent` with `glassAccentLine`); the rest are plain (`glass` with `glassLine`). iPhone and web blur; Android shows the tint alone.
- Cards are flat: `card` on `bg`, no border needed. Depth is kept for framed art and for things that float.
- Framed pictures show their frame and mount whole. Do not crop a framed piece. An event banner fills its box and may crop.

## Motion and touch

- A press shrinks the control a little (0.93 to 0.98) and gives a light tap on the phone.
- The floating menu slides away while you scroll down and returns when you scroll up (220ms).
- On the website, movement answers the hand: drag to turn, tap to hold. It stops for anyone who asked their device for less motion.
- Touch targets are at least 44px, counting the invisible margin around small round buttons.

## Layout

- **App:** one column, 16px at the sides, the floating menu at the bottom with "+" for everything else. A sub-screen has a round back button and a centred title.
- **Website:** 1180px wide at most, big headings, a grid of rounded cells, a dock at the bottom instead of a top menu. One column below 600px.
- **Atelier (staff):** plain lists and cards. Clarity before decoration.

## Icons and marks

- The logo is the yellow "shh" face. Use the file as it is; never redraw or recolour it.
- App icons are Lucide line icons, 22px in the menu, 24px in tiles, in `ink`.
- No emoji as decoration.

## Where it lives in the code

| Surface | File |
|---|---|
| App colours and radius | `apps/mobile/src/lib/tokens.ts` |
| App text, buttons, fields, chips | `apps/mobile/src/components/ui.tsx` |
| App staff pieces | `apps/mobile/src/components/StaffUI.tsx` |
| Website | `site/public/style.css` |
| Web Atelier | `services/api/app/static/atelier.html` |
| This system's copy | `docs/design-system/` |

A test (`services/api/tests/test_design_tokens.py`) fails when a colour in the app, the website or the web Atelier stops matching `tokens.json`. Change a value here and in the code together.

## Not yet aligned

- The web Atelier still uses the computer's own font and its own type sizes.
- The app's spacing and corners are written as numbers in each screen; only `radius` in `tokens.ts` is shared.
- The component previews here are drawings of the React Native parts in web code, not the parts themselves.
