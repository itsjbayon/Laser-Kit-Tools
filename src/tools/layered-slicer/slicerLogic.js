/**
 * Layered Slicer (STL / OBJ) — 3D Mesh-to-Laser-Slices CAD/CAM Engine
 *
 * Capabilities:
 * - Parses Binary STL, ASCII STL, and Wavefront OBJ meshes 100% client-side
 * - 4 built-in procedural 3D triangle-mesh presets (Sculptural Vase, Faceted Sphere, Torus, Mountain Peak)
 * - Exact triangle-plane intersection slicer along Z, Y, or X axis at real `thicknessMm` intervals
 * - Segment stitching into closed 2D contours + inner hole classification (even-odd)
 * - Automatic alignment dowel pin holes verified with point-in-polygon check
 * - Engraved layer numbers (L01, L02...) + tight 2D sheet nesting
 * - 1:1 mm SVG (Blue Cut / Red Engrave) & AutoCAD R12 DXF export
 */

import { DxfDocument } from '../../utils/dxfExporter.js';
import { buildLaserSvgDocument } from '../../utils/svgExporter.js';

export const SAMPLE_3D_MODELS = [
  { id: 'vase',     name: 'Jarrón Escultórico', nameEn: 'Sculptural Vase',   desc: 'Vasija orgánica con cintura estrecha y boca ancha.', descEn: 'Organic vessel with narrow waist and wide rim.' },
  { id: 'sphere',   name: 'Esfera Facetada',    nameEn: 'Faceted Sphere',    desc: 'Esfera geométrica ideal para lámpara o esfera en madera.', descEn: 'Geometric sphere ideal for a wooden lamp or orb.' },
  { id: 'torus',    name: 'Toroide / Escultura',nameEn: 'Torus / Sculpture', desc: 'Anillo 3D hueco que demuestra cortes interiores.', descEn: 'Hollow 3D ring showcasing inner cutouts.' },
  { id: 'mountain', name: 'Cumbre Topográfica', nameEn: 'Topographic Peak',  desc: 'Relieve alpino en curvas de nivel reales.', descEn: 'Alpine terrain built from real contour layers.' },
];

// ============================================================================
// 1. PROCEDURAL 3D SAMPLE TRIANGLE MESHES (Array of [v0, v1, v2], each [x,y,z])
// ============================================================================

