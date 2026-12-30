/**
 * Stencil Maker Pro — Client-Side Photo-to-Stencil & Multi-Layer Auto-Bridging Engine
 *
 * Inspired by LaserBurnAI Stencil Maker, enhanced with Laser Kit CAM standards:
 * - Image upload (drag/drop, click, Ctrl+V paste) + 5 high-contrast artistic samples
 * - 1, 2, or 3 spray-paint layers with 3 asymmetric corner registration holes
 * - Material-first physical constraints (Mylar, Cardstock, Vinyl, Plywood 3mm, Acrylic 3mm)
 * - Organic smoothing, Otsu auto-thresholding + manual offset, connected-component despeckling
 * - Exact shortest-path straight bridging + anti-flex secondary bridges for large islands
 * - Connectivity verification guaranteeing "one piece ✓"
 * - Marching Squares + RDP + Chaikin vectorization
 * - 1:1 metric mm exports: Laser Cut SVG (Blue CAM), Printable SVG, AutoCAD R12 DXF (ACI 5 Blue), PNG
 */

import { DxfDocument } from '../../utils/dxfExporter.js';
import { buildLaserSvgDocument } from '../../utils/svgExporter.js';

// ============================================================================
// 1. MATERIAL PRESETS & BUILT-IN SAMPLES
// ============================================================================

export const STENCIL_MATERIALS = [
  {
    id: 'mylar',
    name: 'Mylar',
    nameEn: 'Mylar',
    minFeatureMm: 0.8,
    bridgeWidthMm: 1.5,
    desc: 'Plantillas reutilizables de spray (film 0.1–0.25 mm)',
    descEn: 'Reusable spray stencils (0.1–0.25 mm film)',
  },
  {
    id: 'cardstock',
    name: 'Cartulina',
    nameEn: 'Cardstock',
    minFeatureMm: 1.0,
    bridgeWidthMm: 2.0,
    desc: 'Plotter de corte, cúter o plantillas de un uso',
    descEn: 'Cutting plotter, craft knife, or single-use stencils',
  },
  {
    id: 'vinyl',
    name: 'Vinilo',
    nameEn: 'Vinyl',
    minFeatureMm: 0.6,
    bridgeWidthMm: 1.2,
    desc: 'Vinilo adhesivo de máscara; pelado de detalle fino',
    descEn: 'Adhesive mask vinyl; fine-detail weeding',
  },
  {
    id: 'plywood',
    name: 'Madera 3 mm',
    nameEn: 'Plywood 3 mm',
    minFeatureMm: 1.5,
    bridgeWidthMm: 3.0,
    desc: 'Contrachapado o MDF cortado a láser; puentes rígidos',
    descEn: 'Laser-cut plywood or MDF; rigid bridges',
  },
  {
    id: 'acrylic',
    name: 'Acrílico 3 mm',
    nameEn: 'Acrylic 3 mm',
    minFeatureMm: 1.2,
    bridgeWidthMm: 2.5,
    desc: 'Metacrilato rígido cortado a láser y plantillas técnicas',
    descEn: 'Laser-cut rigid acrylic and technical templates',
  },
];

export const STENCIL_SAMPLES = [
  { id: 'skull',   name: 'Calavera', nameEn: 'Skull' },
  { id: 'wolf',    name: 'Lobo',     nameEn: 'Wolf' },
  { id: 'woman',   name: 'Retrato',  nameEn: 'Portrait' },
  { id: 'owl',     name: 'Búho',     nameEn: 'Owl' },
  { id: 'rose',    name: 'Rosa',     nameEn: 'Rose' },
];

/**
 * Generates high-contrast artistic grayscale sample images on an offscreen canvas
 * with genuine midtones so 1, 2, and 3-layer stencils all shine immediately.
 */
