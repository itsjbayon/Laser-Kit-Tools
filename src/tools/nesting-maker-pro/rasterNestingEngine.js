/**
 * Pure-JS True-Shape Raster Nesting Engine v2
 * Faithful port of raster_engine_v2 (engine.py, packer.py, rasterizer.py, geometry.py).
 *
 * Features:
 *  - Exact scanline polygon rasterization with topological hole carving
 *  - Precision safety margin dilation (outer expansion + interior hole contraction)
 *  - O(N log N) 2D FFT cross-correlation collision detection
 *  - Multi-criteria Bottom-Left-Fill (BLF) cost scoring with automatic hole-fill bonus (1e7)
 *  - Continuous Euclidean polygon intersection & sheet-containment verification (zero overlap!)
 *  - Rotational kernel caching & multi-sheet overflow support
 */

import { prepareBinFFT, checkCollisionMapFFT } from './fft2d.js';
import { ringBounds, pointInRing } from './svgParser.js';

// ---------------------------------------------------------------------------
// 1. Continuous 2D Polygon Math (Rotation, Translation, Exact Overlap Check)
// ---------------------------------------------------------------------------
export function rotateRing(ring, angleDeg) {
  if (Math.abs(angleDeg % 360) < 1e-9) {
    return ring.map(([x, y]) => [x, y]);
  }
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return ring.map(([x, y]) => [x * c - y * s, x * s + y * c]);
}

export function translateRing(ring, dx, dy) {
  return ring.map(([x, y]) => [x + dx, y + dy]);
}

function isAxisAlignedPart(outer, holes, tol = 1e-6) {
  const checkRing = (r) => {
    for (let i = 0; i < r.length; i++) {
      const a = r[i];
      const b = r[(i + 1) % r.length];
      if (Math.abs(a[0] - b[0]) > tol && Math.abs(a[1] - b[1]) > tol) return false;
    }
    return true;
  };
  if (!checkRing(outer)) return false;
  for (const h of holes) {
    if (!checkRing(h)) return false;
  }
  return true;
}

function segmentsProperlyIntersect(a1, a2, b1, b2) {
  // Fast AABB reject
  if (
    Math.max(a1[0], a2[0]) <= Math.min(b1[0], b2[0]) + 1e-7 ||
    Math.max(b1[0], b2[0]) <= Math.min(a1[0], a2[0]) + 1e-7 ||
    Math.max(a1[1], a2[1]) <= Math.min(b1[1], b2[1]) + 1e-7 ||
    Math.max(b1[1], b2[1]) <= Math.min(a1[1], a2[1]) + 1e-7
  ) {
    return false;
  }
  const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = cross(a1, a2, b1);
  const d2 = cross(a1, a2, b2);
  const d3 = cross(b1, b2, a1);
  const d4 = cross(b1, b2, a2);
  const eps = 1e-6;
  return ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
         ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps));
}

function pointInPartSolid(px, py, part) {
  if (!pointInRing(px, py, part.outer)) return false;
  for (let i = 0; i < part.holes.length; i++) {
    if (pointInRing(px, py, part.holes[i])) return false;
  }
  return true;
}

/**
 * Exact continuous overlap test between two placed polygonal parts (respecting holes!).
 * Two parts overlap iff:
 *  - Any boundary edge of A properly crosses any boundary edge of B, OR
 *  - Any vertex/midpoint of A lies strictly inside the solid region of B (outside B's holes), OR
 *  - Any vertex/midpoint of B lies strictly inside the solid region of A (outside A's holes).
 */