export function buildSampleMesh(modelId = 'vase') {
  const triangles = [];

  if (modelId === 'vase') {
    // Surface of revolution: closed solid vase with flat bottom & top
    const segsU = 32;
    const segsV = 24;
    const H = 120;
    const profileR = (t) => {
      // t in [0..1] bottom to top
      return 24 + 22 * Math.sin(t * Math.PI * 1.15) + 10 * Math.sin(t * Math.PI * 2.4 - 0.5);
    };

    const ring = (vIdx) => {
      const t = vIdx / segsV;
      const z = t * H;
      const r = Math.max(8, profileR(t));
      const pts = [];
      for (let u = 0; u < segsU; u++) {
        const a = (u / segsU) * Math.PI * 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r, z]);
      }
      return pts;
    };

    const rings = [];
    for (let v = 0; v <= segsV; v++) rings.push(ring(v));

    for (let v = 0; v < segsV; v++) {
      for (let u = 0; u < segsU; u++) {
        const uNext = (u + 1) % segsU;
        const p00 = rings[v][u];
        const p10 = rings[v][uNext];
        const p01 = rings[v + 1][u];
        const p11 = rings[v + 1][uNext];
        triangles.push([p00, p10, p11], [p00, p11, p01]);
      }
    }
    // Cap bottom & top
    const botC = [0, 0, 0];
    const topC = [0, 0, H];
    for (let u = 0; u < segsU; u++) {
      const uNext = (u + 1) % segsU;
      triangles.push([botC, rings[0][uNext], rings[0][u]]);
      triangles.push([topC, rings[segsV][u], rings[segsV][uNext]]);
    }
  } else if (modelId === 'sphere') {
    const segsU = 28;
    const segsV = 18;
    const R = 55;
    const rings = [];
    for (let v = 0; v <= segsV; v++) {
      const phi = (v / segsV) * Math.PI;
      const z = -Math.cos(phi) * R;
      const r = Math.sin(phi) * R;
      const arr = [];
      for (let u = 0; u < segsU; u++) {
        const theta = (u / segsU) * Math.PI * 2;
        arr.push([Math.cos(theta) * r, Math.sin(theta) * r, z]);
      }
      rings.push(arr);
    }
    for (let v = 0; v < segsV; v++) {
      for (let u = 0; u < segsU; u++) {
        const uNext = (u + 1) % segsU;
        const p00 = rings[v][u];
        const p10 = rings[v][uNext];
        const p01 = rings[v + 1][u];
        const p11 = rings[v + 1][uNext];
        if (v > 0) triangles.push([p00, p10, p11]);
        if (v < segsV - 1) triangles.push([p00, p11, p01]);
      }
    }
  } else if (modelId === 'torus') {
    const segsU = 36;
    const segsV = 20;
    const R = 48;
    const r = 18;
    const grid = [];
    for (let u = 0; u < segsU; u++) {
      const theta = (u / segsU) * Math.PI * 2;
      const row = [];
      for (let v = 0; v < segsV; v++) {
        const phi = (v / segsV) * Math.PI * 2;
        const x = (R + r * Math.cos(phi)) * Math.cos(theta);
        const y = (R + r * Math.cos(phi)) * Math.sin(theta);
        const z = r * Math.sin(phi);
        row.push([x, y, z]);
      }
      grid.push(row);
    }
    for (let u = 0; u < segsU; u++) {
      const uNext = (u + 1) % segsU;
      for (let v = 0; v < segsV; v++) {
        const vNext = (v + 1) % segsV;
        const p00 = grid[u][v];
        const p10 = grid[uNext][v];
        const p01 = grid[u][vNext];
        const p11 = grid[uNext][vNext];
        triangles.push([p00, p10, p11], [p00, p11, p01]);
      }
    }
  } else {
    // 'mountain' — Closed topographic peak block
    const N = 26;
    const size = 120;
    const zGrid = [];
    for (let j = 0; j <= N; j++) {
      const row = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N - 0.5;
        const v = j / N - 0.5;
        const x = u * size;
        const y = v * size;
        const r1 = Math.hypot(u - 0.08, v + 0.05);
        const r2 = Math.hypot(u + 0.22, v - 0.14);
        const h =
          6 +
          58 * Math.exp(-r1 * r1 * 12) +
          34 * Math.exp(-r2 * r2 * 18) +
          6 * Math.sin(u * 14) * Math.cos(v * 14) * Math.exp(-(u * u + v * v) * 4);
        row.push([x, y, h]);
      }
      zGrid.push(row);
    }

    // Top surface
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const p00 = zGrid[j][i];
        const p10 = zGrid[j][i + 1];
        const p01 = zGrid[j + 1][i];
        const p11 = zGrid[j + 1][i + 1];
        triangles.push([p00, p10, p11], [p00, p11, p01]);
      }
    }
    // 4 Side skirts down to z = 0
    for (let i = 0; i < N; i++) {
      const b0 = [zGrid[0][i][0], zGrid[0][i][1], 0];
      const b1 = [zGrid[0][i + 1][0], zGrid[0][i + 1][1], 0];
      triangles.push([b0, b1, zGrid[0][i + 1]], [b0, zGrid[0][i + 1], zGrid[0][i]]);

      const t0 = [zGrid[N][i][0], zGrid[N][i][1], 0];
      const t1 = [zGrid[N][i + 1][0], zGrid[N][i + 1][1], 0];
      triangles.push([t1, t0, zGrid[N][i]], [t1, zGrid[N][i], zGrid[N][i + 1]]);
    }
    for (let j = 0; j < N; j++) {
      const l0 = [zGrid[j][0][0], zGrid[j][0][1], 0];
      const l1 = [zGrid[j + 1][0][0], zGrid[j + 1][0][1], 0];
      triangles.push([l1, l0, zGrid[j][0]], [l1, zGrid[j][0], zGrid[j + 1][0]]);

      const r0 = [zGrid[j][N][0], zGrid[j][N][1], 0];
      const r1 = [zGrid[j + 1][N][0], zGrid[j + 1][N][1], 0];
      triangles.push([r0, r1, zGrid[j + 1][N]], [r0, zGrid[j + 1][N], zGrid[j][N]]);
    }
    // Bottom base
    const half = size / 2;
    triangles.push(
      [[-half, -half, 0], [half, half, 0], [half, -half, 0]],
      [[-half, -half, 0], [-half, half, 0], [half, half, 0]]
    );
  }

  return normalizeMesh(triangles);
}

