/**
 * Pure JavaScript Vectorization Engine for Laser Cutting (CAM)
 * 
 * Capabilities:
 * - HTML5 Canvas image preprocessing (downsampling, luminance, contrast, brightness, Otsu thresholding, invert)
 * - Procedural sample silhouettes (Laser Gear, Heraldic Shield, Floral Mandala, Howling Wolf)
 * - Marching Squares contour tracing with zero duplicate or overlapping lines
 * - Ramer-Douglas-Peucker (RDP) polyline simplification
 * - Catmull-Rom cubic Bézier curve smoothing for SVG and DXF polyline discretization
 * - CAM-safe contour classification and sorting (inner holes cut before outer boundaries)
 * - Standard 1:1 metric mm SVG and AutoCAD R12 DXF export
 */

import { DxfDocument } from '../../utils/dxfExporter.js';
import { buildLaserSvgDocument } from '../../utils/svgExporter.js';
import { traceBitmapPotrace } from './potraceEngine.js';

// ==========================================
// 1. PROCEDURAL SAMPLE SILHOUETTES
// ==========================================

export const SAMPLE_PRESETS = [
  {
    id: 'gear',
    name: 'Engranaje Láser',
    nameEn: 'Laser Gear',
    description: 'Rueda dentada mecánica con chavetero y perforaciones internas.',
    descriptionEn: 'Mechanical gear wheel with keyway and internal cutouts.',
  },
  {
    id: 'shield',
    name: 'Emblema Heráldico',
    nameEn: 'Heraldic Shield',
    description: 'Escudo ornamental con estrella interior y calados geométricos.',
    descriptionEn: 'Ornamental crest shield with inner star and geometric cutouts.',
  },
  {
    id: 'mandala',
    name: 'Mandala Floral',
    nameEn: 'Floral Mandala',
    description: 'Patrón radial simétrico con pétalos e islas concéntricas.',
    descriptionEn: 'Symmetrical radial pattern with petals and concentric islands.',
  },
  {
    id: 'wolf',
    name: 'Lobo Aullando',
    nameEn: 'Howling Wolf',
    description: 'Silueta orgánica natural con luna creciente para curvas suaves.',
    descriptionEn: 'Organic wildlife silhouette with crescent moon for smooth curves.',
  },
];

/**
 * Renders a procedural high-contrast demo silhouette onto an offscreen canvas
 * @param {string} presetId - 'gear' | 'shield' | 'mandala' | 'wolf'
 * @param {number} size - Canvas size in pixels (default 500)
 * @returns {string} Base64 data URL (PNG)
 */