export function generateSampleImageDataUrl(sampleId = 'skull', size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const s = size / 512;

  if (sampleId === 'skull') {
    // Rich shaded skull on dramatic dark backdrop (high-impact stencil classic)
    ctx.fillStyle = '#0e0e11';
    ctx.fillRect(0, 0, size, size);

    // Cranium main dome (bright bone with radial shading)
    const domeGrad = ctx.createRadialGradient(290 * s, 180 * s, 20 * s, 256 * s, 210 * s, 195 * s);
    domeGrad.addColorStop(0, '#ffffff');
    domeGrad.addColorStop(0.55, '#dcd9d0');
    domeGrad.addColorStop(0.82, '#7d7a72');
    domeGrad.addColorStop(1, '#121215');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.ellipse(256 * s, 215 * s, 155 * s, 165 * s, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Cheekbones & maxilla
    ctx.fillStyle = '#e5e2da';
    ctx.beginPath();
    ctx.moveTo(128 * s, 255 * s);
    ctx.quadraticCurveTo(132 * s, 355 * s, 188 * s, 385 * s);
    ctx.lineTo(324 * s, 385 * s);
    ctx.quadraticCurveTo(380 * s, 355 * s, 384 * s, 255 * s);
    ctx.closePath();
    ctx.fill();

    // Left shadow side of cranium for artistic chiaroscuro
    const shadowGrad = ctx.createLinearGradient(95 * s, 0, 260 * s, 0);
    shadowGrad.addColorStop(0, 'rgba(10,10,12,0.92)');
    shadowGrad.addColorStop(0.55, 'rgba(10,10,12,0.55)');
    shadowGrad.addColorStop(1, 'rgba(10,10,12,0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(225 * s, 225 * s, 145 * s, 170 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jaw / Mandible
    ctx.fillStyle = '#cfc9be';
    ctx.beginPath();
    ctx.moveTo(180 * s, 382 * s);
    ctx.quadraticCurveTo(192 * s, 458 * s, 256 * s, 466 * s);
    ctx.quadraticCurveTo(322 * s, 458 * s, 336 * s, 382 * s);
    ctx.closePath();
    ctx.fill();

    // Deep Eye Sockets
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.ellipse(196 * s, 252 * s, 44 * s, 37 * s, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(314 * s, 252 * s, 44 * s, 37 * s, -0.12, 0, Math.PI * 2);
    ctx.fill();

    // Eye rim highlights (creates classic floating islands bridged neatly)
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.arc(314 * s, 252 * s, 46 * s, -0.8, 1.4);
    ctx.stroke();

    // Nasal Cavity (inverted heart)
    ctx.fillStyle = '#0a0a0c';
    ctx.beginPath();
    ctx.moveTo(256 * s, 286 * s);
    ctx.quadraticCurveTo(282 * s, 330 * s, 272 * s, 344 * s);
    ctx.quadraticCurveTo(256 * s, 334 * s, 240 * s, 344 * s);
    ctx.quadraticCurveTo(230 * s, 330 * s, 256 * s, 286 * s);
    ctx.fill();

    // Cheek hollow shadows
    ctx.fillStyle = '#18181c';
    ctx.beginPath();
    ctx.ellipse(158 * s, 348 * s, 24 * s, 34 * s, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(354 * s, 348 * s, 22 * s, 32 * s, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Teeth row
    ctx.fillStyle = '#0d0d10';
    ctx.fillRect(192 * s, 372 * s, 128 * s, 46 * s);
    ctx.fillStyle = '#f5f3ee';
    for (let i = 0; i < 6; i++) {
      const tx = (198 + i * 20) * s;
      ctx.beginPath();
      ctx.roundRect(tx, 374 * s, 15 * s, 20 * s, 4 * s);
      ctx.roundRect(tx + 1 * s, 398 * s, 13 * s, 18 * s, 4 * s);
      ctx.fill();
    }
  } else if (sampleId === 'wolf') {
    // High-contrast artistic wolf head portrait
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, 0, size, size);

    // Outer fur silhouette
    const furGrad = ctx.createRadialGradient(256 * s, 256 * s, 50 * s, 256 * s, 256 * s, 210 * s);
    furGrad.addColorStop(0, '#787878');
    furGrad.addColorStop(0.6, '#262626');
    furGrad.addColorStop(1, '#0c0c0c');
    ctx.fillStyle = furGrad;
    ctx.beginPath();
    ctx.moveTo(110 * s, 80 * s);   // Left ear tip
    ctx.lineTo(185 * s, 145 * s);
    ctx.lineTo(256 * s, 125 * s);
    ctx.lineTo(327 * s, 145 * s);
    ctx.lineTo(402 * s, 80 * s);   // Right ear tip
    ctx.lineTo(420 * s, 235 * s);
    ctx.lineTo(445 * s, 315 * s);
    ctx.lineTo(360 * s, 415 * s);
    ctx.lineTo(256 * s, 455 * s);
    ctx.lineTo(152 * s, 415 * s);
    ctx.lineTo(67 * s, 315 * s);
    ctx.lineTo(92 * s, 235 * s);
    ctx.closePath();
    ctx.fill();

    // Inner ear bright patches
    ctx.fillStyle = '#e5e5e5';
    ctx.beginPath();
    ctx.moveTo(126 * s, 114 * s); ctx.lineTo(165 * s, 152 * s); ctx.lineTo(132 * s, 185 * s); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(386 * s, 114 * s); ctx.lineTo(347 * s, 152 * s); ctx.lineTo(380 * s, 185 * s); ctx.closePath(); ctx.fill();

    // White facial mask & snout bridge
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath();
    ctx.moveTo(256 * s, 165 * s);
    ctx.quadraticCurveTo(335 * s, 185 * s, 375 * s, 295 * s);
    ctx.quadraticCurveTo(325 * s, 400 * s, 256 * s, 428 * s);
    ctx.quadraticCurveTo(187 * s, 400 * s, 137 * s, 295 * s);
    ctx.quadraticCurveTo(177 * s, 185 * s, 256 * s, 165 * s);
    ctx.fill();

    // Dark forehead blaze & eye masks
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.moveTo(256 * s, 152 * s);
    ctx.lineTo(286 * s, 215 * s);
    ctx.lineTo(256 * s, 275 * s);
    ctx.lineTo(226 * s, 215 * s);
    ctx.closePath();
    ctx.fill();

    // Piercing eyes
    ctx.fillStyle = '#090909';
    ctx.beginPath();
    ctx.ellipse(196 * s, 248 * s, 26 * s, 14 * s, 0.25, 0, Math.PI * 2);
    ctx.ellipse(316 * s, 248 * s, 26 * s, 14 * s, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(198 * s, 247 * s, 7 * s, 0, Math.PI * 2);
    ctx.arc(314 * s, 247 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();

    // Nose & muzzle
    ctx.fillStyle = '#0a0a0a';
    ctx.beginPath();
    ctx.moveTo(222 * s, 332 * s);
    ctx.quadraticCurveTo(256 * s, 318 * s, 290 * s, 332 * s);
    ctx.quadraticCurveTo(278 * s, 368 * s, 256 * s, 376 * s);
    ctx.quadraticCurveTo(234 * s, 368 * s, 222 * s, 332 * s);
    ctx.fill();
    // Mouth line
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 8 * s;
    ctx.beginPath();
    ctx.moveTo(256 * s, 374 * s);
    ctx.lineTo(256 * s, 396 * s);
    ctx.moveTo(212 * s, 392 * s);
    ctx.quadraticCurveTo(256 * s, 412 * s, 300 * s, 392 * s);
    ctx.stroke();
  } else if (sampleId === 'woman') {
    // High-contrast dramatic pop-art / chiaroscuro portrait
    ctx.fillStyle = '#f4f4f4';
    ctx.fillRect(0, 0, size, size);

    // Sweeping dark hair silhouette
    ctx.fillStyle = '#111114';
    ctx.beginPath();
    ctx.ellipse(256 * s, 255 * s, 170 * s, 200 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(92 * s, 250 * s, 328 * s, 240 * s);

    // Illuminated face profile
    const faceGrad = ctx.createLinearGradient(165 * s, 140 * s, 355 * s, 380 * s);
    faceGrad.addColorStop(0, '#ffffff');
    faceGrad.addColorStop(0.55, '#dcdcdc');
    faceGrad.addColorStop(0.85, '#686868');
    faceGrad.addColorStop(1, '#181818');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.ellipse(256 * s, 256 * s, 108 * s, 144 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Neck & collar
    ctx.fillStyle = '#d4d4d4';
    ctx.fillRect(216 * s, 378 * s, 80 * s, 90 * s);

    // Hair bangs sweeping over forehead
    ctx.fillStyle = '#111114';
    ctx.beginPath();
    ctx.moveTo(140 * s, 120 * s);
    ctx.quadraticCurveTo(250 * s, 195 * s, 375 * s, 165 * s);
    ctx.lineTo(375 * s, 85 * s);
    ctx.lineTo(140 * s, 85 * s);
    ctx.closePath();
    ctx.fill();

    // Sunglasses (bold stencil favorite!)
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.roundRect(160 * s, 215 * s, 86 * s, 56 * s, 18 * s);
    ctx.roundRect(266 * s, 215 * s, 86 * s, 56 * s, 18 * s);
    ctx.fill();
    ctx.fillRect(242 * s, 230 * s, 28 * s, 12 * s);
    // White reflections in lenses
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(175 * s, 226 * s); ctx.lineTo(205 * s, 226 * s); ctx.lineTo(185 * s, 260 * s); ctx.lineTo(170 * s, 260 * s); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(281 * s, 226 * s); ctx.lineTo(311 * s, 226 * s); ctx.lineTo(291 * s, 260 * s); ctx.lineTo(276 * s, 260 * s); ctx.closePath(); ctx.fill();

    // Nose shadow & bold lips
    ctx.fillStyle = '#222225';
    ctx.beginPath();
    ctx.moveTo(258 * s, 266 * s); ctx.lineTo(268 * s, 314 * s); ctx.lineTo(244 * s, 314 * s); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(216 * s, 344 * s);
    ctx.quadraticCurveTo(238 * s, 326 * s, 256 * s, 336 * s);
    ctx.quadraticCurveTo(274 * s, 326 * s, 296 * s, 344 * s);
    ctx.quadraticCurveTo(256 * s, 372 * s, 216 * s, 344 * s);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(236 * s, 342 * s, 40 * s, 5 * s);
  } else if (sampleId === 'owl') {
    ctx.fillStyle = '#f6f6f6';
    ctx.fillRect(0, 0, size, size);

    // Body & head
    ctx.fillStyle = '#1a1a1d';
    ctx.beginPath();
    ctx.ellipse(256 * s, 310 * s, 145 * s, 165 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(256 * s, 180 * s, 128 * s, 108 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Ear tufts
    ctx.beginPath();
    ctx.moveTo(148 * s, 130 * s); ctx.lineTo(120 * s, 58 * s); ctx.lineTo(205 * s, 100 * s); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(364 * s, 130 * s); ctx.lineTo(392 * s, 58 * s); ctx.lineTo(307 * s, 100 * s); ctx.closePath(); ctx.fill();

    // Eye discs (white rings creating classic islands!)
    ctx.fillStyle = '#eeeeee';
    ctx.beginPath();
    ctx.arc(204 * s, 178 * s, 54 * s, 0, Math.PI * 2);
    ctx.arc(308 * s, 178 * s, 54 * s, 0, Math.PI * 2);
    ctx.fill();

    // Pupils
    ctx.fillStyle = '#0c0c0e';
    ctx.beginPath();
    ctx.arc(204 * s, 178 * s, 28 * s, 0, Math.PI * 2);
    ctx.arc(308 * s, 178 * s, 28 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(213 * s, 169 * s, 9 * s, 0, Math.PI * 2);
    ctx.arc(317 * s, 169 * s, 9 * s, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.fillStyle = '#6e6e74';
    ctx.beginPath();
    ctx.moveTo(256 * s, 198 * s); ctx.lineTo(278 * s, 232 * s); ctx.lineTo(256 * s, 262 * s); ctx.lineTo(234 * s, 232 * s); ctx.closePath(); ctx.fill();

    // Chest feather pattern
    ctx.fillStyle = '#dcdcdc';
    for (let row = 0; row < 4; row++) {
      for (let col = -2; col <= 2; col++) {
        const fx = 256 * s + col * 42 * s + (row % 2) * 20 * s;
        const fy = 305 * s + row * 38 * s;
        if (Math.hypot(fx - 256 * s, (fy - 340 * s) * 0.9) < 118 * s) {
          ctx.beginPath();
          ctx.arc(fx, fy, 15 * s, 0, Math.PI);
          ctx.fill();
        }
      }
    }
  } else {
    // 'rose' — Botanical layered rose with dark petals & shaded leaves
    ctx.fillStyle = '#f6f6f6';
    ctx.fillRect(0, 0, size, size);

    // Stem & leaves
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 18 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(256 * s, 270 * s);
    ctx.quadraticCurveTo(235 * s, 380 * s, 265 * s, 475 * s);
    ctx.stroke();

    ctx.fillStyle = '#2a2a2f';
    ctx.beginPath(); ctx.ellipse(175 * s, 365 * s, 68 * s, 30 * s, -0.45, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(335 * s, 395 * s, 68 * s, 30 * s, 0.45, 0, Math.PI * 2); ctx.fill();

    // Outer petals (midtone + dark outline)
    const cx = 256 * s, cy = 205 * s;
    for (let ring = 4; ring >= 1; ring--) {
      const count = 5 + ring;
      const rad = ring * 34 * s;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * 0.4;
        const px = cx + Math.cos(a) * rad * 0.68;
        const py = cy + Math.sin(a) * rad * 0.68;
        ctx.fillStyle = ring % 2 === 0 ? '#161619' : '#6c6c72';
        ctx.beginPath();
        ctx.ellipse(px, py, rad * 0.62, rad * 0.44, a + Math.PI / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f5f5f5';
        ctx.lineWidth = 7 * s;
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#111114';
    ctx.beginPath();
    ctx.arc(cx, cy, 24 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas.toDataURL('image/png');
}

// ============================================================================
// 2. FAST IMAGE PROCESSING & OTSU THRESHOLDING
// ============================================================================

/**
 * Separable box blur (2 passes approximates Gaussian cleanly in O(W*H))
 */
function smoothGrayscale(src, w, h, radius) {
  if (radius < 1) return new Float32Array(src);
  const r = Math.round(radius);
  let cur = new Float32Array(src);
  let tmp = new Float32Array(w * h);

  for (let pass = 0; pass < 2; pass++) {
    // Horizontal pass
    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      let sum = 0;
      let cnt = 0;
      for (let x = 0; x <= Math.min(r, w - 1); x++) {
        sum += cur[rowOff + x];
        cnt++;
      }
      for (let x = 0; x < w; x++) {
        tmp[rowOff + x] = sum / cnt;
        const addX = x + r + 1;
        const remX = x - r;
        if (addX < w) { sum += cur[rowOff + addX]; cnt++; }
        if (remX >= 0) { sum -= cur[rowOff + remX]; cnt--; }
      }
    }
    // Vertical pass
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let y = 0; y <= Math.min(r, h - 1); y++) {
        sum += tmp[y * w + x];
        cnt++;
      }
      for (let y = 0; y < h; y++) {
        cur[y * w + x] = sum / cnt;
        const addY = y + r + 1;
        const remY = y - r;
        if (addY < h) { sum += tmp[addY * w + x]; cnt++; }
        if (remY >= 0) { sum -= tmp[remY * w + x]; cnt--; }
      }
    }
  }
  return cur;
}

/**
 * Computes optimal Otsu threshold [0..255]
 */
function computeOtsuThreshold(gray) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(gray[i])));
    hist[v]++;
  }
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestT = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      bestT = t;
    }
  }
  return bestT;
}

/**
 * Removes tiny disconnected components of `targetVal` smaller than `minArea`
 */
function despeckleMask(mask, w, h, targetVal, minArea) {
  if (minArea <= 1) return;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const flipVal = targetVal === 1 ? 0 : 1;

  for (let i = 0; i < w * h; i++) {
    if (mask[i] !== targetVal || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    let touchesBorder = false;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touchesBorder = true;

      if (x + 1 < w) { const n = idx + 1; if (mask[n] === targetVal && !visited[n]) { visited[n] = 1; queue[tail++] = n; } }
      if (x - 1 >= 0) { const n = idx - 1; if (mask[n] === targetVal && !visited[n]) { visited[n] = 1; queue[tail++] = n; } }
      if (y + 1 < h) { const n = idx + w; if (mask[n] === targetVal && !visited[n]) { visited[n] = 1; queue[tail++] = n; } }
      if (y - 1 >= 0) { const n = idx - w; if (mask[n] === targetVal && !visited[n]) { visited[n] = 1; queue[tail++] = n; } }
    }

    if (!touchesBorder && tail < minArea) {
      for (let k = 0; k < tail; k++) {
        mask[queue[k]] = flipVal;
      }
    }
  }
}

/**
 * 3x3 majority filter to clean jagged 1px stair-steps without shrinking shapes
 */
function smoothBinaryMask(mask, w, h, framePx) {
  const out = new Uint8Array(mask);
  const xMin = Math.max(1, framePx);
  const xMax = Math.min(w - 2, w - 1 - framePx);
  const yMin = Math.max(1, framePx);
  const yMax = Math.min(h - 2, h - 1 - framePx);

  for (let y = yMin; y <= yMax; y++) {
    const r0 = (y - 1) * w;
    const r1 = y * w;
    const r2 = (y + 1) * w;
    for (let x = xMin; x <= xMax; x++) {
      const sum =
        mask[r0 + x - 1] + mask[r0 + x] + mask[r0 + x + 1] +
        mask[r1 + x - 1] + mask[r1 + x] + mask[r1 + x + 1] +
        mask[r2 + x - 1] + mask[r2 + x] + mask[r2 + x + 1];
      out[r1 + x] = sum >= 5 ? 1 : 0;
    }
  }
  return out;
}

// ============================================================================
// 3. SHORTEST-PATH ISLAND AUTO-BRIDGING + ANTI-FLEX SECONDARY BRIDGES
// ============================================================================

/**
 * Draws a thick straight bridge (material = 1) onto `mask` and `bridgeMask`
 */
function paintBridge(mask, bridgeMask, w, h, x0, y0, x1, y1, widthPx) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;
  const ux = dx / len;
  const uy = dy / len;
  // Extend slightly into both ends for watertight raster connectivity
  const sx = x0 - ux * 1.5;
  const sy = y0 - uy * 1.5;
  const ex = x1 + ux * 1.5;
  const ey = y1 + uy * 1.5;
  const r = Math.max(1.0, widthPx / 2);
  const r2 = r * r;

  const minX = Math.max(0, Math.floor(Math.min(sx, ex) - r - 1));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(sx, ex) + r + 1));
  const minY = Math.max(0, Math.floor(Math.min(sy, ey) - r - 1));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(sy, ey) + r + 1));

  const abx = ex - sx;
  const aby = ey - sy;
  const abLen2 = abx * abx + aby * aby;

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      let t = ((px - sx) * abx + (py - sy) * aby) / abLen2;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const cx = sx + t * abx;
      const cy = sy + t * aby;
      const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
      if (d2 <= r2) {
        const idx = py * w + px;
        if (mask[idx] === 0) {
          bridgeMask[idx] = 1;
        }
        mask[idx] = 1;
      }
    }
  }
}

/**
 * Computes Chamfer (10/14) multi-source distance field from `connected` pixels,
 * tracking the exact nearest `(srcX, srcY)` pixel in `connected`.
 */
function computeDistanceField(connected, w, h) {
  const INF = 1e9;
  const total = w * h;
  const dist = new Int32Array(total);
  const srcIdx = new Int32Array(total);
  dist.fill(INF);
  srcIdx.fill(-1);

  for (let i = 0; i < total; i++) {
    if (connected[i]) {
      dist[i] = 0;
      srcIdx[i] = i;
    }
  }

  // Forward pass (top-left -> bottom-right)
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      let d = dist[i];
      if (d === 0) continue;
      let s = srcIdx[i];

      if (x > 0 && dist[i - 1] + 10 < d) { d = dist[i - 1] + 10; s = srcIdx[i - 1]; }
      if (y > 0) {
        const up = i - w;
        if (dist[up] + 10 < d) { d = dist[up] + 10; s = srcIdx[up]; }
        if (x > 0 && dist[up - 1] + 14 < d) { d = dist[up - 1] + 14; s = srcIdx[up - 1]; }
        if (x + 1 < w && dist[up + 1] + 14 < d) { d = dist[up + 1] + 14; s = srcIdx[up + 1]; }
      }
      dist[i] = d;
      srcIdx[i] = s;
    }
  }

  // Backward pass (bottom-right -> top-left)
  for (let y = h - 1; y >= 0; y--) {
    const row = y * w;
    for (let x = w - 1; x >= 0; x--) {
      const i = row + x;
      let d = dist[i];
      if (d === 0) continue;
      let s = srcIdx[i];

      if (x + 1 < w && dist[i + 1] + 10 < d) { d = dist[i + 1] + 10; s = srcIdx[i + 1]; }
      if (y + 1 < h) {
        const dn = i + w;
        if (dist[dn] + 10 < d) { d = dist[dn] + 10; s = srcIdx[dn]; }
        if (x > 0 && dist[dn - 1] + 14 < d) { d = dist[dn - 1] + 14; s = srcIdx[dn - 1]; }
        if (x + 1 < w && dist[dn + 1] + 14 < d) { d = dist[dn + 1] + 14; s = srcIdx[dn + 1]; }
      }
      dist[i] = d;
      srcIdx[i] = s;
    }
  }

  return { dist, srcIdx };
}

