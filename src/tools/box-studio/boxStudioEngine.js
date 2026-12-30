/**
 * Box Studio 3D — Parametric CAD/CAM Laser Box Engine
 *
 * Canonical 3D coordinate system (Y-up, right-handed, mm):
 *   X: [0 .. W] (Left = 0, Right = W)
 *   Y: [0 .. H] (Bottom = 0, Top = H)
 *   Z: [0 .. D] (Back = 0, Front = D)
 *
 * Every panel is defined in local 2D coordinates (u in [0..panelW], v in [0..panelH]),
 * with optional inner cutout `holes` (mortise slots, finger handles, hinge cutouts).
 * Extruding each panel along local +z in [0..t] and applying its 3D transform
 * produces a 100% CAD-faithful 3D model identical to the exported DXF/SVG cut paths.
 *
 * CAM Color Standard:
 *   CUT     -> Blue    (#2563eb / DXF ACI 5)
 *   ENGRAVE -> Red     (#ef4444 / DXF ACI 1)
 *   SCORE   -> Magenta (#a855f7 / DXF ACI 6)
 */

import { DxfDocument } from '../../utils/dxfExporter.js';
import { buildLaserSvgDocument } from '../../utils/svgExporter.js';

// ============================================================================
// 1. PRESETS, MATERIALS & LID DEFINITIONS
// ============================================================================

export const BOX_PRESETS = [
  { id: 'card-deck',   name: 'Baraja cartas',    nameEn: 'Card deck',    w: 70,  h: 95,  d: 26,  lidType: 'slide',       cols: 1, rows: 1, thickness: 3 },
  { id: 'gift-s',      name: 'Regalo S',         nameEn: 'Gift box S',   w: 120, h: 60,  d: 80,  lidType: 'slip-on',     cols: 1, rows: 1, thickness: 3 },
  { id: 'gift-m',      name: 'Regalo M',         nameEn: 'Gift box M',   w: 200, h: 80,  d: 150, lidType: 'pin-hinge',   cols: 1, rows: 1, thickness: 3 },
  { id: 'gift-l',      name: 'Regalo L',         nameEn: 'Gift box L',   w: 300, h: 100, d: 200, lidType: 'handle',      cols: 1, rows: 1, thickness: 4 },
  { id: 'jewelry',     name: 'Joyero',           nameEn: 'Jewelry box',  w: 180, h: 65,  d: 120, lidType: 'pin-hinge',   cols: 3, rows: 2, thickness: 3 },
  { id: 'pen-holder',  name: 'Portalápices',     nameEn: 'Pen holder',   w: 220, h: 85,  d: 80,  lidType: 'none',        cols: 3, rows: 1, thickness: 3 },
  { id: 'organizer-s', name: 'Organizador S',    nameEn: 'Organizer S',  w: 200, h: 50,  d: 150, lidType: 'none',        cols: 3, rows: 2, thickness: 3 },
  { id: 'organizer-m', name: 'Organizador M',    nameEn: 'Organizer M',  w: 300, h: 60,  d: 200, lidType: 'none',        cols: 4, rows: 3, thickness: 3 },
  { id: 'tool-box',    name: 'Caja taller',      nameEn: 'Workshop box', w: 320, h: 80,  d: 220, lidType: 'double-door', cols: 3, rows: 2, thickness: 4 },
  { id: 'wine-box',    name: 'Botella vino',     nameEn: 'Wine bottle',  w: 100, h: 350, d: 100, lidType: 'slide',       cols: 1, rows: 1, thickness: 4 },
];

export const MATERIAL_PRESETS = [
  { id: 'birch',     name: 'Abedul',      nameEn: 'Birch',       faceColor: '#d9bc92', grainColor: '#c4a173', edgeColor: '#5c3b1e', roughness: 0.78, metalness: 0.02, opacity: 1.0 },
  { id: 'mdf',       name: 'MDF',         nameEn: 'MDF',         faceColor: '#a6835b', grainColor: '#916f49', edgeColor: '#3f2814', roughness: 0.90, metalness: 0.0,  opacity: 1.0 },
  { id: 'walnut',    name: 'Nogal',       nameEn: 'Walnut',      faceColor: '#6f482b', grainColor: '#52321b', edgeColor: '#261408', roughness: 0.72, metalness: 0.04, opacity: 1.0 },
  { id: 'bamboo',    name: 'Bambú',       nameEn: 'Bamboo',      faceColor: '#d8b46c', grainColor: '#bf994c', edgeColor: '#61431b', roughness: 0.65, metalness: 0.04, opacity: 1.0 },
  { id: 'cardboard', name: 'Cartón',      nameEn: 'Cardboard',   faceColor: '#b58d63', grainColor: '#9c754d', edgeColor: '#593e24', roughness: 0.95, metalness: 0.0,  opacity: 1.0 },
  { id: 'matte-blk', name: 'Negro mate',  nameEn: 'Matte black', faceColor: '#272c35', grainColor: '#1f242c', edgeColor: '#101318', roughness: 0.85, metalness: 0.08, opacity: 1.0 },
  { id: 'acrylic',   name: 'Metacrilato', nameEn: 'Acrylic',     faceColor: '#7dd3fc', grainColor: '#bae6fd', edgeColor: '#38bdf8', roughness: 0.12, metalness: 0.1,  opacity: 0.42 },
];

export const LID_TYPES = [
  { id: 'none',        name: 'Sin tapa (Abierta)',     nameEn: 'No lid (Open)',        desc: 'Caja abierta o bandeja. Permite inclinación superior.', descEn: 'Open box or tray. Supports top slope.' },
  { id: 'flat',        name: 'Tapa plana encajable',   nameEn: 'Flat fitted lid',      desc: 'Tapa plana con marco interior de posicionamiento.',     descEn: 'Flat lid with inner alignment stopper frame.' },
  { id: 'handle',      name: 'Tapa con asa / muesca',  nameEn: 'Handle / cutout lid',  desc: 'Tapa encajable con ranura ergonómica central.',         descEn: 'Fitted lid with centered ergonomic finger slot.' },
  { id: 'pin-hinge',   name: 'Bisagra de pasador',     nameEn: 'Pin-hinge lid',        desc: 'Tapa abatible con pivotes laterales en madera.',        descEn: 'Hinged flip lid with wooden side pivot pins.' },
  { id: 'slide',       name: 'Tapa deslizante',        nameEn: 'Sliding lid',          desc: 'Tapa corredera guiada por ranuras laterales.',          descEn: 'Sliding lid guided by side wall channels.' },
  { id: 'slip-on',     name: 'Tapa telescópica',       nameEn: 'Slip-on lid',          desc: 'Tapa tipo caja de zapatos que envuelve el cuerpo.',     descEn: 'Shoebox-style telescoping lid wrapping the body.' },
  { id: 'double-door', name: 'Doble puerta abatible',  nameEn: 'Double swing doors',   desc: 'Dos hojas abatibles simétricas sobre bisagras.',        descEn: 'Two symmetric hinged swing doors.' },
  { id: 'finger-cube', name: 'Cubo cerrado (6 caras)', nameEn: 'Closed cube (6 sides)', desc: 'Caja completamente cerrada con dientes en las 6 caras.', descEn: 'Fully enclosed box with finger joints on all 6 sides.' },
];

export const SHEET_PRESETS = [
  { id: 'auto',    name: 'Automático',       nameEn: 'Automatic',    w: 0,   h: 0 },
  { id: '300x200', name: '300 × 200 mm',     nameEn: '300 × 200 mm', w: 300, h: 200 },
  { id: '400x300', name: '400 × 300 mm',     nameEn: '400 × 300 mm', w: 400, h: 300 },
  { id: '400x400', name: '400 × 400 mm',     nameEn: '400 × 400 mm', w: 400, h: 400 },
  { id: '600x400', name: '600 × 400 mm',     nameEn: '600 × 400 mm', w: 600, h: 400 },
  { id: '900x600', name: '900 × 600 mm',     nameEn: '900 × 600 mm', w: 900, h: 600 },
];

// ============================================================================
// 2. POLYGON & EDGE HELPERS (100% Orthogonal, Clean Vertices)
// ============================================================================

