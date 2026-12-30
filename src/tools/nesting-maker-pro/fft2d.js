/**
 * 2D Radix-2 FFT Cross-Correlation Engine (Pure JS, Float32Array)
 * Direct port of raster_engine_v2/collision.py for browser & Electron.
 *
 * Evaluates exhaustive 2D collision maps in O(N log N):
 *   C(r, c) = sum_{u=0..kh-1, v=0..kw-1} B(r+u, c+v) * K(u, v)
 * via IFFT2(FFT2(B) * conj(FFT2(K))).
 */

export function nextPow2(n) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

// Cache twiddle factors per FFT size for speed
const twiddleCache = new Map();

function getTwiddles(n) {
  let entry = twiddleCache.get(n);
  if (entry) return entry;
  const half = n >> 1;
  const cos = new Float32Array(half);
  const sin = new Float32Array(half);
  for (let i = 0; i < half; i++) {
    const angle = (-2 * Math.PI * i) / n;
    cos[i] = Math.cos(angle);
    sin[i] = Math.sin(angle);
  }
  // Bit-reversal table
  const rev = new Uint32Array(n);
  let bits = 0;
  while ((1 << bits) < n) bits++;
  for (let i = 0; i < n; i++) {
    let x = i;
    let r = 0;
    for (let b = 0; b < bits; b++) {
      r = (r << 1) | (x & 1);
      x >>= 1;
    }
    rev[i] = r;
  }
  entry = { cos, sin, rev };
  twiddleCache.set(n, entry);
  return entry;
}

/**
 * In-place 1D Radix-2 Cooley-Tukey FFT on strided arrays.
 */
export function fft1d(re, im, n, invert) {
  const { cos, sin, rev } = getTwiddles(n);

  // Bit-reversal permutation
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  const sign = invert ? -1 : 1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let j = 0; j < half; j++) {
        const twIdx = j * step;
        const wr = cos[twIdx];
        const wi = sign * sin[twIdx];
        const uIdx = i + j;
        const vIdx = uIdx + half;
        const vr = re[vIdx] * wr - im[vIdx] * wi;
        const vi = re[vIdx] * wi + im[vIdx] * wr;
        re[vIdx] = re[uIdx] - vr;
        im[vIdx] = im[uIdx] - vi;
        re[uIdx] += vr;
        im[uIdx] += vi;
      }
    }
  }

  if (invert) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}

/**
 * In-place 2D FFT on row-major Float32Arrays of size (h * w), where w and h are powers of 2.
 */
export function fft2d(re, im, w, h, invert) {
  const rowRe = new Float32Array(w);
  const rowIm = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    const offset = y * w;
    rowRe.set(re.subarray(offset, offset + w));
    rowIm.set(im.subarray(offset, offset + w));
    fft1d(rowRe, rowIm, w, invert);
    re.set(rowRe, offset);
    im.set(rowIm, offset);
  }

  const colRe = new Float32Array(h);
  const colIm = new Float32Array(h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      const idx = y * w + x;
      colRe[y] = re[idx];
      colIm[y] = im[idx];
    }
    fft1d(colRe, colIm, h, invert);
    for (let y = 0; y < h; y++) {
      const idx = y * w + x;
      re[idx] = colRe[y];
      im[idx] = colIm[y];
    }
  }
}

/**
 * Precomputes FFT2 of the bin occupancy grid so multiple candidate rotations
 * can share the exact same bin frequency spectrum without recomputing it!
 */
export function prepareBinFFT(binMap, bw, bh) {
  const fftW = nextPow2(bw);
  const fftH = nextPow2(bh);
  const size = fftW * fftH;
  const re = new Float32Array(size);
  const im = new Float32Array(size);

  for (let y = 0; y < bh; y++) {
    const srcOff = y * bw;
    const dstOff = y * fftW;
    for (let x = 0; x < bw; x++) {
      re[dstOff + x] = binMap[srcOff + x] ? 1.0 : 0.0;
    }
  }

  fft2d(re, im, fftW, fftH, false);
  return { re, im, fftW, fftH, bw, bh };
}

/**
 * Computes valid collision-free placement map using precomputed bin FFT.
 * Returns { valid: Uint8Array, outW, outH } where valid[r * outW + c] === 1
 * means placing kernel at (row=r, col=c) has ZERO overlap with binMap.
 */
export function checkCollisionMapFFT(binFFT, kernel, kw, kh, threshold = 0.5) {
  const { re: bRe, im: bIm, fftW, fftH, bw, bh } = binFFT;
  if (kw <= 0 || kh <= 0 || kw > bw || kh > bh) {
    return { valid: new Uint8Array(0), outW: 0, outH: 0 };
  }

  const outW = bw - kw + 1;
  const outH = bh - kh + 1;

  // Note: Circular wrap-around cannot pollute indices [0..bw-kw] x [0..bh-kh]
  // because for r <= bh - kh and u < kh, r + u <= bh - 1 < fftH (zero padding not even needed beyond bh/bw!).
  const size = fftW * fftH;
  const kRe = new Float32Array(size);
  const kIm = new Float32Array(size);

  for (let y = 0; y < kh; y++) {
    const srcOff = y * kw;
    const dstOff = y * fftW;
    for (let x = 0; x < kw; x++) {
      kRe[dstOff + x] = kernel[srcOff + x] ? 1.0 : 0.0;
    }
  }

  fft2d(kRe, kIm, fftW, fftH, false);

  // Multiply B * conj(K) in-place into (kRe, kIm)
  for (let i = 0; i < size; i++) {
    const br = bRe[i];
    const bi = bIm[i];
    const kr = kRe[i];
    const ki = -kIm[i]; // conjugate for cross-correlation!
    kRe[i] = br * kr - bi * ki;
    kIm[i] = br * ki + bi * kr;
  }

  fft2d(kRe, kIm, fftW, fftH, true);

  const valid = new Uint8Array(outW * outH);
  for (let r = 0; r < outH; r++) {
    const srcOff = r * fftW;
    const dstOff = r * outW;
    for (let c = 0; c < outW; c++) {
      if (kRe[srcOff + c] < threshold) {
        valid[dstOff + c] = 1;
      }
    }
  }

  return { valid, outW, outH };
}

/**
 * Convenience wrapper for single-shot cross-correlation collision check.
 */
export function checkCollisionMap(binMap, bw, bh, kernel, kw, kh, threshold = 0.5) {
  if (kw <= 0 || kh <= 0 || kw > bw || kh > bh) {
    return { valid: new Uint8Array(0), outW: 0, outH: 0 };
  }
  const binFFT = prepareBinFFT(binMap, bw, bh);
  return checkCollisionMapFFT(binFFT, kernel, kw, kh, threshold);
}