/**
 * Finds all connected components of `mask === 1`.
 * Component 1 is guaranteed to be the outer stencil frame (seeded from (0,0)).
 */
function labelMaterialComponents(mask, w, h) {
  const labels = new Int32Array(w * h);
  const queue = new Int32Array(w * h);
  const components = []; // { id, pixels, boundary, minX, maxX, minY, maxY, cx, cy }
  let nextId = 1;

  const bfsFrom = (startIdx) => {
    const id = nextId++;
    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    labels[startIdx] = id;

    let minX = w, maxX = 0, minY = h, maxY = 0;
    let sumX = 0, sumY = 0;
    const boundary = [];

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      sumX += x;
      sumY += y;

      let isBound = false;
      if (x + 1 < w) {
        const n = idx + 1;
        if (mask[n] === 1) { if (!labels[n]) { labels[n] = id; queue[tail++] = n; } }
        else isBound = true;
      }
      if (x - 1 >= 0) {
        const n = idx - 1;
        if (mask[n] === 1) { if (!labels[n]) { labels[n] = id; queue[tail++] = n; } }
        else isBound = true;
      }
      if (y + 1 < h) {
        const n = idx + w;
        if (mask[n] === 1) { if (!labels[n]) { labels[n] = id; queue[tail++] = n; } }
        else isBound = true;
      }
      if (y - 1 >= 0) {
        const n = idx - w;
        if (mask[n] === 1) { if (!labels[n]) { labels[n] = id; queue[tail++] = n; } }
        else isBound = true;
      }
      if (isBound) boundary.push(idx);
    }

    const pixels = new Int32Array(tail);
    for (let k = 0; k < tail; k++) pixels[k] = queue[k];

    components.push({
      id,
      area: tail,
      pixels,
      boundary,
      minX, maxX, minY, maxY,
      cx: sumX / tail,
      cy: sumY / tail,
    });
  };

  // Seed outer frame first
  if (mask[0] === 1) bfsFrom(0);

  for (let i = 0; i < w * h; i++) {
    if (mask[i] === 1 && labels[i] === 0) {
      bfsFrom(i);
    }
  }

  return { labels, components };
}

