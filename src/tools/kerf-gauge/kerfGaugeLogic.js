/**
 * Kerf & Tolerance Gauge Generation Logic
 * Generates precision slot comb geometry, labels and test plug
 */

export function generateKerfGauge({
  nominalThickness = 3.0,
  minWidth = 2.70,
  maxWidth = 3.30,
  step = 0.05,
  slotDepth = 15,
  spacing = 10,
  margin = 8,
  holeDiameter = 5,
  includePlug = true,
  materialLabel = 'MDF 3mm',
  slotStyle = 'comb', // 'comb' | 'dual-sided' | 'matrix'
  lang = 'es',
}) {
  // Generate list of test slot widths (rounded to 2 decimal places)
  const slotWidths = [];
  let current = minWidth;
  while (current <= maxWidth + 0.001) {
    slotWidths.push(parseFloat(current.toFixed(2)));
    current += step;
  }

  const slotCount = slotWidths.length;
  // Calculate total piece dimensions
  const pieceWidth = margin * 2 + slotWidths.reduce((acc, w) => acc + w + spacing, 0) - spacing;
  const pieceHeight = slotDepth + 32; // Body height above slot + slot depth

  // Generate outer boundary path with slots
  // Starting top-left (0,0) -> top-right -> bottom-right -> bottom edge with slots -> bottom-left -> close
  const perimeterPoints = [];

  // Top edge
  perimeterPoints.push([0, 0]);
  perimeterPoints.push([pieceWidth, 0]);

  // Right edge
  perimeterPoints.push([pieceWidth, pieceHeight]);

  // Bottom edge with slots (traversing right to left)
  let currentX = pieceWidth - margin;
  for (let i = slotWidths.length - 1; i >= 0; i--) {
    const sw = slotWidths[i];
    const slotLeft = currentX - sw;

    // Line to right edge of slot
    perimeterPoints.push([currentX, pieceHeight]);
    // Go up into slot
    perimeterPoints.push([currentX, pieceHeight - slotDepth]);
    // Across slot top
    perimeterPoints.push([slotLeft, pieceHeight - slotDepth]);
    // Down out of slot
    perimeterPoints.push([slotLeft, pieceHeight]);

    currentX = slotLeft - spacing;
  }

  // To bottom-left corner
  perimeterPoints.push([0, pieceHeight]);
  // Left edge back to origin handled by polyline closing

  // Hanger hole position
  const hole = {
    cx: margin + holeDiameter / 2 + 1,
    cy: 10,
    r: holeDiameter / 2,
    layer: 'CUT',
  };

  // Text labels for each slot
  const labels = [];
  let labelX = margin;
  for (let i = 0; i < slotWidths.length; i++) {
    const sw = slotWidths[i];
    const centerSlotX = labelX + sw / 2;
    labels.push({
      text: sw.toFixed(2),
      x: centerSlotX,
      y: pieceHeight - slotDepth - 4,
      layer: 'ENGRAVE',
    });
    labelX += sw + spacing;
  }

  // Header branding text
  const headerText = {
    title: `KERF & FIT GAUGE - ${materialLabel}`,
    subtitle:
      lang === 'en'
        ? `STEP: ${step.toFixed(2)}mm | RANGE: ${minWidth.toFixed(2)} - ${maxWidth.toFixed(2)}mm`
        : `PASO: ${step.toFixed(2)}mm | RANGO: ${minWidth.toFixed(2)} - ${maxWidth.toFixed(2)}mm`,
    x: hole.cx + hole.r + 8,
    y: 9,
  };

  // Optional matching Test Plug (macho de prueba para insertar)
  let plugGeometry = null;
  if (includePlug) {
    const plugWidth = 25;
    const plugHeight = slotDepth + 12;
    const plugX = pieceWidth + 15;
    const plugY = 0;

    plugGeometry = {
      x: plugX,
      y: plugY,
      width: plugWidth,
      height: plugHeight,
      tabWidth: nominalThickness,
      tabHeight: slotDepth,
      totalWidthWithPlug: pieceWidth + 15 + plugWidth,
    };
  }

  return {
    pieceWidth: plugGeometry ? plugGeometry.totalWidthWithPlug : pieceWidth,
    mainPieceWidth: pieceWidth,
    pieceHeight,
    slotWidths,
    perimeterPoints,
    hole,
    labels,
    headerText,
    plugGeometry,
    stats: {
      slotCount,
      minWidth,
      maxWidth,
      step,
    }
  };
}