function cleanPoly(pts) {
  if (!pts || pts.length < 3) return pts || [];
  const dedup = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (dedup.length === 0) {
      dedup.push([p[0], p[1]]);
    } else {
      const prev = dedup[dedup.length - 1];
      if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.002) {
        dedup.push([p[0], p[1]]);
      }
    }
  }
  if (dedup.length > 1) {
    const first = dedup[0];
    const last = dedup[dedup.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.002) {
      dedup.pop();
    }
  }
  // Remove collinear intermediate vertices
  const res = [];
  const n = dedup.length;
  for (let i = 0; i < n; i++) {
    const prev = dedup[(i - 1 + n) % n];
    const curr = dedup[i];
    const next = dedup[(i + 1) % n];
    const vx1 = curr[0] - prev[0];
    const vy1 = curr[1] - prev[1];
    const vx2 = next[0] - curr[0];
    const vy2 = next[1] - curr[1];
    const cross = Math.abs(vx1 * vy2 - vy1 * vx2);
    const len1 = Math.hypot(vx1, vy1);
    const len2 = Math.hypot(vx2, vy2);
    if (len1 > 0.001 && len2 > 0.001 && cross / (len1 * len2) > 0.0005) {
      res.push(curr);
    }
  }
  return res;
}

/**
 * Computes symmetric odd number of finger segments along a given length
 */
function calcFingerCount(len, fingerSize) {
  const safeSize = Math.max(4, fingerSize);
  let count = Math.round(len / safeSize);
  if (count % 2 === 0) count++;
  return Math.max(3, count);
}

/**
 * Builds orthogonal finger-joint vertices along a straight edge from (x0, y0) to (x1, y1).
 * `nx, ny` is the unit OUTWARD normal (direction teeth stick out by `depth`).
 * The baseline is the recessed line; teeth extend outward by `+depth` along `(nx, ny)`.
 *
 * Wait: to match canonical outer bounds, we define:
 * - Outer boundary line = from (x0, y0) to (x1, y1)
 * - Inward normal = (inx, iny) (points INTO the panel interior)
 * - Teeth lie on the outer line (offset = 0); notches are recessed inward by `depth` along (inx, iny).
 */
function appendFingerEdge(pts, {
  x0, y0, x1, y1,
  inx, iny,          // Unit vector pointing INTO the panel
  depth,             // Thickness t
  count,             // Odd number of segments
  endsAreTeeth,      // true: i=0,2,4.. are teeth (at offset 0); false: i=1,3.. are teeth
  kerfHalf = 0,      // +kerf/2 widens teeth and narrows slots
}) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const totalLen = Math.hypot(dx, dy);
  if (totalLen < 0.1 || count < 1) {
    pts.push([x0, y0], [x1, y1]);
    return;
  }
  const ux = dx / totalLen;
  const uy = dy / totalLen;
  const segLen = totalLen / count;

  for (let i = 0; i < count; i++) {
    const isTooth = endsAreTeeth ? (i % 2 === 0) : (i % 2 === 1);
    const offset = isTooth ? 0 : depth;

    // Apply kerf widening on teeth and narrowing on slots (clamped at outer ends 0 and totalLen)
    let dStart = i * segLen;
    let dEnd = (i + 1) * segLen;
    if (i > 0) {
      dStart += isTooth ? -kerfHalf : kerfHalf;
    }
    if (i < count - 1) {
      dEnd += isTooth ? kerfHalf : -kerfHalf;
    }
    dStart = Math.max(0, Math.min(totalLen, dStart));
    dEnd = Math.max(dStart, Math.min(totalLen, dEnd));

    const pStart = [
      x0 + ux * dStart + inx * offset,
      y0 + uy * dStart + iny * offset,
    ];
    const pEnd = [
      x0 + ux * dEnd + inx * offset,
      y0 + uy * dEnd + iny * offset,
    ];

    if (i > 0) {
      // Transition step orthogonal to edge
      const prevTooth = endsAreTeeth ? ((i - 1) % 2 === 0) : ((i - 1) % 2 === 1);
      const prevOffset = prevTooth ? 0 : depth;
      pts.push([
        x0 + ux * dStart + inx * prevOffset,
        y0 + uy * dStart + iny * prevOffset,
      ]);
    }
    pts.push(pStart);
    pts.push(pEnd);
  }
}

/**
 * Generates a rounded stadium/capsule polygon (for handle cutouts)
 */
