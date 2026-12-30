/**
 * Authentic Potrace Bitmap-to-Vector Tracing Engine (Pure ES Module JavaScript)
 *
 * Implements Peter Selinger's Potrace algorithm — the exact engine powering Inkscape's
 * "Trace Bitmap" (Vectorizar mapa de bits):
 *   1. Exact integer pixel-corner XOR path decomposition (bmToPathlist) with turnPolicy & turdSize
 *   2. Exact prefix-sum straight-path length calculation (calcSums + calcLon)
 *   3. Dynamic programming optimal polygon approximation (bestPolygon)
 *   4. Least-squares sub-pixel vertex adjustment (adjustVertices)
 *   5. Corner detection & C1 cubic Bézier fitting controlled by `alphaMax` (0..1.334)
 *   6. Curve optimization merging adjacent Béziers within `optTolerance` (opticurve)
 *   7. True compound `fill-rule="evenodd"` SVG path output + high-precision DXF discretization
 */

// ============================================================================
// MATH & GEOMETRY HELPERS
// ============================================================================

function mod(a, n) {
  return a >= n ? a % n : a >= 0 ? a : n - 1 - ((-1 - a) % n);
}

function xprod(p1, p2) {
  return p1.x * p2.y - p1.y * p2.x;
}

function cyclic(a, b, c) {
  if (a <= c) return a <= b && b < c;
  return a <= b || b < c;
}

function sign(i) {
  return i > 0 ? 1 : i < 0 ? -1 : 0;
}

function quadform(Q, w) {
  const v = [w.x, w.y, 1];
  let sum = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      sum += v[i] * Q[i * 3 + j] * v[j];
    }
  }
  return sum;
}

function interval(lambda, a, b) {
  return {
    x: a.x + lambda * (b.x - a.x),
    y: a.y + lambda * (b.y - a.y),
  };
}

function dorthInfty(p0, p2) {
  return {
    x: -sign(p2.y - p0.y),
    y: sign(p2.x - p0.x),
  };
}

function ddenom(p0, p2) {
  const r = dorthInfty(p0, p2);
  return r.y * (p2.x - p0.x) - r.x * (p2.y - p0.y);
}

function dpara(p0, p1, p2) {
  const x1 = p1.x - p0.x;
  const y1 = p1.y - p0.y;
  const x2 = p2.x - p0.x;
  const y2 = p2.y - p0.y;
  return x1 * y2 - x2 * y1;
}

function cprod(p0, p1, p2, p3) {
  const x1 = p1.x - p0.x;
  const y1 = p1.y - p0.y;
  const x2 = p3.x - p2.x;
  const y2 = p3.y - p2.y;
  return x1 * y2 - x2 * y1;
}

function iprod(p0, p1, p2) {
  const x1 = p1.x - p0.x;
  const y1 = p1.y - p0.y;
  const x2 = p2.x - p0.x;
  const y2 = p2.y - p0.y;
  return x1 * x2 + y1 * y2;
}

function iprod1(p0, p1, p2, p3) {
  const x1 = p1.x - p0.x;
  const y1 = p1.y - p0.y;
  const x2 = p3.x - p2.x;
  const y2 = p3.y - p2.y;
  return x1 * x2 + y1 * y2;
}

function ddist(p, q) {
  return Math.hypot(p.x - q.x, p.y - q.y);
}

function bezier(t, p0, p1, p2, p3) {
  const s = 1 - t;
  return {
    x: s * s * s * p0.x + 3 * (s * s * t) * p1.x + 3 * (t * t * s) * p2.x + t * t * t * p3.x,
    y: s * s * s * p0.y + 3 * (s * s * t) * p1.y + 3 * (t * t * s) * p2.y + t * t * t * p3.y,
  };
}

function tangent(p0, p1, p2, p3, q0, q1) {
  const A = cprod(p0, p1, q0, q1);
  const B = cprod(p1, p2, q0, q1);
  const C = cprod(p2, p3, q0, q1);
  const a = A - 2 * B + C;
  const b = -2 * A + 2 * B;
  const c = A;
  const d = b * b - 4 * a * c;

  if (a === 0 || d < 0) return -1.0;

  const s = Math.sqrt(d);
  const r1 = (-b + s) / (2 * a);
  const r2 = (-b - s) / (2 * a);

  if (r1 >= 0 && r1 <= 1) return r1;
  if (r2 >= 0 && r2 <= 1) return r2;
  return -1.0;
}

// ============================================================================
// STAGE 1: BITMAP DECOMPOSITION INTO EXACT PIXEL-GRID PATHS (bmToPathlist)
// ============================================================================

