# Interactions

A library of 188 web interactions you can try in the browser: 112 in the main library, 18 GSAP / Three.js builds in the **xyz** section, 16 pieces in **Creatives**, 9 gamification visuals in **Games**, 7 **Stick figures**, 10 living things in **Creatures**, 8 **Data stories** and 8 **Glyph works**. Open `index.html` (or the GitHub Pages site) and press play on any card. Every card shows its controls and its JSON, HTML, CSS and JS, can be embedded in another page, and can be copied as a PNG.

## Pages

- **Library** (`index.html`): every interaction, with browse, filters, search and the developer panel. The first visit opens a one-time intro that is itself a sheet of silk: the whole page hangs from its two top corners in a 1.5 breeze (the cloth from card 141, Silk page), ripples and can be grabbed, and drops away on Enter the library, Esc, Enter or a scroll; the footer's "Show the intro again" brings it back.
- **Playground** (`embed.html`): one card mounted on its own, the way you would mount it in your page. Edit its parameters as JSON, run its actions, copy a link with your settings or the embed snippet.
- **About** (`about.html`): what the library is, the anatomy of a card, collections, how it is made, the embed API, keyboard shortcuts and questions.
- **Contact** (`contact.html`): a form that writes the email in your own mail app (nothing is sent by the page), and a copy-the-address button.

## Finding an interaction

- **Collections:** the left panel groups the 188 cards. The main library is split by purpose (Cards & feedback, Text effects, Forms & inputs, Cursor & particles, Physics & sound, Scroll, time & AI, Motion lab, Editorial motion, Site chrome & transitions); the series keep their names (xyz, Creatives, Games, Stick figures, Creatures, Data stories, Glyph works). Click a collection to show only it; click its chevron to list its cards. On phones a collection select sits in the filter bar.
- **Filters:** a sticky bar over the grid. *Trigger* (Hover, Click, Drag, Scroll, Typing, Plays itself) and *Built with* (DOM & CSS, Canvas, WebGL & 3D, SVG, GSAP, Audio). Each chip shows how many cards it would leave; chips combine with the collection and the search. Tags are worked out from each card's description, listeners and source (`js/catalog.js`).
- **Search:** always open in the nav (`/` or `Ctrl/Cmd + K`). It matches names, descriptions, collections and tags, tolerates typos ("vortx" finds Letter vortex), and suggests the top matches as you type: arrows to move, Enter to open. A number ("142") jumps to that card.
- **Sort:** by number, A to Z, or newest first. **Surprise me** (or `R`) opens a random card from what is showing.
- **Saved:** the heart on a card (or `S`) keeps it under Saved, in this browser only.
- **Links:** every card has an address like `#181-letter-vortex`, collections `#c-glyph-works`; also `#saved`, `#random`, `#catalogue` (downloads the whole library as JSON) and `#intro`.
- **Keys:** `J` / `K` next and previous, `P` play or stop, `S` save, `R` random.

## The selected card

Click a card to open it in the right panel: description, its tags (round, outlined, with a filter icon: click one to filter by it, again to let go), Play, **PNG**, Save and **Share**, then:

- **Thought:** the idea, how it works and the detail behind it (named sections), collapsible.
- **Controls** and **Live values**, as before. Sliders fill in red up to their value.
- **Developer**, five tabs:
  - **JSON:** the card as data (`id`, `name`, `collection`, `triggers`, `builtWith`, `file`, `params`, `controls` with ranges and options). Edit `params` and press Apply (`Ctrl/Cmd + Enter`): values are checked and clamped, the card updates live and the controls follow. Copy, download or reset.
  - **HTML:** the card's markup as it is in the page right now, indented.
  - **CSS:** the rules the card uses, the keyframes they run and the tokens they read, taken from the live page. Canvas cards say so and point to the JS.
  - **JS:** the card's `build()` function.
  - **Embed:** a snippet that mounts the card in any page with your current settings, and a link to open it in the playground.