function makeStadiumHole(cx, cy, w, h, steps = 10) {
  const r = Math.min(w, h) / 2;
  const straight = Math.max(0, w - 2 * r);
  const pts = [];
  // Right semicircle
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI;
    pts.push([cx + straight / 2 + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  // Left semicircle
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI / 2 + (i / steps) * Math.PI;
    pts.push([cx - straight / 2 + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/**
 * Generates a rectangular mortise hole polygon (CCW)
 */
function makeRectHole(cx, cy, w, h) {
  const hw = w / 2;
  const hh = h / 2;
  return [
    [cx - hw, cy - hh],
    [cx + hw, cy - hh],
    [cx + hw, cy + hh],
    [cx - hw, cy + hh],
  ];
}

/**
 * Generates a circular hole polygon
 */
function makeCircleHole(cx, cy, r, steps = 20) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function makeRoundedRectPoly(x, y, w, h, r, steps = 6) {
  const rad = Math.max(0, Math.min(r, w / 2 - 0.1, h / 2 - 0.1));
  if (rad < 0.2) {
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  }
  const pts = [];
  // Bottom-left -> Bottom-right -> Top-right -> Top-left (CCW)
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (i / steps) * (Math.PI / 2);
    pts.push([x + rad + Math.cos(a) * rad, y + rad + Math.sin(a) * rad]);
  }
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2);
    pts.push([x + w - rad + Math.cos(a) * rad, y + rad + Math.sin(a) * rad]);
  }
  for (let i = 0; i <= steps; i++) {
    const a = 0 + (i / steps) * (Math.PI / 2);
    pts.push([x + w - rad + Math.cos(a) * rad, y + h - rad + Math.sin(a) * rad]);
  }
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI / 2 + (i / steps) * (Math.PI / 2);
    pts.push([x + rad + Math.cos(a) * rad, y + h - rad + Math.sin(a) * rad]);
  }
  return cleanPoly(pts);
}

/**
 * Computes perimeter length of a closed polygon in mm
 */
function polyLength(pts) {
  if (!pts || pts.length < 2) return 0;
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    len += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return len;
}

// ============================================================================
// 3. MAIN PARAMETRIC BOX STUDIO GENERATOR
// ============================================================================

export function generateBoxStudio(config) {
  const {
    measureMode = 'inside', // 'inside' | 'outside' | 'cell'
    width: rawW = 150,
    depth: rawD = 100,
    height: rawH = 50,
    thickness: rawT = 3.0,
    kerf: rawKerf = 0.15,
    fingerSize = 10,
    alternateCorners = false,
    hasFeet = false,
    footHeight = 10,

    // Dividers
    columns = 1,            // Cells along X (columns - 1 X-dividers)
    rows = 1,               // Cells along Z (rows - 1 Y-dividers)
    enableXDividers = true,
    enableYDividers = true,
    dividerBaseTabs = true,
    xDividerRatios = [],    // Optional custom ratios [0..1] for each X divider
    yDividerRatios = [],    // Optional custom ratios [0..1] for each Y divider
    dividerHeightRatio = 1, // 0.3 .. 1.0 of interior height

    // Lid options
    lidType = 'none',       // 'none' | 'flat' | 'handle' | 'pin-hinge' | 'slide' | 'slip-on' | 'double-door' | 'finger-cube'
    lidClearance = 0.4,     // mm clearance for fitted/sliding/slip-on lids
    slipLidHeight = 20,     // Skirt height for slip-on lid
    slopeDeg = 0,           // Only when lidType === 'none' (0..30 deg)

    // 2D Nesting options
    partSpacing = 4,
    optimizePacking = false,
    allowRotation = true,
    sheetLimitW = 0,
    sheetLimitH = 0,

    // Localization ('es' | 'en')
    lang = 'es',
  } = config;

  const tr = (es, en) => (lang === 'en' ? en : es);

  const t = Math.max(1.0, Math.min(12.0, Number(rawT) || 3.0));
  const kerf = Math.max(-0.5, Math.min(0.6, Number(rawKerf) || 0));
  const kH = kerf / 2;

  const cols = Math.max(1, Math.min(8, Math.round(columns)));
  const rws = Math.max(1, Math.min(8, Math.round(rows)));

  const hasFingerTop = lidType === 'finger-cube';
  const isSlide = lidType === 'slide';
  const isPinHinge = lidType === 'pin-hinge';
  const isDoubleDoor = lidType === 'double-door';
  const isSlipOn = lidType === 'slip-on';
  const isFlatOrHandle = lidType === 'flat' || lidType === 'handle';
  const effectiveSlopeDeg = lidType === 'none' ? Math.max(0, Math.min(30, slopeDeg)) : 0;

  // Compute canonical outer (W, D, H) and inner (inW, inD, inH) dimensions
  let W, D, H, inW, inD, inH;
  const topThicknessUsed = (hasFingerTop || isSlide) ? 2 * t : t;

  if (measureMode === 'inside') {
    inW = Math.max(30, rawW);
    inD = Math.max(30, rawD);
    inH = Math.max(20, rawH);
    W = inW + 2 * t;
    D = inD + 2 * t;
    H = inH + topThicknessUsed;
  } else if (measureMode === 'cell') {
    const cellW = Math.max(15, rawW);
    const cellD = Math.max(15, rawD);
    inW = cols * cellW + (cols - 1) * t;
    inD = rws * cellD + (rws - 1) * t;
    inH = Math.max(20, rawH);
    W = inW + 2 * t;
    D = inD + 2 * t;
    H = inH + topThicknessUsed;
  } else {
    // 'outside'
    W = Math.max(30 + 2 * t, rawW);
    D = Math.max(30 + 2 * t, rawD);
    H = Math.max(20 + topThicknessUsed, rawH);
    inW = W - 2 * t;
    inD = D - 2 * t;
    inH = H - topThicknessUsed;
  }

  // Extra back height if sloped open box
  const slopeRise = effectiveSlopeDeg > 0 ? Math.tan((effectiveSlopeDeg * Math.PI) / 180) * D : 0;
  const HBack = H + slopeRise;
  const fH = hasFeet ? Math.max(4, Math.min(30, footHeight)) : 0;

  // Finger counts
  const fw = calcFingerCount(W, fingerSize);
  const fd = calcFingerCount(D, fingerSize);
  const vTopFront = hasFingerTop ? H - t : H;
  const vTopBack = hasFingerTop ? H - t : HBack;
  const fhFront = calcFingerCount(Math.max(10, vTopFront - t), fingerSize);
  const fhBack = calcFingerCount(Math.max(10, vTopBack - t), fingerSize);

  // Corner ownership on vertical edges
  const fbVertMale = !alternateCorners;
  const lrVertMale = alternateCorners;

  // --------------------------------------------------------------------------
  // Compute Divider Positions in Box Coordinate System:
  //   xDivs: positions in (t .. W - t)
  //   yDivs: positions in (t .. D - t)
  // --------------------------------------------------------------------------
  const xDivPositions = [];
  if (enableXDividers && cols > 1) {
    for (let i = 1; i < cols; i++) {
      const ratio = xDividerRatios[i - 1] !== undefined
        ? Math.max(0.08, Math.min(0.92, xDividerRatios[i - 1]))
        : i / cols;
      xDivPositions.push(t + ratio * inW);
    }
    xDivPositions.sort((a, b) => a - b);
  }

  const yDivPositions = [];
  if (enableYDividers && rws > 1) {
    for (let j = 1; j < rws; j++) {
      const ratio = yDividerRatios[j - 1] !== undefined
        ? Math.max(0.08, Math.min(0.92, yDividerRatios[j - 1]))
        : j / rws;
      yDivPositions.push(t + ratio * inD);
    }
    yDivPositions.sort((a, b) => a - b);
  }

  // Max divider height (leave room under slide/flat lid lip)
  const lidHeadroom = isSlide ? (t + 2.5) : isFlatOrHandle ? (t + 1.5) : hasFingerTop ? (t + 1.0) : 0;
  const maxDivH = Math.max(10, (H - t) - lidHeadroom);
  const divH = Math.max(10, maxDivH * Math.max(0.25, Math.min(1.0, dividerHeightRatio)));
  const divTabW = Math.min(14, Math.max(6, inW * 0.14));
  const divTabD = Math.min(14, Math.max(6, inD * 0.14));
  const divEndTabH = Math.min(14, Math.max(6, divH * 0.42));
  const divEndTabCenterY = t + divH * 0.5;
  const slotW = Math.max(0.5, t - kerf);

  const panels = [];

  // ==========================================================================
  // PANEL 1: BASE (u: 0..W, v: 0..D) -> 3D Y in [0, t], X=u, Z=v
  // ==========================================================================
  {
    const pts = [];
    // Bottom edge v=0 (Back, u: 0 -> W), inward normal (0, +1)
    appendFingerEdge(pts, { x0: 0, y0: 0, x1: W, y1: 0, inx: 0, iny: 1, depth: t, count: fw, endsAreTeeth: true, kerfHalf: kH });
    // Right edge u=W (v: 0 -> D), inward normal (-1, 0)
    appendFingerEdge(pts, { x0: W, y0: 0, x1: W, y1: D, inx: -1, iny: 0, depth: t, count: fd, endsAreTeeth: true, kerfHalf: kH });
    // Top edge v=D (Front, u: W -> 0), inward normal (0, -1)
    appendFingerEdge(pts, { x0: W, y0: D, x1: 0, y1: D, inx: 0, iny: -1, depth: t, count: fw, endsAreTeeth: true, kerfHalf: kH });
    // Left edge u=0 (v: D -> 0), inward normal (+1, 0)
    appendFingerEdge(pts, { x0: 0, y0: D, x1: 0, y1: 0, inx: 1, iny: 0, depth: t, count: fd, endsAreTeeth: true, kerfHalf: kH });

    const holes = [];
    if (dividerBaseTabs) {
      // Base mortise slots for X-dividers (running along Z/v at u = xPos)
      for (const xPos of xDivPositions) {
        holes.push(makeRectHole(xPos, D / 2, slotW, divTabD));
      }
      // Base mortise slots for Y-dividers (running along X/u at v = yPos)
      for (const yPos of yDivPositions) {
        holes.push(makeRectHole(W / 2, yPos, divTabW, slotW));
      }
    }

    panels.push({
      id: 'base',
      name: tr('BASE', 'BASE'),
      category: 'body',
      width: W,
      height: D,
      perimeter: cleanPoly(pts),
      holes,
      // 3D Pose in box coords [0..W, 0..H, 0..D]:
      // Local (u, v, z) with Rx(+90°) at (0, t, 0) => X=u, Y=t-z in [0,t], Z=v
      pos: [0, t + fH, 0],
      rot: [Math.PI / 2, 0, 0],
      explode: [0, -Math.max(25, H * 0.45), 0],
      flatPos: [0, t, 0],
      flatRot: [Math.PI / 2, 0, 0],
    });
  }

  // ==========================================================================
  // PANEL 2 & 3: FRONT (Z in [D-t, D]) & BACK (Z in [0, t])
  // Local (u: 0..W, v: 0..wallH) -> X=u, Y=v, Z=posZ+z
  // ==========================================================================
  function buildFrontBackWall(id, name, isFront) {
    const wallH = isFront ? H : HBack;
    // Slide lid: front wall stops below the lid channel!
    const topY = (isFront && isSlide) ? (H - t - lidClearance - 0.3) : wallH;
    const vTop = hasFingerTop ? (H - t) : topY;
    const fhWall = isFront ? fhFront : fhBack;

    const pts = [];

    // 1. Bottom edge (u: 0 -> W, v=0..t) — FEMALE mating with BASE
    //    If hasFeet, add two neat corner feet extending to v = -fH!
    if (hasFeet) {
      const footW = Math.min(22, Math.max(10, W * 0.14));
      pts.push([0, t]);
      // Left foot
      pts.push([0, -fH], [footW, -fH], [footW, t]);
      // Middle female finger joints between footW and W - footW? Keep standard BASE finger joints above y=0!
      // Actually to guarantee ZERO collision with BASE teeth, feet sit cleanly under corner regions or we build full bottom female edge + feet below y=0:
      // Let's clear pts and do clean female finger edge at y=0, with corner feet dropping from y=0 to -fH at [t..t+footW] and [W-t-footW..W-t]!
      pts.length = 0;
    }

    // Standard Bottom edge (u: 0 -> W) — FEMALE (ends at v=t, teeth at v=0)
    appendFingerEdge(pts, {
      x0: 0, y0: 0, x1: W, y1: 0,
      inx: 0, iny: 1,
      depth: t, count: fw, endsAreTeeth: false, kerfHalf: kH,
    });

    // If feet enabled, splice left & right corner feet downward cleanly on the bottom outer teeth
    if (hasFeet) {
      // Instead of splicing into fingers, let's build an exact foot profile along the bottom of Front & Back:
      // Wait: BASE already occupies Y in [0, t] at corners. If Front/Back extends down below Y=0 at the bottom-tooth locations,
      // let's make Front/Back feet drop from Y=0 to Y=-fH on the first and last odd finger (tooth) segments!
      // Even better: drop a sleek continuous foot tab under indices 1 and fw-2!
      const sW = W / fw;
      const modded = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        modded.push(p);
      }
      // Replace the two outermost downward teeth (where y === 0) with feet reaching y = -fH
      const leftToothX1 = sW - kH;
      const leftToothX2 = 2 * sW + kH;
      const rightToothX1 = (fw - 2) * sW - kH;
      const rightToothX2 = (fw - 1) * sW + kH;
      for (let i = 0; i < modded.length; i++) {
        const [px, py] = modded[i];
        if (Math.abs(py) < 0.01) {
          if ((px >= leftToothX1 - 0.5 && px <= leftToothX2 + 0.5) ||
              (px >= rightToothX1 - 0.5 && px <= rightToothX2 + 0.5)) {
            modded[i] = [px, -fH];
          }
        }
      }
      pts.length = 0;
      pts.push(...modded);
    }

    // 2. Right vertical edge (v: t -> vTop, u = W)
    const activeH = Math.max(4, vTop - t);
    const vCount = (isFront && isSlide) ? calcFingerCount(activeH, fingerSize) : fhWall;
    appendFingerEdge(pts, {
      x0: W, y0: t, x1: W, y1: vTop,
      inx: -1, iny: 0,
      depth: t, count: vCount, endsAreTeeth: fbVertMale, kerfHalf: kH,
    });

    // 3. Top edge (u: W -> 0)
    if (hasFingerTop) {
      appendFingerEdge(pts, {
        x0: W, y0: H, x1: 0, y1: H,
        inx: 0, iny: -1,
        depth: t, count: fw, endsAreTeeth: false, kerfHalf: kH,
      });
    } else if (!isFront && isPinHinge) {
      // Back wall slightly lowered at hinge ear zones or full height flush with lid back
      const xEnd = fbVertMale ? W : W - t;
      const xStart = fbVertMale ? 0 : t;
      pts.push([xEnd, topY - t], [xStart, topY - t]);
    } else {
      const xEnd = fbVertMale ? W : W - t;
      const xStart = fbVertMale ? 0 : t;
      pts.push([xEnd, topY], [xStart, topY]);
    }

    // 4. Left vertical edge (v: vTop -> t, u = 0)
    appendFingerEdge(pts, {
      x0: 0, y0: vTop, x1: 0, y1: t,
      inx: 1, iny: 0,
      depth: t, count: vCount, endsAreTeeth: fbVertMale, kerfHalf: kH,
    });

    // Inner holes: mortise slots for X-dividers!
    const holes = [];
    for (const xPos of xDivPositions) {
      holes.push(makeRectHole(xPos, divEndTabCenterY, slotW, divEndTabH));
    }

    // Finger pull cutout notch on Front wall if lidType === 'slide' or 'double-door'
    if (isFront && isPinHinge) {
      // Subtle thumb notch on top center of front wall
      holes.push(makeStadiumHole(W / 2, topY - 8, Math.min(24, W * 0.22), 7));
    }

    const zPos = isFront ? (D - t) : 0;
    const explodeZ = isFront ? Math.max(30, D * 0.5) : -Math.max(30, D * 0.5);

    // Flat unfolded pose around base:
    // Front unfolds forward (+Z), Back unfolds backward (-Z)
    const flatPos = isFront ? [0, t, D + 14] : [0, t, -14 - wallH];
    const flatRot = [Math.PI / 2, 0, 0];

    panels.push({
      id,
      name,
      category: 'body',
      width: W,
      height: wallH,
      perimeter: cleanPoly(pts),
      holes,
      pos: [0, fH, zPos],
      rot: [0, 0, 0],
      explode: [0, 0, explodeZ],
      flatPos,
      flatRot,
    });
  }

  buildFrontBackWall('front', tr('FRONTAL', 'FRONT'), true);
  buildFrontBackWall('back', tr('TRASERA', 'BACK'), false);

  // ==========================================================================
  // PANEL 4 & 5: LEFT (X in [0, t]) & RIGHT (X in [W-t, W])
  // Local (u: 0..D, v: 0..HBack) -> Ry(-90°) at (posX, fH, 0) => X=posX-z, Y=v, Z=u
  //   u = 0 is BACK (Z=0), u = D is FRONT (Z=D)
  // ==========================================================================
  function buildLeftRightWall(id, name, isLeft) {
    const pts = [];

    // 1. Bottom edge (u: 0 -> D, v=0..t) — FEMALE mating with BASE
    appendFingerEdge(pts, {
      x0: 0, y0: 0, x1: D, y1: 0,
      inx: 0, iny: 1,
      depth: t, count: fd, endsAreTeeth: false, kerfHalf: kH,
    });

    // 2. Front vertical edge (u = D, v: t -> vTopFront)
    const frontActiveTop = isSlide ? (H - t - lidClearance - 0.3) : vTopFront;
    const fhSideFront = isSlide ? calcFingerCount(Math.max(4, frontActiveTop - t), fingerSize) : fhFront;
    appendFingerEdge(pts, {
      x0: D, y0: t, x1: D, y1: frontActiveTop,
      inx: -1, iny: 0,
      depth: t, count: fhSideFront, endsAreTeeth: lrVertMale, kerfHalf: kH,
    });

    // If slide lid: add upper guide rail above front wall!
    if (isSlide) {
      pts.push([D, frontActiveTop]);
      pts.push([D, H]);
    }

    // 3. Top edge (u: D -> 0) — from Front (H) to Back (HBack)
    if (hasFingerTop) {
      appendFingerEdge(pts, {
        x0: D, y0: H, x1: 0, y1: H,
        inx: 0, iny: -1,
        depth: t, count: fd, endsAreTeeth: false, kerfHalf: kH,
      });
    } else if (isPinHinge) {
      // Top edge with rear raised hinge ear or pivot hole
      const uFront = lrVertMale ? D : D - t;
      const uBack = lrVertMale ? 0 : t;
      pts.push([uFront, H], [uBack, H]);
    } else {
      const uFront = (lrVertMale || isSlide) ? D : D - t;
      const uBack = lrVertMale ? 0 : t;
      pts.push([uFront, H], [uBack, HBack]);
    }

    // 4. Back vertical edge (u = 0, v: vTopBack -> t)
    appendFingerEdge(pts, {
      x0: 0, y0: vTopBack, x1: 0, y1: t,
      inx: 1, iny: 0,
      depth: t, count: fhBack, endsAreTeeth: lrVertMale, kerfHalf: kH,
    });

    const holes = [];
    // Mortise slots for Y-dividers (at u = yPos)
    for (const yPos of yDivPositions) {
      holes.push(makeRectHole(yPos, divEndTabCenterY, slotW, divEndTabH));
    }

    // Slide lid groove slot along the top inside of side walls
    if (isSlide) {
      const grooveY = H - t * 0.5 - lidClearance * 0.5;
      const grooveH = t + lidClearance;
      // Cutout slot from u = t*1.2 to u = D - t*0.5? Better: open groove on Front, closed stop at Back!
      // For real laser cutting, a horizontal through-slot near the top holds the sliding lid tabs,
      // or a stepped rail! Here we add a clean slot near top so it's visible in 3D & DXF.
      holes.push(makeRectHole(D / 2, H - t * 1.1, Math.max(10, D - 3 * t), grooveH * 0.85));
    }

    // Pin-hinge pivot holes near top-back corner
    if (isPinHinge) {
      holes.push(makeCircleHole(t * 2.2, H - t * 1.6, Math.max(1.8, t * 0.55)));
    }
    if (isDoubleDoor) {
      // Pivot holes at front & back top corners on left & right walls
      holes.push(makeCircleHole(t * 2.0, H - t * 1.5, Math.max(1.6, t * 0.5)));
      holes.push(makeCircleHole(D - t * 2.0, H - t * 1.5, Math.max(1.6, t * 0.5)));
    }

    const xPos = isLeft ? t : W;
    const explodeX = isLeft ? -Math.max(30, W * 0.45) : Math.max(30, W * 0.45);
    const flatPos = isLeft ? [-14 - HBack, t, 0] : [W + 14, t, 0];
    const flatRot = [Math.PI / 2, 0, -Math.PI / 2];

    panels.push({
      id,
      name,
      category: 'body',
      width: D,
      height: HBack,
      perimeter: cleanPoly(pts),
      holes,
      pos: [xPos, fH, 0],
      rot: [0, -Math.PI / 2, 0],
      explode: [explodeX, 0, 0],
      flatPos,
      flatRot,
    });
  }

  buildLeftRightWall('left', tr('LATERAL IZQ', 'LEFT SIDE'), true);
  buildLeftRightWall('right', tr('LATERAL DER', 'RIGHT SIDE'), false);

  // ==========================================================================
  // PANEL 6+: INTERLOCKING EGG-CRATE DIVIDERS
  // ==========================================================================
  // 6A. X-Dividers (run along Z: u in [0..D], v in [0..divH], placed at X = xPos + t/2)
  xDivPositions.forEach((xPos, idx) => {
    const pts = [];
    // Local u in [t .. D - t] (interior span), with end tabs sticking out to [0] and [D]
    // Bottom edge v = 0 (at Y = t): optional base tab sticking down to v = -t at center D/2
    const uStart = t;
    const uEnd = D - t;
    const midU = D / 2;

    pts.push([uStart, 0]);
    if (dividerBaseTabs) {
      pts.push([midU - divTabD / 2, 0]);
      pts.push([midU - divTabD / 2, -t]);
      pts.push([midU + divTabD / 2, -t]);
      pts.push([midU + divTabD / 2, 0]);
    }
    pts.push([uEnd, 0]);

    // Front end tab sticking out to u = D
    const tabV1 = (divH - divEndTabH) / 2;
    const tabV2 = tabV1 + divEndTabH;
    pts.push([uEnd, tabV1], [D, tabV1], [D, tabV2], [uEnd, tabV2], [uEnd, divH]);

    // Top edge v = divH (from uEnd down to uStart) — TOP-DOWN SLOTS where Y-dividers cross!
    const sortedY = [...yDivPositions].sort((a, b) => b - a);
    const halfH = divH / 2;
    const sw2 = slotW / 2;
    for (const yCross of sortedY) {
      if (yCross + sw2 < uEnd - 1 && yCross - sw2 > uStart + 1) {
        pts.push([yCross + sw2, divH]);
        pts.push([yCross + sw2, halfH]);
        pts.push([yCross - sw2, halfH]);
        pts.push([yCross - sw2, divH]);
      }
    }
    pts.push([uStart, divH]);

    // Back end tab sticking out to u = 0
    pts.push([uStart, tabV2], [0, tabV2], [0, tabV1], [uStart, tabV1]);

    // Shift local coordinates so minX >= 0, minY >= 0 for clean 2D layout
    const yShift = dividerBaseTabs ? t : 0;
    const shifted = cleanPoly(pts).map(([u, v]) => [u, v + yShift]);

    panels.push({
      id: `div-x-${idx + 1}`,
      name: `DIV-X${idx + 1}`,
      category: 'divider',
      dividerAxis: 'x',
      dividerIndex: idx,
      width: D,
      height: divH + yShift,
      perimeter: shifted,
      holes: [],
      // Local (u, v, z) with Ry(-90°) at (xPos + t/2, t - yShift + fH, 0) => X in [xPos-t/2, xPos+t/2], Y in [t-yShift, t+divH], Z=u
      pos: [xPos + t / 2, t - yShift + fH, 0],
      rot: [0, -Math.PI / 2, 0],
      explode: [0, Math.max(35, H * 0.7) + idx * 14, 0],
      flatPos: [W + 28 + HBack + idx * (divH + 14), t, 0],
      flatRot: [Math.PI / 2, 0, -Math.PI / 2],
    });
  });

  // 6B. Y-Dividers (run along X: u in [0..W], v in [0..divH], placed at Z = yPos - t/2)
  yDivPositions.forEach((yPos, idx) => {
    const pts = [];
    const uStart = t;
    const uEnd = W - t;
    const midU = W / 2;
    const halfH = divH / 2;
    const sw2 = slotW / 2;

    // Bottom edge v = 0 (from uStart to uEnd) — BOTTOM-UP SLOTS where X-dividers cross + optional base tab!
    const sortedX = [...xDivPositions].sort((a, b) => a - b);
    pts.push([uStart, 0]);
    for (const xCross of sortedX) {
      if (xCross - sw2 > uStart + 1 && xCross + sw2 < uEnd - 1) {
        pts.push([xCross - sw2, 0]);
        pts.push([xCross - sw2, halfH]);
        pts.push([xCross + sw2, halfH]);
        pts.push([xCross + sw2, 0]);
      }
    }
    // Base tab only if it doesn't collide with an X-divider crossing at midU
    const collidesMid = sortedX.some((x) => Math.abs(x - midU) < divTabW * 0.7 + sw2);
    if (dividerBaseTabs && !collidesMid) {
      // Splice base tab in sorted order -> simpler: handle base tab cleanly
      // Re-build bottom edge with sorted features!
      pts.length = 0;
      const features = [];
      for (const xCross of sortedX) {
        if (xCross - sw2 > uStart + 1 && xCross + sw2 < uEnd - 1) {
          features.push({ type: 'slot', x: xCross });
        }
      }
      features.push({ type: 'tab', x: midU });
      features.sort((a, b) => a.x - b.x);
      pts.push([uStart, 0]);
      for (const f of features) {
        if (f.type === 'slot') {
          pts.push([f.x - sw2, 0], [f.x - sw2, halfH], [f.x + sw2, halfH], [f.x + sw2, 0]);
        } else {
          pts.push([f.x - divTabW / 2, 0], [f.x - divTabW / 2, -t], [f.x + divTabW / 2, -t], [f.x + divTabW / 2, 0]);
        }
      }
    }
    pts.push([uEnd, 0]);

    // Right end tab sticking out to u = W
    const tabV1 = (divH - divEndTabH) / 2;
    const tabV2 = tabV1 + divEndTabH;
    pts.push([uEnd, tabV1], [W, tabV1], [W, tabV2], [uEnd, tabV2], [uEnd, divH]);

    // Top edge flat
    pts.push([uStart, divH]);

    // Left end tab sticking out to u = 0
    pts.push([uStart, tabV2], [0, tabV2], [0, tabV1], [uStart, tabV1]);

    const yShift = (dividerBaseTabs && !collidesMid) ? t : 0;
    const shifted = cleanPoly(pts).map(([u, v]) => [u, v + yShift]);

    panels.push({
      id: `div-y-${idx + 1}`,
      name: `DIV-Y${idx + 1}`,
      category: 'divider',
      dividerAxis: 'y',
      dividerIndex: idx,
      width: W,
      height: divH + yShift,
      perimeter: shifted,
      holes: [],
      pos: [0, t - yShift + fH, yPos - t / 2],
      rot: [0, 0, 0],
      explode: [0, Math.max(45, H * 0.85) + (xDivPositions.length + idx) * 14, 0],
      flatPos: [0, t, D + 28 + H + idx * (divH + 14)],
      flatRot: [Math.PI / 2, 0, 0],
    });
  });

  // ==========================================================================
  // PANEL 7+: LID PANELS (8 Lid Types!)
  // ==========================================================================
  if (lidType === 'finger-cube') {
    const pts = [];
    appendFingerEdge(pts, { x0: 0, y0: 0, x1: W, y1: 0, inx: 0, iny: 1, depth: t, count: fw, endsAreTeeth: true, kerfHalf: kH });
    appendFingerEdge(pts, { x0: W, y0: 0, x1: W, y1: D, inx: -1, iny: 0, depth: t, count: fd, endsAreTeeth: true, kerfHalf: kH });
    appendFingerEdge(pts, { x0: W, y0: D, x1: 0, y1: D, inx: 0, iny: -1, depth: t, count: fw, endsAreTeeth: true, kerfHalf: kH });
    appendFingerEdge(pts, { x0: 0, y0: D, x1: 0, y1: 0, inx: 1, iny: 0, depth: t, count: fd, endsAreTeeth: true, kerfHalf: kH });

    panels.push({
      id: 'lid-top',
      name: tr('TAPA SUPERIOR', 'TOP LID'),
      category: 'lid',
      lidAnim: 'lift',
      width: W,
      height: D,
      perimeter: cleanPoly(pts),
      holes: [],
      pos: [0, H + fH, 0],
      rot: [Math.PI / 2, 0, 0],
      explode: [0, Math.max(45, H * 0.9), 0],
      flatPos: [0, t, -28 - HBack - D],
      flatRot: [Math.PI / 2, 0, 0],
    });
  } else if (lidType === 'flat' || lidType === 'handle') {
    const lidHoles = [];
    if (lidType === 'handle') {
      const handleW = Math.min(60, Math.max(22, W * 0.36));
      const handleH = Math.min(18, Math.max(10, D * 0.16));
      lidHoles.push(makeStadiumHole(W / 2, D / 2, handleW, handleH));
    }

    // Main outer lid plate resting on top of walls (Y in [H, H + t])
    panels.push({
      id: 'lid-top',
      name: lidType === 'handle' ? tr('TAPA CON ASA', 'HANDLE LID') : tr('TAPA PLANA', 'FLAT LID'),
      category: 'lid',
      lidAnim: 'lift',
      width: W,
      height: D,
      perimeter: makeRoundedRectPoly(0, 0, W, D, 2.5),
      holes: lidHoles,
      pos: [0, H + t + fH, 0],
      rot: [Math.PI / 2, 0, 0],
      explode: [0, Math.max(55, H * 0.95), 0],
      flatPos: [0, t, -28 - HBack - D],
      flatRot: [Math.PI / 2, 0, 0],
    });

    // Inner alignment stopper frame (glued underneath lid, fits inside inW x inD)
    const rimW = Math.max(12, inW - lidClearance * 2);
    const rimD = Math.max(12, inD - lidClearance * 2);
    const frameThick = Math.min(12, Math.max(6, Math.min(rimW, rimD) * 0.18));
    const rimHoles = [];
    if (rimW > frameThick * 2 + 8 && rimD > frameThick * 2 + 8) {
      rimHoles.push(makeRectHole(rimW / 2, rimD / 2, rimW - frameThick * 2, rimD - frameThick * 2));
    }

    panels.push({
      id: 'lid-stopper',
      name: tr('MARCO TAPA', 'LID FRAME'),
      category: 'lid',
      lidAnim: 'lift',
      width: rimW,
      height: rimD,
      perimeter: makeRoundedRectPoly(0, 0, rimW, rimD, 1.5),
      holes: rimHoles,
      pos: [(W - rimW) / 2, H + fH, (D - rimD) / 2],
      rot: [Math.PI / 2, 0, 0],
      explode: [0, Math.max(40, H * 0.72), 0],
      flatPos: [W + 18, t, -28 - HBack - rimD],
      flatRot: [Math.PI / 2, 0, 0],
    });
  } else if (lidType === 'slide') {
    // Sliding lid rests in channel just below top edge (Y in [H - t - clearance/2, H - clearance/2])
    const slideW = Math.max(15, inW + t * 0.7 - lidClearance);
    const slideD = Math.max(15, D - t * 0.8);
    const thumbHole = makeStadiumHole(slideW / 2, slideD - Math.min(14, slideD * 0.18), Math.min(28, slideW * 0.28), 8);

    panels.push({
      id: 'lid-slide',
      name: tr('TAPA CORREDERA', 'SLIDING LID'),
      category: 'lid',
      lidAnim: 'slide',
      slideDist: slideD * 0.75,
      width: slideW,
      height: slideD,
      perimeter: makeRoundedRectPoly(0, 0, slideW, slideD, 2.0),
      holes: [thumbHole],
      pos: [(W - slideW) / 2, H - lidClearance * 0.5 + fH, t * 0.8],
      rot: [Math.PI / 2, 0, 0],
      explode: [0, Math.max(40, H * 0.75), D * 0.45],
      flatPos: [0, t, -28 - HBack - slideD],
      flatRot: [Math.PI / 2, 0, 0],
    });
  } else if (lidType === 'pin-hinge') {
    // Hinged lid pivoting around rear axis (Y = H, Z = t * 1.5)
    const lidHoles = [
      makeStadiumHole(W / 2, D - Math.min(14, D * 0.15), Math.min(24, W * 0.22), 6),
    ];
    panels.push({
      id: 'lid-hinge',
      name: tr('TAPA BISAGRA', 'HINGED LID'),
      category: 'lid',
      lidAnim: 'hinge-back',
      hingeAxis: [0, H + fH, t * 1.5],
      width: W,
      height: D,
      perimeter: makeRoundedRectPoly(0, 0, W, D, 2.5),
      holes: lidHoles,
      pos: [0, H + t + fH, 0],
      rot: [Math.PI / 2, 0, 0],
      explode: [0, Math.max(55, H * 0.95), 0],
      flatPos: [0, t, -28 - HBack - D],
      flatRot: [Math.PI / 2, 0, 0],
    });

    // Two small side hinge ears with circular pivot pin
    const earW = Math.min(22, D * 0.25);
    const earH = t * 3.2;
    const earPoly = makeRoundedRectPoly(0, 0, earW, earH, earH * 0.35);
    const earHole = makeCircleHole(t * 2.2, earH / 2, Math.max(1.8, t * 0.52));
    ['left', 'right'].forEach((side, idx) => {
      const isL = side === 'left';
      panels.push({
        id: `hinge-ear-${side}`,
        name: isL ? tr('BISAGRA IZQ', 'LEFT HINGE') : tr('BISAGRA DER', 'RIGHT HINGE'),
        category: 'lid',
        lidAnim: 'hinge-back',
        hingeAxis: [0, H + fH, t * 1.5],
        width: earW,
        height: earH,
        perimeter: earPoly,
        holes: [earHole],
        pos: [isL ? 0 : W + t, H - earH + t + fH, 0],
        rot: [0, -Math.PI / 2, 0],
        explode: [isL ? -35 : 35, Math.max(55, H * 0.95), 0],
        flatPos: [W + 18 + idx * (earW + 10), t, -20],
        flatRot: [Math.PI / 2, 0, 0],
      });
    });
  } else if (lidType === 'double-door') {
    const doorGap = 0.8;
    const doorW = (W - doorGap) / 2;
    const pullR = Math.min(5, doorW * 0.14);

    // Left Door (hinges along X = 0)
    panels.push({
      id: 'lid-door-left',
      name: tr('PUERTA IZQ', 'LEFT DOOR'),
      category: 'lid',
      lidAnim: 'door-left',
      hingeAxis: [0, H + t + fH, 0],
      width: doorW,
      height: D,
      perimeter: makeRoundedRectPoly(0, 0, doorW, D, 2.0),
      holes: [makeCircleHole(doorW - pullR * 2.2, D / 2, pullR)],
      pos: [0, H + t + fH, 0],
      rot: [Math.PI / 2, 0, 0],
      explode: [-25, Math.max(55, H * 0.95), 0],
      flatPos: [0, t, -28 - HBack - D],
      flatRot: [Math.PI / 2, 0, 0],
    });

    // Right Door (hinges along X = W)
    panels.push({
      id: 'lid-door-right',
      name: tr('PUERTA DER', 'RIGHT DOOR'),
      category: 'lid',
      lidAnim: 'door-right',
      hingeAxis: [W, H + t + fH, 0],
      width: doorW,
      height: D,
      perimeter: makeRoundedRectPoly(0, 0, doorW, D, 2.0),
      holes: [makeCircleHole(pullR * 2.2, D / 2, pullR)],
      pos: [doorW + doorGap, H + t + fH, 0],
      rot: [Math.PI / 2, 0, 0],
      explode: [25, Math.max(55, H * 0.95), 0],
      flatPos: [doorW + 14, t, -28 - HBack - D],
      flatRot: [Math.PI / 2, 0, 0],
    });
  } else if (lidType === 'slip-on') {
    // Telescoping outer lid (shoebox style) enveloping outer W x D with clearance!
    const cl = Math.max(0.4, lidClearance);
    const lW = W + 2 * (t + cl);
    const lD = D + 2 * (t + cl);
    const lH = Math.max(12, Math.min(H * 0.95, slipLidHeight));
    const lfw = calcFingerCount(lW, fingerSize);
    const lfd = calcFingerCount(lD, fingerSize);
    const lfh = calcFingerCount(Math.max(8, lH - t), fingerSize);
    const offX = -(t + cl);
    const offZ = -(t + cl);
    const baseY = H + t - lH + fH;

    // Lid Top Cap (male all 4 edges)
    const capPts = [];
    appendFingerEdge(capPts, { x0: 0, y0: 0, x1: lW, y1: 0, inx: 0, iny: 1, depth: t, count: lfw, endsAreTeeth: true, kerfHalf: kH });
    appendFingerEdge(capPts, { x0: lW, y0: 0, x1: lW, y1: lD, inx: -1, iny: 0, depth: t, count: lfd, endsAreTeeth: true, kerfHalf: kH });
    appendFingerEdge(capPts, { x0: lW, y0: lD, x1: 0, y1: lD, inx: 0, iny: -1, depth: t, count: lfw, endsAreTeeth: true, kerfHalf: kH });
    appendFingerEdge(capPts, { x0: 0, y0: lD, x1: 0, y1: 0, inx: 1, iny: 0, depth: t, count: lfd, endsAreTeeth: true, kerfHalf: kH });

    panels.push({
      id: 'slip-top',
      name: tr('TAPA SUPERIOR', 'TOP LID'),
      category: 'lid',
      lidAnim: 'lift',
      width: lW,
      height: lD,
      perimeter: cleanPoly(capPts),
      holes: [],
      pos: [offX, H + t + fH, offZ],
      rot: [Math.PI / 2, 0, 0],
      explode: [0, Math.max(65, H * 1.15), 0],
      flatPos: [offX, t, -34 - HBack - lD],
      flatRot: [Math.PI / 2, 0, 0],
    });

    // Lid Front & Back Skirts
    [true, false].forEach((isF) => {
      const sPts = [];
      sPts.push([0, 0], [lW, 0]);
      appendFingerEdge(sPts, { x0: lW, y0: 0, x1: lW, y1: lH - t, inx: -1, iny: 0, depth: t, count: lfh, endsAreTeeth: true, kerfHalf: kH });
      appendFingerEdge(sPts, { x0: lW, y0: lH, x1: 0, y1: lH, inx: 0, iny: -1, depth: t, count: lfw, endsAreTeeth: false, kerfHalf: kH });
      appendFingerEdge(sPts, { x0: 0, y0: lH - t, x1: 0, y1: 0, inx: 1, iny: 0, depth: t, count: lfh, endsAreTeeth: true, kerfHalf: kH });

      panels.push({
        id: isF ? 'slip-front' : 'slip-back',
        name: isF ? tr('FALDA FRONTAL', 'FRONT SKIRT') : tr('FALDA TRASERA', 'BACK SKIRT'),
        category: 'lid',
        lidAnim: 'lift',
        width: lW,
        height: lH,
        perimeter: cleanPoly(sPts),
        holes: [],
        pos: [offX, baseY, isF ? (offZ + lD - t) : offZ],
        rot: [0, 0, 0],
        explode: [0, Math.max(55, H * 1.0), isF ? 22 : -22],
        flatPos: [offX, t, -34 - HBack - lD - (isF ? lH + 10 : 2 * lH + 20)],
        flatRot: [Math.PI / 2, 0, 0],
      });
    });

    // Lid Left & Right Skirts
    [true, false].forEach((isL) => {
      const sPts = [];
      sPts.push([t, 0], [lD - t, 0]);
      appendFingerEdge(sPts, { x0: lD, y0: 0, x1: lD, y1: lH - t, inx: -1, iny: 0, depth: t, count: lfh, endsAreTeeth: false, kerfHalf: kH });
      appendFingerEdge(sPts, { x0: lD, y0: lH, x1: 0, y1: lH, inx: 0, iny: -1, depth: t, count: lfd, endsAreTeeth: false, kerfHalf: kH });
      appendFingerEdge(sPts, { x0: 0, y0: lH - t, x1: 0, y1: 0, inx: 1, iny: 0, depth: t, count: lfh, endsAreTeeth: false, kerfHalf: kH });

      panels.push({
        id: isL ? 'slip-left' : 'slip-right',
        name: isL ? tr('FALDA IZQ', 'LEFT SKIRT') : tr('FALDA DER', 'RIGHT SKIRT'),
        category: 'lid',
        lidAnim: 'lift',
        width: lD,
        height: lH,
        perimeter: cleanPoly(sPts),
        holes: [],
        pos: [isL ? (offX + t) : (offX + lW), baseY, offZ],
        rot: [0, -Math.PI / 2, 0],
        explode: [isL ? -22 : 22, Math.max(55, H * 1.0), 0],
        flatPos: [offX + lW + 14 + (isL ? 0 : lH + 10), t, -34 - HBack - lD],
        flatRot: [Math.PI / 2, 0, -Math.PI / 2],
      });
    });
  }

  // ==========================================================================
  // 4. 2D CUTTING SHEET PACKING (Standard vs Optimized Shelf/Skyline Packing)
  // ==========================================================================
  const placedPanels = packPanels2D(panels, {
    spacing: Math.max(1, partSpacing),
    optimize: optimizePacking,
    allowRotation,
    sheetLimitW,
    sheetLimitH,
  });

  // Telemetry Calculations
  let totalCutLengthMm = 0;
  let totalMaterialAreaMm2 = 0;

  for (const p of panels) {
    totalCutLengthMm += polyLength(p.perimeter);
    for (const h of p.holes || []) {
      totalCutLengthMm += polyLength(h);
    }
    totalMaterialAreaMm2 += p.width * p.height;
  }

  const extW = isSlipOn ? W + 2 * (t + Math.max(0.4, lidClearance)) : W;
  const extD = isSlipOn ? D + 2 * (t + Math.max(0.4, lidClearance)) : D;
  const extH = (isFlatOrHandle || isPinHinge || isDoubleDoor || isSlipOn) ? (HBack + t + fH) : (HBack + fH);

  const cellCount = (xDivPositions.length + 1) * (yDivPositions.length + 1);
  const interiorVolumeMm3 = Math.round(inW * inD * inH);

  return {
    dims: {
      W, D, H, HBack,
      inW, inD, inH,
      extW, extD, extH,
      t, fH,
    },
    panels,
    placedPanels: placedPanels.items,
    sheetWidthMm: placedPanels.sheetW,
    sheetHeightMm: placedPanels.sheetH,
    fitsSheet: placedPanels.fitsSheet,
    xDivPositions,
    yDivPositions,
    stats: {
      partCount: panels.length,
      cellCols: xDivPositions.length + 1,
      cellRows: yDivPositions.length + 1,
      cellCount,
      interiorVolumeMm3,
      materialAreaCm2: Math.round(totalMaterialAreaMm2 / 100),
      cutLengthM: Number((totalCutLengthMm / 1000).toFixed(2)),
    },
  };
}

