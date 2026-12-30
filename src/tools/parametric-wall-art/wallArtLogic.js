/**
 * Parametric Wall Art — Architectural 3D Sliced Wood Wave Sculpture Engine
 *
 * Generates N parallel vertical (or horizontal) contoured wood ribs interlocked
 * onto 2 slotted backer rails with exact Kerf compensation, numbered engraving,
 * real-time heightmap image relief support, and 1:1 mm CAM SVG/DXF export.
 */

import { DxfDocument } from '../../utils/dxfExporter.js';
import { buildLaserSvgDocument } from '../../utils/svgExporter.js';

export const WAVE_PATTERNS = [
  { id: 'organic',  name: 'Onda Orgánica',      nameEn: 'Organic Wave',    desc: 'Ondulación fluida de estudio arquitectónico.', descEn: 'Fluid architectural studio wave undulation.' },
  { id: 'ripple',   name: 'Impacto Radial',     nameEn: 'Radial Ripple',   desc: 'Ondas concéntricas desde un punto focal.', descEn: 'Concentric ripples radiating from a focal point.' },
  { id: 'dunes',    name: 'Dunas del Desierto', nameEn: 'Desert Dunes',    desc: 'Crestas diagonales suaves superpuestas.', descEn: 'Soft overlapping diagonal dune ridges.' },
  { id: 'vortex',   name: 'Torsión / Vórtice',  nameEn: 'Twist / Vortex',  desc: 'Lazo paramétrico con giro sinusoidal.', descEn: 'Parametric loop with sinusoidal twist.' },
  { id: 'image',    name: 'Foto a Relieve',     nameEn: 'Photo to Relief', desc: 'Esculpe las costillas usando la luz de una foto.', descEn: 'Sculpts the ribs using luminance from a photo.' },
];

export const WALL_FINISHES = [
  { id: 'birch',   name: 'Abedul Natural', nameEn: 'Natural Birch',  face: '#d8ba8e', edge: '#5a391e' },
  { id: 'walnut',  name: 'Nogal Oscuro',   nameEn: 'Dark Walnut',    face: '#6b4528', edge: '#261409' },
  { id: 'oak',     name: 'Roble Miel',     nameEn: 'Honey Oak',      face: '#c69358', edge: '#4d2f14' },
  { id: 'charcoal',name: 'Grafito Mate',   nameEn: 'Matte Charcoal', face: '#2b323d', edge: '#11151b' },
  { id: 'nordic',  name: 'Degradado Azul', nameEn: 'Blue Gradient',  face: '#38bdf8', edge: '#0c273b', isGradient: true },
];

/**
 * Extracts a normalized [0..1] luminance heightmap grid from an Image element
 */
export function extractImageHeightmap(imgEl, w = 96, h = 96) {
  if (!imgEl) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(imgEl, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const grid = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const lum = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
    // Darker areas protrude further forward (classic sculptural contrast)
    grid[i] = 1 - lum;
  }
  return { grid, w, h };
}

function evaluateRelief(u, v, { patternId, frequency, phase, heightmap }) {
  // u in [0..1] across rib index (X), v in [0..1] along rib height (Y)
  if (patternId === 'image' && heightmap) {
    const gx = Math.min(heightmap.w - 1, Math.max(0, Math.floor(u * (heightmap.w - 1))));
    const gy = Math.min(heightmap.h - 1, Math.max(0, Math.floor((1 - v) * (heightmap.h - 1))));
    return heightmap.grid[gy * heightmap.w + gx];
  }

  const f = frequency * Math.PI * 2;
  const p = phase;

  if (patternId === 'ripple') {
    const dx = u - 0.5;
    const dy = v - 0.5;
    const r = Math.hypot(dx, dy);
    const val = Math.cos(r * f * 1.4 - p) * Math.exp(-r * 1.4);
    return 0.5 + 0.5 * val;
  }

  if (patternId === 'dunes') {
    const d1 = Math.sin((u * 0.85 + v * 0.55) * f + p);
    const d2 = Math.sin((u * 0.35 - v * 0.75) * f * 0.65 - p * 0.5);
    return 0.5 + 0.34 * d1 + 0.16 * d2;
  }

  if (patternId === 'vortex') {
    const cx = u - 0.5;
    const cy = v - 0.5;
    const angle = Math.atan2(cy, cx);
    const dist = Math.hypot(cx, cy);
    const val = Math.sin(angle * 2 + dist * f * 1.3 + p);
    return 0.5 + 0.45 * val * (1 - dist * 0.5);
  }

  // 'organic' (architectural flowing waves)
  const w1 = Math.sin(u * f + Math.sin(v * Math.PI * 2 + p) * 1.2 + p);
  const w2 = Math.cos(v * f * 0.8 - u * Math.PI + p * 0.7);
  return 0.5 + 0.32 * w1 + 0.18 * w2;
}