- **Copy as PNG:** every card has a copy button next to play. It puts a 2× PNG of the stage, as it looks at that moment, on the clipboard (shift-click downloads it). Cards 001–146 come out on a **transparent background**; from 147 on, the card keeps its paper and grid lines.

## Share and support

- **Share** (the share icon next to Save) opens a share sheet: a fresh picture of the card as it looks right now, its number, collection and description, the card's link with **Copy link**, and **X**, **LinkedIn** and **Instagram**. Esc, the close button or a click outside closes it.
  - **X and LinkedIn** are ordinary links that open in a new tab, so popup blockers (Brave's Shields, strict Chrome or Firefox settings) don't stop them.
  - **Instagram** has no way for a website to post or pre-fill a story: its story sharing works only from phone apps. So the site makes a **1080 × 1920 story image** (the card, its name and description, and the link printed at the bottom) and hands it over the best way each device allows:
    - *Phone (Safari on iPhone, Chrome on Android):* the tap opens the phone's share sheet with the story image; pick Instagram, then Stories. The card's link is copied at the same time, so it can go straight into Instagram's **Link sticker**.
    - *Computer:* a panel opens with a QR code. Scanning it opens this card on the phone with the share sheet already up (`?share=ig#150-prize-wheel`), so one more tap reaches Instagram. Or **Save story image** and **Copy link** to post it by hand.
    - *Phone browsers that can't share pictures (Firefox, some in-app browsers):* the same panel without the QR, plus **Open Instagram**.
- **Support my endurance journey** sits under the share options and also floats as a square white **Support** tab on the right edge of every page (on phones it slides away while a card is open in the drawer). Either one opens a small window: a UPI QR code to scan, "Pay as you wish", the UPI ID with **Copy**, and on phones an **Open UPI app** button (a `upi://pay` link; the payer picks the amount). The UPI ID, the QR image (`img/support-qr.png`) and the words are all set once, at the top of `js/support.js`.

## Versioning

The footer of every page shows the version as **MAJOR.MINOR.PATCH (date)**, counted by hand:

| Part | Goes up by one each time… |
| --- | --- |
| **MAJOR** | new interactions are added |
| **MINOR** | a feature is added (copy as PNG, share, themes, fonts…) |
| **PATCH** | something that didn't work is fixed |

The numbers only go up; none of them resets the others. Today's version is **16.4.12 (2026-12-23)**: 16 times interactions were added, 4 features and 12 fixes. To bump it, change the number and the date in `js/version.js`; every footer picks it up (hover the label to see the three counts in words).

## Embed a card

```html
<link rel="stylesheet" href="css/embed.css">
<script src="js/core.js"></script>
<script src="js/demos/08-motion-lab.js"></script>

<div id="demo" style="width: 480px; aspect-ratio: 1 / .86"></div>
<script>
  const ix = IX.mount('#demo', 'Throw with gravity and bounce', { g: 1200, e: 0.8 });
  ix.set('g', 2400);   // change a parameter
  ix.stop();           // pause; ix.start() resumes
</script>
```

`IX.mount(target, nameOrNumber, params?, { autoplay, onRead, onSet })` returns `{ P, reads, set, act, start, stop }`; `act(key)` runs a card's button actions (each card's JSON lists them).

## Design

A charcoal shell with light artboards. The only colour is red `#FF0909`, and it marks what you can click and what is active: primary buttons, the active chip, segment, tab and page, toggles that are on, slider fills, the selected card's outline, a playing card's button, a saved heart. Demos keep their own light paper so they look the way they would in a real page. See `DESIGN.md`.

### Appearance

The **Aa** button at the right of the nav (on every page) opens the appearance menu:

- **Theme:** Dark (the default) or Light. Light is the same layout on pure white with neutral greys, and each demo sits on a white artboard; red still marks only what you can click.
- **Site font:** Karla (the default), Outfit, Sora, Syne, JetBrains Mono, Cormorant Garamond or EB Garamond. Each face is self-hosted (SIL OFL, licences in `fonts/`) and downloaded only when you pick it. Each one is size-adjusted to Karla's x-height, so text sizes stay put whichever you choose. Choosing JetBrains Mono also sets the code panels in it.
- The demos keep Karla on their artboards whatever the site font, so they look as designed and their PNGs stay the same.