export function generatePresetDataUrl(presetId = 'gear', size = 500) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background is pure white (0 in binarization)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Foreground is pure black (1 in binarization)
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';

  const cx = size / 2;
  const cy = size / 2;

  switch (presetId) {
    case 'gear': {
      // Mechanical laser gear with 12 teeth, bore, keyway, and 4 radial holes
      const numTeeth = 12;
      const rOuter = size * 0.44;
      const rRoot = size * 0.35;
      const rBore = size * 0.12;
      const rHole = size * 0.055;
      const rHoleDist = size * 0.24;

      // Draw gear teeth perimeter
      ctx.beginPath();
      for (let i = 0; i < numTeeth; i++) {
        const a0 = (i * 2 * Math.PI) / numTeeth;
        const a1 = a0 + Math.PI / (numTeeth * 3);
        const a2 = a0 + (2 * Math.PI) / (numTeeth * 3);
        const a3 = ((i + 1) * 2 * Math.PI) / numTeeth;

        const x0 = cx + Math.cos(a0) * rRoot;
        const y0 = cy + Math.sin(a0) * rRoot;
        const x1 = cx + Math.cos(a1) * rOuter;
        const y1 = cy + Math.sin(a1) * rOuter;
        const x2 = cx + Math.cos(a2) * rOuter;
        const y2 = cy + Math.sin(a2) * rOuter;
        const x3 = cx + Math.cos(a3) * rRoot;
        const y3 = cy + Math.sin(a3) * rRoot;

        if (i === 0) ctx.moveTo(x0, y0);
        else ctx.lineTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
      }
      ctx.closePath();
      ctx.fill();

      // Cutouts in white
      ctx.fillStyle = '#ffffff';

      // 4 radial lightening holes
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2 + Math.PI / 4;
        const hx = cx + Math.cos(angle) * rHoleDist;
        const hy = cy + Math.sin(angle) * rHoleDist;
        ctx.beginPath();
        ctx.arc(hx, hy, rHole, 0, Math.PI * 2);
        ctx.fill();
      }

      // Central axle bore with keyway
      ctx.beginPath();
      ctx.arc(cx, cy, rBore, 0, Math.PI * 2);
      ctx.fill();

      // Axle keyway slot
      const kwW = size * 0.06;
      const kwH = size * 0.06;
      ctx.fillRect(cx - kwW / 2, cy - rBore - kwH * 0.6, kwW, kwH);
      break;
    }

    case 'shield': {
      // Classic heater shield with inner 8-point compass star and crest
      const w = size * 0.72;
      const topY = size * 0.14;
      const midY = size * 0.54;
      const botY = size * 0.88;

      ctx.beginPath();
      ctx.moveTo(cx - w / 2, topY);
      ctx.lineTo(cx + w / 2, topY);
      ctx.lineTo(cx + w / 2, midY);
      ctx.bezierCurveTo(cx + w / 2, botY * 0.85, cx + w * 0.2, botY, cx, botY);
      ctx.bezierCurveTo(cx - w * 0.2, botY, cx - w / 2, botY * 0.85, cx - w / 2, midY);
      ctx.closePath();
      ctx.fill();

      // Cutout star & geometry in white
      ctx.fillStyle = '#ffffff';

      // 8-pointed inner compass star
      const starR1 = size * 0.16;
      const starR2 = size * 0.07;
      const starCy = size * 0.46;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const ang = (i * Math.PI) / 8 - Math.PI / 2;
        const r = i % 2 === 0 ? starR1 : starR2;
        const sx = cx + Math.cos(ang) * r;
        const sy = starCy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();

      // Inner center hole in star
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(cx, starCy, size * 0.035, 0, Math.PI * 2);
      ctx.fill();

      // Top crown cutouts
      ctx.fillStyle = '#ffffff';
      for (let i = -2; i <= 2; i++) {
        const barX = cx + i * (size * 0.065);
        ctx.beginPath();
        ctx.arc(barX, size * 0.22, size * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'mandala': {
      // 8-fold radial symmetrical rosette with holes
      const rOuter = size * 0.42;

      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const px = cx + Math.cos(ang) * (rOuter * 0.6);
        const py = cy + Math.sin(ang) * (rOuter * 0.6);
        ctx.arc(px, py, rOuter * 0.45, 0, Math.PI * 2);
      }
      ctx.arc(cx, cy, rOuter * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Inner white rosette cutouts
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + Math.PI / 8;
        const px = cx + Math.cos(ang) * (rOuter * 0.6);
        const py = cy + Math.sin(ang) * (rOuter * 0.6);
        ctx.beginPath();
        ctx.arc(px, py, size * 0.045, 0, Math.PI * 2);
        ctx.fill();
      }

      // Central ring
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.14, 0, Math.PI * 2);
      ctx.fill();

      // Central solid dot
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.06, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'wolf':
    default: {
      // Howling wolf silhouette with moon cutout
      // Crescent Moon in top right
      ctx.beginPath();
      ctx.arc(size * 0.72, size * 0.28, size * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(size * 0.67, size * 0.25, size * 0.14, 0, Math.PI * 2);
      ctx.fill();

      // Ground cliff & howling wolf
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.moveTo(size * 0.1, size * 0.9);
      ctx.lineTo(size * 0.9, size * 0.9);
      ctx.lineTo(size * 0.85, size * 0.78);
      ctx.lineTo(size * 0.65, size * 0.75);
      // Hind leg
      ctx.lineTo(size * 0.62, size * 0.6);
      ctx.lineTo(size * 0.56, size * 0.58);
      // Back curve
      ctx.quadraticCurveTo(size * 0.48, size * 0.52, size * 0.44, size * 0.45);
      // Neck & Head pointing upward
      ctx.lineTo(size * 0.42, size * 0.35);
      // Snout pointing up-right
      ctx.lineTo(size * 0.48, size * 0.25);
      // Nose tip
      ctx.lineTo(size * 0.47, size * 0.23);
      // Forehead & ears
      ctx.lineTo(size * 0.41, size * 0.29);
      ctx.lineTo(size * 0.39, size * 0.24); // Ear
      ctx.lineTo(size * 0.37, size * 0.3);
      // Throat & Chest
      ctx.quadraticCurveTo(size * 0.32, size * 0.42, size * 0.34, size * 0.52);
      // Front legs
      ctx.lineTo(size * 0.33, size * 0.72);
      ctx.lineTo(size * 0.37, size * 0.74);
      ctx.lineTo(size * 0.39, size * 0.65);
      ctx.lineTo(size * 0.42, size * 0.76);
      // Belly
      ctx.quadraticCurveTo(size * 0.47, size * 0.62, size * 0.52, size * 0.64);
      ctx.lineTo(size * 0.5, size * 0.78);
      // Rock ledge
      ctx.lineTo(size * 0.1, size * 0.85);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }

  return canvas.toDataURL('image/png');
}

// ==========================================
// 2. IMAGE PREPROCESSING & BINARIZATION
// ==========================================

/**
 * Calculates optimal threshold using Otsu's method
 * @param {Uint8ClampedArray} grayLuminance - Grayscale values 0-255
 * @returns {number} Threshold between 0 and 255
 */
export function computeOtsuThreshold(grayLuminance) {
  const histogram = new Int32Array(256);
  const total = grayLuminance.length;

  for (let i = 0; i < total; i++) {
    histogram[grayLuminance[i]]++;
  }

  let sum = 0;
  for (let t = 0; t < 256; t++) {
    sum += t * histogram[t];
  }

  let sumB = 0;
  let wB = 0;
  let maxVariance = 0;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;

    const varianceBetween = wB * wF * (mB - mF) * (mB - mF);
    if (varianceBetween > maxVariance) {
      maxVariance = varianceBetween;
      threshold = t;
    }
  }

  return threshold;
}

/**
 * Preprocesses an image onto an offscreen canvas:
 * - Downsamples if max dimension > maxDimension (default 1000px)
 * - Converts to ITU-R BT.601 perceptual luminance
 * - Adjusts contrast and brightness
 * - Inverts if requested
 * - Binarizes into a Uint8Array bitmap grid (1 = foreground/cut, 0 = background)
 */
export function preprocessImageToBitmap({
  imageElement,
  maxDimension = 1000,
  threshold = 128,
  contrast = 0,
  brightness = 0,
  invert = false,
  useOtsu = false,
}) {
  if (!imageElement || !imageElement.width || !imageElement.height) {
    return null;
  }

  const origW = imageElement.naturalWidth || imageElement.width;
  const origH = imageElement.naturalHeight || imageElement.height;

  // Auto-downsample large images to guarantee real-time UI response
  const scale = Math.min(1.0, maxDimension / Math.max(origW, origH));
  const targetW = Math.max(10, Math.round(origW * scale));
  const targetH = Math.max(10, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(imageElement, 0, 0, targetW, targetH);
  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const rgba = imgData.data;
  const pixelCount = targetW * targetH;

  // Contrast factor: F = 259 * (C + 255) / (255 * (259 - C))
  const clampedContrast = Math.max(-100, Math.min(100, contrast));
  const factor = (259 * (clampedContrast + 255)) / (255 * (259 - clampedContrast));
  const brightnessOffset = (Math.max(-100, Math.min(100, brightness)) / 100) * 255;

  const gray = new Uint8ClampedArray(pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const rIdx = i * 4;
    const r = rgba[rIdx];
    const g = rgba[rIdx + 1];
    const b = rgba[rIdx + 2];
    const a = rgba[rIdx + 3];

    // Smooth alpha compositing over white background (avoids jagged fringes on cutout PNGs)
    const alpha = a / 255;
    if (alpha < 0.02) {
      gray[i] = 255;
      continue;
    }

    // ITU-R BT.601 Grayscale Luminance composited over white
    let y = (0.299 * r + 0.587 * g + 0.114 * b) * alpha + 255 * (1 - alpha);

    // Apply brightness
    if (brightnessOffset !== 0) {
      y += brightnessOffset;
    }

    // Apply contrast
    if (clampedContrast !== 0) {
      y = factor * (y - 128) + 128;
    }

    gray[i] = Math.max(0, Math.min(255, Math.round(y)));
  }

  // Determine active threshold
  const activeThreshold = useOtsu ? computeOtsuThreshold(gray) : threshold;

  // Binarize into binary grid (1 = dark/foreground cut, 0 = light/background)
  const binaryGrid = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    let val = gray[i];
    if (invert) {
      val = 255 - val;
    }
    // Darker pixels (<= threshold) are treated as laser cut line / foreground
    binaryGrid[i] = val <= activeThreshold ? 1 : 0;
  }

  return {
    width: targetW,
    height: targetH,
    binaryGrid,
    activeThreshold,
    aspectRatio: origW / origH,
  };
}

// ==========================================
// 3. MARCHING SQUARES CONTOUR TRACING
// ==========================================

/**
 * Traces closed continuous boundary loops from a binary grid using Marching Squares.
 * Guarantees zero duplicate or overlapping lines by evaluating cell edge transitions.
 * 
 * @param {Uint8Array} binaryGrid - Array of 0 or 1 of size width * height
 * @param {number} width - Grid width
 * @param {number} height - Grid height
 * @returns {Array<Array<[number, number]>>} Array of closed coordinate point arrays in pixel coordinates
 */
export function traceContoursMarchingSquares(binaryGrid, width, height) {
  if (!binaryGrid || width <= 1 || height <= 1) return [];

  // Pad the grid with 1 border cell of zeros so all contours naturally close inside
  const pw = width + 2;
  const ph = height + 2;
  const padded = new Uint8Array(pw * ph);

  for (let y = 0; y < height; y++) {
    const srcRow = y * width;
    const dstRow = (y + 1) * pw + 1;
    for (let x = 0; x < width; x++) {
      padded[dstRow + x] = binaryGrid[srcRow + x];
    }
  }

  // Integer coordinate representation:
  // We double coordinates so edge midpoints have exact integer coordinates:
  // Top:    (2*x + 1, 2*y)
  // Right:  (2*x + 2, 2*y + 1)
  // Bottom: (2*x + 1, 2*y + 2)
  // Left:   (2*x,     2*y + 1)
  const makeKey = (x, y) => `${x},${y}`;

  // Directed segments: start -> end
  // Foreground (1) is kept on the left of each directed segment
  const startMap = new Map();
  const allSegments = [];

  for (let y = 0; y < ph - 1; y++) {
    const r0 = y * pw;
    const r1 = (y + 1) * pw;

    for (let x = 0; x < pw - 1; x++) {
      const v0 = padded[r0 + x];         // Top-Left
      const v1 = padded[r0 + x + 1];     // Top-Right
      const v2 = padded[r1 + x + 1];     // Bottom-Right
      const v3 = padded[r1 + x];         // Bottom-Left

      const cellCase = v0 | (v1 << 1) | (v2 << 2) | (v3 << 3);
      if (cellCase === 0 || cellCase === 15) continue;

      const T = [2 * x + 1, 2 * y];
      const R = [2 * x + 2, 2 * y + 1];
      const B = [2 * x + 1, 2 * y + 2];
      const L = [2 * x,     2 * y + 1];

      let cellSegments = null;

      switch (cellCase) {
        case 1:  cellSegments = [[L, T]]; break;
        case 2:  cellSegments = [[T, R]]; break;
        case 3:  cellSegments = [[L, R]]; break;
        case 4:  cellSegments = [[R, B]]; break;
        case 5: {
          // Saddle point: disambiguate using center average
          const avg = (v0 + v1 + v2 + v3) / 4;
          cellSegments = avg >= 0.5 ? [[L, B], [R, T]] : [[L, T], [R, B]];
          break;
        }
        case 6:  cellSegments = [[T, B]]; break;
        case 7:  cellSegments = [[L, B]]; break;
        case 8:  cellSegments = [[B, L]]; break;
        case 9:  cellSegments = [[B, T]]; break;
        case 10: {
          // Saddle point: disambiguate using center average
          const avg = (v0 + v1 + v2 + v3) / 4;
          cellSegments = avg >= 0.5 ? [[B, R], [T, L]] : [[T, R], [B, L]];
          break;
        }
        case 11: cellSegments = [[B, R]]; break;
        case 12: cellSegments = [[R, L]]; break;
        case 13: cellSegments = [[R, T]]; break;
        case 14: cellSegments = [[T, L]]; break;
        default: break;
      }

      if (cellSegments) {
        for (let s = 0; s < cellSegments.length; s++) {
          const seg = cellSegments[s];
          const segObj = { start: seg[0], end: seg[1] };
          allSegments.push(segObj);
          startMap.set(makeKey(seg[0][0], seg[0][1]), segObj);
        }
      }
    }
  }

  // Stitch directed segments into simple closed polyline loops
  const visited = new Set();
  const rawLoops = [];

  for (let i = 0; i < allSegments.length; i++) {
    const seg = allSegments[i];
    const initialKey = makeKey(seg.start[0], seg.start[1]);
    const segKey = `${initialKey}->${seg.end[0]},${seg.end[1]}`;
    if (visited.has(segKey)) continue;

    const loop = [seg.start];
    visited.add(segKey);
    let currentEnd = seg.end;
    let guard = allSegments.length + 50;

    while (guard-- > 0) {
      loop.push(currentEnd);
      if (currentEnd[0] === seg.start[0] && currentEnd[1] === seg.start[1]) {
        break; // Loop closed!
      }

      const endKey = makeKey(currentEnd[0], currentEnd[1]);
      const nextSeg = startMap.get(endKey);
      if (!nextSeg) break;

      const nextKey = `${endKey}->${nextSeg.end[0]},${nextSeg.end[1]}`;
      if (visited.has(nextKey)) break;

      visited.add(nextKey);
      currentEnd = nextSeg.end;
    }

    // Only accept closed loops with at least 3 segments (4 vertices with closure)
    if (
      loop.length >= 4 &&
      loop[0][0] === loop[loop.length - 1][0] &&
      loop[0][1] === loop[loop.length - 1][1]
    ) {
      // Un-pad and scale back from 2x integer space to original pixel coordinate space
      const convertedLoop = loop.map(([ix, iy]) => {
        const px = ix / 2 - 1;
        const py = iy / 2 - 1;
        return [
          Math.max(0, Math.min(width, px)),
          Math.max(0, Math.min(height, py)),
        ];
      });

      rawLoops.push(convertedLoop);
    }
  }

  return rawLoops;
}

// ==========================================
// 4. RAMER-DOUGLAS-PEUCKER (RDP) SIMPLIFICATION
// ==========================================

/**
 * Calculates perpendicular distance from point p to line segment (p1, p2)
 */
function perpendicularDistance(p, p1, p2) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    const distSq = (p[0] - p1[0]) ** 2 + (p[1] - p1[1]) ** 2;
    return Math.sqrt(distSq);
  }

  const cross = Math.abs(dy * p[0] - dx * p[1] + p2[0] * p1[1] - p2[1] * p1[0]);
  return cross / Math.sqrt(lenSq);
}

