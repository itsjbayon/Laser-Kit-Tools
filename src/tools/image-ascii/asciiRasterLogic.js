/**
 * Image to ASCII & Dot Matrix (Halftone) Raster Art generation logic
 */

// Character density ramps from darkest (most ink/burn) to lightest (least ink/burn)
export const CHARACTER_RAMPS = {
  standard: '@%#*+=-:. ',
  detailed: '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^\'`\'. ',
  blocks: '█▓▒░ ',
  matrix: '01 ',
  simple: '#+-. ',
};

/**
 * Samples image pixels and converts to an ASCII/Dot grid
 */
export function processImageToGrid({
  imageElement,
  cols = 60,
  physicalWidthMm = 120,
  brightness = 0, // -100 to 100
  contrast = 0,   // -100 to 100
  invert = false, // useful for slate / dark acrylic
  characterRamp = CHARACTER_RAMPS.standard,
  mode = 'ascii', // 'ascii' | 'dots' | 'blocks'
  maxDotRadiusFactor = 0.45, // fraction of cell size
}) {
  if (!imageElement || imageElement.width === 0 || imageElement.height === 0) {
    return null;
  }

  // Calculate grid dimensions preserving aspect ratio
  // Standard monospace font aspect ratio is roughly width:height ~ 1:1.8
  const fontAspect = mode === 'ascii' || mode === 'blocks' ? 1.7 : 1.0;
  const imgAspect = imageElement.height / imageElement.width;
  const rows = Math.max(10, Math.round(cols * imgAspect / (mode === 'dots' ? 1 : fontAspect)));

  // Physical dimensions in mm
  const cellWidthMm = physicalWidthMm / cols;
  const cellHeightMm = cellWidthMm * (mode === 'dots' ? 1 : fontAspect);
  const physicalHeightMm = rows * cellHeightMm;

  // Offscreen canvas for sampling
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(imageElement, 0, 0, cols, rows);
  const imgData = ctx.getImageData(0, 0, cols, rows);
  const pixels = imgData.data;

  // Contrast factor
  const contrastFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));

  const gridData = [];
  const rampLen = characterRamp.length;

  for (let r = 0; r < rows; r++) {
    const rowItems = [];
    for (let c = 0; c < cols; c++) {
      const idx = (r * cols + c) * 4;
      let red = pixels[idx];
      let green = pixels[idx + 1];
      let blue = pixels[idx + 2];

      // Standard perceptual luminance formula
      let lum = 0.299 * red + 0.587 * green + 0.114 * blue;

      // Apply brightness
      lum += brightness * 2.55;

      // Apply contrast
      lum = contrastFactor * (lum - 128) + 128;

      // Clamp 0..255
      lum = Math.max(0, Math.min(255, lum));

      // Invert if dark material (e.g. laser bleaching or engraved white)
      if (invert) {
        lum = 255 - lum;
      }

      // Normalized darkness: 1 = pure black (heavy burn), 0 = pure white (no cut/burn)
      const darkness = 1.0 - (lum / 255);

      // Map to character
      const charIndex = Math.min(rampLen - 1, Math.max(0, Math.floor((1 - darkness) * rampLen)));
      const char = characterRamp[charIndex] || ' ';

      // Dot radius for halftone mode
      const dotRadiusMm = darkness * (cellWidthMm * maxDotRadiusFactor);

      // Physical center coordinates in mm
      const xMm = c * cellWidthMm + cellWidthMm / 2;
      const yMm = r * cellHeightMm + cellHeightMm / 2;

      rowItems.push({
        col: c,
        row: r,
        xMm,
        yMm,
        darkness,
        char,
        dotRadiusMm,
      });
    }
    gridData.push(rowItems);
  }

  return {
    cols,
    rows,
    physicalWidthMm: parseFloat(physicalWidthMm.toFixed(2)),
    physicalHeightMm: parseFloat(physicalHeightMm.toFixed(2)),
    cellWidthMm,
    cellHeightMm,
    gridData,
    mode,
  };
}