Both choices are remembered in this browser (`ix-theme`, `ix-font`) and applied before the page paints, so there is no flash. **Reset to default** (dark and Karla) clears them.

## xyz section

18 builds that answer "what can you build with GSAP and Three.js?":

- **GSAP:** Text choreographer (SplitText), Layout morph (Flip), Inertia dial (Draggable + Inertia), Ease designer (CustomEase), Shape morph (MorphSVG + DrawSVG), Scroll route (ScrollTrigger + MotionPath), Gesture slides (Observer), Dock magnification (quickTo), Radial menu, Path editor (Draggable + MotionPath), Animate along a path (MotionPath + MorphSVG) and Responsive animation (matchMedia + context).
- **Three.js + GSAP:** Exploded axonometric, Ripple city, Particle morph, Ring gallery, Camera walk and Wire globe.

GSAP 3.13 (with its free plugins) and Three.js r180 load from jsDelivr the first time an xyz card is built, so they need an internet connection. The rest of the library uses no libraries, apart from Silk page in Creatives, which loads Three.js the same way.

## Creatives section

16 expressive pieces, each built around one material or idea:

| # | Creative | What it does | Built with |
|---|---|---|---|
| 131 | Glass shatter | Click to crack the glass, click again to shatter it; the button behind rebuilds it | Canvas 2D, polygon clipping |
| 132 | Flashlight mode | The page goes dark and the cursor becomes a torch that finds hidden notes | CSS masks |
| 133 | Photo trail | A trail of prints follows the cursor and leaves on a timer | DOM transforms, object pool |
| 134 | Dot matrix reveal | A picture prints itself as halftone dots in a wave; click for the next one | Canvas 2D, halftone sampling |
| 135 | Pour scroll | Scroll to tilt the kettle and fill the cup; scroll back to un-pour | Canvas 2D, spring surface |
| 136 | Sunset scroll | Scroll from late afternoon to night over a seaside town | Canvas 2D, keyframed palettes |
| 137 | Book flip | Drag a page corner across the spine to turn it | Canvas 2D, reflection geometry |
| 138 | Rift transition | Draw a line and the page tears along it to show the next one | Canvas 2D, polygon split |
| 139 | Pond ripple | Brush the water; ripples bend the pebbles and koi below | WebGL shader, wave equation |
| 140 | Liquid glass | A glass lens that bends what's behind it and melts into the tab bar | WebGL shader, signed distance fields |
| 141 | Silk page | A silk page on a rod that ripples, can be grabbed and drops in the next one | Three.js, Verlet cloth |
| 142 | Calendar | Press a day and drag to pick a range; the highlight stretches like an elastic band and wraps from week to week. Swipe to change month, hold at the edge to carry a range over, zoom out to the year and tap a month to dive back in | Canvas 2D, springs, one continuous month-to-year zoom |
| 143 | Loading states | Nine loaders (orbit, bounce, sweep, ripple, snake, pen, flip, wave text, lathe) that each resolve into a tick or a shaking red cross; click one to finish it, or switch on known progress to see them fill | Canvas 2D, a small state machine per loader, burst-style fake progress |
| 144 | Skeleton screen | A feed loads behind a skeleton of its exact layout: text wipes in, photos develop from blurry to sharp, and on a flaky network failed photos offer a retry | Canvas 2D, simulated network timings, one shared shimmer |
| 145 | Guilloche | Banknote-style engraved rosettes generated live, engraved line by line like a lathe cut; drag to turn the rings against each other, hover for a loupe, click for a new design | Canvas 2D, polar wave bands cached as rotating plates, moiré |
| 146 | Soap bubble | A soap bubble floats under the headline, its film swirling with oil colours and bending the words behind it like glass. Touch it and rings run across the film; scroll or drag and it drifts closer until it fills the view, then pops, tearing open from one side with a puff of air. Studied on loumi.tech (`teardowns/04-loumi.md`), with original copy and film colours | WebGL2, sphere displaced in the vertex shader (noise wobble + ring waves), fake thin-film interference from warped simplex noise, refracted text texture |

