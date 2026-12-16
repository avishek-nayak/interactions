# 04 · Loumi — https://loumi.tech/

Analysed on 2026-12-16 by fetching the page and its bundles, reading the lazy-loaded scene chunk (`three-*.js`, which, despite its name, is a hand-written WebGL2 renderer, not three.js) and the bubble settings in `index-*.js`, and screenshotting the hero in Chromium while wheel-scrolling.

**Stack:** React with a router · Vite / Rolldown build · Tailwind · a small custom WebGL2 scene graph (its own shader compiler, uniform setter, sphere and quad meshes, perspective camera and ray picking) · DM Sans and Instrument Serif from Google Fonts.

**Motion language:**
- Almost everything is pale: an off-white page (`#fcfcfe`), near-black type and a bubble film in soft lilacs and blues.
- One object, the soap bubble, carries the hero. Everything else on the page is quiet type.
- The scroll is the bubble's timeline: two screens of approach, then a burst.
- The pill-shaped header echoes the bubble. As you scroll, it shrinks into a small round "film-bubble" button that sits at the bottom of the screen.

---

## A. The bubble (hero)

### LT-01 · Scroll Approach
- **What you see:** The bubble sits under the headline. As you scroll, it drifts towards you until it fills the screen.
- **How:**
  - The scroll position, smoothed, gives a progress value over two screens.
  - The camera distance is `start × (end / start)^progress`, going from 55 to 16 with a radius of 12. Because the curve is geometric, every scroll step feels like the same amount of approach.

### LT-02 · Touch Ripples
- **What you see:** Moving or clicking on the bubble sends a ring wave across its surface, like a drop in water, and the film glows briefly where you touched.
- **How:**
  - A ray from the cursor is intersected with the sphere, and the hit direction plus a timestamp go into one of 8 slots.
  - The vertex shader adds, for each hit, `sin(offset × freq) × exp(−offset² × width)`, where `offset` is the angular distance from the hit minus `age × speed`.
  - The wave decays with age. Moving the cursor only registers a new hit every 0.25s.
- **Detail:** The normal is rebuilt by sampling the displaced surface two tiny steps away, so the lighting follows the waves.

### LT-03 · Idle Wobble
- **What you see:** Even untouched, the bubble's outline breathes.
- **How:** Low-frequency simplex noise in time moves the radius by about 5%.

### LT-04 · Oil-Film Colours
- **What you see:** Swirling iridescent stains that slide as the bubble turns.
- **How:**
  - The film thickness is fbm noise warped by another fbm and drifting in time.
  - The thickness, the viewing angle and the ripple height together index a looping 5-colour palette.
  - A second noise decides where stains appear. A fresnel term brightens the rim.

### LT-05 · Glass Refraction of the Headline
- **What you see:** The headline letters bend where they pass behind the bubble.
- **How:**
  - The headline's spans are drawn into a 2D canvas texture, measured from the live DOM layout and redrawn when the layout or the fonts change.
  - The bubble samples that texture at `screenUV − normal.xy × 0.04` and draws the page and the words itself, so it is opaque on screen.

### LT-06 · Tearing Burst
- **What you see:** At 85% of the approach the bubble swells slightly, then a tear sweeps across from the lower front. Its edge is ragged with fingers, a bright rim gathers along it and colour streaks race beside it. Scroll back and it heals.
- **How:**
  - A burst clock runs forwards past the threshold and backwards below it. The swell is `sin` over the first 0.12s.
  - The tear front is the angular distance from the burst origin, plus noise "fingers", minus `tear × 1.15`. Fragments behind the front are discarded.
  - Back faces are drawn too, so the inside of the far wall shows through the hole.

### LT-07 · Puff of Air
- **What you see:** A soft ring of air and a flash spread over the screen as it pops.
- **How:** A full-screen quad draws a Gaussian ring expanding over 0.7s, tinted with the film palette.

### LT-08 · Drifting Camera
- **What you see:** The view sways slowly and leans towards the cursor.
- **How:** The camera position follows `sin(t × 0.23)` and `cos(t × 0.17)` drift plus the pointer position, with exponential easing. It is switched off when the visitor has asked for reduced motion.

## B. Around the bubble

### LT-09 · Header Pill to Bubble Button
- **What you see:** The full-width glass header narrows into a 56px round button with a film-bubble gradient. On the home page it drops to the bottom of the screen, and near the footer it squashes and fades.
- **How:** A requestAnimationFrame loop maps the same scroll progress to width, translateY, scale and shadow, using smoothstep over set ranges.

### LT-10 · WebGL Notice
- **What you see:** A dismissible glass card, shown when WebGL2 is unavailable.
- **How:** The dismissal is remembered in localStorage.

---

## Rebuilt in this library

**Creatives 146 · Soap bubble** rebuilds LT-01 to LT-08 from scratch in raw WebGL2. It uses its own headline and side notes, three original film palettes (Morning, Soap, Petrol), a gentle specular glint and a touch glow, a ghost-finger demo, a message the pop leaves behind, a "new bubble" grow-in with overshoot, and a 2D canvas fallback.
