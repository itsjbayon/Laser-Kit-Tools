/**
 * Pure-JS SVG & DXF Shape Parser with Automatic Hierarchical Hole Topology.
 *
 * Parses SVG paths, primitives (rect, circle, ellipse, polygon, polyline),
 * nested <g transform="..."> matrices, and basic DXF closed profiles.
 * Classifies outer shells vs interior cutouts (holes) automatically so hollow
 * parts stay rigid and support True-Shape Hole-Packing!
 */

// ---------------------------------------------------------------------------
// 1. 2D Affine Matrix Utilities [a, b, c, d, e, f]
//    x' = a*x + c*y + e
//    y' = b*x + d*y + f
// ---------------------------------------------------------------------------
const IDENTITY = [1, 0, 0, 1, 0, 0];

function mulMat(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMat(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function parseTransformAttr(str) {
  if (!str) return IDENTITY;
  let mat = IDENTITY;
  const regex = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]+)\)/gi;
  let match;
  while ((match = regex.exec(str)) !== null) {
    const fn = match[1].toLowerCase();
    const nums = match[2]
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    let m = IDENTITY;
    if (fn === 'matrix' && nums.length >= 6) {
      m = nums.slice(0, 6);
    } else if (fn === 'translate') {
      m = [1, 0, 0, 1, nums[0] || 0, nums[1] || 0];
    } else if (fn === 'scale') {
      const sx = nums[0] ?? 1;
      const sy = nums.length > 1 ? nums[1] : sx;
      m = [sx, 0, 0, sy, 0, 0];
    } else if (fn === 'rotate') {
      const rad = ((nums[0] || 0) * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      if (nums.length >= 3) {
        const cx = nums[1];
        const cy = nums[2];
        m = mulMat(mulMat([1, 0, 0, 1, cx, cy], [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
      } else {
        m = [c, s, -s, c, 0, 0];
      }
    } else if (fn === 'skewx') {
      m = [1, 0, Math.tan(((nums[0] || 0) * Math.PI) / 180), 1, 0, 0];
    } else if (fn === 'skewy') {
      m = [1, Math.tan(((nums[0] || 0) * Math.PI) / 180), 0, 1, 0, 0];
    }
    mat = mulMat(mat, m);
  }
  return mat;
}

// ---------------------------------------------------------------------------
// 2. SVG Path 'd' Tokenizer & Sampler (M, L, H, V, C, S, Q, T, A, Z)
// ---------------------------------------------------------------------------
function sampleCubic(p0, p1, p2, p3, steps = 16) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0[0] +
      3 * mt * mt * t * p1[0] +
      3 * mt * t * t * p2[0] +
      t * t * t * p3[0];
    const y =
      mt * mt * mt * p0[1] +
      3 * mt * mt * t * p1[1] +
      3 * mt * t * t * p2[1] +
      t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

function sampleQuad(p0, p1, p2, steps = 12) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0];
    const y = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1];
    pts.push([x, y]);
  }
  return pts;
}

function sampleArc(x1, y1, rxIn, ryIn, phiDeg, largeArc, sweep, x2, y2, steps = 18) {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-6 || ry < 1e-6 || (Math.abs(x1 - x2) < 1e-9 && Math.abs(y1 - y2) < 1e-9)) {
    return [[x2, y2]];
  }
  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  let lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(den > 1e-12 ? num / den : 0);
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const vecAngle = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    let ang = Math.acos(Math.max(-1, Math.min(1, len > 1e-12 ? dot / len : 1)));
    if (ux * vy - uy * vx < 0) ang = -ang;
    return ang;
  };

  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vecAngle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );
  if (!sweep && dTheta > 0) dTheta -= 2 * Math.PI;
  if (sweep && dTheta < 0) dTheta += 2 * Math.PI;

  const pts = [];
  const segs = Math.max(6, Math.ceil((Math.abs(dTheta) / (Math.PI / 2)) * (steps / 2)));
  for (let i = 1; i <= segs; i++) {
    const a = theta1 + (dTheta * i) / segs;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const x = cosPhi * rx * ca - sinPhi * ry * sa + cx;
    const y = sinPhi * rx * ca + cosPhi * ry * sa + cy;
    pts.push([x, y]);
  }
  return pts;
}