/**
 * Recursive Ramer-Douglas-Peucker on an open polyline
 */
function rdpOpenPolyline(points, epsilon) {
  if (points.length <= 2) return points;

  let maxDist = 0;
  let index = 0;
  const start = points[0];
  const end = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDistance(points[i], start, end);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = rdpOpenPolyline(points.slice(0, index + 1), epsilon);
    const right = rdpOpenPolyline(points.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  } else {
    return [start, end];
  }
}

/**
 * Simplifies a closed polygon loop using RDP
 * @param {Array<[number, number]>} closedPoints - Closed loop where points[0] == points[last]
 * @param {number} epsilon - Simplification tolerance
 * @returns {Array<[number, number]>} Simplified closed loop
 */
export function simplifyClosedPolygon(closedPoints, epsilon) {
  if (!closedPoints || closedPoints.length <= 4) return closedPoints;
  if (epsilon <= 0.001) return closedPoints;

  // 1. Remove immediate duplicate consecutive points
  const deduped = [closedPoints[0]];
  for (let i = 1; i < closedPoints.length; i++) {
    const prev = deduped[deduped.length - 1];
    const curr = closedPoints[i];
    if (Math.abs(curr[0] - prev[0]) > 1e-4 || Math.abs(curr[1] - prev[1]) > 1e-4) {
      deduped.push(curr);
    }
  }
  if (deduped.length < 4) return closedPoints;

  // 2. Find point furthest from point 0 to split the loop into two halves
  const p0 = deduped[0];
  let maxDistSq = 0;
  let splitIndex = Math.floor(deduped.length / 2);

  for (let i = 1; i < deduped.length - 1; i++) {
    const dSq = (deduped[i][0] - p0[0]) ** 2 + (deduped[i][1] - p0[1]) ** 2;
    if (dSq > maxDistSq) {
      maxDistSq = dSq;
      splitIndex = i;
    }
  }

  // 3. Simplify both halves with RDP
  const halfA = rdpOpenPolyline(deduped.slice(0, splitIndex + 1), epsilon);
  const halfB = rdpOpenPolyline(deduped.slice(splitIndex), epsilon);

  // Combine halves
  const combined = halfA.slice(0, -1).concat(halfB);

  // Ensure strict closure
  if (
    combined.length > 0 &&
    (combined[0][0] !== combined[combined.length - 1][0] ||
      combined[0][1] !== combined[combined.length - 1][1])
  ) {
    combined.push([combined[0][0], combined[0][1]]);
  }

  return combined.length >= 4 ? combined : closedPoints;
}