export function partsOverlapContinuous(partA, partB) {
  const bA = partA.bounds;
  const bB = partB.bounds;
  // Fast AABB disjoint rejection (allowing touching edges within 1e-5)
  if (
    bA.minX >= bB.maxX - 1e-5 ||
    bA.maxX <= bB.minX + 1e-5 ||
    bA.minY >= bB.maxY - 1e-5 ||
    bA.maxY <= bB.minY + 1e-5
  ) {
    return false;
  }

  const ringsA = [partA.outer, ...partA.holes];
  const ringsB = [partB.outer, ...partB.holes];

  // 1. Edge-edge intersection check
  for (const rA of ringsA) {
    for (let i = 0; i < rA.length; i++) {
      const a1 = rA[i];
      const a2 = rA[(i + 1) % rA.length];
      for (const rB of ringsB) {
        for (let j = 0; j < rB.length; j++) {
          if (segmentsProperlyIntersect(a1, a2, rB[j], rB[(j + 1) % rB.length])) {
            return true;
          }
        }
      }
    }
  }

  // 2. Sample interior / edge-midpoint test (A inside B solid)
  const testPointsInside = (srcPart, dstPart) => {
    const r = srcPart.outer;
    // Centroid of bounding box & vertices
    for (let i = 0; i < r.length; i++) {
      const p1 = r[i];
      const p2 = r[(i + 1) % r.length];
      const mx = (p1[0] + p2[0]) * 0.5;
      const my = (p1[1] + p2[1]) * 0.5;
      if (pointInPartSolid(mx, my, dstPart)) return true;
    }
    const cx = (srcPart.bounds.minX + srcPart.bounds.maxX) * 0.5;
    const cy = (srcPart.bounds.minY + srcPart.bounds.maxY) * 0.5;
    if (pointInPartSolid(cx, cy, srcPart) && pointInPartSolid(cx, cy, dstPart)) return true;
    return false;
  };

  if (testPointsInside(partA, partB)) return true;
  if (testPointsInside(partB, partA)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// 2. Scanline Polygon Rasterizer + Circular Safety Margin Dilation
// ---------------------------------------------------------------------------
function fillRingScanline(mask, w, h, ring, minX, minY, delta, fillVal) {
  const n = ring.length;
  if (n < 3) return;
  const invD = 1 / delta;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = (ring[i][0] - minX) * invD;
    ys[i] = (ring[i][1] - minY) * invD;
  }

  const intersections = [];
  for (let row = 0; row < h; row++) {
    const scanY = row + 0.5;
    intersections.length = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const y1 = ys[i];
      const y2 = ys[j];
      if ((y1 <= scanY && y2 > scanY) || (y2 <= scanY && y1 > scanY)) {
        const t = (scanY - y1) / (y2 - y1);
        intersections.push(xs[i] + t * (xs[j] - xs[i]));
      }
    }
    if (intersections.length < 2) continue;
    intersections.sort((a, b) => a - b);
    const rowOff = row * w;
    for (let k = 0; k + 1 < intersections.length; k += 2) {
      const cStart = Math.max(0, Math.floor(intersections[k]));
      const cEnd = Math.min(w - 1, Math.ceil(intersections[k + 1] - 0.5));
      for (let c = cStart; c <= cEnd; c++) {
        mask[rowOff + c] = fillVal;
      }
    }
  }
}

/**
 * Morphological Euclidean disk dilation by `radiusCells`.
 * Expands outer boundary AND shrinks interior holes simultaneously,
 * guaranteeing exact inter-piece clearance even inside cutouts!
 */
function dilateMask(src, w, h, radiusCells) {
  if (radiusCells <= 0) {
    return { mask: src, w, h, pad: 0 };
  }
  const pad = radiusCells;
  const dw = w + pad * 2;
  const dh = h + pad * 2;
  const dst = new Uint8Array(dw * dh);

  // Precompute circular structuring element offsets
  const offsets = [];
  const r2 = radiusCells * radiusCells + 0.25;
  for (let dy = -radiusCells; dy <= radiusCells; dy++) {
    for (let dx = -radiusCells; dx <= radiusCells; dx++) {
      if (dx * dx + dy * dy <= r2) {
        offsets.push([dx, dy]);
      }
    }
  }

  for (let y = 0; y < h; y++) {
    const srcOff = y * w;
    for (let x = 0; x < w; x++) {
      if (!src[srcOff + x]) continue;
      // Optimization: interior pixels whose 4-neighbors are all 1 only need to set center
      if (
        x > 0 && x < w - 1 && y > 0 && y < h - 1 &&
        src[srcOff + x - 1] && src[srcOff + x + 1] &&
        src[srcOff - w + x] && src[srcOff + w + x]
      ) {
        dst[(y + pad) * dw + (x + pad)] = 1;
        continue;
      }
      const cy = y + pad;
      const cx = x + pad;
      for (let k = 0; k < offsets.length; k++) {
        const nx = cx + offsets[k][0];
        const ny = cy + offsets[k][1];
        dst[ny * dw + nx] = 1;
      }
    }
  }

  return { mask: dst, w: dw, h: dh, pad };
}