export function sampleSvgPathD(d) {
  if (!d) return [];
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const subpaths = [];
  let cur = [];
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let lastCmd = '';
  let lastCtrlX = 0;
  let lastCtrlY = 0;

  let i = 0;
  const isCmd = (t) => /^[a-zA-Z]$/.test(t);
  const nextNum = () => parseFloat(tokens[i++]);

  const finishSubpath = (closed) => {
    if (cur.length >= 2) {
      subpaths.push({ points: cur, closed });
    }
    cur = [];
  };

  let cmd = '';
  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    } else if (!cmd) {
      i++;
      continue;
    }

    switch (cmd) {
      case 'M':
      case 'm': {
        if (cur.length > 0) finishSubpath(false);
        const nx = nextNum();
        const ny = nextNum();
        if (cmd === 'm') {
          x += nx;
          y += ny;
        } else {
          x = nx;
          y = ny;
        }
        startX = x;
        startY = y;
        cur = [[x, y]];
        lastCmd = cmd;
        cmd = cmd === 'M' ? 'L' : 'l';
        break;
      }
      case 'L':
      case 'l': {
        const nx = nextNum();
        const ny = nextNum();
        x = cmd === 'l' ? x + nx : nx;
        y = cmd === 'l' ? y + ny : ny;
        cur.push([x, y]);
        lastCmd = cmd;
        break;
      }
      case 'H':
      case 'h': {
        const nx = nextNum();
        x = cmd === 'h' ? x + nx : nx;
        cur.push([x, y]);
        lastCmd = cmd;
        break;
      }
      case 'V':
      case 'v': {
        const ny = nextNum();
        y = cmd === 'v' ? y + ny : ny;
        cur.push([x, y]);
        lastCmd = cmd;
        break;
      }
      case 'C':
      case 'c': {
        const x1 = nextNum(), y1 = nextNum();
        const x2 = nextNum(), y2 = nextNum();
        const nx = nextNum(), ny = nextNum();
        const p1 = cmd === 'c' ? [x + x1, y + y1] : [x1, y1];
        const p2 = cmd === 'c' ? [x + x2, y + y2] : [x2, y2];
        const p3 = cmd === 'c' ? [x + nx, y + ny] : [nx, ny];
        cur.push(...sampleCubic([x, y], p1, p2, p3, 14));
        lastCtrlX = p2[0];
        lastCtrlY = p2[1];
        x = p3[0];
        y = p3[1];
        lastCmd = cmd;
        break;
      }
      case 'S':
      case 's': {
        const x2 = nextNum(), y2 = nextNum();
        const nx = nextNum(), ny = nextNum();
        const reflect = /[CcSs]/.test(lastCmd);
        const p1 = reflect ? [2 * x - lastCtrlX, 2 * y - lastCtrlY] : [x, y];
        const p2 = cmd === 's' ? [x + x2, y + y2] : [x2, y2];
        const p3 = cmd === 's' ? [x + nx, y + ny] : [nx, ny];
        cur.push(...sampleCubic([x, y], p1, p2, p3, 14));
        lastCtrlX = p2[0];
        lastCtrlY = p2[1];
        x = p3[0];
        y = p3[1];
        lastCmd = cmd;
        break;
      }
      case 'Q':
      case 'q': {
        const x1 = nextNum(), y1 = nextNum();
        const nx = nextNum(), ny = nextNum();
        const p1 = cmd === 'q' ? [x + x1, y + y1] : [x1, y1];
        const p2 = cmd === 'q' ? [x + nx, y + ny] : [nx, ny];
        cur.push(...sampleQuad([x, y], p1, p2, 10));
        lastCtrlX = p1[0];
        lastCtrlY = p1[1];
        x = p2[0];
        y = p2[1];
        lastCmd = cmd;
        break;
      }
      case 'T':
      case 't': {
        const nx = nextNum(), ny = nextNum();
        const reflect = /[QqTt]/.test(lastCmd);
        const p1 = reflect ? [2 * x - lastCtrlX, 2 * y - lastCtrlY] : [x, y];
        const p2 = cmd === 't' ? [x + nx, y + ny] : [nx, ny];
        cur.push(...sampleQuad([x, y], p1, p2, 10));
        lastCtrlX = p1[0];
        lastCtrlY = p1[1];
        x = p2[0];
        y = p2[1];
        lastCmd = cmd;
        break;
      }
      case 'A':
      case 'a': {
        const rx = nextNum(), ry = nextNum(), rot = nextNum();
        const la = nextNum(), sw = nextNum();
        const nx = nextNum(), ny = nextNum();
        const tx = cmd === 'a' ? x + nx : nx;
        const ty = cmd === 'a' ? y + ny : ny;
        cur.push(...sampleArc(x, y, rx, ry, rot, la ? 1 : 0, sw ? 1 : 0, tx, ty, 16));
        x = tx;
        y = ty;
        lastCmd = cmd;
        break;
      }
      case 'Z':
      case 'z': {
        if (cur.length > 0 && (Math.hypot(x - startX, y - startY) > 1e-6)) {
          cur.push([startX, startY]);
        }
        x = startX;
        y = startY;
        finishSubpath(true);
        lastCmd = cmd;
        cmd = '';
        break;
      }
      default:
        cmd = '';
        break;
    }
  }
  if (cur.length > 0) {
    const first = cur[0];
    const last = cur[cur.length - 1];
    const closed = Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.5;
    finishSubpath(closed);
  }
  return subpaths;
}