// ============================================================================
// 2. BINARY/ASCII STL & WAVEFRONT OBJ PARSERS
// ============================================================================

export function parseMeshFile(arrayBuffer, filename = '') {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.obj')) {
    const text = new TextDecoder().decode(arrayBuffer);
    return normalizeMesh(parseObjText(text));
  }
  return normalizeMesh(parseStlBuffer(arrayBuffer));
}

function parseObjText(text) {
  const verts = [];
  const triangles = [];
  const lines = text.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      if (parts.length >= 4) {
        verts.push([parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]);
      }
    } else if (line.startsWith('f ')) {
      const parts = line.split(/\s+/).slice(1);
      const idxs = parts.map((p) => {
        const idx = parseInt(p.split('/')[0], 10);
        return idx < 0 ? verts.length + idx : idx - 1;
      });
      // Fan-triangulate polygons
      for (let i = 1; i < idxs.length - 1; i++) {
        const a = verts[idxs[0]];
        const b = verts[idxs[i]];
        const c = verts[idxs[i + 1]];
        if (a && b && c) triangles.push([a, b, c]);
      }
    }
  }
  return triangles;
}

function parseStlBuffer(buffer) {
  const view = new DataView(buffer);
  const byteLen = buffer.byteLength;

  // Detect binary STL vs ASCII STL
  let isBinary = false;
  if (byteLen >= 84) {
    const triCount = view.getUint32(80, true);
    if (84 + triCount * 50 === byteLen) {
      isBinary = true;
    }
  }

  const triangles = [];
  if (isBinary) {
    const triCount = view.getUint32(80, true);
    let offset = 84;
    for (let i = 0; i < triCount; i++) {
      // Skip 12-byte normal
      offset += 12;
      const v0 = [view.getFloat32(offset, true), view.getFloat32(offset + 4, true), view.getFloat32(offset + 8, true)];
      const v1 = [view.getFloat32(offset + 12, true), view.getFloat32(offset + 16, true), view.getFloat32(offset + 20, true)];
      const v2 = [view.getFloat32(offset + 24, true), view.getFloat32(offset + 28, true), view.getFloat32(offset + 32, true)];
      offset += 38; // 36 bytes vertices + 2 bytes attribute
      triangles.push([v0, v1, v2]);
    }
  } else {
    const text = new TextDecoder().decode(buffer);
    const regex = /vertex\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)/g;
    let m;
    let cur = [];
    while ((m = regex.exec(text)) !== null) {
      cur.push([parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])]);
      if (cur.length === 3) {
        triangles.push(cur);
        cur = [];
      }
    }
  }

  return triangles;
}