/**
 * Builds and caches a rotated, safety-buffered raster kernel for a part.
 */
function buildRotatedKernel(part, angleDeg, delta, margin) {
  const rotOuter = rotateRing(part.outer, angleDeg);
  const rotHoles = part.holes.map((h) => rotateRing(h, angleDeg));
  const rotBounds = ringBounds(rotOuter);

  // Normalize rotated part to local (0, 0)
  const normOuter = translateRing(rotOuter, -rotBounds.minX, -rotBounds.minY);
  const normHoles = rotHoles.map((h) => translateRing(h, -rotBounds.minX, -rotBounds.minY));
  const normW = rotBounds.width;
  const normH = rotBounds.height;

  const baseW = Math.max(1, Math.ceil(Math.round((normW / delta) * 1e6) / 1e6));
  const baseH = Math.max(1, Math.ceil(Math.round((normH / delta) * 1e6) / 1e6));
  const baseMask = new Uint8Array(baseW * baseH);

  // 1. Fill exterior solid
  fillRingScanline(baseMask, baseW, baseH, normOuter, 0, 0, delta, 1);
  // 2. Carve interior holes back to 0 (enables True-Shape Hole-Packing!)
  for (let i = 0; i < normHoles.length; i++) {
    fillRingScanline(baseMask, baseW, baseH, normHoles[i], 0, 0, delta, 0);
  }

  // Ensure very thin shapes still occupy at least their boundary cells
  const markBoundary = (ring, val) => {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (delta * 0.5)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const gx = Math.min(baseW - 1, Math.max(0, Math.floor((a[0] + (b[0] - a[0]) * t) / delta)));
        const gy = Math.min(baseH - 1, Math.max(0, Math.floor((a[1] + (b[1] - a[1]) * t) / delta)));
        baseMask[gy * baseW + gx] = val;
      }
    }
  };
  markBoundary(normOuter, 1);

  // 3. Apply safety margin dilation: epsilon = max(margin / 2, sqrt(2)/2 * delta)
  let dilateCells = 0;
  if (margin > 0) {
    const eps = Math.max(margin * 0.5, (Math.SQRT2 * 0.5) * delta);
    dilateCells = Math.max(1, Math.ceil(eps / delta - 1e-6));
  } else if (!isAxisAlignedPart(normOuter, normHoles)) {
    dilateCells = 1;
  }

  const dilated = dilateMask(baseMask, baseW, baseH, dilateCells);

  return {
    angle: angleDeg,
    normOuter,
    normHoles,
    normW,
    normH,
    rotMinX: rotBounds.minX,
    rotMinY: rotBounds.minY,
    kernel: dilated.mask,
    kw: dilated.w,
    kh: dilated.h,
    bufOffsetMm: dilated.pad * delta, // shifts kernel origin by -pad*delta relative to normOuter
  };
}