// ---------------------------------------------------------------------------
// 3. Geometry Helpers (Area, Point-in-Ring, Deduplication, Hierarchy)
// ---------------------------------------------------------------------------
export function ringSignedArea(pts) {
  let a = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    a += x1 * y2 - x2 * y1;
  }
  return a * 0.5;
}

export function ringBounds(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function pointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if ((yi > py) !== (yj > py)) {
      const xInter = ((xj - xi) * (py - yi)) / (yj - yi) + xi;
      if (px < xInter) inside = !inside;
    }
  }
  return inside;
}

function cleanRing(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    if (out.length === 0 || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > 1e-4) {
      out.push(p);
    }
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-4) {
    out.pop();
  }
  return out;
}

/**
 * Classifies an array of closed rings into rigid Parts (each with an outer ring + interior hole rings).
 * Implements the exact hierarchical even/odd depth rule from nesting_engine_v2_bridge.py!
 */
export function buildHierarchicalParts(rawRings, sourceName = 'custom.svg') {
  const rings = [];
  for (const r of rawRings) {
    const cleaned = cleanRing(r);
    if (cleaned.length < 3) continue;
    const area = Math.abs(ringSignedArea(cleaned));
    if (area < 0.25) continue; // ignore microscopic noise < 0.25 mm²
    rings.push({
      points: cleaned,
      area,
      bounds: ringBounds(cleaned),
    });
  }

  if (rings.length === 0) return [];

  // Sort descending by area so outer rings always precede enclosed holes
  rings.sort((a, b) => b.area - a.area);

  const shells = [];
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    // Test multiple interior/boundary sample vertices for robust containment
    const enclosing = [];
    for (let j = 0; j < i; j++) {
      const parent = rings[j];
      if (
        r.bounds.minX < parent.bounds.minX - 0.1 ||
        r.bounds.maxX > parent.bounds.maxX + 0.1 ||
        r.bounds.minY < parent.bounds.minY - 0.1 ||
        r.bounds.maxY > parent.bounds.maxY + 0.1
      ) {
        continue;
      }
      // Sample up to 5 vertices of r; if majority lie inside parent, parent encloses r
      const step = Math.max(1, Math.floor(r.points.length / 5));
      let hits = 0;
      let total = 0;
      for (let k = 0; k < r.points.length; k += step) {
        total++;
        if (pointInRing(r.points[k][0], r.points[k][1], parent.points)) hits++;
      }
      if (hits / total >= 0.6) {
        enclosing.push(j);
      }
    }

    const depth = enclosing.length;
    if (depth % 2 === 0) {
      shells.push({ ringIndex: i, outer: r.points, holes: [] });
    } else {
      const parentIdx = enclosing[enclosing.length - 1];
      for (let s = shells.length - 1; s >= 0; s--) {
        if (shells[s].ringIndex === parentIdx) {
          shells[s].holes.push(r.points);
          break;
        }
      }
    }
  }

  // Normalize each rigid part to local (0, 0)
  return shells.map((shell, idx) => {
    const b = ringBounds(shell.outer);
    const normOuter = shell.outer.map(([x, y]) => [x - b.minX, y - b.minY]);
    const normHoles = shell.holes.map((h) => h.map(([x, y]) => [x - b.minX, y - b.minY]));
    let netArea = Math.abs(ringSignedArea(normOuter));
    for (const h of normHoles) netArea -= Math.abs(ringSignedArea(h));

    return {
      id: `${sourceName.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now().toString(36)}-${idx}`,
      name: shells.length === 1 ? sourceName.replace(/\.(svg|dxf)$/i, '') : `${sourceName.replace(/\.(svg|dxf)$/i, '')} #${idx + 1}`,
      sourceFile: sourceName,
      outer: normOuter,
      holes: normHoles,
      width: Number(b.width.toFixed(2)),
      height: Number(b.height.toFixed(2)),
      area: Math.max(0.1, Number(netArea.toFixed(2))),
      holeCount: normHoles.length,
      quantity: 1,
    };
  });
}