Follow text was not added because 047 Text trail already does the same thing.

## Games section

9 gamification visuals. Each is a small working system rather than a mock-up, and its Thought explains the idea behind the motion.

| # | Game visual | What it does | The thinking |
|---|---|---|---|
| 147 | XP level-up | Quests send XP into the bar as flying orbs; a full bar levels up and carries the overflow | Show the reward travelling from the action to the bar, so cause and effect sit in one glance |
| 148 | Streak flame | Daily check-ins feed a flame that grows and changes colour at 3, 7 and 14 days; a missed day gutters it unless a freeze saves it | Make the streak something you look after, and make the loss visible before it happens |
| 149 | Badge unlock | A ring fills around a locked badge; at the goal it flips to gold with ribbons, rays and a shine, then tilts with the cursor | The locked silhouette is the goal; unlocking is a short ceremony, and rarity says what it is worth |
| 150 | Prize wheel | Flick or spin the wheel; a flapper clicks over the pegs and the winning slice lights up | Suspense is part of the reward; weighted slices and "Show odds" keep the chances honest |
| 151 | Scratch card | Scratch the foil off; past 55% the rest falls away and the result plays | A reveal you do yourself; no celebration on a losing card, so wins still mean something |
| 152 | Loot chest | Tap the chest open, then flip three cards to see their rarity | Opening is the reward, split into beats; rarity reads by colour, stars and name |
| 153 | Leaderboard climb | Your row lifts and climbs past the players you overtake; rivals score too | A rank means something next to named people; promotion and demotion zones give it stakes |
| 154 | Quest map | Finish a level and the road draws to the next one, your token hops along and stars pop in | A path shows where you are going, keeps one obvious next step and the next chest in view |
| 155 | Slot machine | Pull the lever; three weighted reels stop left to right with a bounce and a line of three pays out | Odds live in the reel strips, so the real payback (95%) is shown; a returned bet isn't dressed up as a win, and the slow last reel never fakes a near miss |

## Stick figures section

7 stick-figure interactions built from forward kinematics, two-bone IK, Verlet / XPBD physics and procedural gait. Each has a Thought block.

| # | Stick figure | What it does | The thinking |
|---|---|---|---|
| 156 | Ragdoll | Grab any joint and fling the figure; it lands with an "oof", then its muscles pull it back up | An active ragdoll: Verlet physics for the fall, a pull toward a standing pose for the recovery |
| 157 | Marionette | Move the control bar to work a puppet on five strings; click to make it step, or let it dance | Rope constraints only pull, so strings go slack and sag, and the puppet's weight does the rest |
| 158 | Walk to the cursor | The figure walks, runs and turns to follow your cursor in four moods; click to jump | Feet stay planted for half the gait so they never skate; a mood is just a set of numbers |
| 159 | Mascot moods | Watches you, waves, startles if you rush it, cheers on a click, sits and sleeps when left alone | Reacting to the cursor makes it feel alive; every mood is a pose that joints reach on springs |
| 160 | Progress pusher | A figure pushes the % block along a loading bar, straining and slipping when it stalls | Uneven progress reads as effort, not a freeze; "Stall at 99%" until a final shove |
| 161 | Stadium wave | Three rows of fans stand and throw their arms up as a wave passes; sweep or click to start one | One travelling signal, many personalities: early, late, half-hearted and sit-out fans |
| 162 | Physics lab (3D) | A 3D stick figure in XPBD physics with an engine-style settings panel: world (gravity, time scale, substeps, iterations, drag), body (mass, mass split, limb stiffness, joint limits, self-collision), material (friction, bounce), muscles (pose, strength, balance assist) and debug views | Shows what each physics setting in a 3D engine does on one body; muscles are internal forces, balance assist is the one labelled cheat, and "Copy settings" exports the set as JSON |

## Creatures section