// ---------------------------------------------------------------------------
// 3. BLF Sheet Packer (Single Sheet + Multi-Sheet Coordinator)
// ---------------------------------------------------------------------------
function packSingleSheet({
  items,
  sheetWidth,
  sheetHeight,
  edgeMargin,
  pieceMargin,
  resolution,
  allowedRotations,
  kernelCache,
}) {
  const usableW = Math.max(1, sheetWidth - edgeMargin * 2);
  const usableH = Math.max(1, sheetHeight - edgeMargin * 2);

  const bw = Math.max(1, Math.ceil(Math.round((usableW / resolution) * 1e6) / 1e6));
  const bh = Math.max(1, Math.ceil(Math.round((usableH / resolution) * 1e6) / 1e6));
  const binMap = new Uint8Array(bw * bh);

  // Mask fractional overhang boundary cells (matches packer.py _apply_boundary_mask)
  const cutX = Math.floor(usableW / resolution + 1e-9);
  const cutY = Math.floor(usableH / resolution + 1e-9);
  if (cutX < bw) {
    for (let y = 0; y < bh; y++) {
      for (let x = cutX; x < bw; x++) binMap[y * bw + x] = 1;
    }
  }
  if (cutY < bh) {
    for (let y = cutY; y < bh; y++) {
      for (let x = 0; x < bw; x++) binMap[y * bw + x] = 1;
    }
  }

  let currentMaxC = 0;
  let currentMaxR = 0;

  const weightBbox = 1.0;
  const weightX = 10.0;
  const weightY = 5.0;
  const weightC = 1.0;
  const weightR = 0.5;
  const holeBonus = 1e7;

  const placed = [];
  const unplaced = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const part = item.part;

    // Precompute bin FFT ONCE for all candidate rotations of this piece!
    const binFFT = prepareBinFFT(binMap, bw, bh);
    const candidates = [];

    for (let rIdx = 0; rIdx < allowedRotations.length; rIdx++) {
      const angle = allowedRotations[rIdx];
      const cacheKey = `${part.id}|${angle}|${resolution}|${pieceMargin}`;
      let rk = kernelCache.get(cacheKey);
      if (!rk) {
        rk = buildRotatedKernel(part, angle, resolution, pieceMargin);
        kernelCache.set(cacheKey, rk);
      }

      if (rk.kw > bw || rk.kh > bh) continue;

      const { valid, outW, outH } = checkCollisionMapFFT(binFFT, rk.kernel, rk.kw, rk.kh, 0.5);
      if (outW === 0 || outH === 0) continue;

      // Keep top-K best BLF candidates for this rotation
      const topK = [];
      let worstTopCost = Infinity;
      const MAX_K = 40;

      for (let r = 0; r < outH; r++) {
        const ty = r * resolution + rk.bufOffsetMm;
        if (ty < -1e-6 || ty + rk.normH > usableH + 1e-6) continue;
        const rMax = r + rk.kh;
        const rNew = rMax > currentMaxR ? rMax : currentMaxR;
        const rowOff = r * outW;

        for (let c = 0; c < outW; c++) {
          if (!valid[rowOff + c]) continue;
          const tx = c * resolution + rk.bufOffsetMm;
          if (tx < -1e-6 || tx + rk.normW > usableW + 1e-6) continue;

          const cMax = c + rk.kw;
          const cNew = cMax > currentMaxC ? cMax : currentMaxC;
          const inEnvelope = cMax <= currentMaxC && rMax <= currentMaxR;

          const cost =
            weightBbox * (cNew * rNew) +
            weightX * cMax +
            weightY * rMax +
            weightC * c +
            weightR * r -
            (inEnvelope ? holeBonus : 0);

          if (topK.length < MAX_K) {
            topK.push({ cost, r, c, rk });
            if (topK.length === MAX_K) {
              topK.sort((a, b) => a.cost - b.cost);
              worstTopCost = topK[MAX_K - 1].cost;
            }
          } else if (cost < worstTopCost) {
            topK[MAX_K - 1] = { cost, r, c, rk };
            topK.sort((a, b) => a.cost - b.cost);
            worstTopCost = topK[MAX_K - 1].cost;
          }
        }
      }

      for (let k = 0; k < topK.length; k++) {
        candidates.push(topK[k]);
      }
    }

    candidates.sort((a, b) => a.cost - b.cost);

    let chosen = null;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      const { r, c, rk } = cand;
      let tx = edgeMargin + c * resolution + rk.bufOffsetMm;
      let ty = edgeMargin + r * resolution + rk.bufOffsetMm;

      // Clamp sub-millimeter boundary rounding strictly inside usable sheet
      if (tx < edgeMargin) tx = edgeMargin;
      if (ty < edgeMargin) ty = edgeMargin;
      if (tx + rk.normW > sheetWidth - edgeMargin) tx = sheetWidth - edgeMargin - rk.normW;
      if (ty + rk.normH > sheetHeight - edgeMargin) ty = sheetHeight - edgeMargin - rk.normH;
      if (tx < edgeMargin - 1e-6 || ty < edgeMargin - 1e-6) continue;

      const placedOuter = translateRing(rk.normOuter, tx, ty);
      const placedHoles = rk.normHoles.map((h) => translateRing(h, tx, ty));
      const placedBounds = ringBounds(placedOuter);
      const placedGeo = { outer: placedOuter, holes: placedHoles, bounds: placedBounds };

      // Continuous Euclidean zero-overlap verification against all previously placed parts
      let overlap = false;
      for (let p = 0; p < placed.length; p++) {
        if (partsOverlapContinuous(placedGeo, placed[p])) {
          overlap = true;
          break;
        }
      }

      if (!overlap) {
        chosen = { cand, tx, ty, placedOuter, placedHoles, placedBounds };
        break;
      }
    }

    if (!chosen) {
      unplaced.push(item);
      continue;
    }

    const { cand, tx, ty, placedOuter, placedHoles, placedBounds } = chosen;
    const { r: bestR, c: bestC, rk } = cand;

    // Update occupancy binMap in-place via bitwise OR (preserves interior holes!)
    for (let ky = 0; ky < rk.kh; ky++) {
      const dstOff = (bestR + ky) * bw + bestC;
      const srcOff = ky * rk.kw;
      for (let kx = 0; kx < rk.kw; kx++) {
        if (rk.kernel[srcOff + kx]) binMap[dstOff + kx] = 1;
      }
    }

    if (bestC + rk.kw > currentMaxC) currentMaxC = bestC + rk.kw;
    if (bestR + rk.kh > currentMaxR) currentMaxR = bestR + rk.kh;

    // Check topological hole-packing (was this piece nested inside an earlier piece's hole?)
    let placedInHole = false;
    let hostPartName = null;
    const cx = (placedBounds.minX + placedBounds.maxX) * 0.5;
    const cy = (placedBounds.minY + placedBounds.maxY) * 0.5;
    for (let p = 0; p < placed.length; p++) {
      const host = placed[p];
      if (!host.holes || host.holes.length === 0) continue;
      for (let h = 0; h < host.holes.length; h++) {
        if (pointInRing(cx, cy, host.holes[h])) {
          placedInHole = true;
          hostPartName = host.name;
          break;
        }
      }
      if (placedInHole) break;
    }

    placed.push({
      instanceId: `${part.id}-${item.copyIndex}`,
      partId: part.id,
      name: part.name,
      sourceFile: part.sourceFile,
      copyIndex: item.copyIndex,
      rotation: rk.angle,
      x: tx,
      y: ty,
      outer: placedOuter,
      holes: placedHoles,
      bounds: placedBounds,
      area: part.area,
      placedInHole,
      hostPartName,
    });
  }

  // Compute sheet utilization metrics
  const sheetArea = sheetWidth * sheetHeight;
  let totalPartsArea = 0;
  let usedMaxX = 0;
  let usedMaxY = 0;
  let holePackedCount = 0;

  for (const p of placed) {
    totalPartsArea += p.area;
    if (p.bounds.maxX > usedMaxX) usedMaxX = p.bounds.maxX;
    if (p.bounds.maxY > usedMaxY) usedMaxY = p.bounds.maxY;
    if (p.placedInHole) holePackedCount++;
  }

  const usedStripArea = Math.max(1, usedMaxX * sheetHeight);
  return {
    placed,
    unplaced,
    metrics: {
      placedCount: placed.length,
      holePackedCount,
      utilizationPct: sheetArea > 0 ? Number(((totalPartsArea / sheetArea) * 100).toFixed(1)) : 0,
      stripEfficiencyPct:
        placed.length > 0 ? Number(((totalPartsArea / usedStripArea) * 100).toFixed(1)) : 0,
      usedWidthMm: Number(usedMaxX.toFixed(1)),
      usedHeightMm: Number(usedMaxY.toFixed(1)),
      leftoverWidthMm: Number(Math.max(0, sheetWidth - usedMaxX).toFixed(1)),
      totalPartsAreaMm2: Number(totalPartsArea.toFixed(1)),
    },
  };
}

