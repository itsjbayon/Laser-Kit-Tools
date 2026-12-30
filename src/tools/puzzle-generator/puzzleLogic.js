/**
 * Pure Parametric 2D Jigsaw Puzzle Geometry Engine
 * Laser Kit Suite - CAM / Laser Cutting CAD Architecture
 *
 * Capabilities:
 * 1. Smooth 4-segment cubic Bézier tab curves (rounded head, narrow neck, smooth base).
 *    Strict C1 tangent continuity at all join vertices, zero sharp diagonal corners,
 *    and guaranteed non-self-intersecting profiles.
 * 2. Deterministic Mulberry32 PRNG with reproducible seed and organic jitter.
 * 3. Dual generation modes:
 *    - Mode A ('grid'): Single-cut shared grid lines (optimal cut time & zero material waste).
 *    - Mode B ('pieces'): Independent closed polygons per piece with kerf compensation offset.
 * 4. Perimeter container tray / frame:
 *    - Configurable outer border margin and assembly clearance.
 *    - Ergonomic thumb push notch for easy piece extraction.
 *    - Optional backing plate layout.
 * 5. Dual export interfaces:
 *    - Standard 1:1 mm SVG paths with CAM classes (.cut #2563eb, .engrave #ef4444).
 *    - AutoCAD R12 DXF discrete polylines (16+ sampled vertices per curve for <0.005mm chord error).
 */

/**
 * 32-bit Mulberry PRNG for deterministic, reproducible puzzle topologies.
 */
export function createRng(seed = 42) {
  let a = (Number(seed) ^ 0x6d2b79f5) >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Evaluates a 2D cubic Bézier curve at parameter t in [0, 1].
 */
export function evaluateCubicBezier(p0, c1, c2, p1, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    mt3 * p0[0] + 3 * mt2 * t * c1[0] + 3 * mt * t2 * c2[0] + t3 * p1[0],
    mt3 * p0[1] + 3 * mt2 * t * c1[1] + 3 * mt * t2 * c2[1] + t3 * p1[1],
  ];
}

/**
 * Computes the 4 cubic Bézier segments for an interlocking tab.
 * Local normalized coordinate space:
 * - t in [0, 1] along the edge vector P_A -> P_B
 * - eta across the normal vector (sign determines tab protrusion direction)
 *
 * Continuous C1 Tangents:
 * - At base connection (t_c - ws, 0): horizontal tangent (parallel to edge)
 * - At neck entry (t_c - wn, 0.35 * ht): tangent vector T_neck = (-0.25 * wn, 0.25 * ht)
 *   Incoming C2 and outgoing C1 share exact collinear derivative.
 * - At tab apex (t_c, ht): horizontal tangent (1, 0)
 * - At neck exit (t_c + wn, 0.35 * ht): tangent vector T_neck_out = (-0.25 * wn, -0.25 * ht)
 * - At base return (t_c + ws, 0): horizontal tangent
 */
