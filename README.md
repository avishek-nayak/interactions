# Interactions

A library of 130 web interactions you can try in the browser: 112 in the main library and 18 GSAP / Three.js builds in the **xyz** section. Open `index.html` (or the GitHub Pages site) and press play on any card.

## Layout

- **Navigation:** the name on the left, a search icon on the right. Click the icon (or press `/` or `Ctrl/Cmd + K`) and a search field opens in the nav bar. Cards and index rows that don't match hide as you type. Search tolerates typos ("sprng" finds "spring"); Esc clears it.
- **Left panel:** every interaction in one numbered list. The main library has no categories; the xyz section has its own header.
- **Middle canvas:** a grid of 3 or 4 columns (4 when there is room) and as many rows as needed. Each card has a play button, and nothing moves until you press it. Only one interaction plays at a time.
- **Right panel:** the selected interaction's details, its extra controls (when it has any) and live values. xyz cards also show a **Thought** block: the idea, how it works and the detail behind it.
- Both side panels collapse to a thin rail; the choice is remembered.

## xyz section

18 builds that answer "what can you build with GSAP and Three.js?":

- **GSAP:** Text choreographer (SplitText), Layout morph (Flip), Inertia dial (Draggable + Inertia), Ease designer (CustomEase), Shape morph (MorphSVG + DrawSVG), Scroll route (ScrollTrigger + MotionPath), Gesture slides (Observer), Dock magnification (quickTo), Radial menu, Path editor (Draggable + MotionPath), Animate along a path (MotionPath + MorphSVG) and Responsive animation (matchMedia + context).
- **Three.js + GSAP:** Exploded axonometric, Ripple city, Particle morph, Ring gallery, Camera walk and Wire globe.

GSAP 3.13 (with its free plugins) and Three.js r180 load from jsDelivr the first time an xyz card is built, so they need an internet connection. The rest of the library uses no libraries.

## Files

```
index.html            page shell
css/style.css         layout, grid lines, controls, search, sections
fonts/Fragmentcore.otf
js/core.js            registry + shared helpers (loop, canvas, pointer, springs, FLIP, icons)
js/app.js             index, canvas, right panel, play/stop, search, sections
js/demos/*.js         the interactions, one IX.add({...}) each (11-xyz.js is the xyz section)
teardowns/            interaction breakdowns of real websites
DESIGN.md             design language: colour, type, lines & grid, layout
```

To add an interaction, call `IX.add({ name, desc, controls, build(stage, P, api) })` in a file under `js/demos/`. Add `section`, `stack` and `thought` to group it under a named header and explain it. The header of `js/core.js` describes the format.

This repo is updated once a month. If you have a suggestion, email workdesk.avishek@gmail.com and I'll be happy to add it with a shoutout.