/**
 * Connects ALL floating material islands to the outer frame via shortest straight bridges,
 * plus adds anti-flex secondary bridges on the opposite side of large islands.
 */
function autoBridgeLayerMask(mask, w, h, bridgeWidthPx, pxPerMm) {
  const bridgeMask = new Uint8Array(w * h);
  const bridges = [];

  const { components } = labelMaterialComponents(mask, w, h);
  if (components.length <= 1) {
    return {
      mask,
      bridgeMask,
      bridges,
      floatingCount: 0,
      bridgeCount: 0,
      isOnePiece: true,
    };
  }

  const floatingCount = components.length - 1;
  const connected = new Uint8Array(w * h);
  // Mark main frame component as connected
  for (let k = 0; k < components[0].pixels.length; k++) {
    connected[components[0].pixels[k]] = 1;
  }

  const remaining = components.slice(1);
  const largeDiagThresholdPx = Math.max(18 * pxPerMm, 26);

  // Iteratively link nearest unattached island to `connected` (Prim's MST)
  let safety = remaining.length + 5;
  while (remaining.length > 0 && safety-- > 0) {
    const { dist, srcIdx } = computeDistanceField(connected, w, h);

    // Find globally closest island & exact shortest bridge endpoints
    let bestIslandPos = -1;
    let bestDist = Infinity;
    let bestIslandIdx = -1;
    let bestTargetIdx = -1;

    for (let idxPos = 0; idxPos < remaining.length; idxPos++) {
      const comp = remaining[idxPos];
      const bnd = comp.boundary.length > 0 ? comp.boundary : comp.pixels;
      for (let b = 0; b < bnd.length; b++) {
        const pIdx = bnd[b];
        const d = dist[pIdx];
        if (d < bestDist && srcIdx[pIdx] >= 0) {
          bestDist = d;
          bestIslandPos = idxPos;
          bestIslandIdx = pIdx;
          bestTargetIdx = srcIdx[pIdx];
        }
      }
    }

    if (bestIslandPos === -1) break;

    const chosen = remaining.splice(bestIslandPos, 1)[0];
    const x0 = bestIslandIdx % w;
    const y0 = (bestIslandIdx - x0) / w;
    const x1 = bestTargetIdx % w;
    const y1 = (bestTargetIdx - x1) / w;

    paintBridge(mask, bridgeMask, w, h, x0, y0, x1, y1, bridgeWidthPx);
    bridges.push({ x0, y0, x1, y1, isSecondary: false });

    // Anti-flex secondary bridge for large islands (on the far side of centroid)
    const diag = Math.hypot(chosen.maxX - chosen.minX, chosen.maxY - chosen.minY);
    if (diag >= largeDiagThresholdPx && chosen.area > bridgeWidthPx * bridgeWidthPx * 6) {
      const vx = x0 - chosen.cx;
      const vy = y0 - chosen.cy;
      const vLen = Math.hypot(vx, vy) || 1;
      const bnd = chosen.boundary.length > 0 ? chosen.boundary : chosen.pixels;

      let secDist = Infinity;
      let secIslandIdx = -1;
      let secTargetIdx = -1;

      for (let b = 0; b < bnd.length; b++) {
        const pIdx = bnd[b];
        const px = pIdx % w;
        const py = (pIdx - px) / w;
        // Opposite hemisphere relative to first bridge
        const dot = ((px - chosen.cx) * vx + (py - chosen.cy) * vy) / vLen;
        if (dot < -diag * 0.15) {
          const d = dist[pIdx];
          if (d < secDist && srcIdx[pIdx] >= 0) {
            secDist = d;
            secIslandIdx = pIdx;
            secTargetIdx = srcIdx[pIdx];
          }
        }
      }

      // Only add anti-flex bridge if reasonably short (doesn't slice across entire image)
      if (secIslandIdx >= 0 && secDist <= Math.max(bestDist * 2.4, diag * 9.5)) {
        const sx0 = secIslandIdx % w;
        const sy0 = (secIslandIdx - sx0) / w;
        const sx1 = secTargetIdx % w;
        const sy1 = (secTargetIdx - sx1) / w;
        paintBridge(mask, bridgeMask, w, h, sx0, sy0, sx1, sy1, bridgeWidthPx);
        bridges.push({ x0: sx0, y0: sy0, x1: sx1, y1: sy1, isSecondary: true });
      }
    }

    // Merge chosen island + painted bridges into connected set
    for (let k = 0; k < chosen.pixels.length; k++) {
      connected[chosen.pixels[k]] = 1;
    }
    for (let i = 0; i < w * h; i++) {
      if (bridgeMask[i]) connected[i] = 1;
    }
  }

  // Final connectivity verification!
  const verify = labelMaterialComponents(mask, w, h);
  const isOnePiece = verify.components.length === 1;

  return {
    mask,
    bridgeMask,
    bridges,
    floatingCount,
    bridgeCount: bridges.length,
    isOnePiece,
  };
}

