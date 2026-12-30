import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Boxes,
  Upload,
  Play,
  Trash2,
  Download,
  FileArchive,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Sliders,
  Info,
  X,
  Plus,
  Minus,
  RotateCw,
  Grid,
  Scissors,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { parseSvgToParts, parseDxfToParts, createDemoKit } from './svgParser';
import { runRasterNesting, ringToSvgD, placedPartToCompoundSvgD } from './rasterNestingEngine';
import { buildLaserSvgDocument, downloadSvgFile } from '../../utils/svgExporter';
import { DxfDocument, downloadDxfFile } from '../../utils/dxfExporter';
import { downloadZipFile } from '../../utils/zipExporter';

const SHEET_PRESETS = [
  { id: '600x400', label: '600 × 400 mm', w: 600, h: 400 },
  { id: '900x600', label: '900 × 600 mm', w: 900, h: 600 },
  { id: '1200x600', label: '1200 × 600 mm', w: 1200, h: 600 },
  { id: '400x300', label: '400 × 300 mm', w: 400, h: 300 },
  { id: '300x300', label: '300 × 300 mm', w: 300, h: 300 },
  { id: 'a3', label: 'A3 (420 × 297)', w: 420, h: 297 },
];

const PART_COLORS = [
  'rgba(56, 189, 248, 0.16)',
  'rgba(129, 140, 248, 0.16)',
  'rgba(52, 211, 153, 0.16)',
  'rgba(251, 191, 36, 0.16)',
  'rgba(244, 114, 182, 0.16)',
  'rgba(167, 139, 250, 0.16)',
  'rgba(45, 212, 191, 0.16)',
  'rgba(251, 146, 60, 0.16)',
];

