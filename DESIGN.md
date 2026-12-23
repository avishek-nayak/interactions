# Interactions · Design Language

A charcoal workspace with bright artboards (dark by default, with a light theme). The site itself is quiet. Each interaction sits on its own light sheet of graph paper, the way it would sit in a real page. One colour, **red `#FF0909`**, marks what you can click and what is active, and nothing else.

This file covers **colour, typography, lines & grid, layout and the pages**, so any new page can match the site. The tokens live in `css/base.css`.

---

## 1. Colour

### Two token sets

**The shell** (the site: nav, panels, cards, pages). Dark is the default; `:root[data-theme=light]` swaps the same names. Light is pure white with neutral greys, no cream:

| Token | Dark | Light | Role |
|---|---|---|---|
| `--ch-0` | `#121212` | `#FFFFFF` | Deepest / most recessed: code wells, inputs, the intro |
| `--ch-1` | `#181818` | `#FFFFFF` | Page background, panels |
| `--ch-2` | `#1E1E1E` | `#FFFFFF` | Cards, menus |
| `--ch-3` | `#262626` | `#F3F3F3` | Hover fills, selected rows |
| `--ch-4` | `#303030` | `#E5E5E5` | Every hairline and divider |
| `--ch-5` | `#434343` | `#CDCDCD` | Outlines of buttons, chips and inputs |
| `--fg` | `#EEECE7` | `#111111` | Primary text |
| `--fg-2` | `#A8A49B` | `#555555` | Secondary text: descriptions, inactive controls |
| `--fg-3` | `#77736B` | `#8C8C8C` | Numbers, labels, hints |
| `--primary` | `#FF0909` | `#FF0909` | **Clickable and active only** |
| `--primary-hi` | `#FF3B3B` | `#D90000` | Hover on red text links |
| `--primary-soft` | red at 14% | red at 8% | Hover wash on action buttons |
| `--err` | `#FF8D8D` | `#C8100F` | Error text |
| `--bar`, `--veil` | | | Blurred sticky bar, intro stats strip |
| `--shadow` | black 50% | black 12% | Floating menus, drawer, playground stage |
| `--dot` | | | Intro dot field colour (`r, g, b`) |
| `--stage` | `--card` (`#FBFAF7`) | `#FFFFFF` | The artboard behind each demo |
| `--code`, `--hl-*` | | | Code text and highlighter colours |