// ============================================================================
// 4. MARCHING SQUARES VECTORIZATION + RDP + CHAIKIN SMOOTHING
// ============================================================================

/**
 * Traces exact closed contours around every opening (`mask === 0`) using Marching Squares
 * on directed cell edges (guarantees zero duplicate or broken segments).
 */
function traceOpeningContours(mask, w, h, scaleToMm, detail) {
  // Build edge map: key = "x2,y2" (doubled coords for exact integer keys) -> next point
  // Cell (x, y) has corners: TL=(x,y), TR=(x+1,y), BR=(x+1,y+1), BL=(x,y+1)
  // Value is 1 if opening (mask === 0), 0 if material (mask === 1)
  const segments = new Map();

  const addSeg = (ax, ay, bx, by) => {
    const k = `${ax},${ay}`;
    if (!segments.has(k)) {
      segments.set(k, [[bx, by]]);
    } else {
      segments.get(k).push([bx, by]);
    }
  };

  for (let y = 0; y < h - 1; y++) {
    const r0 = y * w;
    const r1 = (y + 1) * w;
    for (let x = 0; x < w - 1; x++) {
      const tl = mask[r0 + x] === 0 ? 1 : 0;
      const tr = mask[r0 + x + 1] === 0 ? 1 : 0;
      const br = mask[r1 + x + 1] === 0 ? 1 : 0;
      const bl = mask[r1 + x] === 0 ? 1 : 0;
      const code = (tl << 3) | (tr << 2) | (br << 1) | bl;
      if (code === 0 || code === 15) continue;

      // Edge midpoints in doubled integer coords:
      // Top=(2x+1, 2y), Right=(2x+2, 2y+1), Bottom=(2x+1, 2y+2), Left=(2x, 2y+1)
      const T = [2 * x + 1, 2 * y];
      const R = [2 * x + 2, 2 * y + 1];
      const B = [2 * x + 1, 2 * y + 2];
      const L = [2 * x,     2 * y + 1];

      switch (code) {
        case 1:  addSeg(L[0], L[1], B[0], B[1]); break;
        case 2:  addSeg(B[0], B[1], R[0], R[1]); break;
        case 3:  addSeg(L[0], L[1], R[0], R[1]); break;
        case 4:  addSeg(R[0], R[1], T[0], T[1]); break;
        case 5:  addSeg(L[0], L[1], T[0], T[1]); addSeg(R[0], R[1], B[0], B[1]); break;
        case 6:  addSeg(B[0], B[1], T[0], T[1]); break;
        case 7:  addSeg(L[0], L[1], T[0], T[1]); break;
        case 8:  addSeg(T[0], T[1], L[0], L[1]); break;
        case 9:  addSeg(T[0], T[1], B[0], B[1]); break;
        case 10: addSeg(T[0], T[1], R[0], R[1]); addSeg(B[0], B[1], L[0], L[1]); break;
        case 11: addSeg(T[0], T[1], R[0], R[1]); break;
        case 12: addSeg(R[0], R[1], L[0], L[1]); break;
        case 13: addSeg(R[0], R[1], B[0], B[1]); break;
        case 14: addSeg(B[0], B[1], L[0], L[1]); break;
      }
    }
  }

  // Chain segments into closed loops
  const loops = [];
  const rdpTolPx = 0.65 + (1 - detail) * 0.9;

  for (const [startKey, nextList] of segments.entries()) {
    while (nextList.length > 0) {
      const [sx, sy] = startKey.split(',').map(Number);
      const pts = [[sx / 2, sy / 2]];
      let curr = nextList.pop();

      let guard = 50000;
      while (curr && guard-- > 0) {
        pts.push([curr[0] / 2, curr[1] / 2]);
        const ck = `${curr[0]},${curr[1]}`;
        if (ck === startKey) break;
        const arr = segments.get(ck);
        if (!arr || arr.length === 0) break;
        curr = arr.pop();
      }

      if (pts.length >= 4) {
        const simplified = simplifyClosedRdp(pts, rdpTolPx);
        if (simplified.length >= 3) {
          const smoothed = chaikinClosed(simplified, 1);
          loops.push(smoothed.map(([x, y]) => [x * scaleToMm, y * scaleToMm]));
        }
      }
    }
  }

  return loops;
}

function simplifyClosedRdp(pts, tol) {
  if (pts.length <= 4) return pts;
  const rdp = (arr) => {
    if (arr.length <= 2) return arr;
    const [x1, y1] = arr[0];
    const [x2, y2] = arr[arr.length - 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    let maxD = 0;
    let idx = 0;
    for (let i = 1; i < arr.length - 1; i++) {
      const d = Math.abs(dy * arr[i][0] - dx * arr[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol) {
      const left = rdp(arr.slice(0, idx + 1));
      const right = rdp(arr.slice(idx));
      return left.slice(0, -1).concat(right);
    }
    return [arr[0], arr[arr.length - 1]];
  };

  // Split closed loop in two halves at farthest point from pts[0]
  let farIdx = Math.floor(pts.length / 2);
  let maxDist = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > maxDist) { maxDist = d; farIdx = i; }
  }
  const h1 = rdp(pts.slice(0, farIdx + 1));
  const h2 = rdp(pts.slice(farIdx).concat([pts[0]]));
  return h1.slice(0, -1).concat(h2.slice(0, -1));
}

function chaikinClosed(pts, iterations = 1) {
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    const next = [];
    const n = cur.length;
    for (let i = 0; i < n; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % n];
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    cur = next;
  }
  return cur;
}

// ============================================================================
// 5. MAIN STENCIL PIPELINE (1, 2, OR 3 LAYERS)
// ============================================================================