// ============================================================================
// 5. 2D SHELF / MAX-AREA PACKER FOR LASER CUTTING SHEET
// ============================================================================

function packPanels2D(panels, { spacing = 4, optimize = false, allowRotation = true, sheetLimitW = 0, sheetLimitH = 0 }) {
  const margin = Math.max(4, spacing);

  // Clone and compute exact polygon bounds (handles feet/protrusions cleanly)
  const candidates = panels.map((p) => {
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const [u, v] of p.perimeter || []) {
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    if (!isFinite(minU)) { minU = 0; maxU = p.width; minV = 0; maxV = p.height; }
    const bw = maxU - minU;
    const bh = maxV - minV;

    let w = bw;
    let h = bh;
    let rotated = false;
    if (optimize && allowRotation && h > w) {
      const tmp = w;
      w = h;
      h = tmp;
      rotated = true;
    }
    return { panel: p, minU, maxU, minV, maxV, bw, bh, w, h, rotated };
  });

  if (optimize) {
    candidates.sort((a, b) => Math.max(b.h, b.w) - Math.max(a.h, a.w) || b.h - a.h);
  }

  // Choose target row width
  const totalArea = candidates.reduce((acc, c) => acc + (c.w + spacing) * (c.h + spacing), 0);
  const maxItemW = Math.max(...candidates.map((c) => c.w), 50);
  const autoTargetW = Math.max(maxItemW + margin * 2, Math.ceil(Math.sqrt(totalArea * 1.45)));
  const maxRowW = sheetLimitW > 0 ? Math.max(sheetLimitW, maxItemW + margin * 2) : autoTargetW;

  // Shelf packing with best-fit existing shelf selection when optimize=true
  const shelves = [];
  const placed = [];

  for (const item of candidates) {
    let chosenShelf = null;

    if (optimize) {
      // Try fitting into an existing shelf with minimal wasted height
      let bestWaste = Infinity;
      for (const sh of shelves) {
        if (sh.curX + item.w + margin <= maxRowW && item.h <= sh.height) {
          const waste = sh.height - item.h;
          if (waste < bestWaste) {
            bestWaste = waste;
            chosenShelf = sh;
          }
        }
      }
      // Try rotating 90° if allowed and fits better
      if (!chosenShelf && allowRotation) {
        for (const sh of shelves) {
          if (sh.curX + item.h + margin <= maxRowW && item.w <= sh.height) {
            const tmp = item.w;
            item.w = item.h;
            item.h = tmp;
            item.rotated = !item.rotated;
            chosenShelf = sh;
            break;
          }
        }
      }
    } else {
      // Simple sequential shelf
      const last = shelves[shelves.length - 1];
      if (last && last.curX + item.w + margin <= maxRowW) {
        chosenShelf = last;
      }
    }

    if (!chosenShelf) {
      const nextY = shelves.length === 0
        ? margin
        : shelves[shelves.length - 1].y + shelves[shelves.length - 1].height + spacing;
      chosenShelf = { y: nextY, height: item.h, curX: margin };
      shelves.push(chosenShelf);
    }

    const ox = chosenShelf.curX;
    const oy = chosenShelf.y;
    chosenShelf.curX += item.w + spacing;
    if (item.h > chosenShelf.height) chosenShelf.height = item.h;

    // Transform panel points to 2D SVG top-down coordinates using exact bounds
    const transformPt = ([u, v]) => {
      const lu = u - item.minU;
      const lv = v - item.minV;
      if (item.rotated) {
        return [ox + lv, oy + lu];
      }
      return [ox + lu, oy + (item.bh - lv)];
    };

    placed.push({
      ...item.panel,
      offsetX: ox,
      offsetY: oy,
      placedW: item.w,
      placedH: item.h,
      rotated: item.rotated,
      svgPerimeter: item.panel.perimeter.map(transformPt),
      svgHoles: (item.panel.holes || []).map((hole) => hole.map(transformPt)),
      labelX: ox + item.w / 2,
      labelY: oy + item.h / 2,
    });
  }

  let sheetW = 0;
  let sheetH = 0;
  for (const p of placed) {
    if (p.offsetX + p.placedW + margin > sheetW) sheetW = p.offsetX + p.placedW + margin;
    if (p.offsetY + p.placedH + margin > sheetH) sheetH = p.offsetY + p.placedH + margin;
  }

  sheetW = Math.ceil(Math.max(sheetW, 40));
  sheetH = Math.ceil(Math.max(sheetH, 40));

  const fitsSheet = (sheetLimitW <= 0 || sheetW <= sheetLimitW) && (sheetLimitH <= 0 || sheetH <= sheetLimitH);

  return { items: placed, sheetW, sheetH, fitsSheet };
}