function bmToPathlist(binaryGrid, w, h, { turdSize = 4, turnPolicy = 'minority' }) {
  // Working copy of bitmap (XOR-flipped as each path is extracted, exact Potrace trick!)
  const bm = new Uint8Array(binaryGrid);
  const orig = binaryGrid;

  const at = (buf, x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return buf[y * w + x];
  };

  const majority = (x, y) => {
    for (let i = 2; i < 5; i++) {
      let ct = 0;
      for (let a = -i + 1; a <= i - 1; a++) {
        ct += at(bm, x + a, y + i - 1) ? 1 : -1;
        ct += at(bm, x + i - 1, y + a - 1) ? 1 : -1;
        ct += at(bm, x + a - 1, y - i) ? 1 : -1;
        ct += at(bm, x - i, y + a) ? 1 : -1;
      }
      if (ct > 0) return 1;
      if (ct < 0) return 0;
    }
    return 0;
  };

  const findNext = (startPt) => {
    let i = startPt.y * w + startPt.x;
    const total = w * h;
    while (i < total && !bm[i]) i++;
    if (i >= total) return null;
    const y = Math.floor(i / w);
    const x = i - y * w;
    return { x, y };
  };

  const findPath = (startPt) => {
    let x = startPt.x;
    let y = startPt.y;
    let dirx = 0;
    let diry = 1;
    const signChar = at(orig, x, y) ? '+' : '-';
    const pt = [];
    let area = 0;
    let minX = x, maxX = x, minY = y, maxY = y;

    while (true) {
      pt.push({ x, y });
      if (x > maxX) maxX = x;
      if (x < minX) minX = x;
      if (y > maxY) maxY = y;
      if (y < minY) minY = y;

      x += dirx;
      y += diry;
      area -= x * diry;

      if (x === startPt.x && y === startPt.y) break;

      const l = at(bm, x + (dirx + diry - 1) / 2, y + (diry - dirx - 1) / 2);
      const r = at(bm, x + (dirx - diry - 1) / 2, y + (diry + dirx - 1) / 2);

      if (r && !l) {
        if (
          turnPolicy === 'right' ||
          (turnPolicy === 'black' && signChar === '+') ||
          (turnPolicy === 'white' && signChar === '-') ||
          (turnPolicy === 'majority' && majority(x, y)) ||
          (turnPolicy === 'minority' && !majority(x, y))
        ) {
          const tmp = dirx;
          dirx = -diry;
          diry = tmp;
        } else {
          const tmp = dirx;
          dirx = diry;
          diry = -tmp;
        }
      } else if (r) {
        const tmp = dirx;
        dirx = -diry;
        diry = tmp;
      } else if (!l) {
        const tmp = dirx;
        dirx = diry;
        diry = -tmp;
      }
    }

    return {
      pt,
      len: pt.length,
      area,
      sign: signChar,
      minX, maxX, minY, maxY,
    };
  };

  const xorPath = (path) => {
    let y1 = path.pt[0].y;
    const len = path.len;
    for (let i = 1; i < len; i++) {
      const x = path.pt[i].x;
      const y = path.pt[i].y;
      if (y !== y1) {
        const minY = y1 < y ? y1 : y;
        const maxX = path.maxX;
        const row = minY * w;
        for (let j = x; j < maxX; j++) {
          bm[row + j] ^= 1;
        }
        y1 = y;
      }
    }
  };

  const pathList = [];
  let currentPoint = { x: 0, y: 0 };

  while ((currentPoint = findNext(currentPoint)) !== null) {
    const path = findPath(currentPoint);
    xorPath(path);
    if (path.area > turdSize) {
      pathList.push(path);
    }
  }

  return pathList;
}

// ============================================================================
// STAGE 2: OPTIMAL POLYGON APPROXIMATION (calcSums, calcLon, bestPolygon)
// ============================================================================

function calcSums(path) {
  const n = path.len;
  const x0 = path.pt[0].x;
  const y0 = path.pt[0].y;
  path.x0 = x0;
  path.y0 = y0;

  const sums = new Array(n + 1);
  sums[0] = { x: 0, y: 0, xy: 0, x2: 0, y2: 0 };

  for (let i = 0; i < n; i++) {
    const x = path.pt[i].x - x0;
    const y = path.pt[i].y - y0;
    const prev = sums[i];
    sums[i + 1] = {
      x: prev.x + x,
      y: prev.y + y,
      x2: prev.x2 + x * x,
      xy: prev.xy + x * y,
      y2: prev.y2 + y * y,
    };
  }
  path.sums = sums;
}