export function buildPhotoStencil({
  imageElement,
  layerCount = 1,          // 1 | 2 | 3
  detail = 0.5,            // 0..1
  materialId = 'mylar',
  widthMm = 200,
  frameMm = 10,
  invert = false,
  thresholdOffset = 0,     // -6..+6
  bridgeWidthOverride = 0, // 0 = Auto (from material preset)
  lang = 'es',
}) {
  const isEn = lang === 'en';
  const tStart = performance.now();
  const mat = STENCIL_MATERIALS.find((m) => m.id === materialId) || STENCIL_MATERIALS[0];

  const natW = imageElement.naturalWidth || imageElement.width || 512;
  const natH = imageElement.naturalHeight || imageElement.height || 512;
  const aspect = natH / Math.max(1, natW);

  const totalWidthMm = Math.max(30, Math.min(3000, Number(widthMm) || 200));
  const safeFrameMm = Math.max(3, Math.min(40, Number(frameMm) || 10));
  const innerWidthMm = Math.max(15, totalWidthMm - safeFrameMm * 2);
  const innerHeightMm = innerWidthMm * aspect;
  const totalHeightMm = Number((innerHeightMm + safeFrameMm * 2).toFixed(1));

  // Choose balanced working resolution (~480px max dimension for instant <0.3s rebuild)
  const MAX_RES = 460;
  let innerW, innerH;
  if (natW >= natH) {
    innerW = MAX_RES;
    innerH = Math.max(48, Math.round(MAX_RES * aspect));
  } else {
    innerH = MAX_RES;
    innerW = Math.max(48, Math.round(MAX_RES / aspect));
  }

  const pxPerMm = innerW / innerWidthMm;
  const framePx = Math.max(6, Math.round(safeFrameMm * pxPerMm));
  const workW = innerW + framePx * 2;
  const workH = innerH + framePx * 2;
  const scaleToMm = totalWidthMm / workW;

  // Draw source image into offscreen canvas to extract grayscale
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = innerW;
  srcCanvas.height = innerH;
  const sCtx = srcCanvas.getContext('2d');
  // White fill behind transparent PNGs
  sCtx.fillStyle = '#ffffff';
  sCtx.fillRect(0, 0, innerW, innerH);
  sCtx.drawImage(imageElement, 0, 0, innerW, innerH);

  const imgData = sCtx.getImageData(0, 0, innerW, innerH).data;
  const rawGray = new Float32Array(innerW * innerH);
  for (let i = 0; i < innerW * innerH; i++) {
    const r = imgData[i * 4];
    const g = imgData[i * 4 + 1];
    const b = imgData[i * 4 + 2];
    const a = imgData[i * 4 + 3] / 255;
    // Composite over white if semi-transparent
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) * a + 255 * (1 - a);
    rawGray[i] = invert ? (255 - lum) : lum;
  }

  // Detail controls smoothing radius: low detail (0) -> bold shapes (r=5), high detail (1) -> sharp (r=1)
  const blurRadius = Math.max(0, Math.round(1 + (1 - detail) * 4.5));
  const gray = smoothGrayscale(rawGray, innerW, innerH, blurRadius);

  // Automatic Otsu threshold + manual offset (-6..+6 => ±54 luminance shift)
  const otsu = computeOtsuThreshold(gray);
  const shift = thresholdOffset * 9;

  let thresholds = [];
  let layerNamesEs = [];
  let layerNamesEn = [];
  let layerSprayColors = [];
  if (layerCount === 1) {
    thresholds = [Math.max(20, Math.min(235, otsu + shift))];
    layerNamesEs = ['Capa única'];
    layerNamesEn = ['Single layer'];
    layerSprayColors = ['#18181b'];
  } else if (layerCount === 2) {
    const tLight = Math.max(40, Math.min(235, otsu + 34 + shift));
    const tDark = Math.max(20, Math.min(tLight - 25, otsu - 24 + shift));
    thresholds = [tLight, tDark];
    layerNamesEs = ['1. Más clara (pintar primero)', '2. Más oscura (pintar al final)'];
    layerNamesEn = ['1. Lightest (spray first)', '2. Darkest (spray last)'];
    layerSprayColors = ['#a89b8c', '#1c1917'];
  } else {
    const t1 = Math.max(55, Math.min(238, otsu + 48 + shift));
    const t2 = Math.max(35, Math.min(t1 - 22, otsu + shift));
    const t3 = Math.max(15, Math.min(t2 - 22, otsu - 48 + shift));
    thresholds = [t1, t2, t3];
    layerNamesEs = ['1. Más clara (pintar primero)', '2. Tono medio', '3. Más oscura (pintar al final)'];
    layerNamesEn = ['1. Lightest (spray first)', '2. Midtone', '3. Darkest (spray last)'];
    layerSprayColors = ['#c4b5a3', '#6b5e51', '#181512'];
  }
  const layerNames = isEn ? layerNamesEn : layerNamesEs;

  // Physical tolerances in pixels
  const effBridgeMm = bridgeWidthOverride > 0 ? bridgeWidthOverride : mat.bridgeWidthMm;
  const bridgeWidthPx = Math.max(2.0, effBridgeMm * pxPerMm);
  const minFeatMm = mat.minFeatureMm * (1.45 - detail * 0.75);
  const minAreaPx = Math.max(6, Math.round(Math.pow(minFeatMm * pxPerMm, 2) * 1.15));

  // Asymmetric 3-corner registration holes for multi-layer alignment
  const regHolesMm = [];
  if (layerCount > 1) {
    const rMm = Math.min(3.0, Math.max(1.8, safeFrameMm * 0.24));
    const inset = safeFrameMm * 0.5;
    regHolesMm.push(
      { cx: inset, cy: inset, r: rMm },                        // Top-Left
      { cx: totalWidthMm - inset, cy: inset, r: rMm },         // Top-Right
      { cx: inset, cy: totalHeightMm - inset, r: rMm }         // Bottom-Left (asymmetric!)
    );
  }

  // Process each stencil layer independently
  const layers = thresholds.map((thresh, idx) => {
    // 1 = material (sheet), 0 = cut opening (dark areas where paint passes through)
    const mask = new Uint8Array(workW * workH);
    mask.fill(1); // Entire outer frame starts solid material

    for (let y = 0; y < innerH; y++) {
      const dstRow = (y + framePx) * workW + framePx;
      const srcRow = y * innerW;
      for (let x = 0; x < innerW; x++) {
        // If pixel darker than threshold => opening (0)
        mask[dstRow + x] = gray[srcRow + x] < thresh ? 0 : 1;
      }
    }

    // Despeckle tiny openings & tiny floating specks
    despeckleMask(mask, workW, workH, 0, minAreaPx);
    despeckleMask(mask, workW, workH, 1, Math.round(minAreaPx * 1.25));

    // Smooth stair-steps
    const smoothedMask = smoothBinaryMask(mask, workW, workH, framePx);
    despeckleMask(smoothedMask, workW, workH, 1, Math.round(minAreaPx * 1.1));

    // Auto-bridge all remaining floating islands + anti-flex bridges
    const bridged = autoBridgeLayerMask(smoothedMask, workW, workH, bridgeWidthPx, pxPerMm);

    // Vectorize cut openings via Marching Squares
    const openingPolygons = traceOpeningContours(bridged.mask, workW, workH, scaleToMm, detail);

    return {
      index: idx,
      name: layerNames[idx],
      nameEs: layerNamesEs[idx],
      nameEn: layerNamesEn[idx],
      sprayColor: layerSprayColors[idx],
      mask: bridged.mask,
      bridgeMask: bridged.bridgeMask,
      bridges: bridged.bridges,
      floatingCount: bridged.floatingCount,
      bridgeCount: bridged.bridgeCount,
      isOnePiece: bridged.isOnePiece,
      openingPolygons,
    };
  });

  const buildTimeSec = Math.max(0.05, (performance.now() - tStart) / 1000);

  return {
    lang: isEn ? 'en' : 'es',
    workW,
    workH,
    framePx,
    totalWidthMm,
    totalHeightMm,
    frameMm: safeFrameMm,
    effectiveBridgeMm: effBridgeMm,
    material: mat,
    layerCount,
    layers,
    regHolesMm,
    allOnePiece: layers.every((l) => l.isOnePiece),
    totalFloating: layers.reduce((s, l) => s + l.floatingCount, 0),
    totalBridges: layers.reduce((s, l) => s + l.bridgeCount, 0),
    buildTimeSec,
  };
}