// ==========================================
// 5. GEOMETRY, CONTAINMENT & CAM SORTING
// ==========================================

/**
 * Calculates signed polygon area (Shoelace formula)
 * @param {Array<[number, number]>} points 
 * @returns {number} Signed area (positive or negative)
 */
export function calculateSignedArea(points) {
  if (!points || points.length < 3) return 0;
  let area = 0;
  const n = points.length - 1; // Last point equals first point
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    area += p1[0] * p2[1] - p2[0] * p1[1];
  }
  return area / 2;
}

/**
 * Calculates perimeter length of a polyline
 */
export function calculatePolylineLength(points) {
  if (!points || points.length < 2) return 0;
  let len = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1][0] - points[i][0];
    const dy = points[i + 1][1] - points[i][1];
    len += Math.hypot(dx, dy);
  }
  return len;
}

/**
 * Bounding box of a point array: [minX, minY, maxX, maxY]
 */
export function calculateBoundingBox(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < points.length; i++) {
    const x = points[i][0];
    const y = points[i][1];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/**
 * Ray-casting point-in-polygon containment test
 */
export function isPointInsidePolygon(point, polygon) {
  const [x, y] = point;
  let inside = false;
  const n = polygon.length - 1;

  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = polygon[i][0];
    const yi = polygon[i][1];
    const xj = polygon[j][0];
    const yj = polygon[j][1];

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Classifies contours into outer boundaries vs inner holes and sorts them
 * in CAM-safe cutting order:
 * Inner holes (deeper islands) are cut FIRST before outer boundaries.
 */
export function classifyAndSortContours(contoursMm) {
  if (!contoursMm || contoursMm.length === 0) return [];

  // 1. Calculate properties for each contour
  const meta = contoursMm.map((pts, idx) => {
    const area = Math.abs(calculateSignedArea(pts));
    const bounds = calculateBoundingBox(pts);
    const length = calculatePolylineLength(pts);

    // Pick a test point strictly inside or on the boundary
    const testPoint = pts[0];

    return {
      id: `contour_${idx + 1}`,
      points: pts,
      area,
      bounds,
      length,
      testPoint,
      depth: 0,
      enclosedBy: [],
    };
  });

  // 2. Determine nesting hierarchy (which contour is inside which)
  for (let i = 0; i < meta.length; i++) {
    const c1 = meta[i];
    for (let j = 0; j < meta.length; j++) {
      if (i === j) continue;
      const c2 = meta[j];

      // Check if bounding box of c1 is inside bounding box of c2
      if (
        c1.bounds.minX >= c2.bounds.minX &&
        c1.bounds.maxX <= c2.bounds.maxX &&
        c1.bounds.minY >= c2.bounds.minY &&
        c1.bounds.maxY <= c2.bounds.maxY &&
        c1.area < c2.area
      ) {
        if (isPointInsidePolygon(c1.testPoint, c2.points)) {
          c1.enclosedBy.push(j);
        }
      }
    }
    c1.depth = c1.enclosedBy.length;
  }

  // 3. CAM Sorting:
  // Sort deeper contours (inner holes) FIRST.
  // Within the same depth, sort smaller area first.
  meta.sort((a, b) => {
    if (b.depth !== a.depth) {
      return b.depth - a.depth; // Deeper cuts first
    }
    return a.area - b.area;     // Smaller areas first
  });

  return meta.map((item) => ({
    id: item.id,
    pointsMm: item.points,
    isHole: item.depth % 2 === 1,
    depth: item.depth,
    areaMm2: item.area,
    lengthMm: item.length,
    bounds: item.bounds,
  }));
}

// ==========================================
// 6. CURVE SMOOTHING & PATH FORMATTING
// ==========================================

/**
 * Converts a closed polygon into an SVG path string.
 * Supports sharp linear segments or Catmull-Rom cubic Bézier curve smoothing.
 * 
 * @param {Array<[number, number]>} points - Array of points in mm
 * @param {boolean} isSmooth - Whether to fit cubic Béziers
 * @returns {string} SVG path 'd' string
 */
export function formatSvgPath(points, isSmooth = false) {
  if (!points || points.length < 2) return '';

  const n = points.length - 1; // Exclude redundant last point if identical to first
  const pts = points.slice(0, n);
  if (pts.length < 2) return '';

  if (!isSmooth || pts.length < 3) {
    let d = `M ${pts[0][0].toFixed(3)} ${pts[0][1].toFixed(3)}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i][0].toFixed(3)} ${pts[i][1].toFixed(3)}`;
    }
    d += ' Z';
    return d;
  }

  // Catmull-Rom cubic Bézier curve fitting
  const count = pts.length;
  let d = `M ${pts[0][0].toFixed(3)} ${pts[0][1].toFixed(3)}`;

  for (let i = 0; i < count; i++) {
    const pPrev = pts[(i - 1 + count) % count];
    const pCurr = pts[i];
    const pNext = pts[(i + 1) % count];
    const pNext2 = pts[(i + 2) % count];

    // Sharp corner detection (angle check) to preserve sharp mechanical corners
    const v1x = pCurr[0] - pPrev[0];
    const v1y = pCurr[1] - pPrev[1];
    const v2x = pNext[0] - pCurr[0];
    const v2y = pNext[1] - pCurr[1];
    const dot = v1x * v2x + v1y * v2y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    const cosAngle = len1 * len2 > 0 ? dot / (len1 * len2) : 1;

    // If corner turn is very sharp (> 110 deg turn, cosAngle < -0.34), keep straight
    if (cosAngle < -0.34) {
      d += ` L ${pNext[0].toFixed(3)} ${pNext[1].toFixed(3)}`;
      continue;
    }

    // Catmull-Rom control points
    const c1x = pCurr[0] + (pNext[0] - pPrev[0]) / 6;
    const c1y = pCurr[1] + (pNext[1] - pPrev[1]) / 6;
    const c2x = pNext[0] - (pNext2[0] - pCurr[0]) / 6;
    const c2y = pNext[1] - (pNext2[1] - pCurr[0]) / 6;

    d += ` C ${c1x.toFixed(3)} ${c1y.toFixed(3)}, ${c2x.toFixed(3)} ${c2y.toFixed(3)}, ${pNext[0].toFixed(3)} ${pNext[1].toFixed(3)}`;
  }

  d += ' Z';
  return d;
}

/**
 * Discretizes a cubic Bézier curve segment into sampled points for DXF R12 compatibility
 */
function sampleCubicBezier(p0, c1, c2, p1, steps = 6) {
  const result = [];
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    const uuu = uu * u;
    const ttt = tt * t;

    const x =
      uuu * p0[0] + 3 * uu * t * c1[0] + 3 * u * tt * c2[0] + ttt * p1[0];
    const y =
      uuu * p0[1] + 3 * uu * t * c1[1] + 3 * u * tt * c2[1] + ttt * p1[1];
    result.push([x, y]);
  }
  return result;
}