function calcLon(path) {
  const n = path.len;
  const pt = path.pt;
  const pivk = new Int32Array(n);
  const nc = new Int32Array(n);
  const ct = [0, 0, 0, 0];
  path.lon = new Int32Array(n);

  let k = 0;
  for (let i = n - 1; i >= 0; i--) {
    if (pt[i].x !== pt[k].x && pt[i].y !== pt[k].y) {
      k = i + 1;
    }
    nc[i] = k;
  }

  for (let i = n - 1; i >= 0; i--) {
    ct[0] = ct[1] = ct[2] = ct[3] = 0;
    const dir = (3 + 3 * (pt[mod(i + 1, n)].x - pt[i].x) + (pt[mod(i + 1, n)].y - pt[i].y)) / 2;
    ct[dir]++;

    const constraint0 = { x: 0, y: 0 };
    const constraint1 = { x: 0, y: 0 };
    let kCur = nc[i];
    let k1 = i;
    let foundk = false;

    while (true) {
      const dirNext = (3 + 3 * sign(pt[kCur].x - pt[k1].x) + sign(pt[kCur].y - pt[k1].y)) / 2;
      ct[dirNext]++;

      if (ct[0] && ct[1] && ct[2] && ct[3]) {
        pivk[i] = k1;
        foundk = true;
        break;
      }

      const cur = { x: pt[kCur].x - pt[i].x, y: pt[kCur].y - pt[i].y };
      if (xprod(constraint0, cur) < 0 || xprod(constraint1, cur) > 0) {
        break;
      }

      if (Math.abs(cur.x) <= 1 && Math.abs(cur.y) <= 1) {
        // No constraint update within 1px box
      } else {
        let offX = cur.x + ((cur.y >= 0 && (cur.y > 0 || cur.x < 0)) ? 1 : -1);
        let offY = cur.y + ((cur.x <= 0 && (cur.x < 0 || cur.y < 0)) ? 1 : -1);
        if (xprod(constraint0, { x: offX, y: offY }) >= 0) {
          constraint0.x = offX;
          constraint0.y = offY;
        }
        offX = cur.x + ((cur.y <= 0 && (cur.y < 0 || cur.x < 0)) ? 1 : -1);
        offY = cur.y + ((cur.x >= 0 && (cur.x > 0 || cur.y < 0)) ? 1 : -1);
        if (xprod(constraint1, { x: offX, y: offY }) <= 0) {
          constraint1.x = offX;
          constraint1.y = offY;
        }
      }

      k1 = kCur;
      kCur = nc[k1];
      if (!cyclic(kCur, i, k1)) break;
    }

    if (!foundk) {
      const dkX = sign(pt[kCur].x - pt[k1].x);
      const dkY = sign(pt[kCur].y - pt[k1].y);
      const curX = pt[k1].x - pt[i].x;
      const curY = pt[k1].y - pt[i].y;

      const a = xprod(constraint0, { x: curX, y: curY });
      const b = xprod(constraint0, { x: dkX, y: dkY });
      const c = xprod(constraint1, { x: curX, y: curY });
      const d = xprod(constraint1, { x: dkX, y: dkY });

      let j = 10000000;
      if (b < 0) j = Math.floor(a / -b);
      if (d > 0) j = Math.min(j, Math.floor(-c / d));
      pivk[i] = mod(k1 + j, n);
    }
  }

  let j = pivk[n - 1];
  path.lon[n - 1] = j;
  for (let i = n - 2; i >= 0; i--) {
    if (cyclic(i + 1, pivk[i], j)) {
      j = pivk[i];
    }
    path.lon[i] = j;
  }

  for (let i = n - 1; cyclic(mod(i + 1, n), j, path.lon[i]); i--) {
    path.lon[i] = j;
  }
}

