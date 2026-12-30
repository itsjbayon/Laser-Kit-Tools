/**
 * Professional DXF R12 generator for laser cutting (AutoCAD / LightBurn / RDWorks compatible)
 * All coordinates in millimeters (metric).
 * In DXF, the Y axis is upward, whereas in SVG it is downward.
 * This exporter flips Y relative to total height so geometries import right-side up.
 */

export class DxfDocument {
  constructor(totalHeightMm = 0) {
    this.totalHeight = totalHeightMm;
    this.entities = [];
    this.layers = new Set(['CUT', 'ENGRAVE', 'SCORE', 'ALIGN']);
  }

  // Adjust Y coordinate from SVG (top-down) to CAD (bottom-up)
  _flipY(y) {
    if (this.totalHeight > 0) {
      return (this.totalHeight - y).toFixed(4);
    }
    return (-y).toFixed(4);
  }

  _formatCoord(num) {
    return Number(num).toFixed(4);
  }

  addLine(x1, y1, x2, y2, layer = 'CUT') {
    this.layers.add(layer);
    this.entities.push({
      type: 'LINE',
      layer,
      x1: this._formatCoord(x1),
      y1: this._flipY(y1),
      x2: this._formatCoord(x2),
      y2: this._flipY(y2),
    });
  }

  addCircle(cx, cy, radius, layer = 'CUT') {
    this.layers.add(layer);
    this.entities.push({
      type: 'CIRCLE',
      layer,
      cx: this._formatCoord(cx),
      cy: this._flipY(cy),
      radius: this._formatCoord(radius),
    });
  }

  addPolyline(points, isClosed = false, layer = 'CUT') {
    if (!points || points.length < 2) return;
    this.layers.add(layer);
    this.entities.push({
      type: 'POLYLINE',
      layer,
      isClosed,
      points: points.map(([x, y]) => [this._formatCoord(x), this._flipY(y)]),
    });
  }

  addRect(x, y, width, height, layer = 'CUT') {
    const pts = [
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ];
    this.addPolyline(pts, true, layer);
  }

  buildDxf() {
    let out = '';

    // HEADER SECTION
    out += '0\nSECTION\n2\nHEADER\n';
    out += '9\n$ACADVER\n1\nAC1009\n'; // AutoCAD R12 (most universally supported across all laser cutters)
    out += '9\n$MEASUREMENT\n70\n1\n'; // 1 = Metric
    out += '9\n$INSUNITS\n70\n4\n';    // 4 = Millimeters
    out += '0\nENDSEC\n';

    // TABLES SECTION
    out += '0\nSECTION\n2\nTABLES\n';
    out += '0\nTABLE\n2\nLAYER\n70\n4\n';

    // Standard Laser Cut Layers and ACI Colors:
    // 5: Blue (CUT), 1: Red (ENGRAVE), 6: Magenta (SCORE), 3: Green (ALIGN)
    const layerColors = {
      CUT: 5,      // Blue
      ENGRAVE: 1,  // Red
      SCORE: 6,    // Magenta
      ALIGN: 3,    // Green
    };

    for (const lyr of this.layers) {
      const color = layerColors[lyr] || 7;
      out += '0\nLAYER\n';
      out += `2\n${lyr}\n`;
      out += '70\n0\n';
      out += `62\n${color}\n`;
      out += '6\nCONTINUOUS\n';
    }

    out += '0\nENDTAB\n';
    out += '0\nENDSEC\n';

    // BLOCKS SECTION (Empty for simple R12)
    out += '0\nSECTION\n2\nBLOCKS\n';
    out += '0\nENDSEC\n';

    // ENTITIES SECTION
    out += '0\nSECTION\n2\nENTITIES\n';

    for (const ent of this.entities) {
      if (ent.type === 'LINE') {
        out += '0\nLINE\n';
        out += `8\n${ent.layer}\n`;
        out += `10\n${ent.x1}\n`;
        out += `20\n${ent.y1}\n`;
        out += '30\n0.0\n';
        out += `11\n${ent.x2}\n`;
        out += `21\n${ent.y2}\n`;
        out += '31\n0.0\n';
      } else if (ent.type === 'CIRCLE') {
        out += '0\nCIRCLE\n';
        out += `8\n${ent.layer}\n`;
        out += `10\n${ent.cx}\n`;
        out += `20\n${ent.cy}\n`;
        out += '30\n0.0\n';
        out += `40\n${ent.radius}\n`;
      } else if (ent.type === 'POLYLINE') {
        out += '0\nPOLYLINE\n';
        out += `8\n${ent.layer}\n`;
        out += '66\n1\n'; // Vertices follow flag
        out += `70\n${ent.isClosed ? 1 : 0}\n`;
        out += '10\n0.0\n20\n0.0\n30\n0.0\n';

        for (const [px, py] of ent.points) {
          out += '0\nVERTEX\n';
          out += `8\n${ent.layer}\n`;
          out += `10\n${px}\n`;
          out += `20\n${py}\n`;
          out += '30\n0.0\n';
        }

        out += '0\nSEQEND\n';
      }
    }

    out += '0\nENDSEC\n';
    out += '0\nEOF\n';

    return out;
  }
}

export function downloadDxfFile(filename, dxfString) {
  const blob = new Blob([dxfString], { type: 'application/dxf;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.dxf') ? filename : `${filename}.dxf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