function normalizeMesh(triangles) {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (const tri of triangles) {
    for (const [x, y, z] of tri) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }

  if (!isFinite(minX)) {
    return { triangles: [], size: [0, 0, 0] };
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;

  const centered = triangles.map((tri) =>
    tri.map(([x, y, z]) => [x - cx, y - cy, z - cz])
  );

  return {
    triangles: centered,
    size: [maxX - minX, maxY - minY, maxZ - minZ],
    triangleCount: centered.length,
  };
}

// ============================================================================
// 3. EXACT TRIANGLE-PLANE INTERSECTION SLICER & LOOP STITCHING
// ============================================================================

function pointInPolygon(pt, poly) {
  const [px, py] = pt;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function signedArea2D(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    a += p1[0] * p2[1] - p2[0] * p1[1];
  }
  return a / 2;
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

function makeCirclePoly(cx, cy, r, steps = 20) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/**
 * Slices a triangle mesh at plane z = sliceZ, returning closed 2D contours [[x, y], ...]
 */
function sliceMeshAtZ(triangles, sliceZ) {
  const segments = [];

  for (let i = 0; i < triangles.length; i++) {
    const [a, b, c] = triangles[i];
    const za = a[2] - sliceZ;
    const zb = b[2] - sliceZ;
    const zc = c[2] - sliceZ;

    // Slight epsilon perturbation so vertices exactly on the plane resolve cleanly
    const ea = Math.abs(za) < 1e-5 ? 1e-5 : za;
    const eb = Math.abs(zb) < 1e-5 ? 1e-5 : zb;
    const ec = Math.abs(zc) < 1e-5 ? 1e-5 : zc;

    const hits = [];
    const checkEdge = (p1, z1, p2, z2) => {
      if ((z1 < 0 && z2 > 0) || (z1 > 0 && z2 < 0)) {
        const t = -z1 / (z2 - z1);
        hits.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])]);
      }
    };

    checkEdge(a, ea, b, eb);
    checkEdge(b, eb, c, ec);
    checkEdge(c, ec, a, ea);

    if (hits.length === 2) {
      if (Math.hypot(hits[1][0] - hits[0][0], hits[1][1] - hits[0][1]) > 0.02) {
        segments.push(hits);
      }
    }
  }

  if (segments.length < 3) return [];

  // Stitch unordered segments into closed loops using quantized spatial endpoint matching
  const used = new Uint8Array(segments.length);
  const loops = [];
  const tol = 0.25;

  for (let s = 0; s < segments.length; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const loop = [segments[s][0], segments[s][1]];

    let extended = true;
    let guard = segments.length + 10;
    while (extended && guard-- > 0) {
      extended = false;
      const tail = loop[loop.length - 1];
      const head = loop[0];

      if (loop.length >= 4 && Math.hypot(tail[0] - head[0], tail[1] - head[1]) < tol) {
        loop.pop();
        break;
      }

      let bestIdx = -1;
      let bestDist = tol;
      let flip = false;

      for (let k = 0; k < segments.length; k++) {
        if (used[k]) continue;
        const d0 = Math.hypot(segments[k][0][0] - tail[0], segments[k][0][1] - tail[1]);
        if (d0 < bestDist) { bestDist = d0; bestIdx = k; flip = false; }
        const d1 = Math.hypot(segments[k][1][0] - tail[0], segments[k][1][1] - tail[1]);
        if (d1 < bestDist) { bestDist = d1; bestIdx = k; flip = true; }
      }

      if (bestIdx !== -1) {
        used[bestIdx] = 1;
        loop.push(flip ? segments[bestIdx][0] : segments[bestIdx][1]);
        extended = true;
      }
    }

    if (loop.length >= 3 && Math.abs(signedArea2D(loop)) > 2.5) {
      loops.push(loop);
    }
  }

  return loops;
}

/**
 * Main Layered Slicer Pipeline
 */