// ---------------------------------------------------------------------------
// 4. SVG Document Parser (Unit-Aware -> True Millimeters)
// ---------------------------------------------------------------------------
function parseUnitToMm(valStr) {
  if (!valStr) return null;
  const m = String(valStr).trim().match(/^([-+]?\d*\.?\d+)\s*(mm|cm|in|px|pt|pc)?$/i);
  if (!m) return null;
  const v = parseFloat(m[1]);
  const unit = (m[2] || 'px').toLowerCase();
  if (unit === 'mm') return v;
  if (unit === 'cm') return v * 10;
  if (unit === 'in') return v * 25.4;
  if (unit === 'pt') return (v * 25.4) / 72;
  if (unit === 'pc') return (v * 25.4) / 6;
  // Standard CSS/Inkscape/LightBurn 96 DPI px -> mm
  return (v * 25.4) / 96;
}

export function parseSvgToParts(svgText, sourceName = 'upload.svg') {
  if (typeof DOMParser === 'undefined') {
    throw new Error('DOMParser is required in browser context');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return [];

  // Determine mm scaling factor from width/height + viewBox
  const widthAttr = svgEl.getAttribute('width');
  const heightAttr = svgEl.getAttribute('height');
  const vbAttr = svgEl.getAttribute('viewBox');

  let scaleX = 25.4 / 96; // default 96 DPI
  let scaleY = 25.4 / 96;
  const widthMm = parseUnitToMm(widthAttr);
  const heightMm = parseUnitToMm(heightAttr);

  if (vbAttr) {
    const vb = vbAttr.trim().split(/[\s,]+/).map(Number);
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
      if (widthMm && heightMm) {
        scaleX = widthMm / vb[2];
        scaleY = heightMm / vb[3];
      } else if (widthMm) {
        scaleX = widthMm / vb[2];
        scaleY = scaleX;
      } else {
        // Common CAD SVG: viewBox coordinates already in mm if no unit width
        scaleX = 1;
        scaleY = 1;
      }
    }
  } else if (widthAttr && /mm/i.test(widthAttr)) {
    scaleX = 1;
    scaleY = 1;
  }

  const rawRings = [];

  const pushTransformedRing = (pts, mat) => {
    if (pts.length < 3) return;
    const mapped = pts.map(([x, y]) => {
      const [tx, ty] = applyMat(mat, x, y);
      return [tx * scaleX, ty * scaleY];
    });
    rawRings.push(mapped);
  };

  const walk = (node, parentMat) => {
    if (!node || node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase().replace(/^svg:/, '');
    if (tag === 'defs' || tag === 'clippath' || tag === 'mask' || tag === 'metadata' || tag === 'title' || tag === 'desc') {
      return;
    }

    const localMat = parseTransformAttr(node.getAttribute('transform'));
    const mat = mulMat(parentMat, localMat);

    if (tag === 'path') {
      const d = node.getAttribute('d');
      const subs = sampleSvgPathD(d);
      for (const s of subs) {
        if (s.points.length >= 3) {
          pushTransformedRing(s.points, mat);
        }
      }
    } else if (tag === 'rect') {
      const x = parseFloat(node.getAttribute('x') || '0');
      const y = parseFloat(node.getAttribute('y') || '0');
      const w = parseFloat(node.getAttribute('width') || '0');
      const h = parseFloat(node.getAttribute('height') || '0');
      const rx = Math.min(w / 2, parseFloat(node.getAttribute('rx') || node.getAttribute('ry') || '0'));
      const ry = Math.min(h / 2, parseFloat(node.getAttribute('ry') || node.getAttribute('rx') || '0'));
      if (w > 0 && h > 0) {
        if (rx > 0.01 && ry > 0.01) {
          const d = `M ${x + rx} ${y} H ${x + w - rx} A ${rx} ${ry} 0 0 1 ${x + w} ${y + ry} V ${y + h - ry} A ${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h} H ${x + rx} A ${rx} ${ry} 0 0 1 ${x} ${y + h - ry} V ${y + ry} A ${rx} ${ry} 0 0 1 ${x + rx} ${y} Z`;
          for (const s of sampleSvgPathD(d)) pushTransformedRing(s.points, mat);
        } else {
          pushTransformedRing([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], mat);
        }
      }
    } else if (tag === 'circle') {
      const cx = parseFloat(node.getAttribute('cx') || '0');
      const cy = parseFloat(node.getAttribute('cy') || '0');
      const r = parseFloat(node.getAttribute('r') || '0');
      if (r > 0) {
        const pts = [];
        const steps = 40;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
        pushTransformedRing(pts, mat);
      }
    } else if (tag === 'ellipse') {
      const cx = parseFloat(node.getAttribute('cx') || '0');
      const cy = parseFloat(node.getAttribute('cy') || '0');
      const rx = parseFloat(node.getAttribute('rx') || '0');
      const ry = parseFloat(node.getAttribute('ry') || '0');
      if (rx > 0 && ry > 0) {
        const pts = [];
        const steps = 40;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
        }
        pushTransformedRing(pts, mat);
      }
    } else if (tag === 'polygon' || tag === 'polyline') {
      const ptsAttr = node.getAttribute('points') || '';
      const nums = ptsAttr.trim().split(/[\s,]+/).map(Number).filter((n) => !Number.isNaN(n));
      const pts = [];
      for (let k = 0; k + 1 < nums.length; k += 2) {
        pts.push([nums[k], nums[k + 1]]);
      }
      if (pts.length >= 3) pushTransformedRing(pts, mat);
    }

    for (let c = 0; c < node.children.length; c++) {
      walk(node.children[c], mat);
    }
  };

  walk(svgEl, IDENTITY);
  return buildHierarchicalParts(rawRings, sourceName);
}

