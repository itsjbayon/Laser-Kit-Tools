/**
 * Image to Heightmap — CNC Relief & 3D Laser Depth Engine (Extra: For CNC)
 *
 * 100% Client-Side & Offline:
 * - 4 Sculpted Depth/Relief Modes:
 *     1. 'sculpted'  : Multi-scale 3D dome inflation + auto background flattening + micro-detail relief
 *     2. 'sfs'       : Soft organic shading-to-relief smoothing (ideal for landscapes & art)
 *     3. 'medallion' : Parabolic pillow emboss for silhouettes & logos (CNC coin/medallion style)
 *     4. 'luminance' : Direct linear brightness heightmap (for pre-made depth maps / LightBurn)
 * - Floating-point Gaussian smoothing (eliminates CNC router chatter)
 * - Edge vignette / rectangular or oval medallion framing
 * - TRUE 16-bit Grayscale PNG encoder (65,536 height levels, Big-Endian PNG ColorType 0 BitDepth 16)
 * - Watertight Binary STL 3D mesh generator (top relief + 4 sealed walls + flat bottom base in exact mm)
 */

export const HEIGHTMAP_MODES = [
  {
    id: 'sculpted',
    name: 'Relieve Esculpido',
    nameEn: 'Sculpted Relief',
    desc: 'Aplana el fondo, infla el volumen 3D del sujeto y superpone detalles finos. Ideal para retratos y arte.',
    descEn: 'Flattens the background, inflates 3D subject volume, and layers fine details. Ideal for portraits and artwork.',
  },
  {
    id: 'medallion',
    name: 'Medallón / Silueta',
    nameEn: 'Medallion / Silhouette',
    desc: 'Inflado parabólico suave de siluetas y logos. Perfecto para monedas, placas y relieves CNC.',
    descEn: 'Smooth parabolic dome inflation for silhouettes and logos. Perfect for coins, plaques, and CNC reliefs.',
  },
  {
    id: 'sfs',
    name: 'Relieve Orgánico',
    nameEn: 'Organic Relief',
    desc: 'Transiciones suaves multi-escala sin cortes bruscos. Ideal para paisajes, arquitectura e ilustraciones.',
    descEn: 'Smooth multi-scale transitions without harsh steps. Ideal for landscapes, architecture, and illustrations.',
  },
  {
    id: 'luminance',
    name: 'Luminancia Directa',
    nameEn: 'Direct Luminance',
    desc: 'Altura directa por brillo (blanco = alto) con suavizado CNC. Ideal si ya tienes un mapa de profundidad.',
    descEn: 'Direct height from brightness (white = high) with CNC smoothing. Ideal when you already have a depth map.',
  },
];

export const RELIEF_MATERIALS = [
  { id: 'maple',  name: 'Madera Arce',   nameEn: 'Maple Wood',     color: '#d9b98c', roughness: 0.72, metalness: 0.04 },
  { id: 'walnut', name: 'Nogal Tallado', nameEn: 'Carved Walnut',  color: '#6b4326', roughness: 0.68, metalness: 0.05 },
  { id: 'clay',   name: 'Arcilla CAD',   nameEn: 'CAD Clay',       color: '#c9a68b', roughness: 0.85, metalness: 0.02 },
  { id: 'brass',  name: 'Latón / Oro',   nameEn: 'Brass / Gold',   color: '#d4a64a', roughness: 0.30, metalness: 0.78 },
  { id: 'slate',  name: 'Pizarra',       nameEn: 'Slate',          color: '#475569', roughness: 0.75, metalness: 0.15 },
  { id: 'height', name: 'Mapa Altura',   nameEn: 'Height Heatmap', color: '#ffffff', roughness: 0.55, metalness: 0.0, isHeatmap: true },
];

// ============================================================================
// 1. FLOAT IMAGE PROCESSING & MULTI-SCALE RELIEF SCULPTING
// ============================================================================

/**
 * Fast separable floating-point box blur (3 passes = near-exact Gaussian with zero stair-stepping)
 */