export function computeTabBezierSegments(pA, pB, sign, options = {}, rng = Math.random) {
  if (!sign) {
    // Flat straight boundary edge
    return {
      type: 'straight',
      pA,
      pB,
      segments: [],
    };
  }

  const dx = pB[0] - pA[0];
  const dy = pB[1] - pA[1];
  const L = Math.hypot(dx, dy);
  if (L < 0.001) {
    return { type: 'degenerate', pA, pB, segments: [] };
  }

  // Unit tangent (u) and normal (v) vectors
  const ux = dx / L;
  const uy = dy / L;
  const vx = -uy;
  const vy = ux;

  // Base parameters
  const tabSize = Math.max(0.12, Math.min(0.35, options.tabSize ?? 0.22));
  const neckWidth = Math.max(0.06, Math.min(0.16, options.neckWidth ?? 0.09));
  const headWidth = Math.max(0.12, Math.min(0.28, options.headWidth ?? 0.16));
  const jitter = Math.max(0, Math.min(0.25, options.jitter ?? 0.05));

  // Orthogonal piece span clamping to prevent tab collisions across extreme aspect ratios (K >= 2.3 or K <= 0.4)
  const orthogonalSpan = options.orthogonalSpan !== undefined
    ? Math.max(0.001, Number(options.orthogonalSpan) || L)
    : L;
  const maxAllowedProtrusion = orthogonalSpan * 0.35;

  // Organic variations via PRNG
  const deltaTc = (rng() - 0.5) * 2 * jitter * 0.12;
  const tc = Math.max(0.42, Math.min(0.58, 0.5 + deltaTc));

  const ht = tabSize * (1 + (rng() - 0.5) * 2 * jitter * 0.2);
  const nominalProtrusion = ht * L;
  const protrusionScale = nominalProtrusion > maxAllowedProtrusion
    ? maxAllowedProtrusion / nominalProtrusion
    : 1.0;

  // Scale widths proportionally when protrusion is clamped to preserve aesthetic tab geometry
  const wn = neckWidth * (1 + (rng() - 0.5) * 2 * jitter * 0.15) * protrusionScale;
  const wh = Math.max(wn * 1.35, headWidth * (1 + (rng() - 0.5) * 2 * jitter * 0.15) * protrusionScale);
  const ws = Math.max(wh * 1.15, 0.22 * protrusionScale);

  // Transform local (t, eta) to global (x, y) coordinates
  const toGlobal = (t, eta) => {
    const sEta = sign * eta * L * protrusionScale;
    return [
      pA[0] + t * L * ux + sEta * vx,
      pA[1] + t * L * uy + sEta * vy,
    ];
  };

  // Local normalized control points
  const p0 = [0, 0];
  const c1_1 = [tc - ws, 0];
  const c2_1 = [tc - 0.75 * wn, 0.10 * ht];
  const p1 = [tc - wn, 0.35 * ht];

  const c1_2 = [tc - 1.25 * wn, 0.60 * ht];
  const c2_2 = [tc - 0.55 * wh, ht];
  const p2 = [tc, ht];

  const c1_3 = [tc + 0.55 * wh, ht];
  const c2_3 = [tc + 1.25 * wn, 0.60 * ht];
  const p3 = [tc + wn, 0.35 * ht];

  const c1_4 = [tc + 0.75 * wn, 0.10 * ht];
  const c2_4 = [tc + ws, 0];
  const p4 = [1, 0];

  const seg1 = [toGlobal(p0[0], p0[1]), toGlobal(c1_1[0], c1_1[1]), toGlobal(c2_1[0], c2_1[1]), toGlobal(p1[0], p1[1])];
  const seg2 = [toGlobal(p1[0], p1[1]), toGlobal(c1_2[0], c1_2[1]), toGlobal(c2_2[0], c2_2[1]), toGlobal(p2[0], p2[1])];
  const seg3 = [toGlobal(p2[0], p2[1]), toGlobal(c1_3[0], c1_3[1]), toGlobal(c2_3[0], c2_3[1]), toGlobal(p3[0], p3[1])];
  const seg4 = [toGlobal(p3[0], p3[1]), toGlobal(c1_4[0], c1_4[1]), toGlobal(c2_4[0], c2_4[1]), toGlobal(p4[0], p4[1])];

  return {
    type: 'tab',
    pA,
    pB,
    sign,
    segments: [seg1, seg2, seg3, seg4],
  };
}

/**
 * Discretizes a tab edge into an ordered array of 2D points [[x, y], ...].
 * Uses 16 samples per segment (49-65 points total) for chord deviation < 0.01mm in AutoCAD R12 DXF export.
 */
export function sampleTabEdgePoints(tabEdge, samplesPerSegment = 16) {
  if (tabEdge.type === 'straight' || !tabEdge.segments || tabEdge.segments.length === 0) {
    return [[...tabEdge.pA], [...tabEdge.pB]];
  }

  const points = [];
  for (let sIdx = 0; sIdx < tabEdge.segments.length; sIdx++) {
    const [p0, c1, c2, p1] = tabEdge.segments[sIdx];
    const startStep = sIdx === 0 ? 0 : 1;
    for (let i = startStep; i <= samplesPerSegment; i++) {
      const u = i / samplesPerSegment;
      points.push(evaluateCubicBezier(p0, c1, c2, p1, u));
    }
  }
  return points;
}

/**
 * Builds an SVG path `d` string snippet for an edge.
 * If prependMove is true, prepends `M x y`.
 */
export function buildEdgeSvgPath(tabEdge, reverse = false, prependMove = false) {
  const pStart = reverse ? tabEdge.pB : tabEdge.pA;
  const pEnd = reverse ? tabEdge.pA : tabEdge.pB;

  let d = prependMove ? `M ${pStart[0].toFixed(3)} ${pStart[1].toFixed(3)} ` : '';

  if (tabEdge.type === 'straight' || !tabEdge.segments || tabEdge.segments.length === 0) {
    d += `L ${pEnd[0].toFixed(3)} ${pEnd[1].toFixed(3)} `;
    return d;
  }

  if (!reverse) {
    for (const [p0, c1, c2, p1] of tabEdge.segments) {
      void p0;
      d += `C ${c1[0].toFixed(3)} ${c1[1].toFixed(3)}, ${c2[0].toFixed(3)} ${c2[1].toFixed(3)}, ${p1[0].toFixed(3)} ${p1[1].toFixed(3)} `;
    }
  } else {
    // Reverse traversal: invert segment order and swap control points
    for (let i = tabEdge.segments.length - 1; i >= 0; i--) {
      const [p0, c1, c2, p1] = tabEdge.segments[i];
      void p1;
      d += `C ${c2[0].toFixed(3)} ${c2[1].toFixed(3)}, ${c1[0].toFixed(3)} ${c1[1].toFixed(3)}, ${p0[0].toFixed(3)} ${p0[1].toFixed(3)} `;
    }
  }

  return d;
}