function polyLen(pts) {
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    len += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return len;
}

export function generateParametricWallArt({
  widthMm = 420,
  heightMm = 280,
  ribCount = 24,
  thicknessMm = 4.0,
  kerfMm = 0.15,
  baseDepthMm = 18,
  waveAmpMm = 36,
  patternId = 'organic',
  frequency = 1.6,
  phase = 0.6,
  heightmap = null,
  partSpacing = 5,
  lang = 'es',
}) {
  const N = Math.max(8, Math.min(48, Math.round(ribCount)));
  const t = Math.max(1.5, Math.min(10, Number(thicknessMm) || 4.0));
  const slotW = Math.max(0.8, t - kerfMm);
  const pitchX = widthMm / Math.max(1, N - 1);

  // Rail mounting positions at 22% and 78% of sculpture height
  const railY1 = heightMm * 0.22;
  const railY2 = heightMm * 0.78;
  const railDepth = Math.min(baseDepthMm * 0.85, 16);
  const halfSlotDepth = railDepth * 0.5;

  const ribs = [];
  const samplesY = 36;

  for (let i = 0; i < N; i++) {
    const u = N > 1 ? i / (N - 1) : 0.5;
    const xPos = -widthMm / 2 + i * pitchX;

    // Local rib 2D coordinates:
    //   rx in [0 .. maxDepth] (0 = flat back against wall, +rx = protruding forward)
    //   ry in [0 .. heightMm] (0 = bottom, heightMm = top)
    const pts = [];

    // 1. Flat back edge (rx = 0) going bottom (0) -> top (heightMm) with 2 half-lap rail slots
    const sw2 = slotW / 2;
    pts.push([0, 0]);
    // Slot 1 at railY1
    pts.push([0, railY1 - sw2]);
    pts.push([halfSlotDepth, railY1 - sw2]);
    pts.push([halfSlotDepth, railY1 + sw2]);
    pts.push([0, railY1 + sw2]);
    // Slot 2 at railY2
    pts.push([0, railY2 - sw2]);
    pts.push([halfSlotDepth, railY2 - sw2]);
    pts.push([halfSlotDepth, railY2 + sw2]);
    pts.push([0, railY2 + sw2]);
    pts.push([0, heightMm]);

    // 2. Wavy sculpted front contour going top (heightMm) -> bottom (0)
    let maxD = baseDepthMm;
    for (let s = samplesY; s >= 0; s--) {
      const v = s / samplesY;
      const hVal = Math.max(0, Math.min(1, evaluateRelief(u, v, { patternId, frequency, phase, heightmap })));
      // Smooth taper slightly near top & bottom ends for crisp architectural silhouette
      const depth = baseDepthMm + hVal * waveAmpMm;
      if (depth > maxD) maxD = depth;
      pts.push([depth, v * heightMm]);
    }

    ribs.push({
      id: `rib-${i + 1}`,
      name: `R${String(i + 1).padStart(2, '0')}`,
      index: i,
      type: 'rib',
      width: maxD,
      height: heightMm,
      outer: pts,
      // 3D pose: Rib stands vertically in YZ plane, extruded thickness `t` along X!
      // Local (rx -> +Z, ry -> +Y, z -> -X) using Ry(-90°) at (xPos + t/2, -heightMm/2, 0)
      pos: [xPos + t / 2, -heightMm / 2, 0],
      rot: [0, -Math.PI / 2, 0],
      explode: [(u - 0.5) * 65, 0, 28],
    });
  }

  // Build 2 Slotted Backer Rails (run along X from -widthMm/2 to +widthMm/2)
  const rails = [
    { id: 'rail-bot', name: lang === 'en' ? 'BOT RAIL' : 'RIEL INF', yCenter: railY1 },
    { id: 'rail-top', name: lang === 'en' ? 'TOP RAIL' : 'RIEL SUP', yCenter: railY2 },
  ].map((rDef, rIdx) => {
    const railLen = widthMm + 16;
    const xStart = -railLen / 2;
    const pts = [];
    // Local rail coordinates: u in [0 .. railLen], v in [0 .. railDepth]
    // Bottom edge v = 0 (back against wall): flat
    pts.push([0, 0], [railLen, 0]);
    // Top edge v = railDepth (front facing ribs): notched at every rib position!
    const sw2 = slotW / 2;
    pts.push([railLen, railDepth]);
    for (let i = N - 1; i >= 0; i--) {
      const cx = (railLen - widthMm) / 2 + i * pitchX;
      pts.push([cx + sw2, railDepth]);
      pts.push([cx + sw2, halfSlotDepth]);
      pts.push([cx - sw2, halfSlotDepth]);
      pts.push([cx - sw2, railDepth]);
    }
    pts.push([0, railDepth]);

    return {
      id: rDef.id,
      name: rDef.name,
      type: 'rail',
      width: railLen,
      height: railDepth,
      outer: pts,
      // 3D pose: Horizontal plate lying in XZ plane at Y = -heightMm/2 + yCenter
      // Rx(+90°) maps local (u -> +X, v -> +Z, z -> -Y)
      pos: [xStart, -heightMm / 2 + rDef.yCenter + t / 2, 0],
      rot: [Math.PI / 2, 0, 0],
      explode: [0, rIdx === 0 ? -30 : 30, -35],
    };
  });

  // Pack all ribs + 2 rails cleanly on 2D Cutting Sheet
  const allParts = [...ribs, ...rails];
  const margin = 8;
  const maxRowW = Math.max(widthMm + 30, 560);
  let curX = margin;
  let curY = margin;
  let rowH = 0;
  let maxSheetW = 0;
  let totalCutMm = 0;

  const placedParts = allParts.map((part) => {
    const pw = part.width;
    const ph = part.height;

    if (curX + pw > maxRowW && curX > margin) {
      curX = margin;
      curY += rowH + partSpacing;
      rowH = 0;
    }

    const ox = curX;
    const oy = curY;
    const svgOuter = part.outer.map(([x, y]) => [ox + x, oy + (ph - y)]);
    totalCutMm += polyLen(svgOuter);

    const placed = {
      ...part,
      svgOuter,
      labelX: ox + Math.min(pw * 0.45, 11),
      labelY: oy + ph * 0.5,
    };

    curX += pw + partSpacing;
    if (curX > maxSheetW) maxSheetW = curX;
    if (ph > rowH) rowH = ph;
    return placed;
  });

  const sheetWidthMm = Math.ceil(maxSheetW + margin);
  const sheetHeightMm = Math.ceil(curY + rowH + margin);

  return {
    widthMm,
    heightMm,
    thicknessMm: t,
    maxDepthMm: baseDepthMm + waveAmpMm,
    parts: allParts,
    placedParts,
    sheetWidthMm,
    sheetHeightMm,
    stats: {
      ribCount: N,
      partCount: allParts.length,
      totalCutM: Number((totalCutMm / 1000).toFixed(2)),
      sheetW: sheetWidthMm,
      sheetH: sheetHeightMm,
    },
  };
}