function penalty3(path, i, j) {
  const n = path.len;
  const pt = path.pt;
  const sums = path.sums;
  let r = 0;

  if (j >= n) {
    j -= n;
    r = 1;
  }

  let x, y, x2, xy, y2, k;
  if (r === 0) {
    x = sums[j + 1].x - sums[i].x;
    y = sums[j + 1].y - sums[i].y;
    x2 = sums[j + 1].x2 - sums[i].x2;
    xy = sums[j + 1].xy - sums[i].xy;
    y2 = sums[j + 1].y2 - sums[i].y2;
    k = j + 1 - i;
  } else {
    x = sums[j + 1].x - sums[i].x + sums[n].x;
    y = sums[j + 1].y - sums[i].y + sums[n].y;
    x2 = sums[j + 1].x2 - sums[i].x2 + sums[n].x2;
    xy = sums[j + 1].xy - sums[i].xy + sums[n].xy;
    y2 = sums[j + 1].y2 - sums[i].y2 + sums[n].y2;
    k = j + 1 - i + n;
  }

  const px = (pt[i].x + pt[j].x) / 2.0 - pt[0].x;
  const py = (pt[i].y + pt[j].y) / 2.0 - pt[0].y;
  const ey = pt[j].x - pt[i].x;
  const ex = -(pt[j].y - pt[i].y);

  const a = (x2 - 2 * x * px) / k + px * px;
  const b = (xy - x * py - y * px) / k + px * py;
  const c = (y2 - 2 * y * py) / k + py * py;

  const s = ex * ex * a + 2 * ex * ey * b + ey * ey * c;
  return Math.sqrt(Math.max(0, s));
}

function bestPolygon(path) {
  const n = path.len;
  const pen = new Float64Array(n + 1);
  const prev = new Int32Array(n + 1);
  const clip0 = new Int32Array(n);
  const clip1 = new Int32Array(n + 1);
  const seg0 = new Int32Array(n + 1);
  const seg1 = new Int32Array(n + 1);

  for (let i = 0; i < n; i++) {
    let c = mod(path.lon[mod(i - 1, n)] - 1, n);
    if (c === i) c = mod(i + 1, n);
    clip0[i] = c < i ? n : c;
  }

  let j = 1;
  for (let i = 0; i < n; i++) {
    while (j <= clip0[i]) {
      clip1[j] = i;
      j++;
    }
  }

  let i = 0;
  for (j = 0; i < n; j++) {
    seg0[j] = i;
    i = clip0[i];
  }
  seg0[j] = n;
  const m = j;

  i = n;
  for (j = m; j > 0; j--) {
    seg1[j] = i;
    i = clip1[i];
  }
  seg1[0] = 0;

  pen[0] = 0;
  for (j = 1; j <= m; j++) {
    for (i = seg1[j]; i <= seg0[j]; i++) {
      let best = -1;
      for (let k = seg0[j - 1]; k >= clip1[i]; k--) {
        const thispen = penalty3(path, k, i) + pen[k];
        if (best < 0 || thispen < best) {
          prev[i] = k;
          best = thispen;
        }
      }
      pen[i] = best;
    }
  }

  path.m = m;
  path.po = new Int32Array(m);
  for (i = n, j = m - 1; i > 0; j--) {
    i = prev[i];
    path.po[j] = i;
  }
}

// ============================================================================
// STAGE 3: SUB-PIXEL LEAST-SQUARES VERTEX ADJUSTMENT (adjustVertices)
// ============================================================================

function pointslope(path, i, j, ctr, dir) {
  const n = path.len;
  const sums = path.sums;
  let r = 0;

  while (j >= n) { j -= n; r += 1; }
  while (i >= n) { i -= n; r -= 1; }
  while (j < 0) { j += n; r -= 1; }
  while (i < 0) { i += n; r += 1; }

  const x = sums[j + 1].x - sums[i].x + r * sums[n].x;
  const y = sums[j + 1].y - sums[i].y + r * sums[n].y;
  const x2 = sums[j + 1].x2 - sums[i].x2 + r * sums[n].x2;
  const xy = sums[j + 1].xy - sums[i].xy + r * sums[n].xy;
  const y2 = sums[j + 1].y2 - sums[i].y2 + r * sums[n].y2;
  const k = j + 1 - i + r * n;

  ctr.x = x / k;
  ctr.y = y / k;

  let a = (x2 - (x * x) / k) / k;
  let b = (xy - (x * y) / k) / k;
  let c = (y2 - (y * y) / k) / k;

  const lambda2 = (a + c + Math.sqrt(Math.max(0, (a - c) * (a - c) + 4 * b * b))) / 2;
  a -= lambda2;
  c -= lambda2;

  let l;
  if (Math.abs(a) >= Math.abs(c)) {
    l = Math.hypot(a, b);
    if (l !== 0) { dir.x = -b / l; dir.y = a / l; }
  } else {
    l = Math.hypot(c, b);
    if (l !== 0) { dir.x = -c / l; dir.y = b / l; }
  }
  if (l === 0) { dir.x = 0; dir.y = 0; }
}