/**
 * Prepares polyline points for DXF R12 export.
 * If smoothed, discretizes Béziers into linear CAD vertices.
 */
export function prepareDxfPolylinePoints(points, isSmooth = false) {
  if (!points || points.length < 2) return [];
  if (!isSmooth || points.length < 4) return points;

  const n = points.length - 1;
  const pts = points.slice(0, n);
  const count = pts.length;
  const sampled = [pts[0]];

  for (let i = 0; i < count; i++) {
    const pPrev = pts[(i - 1 + count) % count];
    const pCurr = pts[i];
    const pNext = pts[(i + 1) % count];
    const pNext2 = pts[(i + 2) % count];

    const c1x = pCurr[0] + (pNext[0] - pPrev[0]) / 6;
    const c1y = pCurr[1] + (pNext[1] - pPrev[1]) / 6;
    const c2x = pNext[0] - (pNext2[0] - pCurr[0]) / 6;
    const c2y = pNext[1] - (pNext2[1] - pCurr[0]) / 6;

    const bezierPoints = sampleCubicBezier(
      pCurr,
      [c1x, c1y],
      [c2x, c2y],
      pNext,
      6
    );
    for (let b = 0; b < bezierPoints.length; b++) {
      sampled.push(bezierPoints[b]);
    }
  }

  return sampled;
}