// ============================================================================
// 6. CAM EXPORTERS (AutoCAD R12 DXF & 1:1 Metric SVG)
// ============================================================================

export function exportBoxStudioDxf(boxData, { includeLabels = false } = {}) {
  const dxf = new DxfDocument(boxData.sheetHeightMm);

  for (const p of boxData.placedPanels) {
    // CAM rule: Cut inner holes FIRST before outer perimeter!
    for (const hole of p.svgHoles || []) {
      if (hole.length >= 3) {
        dxf.addPolyline(hole, true, 'CUT');
      }
    }
    if (p.svgPerimeter && p.svgPerimeter.length >= 3) {
      dxf.addPolyline(p.svgPerimeter, true, 'CUT');
    }
  }

  // Optional tiny alignment crosshairs in SCORE layer for labeled parts if requested
  if (includeLabels) {
    for (const p of boxData.placedPanels) {
      dxf.addLine(p.labelX - 2, p.labelY, p.labelX + 2, p.labelY, 'SCORE');
      dxf.addLine(p.labelX, p.labelY - 2, p.labelX, p.labelY + 2, 'SCORE');
    }
  }

  return dxf.buildDxf();
}

export function exportBoxStudioSvg(boxData, { includeLabels = true } = {}) {
  let xml = '';

  // Inner cutouts first (Blue CUT)
  xml += `  <g id="inner-cutouts" class="cut">\n`;
  for (const p of boxData.placedPanels) {
    for (const hole of p.svgHoles || []) {
      if (hole.length >= 3) {
        const pts = hole.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
        xml += `    <polygon points="${pts}" />\n`;
      }
    }
  }
  xml += `  </g>\n`;

  // Outer panel perimeters (Blue CUT)
  xml += `  <g id="outer-panels" class="cut">\n`;
  for (const p of boxData.placedPanels) {
    if (p.svgPerimeter && p.svgPerimeter.length >= 3) {
      const pts = p.svgPerimeter.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
      xml += `    <polygon id="${p.id}" points="${pts}" />\n`;
    }
  }
  xml += `  </g>\n`;

  // Engraved part labels (Red ENGRAVE)
  if (includeLabels) {
    xml += `  <g id="part-labels" class="engrave" font-family="monospace" font-size="3.6" text-anchor="middle" dominant-baseline="central">\n`;
    for (const p of boxData.placedPanels) {
      xml += `    <text x="${p.labelX.toFixed(2)}" y="${p.labelY.toFixed(2)}">${p.name} (${Math.round(p.width)}×${Math.round(p.height)})</text>\n`;
    }
    xml += `  </g>\n`;
  }

  return buildLaserSvgDocument({
    widthMm: boxData.sheetWidthMm,
    heightMm: boxData.sheetHeightMm,
    contentXml: xml,
    title: `Laser Kit Box Studio 3D (${Math.round(boxData.dims.extW)}x${Math.round(boxData.dims.extD)}x${Math.round(boxData.dims.extH)}mm)`,
    description: 'Generated by Laser Kit — Box Studio 3D (CAM Blue=Cut, Red=Engrave)',
  });
}