export function exportWallArtSvg(data, { includeLabels = true } = {}) {
  let xml = `  <g id="wall-art-cuts" class="cut">\n`;
  for (const p of data.placedParts) {
    xml += `    <polygon id="${p.id}" points="${p.svgOuter.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}" />\n`;
  }
  xml += `  </g>\n`;

  if (includeLabels) {
    xml += `  <g id="wall-art-labels" class="engrave" font-family="monospace" font-size="3.2" text-anchor="middle">\n`;
    for (const p of data.placedParts) {
      xml += `    <text x="${p.labelX.toFixed(2)}" y="${p.labelY.toFixed(2)}">${p.name}</text>\n`;
    }
    xml += `  </g>\n`;
  }

  return buildLaserSvgDocument({
    widthMm: data.sheetWidthMm,
    heightMm: data.sheetHeightMm,
    contentXml: xml,
    title: `Laser Kit Parametric Wall Art (${data.widthMm}x${data.heightMm}mm)`,
    description: 'Architectural sliced wood wave wall sculpture (Blue=Cut, Red=Engrave)',
  });
}

export function exportWallArtDxf(data) {
  const dxf = new DxfDocument(data.sheetHeightMm);
  for (const p of data.placedParts) {
    if (p.svgOuter && p.svgOuter.length >= 3) {
      dxf.addPolyline(p.svgOuter, true, 'CUT');
    }
  }
  return dxf.buildDxf();
}