// ---------------------------------------------------------------------------
// 5. DXF Parser (LWPOLYLINE, POLYLINE, CIRCLE, LINE chaining -> Parts)
// ---------------------------------------------------------------------------
export function parseDxfToParts(dxfText, sourceName = 'upload.dxf') {
  const lines = dxfText.replace(/\r\n/g, '\n').split('\n');
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    pairs.push([lines[i].trim(), lines[i + 1].trim()]);
  }

  const rawRings = [];
  const looseSegments = [];
  let inEntities = false;
  let i = 0;

  while (i < pairs.length) {
    const [code, val] = pairs[i];
    if (code === '2' && val === 'ENTITIES') {
      inEntities = true;
      i++;
      continue;
    }
    if (inEntities && code === '0' && val === 'ENDSEC') break;

    if (inEntities && code === '0') {
      if (val === 'LWPOLYLINE') {
        const pts = [];
        let curX = null;
        i++;
        while (i < pairs.length && pairs[i][0] !== '0') {
          const [c, v] = pairs[i];
          if (c === '10') curX = parseFloat(v);
          else if (c === '20' && curX !== null) {
            pts.push([curX, -parseFloat(v)]); // flip DXF Y-up to SVG Y-down
            curX = null;
          }
          i++;
        }
        if (pts.length >= 3) rawRings.push(pts);
        continue;
      }
      if (val === 'POLYLINE') {
        const pts = [];
        i++;
        while (i < pairs.length && !(pairs[i][0] === '0' && pairs[i][1] === 'SEQEND')) {
          if (pairs[i][0] === '0' && pairs[i][1] === 'VERTEX') {
            let vx = null, vy = null;
            i++;
            while (i < pairs.length && pairs[i][0] !== '0') {
              if (pairs[i][0] === '10') vx = parseFloat(pairs[i][1]);
              if (pairs[i][0] === '20') vy = parseFloat(pairs[i][1]);
              i++;
            }
            if (vx !== null && vy !== null) pts.push([vx, -vy]);
            continue;
          }
          i++;
        }
        if (pts.length >= 3) rawRings.push(pts);
        i++;
        continue;
      }
      if (val === 'CIRCLE') {
        let cx = 0, cy = 0, r = 0;
        i++;
        while (i < pairs.length && pairs[i][0] !== '0') {
          if (pairs[i][0] === '10') cx = parseFloat(pairs[i][1]);
          if (pairs[i][0] === '20') cy = parseFloat(pairs[i][1]);
          if (pairs[i][0] === '40') r = parseFloat(pairs[i][1]);
          i++;
        }
        if (r > 0) {
          const pts = [];
          for (let k = 0; k < 40; k++) {
            const a = (k / 40) * Math.PI * 2;
            pts.push([cx + Math.cos(a) * r, -(cy + Math.sin(a) * r)]);
          }
          rawRings.push(pts);
        }
        continue;
      }
      if (val === 'LINE') {
        let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
        i++;
        while (i < pairs.length && pairs[i][0] !== '0') {
          if (pairs[i][0] === '10') x1 = parseFloat(pairs[i][1]);
          if (pairs[i][0] === '20') y1 = parseFloat(pairs[i][1]);
          if (pairs[i][0] === '11') x2 = parseFloat(pairs[i][1]);
          if (pairs[i][0] === '21') y2 = parseFloat(pairs[i][1]);
          i++;
        }
        looseSegments.push([[x1, -y1], [x2, -y2]]);
        continue;
      }
    }
    i++;
  }

  // Chain loose LINE segments into closed loops
  if (looseSegments.length >= 3) {
    const used = new Uint8Array(looseSegments.length);
    const eps = 0.05;
    for (let s = 0; s < looseSegments.length; s++) {
      if (used[s]) continue;
      used[s] = 1;
      const chain = [looseSegments[s][0], looseSegments[s][1]];
      let grew = true;
      while (grew) {
        grew = false;
        const tail = chain[chain.length - 1];
        for (let k = 0; k < looseSegments.length; k++) {
          if (used[k]) continue;
          const [a, b] = looseSegments[k];
          if (Math.hypot(tail[0] - a[0], tail[1] - a[1]) < eps) {
            used[k] = 1;
            chain.push(b);
            grew = true;
            break;
          } else if (Math.hypot(tail[0] - b[0], tail[1] - b[1]) < eps) {
            used[k] = 1;
            chain.push(a);
            grew = true;
            break;
          }
        }
      }
      if (chain.length >= 4 && Math.hypot(chain[0][0] - chain[chain.length - 1][0], chain[0][1] - chain[chain.length - 1][1]) < eps) {
        chain.pop();
        rawRings.push(chain);
      }
    }
  }

  return buildHierarchicalParts(rawRings, sourceName);
}