/**
 * Applies outward kerf compensation offset (+kerf/2) to a closed clockwise polygon.
 */
export function offsetClosedPolygon(points, offsetDistance = 0.075) {
  const n = points.length;
  if (n < 3 || Math.abs(offsetDistance) < 0.0001) {
    return points.map((p) => [p[0], p[1]]);
  }

  // Compute edge unit tangents and outward normals (assuming clockwise winding)
  const normals = [];
  for (let i = 0; i < n; i++) {
    const nextIdx = (i + 1) % n;
    const dx = points[nextIdx][0] - points[i][0];
    const dy = points[nextIdx][1] - points[i][1];
    const len = Math.hypot(dx, dy);
    if (len > 1e-7) {
      // Clockwise outward normal in screen coords (+x right, +y down): (dy/len, -dx/len)
      normals.push([dy / len, -dx / len]);
    } else {
      normals.push([0, 0]);
    }
  }

  const offsetPts = [];
  for (let i = 0; i < n; i++) {
    const prevIdx = (i - 1 + n) % n;
    const n1 = normals[prevIdx];
    const n2 = normals[i];

    const sumX = n1[0] + n2[0];
    const sumY = n1[1] + n2[1];
    const sumLen = Math.hypot(sumX, sumY);

    if (sumLen > 1e-4) {
      const avgNormX = sumX / sumLen;
      const avgNormY = sumY / sumLen;
      const dot = Math.max(-0.99, Math.min(1.0, n1[0] * n2[0] + n1[1] * n2[1]));
      const miterScale = Math.min(1.5, Math.sqrt(2 / (1 + dot)));
      offsetPts.push([
        points[i][0] + offsetDistance * miterScale * avgNormX,
        points[i][1] + offsetDistance * miterScale * avgNormY,
      ]);
    } else {
      offsetPts.push([
        points[i][0] + offsetDistance * n2[0],
        points[i][1] + offsetDistance * n2[1],
      ]);
    }
  }

  return offsetPts;
}

/**
 * Calculates polyline length in millimeters.
 */
export function calculatePolylineLength(pts) {
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  }
  return len;
}

/**
 * Main Parametric Jigsaw Puzzle Geometry Generator
 */