10 living things built from scratch. The first three are inspired by superhero films and built as originals (no characters, logos or likenesses, just the powers). The other seven are a field guide of real animals. Each has a body seen through a perspective camera, legs on inverse kinematics, soft shadows and its own behaviour.

| # | Interaction | What it does | The thinking |
|---|---|---|---|
| 163 | Living goo | A WebGL shader renders glossy black liquid that crawls after the cursor, grabs it with tendrils if you hold still, snaps if you pull away fast, and climbs a mannequin from the feet up to bond with it | Black liquid only looks real through what it reflects, so the shader shades a studio around it (softbox, strip light, pale floor) and adds a floor reflection |
| 164 | Spider hunt | A wolf spider seen through a perspective camera, with banded hairy legs on 5-segment IK. It darts and freezes, watches the cursor, rears up if you come close and runs if you lunge; click to release flies it stalks, pounces on and wraps in silk. A tilt slider lowers the camera | A low camera angle makes the legs arch above the body; soft shadows, a shaded body and a textured floor do the rest |
| 165 | Web swing | Hold to shoot a line that sticks to building edges, let go to fly; an autopilot swings through an endless city | True pendulum physics, so the release timing is a skill; the line is a rope that only pulls |
| 166 | Ant colony | Up to 150 ants leave a nest, wander, find crumbs and lay scent trails home; trails strengthen as more ants use them and fade when the food runs out. Click to drop crumbs, add a seed that several ants haul together, drag to wipe a trail and watch them search again | No ant knows the plan: each one only smells left, ahead and right and follows the stronger scent, so the highways emerge from two evaporating scent maps |
| 167 | Scorpion | A desert scorpion on rippled sand. Tap the ground and it comes to investigate; bring the cursor close and the pincers rise, then the tail strikes; rush it and it backs off. A UV switch turns the scene dark and makes it glow cyan-green | Real scorpions fluoresce under ultraviolet light, so the UV mode swaps the palette and adds bloom instead of just tinting the image |
| 168 | Praying mantis | A mantis sways on a leaf like a twig in the wind, turns its head to follow the cursor and flies, and strikes with its raptorial forelegs. Most strikes catch; it eats, then cleans. Corner it and it rears up and flashes its wings | The strike is a blend between four foreleg poses (pray, strike, hold, threat), and the dark pseudopupil in its eyes always faces the camera, just as on a real mantis |
| 169 | Ghost crab | A pale crab on wet sand walks sideways, picks at the ground and races the incoming waves. Move close and it raises its claws; rush it and it bolts or digs in, leaving only its stalked eyes above the hole | Waves leave the sand darker and shinier where it is still wet, and it dries slowly; the crab reads that line and keeps just ahead of the foam |
| 170 | Centipede | A centipede with up to 31 segments flows over leaf litter, each segment following the trail of the one before. Its legs ripple in waves along the body; it follows the cursor and bolts when clicked | The leg waves come from distance travelled, not time, so they never slip; at speed the body starts to snake from side to side as real centipedes do |
| 171 | Beetle | Three beetles to choose from (ground beetle, jewel beetle, ladybird) walk across a wooden board. Flip one over and it waves its legs, rocks and rights itself; the ground beetle runs off, the others freeze and play dead | The flip is a real roll of the body frame, so you see the belly, and the legs switch from floor contact to pedalling in the air |
| 172 | Water strider | Striders skate on a pond, rowing with their middle legs. Their feet dimple the surface and cast round lens shadows on the stream bed below; drop an insect and they race to it | Striders don't touch water so much as press on it, so each foot makes a dimple that bends the light into a bright ring on the bed, with caustics shimmering across it |

## Data stories section