function gaussianBlurFloat(src, w, h, radius, passes = 3) {
  const r = Math.round(radius);
  if (r < 1) return new Float32Array(src);
  let cur = new Float32Array(src);
  let tmp = new Float32Array(w * h);

  for (let p = 0; p < passes; p++) {
    // Horizontal
    for (let y = 0; y < h; y++) {
      const off = y * w;
      let sum = 0;
      let cnt = 0;
      for (let x = 0; x <= Math.min(r, w - 1); x++) { sum += cur[off + x]; cnt++; }
      for (let x = 0; x < w; x++) {
        tmp[off + x] = sum / cnt;
        const addX = x + r + 1;
        const remX = x - r;
        if (addX < w) { sum += cur[off + addX]; cnt++; }
        if (remX >= 0) { sum -= cur[off + remX]; cnt--; }
      }
    }
    // Vertical
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let y = 0; y <= Math.min(r, h - 1); y++) { sum += tmp[y * w + x]; cnt++; }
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
 * Estimates a foreground mask [0..1] by sampling border pixels & alpha channel
 */
function computeForegroundMask(rgba, w, h, flattenBackground) {
  const n = w * h;
  const fg = new Float32Array(n);
  if (!flattenBackground) {
    fg.fill(1.0);
    return fg;
  }

  // Sample average border RGB (top/left/right borders) to detect studio/white/solid backdrops
  let br = 0, bg = 0, bb = 0, bCount = 0;
  let hasAlpha = false;
  for (let x = 0; x < w; x += 2) {
    const i1 = x * 4;
    if (rgba[i1 + 3] < 240) hasAlpha = true;
    br += rgba[i1]; bg += rgba[i1 + 1]; bb += rgba[i1 + 2]; bCount++;
  }
  for (let y = 0; y < h; y += 2) {
    const iL = (y * w) * 4;
    const iR = (y * w + (w - 1)) * 4;
    if (rgba[iL + 3] < 240 || rgba[iR + 3] < 240) hasAlpha = true;
    br += rgba[iL] + rgba[iR];
    bg += rgba[iL + 1] + rgba[iR + 1];
    bb += rgba[iL + 2] + rgba[iR + 2];
    bCount += 2;
  }
  br /= Math.max(1, bCount);
  bg /= Math.max(1, bCount);
  bb /= Math.max(1, bCount);

  if (hasAlpha) {
    for (let i = 0; i < n; i++) {
      fg[i] = rgba[i * 4 + 3] / 255;
    }
    return fg;
  }

  // Color distance from border backdrop -> smooth foreground probability
  for (let i = 0; i < n; i++) {
    const dr = rgba[i * 4] - br;
    const dg = rgba[i * 4 + 1] - bg;
    const db = rgba[i * 4 + 2] - bb;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    // Smooth transition between dist=18 and dist=52
    const t = Math.max(0, Math.min(1, (dist - 16) / 38));
    fg[i] = t * t * (3 - 2 * t);
  }
  return fg;
}

/**
 * Generates normalized floating-point [0..1] 16-bit-ready heightmap from an Image element
 */
export function generateHeightmap({
  imageElement,
  resolution = 320,         // Longest edge pixels for heightmap & 3D mesh
  mode = 'sculpted',        // 'sculpted' | 'medallion' | 'sfs' | 'luminance'
  smoothing = 2.0,          // CNC anti-chatter smoothing (0..8)
  detailStrength = 0.45,    // Micro-detail sculpting strength (0..1)
  gamma = 1.0,              // Height curve gamma (0.4..2.4)
  invert = false,           // false: white=raised; true: black=raised
  flattenBackground = true, // Flattens detected backdrop to Z=0
  frameStyle = 'none',      // 'none' | 'fade' | 'oval' | 'rect-frame'
  widthMm = 120,
  reliefHeightMm = 10,
  baseThicknessMm = 3,
}) {
  if (!imageElement) return null;
  const tStart = performance.now();

  const natW = imageElement.naturalWidth || imageElement.width || 512;
  const natH = imageElement.naturalHeight || imageElement.height || 512;
  const aspect = natH / Math.max(1, natW);

  let w, h;
  if (natW >= natH) {
    w = Math.max(64, Math.min(640, Math.round(resolution)));
    h = Math.max(64, Math.round(w * aspect));
  } else {
    h = Math.max(64, Math.min(640, Math.round(resolution)));
    w = Math.max(64, Math.round(h / aspect));
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(imageElement, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  const n = w * h;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3] / 255;
    const rawL = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
    // Composite transparent areas to white (1.0)
    lum[i] = rawL * a + 1.0 * (1 - a);
  }

  const fgMask = computeForegroundMask(rgba, w, h, flattenBackground);
  const height = new Float32Array(n);

  if (mode === 'luminance') {
    for (let i = 0; i < n; i++) {
      height[i] = lum[i] * fgMask[i];
    }
  } else if (mode === 'medallion') {
    // Parabolic pillow emboss over silhouette + subtle inner tone
    const darkSilhouette = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      // Combine foreground presence & dark ink
      const ink = Math.max(0, 1 - lum[i]);
      darkSilhouette[i] = flattenBackground ? Math.max(fgMask[i] * 0.5, ink) : ink;
    }
    const rSmall = Math.max(2, Math.round(w * 0.015));
    const rMid = Math.max(4, Math.round(w * 0.045));
    const rBig = Math.max(8, Math.round(w * 0.10));
    const b1 = gaussianBlurFloat(darkSilhouette, w, h, rSmall, 2);
    const b2 = gaussianBlurFloat(darkSilhouette, w, h, rMid, 2);
    const b3 = gaussianBlurFloat(darkSilhouette, w, h, rBig, 2);

    for (let i = 0; i < n; i++) {
      const s = darkSilhouette[i];
      // Rounded dome profile confined cleanly to silhouette
      const dome = Math.pow(Math.max(0, 0.35 * b1[i] + 0.40 * b2[i] + 0.25 * b3[i]), 0.72);
      height[i] = dome * (0.25 + 0.75 * s);
    }
  } else if (mode === 'sfs') {
    // Multi-scale smooth organic relief
    const low = gaussianBlurFloat(lum, w, h, Math.max(4, Math.round(w * 0.055)), 2);
    const mid = gaussianBlurFloat(lum, w, h, Math.max(2, Math.round(w * 0.02)), 2);
    for (let i = 0; i < n; i++) {
      const micro = lum[i] - mid[i];
      const base = 0.55 * (1 - low[i]) + 0.45 * (1 - mid[i]);
      height[i] = Math.max(0, (base + micro * detailStrength * 0.9) * fgMask[i]);
    }
  } else {
    // 'sculpted' (Default CNC Relief):
    // 1. Smoothly inflate the foreground silhouette into a rounded 3D sculptural dome
    // 2. Preserve facial/surface luminance structure (bright highlights slightly raised, deep folds recessed)
    // 3. Add crisp local micro-detail (eyes, hair, cloth creases)
    const domeBroad = gaussianBlurFloat(fgMask, w, h, Math.max(6, Math.round(w * 0.095)), 2);
    const domeMed = gaussianBlurFloat(fgMask, w, h, Math.max(3, Math.round(w * 0.035)), 2);
    const lumBlur = gaussianBlurFloat(lum, w, h, Math.max(2, Math.round(w * 0.018)), 2);

    for (let i = 0; i < n; i++) {
      const m = fgMask[i];
      // Rounded 3D body/face volume
      const volume = Math.pow(Math.max(0, 0.60 * domeBroad[i] + 0.40 * domeMed[i]), 0.78);
      // Shading contribution: bright highlights on subject lift subtly, shadows recede gently
      const toneRelief = 0.35 + 0.65 * lumBlur[i];
      // High-frequency local detail (edges, hair, eyes, folds)
      const hiDetail = (lum[i] - lumBlur[i]) * detailStrength * 1.45;
      height[i] = Math.max(0, m * (volume * (0.62 + 0.38 * toneRelief) + hiDetail));
    }
  }

  // CNC Router-Chatter Floating-Point Smoothing
  const smoothed = smoothing > 0.1
    ? gaussianBlurFloat(height, w, h, Math.max(1, Math.round(smoothing * 1.25)), 2)
    : height;

  // Normalize full dynamic range [0..1] + apply Gamma + Invert
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < n; i++) {
    if (smoothed[i] < minV) minV = smoothed[i];
    if (smoothed[i] > maxV) maxV = smoothed[i];
  }
  const span = Math.max(1e-5, maxV - minV);

  const finalH = new Float32Array(n);
  const invGamma = 1 / Math.max(0.25, gamma);

  for (let y = 0; y < h; y++) {
    const ny = (y / (h - 1)) * 2 - 1; // -1..1
    for (let x = 0; x < w; x++) {
      const nx = (x / (w - 1)) * 2 - 1; // -1..1
      const i = y * w + x;
      let val = (smoothed[i] - minV) / span;
      val = Math.pow(Math.max(0, Math.min(1, val)), invGamma);
      if (invert) val = 1 - val;

      // Optional Edge / Medallion Frame shaping
      if (frameStyle === 'fade') {
        const ex = Math.min(x, w - 1 - x) / (w * 0.12);
        const ey = Math.min(y, h - 1 - y) / (h * 0.12);
        const f = Math.max(0, Math.min(1, Math.min(ex, ey)));
        val *= f * f * (3 - 2 * f);
      } else if (frameStyle === 'oval') {
        const r = Math.hypot(nx, ny);
        if (r > 0.94) {
          val = 0;
        } else if (r > 0.86) {
          // Raised medallion bevel rim!
          const rimT = 1 - Math.abs((r - 0.90) / 0.04);
          val = Math.max(val * 0.3, 0.85 * Math.max(0, rimT));
        } else if (r > 0.78) {
          const fadeT = (0.86 - r) / 0.08;
          val *= fadeT * fadeT * (3 - 2 * fadeT);
        }
      } else if (frameStyle === 'rect-frame') {
        const bx = Math.min(x, w - 1 - x) / (w * 0.06);
        const by = Math.min(y, h - 1 - y) / (h * 0.06);
        const edgeDist = Math.min(bx, by);
        if (edgeDist < 0.45) {
          val = 0.82; // Raised CNC border frame
        } else if (edgeDist < 1.0) {
          const t = (edgeDist - 0.45) / 0.55;
          val = 0.82 * (1 - t) + val * t;
        }
      }

      finalH[i] = Math.max(0, Math.min(1, val));
    }
  }

  const heightMm = Number((widthMm * aspect).toFixed(1));
  const buildTimeSec = Math.max(0.02, (performance.now() - tStart) / 1000);

  return {
    w,
    h,
    heightData: finalH, // Float32Array [0..1], 65536-level precision ready
    widthMm,
    heightMm,
    reliefHeightMm,
    baseThicknessMm,
    totalThicknessMm: Number((reliefHeightMm + baseThicknessMm).toFixed(1)),
    buildTimeSec,
  };
}

