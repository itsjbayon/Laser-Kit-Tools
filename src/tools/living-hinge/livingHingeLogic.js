/**
 * Living Hinge generation algorithms & mechanical calculations
 */

export function generateLivingHinge({
  pieceWidth = 200,
  pieceHeight = 120,
  hingeStartX = 60,
  hingeWidth = 80,
  cutLength = 15,
  gapLength = 3,
  linePitch = 2.5, // distance between parallel cut columns
  patternType = 'straight', // 'straight' | 'honeycomb' | 'wave' | 'crosshatch'
  materialThickness = 3, // mm (3mm MDF / Plywood)
  cornerRadius = 0,
  kerf = 0.15,
  lang = 'es',
}) {
  const cutLines = [];
  const hingeEndX = Math.min(pieceWidth, hingeStartX + hingeWidth);

  // Top and bottom safety margins
  const topMargin = 5;
  const bottomMargin = 5;
  const effectiveHeight = pieceHeight - topMargin - bottomMargin;

  let colIndex = 0;
  for (let x = hingeStartX; x <= hingeEndX; x += linePitch) {
    const isOdd = colIndex % 2 === 1;

    if (patternType === 'straight') {
      // Classic alternating staggered laser flexure
      let y = topMargin;
      const initialOffset = isOdd ? (cutLength + gapLength) / 2 : 0;
      y += initialOffset;

      while (y < pieceHeight - bottomMargin) {
        const segEnd = Math.min(y + cutLength, pieceHeight - bottomMargin);
        if (segEnd - y >= 2) {
          cutLines.push({
            x1: x,
            y1: y,
            x2: x,
            y2: segEnd,
            layer: 'CUT'
          });
        }
        y += cutLength + gapLength;
      }
    } else if (patternType === 'honeycomb') {
      // Hexagonal / lattice flexure
      const step = cutLength + gapLength;
      let y = topMargin + (isOdd ? step / 2 : 0);
      const halfPitch = linePitch * 0.45;

      while (y < pieceHeight - bottomMargin) {
        const nextY = Math.min(y + cutLength, pieceHeight - bottomMargin);
        if (nextY - y >= 2) {
          const xOffset = isOdd ? halfPitch : -halfPitch;
          cutLines.push({
            x1: x + xOffset,
            y1: y,
            x2: x - xOffset,
            y2: nextY,
            layer: 'CUT'
          });
        }
        y += step;
      }
    } else if (patternType === 'crosshatch') {
      // Diamond criss-cross flexure
      const step = (cutLength + gapLength);
      let y = topMargin;
      while (y < pieceHeight - bottomMargin) {
        const nextY = Math.min(y + cutLength, pieceHeight - bottomMargin);
        if (nextY - y >= 2) {
          const dx = isOdd ? linePitch * 0.8 : -linePitch * 0.8;
          cutLines.push({
            x1: x - dx / 2,
            y1: y,
            x2: x + dx / 2,
            y2: nextY,
            layer: 'CUT'
          });
        }
        y += step;
      }
    } else if (patternType === 'wave') {
      // Curvature sinusoidal wave flexure
      const step = cutLength + gapLength;
      let y = topMargin + (isOdd ? step / 2 : 0);
      while (y < pieceHeight - bottomMargin) {
        const endY = Math.min(y + cutLength, pieceHeight - bottomMargin);
        if (endY - y >= 4) {
          // Approximate with 3 poly segments
          const midY = (y + endY) / 2;
          const waveAmp = linePitch * 0.5 * (isOdd ? 1 : -1);
          cutLines.push({
            x1: x,
            y1: y,
            x2: x + waveAmp,
            y2: midY,
            layer: 'CUT'
          });
          cutLines.push({
            x1: x + waveAmp,
            y1: midY,
            x2: x,
            y2: endY,
            layer: 'CUT'
          });
        }
        y += step;
      }
    }

    colIndex++;
  }

  // Calculate total cut path length in meters / mm
  let totalInternalCutMm = 0;
  for (const seg of cutLines) {
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    totalInternalCutMm += Math.hypot(dx, dy);
  }

  // Outer perimeter cut: 2*(w + h)
  const perimeterCutMm = 2 * (pieceWidth + pieceHeight);
  const totalCutLengthMm = Math.round(totalInternalCutMm + perimeterCutMm);

  // Mechanical bend radius estimate:
  // Thicker material requires wider hinge or tighter pitch to bend without snapping
  const estimatedMinRadiusMm = Math.max(
    Math.round((materialThickness * 3.5) * (gapLength / Math.max(cutLength, 5)) * 10) / 10,
    materialThickness * 1.5
  );

  let flexibility = lang === 'en' ? 'Medium' : 'Media';
  if (linePitch <= 2.0 && gapLength <= 2.5) {
    flexibility =
      lang === 'en'
        ? 'Very High (Tight bend)'
        : 'Muy Alta (Gran curvatura)';
  } else if (linePitch >= 3.5 || gapLength >= 4.5) {
    flexibility =
      lang === 'en'
        ? 'Stiff (Boxes / Gentle curves)'
        : 'Rígida (Cajas / Curvas suaves)';
  }

  return {
    cutLines,
    pieceWidth,
    pieceHeight,
    hingeStartX,
    hingeWidth,
    cornerRadius,
    stats: {
      lineCount: cutLines.length,
      totalCutLengthMm,
      totalInternalCutMm: Math.round(totalInternalCutMm),
      estimatedMinRadiusMm,
      flexibilityRating: flexibility,
    }
  };
}
