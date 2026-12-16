# 03 · Sumslab — https://sumslab.com/

Analysed on 2026-12-16 by fetching the page, loading it in Chromium with WebGL forced on (about 30,400px tall), screenshotting it top to bottom with wheel scrolling, and reading the site's own `main.js`, CSS and five three.js scene files.

**Stack:** Vanilla JS in one `main.js` · Lenis smooth scroll · three.js for five scenes (hero, cash, sheets, interactions, architecture), each loaded only when WebGL2 exists and the GPU is not a software renderer; otherwise static fallbacks are shown · CSS keyframes for the preloader · one `AX` scale helper that sizes type and spacing from the viewport.

**Motion language:**
- One accent colour (a warm orange-red) on an off-white page, near-black type, and one dark section.
- A single red **dot** is the recurring character: it rides the preloader line, falls through the page, sits at the end of the headline, opens into a node and leads every scene.
- Text arrives by **decoding** from maths operators (`= ÷ × ~ : - + / < >`), never by fading.
- Everything that matters is scroll-scrubbed, and anything that is waiting pulses: a ring scales 1 → 3.4 and fades over 1.8s, only once scrolling has stopped.
- The product's argument (every number has a source) is repeated as an interaction pattern: click a figure and it opens down to the record and the file.

---

## A. Global / site-wide

### SU-01 · Split Line Preloader
- **What you see:** An orange screen. A white line grows down the middle, with the percentage beside the dot at its tip. At 100% the screen splits along the line and the two halves slide off left and right.
- **How:** CSS keyframes grow the line and move the dot. Then the left panel moves to `translateX(-101%)` and the right panel to `101%`, with an in-out curve.
- **Detail:** The seam the page opens along is the line you just watched loading.

### SU-02 · Lenis Smooth Scroll
- **What you see:** A heavy, smoothed scroll that every scrubbed scene below reads from.
- **How:** One Lenis instance feeds a single progress value per section.

### SU-03 · Rest Pulse
- **What you see:** The red dot only pulses when you stop scrolling.
- **How:** A scroll-idle timer toggles a class. The ring is a pseudo-element scaling 1 → 3.4 while its opacity goes 0.8 → 0 over 1.8s.

## B. Hero

### SU-04 · Glyph Decode Headline
- **What you see:** The headline appears as flickering maths operators that lock into letters one by one.
- **How:**
  - The text is split into one `.ch` span per letter.
  - `encode` gives each letter a random glyph and the `enc` class.
  - `decode` locks letter *i* at `150 + i × step` ms, and the glyphs re-roll about every 70ms.
- **Detail:** The glyph is painted over the real letter, so the line never changes width.

### SU-05 · Scatter on Scroll
- **What you see:** As you scroll away from the hero, the letters drift apart and rotate like loose paper.
- **How:**
  - Each letter gets a random vector: x ±90px, y −260 to 60px, rotation ±25°.
  - The scatter amount is `t = (p / 0.8)^1.5`, where `p` is the section progress.

### SU-06 · Comet Dot
- **What you see:** The red dot travels down the page in legs. It leaves a trail while moving, and the trail winds back into the dot when it stops.
- **How:** The trail's start point follows the dot with a lag, but only once the scroll has gone idle.

## C. Story sections

### SU-07 · Manifesto Ink Line
- **What you see:** A statement where each line turns from grey to ink as the dot passes it. The accent words turn from grey to orange. At the end the dot opens into a ring and branches split off.
- **How:** Each line's colour is mixed from how far the dot has moved past that line, so a line inks in as the dot crosses it.

### SU-08 · Cube Burst (cash)
- **What you see:** A cube rises, the dot drops onto it, and the cube bursts into six clusters hanging from the node on lines, each labelled with an amount.
- **How:** A three.js scene of instanced cubes. Each cube is tweened from its slot in the block to its slot in a cluster.

### SU-09 · Exploded Trace Layers
- **What you see:** Five tilted layers float apart in 3D: entity, counterparty, payment, document and source row. They flatten into one app window, and clicking holds a level.
- **How:** CSS 3D transforms are driven by scroll. The window fades in at the end of the same progress value.

### SU-10 · Assembling Words and Wired Cube
- **What you see:**
  - Scattered words assemble into a line.
  - A central cube with fragments is wired to it by red lines.
  - A stepper below reads Unify, Map, Model, Explore, Trace.
- **How:** A three.js scene plus scroll-driven DOM transforms. The stepper's index is taken from the section progress.

### SU-11 · Ask the Graph
- **What you see:** A question gets a cited answer, while a node graph walks the path the answer used.
- **How:** Canvas and DOM. The answer appears in step with the walk, and the citations point at nodes.

### SU-12 · Primitives in Cubes (dark section)
- **What you see:** Four ideas (Node, Edge, Time, Source) shown by the same cubes rearranging.
- **How:** A three.js scene with tabbed states. The cubes tween between their layouts.

## D. Proof and the rest of the page

### SU-13 · Decoding Figures with Provenance
- **What you see:** Big figures decode like the headline. Clicking one opens a panel that goes from Metric to Record to Source.
- **How:** The same decoder as SU-04. The popover is anchored to the figure.
- **Detail:** Small charts sit under the figures:
  - working-day boxes shrinking from 12 to 4;
  - a 100-cell grid with 98 cells filled;
  - rows of hour bars.

### SU-14 · Testimonial Carousel
- **What you see:** Quotes with arrows and dots.
- **How:** CSS transforms on a track.

### SU-15 · Integrations Converge
- **What you see:** Logos drift in from the edges and converge into a cube.
- **How:** Scroll-scrubbed transforms.

### SU-16 · Orange CTA and Team / Security Tiles
- **What you see:** Hover lifts on the team cards and security tiles, and a full-width orange call to action.
- **How:** CSS transitions.

---

## Rebuilt in this library (Data stories, cards 172–179)

These are rebuilt from scratch, with original copy, numbers, names and drawings. The cube scenes use a small isometric renderer on Canvas 2D instead of three.js.

| Card | Rebuild of |
|---|---|
| 172 Decode headline | SU-03, SU-04, SU-05 |
| 173 Reading thread | SU-06, SU-07 |
| 174 Cash burst | SU-08 |
| 175 Trace to source | SU-09 |
| 176 Ask the graph | SU-11 |
| 177 Four primitives | SU-12 |
| 178 Numbers with a source | SU-13 |
| 179 Split preloader | SU-01 |
