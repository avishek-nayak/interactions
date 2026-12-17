# 05 · Content Architecture — https://www.contentarchitecture.dev/

Analysed on 2026-12-17 by fetching the page and its script chunks, reading the scene code for the hero spiral, the section seams, the minimap and the ASCII images, and screenshotting the page in Chromium while scrolling and hovering.

**Stack:** Next.js (Turbopack build) · Framer Motion for the DOM transitions · Rive for a few small animations · a WebGL2 hero that runs in an OffscreenCanvas worker, drawing letters from a glyph atlas.

**Motion language:**
- The page sells a starter kit for content-heavy sites, and the whole visual identity is text treated as material: letters become texture, pictures become characters, and section breaks are made of glyphs.
- It is mostly black and off-white, with one warm accent for active states.
- Labels are small monospaced capitals; headlines are a large grotesque.
- A lot of the motion is tied to scroll, and the cursor often carries a tiny label that says what a click will do.

The rebuilds are the eight cards in the **Glyph works** section (181–188). The copy, phrases, figures, pictures and file contents in them are original; only the mechanics were studied.

---

## A. Hero

### CA-01 · Letter Spiral
- **What you see:** Thirty rings of the brand phrase turn around the centre, alternate rings in opposite directions, like a vortex of type.
- **How:**
  - Each glyph is a quad that samples a glyph atlas. Each ring has its own radius, letter size and speed, and the direction alternates per ring.
  - Scroll velocity adds spin to every ring.
  - An entrance ripple plays once when the page loads.
- **Rebuilt as:** card 181, Letter vortex (Canvas 2D, one `drawImage` per glyph from a 64px atlas, about 2,000 glyphs).

### CA-02 · Dissolve on Hover
- **What you see:** Letters under the cursor crumble into dots and come back when the cursor leaves.
- **How:** A bell-shaped falloff around the cursor, multiplied by 2.5, is compared with a per-letter hash. A letter whose hash is under the value is drawn as a dot, so the edge of the effect is grainy, not a clean circle.

### CA-03 · Click and Hold Charge
- **What you see:** Pressing and holding makes the spiral gather inwards, stall and tremble, with a cursor label that goes "Click & hold" → "Keep holding" → "Release".
- **How:**
  - Charge builds over 0.9s, then creeps on with `1 − (1 − c)·e^(−dt/4)`.
  - The rings gather in by 12% and slow to a stall.
  - A glitch fires on a 9Hz tick for 15% of letters, and 18% of letters tremble.

### CA-04 · Release Wave
- **What you see:** Letting go when fully charged sends a shock wave out through the rings, which kick round and then settle.
- **How:**
  - The ripple strength is 0.7 + 0.6 × gather. It lasts 1.8s, reaches a radius of 1.6 with a width of 0.85, and pushes radially by 0.045 with a 0.5 scale boost.
  - Each ring gets a kick of 0.55 × push in its own direction.
  - The charge drains only once the wavefront has passed that ring.

### CA-05 · Light Disc
- **What you see:** As you scroll, a pale disc opens in the middle of the spiral and the letters near it crumble and fade, revealing the next section's headline.
- **How:** A `light` value grows with scroll. Letters inside `light × 1.45` crumble, and letters inside `light × 1.1` fade out completely.

## B. Section seams

### CA-06 · Glyph Seam
- **What you see:** The border between a light section and a dark one is a ragged band of characters: some cells are clear, some show a glyph, some are solid, and a few re-roll all the time.
- **How:**
  - The band is a grid of 14px monospaced cells, each 14 × 0.55 wide.
  - Every column has its own noise height. Within the band, depth decides clear → glyph → solid.
  - Every 120ms, 12 random cells pick a new glyph. Scroll moves the band.
- **Rebuilt as:** card 182, Glyph seam (a light page with the dark page's text drawn only onto the ink layer).

## C. Selling points

### CA-07 · Hours Counter and Receipt
- **What you see:** A big number climbs ("~08" → "~23" → "~40 hours lost per project", or "5 full days") while a receipt titled "Estimate / never quoted" prints day groups of tasks, each with negative hours. The current line is inverted.
- **How:** Scroll progress selects how many lines have printed, and the counter eases to the sum of their hours.
- **Rebuilt as:** card 183, Hours receipt (my own 17 line items over five days, 40 hours in total, plus a printer slot that tracks the newest line and a tear-off on repeat).

### CA-08 · Text-Mode Shape
- **What you see:** In a dark section, a 3D form made of a repeating phrase, with brightness tracing the shape, over faint twinkling glyphs. The cursor says "Click".
- **How:** Each character cell takes the brightness of the shape at that point. The phrase runs along rows so the words stay readable.
- **Rebuilt as:** card 184, Phrase sculpture (a CPU ray-marcher over signed distance fields with a torus, rounded box and twisted column; hover scrambles, a click sends a ring of scrambled cells and kicks the spin, and dragging turns it).

### CA-09 · ASCII Images
- **What you see:** Showcase pictures rendered as characters from the ramp `.:-=+*#%@`. Hovering reveals the real picture, and a credit tag follows the cursor.
- **How:** The image is downsampled to the character grid, and each cell's luminance picks a ramp character.
- **Rebuilt as:** card 185, ASCII picture (three animated pictures drawn from code, a circular lens onto the real picture, and a decode-from-noise on click).

## D. Interface details

### CA-10 · Repository Window
- **What you see:** A code editor showing the kit's repository: a file tree, a README with line numbers and a minimap.
- **Rebuilt as:** card 186, Repo window (it shows this library's own files, with a draggable minimap and a caret line).

### CA-11 · Page Minimap
- **What you see:** A small map pinned at the top right of the page. It draws text, media and accent blocks at alpha 0.35, 0.15 and 0.6, with an accent frame for the viewport.
- **How:** Elements are measured into page coordinates and drawn at the map's scale. Scroll only moves the frame.
- **Rebuilt as:** card 187, Page minimap (a self-contained scrolling page; the map grows on hover and click or drag jumps).

### CA-12 · Price Card
- **What you see:** A one-time price with a struck-through old price, an edition toggle and a numbered feature list, plus a marquee ticker in the navigation announcing the offer.
- **Rebuilt as:** card 188, Price card (my own editions and prices; digits roll like an odometer when the edition changes and the strike line draws in).

### CA-13 · Other details (not rebuilt)
- A numbered FAQ (Q.001, Q.002…).
- A testimonial carousel.
- A newsletter pop-up.