// ---------------------------------------------------------------------------
// 6. Built-In Workshop Demo Kits (Showcasing True-Shape & Hole-Packing!)
// ---------------------------------------------------------------------------
function makeCirclePts(cx, cy, r, steps = 36) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function makeGearPts(cx, cy, rOut, rIn, teeth = 12) {
  const pts = [];
  const total = teeth * 4;
  for (let i = 0; i < total; i++) {
    const a = (i / total) * Math.PI * 2;
    const phase = i % 4;
    const r = phase === 1 || phase === 2 ? rOut : rIn;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function makeLBracketPts(w, h, arm) {
  return [
    [0, 0],
    [w, 0],
    [w, arm],
    [arm, arm],
    [arm, h],
    [0, h],
  ];
}

function makeStarPts(cx, cy, rOut, rIn, points = 5) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? rOut : rIn;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

export function createDemoKit(kitId) {
  if (kitId === 'hole-packing') {
    const framePart = buildHierarchicalParts(
      [
        [[0, 0], [180, 0], [180, 140], [0, 140]],
        [[24, 24], [156, 24], [156, 116], [24, 116]],
      ],
      'Marco-Cuadro.svg'
    )[0];
    framePart.quantity = 2;

    const ringPart = buildHierarchicalParts(
      [makeCirclePts(75, 75, 75, 44), makeCirclePts(75, 75, 48, 36)],
      'Aro-Reloj.svg'
    )[0];
    ringPart.quantity = 2;

    const gearPart = buildHierarchicalParts(
      [makeGearPts(36, 36, 36, 29, 12), makeCirclePts(36, 36, 10, 20)],
      'Engranaje-72mm.svg'
    )[0];
    gearPart.quantity = 3;

    const starPart = buildHierarchicalParts(
      [makeStarPts(28, 28, 28, 12, 5)],
      'Estrella-56mm.svg'
    )[0];
    starPart.quantity = 4;

    const discPart = buildHierarchicalParts(
      [makeCirclePts(18, 18, 18, 28)],
      'Ficha-36mm.svg'
    )[0];
    discPart.quantity = 6;

    return [framePart, ringPart, gearPart, starPart, discPart];
  }

  if (kitId === 'brackets') {
    const lBig = buildHierarchicalParts([makeLBracketPts(140, 110, 32)], 'Escuadra-L-140.svg')[0];
    lBig.quantity = 4;

    const lSmall = buildHierarchicalParts([makeLBracketPts(85, 70, 22)], 'Soporte-L-85.svg')[0];
    lSmall.quantity = 6;

    const plate = buildHierarchicalParts(
      [
        [[0, 0], [120, 0], [120, 80], [0, 80]],
        makeCirclePts(60, 40, 26, 32),
        makeCirclePts(14, 14, 4, 16),
        makeCirclePts(106, 14, 4, 16),
        makeCirclePts(106, 66, 4, 16),
        makeCirclePts(14, 66, 4, 16),
      ],
      'Placa-Motor.svg'
    )[0];
    plate.quantity = 2;

    const washer = buildHierarchicalParts(
      [makeCirclePts(20, 20, 20, 28), makeCirclePts(20, 20, 8, 18)],
      'Arandela-40mm.svg'
    )[0];
    washer.quantity = 6;

    return [lBig, lSmall, plate, washer];
  }

  // 'mixed' workshop kit
  const hexFrame = buildHierarchicalParts(
    [makeCirclePts(70, 70, 70, 6), makeCirclePts(70, 70, 45, 6)],
    'Hexagono-Marco.svg'
  )[0];
  hexFrame.quantity = 3;

  const triangle = buildHierarchicalParts(
    [[[0, 95], [55, 0], [110, 95]]],
    'Triangulo-110.svg'
  )[0];
  triangle.quantity = 4;

  const coaster = buildHierarchicalParts(
    [makeCirclePts(45, 45, 45, 36)],
    'Posavasos-90mm.svg'
  )[0];
  coaster.quantity = 4;

  const tag = buildHierarchicalParts(
    [
      [[12, 0], [68, 0], [80, 18], [68, 36], [12, 36], [0, 18]],
      makeCirclePts(12, 18, 4, 16),
    ],
    'Etiqueta-Llavero.svg'
  )[0];
  tag.quantity = 6;

  return [hexFrame, triangle, coaster, tag];
}