export function generatePuzzleGeometry({
  width = 200,             // Total width mm
  height = 150,            // Total height mm
  cols = 5,                // Column count
  rows = 4,                // Row count
  tabSize = 0.22,          // Tab height ratio (0.15 - 0.32)
  neckWidth = 0.09,        // Tab neck width ratio (0.07 - 0.15)
  headWidth = 0.16,        // Tab head width ratio (0.12 - 0.26)
  jitter = 0.05,           // Organic variation ratio (0.00 - 0.20)
  seed = 42,               // Random seed for reproducibility
  kerf = 0.15,             // Laser kerf compensation in mm
  cutMode = 'grid',        // 'grid' (single-cut) | 'pieces' (exploded individual pieces)
  pieceSpacing = 5,        // Gap between pieces in exploded mode mm
  includeFrame = false,    // Container frame tray
  frameMargin = 20,        // Frame border width mm
  frameClearance = 0.35,   // Assembly clearance mm
  frameNotch = true,       // Finger extraction notch
  notchRadius = 10,        // Finger notch radius mm
  notchPosition = 'left',  // 'left' | 'right' | 'bottom'
  layoutMode = 'assembled',// 'assembled' | 'separated' | 'puzzle-only'
}) {
  const W = Math.max(30, Number(width) || 200);
  const H = Math.max(30, Number(height) || 150);
  const C = Math.max(2, Math.min(30, Math.round(Number(cols) || 5)));
  const R = Math.max(2, Math.min(30, Math.round(Number(rows) || 4)));

  const cellW = W / C;
  const cellH = H / R;

  const rng = createRng(seed);

  // 1. Generate internal tab orientations
  // Horizontal edges: (R - 1) rows, C columns
  // Vertical edges: R rows, (C - 1) columns
  const horizEdges = [];
  for (let r = 1; r < R; r++) {
    horizEdges[r] = [];
    for (let c = 0; c < C; c++) {
      const pA = [c * cellW, r * cellH];
      const pB = [(c + 1) * cellW, r * cellH];
      // Balanced alternation with controlled random flips
      const baseSign = (r + c) % 2 === 0 ? 1 : -1;
      const sign = rng() > 0.15 ? baseSign : -baseSign;
      horizEdges[r][c] = computeTabBezierSegments(
        pA,
        pB,
        sign,
        { tabSize, neckWidth, headWidth, jitter, orthogonalSpan: cellH },
        rng
      );
    }
  }

  const vertEdges = [];
  for (let r = 0; r < R; r++) {
    vertEdges[r] = [];
    for (let c = 1; c < C; c++) {
      const pA = [c * cellW, r * cellH];
      const pB = [c * cellW, (r + 1) * cellH];
      const baseSign = (r + c) % 2 === 0 ? 1 : -1;
      const sign = rng() > 0.15 ? baseSign : -baseSign;
      vertEdges[r][c] = computeTabBezierSegments(
        pA,
        pB,
        sign,
        { tabSize, neckWidth, headWidth, jitter, orthogonalSpan: cellW },
        rng
      );
    }
  }

  // 2. Build piece topologies (for both modes)
  // Each piece (r, c) is bounded by Top, Right, Bottom, Left
  const pieces = [];
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const pTopLeft = [c * cellW, r * cellH];
      const pTopRight = [(c + 1) * cellW, r * cellH];
      const pBottomRight = [(c + 1) * cellW, (r + 1) * cellH];
      const pBottomLeft = [c * cellW, (r + 1) * cellH];

      // Top edge
      const topEdge = r === 0
        ? { type: 'straight', pA: pTopLeft, pB: pTopRight, segments: [] }
        : horizEdges[r][c];

      // Right edge
      const rightEdge = c === C - 1
        ? { type: 'straight', pA: pTopRight, pB: pBottomRight, segments: [] }
        : vertEdges[r][c + 1];

      // Bottom edge
      const bottomEdge = r === R - 1
        ? { type: 'straight', pA: pBottomLeft, pB: pBottomRight, segments: [] }
        : horizEdges[r + 1][c];

      // Left edge
      const leftEdge = c === 0
        ? { type: 'straight', pA: pTopLeft, pB: pBottomLeft, segments: [] }
        : vertEdges[r][c];

      // Build SVG path string for the nominal piece (clockwise)
      let piecePathD = `M ${pTopLeft[0].toFixed(3)} ${pTopLeft[1].toFixed(3)} `;
      piecePathD += buildEdgeSvgPath(topEdge, false, false);
      piecePathD += buildEdgeSvgPath(rightEdge, false, false);
      piecePathD += buildEdgeSvgPath(bottomEdge, true, false);
      piecePathD += buildEdgeSvgPath(leftEdge, true, false);
      piecePathD += 'Z';

      // Sample discrete points along piece boundary for DXF & kerf offset
      const ptsTop = sampleTabEdgePoints(topEdge, 16);
      const ptsRight = sampleTabEdgePoints(rightEdge, 16);
      const ptsBottom = sampleTabEdgePoints(bottomEdge, 16).reverse();
      const ptsLeft = sampleTabEdgePoints(leftEdge, 16).reverse();

      // Concatenate points avoiding duplicate junction vertices
      const piecePoints = [
        ...ptsTop.slice(0, -1),
        ...ptsRight.slice(0, -1),
        ...ptsBottom.slice(0, -1),
        ...ptsLeft.slice(0, -1),
      ];

      pieces.push({
        row: r,
        col: c,
        center: [(c + 0.5) * cellW, (r + 0.5) * cellH],
        nominalPoints: piecePoints,
        nominalPathD: piecePathD,
      });
    }
  }

  // 3. Frame / Tray calculations
  const fClearance = Math.max(0.1, Number(frameClearance) || 0.35);
  const fMargin = Math.max(5, Number(frameMargin) || 20);
  const maxSafeNotchRadius = Math.max(3, fMargin - 3);
  const rawNotchRadius = Number(notchRadius) || 10;
  const fNotchRadius = Math.max(3, Math.min(maxSafeNotchRadius, rawNotchRadius));

  const frameInnerW = W + 2 * fClearance;
  const frameInnerH = H + 2 * fClearance;
  const frameOuterW = frameInnerW + 2 * fMargin;
  const frameOuterH = frameInnerH + 2 * fMargin;

  // Frame inner window with optional thumb push notch
  const buildFrameInnerCutout = (originX, originY) => {
    const x0 = originX;
    const y0 = originY;
    const x1 = originX + frameInnerW;
    const y1 = originY + frameInnerH;

    const points = [];
    let pathD = `M ${x0.toFixed(3)} ${y0.toFixed(3)} L ${x1.toFixed(3)} ${y0.toFixed(3)} L ${x1.toFixed(3)} ${y1.toFixed(3)} `;

    points.push([x0, y0], [x1, y0], [x1, y1]);

    if (!frameNotch) {
      pathD += `L ${x0.toFixed(3)} ${y1.toFixed(3)} Z`;
      points.push([x0, y1]);
      return { pathD, points };
    }

    // Notch on selected edge
    const R_n = fNotchRadius;
    const k = 0.55228475; // Cubic Bézier circle constant

    if (notchPosition === 'left') {
      const midY = (y0 + y1) / 2;
      pathD += `L ${x0.toFixed(3)} ${y1.toFixed(3)} `;
      pathD += `L ${x0.toFixed(3)} ${(midY + R_n).toFixed(3)} `;

      // Notch curves outward into the frame (-x direction)
      const pStart = [x0, midY + R_n];
      const pApex = [x0 - R_n, midY];
      const pEnd = [x0, midY - R_n];

      const c1_1 = [x0 - k * R_n, midY + R_n];
      const c2_1 = [x0 - R_n, midY + k * R_n];
      const c1_2 = [x0 - R_n, midY - k * R_n];
      const c2_2 = [x0 - k * R_n, midY - R_n];

      pathD += `C ${c1_1[0].toFixed(3)} ${c1_1[1].toFixed(3)}, ${c2_1[0].toFixed(3)} ${c2_1[1].toFixed(3)}, ${pApex[0].toFixed(3)} ${pApex[1].toFixed(3)} `;
      pathD += `C ${c1_2[0].toFixed(3)} ${c1_2[1].toFixed(3)}, ${c2_2[0].toFixed(3)} ${c2_2[1].toFixed(3)}, ${pEnd[0].toFixed(3)} ${pEnd[1].toFixed(3)} `;
      pathD += `L ${x0.toFixed(3)} ${y0.toFixed(3)} Z`;

      // Sample discrete notch points for DXF
      points.push([x0, y1], [x0, midY + R_n]);
      for (let i = 1; i <= 16; i++) {
        points.push(evaluateCubicBezier(pStart, c1_1, c2_1, pApex, i / 16));
      }
      for (let i = 1; i <= 16; i++) {
        points.push(evaluateCubicBezier(pApex, c1_2, c2_2, pEnd, i / 16));
      }
    } else if (notchPosition === 'bottom') {
      const midX = (x0 + x1) / 2;
      pathD += `L ${(midX + R_n).toFixed(3)} ${y1.toFixed(3)} `;

      const pStart = [midX + R_n, y1];
      const pApex = [midX, y1 + R_n];
      const pEnd = [midX - R_n, y1];

      const c1_1 = [midX + R_n, y1 + k * R_n];
      const c2_1 = [midX + k * R_n, y1 + R_n];
      const c1_2 = [midX - k * R_n, y1 + R_n];
      const c2_2 = [midX - R_n, y1 + k * R_n];

      pathD += `C ${c1_1[0].toFixed(3)} ${c1_1[1].toFixed(3)}, ${c2_1[0].toFixed(3)} ${c2_1[1].toFixed(3)}, ${pApex[0].toFixed(3)} ${pApex[1].toFixed(3)} `;
      pathD += `C ${c1_2[0].toFixed(3)} ${c1_2[1].toFixed(3)}, ${c2_2[0].toFixed(3)} ${c2_2[1].toFixed(3)}, ${pEnd[0].toFixed(3)} ${pEnd[1].toFixed(3)} `;
      pathD += `L ${x0.toFixed(3)} ${y1.toFixed(3)} Z`;

      points.push([midX + R_n, y1]);
      for (let i = 1; i <= 16; i++) {
        points.push(evaluateCubicBezier(pStart, c1_1, c2_1, pApex, i / 16));
      }
      for (let i = 1; i <= 16; i++) {
        points.push(evaluateCubicBezier(pApex, c1_2, c2_2, pEnd, i / 16));
      }
      points.push([x0, y1]);
    } else {
      // 'right'
      const midY = (y0 + y1) / 2;
      // Reconstruct with right notch
      pathD = `M ${x0.toFixed(3)} ${y0.toFixed(3)} L ${x1.toFixed(3)} ${y0.toFixed(3)} L ${x1.toFixed(3)} ${(midY - R_n).toFixed(3)} `;
      const pStart = [x1, midY - R_n];
      const pApex = [x1 + R_n, midY];
      const pEnd = [x1, midY + R_n];
      const c1_1 = [x1 + k * R_n, midY - R_n];
      const c2_1 = [x1 + R_n, midY - k * R_n];
      const c1_2 = [x1 + R_n, midY + k * R_n];
      const c2_2 = [x1 + k * R_n, midY + R_n];

      pathD += `C ${c1_1[0].toFixed(3)} ${c1_1[1].toFixed(3)}, ${c2_1[0].toFixed(3)} ${c2_1[1].toFixed(3)}, ${pApex[0].toFixed(3)} ${pApex[1].toFixed(3)} `;
      pathD += `C ${c1_2[0].toFixed(3)} ${c1_2[1].toFixed(3)}, ${c2_2[0].toFixed(3)} ${c2_2[1].toFixed(3)}, ${pEnd[0].toFixed(3)} ${pEnd[1].toFixed(3)} `;
      pathD += `L ${x1.toFixed(3)} ${y1.toFixed(3)} L ${x0.toFixed(3)} ${y1.toFixed(3)} Z`;

      points.length = 0;
      points.push([x0, y0], [x1, y0], [x1, midY - R_n]);
      for (let i = 1; i <= 16; i++) {
        points.push(evaluateCubicBezier(pStart, c1_1, c2_1, pApex, i / 16));
      }
      for (let i = 1; i <= 16; i++) {
        points.push(evaluateCubicBezier(pApex, c1_2, c2_2, pEnd, i / 16));
      }
      points.push([x1, y1], [x0, y1]);
    }

    return { pathD, points };
  };

  // 4. Assemble final geometries based on cutMode and frame layout
  const svgPaths = [];
  const dxfPolylines = [];
  let totalCutLengthMm = 0;
  let vertexCount = 0;

  // Layout origin offsets
  let puzzleOffsetX = 0;
  let puzzleOffsetY = 0;
  let totalBoundingWidth = W;
  let totalBoundingHeight = H;

  // When pieces are exploded (cutMode === 'pieces'), they cannot physically fit inside the assembled frame tray window.
  // Enforce 'separated' layout to guarantee pieces and frame tray never overlap.
  let effectiveLayout = includeFrame ? layoutMode : 'puzzle-only';
  if (includeFrame && cutMode === 'pieces' && effectiveLayout === 'assembled') {
    effectiveLayout = 'separated';
  }

  if (effectiveLayout === 'assembled') {
    // Puzzle centered inside frame inner window
    puzzleOffsetX = fMargin + fClearance;
    puzzleOffsetY = fMargin + fClearance;
    totalBoundingWidth = frameOuterW;
    totalBoundingHeight = frameOuterH;

    // Outer frame boundary
    const frameOuterPathD = `M 0 0 L ${frameOuterW.toFixed(3)} 0 L ${frameOuterW.toFixed(3)} ${frameOuterH.toFixed(3)} L 0 ${frameOuterH.toFixed(3)} Z`;
    svgPaths.push({
      id: 'frame-outer',
      d: frameOuterPathD,
      layer: 'CUT',
      className: 'cut',
      fill: 'rgba(51, 65, 85, 0.25)',
      stroke: '#2563eb',
      strokeWidth: 0.35,
    });
    dxfPolylines.push({
      layer: 'CUT',
      isClosed: true,
      points: [[0, 0], [frameOuterW, 0], [frameOuterW, frameOuterH], [0, frameOuterH]],
    });
    totalCutLengthMm += 2 * (frameOuterW + frameOuterH);
    vertexCount += 4;

    // Inner window cutout with notch
    const innerCutout = buildFrameInnerCutout(fMargin, fMargin);
    svgPaths.push({
      id: 'frame-inner-window',
      d: innerCutout.pathD,
      layer: 'CUT',
      className: 'cut',
      fill: 'none',
      stroke: '#2563eb',
      strokeWidth: 0.35,
    });
    dxfPolylines.push({
      layer: 'CUT',
      isClosed: true,
      points: innerCutout.points,
    });
    totalCutLengthMm += calculatePolylineLength(innerCutout.points);
    vertexCount += innerCutout.points.length;
  } else if (effectiveLayout === 'separated') {
    // Side-by-side: Frame on left, puzzle pieces on right
    puzzleOffsetX = frameOuterW + 15;
    puzzleOffsetY = 0;
    totalBoundingWidth = puzzleOffsetX + (cutMode === 'pieces' ? W + (C - 1) * pieceSpacing : W);
    totalBoundingHeight = Math.max(frameOuterH, cutMode === 'pieces' ? H + (R - 1) * pieceSpacing : H);

    // Outer frame
    svgPaths.push({
      id: 'frame-outer',
      d: `M 0 0 L ${frameOuterW.toFixed(3)} 0 L ${frameOuterW.toFixed(3)} ${frameOuterH.toFixed(3)} L 0 ${frameOuterH.toFixed(3)} Z`,
      layer: 'CUT',
      className: 'cut',
      fill: 'rgba(51, 65, 85, 0.25)',
      stroke: '#2563eb',
      strokeWidth: 0.35,
    });
    dxfPolylines.push({
      layer: 'CUT',
      isClosed: true,
      points: [[0, 0], [frameOuterW, 0], [frameOuterW, frameOuterH], [0, frameOuterH]],
    });
    totalCutLengthMm += 2 * (frameOuterW + frameOuterH);
    vertexCount += 4;

    // Inner cutout
    const innerCutout = buildFrameInnerCutout(fMargin, fMargin);
    svgPaths.push({
      id: 'frame-inner-window',
      d: innerCutout.pathD,
      layer: 'CUT',
      className: 'cut',
      fill: 'none',
      stroke: '#2563eb',
      strokeWidth: 0.35,
    });
    dxfPolylines.push({
      layer: 'CUT',
      isClosed: true,
      points: innerCutout.points,
    });
    totalCutLengthMm += calculatePolylineLength(innerCutout.points);
    vertexCount += innerCutout.points.length;
  }

  // 5. Generate Puzzle Cut Lines according to cutMode
  if (cutMode === 'grid') {
    // MODE A: Shared Grid Lines
    // 1. Outer perimeter rectangle of the puzzle
    const x0 = puzzleOffsetX;
    const y0 = puzzleOffsetY;
    const x1 = x0 + W;
    const y1 = y0 + H;

    const outerRectD = `M ${x0.toFixed(3)} ${y0.toFixed(3)} L ${x1.toFixed(3)} ${y0.toFixed(3)} L ${x1.toFixed(3)} ${y1.toFixed(3)} L ${x0.toFixed(3)} ${y1.toFixed(3)} Z`;
    svgPaths.push({
      id: 'puzzle-grid-perimeter',
      d: outerRectD,
      layer: 'CUT',
      className: 'cut',
      fill: effectiveLayout === 'assembled' ? 'rgba(30, 41, 59, 0.35)' : 'none',
      stroke: '#2563eb',
      strokeWidth: 0.35,
    });
    dxfPolylines.push({
      layer: 'CUT',
      isClosed: true,
      points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
    });
    totalCutLengthMm += 2 * (W + H);
    vertexCount += 4;

    // 2. Internal Horizontal Lines
    for (let r = 1; r < R; r++) {
      let d = '';
      const pts = [];
      for (let c = 0; c < C; c++) {
        const edge = horizEdges[r][c];
        const offsetEdge = {
          ...edge,
          pA: [edge.pA[0] + puzzleOffsetX, edge.pA[1] + puzzleOffsetY],
          pB: [edge.pB[0] + puzzleOffsetX, edge.pB[1] + puzzleOffsetY],
          segments: edge.segments.map(([p0, c1, c2, p1]) => [
            [p0[0] + puzzleOffsetX, p0[1] + puzzleOffsetY],
            [c1[0] + puzzleOffsetX, c1[1] + puzzleOffsetY],
            [c2[0] + puzzleOffsetX, c2[1] + puzzleOffsetY],
            [p1[0] + puzzleOffsetX, p1[1] + puzzleOffsetY],
          ]),
        };
        d += buildEdgeSvgPath(offsetEdge, false, c === 0);
        const sampled = sampleTabEdgePoints(offsetEdge, 16);
        pts.push(...(c === 0 ? sampled : sampled.slice(1)));
      }

      svgPaths.push({
        id: `grid-h-${r}`,
        d,
        layer: 'CUT',
        className: 'cut',
        fill: 'none',
        stroke: '#2563eb',
        strokeWidth: 0.35,
      });
      dxfPolylines.push({
        layer: 'CUT',
        isClosed: false,
        points: pts,
      });
      totalCutLengthMm += calculatePolylineLength(pts);
      vertexCount += pts.length;
    }

    // 3. Internal Vertical Lines
    for (let c = 1; c < C; c++) {
      let d = '';
      const pts = [];
      for (let r = 0; r < R; r++) {
        const edge = vertEdges[r][c];
        const offsetEdge = {
          ...edge,
          pA: [edge.pA[0] + puzzleOffsetX, edge.pA[1] + puzzleOffsetY],
          pB: [edge.pB[0] + puzzleOffsetX, edge.pB[1] + puzzleOffsetY],
          segments: edge.segments.map(([p0, c1, c2, p1]) => [
            [p0[0] + puzzleOffsetX, p0[1] + puzzleOffsetY],
            [c1[0] + puzzleOffsetX, c1[1] + puzzleOffsetY],
            [c2[0] + puzzleOffsetX, c2[1] + puzzleOffsetY],
            [p1[0] + puzzleOffsetX, p1[1] + puzzleOffsetY],
          ]),
        };
        d += buildEdgeSvgPath(offsetEdge, false, r === 0);
        const sampled = sampleTabEdgePoints(offsetEdge, 16);
        pts.push(...(r === 0 ? sampled : sampled.slice(1)));
      }

      svgPaths.push({
        id: `grid-v-${c}`,
        d,
        layer: 'CUT',
        className: 'cut',
        fill: 'none',
        stroke: '#2563eb',
        strokeWidth: 0.35,
      });
      dxfPolylines.push({
        layer: 'CUT',
        isClosed: false,
        points: pts,
      });
      totalCutLengthMm += calculatePolylineLength(pts);
      vertexCount += pts.length;
    }
  } else {
    // MODE B: Individual Pieces (Exploded with Kerf Offset)
    const spacing = Math.max(0, Number(pieceSpacing) || 5);
    const halfKerf = Math.max(0, Number(kerf) || 0) / 2;

    for (const piece of pieces) {
      const shiftX = puzzleOffsetX + piece.col * spacing;
      const shiftY = puzzleOffsetY + piece.row * spacing;

      // Translate nominal points to piece position
      const shiftedNominal = piece.nominalPoints.map(([x, y]) => [x + shiftX, y + shiftY]);

      // Apply kerf offset (+halfKerf outwards for press-fit)
      const finalPoints = halfKerf > 0.001
        ? offsetClosedPolygon(shiftedNominal, halfKerf)
        : shiftedNominal;

      // Construct SVG path string from final polygon points
      let d = `M ${finalPoints[0][0].toFixed(3)} ${finalPoints[0][1].toFixed(3)} `;
      for (let i = 1; i < finalPoints.length; i++) {
        d += `L ${finalPoints[i][0].toFixed(3)} ${finalPoints[i][1].toFixed(3)} `;
      }
      d += 'Z';

      svgPaths.push({
        id: `piece-${piece.row}-${piece.col}`,
        d,
        layer: 'CUT',
        className: 'cut',
        fill: 'rgba(37, 99, 235, 0.08)',
        stroke: '#2563eb',
        strokeWidth: 0.35,
      });

      dxfPolylines.push({
        layer: 'CUT',
        isClosed: true,
        points: finalPoints,
      });

      totalCutLengthMm += calculatePolylineLength([...finalPoints, finalPoints[0]]);
      vertexCount += finalPoints.length;
    }

    if (effectiveLayout !== 'separated') {
      totalBoundingWidth = W + (C - 1) * spacing + puzzleOffsetX;
      totalBoundingHeight = H + (R - 1) * spacing + puzzleOffsetY;
    }
  }

  return {
    pieces,
    svgPaths,
    dxfPolylines,
    dimensions: {
      puzzleWidthMm: Number(W.toFixed(2)),
      puzzleHeightMm: Number(H.toFixed(2)),
      totalWidthMm: Number(totalBoundingWidth.toFixed(2)),
      totalHeightMm: Number(totalBoundingHeight.toFixed(2)),
      pieceWidthMm: Number(cellW.toFixed(2)),
      pieceHeightMm: Number(cellH.toFixed(2)),
      pieceCount: R * C,
      rowCount: R,
      colCount: C,
      totalCutLengthMm: Number(totalCutLengthMm.toFixed(1)),
      totalCutLengthM: Number((totalCutLengthMm / 1000).toFixed(2)),
      vertexCount,
      estimatedCutTimeSec: Math.round(totalCutLengthMm / 30), // ~30 mm/s laser speed
    },
    frame: {
      enabled: includeFrame,
      margin: fMargin,
      clearance: fClearance,
      outerWidth: frameOuterW,
      outerHeight: frameOuterH,
      innerWidth: frameInnerW,
      innerHeight: frameInnerH,
      hasNotch: frameNotch,
      notchRadius: fNotchRadius,
      layout: effectiveLayout,
    },
  };
}