// ==========================================
// 7. COMPREHENSIVE VECTORIZATION PIPELINE
// ==========================================

/**
 * Master pipeline orchestrating preprocessing, tracing, simplification,
 * scaling, and CAM classification.
 */
export function runVectorizationPipeline({
  imageElement,
  targetWidthMm = 120,
  targetHeightMm = null,
  threshold = 128,
  contrast = 0,
  brightness = 0,
  invert = false,
  useOtsu = false,
  // Authentic Potrace (Inkscape) parameters:
  turdSize = 4,           // Suppress speckles (px area)
  alphaMax = 1.0,         // Smooth corners (0.0 = polygon .. 1.334 = max smooth)
  optCurve = true,        // Optimize / merge adjacent Bézier curves
  optTolerance = 0.2,     // Curve optimization tolerance
  layerMode = 'fill-stroke', // 'fill-stroke' (Red fill + Blue 0.125mm stroke) | 'cut' | 'engrave'
  strokeWidthMm = 0.125,  // Exact stroke width in mm (default 0.125mm)
}) {
  const preprocessed = preprocessImageToBitmap({
    imageElement,
    maxDimension: 960,
    threshold,
    contrast,
    brightness,
    invert,
    useOtsu,
  });

  if (!preprocessed) {
    return null;
  }

  const { width: pxW, height: pxH, binaryGrid, activeThreshold, aspectRatio } =
    preprocessed;

  // Physical mm dimensions (1 SVG unit = 1 mm)
  const finalWidthMm = Math.max(10, Number(targetWidthMm) || 120);
  const finalHeightMm =
    targetHeightMm && Number(targetHeightMm) > 0
      ? Number(targetHeightMm)
      : Number((finalWidthMm / aspectRatio).toFixed(2));

  const scaleX = finalWidthMm / pxW;
  const scaleY = finalHeightMm / pxH;

  // Authentic Potrace tracing (Inkscape Trace Bitmap engine)
  const potraceContours = traceBitmapPotrace(binaryGrid, pxW, pxH, {
    scaleX,
    scaleY,
    turdSize: Math.max(0, Math.round(turdSize)),
    turnPolicy: 'minority',
    alphaMax: Math.max(0, Math.min(1.334, Number(alphaMax))),
    optCurve: Boolean(optCurve),
    optTolerance: Math.max(0.02, Math.min(2.0, Number(optTolerance))),
  });

  let totalVertices = 0;
  let totalCutLengthMm = 0;
  let outerCount = 0;
  let holeCount = 0;

  const targetLayer = layerMode === 'engrave' ? 'ENGRAVE' : 'CUT';

  const enrichedContours = potraceContours.map((c) => {
    totalVertices += c.nodeCount;
    totalCutLengthMm += c.lengthMm;
    if (c.isHole) holeCount++;
    else outerCount++;

    return {
      ...c,
      pointsMm: c.dxfPoints,
      layer: targetLayer,
    };
  });

  // Single compound path with fill-rule="evenodd" so Red fill punches inner holes cleanly (just like Inkscape!)
  const compoundSvgPathD = enrichedContours.map((c) => c.svgPathD).join(' ');

  return {
    contours: enrichedContours,
    compoundSvgPathD,
    dimensions: {
      widthMm: finalWidthMm,
      heightMm: finalHeightMm,
      aspectRatio,
    },
    stats: {
      totalContours: enrichedContours.length,
      outerCount,
      holeCount,
      totalVertices,
      totalCutLengthMm: Number(totalCutLengthMm.toFixed(1)),
      activeThreshold,
    },
    layerMode,
    strokeWidthMm: Number(strokeWidthMm) || 0.125,
  };
}

