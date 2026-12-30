<p align="center">
  <img src="public/icon.png" alt="Laser Kit" width="128" height="128" />
</p>

<h1 align="center">Laser Kit — CAM Suite for Laser & CNC</h1>

<p align="center">
  <strong>All-in-one offline desktop & web CAD/CAM toolkit for laser cutting, engraving, and CNC relief carving.</strong><br/>
  1:1 metric exports (SVG, AutoCAD R12 DXF, 16-bit PNG, watertight Binary STL, ZIP) · Interactive Three.js 3D previews · Bilingual (ES / EN).
</p>

<p align="center">
  Creado con 💜 por <strong>Javier Bayón</strong> (<a href="https://github.com/itsjbayon">@itsjbayon</a> at GitHub)
</p>

---

## ✨ Modules Included

### Phase 1 — Basics
- **Kerf & Tolerance Gauge**: Graduated slot comb generator (`0.02–0.10 mm` steps) to measure exact board thickness and press-fit laser kerf.
- **Living Hinge Generator**: Parametric kerf-bending hinges (straight, honeycomb, wave, diamond) with automatic bend radius calculation.
- **Image to ASCII / Raster Art**: High-contrast ASCII vector art, halftone dots, and solid block rasters for fast laser engraving.

### Phase 2 — 2D & 3D Parametric
- **Box Studio 3D**: Interactive Three.js 3D parametric box designer with 100% orthogonal finger joints, kerf compensation, **8 animated lid types**, integrated egg-crate dividers, realistic materials with charred laser edges, exploded/flat assembly (`0%–100%`), 3D CAD dimensions, Blueprint X-Ray mode, and optimized 2D cut sheet export.
- **Puzzle Generator (2D + 3D)**: C1 cubic Bézier jigsaw puzzles with kerf compensation, optional outer tray frame with thumb notch, and interactive **Three.js 3D preview** (wood/acrylic/photo UV finishes + click-to-lift pieces).
- **PNG to SVG (Potrace Vectorizer)**: Authentic **Potrace** bitmap-to-vector engine (same algorithm as Inkscape) exporting compound `evenodd` paths with **Red fill (`#ef4444`) + `0.125 mm` Blue cut border (`#2563eb`)** directly out of the box.

### Phase 3 — Vector Stencils
- **Stencil Maker**: Client-side photo-to-stencil generator with 1, 2, or 3 spray layers, automatic 3-hole asymmetric registration, material presets (*Mylar, Cardstock, Vinyl, Plywood 3 mm, Acrylic 3 mm*), shortest-path auto-bridging + anti-flex secondary bridges, `one piece ✓` connectivity verification, and **ZIP** + **All-in-1 LightBurn sheet** export.

### Phase 4 — Advanced 3D
- **Parametric Wall Art**: Architectural 3D sliced wood wave sculptures (parallel contoured ribs + 2 slotted kerf-compensated backer rails) with gallery lighting preview and photo-to-relief mode.
- **Layered Slicer (STL / OBJ)**: Imports Binary/ASCII `.stl` and `.obj` 3D meshes, slices them into flat layers at exact material thickness along X/Y/Z with verified alignment dowel holes, layer numbering, and 3D slice-by-slice inspection.

### Extra — For CNC
- **Image to Heightmap**: Generates true **16-bit Grayscale PNG** heightmaps (65,536 elevation levels, normal & inverted) and **watertight Binary STL** 3D relief meshes ready for Carveco, Vectric VCarve/Aspire, Fusion 360, Easel, and LightBurn 3D.

### Phase 5 — True-Shape Nesting Pro
- **Nesting Maker Pro (v2.0.1 FFT Raster Engine)**: Pure-JS 2D FFT cross-correlation sheet nesting with automatic hierarchical hole topology, **intelligent Hole-Packing** (nests smaller parts inside cutouts of frames/rings), zero-overlap continuous Euclidean verification, multi-SVG/DXF cumulative loading, multi-sheet overflow, offcut measurement, and 1:1 SVG / DXF / ZIP export.

---

## 🎨 CAM Color Standard

| Operation | SVG Color | DXF R12 Layer | AutoCAD ACI |
| :--- | :---: | :---: | :---: |
| **Cut / Corte** | `#2563eb` (Blue) | `CUT` | `5` |
| **Engrave / Grabado** | `#ef4444` (Red) | `ENGRAVE` | `1` |
| **Score / Marcado** | `#a855f7` (Magenta) | `SCORE` | `6` |

---

## 🚀 Development & Build

```bash
# Install dependencies
npm install

# Run Vite web dev server
npm run dev

# Build production web bundle
npm run build

# Build standalone Windows portable executable (.exe)
npm run electron:build:portable
```

---

## 🌐 Free Web Deployment (0 €/month)

Laser Kit runs **100% client-side in the browser** (no backend server required):

- **GitHub Pages (Automatic):** Push this repository to GitHub (`main` branch), then go to **Settings → Pages → Source: GitHub Actions**. The included `.github/workflows/deploy-pages.yml` workflow builds and publishes the live web app automatically on every push.
- **Vercel / Cloudflare Pages / Netlify:** Import the repository directly with build command `npm run build` and output directory `dist`.

---

## 📄 License & Credits

MIT License — Copyright (c) 2026 Javier Bayón.

**Creado con 💜 por Javier Bayón ([@itsjbayon](https://github.com/itsjbayon) at GitHub)**