export function runLayeredSlicer({
  mesh,
  targetSizeMm = 110,
  thicknessMm = 3.0,
  sliceAxis = 'Z', // 'Z' | 'Y' | 'X'
  includeDowels = true,
  dowelDiameterMm = 3.0,
  partSpacing = 5,
}) {
  if (!mesh || !mesh.triangles || mesh.triangles.length === 0) return null;

  const maxDim = Math.max(mesh.size[0], mesh.size[1], mesh.size[2], 1);
  const scale = targetSizeMm / maxDim;
  const t = Math.max(1.0, Math.min(12.0, Number(thicknessMm) || 3.0));

  // Rotate triangles so requested sliceAxis becomes Z!
  const orientedTris = mesh.triangles.map((tri) =>
    tri.map(([x, y, z]) => {
      const sx = x * scale;
      const sy = y * scale;
      const sz = z * scale;
      if (sliceAxis === 'X') return [sy, sz, sx];
      if (sliceAxis === 'Y') return [sx, sz, sy];
      return [sx, sy, sz];
    })
  );

  // Measure oriented Z bounds
  let minZ = Infinity, maxZ = -Infinity;
  for (const tri of orientedTris) {
    for (const p of tri) {
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    }
  }

  const totalHeightMm = Math.max(t, maxZ - minZ);
  const numSlices = Math.max(2, Math.min(90, Math.floor(totalHeightMm / t)));

  // Candidate dowel pin axes (2 symmetric points near center)
  const dowelOffset = Math.min(targetSizeMm * 0.16, 18);
  const dowelCenters = includeDowels
    ? [[-dowelOffset, 0], [dowelOffset, 0]]
    : [];
  const dowelR = Math.max(1.0, dowelDiameterMm / 2);

  const slices = [];
  for (let k = 0; k < numSlices; k++) {
    const zCoord = minZ + (k + 0.5) * t;
    const rawLoops = sliceMeshAtZ(orientedTris, zCoord);
    if (rawLoops.length === 0) continue;

    // Classify outer vs hole via containment depth
    const classified = rawLoops.map((poly, idx) => {
      let depth = 0;
      for (let j = 0; j < rawLoops.length; j++) {
        if (j !== idx && pointInPolygon(poly[0], rawLoops[j])) depth++;
      }
      return { poly, isHole: depth % 2 === 1, area: Math.abs(signedArea2D(poly)) };
    });

    const outers = classified.filter((c) => !c.isHole).sort((a, b) => b.area - a.area);
    const holes = classified.filter((c) => c.isHole).map((c) => c.poly);

    // Add alignment dowel holes ONLY if the dowel center lies safely inside the slice material
    const sliceDowels = [];
    for (const dc of dowelCenters) {
      const inOuter = outers.some((o) => pointInPolygon(dc, o.poly));
      const inHole = holes.some((h) => pointInPolygon(dc, h));
      if (inOuter && !inHole) {
        sliceDowels.push(makeCirclePoly(dc[0], dc[1], dowelR, 18));
      }
    }

    // Measure slice bounding box
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const o of outers) {
      for (const [x, y] of o.poly) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (!isFinite(minX)) continue;

    slices.push({
      id: `slice-${slices.length + 1}`,
      index: slices.length,
      name: `L${String(slices.length + 1).padStart(2, '0')}`,
      zMm: zCoord - minZ,
      outers: outers.map((o) => o.poly),
      holes: [...holes, ...sliceDowels],
      minX, maxX, minY, maxY,
      w: maxX - minX,
      h: maxY - minY,
    });
  }

  // Pack all slices onto 2D Cutting Sheet
  const margin = 6;
  const approxCols = Math.max(2, Math.ceil(Math.sqrt(slices.length * 1.3)));
  const maxSliceW = Math.max(...slices.map((s) => s.w), 40);
  const maxRowW = Math.max(420, approxCols * (maxSliceW + partSpacing));

  let curX = margin;
  let curY = margin;
  let rowH = 0;
  let maxSheetW = 0;
  let totalCutMm = 0;

  const placedSlices = slices.map((sl) => {
    if (curX + sl.w > maxRowW && curX > margin) {
      curX = margin;
      curY += rowH + partSpacing;
      rowH = 0;
    }

    const ox = curX - sl.minX;
    const oy = curY;
    const toSvg = ([x, y]) => [ox + x, oy + (sl.maxY - y)];

    const svgOuters = sl.outers.map((p) => p.map(toSvg));
    const svgHoles = sl.holes.map((h) => h.map(toSvg));

    for (const p of svgOuters) totalCutMm += polyLen(p);
    for (const h of svgHoles) totalCutMm += polyLen(h);

    const placed = {
      ...sl,
      svgOuters,
      svgHoles,
      labelX: curX + sl.w / 2,
      labelY: curY + sl.h / 2,
    };

    curX += sl.w + partSpacing;
    if (curX > maxSheetW) maxSheetW = curX;
    if (sl.h > rowH) rowH = sl.h;
    return placed;
  });

  const sheetWidthMm = Math.ceil(Math.max(maxSheetW + margin, 60));
  const sheetHeightMm = Math.ceil(Math.max(curY + rowH + margin, 60));

  return {
    orientedTris,
    minZ,
    totalHeightMm,
    thicknessMm: t,
    slices,
    placedSlices,
    sheetWidthMm,
    sheetHeightMm,
    stats: {
      sliceCount: slices.length,
      triangleCount: orientedTris.length,
      totalCutM: Number((totalCutMm / 1000).toFixed(2)),
      sheetW: sheetWidthMm,
      sheetH: sheetHeightMm,
    },
  };
}