/**
 * Main Entry Point: True-Shape Raster Nesting Engine v2
 */
export function runRasterNesting({
  parts,
  sheetWidth = 600,
  sheetHeight = 400,
  edgeMargin = 5,
  pieceMargin = 4,
  resolution = 2.0,
  rotationMode = 1, // 0 = [0], 1 = [0, 90, 180, 270], 2 = [0..315 step 45]
  multiSheet = true,
  maxSheets = 12,
}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const allowedRotations =
    rotationMode === 0
      ? [0]
      : rotationMode === 2
      ? [0, 45, 90, 135, 180, 225, 270, 315]
      : [0, 90, 180, 270];

  // Expand quantities into individual instances
  const expanded = [];
  for (const part of parts) {
    const qty = Math.max(0, Math.floor(part.quantity || 0));
    for (let q = 0; q < qty; q++) {
      expanded.push({ part, copyIndex: q + 1 });
    }
  }

  // Sort descending by outer bounding area & solid area (largest frames/rings FIRST so holes get filled!)
  expanded.sort((a, b) => {
    const bboxA = a.part.width * a.part.height;
    const bboxB = b.part.width * b.part.height;
    if (Math.abs(bboxB - bboxA) > 1e-3) return bboxB - bboxA;
    return b.part.area - a.part.area;
  });

  // Auto-guard resolution so FFT grid never exceeds reasonable RAM/CPU for huge sheets (e.g. 2400x1200)
  const maxDim = Math.max(sheetWidth, sheetHeight);
  const effectiveResolution = Math.max(resolution, maxDim > 1500 ? 3.0 : maxDim > 900 ? 2.0 : resolution);

  const kernelCache = new Map();
  const sheets = [];
  let remaining = expanded;
  const sheetLimit = multiSheet ? maxSheets : 1;

  for (let s = 0; s < sheetLimit && remaining.length > 0; s++) {
    const res = packSingleSheet({
      items: remaining,
      sheetWidth,
      sheetHeight,
      edgeMargin,
      pieceMargin,
      resolution: effectiveResolution,
      allowedRotations,
      kernelCache,
    });

    if (res.placed.length === 0) {
      // None of the remaining pieces can physically fit on an empty sheet
      break;
    }

    sheets.push({
      sheetIndex: s + 1,
      widthMm: sheetWidth,
      heightMm: sheetHeight,
      placed: res.placed,
      metrics: res.metrics,
    });
    remaining = res.unplaced;
  }

  const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  const totalRequested = expanded.length;
  const totalPlaced = sheets.reduce((acc, s) => acc + s.placed.length, 0);
  const totalHolePacked = sheets.reduce((acc, s) => acc + s.metrics.holePackedCount, 0);
  const avgUtilization =
    sheets.length > 0
      ? Number((sheets.reduce((acc, s) => acc + s.metrics.utilizationPct, 0) / sheets.length).toFixed(1))
      : 0;

  return {
    sheets,
    unplaced: remaining.map((it) => ({
      partId: it.part.id,
      name: it.part.name,
      width: it.part.width,
      height: it.part.height,
    })),
    summary: {
      totalRequested,
      totalPlaced,
      totalUnplaced: remaining.length,
      totalHolePacked,
      sheetCount: sheets.length,
      avgUtilizationPct: avgUtilization,
      effectiveResolutionMm: effectiveResolution,
      elapsedMs,
    },
  };
}

/**
 * Helper to convert a polygon ring to an SVG path 'd' string.
 */
export function ringToSvgD(ring) {
  if (!ring || ring.length < 2) return '';
  let d = `M ${ring[0][0].toFixed(3)} ${ring[0][1].toFixed(3)}`;
  for (let i = 1; i < ring.length; i++) {
    d += ` L ${ring[i][0].toFixed(3)} ${ring[i][1].toFixed(3)}`;
  }
  return `${d} Z`;
}

export function placedPartToCompoundSvgD(placed) {
  let d = ringToSvgD(placed.outer);
  if (placed.holes && placed.holes.length > 0) {
    for (const h of placed.holes) {
      d += ' ' + ringToSvgD(h);
    }
  }
  return d;
}