function PartThumbnail({ part }) {
  const pad = Math.max(part.width, part.height) * 0.08 + 1;
  const vb = `${-pad} ${-pad} ${part.width + pad * 2} ${part.height + pad * 2}`;
  const d =
    ringToSvgD(part.outer) +
    (part.holes?.length ? ' ' + part.holes.map((h) => ringToSvgD(h)).join(' ') : '');
  return (
    <svg
      viewBox={vb}
      className="w-10 h-10 shrink-0 rounded-lg bg-slate-950 border border-slate-800 p-1"
      preserveAspectRatio="xMidYMid meet"
    >
      <path
        d={d}
        fill="rgba(56, 189, 248, 0.25)"
        fillRule="evenodd"
        stroke="#3b82f6"
        strokeWidth={Math.max(part.width, part.height) * 0.03}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export default function NestingMakerPro() {
  const { t, lang } = useI18n();
  void lang;

  // Material & Nesting Engine Settings
  const [sheetWidth, setSheetWidth] = useState(600);
  const [sheetHeight, setSheetHeight] = useState(400);
  const [edgeMargin, setEdgeMargin] = useState(5);
  const [pieceMargin, setPieceMargin] = useState(4);
  const [resolution, setResolution] = useState(2.0);
  const [rotationMode, setRotationMode] = useState(1); // 0: None, 1: 90°, 2: 45°
  const [multiSheet, setMultiSheet] = useState(true);

  // Parts Queue (starts pre-loaded with Hole-Packing Demo Kit so user sees engine in action immediately!)
  const [parts, setParts] = useState(() => createDemoKit('hole-packing'));
  const [nestingResult, setNestingResult] = useState(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [isCalculating, setIsCalculating] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [highlightHoles, setHighlightHoles] = useState(true);
  const [hoveredPart, setHoveredPart] = useState(null);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  // Viewport Pan & Zoom state
  const viewportRef = useRef(null);
  const fileInputRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  // Fit sheet to viewport
  const fitSheet = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (cw < 40 || ch < 40) return;
    const pad = 56;
    const scale = Math.min((cw - pad * 2) / Math.max(sheetWidth, 10), (ch - pad * 2) / Math.max(sheetHeight, 10));
    const clamped = Math.max(0.15, Math.min(scale, 8));
    setZoom(clamped);
    setPan({
      x: (cw - sheetWidth * clamped) / 2,
      y: (ch - sheetHeight * clamped) / 2,
    });
  }, [sheetWidth, sheetHeight]);

  useEffect(() => {
    fitSheet();
  }, [fitSheet]);

  // Execute True-Shape Raster Nesting v2
  const runOptimize = useCallback(
    (overrideParts) => {
      const targetParts = overrideParts || parts;
      if (!targetParts || targetParts.length === 0) {
        setNestingResult(null);
        setStatusMsg(t('Añade archivos SVG/DXF o carga un kit de ejemplo.', 'Add SVG/DXF files or load a demo kit.'));
        return;
      }
      setIsCalculating(true);
      // Allow UI spinner frame to paint before running synchronous typed-array FFT nesting
      requestAnimationFrame(() => {
        setTimeout(() => {
          try {
            const res = runRasterNesting({
              parts: targetParts,
              sheetWidth,
              sheetHeight,
              edgeMargin,
              pieceMargin,
              resolution,
              rotationMode,
              multiSheet,
            });
            setNestingResult(res);
            setActiveSheetIdx(0);
            setStatusMsg(
              t(
                `¡Nesting completado en ${res.summary.elapsedMs} ms! ${res.summary.totalPlaced}/${res.summary.totalRequested} piezas en ${res.summary.sheetCount} plancha(s).`,
                `Nesting completed in ${res.summary.elapsedMs} ms! ${res.summary.totalPlaced}/${res.summary.totalRequested} parts on ${res.summary.sheetCount} sheet(s).`
              )
            );
          } catch (err) {
            console.error('Nesting error:', err);
            setStatusMsg(t('Error al calcular el nesting.', 'Error computing nesting layout.'));
          } finally {
            setIsCalculating(false);
          }
        }, 20);
      });
    },
    [parts, sheetWidth, sheetHeight, edgeMargin, pieceMargin, resolution, rotationMode, multiSheet, t]
  );

  // Auto-run initial demo kit once on mount
  useEffect(() => {
    runOptimize(parts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // File Import (Cumulative Multi-SVG & DXF)
  const handleImportFiles = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const added = [];
    for (const file of Array.from(fileList)) {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      try {
        if (lower.endsWith('.dxf')) {
          added.push(...parseDxfToParts(text, file.name));
        } else {
          added.push(...parseSvgToParts(text, file.name));
        }
      } catch (err) {
        console.error('Parse error for', file.name, err);
      }
    }

    if (added.length === 0) {
      setStatusMsg(
        t(
          'No se encontraron contornos cerrados válidos en los archivos seleccionados.',
          'No valid closed contours were found in the selected files.'
        )
      );
      return;
    }

    setParts((prev) => [...prev, ...added]);
    setStatusMsg(
      t(
        `+${added.length} pieza(s) importada(s). Pulsa "Optimizar (Nesting)" para recalcular.`,
        `+${added.length} part(s) imported. Click "Optimize (Nesting)" to recalculate.`
      )
    );
  };

  const handleLoadDemoKit = (kitId) => {
    const demo = createDemoKit(kitId);
    setParts(demo);
    runOptimize(demo);
  };

  const updatePartQty = (partId, nextQty) => {
    const q = Math.max(0, Math.min(200, Math.floor(Number(nextQty) || 0)));
    setParts((prev) => prev.map((p) => (p.id === partId ? { ...p, quantity: q } : p)));
  };

  const removePart = (partId) => {
    setParts((prev) => prev.filter((p) => p.id !== partId));
  };

  const clearAllParts = () => {
    setParts([]);
    setNestingResult(null);
    setActiveSheetIdx(0);
    setStatusMsg(t('Lista vaciada. Arrastra archivos SVG o DXF para empezar.', 'List cleared. Drop SVG or DXF files to begin.'));
  };

  // Part color map
  const partColorMap = useMemo(() => {
    const map = new Map();
    parts.forEach((p, idx) => {
      map.set(p.id, PART_COLORS[idx % PART_COLORS.length]);
    });
    return map;
  }, [parts]);

  const totalPieceInstances = useMemo(
    () => parts.reduce((acc, p) => acc + (p.quantity || 0), 0),
    [parts]
  );

  const activeSheet = nestingResult?.sheets?.[activeSheetIdx] || null;

  // Build SVG & DXF export strings for a given sheet
  const buildSheetSvg = (sheet) => {
    let xml = `  <!-- Sheet Perimeter Guide -->\n`;
    xml += `  <rect x="0" y="0" width="${sheet.widthMm}" height="${sheet.heightMm}" fill="none" stroke="#94a3b8" stroke-width="0.1" stroke-dasharray="4 4" />\n`;
    xml += `  <g id="nesting-cuts-sheet-${sheet.sheetIndex}" class="cut">\n`;
    for (const item of sheet.placed) {
      // Interior holes cut BEFORE outer perimeter (standard laser CAM cut order!)
      if (item.holes && item.holes.length > 0) {
        for (let hIdx = 0; hIdx < item.holes.length; hIdx++) {
          xml += `    <path d="${ringToSvgD(item.holes[hIdx])}" id="${item.instanceId}-hole-${hIdx}" class="cut" />\n`;
        }
      }
      xml += `    <path d="${ringToSvgD(item.outer)}" id="${item.instanceId}-outer" class="cut" />\n`;
    }
    xml += `  </g>\n`;

    return buildLaserSvgDocument({
      widthMm: sheet.widthMm,
      heightMm: sheet.heightMm,
      contentXml: xml,
      title: `Nesting_Sheet_${sheet.sheetIndex}_${sheet.widthMm}x${sheet.heightMm}mm`,
      description: `Nesting Maker Pro v2.0.1 - ${sheet.placed.length} parts, Utilization ${sheet.metrics.utilizationPct}%`,
    });
  };

  const buildSheetDxf = (sheet) => {
    const doc = new DxfDocument(sheet.heightMm);
    // Sheet boundary in SCORE/GUIDE layer? Keep strictly CUT for clean laser job
    for (const item of sheet.placed) {
      if (item.holes && item.holes.length > 0) {
        for (const hole of item.holes) {
          doc.addPolyline(hole, true, 'CUT');
        }
      }
      doc.addPolyline(item.outer, true, 'CUT');
    }
    return doc.buildDxf();
  };

  const handleExportActiveSvg = () => {
    if (!activeSheet) return;
    downloadSvgFile(
      `nesting-plancha-${activeSheet.sheetIndex}-${activeSheet.widthMm}x${activeSheet.heightMm}mm.svg`,
      buildSheetSvg(activeSheet)
    );
  };

  const handleExportActiveDxf = () => {
    if (!activeSheet) return;
    downloadDxfFile(
      `nesting-plancha-${activeSheet.sheetIndex}-${activeSheet.widthMm}x${activeSheet.heightMm}mm.dxf`,
      buildSheetDxf(activeSheet)
    );
  };

  const handleExportAllZip = () => {
    if (!nestingResult || nestingResult.sheets.length === 0) return;
    const files = [];
    for (const s of nestingResult.sheets) {
      const base = `plancha-${s.sheetIndex}-${s.widthMm}x${s.heightMm}mm`;
      files.push({ name: `${base}.svg`, content: buildSheetSvg(s) });
      files.push({ name: `${base}.dxf`, content: buildSheetDxf(s) });
    }
    const summaryTxt = [
      'Nesting Maker Pro v2.0.1 — Laser Kit',
      `Material: ${sheetWidth} x ${sheetHeight} mm`,
      `Margin: ${pieceMargin} mm | Edge Margin: ${edgeMargin} mm | Resolution: ${nestingResult.summary.effectiveResolutionMm} mm`,
      `Sheets: ${nestingResult.summary.sheetCount}`,
      `Placed: ${nestingResult.summary.totalPlaced} / ${nestingResult.summary.totalRequested}`,
      `Hole-Packed Parts: ${nestingResult.summary.totalHolePacked}`,
      `Average Utilization: ${nestingResult.summary.avgUtilizationPct}%`,
      '',
      ...nestingResult.sheets.map(
        (s) =>
          `Sheet ${s.sheetIndex}: ${s.placed.length} parts | Utilization ${s.metrics.utilizationPct}% | Used X: ${s.metrics.usedWidthMm} mm (Leftover: ${s.metrics.leftoverWidthMm} mm)`
      ),
    ].join('\n');
    files.push({ name: 'nesting-report.txt', content: summaryTxt });

    downloadZipFile(`nesting-maker-pro-${nestingResult.summary.sheetCount}planchas.zip`, files);
  };

  // Mouse Wheel Zoom & Pan handlers
  const handleWheel = (e) => {
    e.preventDefault();
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    const nextZoom = Math.max(0.1, Math.min(15, zoom * factor));
    setPan({
      x: mx - (mx - pan.x) * (nextZoom / zoom),
      y: my - (my - pan.y) * (nextZoom / zoom),
    });
    setZoom(nextZoom);
  };

  const handleMouseDown = (e) => {
    if (e.button === 0 || e.button === 1) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    }
  };

  const handleMouseMove = (e) => {
    if (!isPanning) return;
    setPan({
      x: e.clientX - panStartRef.current.x,
      y: e.clientY - panStartRef.current.y,
    });
  };

  const handleMouseUp = () => setIsPanning(false);

  return (
    <div
      className="flex h-full w-full overflow-hidden bg-[#060a10] text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        handleImportFiles(e.dataTransfer.files);
      }}
    >
      {/* Hidden Multi-File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".svg,.dxf"
        multiple
        className="hidden"
        onChange={(e) => {
          handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* LEFT / CENTER INTERACTIVE NESTING VIEWPORT */}
      <div className="flex-1 h-full flex flex-col min-w-0 relative overflow-hidden">
        {/* Top Viewport Bar: Sheet Tabs + KPI Badges + Quick Viewport Tools */}
        <div className="shrink-0 bg-[#0b111b] border-b border-slate-800/90 px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-20">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Sheet Selector Tabs */}
            {nestingResult && nestingResult.sheets.length > 0 ? (
              <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                {nestingResult.sheets.map((s, idx) => (
                  <button
                    key={s.sheetIndex}
                    type="button"
                    onClick={() => setActiveSheetIdx(idx)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold transition cursor-pointer ${
                      activeSheetIdx === idx
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t(`Plancha ${s.sheetIndex}`, `Sheet ${s.sheetIndex}`)} ({s.placed.length})
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-400">
                {sheetWidth} × {sheetHeight} mm
              </div>
            )}

            {/* Live KPI Pills */}
            {activeSheet && (
              <div className="flex items-center gap-2 text-[11px] font-mono">
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/30 text-sky-300 font-bold">
                  {t('Uso:', 'Util:')} {activeSheet.metrics.utilizationPct}%
                </span>
                <span
                  className="px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-300"
                  title={t('Retal rectangular libre a la derecha de la plancha', 'Free rectangular offcut remaining on the right side')}
                >
                  {t('Retal:', 'Offcut:')} {activeSheet.metrics.leftoverWidthMm} × {sheetHeight} mm
                </span>
                {activeSheet.metrics.holePackedCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    {activeSheet.metrics.holePackedCount} {t('en huecos', 'hole-packed')}
                  </span>
                )}
                {nestingResult?.summary?.totalUnplaced > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {nestingResult.summary.totalUnplaced} {t('sin ubicar', 'unplaced')}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right Viewport Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHighlightHoles((v) => !v)}
              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                highlightHoles
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title={t('Resaltar piezas encajadas dentro de huecos', 'Highlight parts packed inside cutouts')}
            >
              Hole-Packing
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                showGrid
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title={t('Mostrar/ocultar rejilla mm', 'Toggle mm grid')}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(15, z * 1.25))}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
              title="Zoom +"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.1, z * 0.8))}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
              title="Zoom -"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={fitSheet}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
              title={t('Encuadrar plancha', 'Fit sheet to view')}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsInfoOpen(true)}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-purple-300 hover:text-white hover:border-purple-500/50 cursor-pointer"
              title={t('Información del motor Raster v2.0.1', 'Raster Engine v2.0.1 Info')}
            >
              <Info className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Interactive SVG Sheet Stage */}
        <div
          ref={viewportRef}
          className="flex-1 min-h-0 relative overflow-hidden select-none laser-grid-dark"
          style={{ cursor: isPanning ? 'grabbing' : 'grab' }}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <svg className="absolute inset-0 w-full h-full">
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* Material Sheet Base */}
              <rect
                x={0}
                y={0}
                width={sheetWidth}
                height={sheetHeight}
                fill="#0f172a"
                stroke="#38bdf8"
                strokeWidth={1.2 / zoom}
                rx={1}
              />

              {/* Edge Margin Safe Area */}
              {edgeMargin > 0 && (
                <rect
                  x={edgeMargin}
                  y={edgeMargin}
                  width={Math.max(0, sheetWidth - edgeMargin * 2)}
                  height={Math.max(0, sheetHeight - edgeMargin * 2)}
                  fill="none"
                  stroke="#334155"
                  strokeWidth={0.7 / zoom}
                  strokeDasharray={`${4 / zoom} ${4 / zoom}`}
                />
              )}

              {/* 50mm / 10mm Grid */}
              {showGrid && (
                <g opacity="0.28">
                  {Array.from({ length: Math.floor(sheetWidth / 50) + 1 }).map((_, i) => (
                    <line
                      key={`vx-${i}`}
                      x1={i * 50}
                      y1={0}
                      x2={i * 50}
                      y2={sheetHeight}
                      stroke={i % 2 === 0 ? '#38bdf8' : '#475569'}
                      strokeWidth={(i % 2 === 0 ? 0.5 : 0.25) / zoom}
                    />
                  ))}
                  {Array.from({ length: Math.floor(sheetHeight / 50) + 1 }).map((_, i) => (
                    <line
                      key={`hy-${i}`}
                      x1={0}
                      y1={i * 50}
                      x2={sheetWidth}
                      y2={i * 50}
                      stroke={i % 2 === 0 ? '#38bdf8' : '#475569'}
                      strokeWidth={(i % 2 === 0 ? 0.5 : 0.25) / zoom}
                    />
                  ))}
                </g>
              )}

              {/* Used Strip Cutline (Leftover Offcut Visualizer) */}
              {activeSheet && activeSheet.metrics.usedWidthMm > 0 && activeSheet.metrics.leftoverWidthMm > 10 && (
                <g>
                  <rect
                    x={activeSheet.metrics.usedWidthMm}
                    y={0}
                    width={sheetWidth - activeSheet.metrics.usedWidthMm}
                    height={sheetHeight}
                    fill="rgba(16, 185, 129, 0.04)"
                  />
                  <line
                    x1={activeSheet.metrics.usedWidthMm}
                    y1={0}
                    x2={activeSheet.metrics.usedWidthMm}
                    y2={sheetHeight}
                    stroke="#10b981"
                    strokeWidth={1 / zoom}
                    strokeDasharray={`${5 / zoom} ${4 / zoom}`}
                  />
                </g>
              )}

              {/* Placed Nested Parts (Blue Cut Standard + Even-Odd True Holes!) */}
              {activeSheet &&
                activeSheet.placed.map((item) => {
                  const isHolePacked = item.placedInHole && highlightHoles;
                  const isHovered = hoveredPart?.instanceId === item.instanceId;
                  const baseFill = isHolePacked
                    ? 'rgba(16, 185, 129, 0.28)'
                    : partColorMap.get(item.partId) || 'rgba(56, 189, 248, 0.16)';
                  return (
                    <g
                      key={item.instanceId}
                      onMouseEnter={() => setHoveredPart(item)}
                      onMouseLeave={() => setHoveredPart(null)}
                      style={{ cursor: 'pointer' }}
                    >
                      <path
                        d={placedPartToCompoundSvgD(item)}
                        fill={isHovered ? 'rgba(56, 189, 248, 0.38)' : baseFill}
                        fillRule="evenodd"
                        stroke={isHolePacked ? '#34d399' : '#2563eb'}
                        strokeWidth={(isHovered ? 2.2 : 1.35) / zoom}
                        strokeLinejoin="round"
                      />
                    </g>
                  );
                })}

              {/* Sheet Dimension Callouts */}
              <text
                x={sheetWidth / 2}
                y={-8 / zoom}
                textAnchor="middle"
                fill="#38bdf8"
                fontSize={11 / zoom}
                fontFamily="monospace"
                fontWeight="bold"
              >
                {sheetWidth} mm
              </text>
              <text
                x={-10 / zoom}
                y={sheetHeight / 2}
                textAnchor="middle"
                dominantBaseline="central"
                transform={`rotate(-90 ${-10 / zoom} ${sheetHeight / 2})`}
                fill="#38bdf8"
                fontSize={11 / zoom}
                fontFamily="monospace"
                fontWeight="bold"
              >
                {sheetHeight} mm
              </text>

              {/* Origin (0,0) Marker */}
              <circle cx={0} cy={0} r={3 / zoom} fill="#ef4444" />
            </g>
          </svg>

          {/* Drag-and-Drop Overlay */}
          {isDraggingFile && (
            <div className="absolute inset-3 z-30 rounded-2xl border-2 border-dashed border-sky-400 bg-sky-950/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 pointer-events-none">
              <Upload className="w-12 h-12 text-sky-400 animate-bounce" />
              <p className="text-lg font-bold text-white">
                {t('Suelta tus archivos SVG o DXF aquí', 'Drop your SVG or DXF files here')}
              </p>
              <p className="text-xs text-sky-200 font-mono">
                {t('Carga acumulativa · Topología automática de huecos', 'Cumulative import · Automatic hole topology')}
              </p>
            </div>
          )}

          {/* Calculating Spinner Overlay */}
          {isCalculating && (
            <div className="absolute inset-0 z-30 bg-slate-950/70 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
              <div className="w-10 h-10 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
              <p className="text-sm font-bold text-emerald-300 font-mono">
                {t('Calculando convolución FFT 2D + Hole-Packing...', 'Computing 2D FFT cross-correlation + Hole-Packing...')}
              </p>
            </div>
          )}

          {/* Hover Part Floating Pill */}
          {hoveredPart && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-slate-950/95 border border-slate-700 text-xs font-mono text-slate-200 shadow-2xl flex items-center gap-2.5">
              <span className={`w-2 h-2 rounded-full ${hoveredPart.placedInHole ? 'bg-emerald-400' : 'bg-blue-400'}`} />
              <span className="font-bold text-white">{hoveredPart.name}</span>
              <span className="text-slate-400">
                {hoveredPart.bounds.width.toFixed(1)}×{hoveredPart.bounds.height.toFixed(1)} mm
              </span>
              <span className="text-sky-400">↻ {hoveredPart.rotation}°</span>
              {hoveredPart.placedInHole && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  {t('En hueco', 'Inside hole')} ✓
                </span>
              )}
            </div>
          )}

          {/* Bottom-Left Status Strip */}
          {statusMsg && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-slate-950/85 border border-slate-800 text-[11px] font-mono text-slate-300 flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT CONTROL SIDEBAR */}
      <div className="w-[400px] h-full bg-[#0b111b] border-l border-slate-800/90 flex flex-col shrink-0 shadow-2xl z-10 overflow-y-auto">
        {/* Header */}
        <div className="p-4 border-b border-slate-800/90 flex items-center justify-between bg-[#0b111b]/95 sticky top-0 z-20 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-500/15 text-emerald-400 rounded-xl border border-emerald-500/30">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-sm text-white">Nesting Maker Pro</h2>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono font-bold">
                  v2.0.1 FFT
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {t('Motor Raster True-Shape + Hole-Packing', 'True-Shape Raster Engine + Hole-Packing')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => runOptimize()}
            disabled={isCalculating || totalPieceInstances === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold rounded-lg shadow-lg shadow-emerald-950/50 transition cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{t('Optimizar', 'Nest')}</span>
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {/* 1. Material Sheet Size */}
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                {t('1. Tamaño del Material (mm)', '1. Material Sheet Size (mm)')}
              </span>
            </div>

            {/* Quick Material Presets */}
            <div className="grid grid-cols-3 gap-1">
              {SHEET_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSheetWidth(p.w);
                    setSheetHeight(p.h);
                  }}
                  className={`py-1 px-1.5 rounded-md text-[10px] font-mono border transition cursor-pointer ${
                    sheetWidth === p.w && sheetHeight === p.h
                      ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 font-bold'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">{t('Ancho (X)', 'Width (X)')}</label>
                <input
                  type="number"
                  min="50"
                  max="3000"
                  value={sheetWidth}
                  onChange={(e) => setSheetWidth(Math.max(50, Number(e.target.value) || 100))}
                  className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">{t('Alto (Y)', 'Height (Y)')}</label>
                <input
                  type="number"
                  min="50"
                  max="3000"
                  value={sheetHeight}
                  onChange={(e) => setSheetHeight(Math.max(50, Number(e.target.value) || 100))}
                  className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">{t('Borde', 'Edge')}</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  step="1"
                  value={edgeMargin}
                  onChange={(e) => setEdgeMargin(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* 2. Nesting Engine Settings */}
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-3">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              {t('2. Ajustes de Nesting (FFT)', '2. Nesting Settings (FFT)')}
            </span>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>{t('Margen piezas', 'Part gap')}</span>
                  <span className="text-sky-300 font-mono font-bold">{pieceMargin} mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="20"
                  step="0.5"
                  value={pieceMargin}
                  onChange={(e) => setPieceMargin(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{t('Resolución rejilla', 'Grid resolution')}</label>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(Number(e.target.value))}
                  className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] font-mono"
                >
                  <option value={1.0}>{t('1 mm (Alta precisión)', '1 mm (High precision)')}</option>
                  <option value={2.0}>{t('2 mm (Óptimo rápido)', '2 mm (Fast balanced)')}</option>
                  <option value={3.0}>{t('3 mm (Planchas grandes)', '3 mm (Large sheets)')}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1.5 flex items-center gap-1">
                <RotateCw className="w-3 h-3 text-emerald-400" />
                {t('Rotación permitida', 'Allowed rotation')}
              </label>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { id: 0, label: t('Sin giro (0°)', 'None (0°)') },
                  { id: 1, label: t('Giros 90°', '90° Steps') },
                  { id: 2, label: t('Libre 45°', 'Free 45°') },
                ].map((rm) => (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => setRotationMode(rm.id)}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      rotationMode === rm.id
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {rm.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between pt-1 border-t border-slate-800/80 cursor-pointer">
              <span className="text-[11px] text-slate-300">
                {t('Multi-plancha automática (si no caben en 1)', 'Auto multi-sheet overflow')}
              </span>
              <input
                type="checkbox"
                checked={multiSheet}
                onChange={(e) => setMultiSheet(e.target.checked)}
                className="accent-emerald-500 w-4 h-4 cursor-pointer"
              />
            </label>
          </div>

          {/* 3. Import SVG / DXF + Demo Kits + Pieces Queue */}
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-blue-400" />
                {t('3. Piezas a Procesar', '3. Parts Queue')} ({totalPieceInstances})
              </span>
              {parts.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllParts}
                  className="text-[10px] text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  {t('Limpiar', 'Clear')}
                </button>
              )}
            </div>

            {/* Add SVG / DXF button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 px-3 rounded-xl border border-dashed border-sky-500/50 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{t('Añadir archivo(s) SVG o DXF...', 'Add SVG or DXF file(s)...')}</span>
            </button>

            {/* Quick Workshop Demo Kits */}
            <div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider font-mono mb-1.5">
                {t('Kits de Prueba Instantáneos:', 'Instant Demo Kits:')}
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => handleLoadDemoKit('hole-packing')}
                  className="py-1.5 px-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] text-emerald-300 font-semibold transition cursor-pointer"
                >
                  Hole-Packing
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadDemoKit('brackets')}
                  className="py-1.5 px-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] text-sky-300 font-semibold transition cursor-pointer"
                >
                  {t('Escuadras', 'Brackets')}
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadDemoKit('mixed')}
                  className="py-1.5 px-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] text-purple-300 font-semibold transition cursor-pointer"
                >
                  {t('Mixto', 'Mixed Kit')}
                </button>
              </div>
            </div>

            {/* Parts List */}
            {parts.length === 0 ? (
              <div className="py-6 text-center text-slate-500 text-[11px]">
                {t('Arrastra aquí uno o varios SVG/DXF para empezar.', 'Drop one or more SVG/DXF files here to start.')}
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {parts.map((part) => (
                  <div
                    key={part.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-slate-900/90 border border-slate-800/90"
                  >
                    <PartThumbnail part={part} />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-slate-200 truncate text-[11px]" title={part.name}>
                        {part.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1.5">
                        <span>
                          {part.width}×{part.height} mm
                        </span>
                        {part.holeCount > 0 && (
                          <span className="px-1 rounded bg-emerald-500/15 text-emerald-300">
                            {part.holeCount} {part.holeCount === 1 ? t('hueco', 'hole') : t('huecos', 'holes')}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Quantity Stepper */}
                    <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                      <button
                        type="button"
                        onClick={() => updatePartQty(part.id, (part.quantity || 1) - 1)}
                        className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min="0"
                        max="200"
                        value={part.quantity}
                        onChange={(e) => updatePartQty(part.id, e.target.value)}
                        className="w-8 text-center bg-transparent text-white font-mono text-[11px] font-bold focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => updatePartQty(part.id, (part.quantity || 0) + 1)}
                        className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removePart(part.id)}
                      className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                      title={t('Eliminar pieza', 'Remove part')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Optimize + Export CAM Buttons */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => runOptimize()}
              disabled={isCalculating || totalPieceInstances === 0}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 transition cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t('4. Optimizar (Nesting True-Shape)', '4. Optimize (True-Shape Nesting)')}</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportActiveSvg}
                disabled={!activeSheet}
                className="py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('Exportar SVG 1:1', 'Export 1:1 SVG')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportActiveDxf}
                disabled={!activeSheet}
                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" />
                <span>{t('Exportar DXF R12', 'Export DXF R12')}</span>
              </button>
            </div>

            {nestingResult && nestingResult.sheets.length > 0 && (
              <button
                type="button"
                onClick={handleExportAllZip}
                className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <FileArchive className="w-3.5 h-3.5" />
                <span>
                  {t(
                    `Descargar Pack Completo ZIP (${nestingResult.sheets.length} plancha${nestingResult.sheets.length > 1 ? 's' : ''} SVG + DXF)`,
                    `Download Full ZIP Pack (${nestingResult.sheets.length} sheet${nestingResult.sheets.length > 1 ? 's' : ''} SVG + DXF)`
                  )}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Info Modal (Raster Engine v2.0.1 Highlights) */}
      {isInfoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
          onClick={() => setIsInfoOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[#0b111b] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-white">Nesting Maker Pro v2.0.1 — Raster Engine</h3>
                <p className="text-xs text-slate-400">
                  {t('Integrado nativamente en Laser Kit (Web & Escritorio)', 'Natively integrated in Laser Kit (Web & Desktop)')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsInfoOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-300 leading-relaxed">
              <p>
                <strong className="text-emerald-400">1. {t('Convolución FFT 2D en el navegador:', '2D FFT Cross-Correlation in Browser:')}</strong>{' '}
                {t(
                  'Detecta colisiones de siluetas reales en O(N log N) con arrays tipados (Float32Array), inmune a curvas Bézier complejas.',
                  'Evaluates true-shape collisions in O(N log N) using typed arrays (Float32Array), immune to complex Bézier curves.'
                )}
              </p>
              <p>
                <strong className="text-sky-400">2. {t('Topología Jerárquica + Hole-Packing:', 'Hierarchical Topology + Hole-Packing:')}</strong>{' '}
                {t(
                  'Detecta automáticamente huecos interiores, mantiene cada pieza rígida y encaja piezas pequeñas dentro de los huecos libres de marcos o aros.',
                  'Automatically detects interior cutouts, keeps parts rigid, and nests smaller parts inside empty holes of frames or rings.'
                )}
              </p>
              <p>
                <strong className="text-purple-400">3. {t('Verificación Euclidiana Cero Solapes:', 'Zero-Overlap Euclidean Verification:')}</strong>{' '}
                {t(
                  'Cada posición candidata se valida con geometría continua y corta siempre los huecos internos antes del perímetro exterior en SVG/DXF.',
                  'Every candidate placement is validated in continuous Euclidean space and exports interior cutouts before outer perimeters in SVG/DXF.'
                )}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