function adjustVertices(path) {
  const m = path.m;
  const po = path.po;
  const n = path.len;
  const pt = path.pt;
  const x0 = path.x0;
  const y0 = path.y0;

  const ctr = Array.from({ length: m }, () => ({ x: 0, y: 0 }));
  const dir = Array.from({ length: m }, () => ({ x: 0, y: 0 }));
  const q = Array.from({ length: m }, () => new Float64Array(9));
  const v = [0, 0, 0];

  path.curve = {
    n: m,
    tag: new Array(m),
    c: new Array(m * 3),
    vertex: new Array(m),
    alpha: new Float64Array(m),
    alpha0: new Float64Array(m),
    beta: new Float64Array(m),
  };

  for (let i = 0; i < m; i++) {
    let j = po[mod(i + 1, m)];
    j = mod(j - po[i], n) + po[i];
    pointslope(path, po[i], j, ctr[i], dir[i]);
  }

  for (let i = 0; i < m; i++) {
    const d = dir[i].x * dir[i].x + dir[i].y * dir[i].y;
    if (d !== 0.0) {
      v[0] = dir[i].y;
      v[1] = -dir[i].x;
      v[2] = -v[1] * ctr[i].y - v[0] * ctr[i].x;
      for (let l = 0; l < 3; l++) {
        for (let k = 0; k < 3; k++) {
          q[i][l * 3 + k] = (v[l] * v[k]) / d;
        }
      }
    }
  }

  for (let i = 0; i < m; i++) {
    const Q = new Float64Array(9);
    const s = { x: pt[po[i]].x - x0, y: pt[po[i]].y - y0 };
    const j = mod(i - 1, m);

    for (let l = 0; l < 9; l++) Q[l] = q[j][l] + q[i][l];

    let w = { x: 0, y: 0 };

    while (true) {
      const det = Q[0] * Q[4] - Q[1] * Q[3];
      if (det !== 0.0) {
        w.x = (-Q[2] * Q[4] + Q[5] * Q[1]) / det;
        w.y = (Q[2] * Q[3] - Q[5] * Q[0]) / det;
        break;
      }
      if (Q[0] > Q[4]) {
        v[0] = -Q[1];
        v[1] = Q[0];
      } else if (Q[4]) {
        v[0] = -Q[4];
        v[1] = Q[3];
      } else {
        v[0] = 1;
        v[1] = 0;
      }
      const d = v[0] * v[0] + v[1] * v[1];
      v[2] = -v[1] * s.y - v[0] * s.x;
      for (let l = 0; l < 3; l++) {
        for (let k = 0; k < 3; k++) {
          Q[l * 3 + k] += (v[l] * v[k]) / d;
        }
      }
    }

    const dx = Math.abs(w.x - s.x);
    const dy = Math.abs(w.y - s.y);
    if (dx <= 0.5 && dy <= 0.5) {
      path.curve.vertex[i] = { x: w.x + x0, y: w.y + y0 };
      continue;
    }

    let min = quadform(Q, s);
    let xmin = s.x;
    let ymin = s.y;

    if (Q[0] !== 0.0) {
      for (let z = 0; z < 2; z++) {
        w.y = s.y - 0.5 + z;
        w.x = -(Q[1] * w.y + Q[2]) / Q[0];
        if (Math.abs(w.x - s.x) <= 0.5) {
          const cand = quadform(Q, w);
          if (cand < min) { min = cand; xmin = w.x; ymin = w.y; }
        }
      }
    }
    if (Q[4] !== 0.0) {
      for (let z = 0; z < 2; z++) {
        w.x = s.x - 0.5 + z;
        w.y = -(Q[3] * w.x + Q[5]) / Q[4];
        if (Math.abs(w.y - s.y) <= 0.5) {
          const cand = quadform(Q, w);
          if (cand < min) { min = cand; xmin = w.x; ymin = w.y; }
        }
      }
    }
    for (let l = 0; l < 2; l++) {
      for (let k = 0; k < 2; k++) {
        w.x = s.x - 0.5 + l;
        w.y = s.y - 0.5 + k;
        const cand = quadform(Q, w);
        if (cand < min) { min = cand; xmin = w.x; ymin = w.y; }
      }
    }

    path.curve.vertex[i] = { x: xmin + x0, y: ymin + y0 };
  }
}

function reverseCurve(path) {
  const curve = path.curve;
  const m = curve.n;
  const v = curve.vertex;
  for (let i = 0, j = m - 1; i < j; i++, j--) {
    const tmp = v[i];
    v[i] = v[j];
    v[j] = tmp;
  }
}