8 mechanics studied on [sumslab.com](https://sumslab.com/) (see `teardowns/03-sumslab.md`) and rebuilt from scratch with original copy, data and drawings. The site explains a product that traces money to its source, so every piece here is about making a number readable or checkable. The cube scenes use a small isometric renderer on Canvas 2D instead of WebGL.

| # | Interaction | What it does | The thinking |
|---|---|---|---|
| 173 | Decode headline | The headline arrives as maths symbols that flicker and lock into letters left to right. Scroll or drag to scatter the letters like paper; stop and the red full stop pulses | Each letter keeps its own place while it is encoded (the symbol is painted over a transparent letter), so nothing reflows; the scatter grows with the scroll to the power of 1.5 |
| 174 | Reading thread | A red dot runs down a thread beside a paragraph, inking each line grey to black as it passes; the highlighted words turn red. The trail winds back into the dot when you stop, and the dot ends in a node with two branches | One scroll value drives the text, the dot and the lighting of each line; scrolling past either end hands the scroll back to the page |
| 175 | Cash burst | A dot drops onto a cube of 125 small cubes and it bursts into six hanging clusters, one per category, each sized by its share, with amounts counting up. Hover a cluster to follow its line; click to gather it back | A share you can count in cubes feels physical; every cube is depth-sorted from its current position, so they cross correctly mid-flight |
| 176 | Trace to source | Five tilted layers (revenue, customer, payment, invoice, bank file) assemble into one window, then you drill from a $2.84M total down to row 604 of a bank file | The exploded stack shows the layers behind the screen first, so the click-through reads as going down, not across |
| 177 | Ask the graph | Ask one of three questions and a red head walks the graph from a metric through accounts and companies to source files; the answer appears sentence by sentence, each cited to the node it rests on | The walk is the proof: a sentence only appears once its node has been reached, and hovering a citation rings that node |
| 178 | Four primitives | 36 cubes rebuild themselves into four ideas: Node (scattered records gather), Edge (money flows between two blocks), Time (versions you can scrub), Source (a red cube pinned to its cell) | Same cubes every time, each on its own staggered spring, so four abstract words read as one system seen from four sides |
| 179 | Numbers with a source | Big figures (4 days, 97%, 26 h) decode over a small chart; click one and a card opens from metric to record to the file and row it came from | Every figure opens the same three-row card, so after one click you know how to check all of them |
| 180 | Split preloader | A white line grows down an orange screen with the percentage riding its dot, stalling and jumping like real loading; at 100% the colour parts along the line and the page decodes in | The loading line becomes the seam the page opens along, so the wait and the reveal are one movement |

## Glyph works section

8 mechanics studied on [contentarchitecture.dev](https://www.contentarchitecture.dev/) (see `teardowns/05-contentarchitecture.md`) and rebuilt from scratch with original phrases, figures, pictures and files. The site treats text as a material, so every piece here is made of characters: a vortex of words, a seam of glyphs, a sculpture written in a phrase, pictures drawn in a character ramp. All of them run on Canvas 2D or plain DOM.

| # | Interaction | What it does | The thinking |
|---|---|---|---|
| 181 | Letter vortex | Thirty rings of a phrase spin in alternating directions. Hover and the letters crumble into dots; press and hold to charge (the rings gather, stall and tremble), then release to send a shock wave through them. Scroll opens a pale disc in the middle | Hold, charge, release turns a hero into a toy; the wave drains each ring's charge only as it passes, so the release reads as travelling outwards |
| 182 | Glyph seam | The border between a light section and a dark one is a ragged band of characters, clear to glyph to solid, with a few cells always re-rolling. Scroll or drag to move it; the dark section's words appear only on the ink | Each column has its own noise height, so the edge looks torn, not stepped; columns snap to whole pixels, so no light hairlines show between them |
| 183 | Hours receipt | A big number counts the hours a build loses to small jobs while a receipt prints them line by line over five days; the newest line is inverted and a slot under the paper tracks it | Itemising time in the format of a bill makes the cost feel already paid; the total eases to the sum, so it counts rather than jumps |
| 184 | Phrase sculpture | A torus, rounded box or twisted column turning in the dark, written in a repeating phrase whose brightness traces the light. Drag to turn it, hover to scramble letters, click for a ring of noise | Each character cell ray-marches a distance field; rays test a bounding sphere first, so empty cells cost almost nothing |
| 185 | ASCII picture | A small animated picture (a lighthouse, a portrait, peaks at sunset) drawn as characters from `.:-=+*#%@`. A lens shows the real picture under the cursor with a credit tag; click to decode it again from noise | The picture is drawn live into a canvas the size of the character grid, so one pixel is one cell; the lens is the same picture clipped to a circle |
| 186 | Repo window | A small code editor with a file tree, line numbers, simple highlighting, a caret line and a minimap you can drag | When the product is code, the most honest screenshot is the code; the minimap draws one bar per line, coloured by kind |
| 187 | Page minimap | A long page with a live map pinned in its corner: headings, text, pictures and buttons as blocks, with a red frame for the view. Hover to enlarge it; click or drag to jump | The page is measured once into rectangles; scrolling only moves the frame, so the map costs nothing while you read |
| 188 | Price card | A ticker runs the offer, the old price is struck through, and switching edition rolls each digit like an odometer while the feature list restacks | Each digit is a 0–9 column in a one-character window, staggered from the right, so the price settles like a counter |

Control panels can use two helpers: `{ type: 'group', label, hint }` adds a section header, and any control can take a `hint` (a one-line explanation under it). The Physics lab uses both.

## Files

```
index.html            the library (browse, filters, search, grid, right panel, intro, footer)
about.html            about the library, anatomy of a card, embed API, shortcuts, questions
contact.html          contact the creator (composes an email; nothing is sent by the page)
embed.html            playground: one card mounted with IX.mount, JSON parameters, snippet
css/base.css          tokens (dark and light themes, site fonts, light artboard), nav, buttons, chips, footer, toast, appearance menu
css/style.css         the library: panels, tree, filter bar, grid, controls, developer panel, intro
css/pages.css         about / contact / playground
css/embed.css         what a single mounted card needs in any page
fonts/                Karla (default) plus Outfit, Sora, Syne, JetBrains Mono, Cormorant Garamond, EB Garamond (variable woff2, SIL OFL)
js/core.js            registry + shared helpers (loop, canvas, pointer, springs, FLIP, icons) + IX.mount
js/catalog.js         collections, auto tags, card JSON / HTML / CSS / JS / embed views, highlighter
js/app.js             the library app: tree, filters, search, grid, play/stop, panel, saved, links, intro
js/prefs.js           theme and site font: applied in <head> before paint, plus the Aa menu
js/vendor/qrcode.js   QR code generator (Kazuhiko Arase, MIT), loaded only when the Instagram panel opens
js/intro-cloth.js     the intro as silk: prints the intro page onto a Verlet cloth hung from two corners
js/version.js         the version (MAJOR.MINOR.PATCH and date) shown in every footer
js/support.js         the support window (UPI QR, ID, open-in-app) and its floating tab on every page
img/support-qr.png    the UPI QR code shown in the support window
js/site.js            nav menu on the content pages
js/snap.js            stage → PNG (computed styles into an SVG foreignObject, canvases as images, Karla embedded)
js/demos/*.js         the interactions, one IX.add({...}) each (11-xyz.js is the xyz section, 12-creatives.js Creatives, 13-games.js Games, 14-sticks.js Stick figures and Creatures, 15-stories.js Data stories, 16-glyphs.js Glyph works)
teardowns/            interaction breakdowns of real websites
DESIGN.md             design language: colour, type, lines & grid, layout, pages
```

To add an interaction, call `IX.add({ name, desc, controls, build(stage, P, api) })` in a file under `js/demos/` (and add the file to `index.html` and `embed.html`). A new file outside the series needs an entry in `LIB` in `js/catalog.js` to get a collection name. Add `section`, `stack` and `thought` to group it under a named header and explain it. The header of `js/core.js` describes the format. A card that paints its own paper can also return `snapClear()`: it redraws one frame without the paper and returns a function that puts it back, so its PNG comes out transparent (Liquid glass does this).

This repo is updated once a month. If you have a suggestion, email workdesk.avishek@gmail.com and I'll be happy to add it with a shoutout.