// ============================================================================
// 6. CANVAS RENDERERS (Physical Cream Stencil + Orange Bridges + Sprayed Preview)
// ============================================================================

/**
 * Renders a single stencil layer onto a target HTMLCanvasElement:
 * - Warm cream physical sheet (#f3eee4)
 * - Deep matte dark openings (#111215)
 * - Optional bright orange bridges (#f97316)
 * - Optional 3 asymmetric registration holes
 */
export function renderStencilLayerToCanvas(canvas, result, layerIndex = 0, showBridges = true) {
  if (!canvas || !result || !result.layers[layerIndex]) return;
  const { workW, workH, totalWidthMm, regHolesMm } = result;
  const layer = result.layers[layerIndex];

  canvas.width = workW;
  canvas.height = workH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = ctx.createImageData(workW, workH);
  const d = img.data;
  const mask = layer.mask;
  const bMask = layer.bridgeMask;

  for (let i = 0; i < workW * workH; i++) {
    const p = i * 4;
    if (showBridges && bMask[i]) {
      // Bright orange structural bridge highlight (#f97316)
      d[p]     = 249;
      d[p + 1] = 115;
      d[p + 2] = 22;
      d[p + 3] = 255;
    } else if (mask[i] === 1) {
      // Physical stencil sheet (warm cream #f3eee4)
      d[p]     = 243;
      d[p + 1] = 238;
      d[p + 2] = 228;
      d[p + 3] = 255;
    } else {
      // Cut opening (#101216)
      d[p]     = 16;
      d[p + 1] = 18;
      d[p + 2] = 22;
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Draw asymmetric registration holes in multi-layer mode
  if (regHolesMm.length > 0) {
    const pxPerMm = workW / totalWidthMm;
    ctx.fillStyle = '#101216';
    for (const h of regHolesMm) {
      ctx.beginPath();
      ctx.arc(h.cx * pxPerMm, h.cy * pxPerMm, h.r * pxPerMm, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Renders the simulated sprayed-paint composite result for 1, 2, or 3 layers
 */
export function renderSprayedResultToCanvas(canvas, result) {
  if (!canvas || !result) return;
  const { workW, workH, layers } = result;

  canvas.width = workW;
  canvas.height = workH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = ctx.createImageData(workW, workH);
  const d = img.data;

  // Warm off-white wall/paper background (#f5f0e8)
  for (let i = 0; i < workW * workH; i++) {
    const p = i * 4;
    d[p]     = 245;
    d[p + 1] = 240;
    d[p + 2] = 232;
    d[p + 3] = 255;
  }

  // Paint layers from lightest (0) to darkest (n-1)
  const palettes =
    layers.length === 1
      ? [[24, 24, 27]]
      : layers.length === 2
        ? [[165, 148, 130], [28, 25, 23]]
        : [[194, 177, 157], [107, 94, 81], [24, 21, 18]];

  layers.forEach((layer, lIdx) => {
    const [r, g, b] = palettes[lIdx] || [24, 24, 27];
    const mask = layer.mask;
    for (let i = 0; i < workW * workH; i++) {
      if (mask[i] === 0) {
        const p = i * 4;
        d[p]     = r;
        d[p + 1] = g;
        d[p + 2] = b;
      }
    }
  });

  ctx.putImageData(img, 0, 0);
}

// ============================================================================
// 7. 1:1 METRIC CAM EXPORTERS (Cut SVG, Printable SVG, AutoCAD R12 DXF)
// ============================================================================

/**
 * Laser Cut SVG: Blue hairline strokes (#2563eb) for Laser Kit CAM / LightBurn / xTool / Cricut
 */
export function exportStencilCutSvg(result, layerIndex = 0, lang = result?.lang || 'es') {
  const isEn = lang === 'en';
  const { totalWidthMm, totalHeightMm, regHolesMm } = result;
  const layer = result.layers[layerIndex];
  if (!layer) return '';

  const layerName = isEn ? (layer.nameEn || layer.name) : (layer.nameEs || layer.name);
  const matName = isEn ? (result.material.nameEn || result.material.name) : result.material.name;

  let xml = '';

  // Inner openings FIRST (CAM cut order)
  xml += `  <g id="stencil-openings" class="cut">\n`;
  for (const poly of layer.openingPolygons) {
    if (poly.length >= 3) {
      const pts = poly.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
      xml += `    <polygon points="${pts}" />\n`;
    }
  }
  // 3 Asymmetric Registration Holes
  for (const h of regHolesMm) {
    xml += `    <circle cx="${h.cx.toFixed(2)}" cy="${h.cy.toFixed(2)}" r="${h.r.toFixed(2)}" />\n`;
  }
  xml += `  </g>\n`;

  // Outer frame boundary LAST
  xml += `  <g id="stencil-outer-frame" class="cut">\n`;
  xml += `    <rect x="0" y="0" width="${totalWidthMm.toFixed(2)}" height="${totalHeightMm.toFixed(2)}" rx="2" />\n`;
  xml += `  </g>\n`;

  return buildLaserSvgDocument({
    widthMm: totalWidthMm,
    heightMm: totalHeightMm,
    contentXml: xml,
    title: `Laser Kit Stencil — ${layerName} (${totalWidthMm}x${totalHeightMm}mm)`,
    description: isEn
      ? `One-piece verified laser stencil (${layer.bridgeCount} bridges, ${matName})`
      : `Plantilla láser verificada de una pieza (${layer.bridgeCount} puentes, ${matName})`,
  });
}

/**
 * Printable SVG: Filled black openings on white sheet for printing & hand-cutting
 */
export function exportStencilPrintableSvg(result, layerIndex = 0, lang = result?.lang || 'es') {
  const isEn = lang === 'en';
  const { totalWidthMm, totalHeightMm, regHolesMm } = result;
  const layer = result.layers[layerIndex];
  if (!layer) return '';

  const layerName = isEn ? (layer.nameEn || layer.name) : (layer.nameEs || layer.name);

  let xml = `  <rect x="0" y="0" width="${totalWidthMm.toFixed(2)}" height="${totalHeightMm.toFixed(2)}" fill="#ffffff" stroke="#111111" stroke-width="0.4" />\n`;
  xml += `  <g id="printable-openings" fill="#000000" fill-rule="evenodd">\n`;
  const pathParts = layer.openingPolygons
    .filter((p) => p.length >= 3)
    .map((poly) => 'M ' + poly.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ') + ' Z')
    .join(' ');
  if (pathParts) {
    xml += `    <path d="${pathParts}" />\n`;
  }
  for (const h of regHolesMm) {
    xml += `    <circle cx="${h.cx.toFixed(2)}" cy="${h.cy.toFixed(2)}" r="${h.r.toFixed(2)}" />\n`;
  }
  xml += `  </g>\n`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidthMm}mm" height="${totalHeightMm}mm" viewBox="0 0 ${totalWidthMm} ${totalHeightMm}">
  <title>${isEn ? `Laser Kit Printable Stencil — ${layerName}` : `Laser Kit Stencil Imprimible — ${layerName}`}</title>
${xml}
</svg>`;
}

/**
 * AutoCAD R12 DXF: Blue CUT layer (ACI 5), inner openings first, outer frame last
 */
export function exportStencilDxf(result, layerIndex = 0) {
  const { totalWidthMm, totalHeightMm, regHolesMm } = result;
  const layer = result.layers[layerIndex];
  if (!layer) return '';

  const dxf = new DxfDocument(totalHeightMm);

  for (const poly of layer.openingPolygons) {
    if (poly.length >= 3) {
      dxf.addPolyline(poly, true, 'CUT');
    }
  }
  for (const h of regHolesMm) {
    dxf.addCircle(h.cx, h.cy, h.r, 'CUT');
  }
  dxf.addRect(0, 0, totalWidthMm, totalHeightMm, 'CUT');

  return dxf.buildDxf();
}

/**
 * Combined All-in-1 Laser Cut SVG:
 * Places all stencil layers side-by-side on a single 1:1 mm cutting sheet (ideal for LightBurn)
 * with red engraved layer titles above each sheet.
 */
export function exportStencilCombinedSvg(result, gapMm = 12, lang = result?.lang || 'es') {
  const isEn = lang === 'en';
  const { totalWidthMm, totalHeightMm, regHolesMm, layers } = result;
  const count = layers.length;
  const topLabelPad = 10;
  const sheetW = Number((count * totalWidthMm + (count - 1) * gapMm).toFixed(2));
  const sheetH = Number((totalHeightMm + topLabelPad).toFixed(2));

  let xml = '';

  layers.forEach((layer, idx) => {
    const ox = idx * (totalWidthMm + gapMm);
    const oy = topLabelPad;
    const layerName = isEn ? (layer.nameEn || layer.name) : (layer.nameEs || layer.name);

    xml += `  <g id="stencil-layer-${idx + 1}" transform="translate(${ox.toFixed(2)}, ${oy.toFixed(2)})">\n`;
    // Engraved layer title in Red CAM layer
    xml += `    <text x="${(totalWidthMm / 2).toFixed(2)}" y="-3" class="engrave" font-family="monospace" font-size="4.2" text-anchor="middle">${isEn ? 'LAYER' : 'CAPA'} ${idx + 1}/${count} — ${layerName.toUpperCase()}</text>\n`;

    // Inner openings FIRST (Blue CUT)
    xml += `    <g class="cut">\n`;
    for (const poly of layer.openingPolygons) {
      if (poly.length >= 3) {
        const pts = poly.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
        xml += `      <polygon points="${pts}" />\n`;
      }
    }
    for (const h of regHolesMm) {
      xml += `      <circle cx="${h.cx.toFixed(2)}" cy="${h.cy.toFixed(2)}" r="${h.r.toFixed(2)}" />\n`;
    }
    // Outer frame LAST
    xml += `      <rect x="0" y="0" width="${totalWidthMm.toFixed(2)}" height="${totalHeightMm.toFixed(2)}" rx="2" />\n`;
    xml += `    </g>\n`;
    xml += `  </g>\n`;
  });

  return buildLaserSvgDocument({
    widthMm: sheetW,
    heightMm: sheetH,
    contentXml: xml,
    title: isEn
      ? `Laser Kit Stencil — ${count} Layers All-in-1 (${sheetW}x${sheetH}mm)`
      : `Laser Kit Stencil — ${count} Capas Todo en 1 (${sheetW}x${sheetH}mm)`,
    description: isEn
      ? `All ${count} stencil layers side-by-side for direct LightBurn laser cutting`
      : `Todas las ${count} capas del stencil lado a lado listas para corte láser en LightBurn`,
  });
}

/**
 * Combined All-in-1 AutoCAD R12 DXF:
 * Places all stencil layers side-by-side on a single DXF document (CUT layer ACI 5 Blue)
 */
export function exportStencilCombinedDxf(result, gapMm = 12) {
  const { totalWidthMm, totalHeightMm, regHolesMm, layers } = result;
  const dxf = new DxfDocument(totalHeightMm);

  layers.forEach((layer, idx) => {
    const ox = idx * (totalWidthMm + gapMm);

    // Inner openings FIRST
    for (const poly of layer.openingPolygons) {
      if (poly.length >= 3) {
        dxf.addPolyline(poly.map(([x, y]) => [x + ox, y]), true, 'CUT');
      }
    }
    // Registration holes
    for (const h of regHolesMm) {
      dxf.addCircle(h.cx + ox, h.cy, h.r, 'CUT');
    }
    // Outer frame LAST
    dxf.addRect(ox, 0, totalWidthMm, totalHeightMm, 'CUT');
  });

  return dxf.buildDxf();
}

/**
 * Generates plain-text spray-order guide included inside multi-layer ZIP bundles
 */
export function buildStencilReadmeTxt(result, slug, lang = result?.lang || 'es') {
  const isEn = lang === 'en';
  const matName = isEn ? (result.material.nameEn || result.material.name) : result.material.name;

  if (isEn) {
    const lines = [
      `LASER KIT — MULTI-LAYER STENCIL GUIDE (${result.layerCount} LAYERS)`,
      `==========================================================`,
      `Project: ${slug}`,
      `Sheet dimensions: ${Math.round(result.totalWidthMm)} x ${Math.round(result.totalHeightMm)} mm`,
      `Configured material: ${matName} (Bridge: ${result.effectiveBridgeMm.toFixed(1)} mm)`,
      ``,
      `SPRAY PAINTING ORDER:`,
    ];

    result.layers.forEach((layer, idx) => {
      const layerName = layer.nameEn || layer.name;
      lines.push(`  ${idx + 1}. ${layerName} — ${layer.floatingCount} islands / ${layer.bridgeCount} bridges (${layer.isOnePiece ? 'one piece OK' : 'check'})`);
    });

    lines.push(
      ``,
      `ALIGNMENT WITH REGISTRATION HOLES:`,
      `  Each sheet includes 3 asymmetric corner holes (top-left, top-right, bottom-left).`,
      `  Mark the 3 points with a pencil or use registration pins on the surface before Layer 1`,
      `  to align subsequent layers accurately in the only possible orientation.`,
      ``,
      `CAM LAYERS:`,
      `  - Laser Cut: Blue (#2563eb / DXF CUT Layer ACI 5) at true 1:1 millimeter scale.`,
      `  - Printable: Solid black fill on white background for hand-cutting with a craft knife.`
    );

    return lines.join('\r\n');
  }

  const lines = [
    `LASER KIT — GUIA DE STENCIL MULTICAPA (${result.layerCount} CAPAS)`,
    `==========================================================`,
    `Proyecto: ${slug}`,
    `Dimensiones de cada plancha: ${Math.round(result.totalWidthMm)} x ${Math.round(result.totalHeightMm)} mm`,
    `Material configurado: ${matName} (Puente: ${result.effectiveBridgeMm.toFixed(1)} mm)`,
    ``,
    `ORDEN DE PINTADO (SPRAY):`,
  ];

  result.layers.forEach((layer, idx) => {
    const layerName = layer.nameEs || layer.name;
    lines.push(`  ${idx + 1}. ${layerName} — ${layer.floatingCount} islas / ${layer.bridgeCount} puentes (${layer.isOnePiece ? 'una sola pieza OK' : 'revisar'})`);
  });

  lines.push(
    ``,
    `ALINEACION CON TALADROS DE REGISTRO:`,
    `  Cada plancha incluye 3 taladros asimetricos en las esquinas (arriba-izq, arriba-der, abajo-izq).`,
    `  Marca los 3 puntos con lapiz o usa pines de registro sobre la superficie antes de la Capa 1`,
    `  para alinear perfectamente las capas siguientes en una unica orientacion posible.`,
    ``,
    `CAPAS CAM:`,
    `  - Corte Laser: Azul (#2563eb / DXF Capa CUT ACI 5) a escala real 1:1 en milimetros.`,
    `  - Imprimible: Relleno negro sobre fondo blanco para cortar a mano con cuter.`
  );

  return lines.join('\r\n');
}