export function exportSlicerSvg(data, { includeLabels = true, lang = 'es' } = {}) {
  let xml = '';

  // Inner holes & dowels FIRST (Blue CUT)
  xml += `  <g id="slicer-holes" class="cut">\n`;
  for (const sl of data.placedSlices) {
    for (const hole of sl.svgHoles) {
      if (hole.length >= 3) {
        xml += `    <polygon points="${hole.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}" />\n`;
      }
    }
  }
  xml += `  </g>\n`;

  // Outer slice perimeters LAST (Blue CUT)
  xml += `  <g id="slicer-outers" class="cut">\n`;
  for (const sl of data.placedSlices) {
    for (const outer of sl.svgOuters) {
      if (outer.length >= 3) {
        xml += `    <polygon points="${outer.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}" />\n`;
      }
    }
  }
  xml += `  </g>\n`;

  // Engraved layer sequence labels (Red ENGRAVE)
  if (includeLabels) {
    xml += `  <g id="slicer-labels" class="engrave" font-family="monospace" font-size="3.2" text-anchor="middle" dominant-baseline="central">\n`;
    for (const sl of data.placedSlices) {
      xml += `    <text x="${sl.labelX.toFixed(2)}" y="${sl.labelY.toFixed(2)}">${sl.name}</text>\n`;
    }
    xml += `  </g>\n`;
  }

  return buildLaserSvgDocument({
    widthMm: data.sheetWidthMm,
    heightMm: data.sheetHeightMm,
    contentXml: xml,
    title: lang === 'en'
      ? `Laser Kit Layered Slicer (${data.stats.sliceCount} layers)`
      : `Laser Kit Layered Slicer (${data.stats.sliceCount} capas)`,
    description: '3D STL/OBJ sliced into laser-cut wood layers (Blue=Cut, Red=Engrave)',
  });
}

export function exportSlicerDxf(data) {
  const dxf = new DxfDocument(data.sheetHeightMm);
  for (const sl of data.placedSlices) {
    for (const hole of sl.svgHoles) {
      if (hole.length >= 3) dxf.addPolyline(hole, true, 'CUT');
    }
    for (const outer of sl.svgOuters) {
      if (outer.length >= 3) dxf.addPolyline(outer, true, 'CUT');
    }
  }
  return dxf.buildDxf();
}