// ============================================================================
// STAGE 4: CORNER DETECTION & CUBIC BÉZIER FITTING (smooth)
// ============================================================================

function smoothCurve(path, alphaMax = 1.0) {
  const curve = path.curve;
  const m = curve.n;

  for (let i = 0; i < m; i++) {
    const j = mod(i + 1, m);
    const k = mod(i + 2, m);
    const p4 = interval(0.5, curve.vertex[k], curve.vertex[j]);

    const denom = ddenom(curve.vertex[i], curve.vertex[k]);
    let alpha;
    if (denom !== 0.0) {
      let dd = dpara(curve.vertex[i], curve.vertex[j], curve.vertex[k]) / denom;
      dd = Math.abs(dd);
      alpha = dd > 1 ? 1 - 1.0 / dd : 0;
      alpha = alpha / 0.75;
    } else {
      alpha = 4 / 3.0;
    }
    curve.alpha0[j] = alpha;

    if (alpha >= alphaMax) {
      // Sharp corner!
      curve.tag[j] = 'CORNER';
      curve.c[3 * j + 1] = curve.vertex[j];
      curve.c[3 * j + 2] = p4;
    } else {
      if (alpha < 0.55) alpha = 0.55;
      else if (alpha > 1.0) alpha = 1.0;
      const p2 = interval(0.5 + 0.5 * alpha, curve.vertex[i], curve.vertex[j]);
      const p3 = interval(0.5 + 0.5 * alpha, curve.vertex[k], curve.vertex[j]);
      curve.tag[j] = 'CURVE';
      curve.c[3 * j + 0] = p2;
      curve.c[3 * j + 1] = p3;
      curve.c[3 * j + 2] = p4;
    }
    curve.alpha[j] = alpha;
    curve.beta[j] = 0.5;
  }
}

// ============================================================================
// STAGE 5: CURVE OPTIMIZATION (opticurve)
// ============================================================================

function optiPenalty(path, i, j, res, optTolerance, convc, areac) {
  const curve = path.curve;
  const m = curve.n;
  if (i === j) return 1;

  let k = i;
  const i1 = mod(i + 1, m);
  let k1 = mod(k + 1, m);
  const conv = convc[k1];
  if (conv === 0) return 1;

  const d = ddist(curve.vertex[i], curve.vertex[i1]);
  for (k = k1; k !== j; k = k1) {
    k1 = mod(k + 1, m);
    const k2 = mod(k + 2, m);
    if (convc[k1] !== conv) return 1;
    if (sign(cprod(curve.vertex[i], curve.vertex[i1], curve.vertex[k1], curve.vertex[k2])) !== conv) return 1;
    if (iprod1(curve.vertex[i], curve.vertex[i1], curve.vertex[k1], curve.vertex[k2]) < d * ddist(curve.vertex[k1], curve.vertex[k2]) * -0.999847695156) {
      return 1;
    }
  }

  const p0 = { ...curve.c[mod(i, m) * 3 + 2] };
  let p1 = { ...curve.vertex[mod(i + 1, m)] };
  let p2 = { ...curve.vertex[mod(j, m)] };
  const p3 = { ...curve.c[mod(j, m) * 3 + 2] };

  let area = areac[j] - areac[i];
  area -= dpara(curve.vertex[0], curve.c[i * 3 + 2], curve.c[j * 3 + 2]) / 2;
  if (i >= j) area += areac[m];

  const A1 = dpara(p0, p1, p2);
  const A2 = dpara(p0, p1, p3);
  const A3 = dpara(p0, p2, p3);
  const A4 = A1 + A3 - A2;

  if (A2 === A1) return 1;

  let t = A3 / (A3 - A4);
  let s = A2 / (A2 - A1);
  const A = (A2 * t) / 2.0;
  if (A === 0.0) return 1;

  const R = area / A;
  const alpha = 2 - Math.sqrt(Math.max(0, 4 - R / 0.3));

  res.c[0] = interval(t * alpha, p0, p1);
  res.c[1] = interval(s * alpha, p3, p2);
  res.alpha = alpha;
  res.t = t;
  res.s = s;

  p1 = { ...res.c[0] };
  p2 = { ...res.c[1] };

  res.pen = 0;

  for (k = mod(i + 1, m); k !== j; k = k1) {
    k1 = mod(k + 1, m);
    const tTan = tangent(p0, p1, p2, p3, curve.vertex[k], curve.vertex[k1]);
    if (tTan < -0.5) return 1;
    const pt = bezier(tTan, p0, p1, p2, p3);
    const dSeg = ddist(curve.vertex[k], curve.vertex[k1]);
    if (dSeg === 0.0) return 1;
    const d1 = dpara(curve.vertex[k], curve.vertex[k1], pt) / dSeg;
    if (Math.abs(d1) > optTolerance) return 1;
    if (iprod(curve.vertex[k], curve.vertex[k1], pt) < 0 || iprod(curve.vertex[k1], curve.vertex[k], pt) < 0) return 1;
    res.pen += d1 * d1;
  }

  for (k = i; k !== j; k = k1) {
    k1 = mod(k + 1, m);
    const tTan = tangent(p0, p1, p2, p3, curve.c[k * 3 + 2], curve.c[k1 * 3 + 2]);
    if (tTan < -0.5) return 1;
    const pt = bezier(tTan, p0, p1, p2, p3);
    const dSeg = ddist(curve.c[k * 3 + 2], curve.c[k1 * 3 + 2]);
    if (dSeg === 0.0) return 1;
    let d1 = dpara(curve.c[k * 3 + 2], curve.c[k1 * 3 + 2], pt) / dSeg;
    let d2 = dpara(curve.c[k * 3 + 2], curve.c[k1 * 3 + 2], curve.vertex[k1]) / dSeg;
    d2 *= 0.75 * curve.alpha[k1];
    if (d2 < 0) { d1 = -d1; d2 = -d2; }
    if (d1 < d2 - optTolerance) return 1;
    if (d1 < d2) res.pen += (d1 - d2) * (d1 - d2);
  }

  return 0;
}