// ==========================================
// 8. DOCUMENT EXPORTERS
// ==========================================

/**
 * Builds standard 1:1 metric mm SVG document (Inkscape / LightBurn ready)
 * Supports direct Red fill (#ef4444) + Blue border (#2563eb) at 0.125 mm!
 */
export function buildVectorizerSvgString({
  vectorResult,
  title,
  description,
  lang = 'es',
}) {
  if (!vectorResult || !vectorResult.contours) return '';

  const resolvedTitle =
    title ?? (lang === 'en' ? 'Laser Kit Vectorized (Potrace)' : 'Vectorizado Laser Kit (Potrace)');
  const resolvedDescription =
    description ??
    (lang === 'en'
      ? 'Vectorized with Potrace engine (Inkscape) in Laser Kit Suite'
      : 'Vectorizado con motor Potrace (Inkscape) en Laser Kit Suite');

  const { dimensions, compoundSvgPathD, layerMode, strokeWidthMm = 0.125 } = vectorResult;
  const sw = Number(strokeWidthMm).toFixed(3).replace(/0+$/, '').replace(/\.$/, '') || '0.125';

  let fillAttr = '#ef4444';
  let strokeAttr = '#2563eb';
  let strokeWidthAttr = sw;

  if (layerMode === 'cut') {
    fillAttr = 'none';
    strokeAttr = '#2563eb';
    strokeWidthAttr = sw;
  } else if (layerMode === 'engrave') {
    fillAttr = '#ef4444';
    strokeAttr = 'none';
    strokeWidthAttr = '0';
  }

  const contentXml = `  <g id="potrace-vector-layer">
    <path
      id="vectorized-artwork"
      d="${compoundSvgPathD}"
      fill="${fillAttr}"
      fill-rule="evenodd"
      stroke="${strokeAttr}"
      stroke-width="${strokeWidthAttr}"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </g>`;

  return buildLaserSvgDocument({
    widthMm: dimensions.widthMm,
    heightMm: dimensions.heightMm,
    contentXml,
    title: resolvedTitle,
    description: resolvedDescription,
  });
}

/**
 * Builds standard AutoCAD R12 DXF document with Y-axis flip.
 * Exports CUT (Blue ACI 5) contours; in fill-stroke/engrave also keeps clean CAM ordering (holes first).
 */
export function buildVectorizerDxfString(vectorResult) {
  if (!vectorResult || !vectorResult.contours) return '';

  const { dimensions, contours, layerMode } = vectorResult;
  const targetLayer = layerMode === 'engrave' ? 'ENGRAVE' : 'CUT';
  const dxf = new DxfDocument(dimensions.heightMm);

  for (let i = 0; i < contours.length; i++) {
    const c = contours[i];
    if (c.dxfPoints && c.dxfPoints.length >= 3) {
      dxf.addPolyline(c.dxfPoints, true, targetLayer);
    }
  }

  return dxf.buildDxf();
}