**The artboard** (inside a card's stage, and in `css/embed.css`). Demos draw with these names; the shell never uses them:

| Token | Value | Role |
|---|---|---|
| `--card` | `#FBFAF7` | Stage paper, demo surfaces |
| `--paper` / `--paper2` | `#F3F2EE` / `#E9E7E1` | Demo backgrounds and fills |
| `--ink` | `#141414` | Demo text and strokes |
| `--muted` | `#8A867D` | Demo secondary text |
| `--line` | `#D9D6CE` | Demo borders |
| `--mark` | `#B3AFA6` | Demo tracks and marks |
| `--accent` | `#FF0909` | The same red, inside demos |
| `--hl` | `#F4D35E` | Text highlighter only |

### Rules

- **Red means "you can press this" or "this is on".** Primary buttons (Play, Apply, Enter the library), the active filter chip, the active segment, a toggle that is on, the filled part of a slider, the selected card's outline, the active tab's underline, the current page in the nav, the playing card's play button, a saved heart. Nothing decorative is ever red.
- **Everything at rest is grey.** Outlined buttons and chips use `--ch-5` borders and `--fg-2` text; hover brightens to `--fg`.
- **Text colours:** `--fg`, `--fg-2`, `--fg-3`. Errors use a soft red text (`#FF8D8D`) so they never compete with buttons.
- **Artboards stay light on purpose.** Demos are designed for a light page; the stage keeps `color-scheme: light` so form controls inside a demo look right.

---

### Pills: something to press, or something to read

Two shapes, never mixed, so a pill tells you at a glance whether it does anything:

| | Pressable (`.chip`, `.b`) | Information only (`.info`) |
| --- | --- | --- |
| Shape | Fully round ends | 4px corners |
| Edge | 1px outline (`--ch-5`) | No outline |
| Fill | None at rest; `--ch-3` on hover; red when on | Always `--ch-3` |
| Text | `--fg`, 12–14px | `--fg-2`, 12px |
| Cursor | Pointer | Default, not selectable |
| Used for | Buttons, filter chips, a card's tags in the right panel (with a small filter icon; red while that tag is filtering) | The "built with" tags under a collection's title; the version in the footer |

Keyboard keys (`kbd`) and code (`code`) keep their own looks and are never pill-shaped.

## 2. Typography

- **Karla** (variable, 200–800, self-hosted, SIL OFL) is the default site font and **always** the artboard font (`--art-font`), so demos and their PNGs never change.
- The site font is `--font`. `:root[data-font=…]` switches it to **Outfit, Sora, Syne, JetBrains Mono, Cormorant Garamond or EB Garamond**, all self-hosted variable woff2 (SIL OFL), downloaded only when picked.
- Every alternative carries a `size-adjust` in its `@font-face` so its x-height lands near Karla's (0.478 em): JetBrains Mono 88%, Outfit 102%, Cormorant Garamond 118%, EB Garamond 112%, Sora 91%, Syne 97%. Sizes in this file hold for all of them.
- The serifs set body text at weight 450 so thin strokes survive on screen. JetBrains Mono also becomes `--mono`; otherwise `--mono` is the system monospace.
- **Text is Regular 400.** Hierarchy comes from size and colour, not weight.
- Never set running text below 13px.

| Size | Use |
|---|---|
| clamp(44–128px) | Intro headline (line-height .92, letter-spacing −0.045em) |
| clamp(40–92px) | Page hero headline |
| 28–30px | Panel titles, section heads |
| 16–17px | Card titles, prose on pages |
| 15px | Base size, list rows |
| 13–14px | Descriptions, controls, buttons |
| 12px | Labels (UPPERCASE, `.08em`), index numbers |
| 10–12px mono | Card tags (`HOVER · CANVAS`), eyebrows, code |

Two-tone headlines: the second line in `--fg-3` (`<em>` with no italics).

---

## 3. Lines & grid

- **All borders are 1px**, `--ch-4` for dividers, `--ch-5` for control outlines.
- **Selection** is a 1px red outline drawn on an overlay (`.cell::after`), so it sits above the stage and never shifts layout. Jumping to a card flashes it at 3px.
- **Stages** carry a faint 24px graph grid at 4.5% ink over `--card`.
- **Panels are divided by lines, not fills or shadows.** Shadows only on floating things: the search dropdown, the phone drawer, the playground stage.
- **Corners:** square for cells and panels; 6–12px for code wells, inputs and cards on pages; pills for buttons and chips; circles for icon buttons.

---

## 4. Layout

### Library (`index.html`)

```
┌──────────────────────────────────────────────────────────────────┐
│ Nav · 56px · brand │ search (always open)      │ Library · Playground · About · Contact │
├────────────┬──────────────────────────────────────┬──────────────┤
│ Browse     │ Filter bar (sticky, 2 rows)          │ Selected     │
│ 268px      │  Trigger chips        │ clear · count│ 344px        │
│ collections│  Built-with chips     │ sort · random│ controls,    │
│ tree       ├──────────────────────────────────────┤ thought,     │
│            │ Grid: 3 or 4 columns                 │ live values, │
│            │ collection headers while browsing    │ developer    │
│            │ Footer                               │              │
└────────────┴──────────────────────────────────────┴──────────────┘
```

- The page never scrolls; each region scrolls on its own. Side panels collapse to a 40px rail.
- **Browse tree:** All, Saved, then *Library* collections and *Series & studies*. A row filters the grid; its chevron lists the cards. While searching or filtering, counts update and empty collections dim.
- **Filter bar:** two rows of chips, each scrolls sideways. Chips show how many cards you would see if you turned them on; impossible ones are disabled.
- **Grid:** 4 columns when the canvas is ≥ 1180px, else 3 (2 and 1 on small screens). Collection headers show only when browsing in number order; filtering gives a dense grid.
- **Cell:** header (number, title, mono tags when there is room, heart) · stage (`1 / .86`) · footer (two-line description, PNG, play).

### Pages (`about.html`, `contact.html`, `embed.html`)

- Same nav and footer as the library. Content width `min(1180px, 100% − 56px)`.
- **Hero:** mono eyebrow, two-tone headline, lead paragraph, a red primary and an outlined secondary button.
- **Numbered sections:** a 300px column with `01` and the title, content on the right; one column under 900px.
- **Tiles:** a shared-border grid (like the library grid) for features and collections.
- **Footer:** brand and a red call to action, three link columns, a huge faint wordmark, a bottom bar.

### Appearance menu

An **Aa** button at the right end of the nav opens a small sheet under it: a two-part segment with only a moon (dark) and a sun (light), the active one filled red; a row of seven outlined "Aa" tiles, each set in its own face with no names (the name is the tooltip and the screen-reader label), the active tile red-outlined on a soft red wash; a one-line note; and a full-width **Reset to default** button, dimmed while dark and Karla are already chosen. `js/prefs.js` sets `data-theme` and `data-font` on `<html>` from the `<head>`, before the first paint, and fires an `ix-prefs` event for anything drawn in script (the intro's dot field).

### Share sheet and support tab

- **Share sheet:** a 460px dialog (a bottom sheet under 560px) over a dimmed, blurred page. From the top: title and close, a preview card (the card's PNG on its artboard, then number · collection, name, two-line description), the link in a mono field with a red **Copy link**, a "Share on" label and three equal outlined tiles (X and LinkedIn are links, Instagram a button) that turn red on hover, then the support row.
- **Instagram panel:** opens under the three tiles (the Instagram tile stays red-outlined while it is open): a 108px white QR tile on the left, then "Share it as an Instagram story", one line on why it goes through the phone, small outlined **Save story image** and **Copy link**, and a quiet tip about the Link sticker. On phones with a share sheet the tile skips the panel and goes straight to the share sheet.
- **Story image:** 1080 × 1920 on charcoal `#161616` with a faint dot grid; a short red rule and "150 · GAMES" in caps at the top, the card's picture 920px wide with 28px corners, the name at 84px, up to four lines of description at 38px, the empty band below left for the Link sticker, and the link in mono at the foot.
- **Support row:** an outlined row with a red circle holding a bicycle, the label, "Pay as you wish, by UPI" under it and an arrow that nudges right on hover. It closes the share sheet and opens the support window.
- **Support tab:** fixed to the right edge, vertically centred, square (no radius), white with near-black text in both themes so it reads on charcoal and, with a hairline and shadow, on white; the bicycle above the word **Support** running bottom to top. On hover it slides out a little and turns red (red stays for what you can click). The library's right panel and the playground's side column keep 40px clear on the right so it never covers text. Under 860px it is narrower and slides away while the card drawer is open.
- **Support window:** 380px (a bottom sheet under 560px). A header with the red bicycle circle, the label and close; then the QR on a white tile with a 14px quiet zone in both themes (a QR needs light around it to scan), "Scan with any UPI app"; "Pay as you wish" at 24px with the note under it; the UPI ID in mono with its label above and a round **Copy** that turns red with a tick; on touch screens a full-width red **Open UPI app**; and a quiet thank-you line. Esc, × or a click outside closes it and focus goes back to what opened it.

### Intro

A one-time full-screen sheet over the library on the first visit: dot field that swells around the pointer;  two-tone headline, red "Enter the library", four stats. Enter, Esc, a click or a scroll slides it up; it never shows again unless you choose "Show the intro again" in the footer.

**The intro is a sheet of silk** (`js/intro-cloth.js`). It first shows as the HTML page above. Once it has risen in and Three.js has loaded, the page is redrawn pixel for pixel onto a canvas (backgrounds, borders, icons, and every word at the spot the browser placed it), and that canvas is printed on the Verlet cloth from card 141 (Silk page). The cloth fills the screen and hangs from its **two top corners** in a **1.5 breeze**. At rest it matches the HTML exactly, so the swap can't be seen; then the top edge sags between the corners, the sheet breathes, and the library shows behind its edges.

- **Pointer:** brushing across it makes it ripple; pressing anywhere off a button grabs it and drags it.
- **Buttons still work:** a press is traced through the folds to the spot on the page, then to the button printed there (with a few px of give, more for touch). The cursor turns to a pointer over them.
- **Leaving:** "Enter the library", Skip, Esc, Enter or a scroll lets go of both corners: the sheet drops and fades, and the library is already there behind it.
- **Shading:** flat silk shows the page's exact colours; folds darken a little and catch a soft sheen at grazing angles; the back of the sheet is a touch darker.
- **Keyboard:** the HTML stays in place, invisible, for screen readers and keys; a focused button is printed with a red ring on the cloth.
- **Theme or size changes:** the page is printed again (after colour transitions finish); a resize hangs a fresh sheet.
- **Fallbacks:** under reduced motion, without WebGL, or if Three.js can't load, the intro stays the plain HTML page and slides up as before.

### Breakpoints

| Width | Change |
|---|---|
| ≤ 1180px | Left panel 236px, right panel 312px; "Surprise me" shows only its icon |
| ≤ 860px | Left panel hidden (a collection select joins the filter bar), right panel becomes a bottom drawer sized to the room under the selected card |
| ≤ 900px (pages) | Sections stack, contact form above the aside, playground stage above its controls |

---

## Starter CSS

`css/base.css` is the starter: link it first on any new page, add `<script src="js/prefs.js"></script>` in the `<head>`, and use `.nav`, `.b` / `.b-primary` / `.b-sm`, `.chip`, `.foot` and the tokens above. For a page that only shows one card, `css/embed.css` has the artboard tokens and the `.ix-mount` box.

```html
<link rel="stylesheet" href="css/base.css">
<link rel="stylesheet" href="css/pages.css">  <!-- hero, sections, tiles, forms -->
```