/**
 * Renders 2D grayscale or false-color heatmap preview onto an HTMLCanvasElement
 */
export function renderHeightmap2DCanvas(canvas, result, falseColor = false) {
  if (!canvas || !result) return;
  const { w, h, heightData } = result;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let i = 0; i < w * h; i++) {
    const v = heightData[i];
    const p = i * 4;
    if (falseColor) {
      // Viridis-inspired elevation colormap (deep navy -> teal -> emerald -> bright yellow)
      const r = Math.round(255 * Math.max(0, Math.min(1, 1.8 * v - 0.6)));
      const g = Math.round(255 * Math.sin(v * Math.PI * 0.92));
      const b = Math.round(255 * Math.max(0, Math.min(1, 0.75 - 0.9 * v + 0.35 * Math.sin(v * Math.PI))));
      d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
    } else {
      const g = Math.round(v * 255);
      d[p] = g; d[p + 1] = g; d[p + 2] = g; d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// ============================================================================
// 2. TRUE 16-BIT GRAYSCALE PNG ENCODER (65,536 LEVELS, ZERO DEPENDENCIES!)
// ============================================================================

const PNG_CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function pngCrc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = PNG_CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(typeStr, payload) {
  const len = payload.length;
  const buf = new Uint8Array(12 + len);
  const view = new DataView(buf.buffer);
  view.setUint32(0, len, false);
  for (let i = 0; i < 4; i++) buf[4 + i] = typeStr.charCodeAt(i);
  buf.set(payload, 8);
  const crc = pngCrc32(buf.subarray(4, 8 + len));
  view.setUint32(8 + len, crc, false);
  return buf;
}

async function zlibDeflate(rawBytes) {
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('deflate');
    const writer = cs.writable.getWriter();
    writer.write(rawBytes);
    writer.close();
    const out = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(out);
  }
  // Minimal uncompressed RFC 1950 zlib fallback (always valid PNG!)
  const blocks = [];
  let offset = 0;
  let s1 = 1, s2 = 0;
  for (let i = 0; i < rawBytes.length; i++) {
    s1 = (s1 + rawBytes[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  blocks.push(new Uint8Array([0x78, 0x01]));
  while (offset < rawBytes.length) {
    const chunkLen = Math.min(65535, rawBytes.length - offset);
    const isFinal = offset + chunkLen >= rawBytes.length ? 1 : 0;
    const hdr = new Uint8Array(5);
    hdr[0] = isFinal;
    hdr[1] = chunkLen & 0xff;
    hdr[2] = (chunkLen >>> 8) & 0xff;
    hdr[3] = (~chunkLen) & 0xff;
    hdr[4] = ((~chunkLen) >>> 8) & 0xff;
    blocks.push(hdr);
    blocks.push(rawBytes.subarray(offset, offset + chunkLen));
    offset += chunkLen;
  }
  const adler = new Uint8Array(4);
  new DataView(adler.buffer).setUint32(0, ((s2 << 16) | s1) >>> 0, false);
  blocks.push(adler);
  const total = blocks.reduce((a, b) => a + b.length, 0);
  const res = new Uint8Array(total);
  let ptr = 0;
  for (const b of blocks) { res.set(b, ptr); ptr += b.length; }
  return res;
}

/**
 * Encodes Float32Array heightData [0..1] into a genuine 16-bit Grayscale PNG Uint8Array!
 */
export async function encodeHeightmap16BitPng(result, invertOutput = false) {
  const { w, h, heightData } = result;
  // Each scanline: 1 filter byte (0 = None) + w * 2 bytes (big-endian uint16)
  const stride = 1 + w * 2;
  const raw = new Uint8Array(stride * h);

  for (let y = 0; y < h; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // Filter None
    for (let x = 0; x < w; x++) {
      let v = heightData[y * w + x];
      if (invertOutput) v = 1 - v;
      const u16 = Math.max(0, Math.min(65535, Math.round(v * 65535)));
      const p = rowStart + 1 + x * 2;
      raw[p] = (u16 >>> 8) & 0xff;     // Big-endian high byte
      raw[p + 1] = u16 & 0xff;         // Big-endian low byte
    }
  }

  const compressed = await zlibDeflate(raw);

  // PNG Signature
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR: width, height, bitDepth=16, colorType=0 (Grayscale), compression=0, filter=0, interlace=0
  const ihdrPayload = new Uint8Array(13);
  const iv = new DataView(ihdrPayload.buffer);
  iv.setUint32(0, w, false);
  iv.setUint32(4, h, false);
  ihdrPayload[8] = 16; // 16-bit depth!
  ihdrPayload[9] = 0;  // Grayscale!
  ihdrPayload[10] = 0;
  ihdrPayload[11] = 0;
  ihdrPayload[12] = 0;

  const ihdr = makePngChunk('IHDR', ihdrPayload);
  const idat = makePngChunk('IDAT', compressed);
  const iend = makePngChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + ihdr.length + idat.length + iend.length);
  let ptr = 0;
  out.set(sig, ptr); ptr += sig.length;
  out.set(ihdr, ptr); ptr += ihdr.length;
  out.set(idat, ptr); ptr += idat.length;
  out.set(iend, ptr);
  return out;
}

// ============================================================================
// 3. WATERTIGHT BINARY STL 3D MESH GENERATOR (EXACT MILLIMETERS FOR CNC)
// ============================================================================

/**
 * Generates a watertight closed manifold Binary STL Uint8Array:
 *   Top sculpted relief surface + 4 vertical side walls + flat bottom at Z = 0.
 */
export function buildWatertightBinaryStl(result) {
  const { w, h, heightData, widthMm, heightMm, reliefHeightMm, baseThicknessMm } = result;
  const cols = w;
  const rows = h;

  // Triangle counts:
  // Top surface: (cols - 1) * (rows - 1) * 2
  // 4 Side walls: 2 * ((cols - 1) * 2 + (rows - 1) * 2)
  // Bottom base: 2 triangles (flat rectangle)
  const topTris = (cols - 1) * (rows - 1) * 2;
  const wallTris = ((cols - 1) + (rows - 1)) * 4;
  const botTris = 2;
  const totalTris = topTris + wallTris + botTris;

  const buffer = new ArrayBuffer(84 + totalTris * 50);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const headerText = `Laser Kit CNC Relief STL (${widthMm}x${heightMm}x${(baseThicknessMm + reliefHeightMm).toFixed(1)}mm)`;
  for (let i = 0; i < Math.min(80, headerText.length); i++) {
    view.setUint8(i, headerText.charCodeAt(i));
  }
  view.setUint32(80, totalTris, true);

  let offset = 84;
  const writeTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    view.setFloat32(offset, nx, true);      offset += 4;
    view.setFloat32(offset, ny, true);      offset += 4;
    view.setFloat32(offset, nz, true);      offset += 4;
    view.setFloat32(offset, ax, true);      offset += 4;
    view.setFloat32(offset, ay, true);      offset += 4;
    view.setFloat32(offset, az, true);      offset += 4;
    view.setFloat32(offset, bx, true);      offset += 4;
    view.setFloat32(offset, by, true);      offset += 4;
    view.setFloat32(offset, bz, true);      offset += 4;
    view.setFloat32(offset, cx, true);      offset += 4;
    view.setFloat32(offset, cy, true);      offset += 4;
    view.setFloat32(offset, cz, true);      offset += 4;
    view.setUint16(offset, 0, true);        offset += 2;
  };

  const dx = widthMm / (cols - 1);
  const dy = heightMm / (rows - 1);
  // Note: image y=0 is TOP of artwork (+heightMm in CNC Y-up), y=rows-1 is BOTTOM (0 in CNC)
  const getZ = (x, y) => baseThicknessMm + heightData[y * cols + x] * reliefHeightMm;
  const getX = (x) => x * dx;
  const getY = (y) => (rows - 1 - y) * dy;

  // 1. Top sculpted surface (CCW upward normals)
  for (let y = 0; y < rows - 1; y++) {
    const y0 = getY(y);
    const y1 = getY(y + 1);
    for (let x = 0; x < cols - 1; x++) {
      const x0 = getX(x);
      const x1 = getX(x + 1);
      const z00 = getZ(x, y);
      const z10 = getZ(x + 1, y);
      const z01 = getZ(x, y + 1);
      const z11 = getZ(x + 1, y + 1);
      // (x0, y1) is bottom-left, (x1, y1) bottom-right, (x1, y0) top-right, (x0, y0) top-left
      writeTri(x0, y1, z01, x1, y1, z11, x1, y0, z10);
      writeTri(x0, y1, z01, x1, y0, z10, x0, y0, z00);
    }
  }

  // 2. Side walls sealing top perimeter down to Z = 0
  // Front/Bottom wall (y = rows - 1, Y = 0)
  for (let x = 0; x < cols - 1; x++) {
    const x0 = getX(x), x1 = getX(x + 1);
    const z0 = getZ(x, rows - 1), z1 = getZ(x + 1, rows - 1);
    writeTri(x0, 0, 0, x1, 0, 0, x1, 0, z1);
    writeTri(x0, 0, 0, x1, 0, z1, x0, 0, z0);
  }
  // Back/Top wall (y = 0, Y = heightMm)
  for (let x = 0; x < cols - 1; x++) {
    const x0 = getX(x), x1 = getX(x + 1);
    const z0 = getZ(x, 0), z1 = getZ(x + 1, 0);
    writeTri(x1, heightMm, 0, x0, heightMm, 0, x0, heightMm, z0);
    writeTri(x1, heightMm, 0, x0, heightMm, z0, x1, heightMm, z1);
  }
  // Left wall (x = 0, X = 0)
  for (let y = 0; y < rows - 1; y++) {
    const y0 = getY(y), y1 = getY(y + 1);
    const z0 = getZ(0, y), z1 = getZ(0, y + 1);
    writeTri(0, y0, 0, 0, y1, 0, 0, y1, z1);
    writeTri(0, y0, 0, 0, y1, z1, 0, y0, z0);
  }
  // Right wall (x = cols - 1, X = widthMm)
  for (let y = 0; y < rows - 1; y++) {
    const y0 = getY(y), y1 = getY(y + 1);
    const z0 = getZ(cols - 1, y), z1 = getZ(cols - 1, y + 1);
    writeTri(widthMm, y1, 0, widthMm, y0, 0, widthMm, y0, z0);
    writeTri(widthMm, y1, 0, widthMm, y0, z0, widthMm, y1, z1);
  }

  // 3. Flat Bottom Base Plate at Z = 0 (downward normal)
  writeTri(0, 0, 0, widthMm, heightMm, 0, widthMm, 0, 0);
  writeTri(0, 0, 0, 0, heightMm, 0, widthMm, heightMm, 0);

  return new Uint8Array(buffer);
}

export function buildCncReadmeTxt(result, slug, lang = 'es') {
  if (lang === 'en') {
    return [
      `LASER KIT — 16-BIT HEIGHTMAP & 3D CNC RELIEF BUNDLE`,
      `===================================================`,
      `Project: ${slug}`,
      `Heightmap resolution: ${result.w} x ${result.h} px (16-bit, 65,536 levels)`,
      `Physical STL dimensions: ${result.widthMm} x ${result.heightMm} mm`,
      `Relief height Z: ${result.reliefHeightMm} mm + Solid base: ${result.baseThicknessMm} mm (Total: ${result.totalThicknessMm} mm)`,
      ``,
      `INCLUDED FILES:`,
      `  1. heightmap-16bit-white-high.png : 16-bit grayscale PNG (White = high). Ideal for Carveco, Aspire, LightBurn.`,
      `  2. heightmap-16bit-inverted.png   : Inverted 16-bit PNG (Black = high) for molds or negative carving.`,
      `  3. relief-3d-watertight.stl       : Closed watertight 3D mesh ready for VCarve, Fusion 360, Kiri:Moto, or 3D printing.`,
      `  4. preview-3d.png                 : Carved 3D relief snapshot.`,
    ].join('\r\n');
  }
  return [
    `LASER KIT — PACK HEIGHTMAP 16-BIT & RELIEVE 3D CNC`,
    `===================================================`,
    `Proyecto: ${slug}`,
    `Resolucion mapa de altura: ${result.w} x ${result.h} px (16-bit, 65.536 niveles)`,
    `Dimensiones fisicas STL: ${result.widthMm} x ${result.heightMm} mm`,
    `Altura de relieve Z: ${result.reliefHeightMm} mm + Base solida: ${result.baseThicknessMm} mm (Total: ${result.totalThicknessMm} mm)`,
    ``,
    `ARCHIVOS INCLUIDOS:`,
    `  1. heightmap-16bit-blanco-alto.png : PNG escala de grises 16-bit (Blanco = alto). Ideal Carveco, Aspire, LightBurn.`,
    `  2. heightmap-16bit-invertido.png   : PNG 16-bit invertido (Negro = alto) para moldes o fresado negativo.`,
    `  3. relieve-3d-estanco.stl          : Malla 3D solida cerrada lista para VCarve, Fusion 360, Kiri:Moto o impresion 3D.`,
    `  4. vista-previa-3d.png             : Captura del relieve tallado.`,
  ].join('\r\n');
}