function optiCurve(path, optTolerance = 0.2) {
  const curve = path.curve;
  const m = curve.n;
  const vert = curve.vertex;
  const pt = new Int32Array(m + 1);
  const pen = new Float64Array(m + 1);
  const len = new Int32Array(m + 1);
  const opt = new Array(m + 1);
  const convc = new Int32Array(m);
  const areac = new Float64Array(m + 1);

  for (let i = 0; i < m; i++) {
    if (curve.tag[i] === 'CURVE') {
      convc[i] = sign(dpara(vert[mod(i - 1, m)], vert[i], vert[mod(i + 1, m)]));
    } else {
      convc[i] = 0;
    }
  }

  let area = 0.0;
  areac[0] = 0.0;
  const p0 = curve.vertex[0];
  for (let i = 0; i < m; i++) {
    const i1 = mod(i + 1, m);
    if (curve.tag[i1] === 'CURVE') {
      const alpha = curve.alpha[i1];
      area += (0.3 * alpha * (4 - alpha) * dpara(curve.c[i * 3 + 2], curve.vertex[i1], curve.c[i1 * 3 + 2])) / 2;
      area += dpara(p0, curve.c[i * 3 + 2], curve.c[i1 * 3 + 2]) / 2;
    }
    areac[i + 1] = area;
  }

  pt[0] = -1;
  pen[0] = 0;
  len[0] = 0;

  for (let j = 1; j <= m; j++) {
    pt[j] = j - 1;
    pen[j] = pen[j - 1];
    len[j] = len[j - 1] + 1;

    for (let i = j - 2; i >= 0; i--) {
      const o = { pen: 0, c: [{ x: 0, y: 0 }, { x: 0, y: 0 }], t: 0, s: 0, alpha: 0 };
      const r = optiPenalty(path, i, mod(j, m), o, optTolerance, convc, areac);
      if (r) break;
      if (len[j] > len[i] + 1 || (len[j] === len[i] + 1 && pen[j] > pen[i] + o.pen)) {
        pt[j] = i;
        pen[j] = pen[i] + o.pen;
        len[j] = len[i] + 1;
        opt[j] = o;
      }
    }
  }

  const om = len[m];
  const ocurve = {
    n: om,
    tag: new Array(om),
    c: new Array(om * 3),
    alphaCurve: true,
  };

  const s = new Float64Array(om);
  const t = new Float64Array(om);
  let j = m;

  for (let i = om - 1; i >= 0; i--) {
    if (pt[j] === j - 1) {
      const jm = mod(j, m);
      ocurve.tag[i] = curve.tag[jm];
      ocurve.c[i * 3 + 0] = curve.c[jm * 3 + 0];
      ocurve.c[i * 3 + 1] = curve.c[jm * 3 + 1];
      ocurve.c[i * 3 + 2] = curve.c[jm * 3 + 2];
      t[i] = 1.0;
      s[i] = 1.0;
    } else {
      ocurve.tag[i] = 'CURVE';
      ocurve.c[i * 3 + 0] = opt[j].c[0];
      ocurve.c[i * 3 + 1] = opt[j].c[1];
      ocurve.c[i * 3 + 2] = curve.c[mod(j, m) * 3 + 2];
      t[i] = opt[j].t;
      s[i] = opt[j].s;
    }
    j = pt[j];
  }

  path.curve = ocurve;
}

