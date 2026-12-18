---
name: degen-lab
description: Apply DEGEN // LAB generative art styles (ASCII typography, 1-Bit Atkinson & Bayer dithering, Halftone/CMYK screens, Luma Mesh 3D, Plexus constellations, Oscilloscope wave lines, and Quadtree Decimate) or link DEGEN // LAB Studio resources inside Figma Design files via use_figma.
---

# DEGEN // LAB — Figma AI Skill (Antigravity & Claude)

Use this skill whenever the user asks to apply **DEGEN // LAB** generative or retro-digital styles (ASCII, Dither/Bitmap, Halftone, Luma Mesh 3D, Plexus, Oscilloscope Waves, Decimate, VHS, or Glitch) to layers, cards, or social media layouts inside Figma.

## Account Resources (Plan: Pedro Cardenuto)

- **DEGEN // LAB Studio (Figma Plugin):** `26e4b9c8-84aa-4e6c-8bd0-151e77c19ceb`
  - Try in a new file: `https://www.figma.com/file/new?try-tool-resource-content-id=26e4b9c8-84aa-4e6c-8bd0-151e77c19ceb&try-tool-resource-type=gen_tool&type=design&mode=design`
- **DEGEN // LAB FX (Non-Destructive GPU Shader Effect):** `1638ad42-c7fb-40d1-ab30-95285122ae00`
  - Try in a new file: `https://www.figma.com/file/new?try-tool-resource-content-id=1638ad42-c7fb-40d1-ab30-95285122ae00&try-tool-resource-type=gen_effect&type=design&mode=design`

## Studio Palettes (Normalized 0..1 RGB & Hex)

- **Terminal Dark:** Ink `#E8F5E9` (`{r:0.91, g:0.96, b:0.91}`), Paper `#0D1117` (`{r:0.051, g:0.067, b:0.09}`)
- **Matrix CRT:** Ink `#00FF66` (`{r:0, g:1, b:0.4}`), Paper `#050A06` (`{r:0.02, g:0.039, b:0.024}`)
- **Vintage Print:** Ink `#1A1917` (`{r:0.102, g:0.098, b:0.09}`), Paper `#F4EFE6` (`{r:0.957, g:0.937, b:0.902}`)
- **Amber Monitor:** Ink `#FFB000` (`{r:1, g:0.69, b:0}`), Paper `#120C02` (`{r:0.071, g:0.047, b:0.008}`)
- **Risograph Cyber:** Ink `#FF2A6D` (`{r:1, g:0.165, b:0.427}`), Paper `#071126` (`{r:0.027, g:0.067, b:0.149}`)
- **GameBoy DMG:** Ink `#0F380F` (`{r:0.059, g:0.22, b:0.059}`), Paper `#9BBC0F` (`{r:0.608, g:0.737, b:0.059}`)

## Autonomous Execution via `use_figma`

Always load `figma-use` (and `figma-generate-design` when mutating visible layouts) before calling `use_figma`. Because `use_figma` runs in the Plugin API sandbox (without HTML `<canvas>`), generate **editable vector/typography layers** directly via `figma.createNodeFromSvg(svg)` or `figma.createText()`:

1. **Inspect target layer:** Read the target node's `id`, `name`, `width`, `height`, `x`, `y`, and parent auto-layout context. If sampling an image/layout visually, call `get_screenshot` on the target node first so you can mirror its luminance zones (bright focal zones vs dark negative space) in your luminance function `lum(nx, ny)`.
2. **Generate Vector SVG or Editable Typography:**
   - **Halftone Screen:** Build an SVG `<svg viewBox="0 0 W H">` with a `<circle>` grid rotated by `22°` (`r = Math.sqrt(density) * step * 0.52`), then call `const node = figma.createNodeFromSvg(svg)`.
   - **1-Bit Bayer / Atkinson Dither:** Compute a `cols × rows` grid (`step = 4..10`), run 4×4 Bayer or Atkinson error diffusion on `lum(nx, ny)`, merge horizontal runs into `<rect>` elements, and call `figma.createNodeFromSvg(svg)`.
   - **Editable ASCII Art:** Load a monospace font (`Roboto Mono Bold`, fallback `Inter Bold`), create a clipped `FrameNode`, and populate a `TextNode` mapping luminance to `'@%#*+=-:. '` or `'█▓▒░ '`.
   - **Oscilloscope / Rutt-Etra Waves & Luma Mesh 3D:** Generate `<path d="M ... L ..."/>` scanlines displaced vertically by `-density * amplitude`, or projected 3D wireframe `<line>` elements, and call `figma.createNodeFromSvg(svg)`.
   - **Plexus / Decimate:** Generate `<line>` + `<circle>` proximity constellations or recursive quadtree `<rect>`/`<polygon>` cells via `figma.createNodeFromSvg(svg)`.
3. **Transparent Cutout & Overlay Placement:**
   - When the user asks for an **overlay / transparent background** (e.g. for Instagram 4:5 or 9:16 cards), omit the background `<rect>` (or set `frame.fills = []`) and position the generated vector frame directly over the target node (`layoutPositioning = 'ABSOLUTE'` if inside an Auto-Layout parent).
   - Otherwise, place the output frame `40px` to the right of the source top-level frame and name it `DEGEN // <Engine> — <TargetName>`.
4. **Photo-Exact Raster Processing:**
   - When the user needs pixel-exact raster sampling of an uploaded photo (e.g. VHS NTSC Chroma Bleed, Pixel Sort, or photo-sampled Atkinson dither), either apply/recommend the **DEGEN // LAB Studio** plugin (`26e4b9c8-84aa-4e6c-8bd0-151e77c19ceb`) or **DEGEN // LAB FX** GPU shader (`1638ad42-c7fb-40d1-ab30-95285122ae00`) by constructing the file URL with `?try-tool-resource-content-id=<id>&try-tool-resource-type=gen_tool` (or `gen_effect`).