// ============================================================================
// PUBLIC POTRACE ENTRYPOINT: BINARY GRID -> SCALED SVG PATHS & DXF POLYLINES
// ============================================================================

export function traceBitmapPotrace(binaryGrid, width, height, {
  scaleX = 1,
  scaleY = 1,
  turdSize = 4,
  turnPolicy = 'minority',
  alphaMax = 1.0,
  optCurve = true,
  optTolerance = 0.2,
} = {}) {
  const pathList = bmToPathlist(binaryGrid, width, height, { turdSize, turnPolicy });

  const results = [];

  for (let pIdx = 0; pIdx < pathList.length; pIdx++) {
    const path = pathList[pIdx];
    calcSums(path);
    calcLon(path);
    bestPolygon(path);
    adjustVertices(path);
    if (path.sign === '-') reverseCurve(path);
    smoothCurve(path, alphaMax);
    if (optCurve) optiCurve(path, optTolerance);

    const curve = path.curve;
    const n = curve.n;
    if (n < 1) continue;

    // Build SVG subpath string (mm coordinates) + sampled DXF polyline + cut length
    const sx = (v) => (v * scaleX).toFixed(3);
    const sy = (v) => (v * scaleY).toFixed(3);

    const start = curve.c[(n - 1) * 3 + 2];
    let d = `M ${sx(start.x)} ${sy(start.y)}`;
    const dxfPoints = [[start.x * scaleX, start.y * scaleY]];
    let prevPt = { x: start.x * scaleX, y: start.y * scaleY };
    let lengthMm = 0;
    let nodeCount = 0;

    for (let i = 0; i < n; i++) {
      if (curve.tag[i] === 'CURVE') {
        const c1 = curve.c[i * 3 + 0];
        const c2 = curve.c[i * 3 + 1];
        const p3 = curve.c[i * 3 + 2];
        d += ` C ${sx(c1.x)} ${sy(c1.y)}, ${sx(c2.x)} ${sy(c2.y)}, ${sx(p3.x)} ${sy(p3.y)}`;
        nodeCount++;

        // Adaptive discretization for DXF R12 smoothness
        const p0s = prevPt;
        const c1s = { x: c1.x * scaleX, y: c1.y * scaleY };
        const c2s = { x: c2.x * scaleX, y: c2.y * scaleY };
        const p3s = { x: p3.x * scaleX, y: p3.y * scaleY };
        const chord = ddist(p0s, p3s);
        const steps = Math.max(4, Math.min(20, Math.ceil(chord / 0.8)));

        for (let st = 1; st <= steps; st++) {
          const bp = bezier(st / steps, p0s, c1s, c2s, p3s);
          lengthMm += ddist(prevPt, bp);
          dxfPoints.push([bp.x, bp.y]);
          prevPt = bp;
        }
      } else {
        // CORNER: straight segments p1 -> p2
        const p1 = curve.c[i * 3 + 1];
        const p2 = curve.c[i * 3 + 2];
        d += ` L ${sx(p1.x)} ${sy(p1.y)} L ${sx(p2.x)} ${sy(p2.y)}`;
        nodeCount += 2;

        const p1s = { x: p1.x * scaleX, y: p1.y * scaleY };
        const p2s = { x: p2.x * scaleX, y: p2.y * scaleY };
        lengthMm += ddist(prevPt, p1s) + ddist(p1s, p2s);
        dxfPoints.push([p1s.x, p1s.y], [p2s.x, p2s.y]);
        prevPt = p2s;
      }
    }

    d += ' Z';

    results.push({
      id: `potrace_${pIdx + 1}`,
      isHole: path.sign === '-',
      areaPx: path.area,
      areaMm2: Number((path.area * scaleX * scaleY).toFixed(2)),
      lengthMm: Number(lengthMm.toFixed(2)),
      nodeCount,
      svgPathD: d,
      dxfPoints,
      startPtMm: [start.x * scaleX, start.y * scaleY],
    });
  }

  // Sort CAM-safe: inner holes FIRST, then outer boundaries (smaller first)
  results.sort((a, b) => {
    if (a.isHole !== b.isHole) return a.isHole ? -1 : 1;
    return a.areaMm2 - b.areaMm2;
  });

  return results;
}
