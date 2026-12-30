import React, { useState, useMemo, useRef } from 'react';
import SvgViewer from '../../components/viewer/SvgViewer';
import ExportModal from '../../components/export/ExportModal';
import PuzzleViewport3D from './PuzzleViewport3D';
import { generatePuzzleGeometry } from './puzzleLogic';
import { EXAMPLE_IMAGES } from '../../utils/exampleImages';
import { DxfDocument } from '../../utils/dxfExporter';
import { buildLaserSvgDocument } from '../../utils/svgExporter';
import { useI18n } from '../../i18n/I18nContext';
import { 
  Puzzle, 
  Sliders, 
  Sparkles, 
  RefreshCw, 
  Download, 
  Ruler, 
  Info, 
  Scissors,
  Bookmark,
  Box,
  Layers,
  Camera,
} from 'lucide-react';

export default function PuzzleGenerator() {
  const { t, lang } = useI18n();
  void lang;
  // Dimension mode: 'total' (total width/height) or 'piece' (individual piece size)
  const [dimMode, setDimMode] = useState('total');

  // Dimensions & Grid
  const [width, setWidth] = useState(200);   // mm
  const [height, setHeight] = useState(150); // mm
  const [cols, setCols] = useState(5);
  const [rows, setRows] = useState(4);
  const [pieceW, setPieceW] = useState(40);  // mm
  const [pieceH, setPieceH] = useState(37.5); // mm

  // Tab / Joint Morphology
  const [tabSize, setTabSize] = useState(0.22);
  const [neckWidth, setNeckWidth] = useState(0.09);
  const [headWidth, setHeadWidth] = useState(0.16);
  const [jitter, setJitter] = useState(0.05);
  const [seed, setSeed] = useState(42);

  // Cut Mode & Kerf
  const [cutMode, setCutMode] = useState('grid'); // 'grid' | 'pieces'
  const [kerf, setKerf] = useState(0.15); // mm
  const [pieceSpacing, setPieceSpacing] = useState(5); // mm
  const [engraveNumbers, setEngraveNumbers] = useState(false);

  // Container Tray / Frame
  const [includeFrame, setIncludeFrame] = useState(false);
  const [frameMargin, setFrameMargin] = useState(20); // mm
  const [frameClearance, setFrameClearance] = useState(0.35); // mm
  const [frameNotch, setFrameNotch] = useState(true);
  const [notchPosition, setNotchPosition] = useState('left'); // 'left' | 'right' | 'bottom'
  const [layoutMode, setLayoutMode] = useState('assembled'); // 'assembled' | 'separated'

  // Export Modal & 3D View state
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [viewMode, setViewMode] = useState('2d'); // '2d' | '3d'
  const [thicknessMm, setThicknessMm] = useState(3.0);
  const [explode3d, setExplode3d] = useState(18);
  const [finish3d, setFinish3d] = useState('birch'); // 'birch' | 'walnut' | 'pastel' | 'acrylic' | 'photo'
  const [photoUrl, setPhotoUrl] = useState(EXAMPLE_IMAGES[1].src);
  const [autoRotate3d, setAutoRotate3d] = useState(false);
  const viewport3dRef = useRef(null);

  const handleSave3dPng = () => {
    const url = viewport3dRef.current?.capturePng();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `puzzle-${cols}x${rows}-3d.png`;
    a.click();
  };

  // When switching to exploded pieces, default layout to separated to avoid tray wall overlap
  const handleCutModeChange = (mode) => {
    setCutMode(mode);
    if (mode === 'pieces' && layoutMode === 'assembled') {
      setLayoutMode('separated');
    }
  };

  // Sync dimensions when switching modes or changing values
  const handleWidthChange = (val) => {
    const w = Number(val);
    setWidth(w);
    setPieceW(Number((w / cols).toFixed(1)));
  };

  const handleHeightChange = (val) => {
    const h = Number(val);
    setHeight(h);
    setPieceH(Number((h / rows).toFixed(1)));
  };

  const handleColsChange = (val) => {
    const c = Math.max(2, Math.min(30, Number(val)));
    setCols(c);
    if (dimMode === 'total') {
      setPieceW(Number((width / c).toFixed(1)));
    } else {
      setWidth(Number((c * pieceW).toFixed(1)));
    }
  };

  const handleRowsChange = (val) => {
    const r = Math.max(2, Math.min(30, Number(val)));
    setRows(r);
    if (dimMode === 'total') {
      setPieceH(Number((height / r).toFixed(1)));
    } else {
      setHeight(Number((r * pieceH).toFixed(1)));
    }
  };

  const handlePieceWChange = (val) => {
    const pw = Number(val);
    setPieceW(pw);
    setWidth(Number((cols * pw).toFixed(1)));
  };

  const handlePieceHChange = (val) => {
    const ph = Number(val);
    setPieceH(ph);
    setHeight(Number((rows * ph).toFixed(1)));
  };

  // Presets
  const applyPreset = (presetKey) => {
    if (presetKey === 'mini-kids') {
      setWidth(120);
      setHeight(120);
      setCols(3);
      setRows(3);
      setPieceW(40);
      setPieceH(40);
      setTabSize(0.28);
      setNeckWidth(0.12);
      setHeadWidth(0.22);
      setJitter(0.02);
      setCutMode('grid');
      setIncludeFrame(true);
      setFrameMargin(18);
      setFrameClearance(0.40);
      setFrameNotch(true);
      setNotchPosition('left');
      setLayoutMode('assembled');
    } else if (presetKey === 'standard-20') {
      setWidth(200);
      setHeight(150);
      setCols(5);
      setRows(4);
      setPieceW(40);
      setPieceH(37.5);
      setTabSize(0.22);
      setNeckWidth(0.09);
      setHeadWidth(0.16);
      setJitter(0.05);
      setCutMode('grid');
      setIncludeFrame(false);
    } else if (presetKey === 'photo-postcard') {
      setWidth(180);
      setHeight(120);
      setCols(6);
      setRows(4);
      setPieceW(30);
      setPieceH(30);
      setTabSize(0.22);
      setNeckWidth(0.09);
      setHeadWidth(0.16);
      setJitter(0.06);
      setCutMode('grid');
      setIncludeFrame(true);
      setFrameMargin(15);
      setFrameClearance(0.35);
      setFrameNotch(true);
      setLayoutMode('assembled');
    } else if (presetKey === 'square-challenge') {
      setWidth(240);
      setHeight(240);
      setCols(8);
      setRows(8);
      setPieceW(30);
      setPieceH(30);
      setTabSize(0.20);
      setNeckWidth(0.08);
      setHeadWidth(0.15);
      setJitter(0.08);
      setCutMode('grid');
      setIncludeFrame(false);
    } else if (presetKey === 'exploded-pieces') {
      setWidth(160);
      setHeight(120);
      setCols(4);
      setRows(3);
      setPieceW(40);
      setPieceH(40);
      setTabSize(0.24);
      setNeckWidth(0.10);
      setHeadWidth(0.18);
      setJitter(0.04);
      setCutMode('pieces');
      setKerf(0.15);
      setPieceSpacing(6);
      setIncludeFrame(false);
    }
  };

  const randomizeSeed = () => {
    setSeed(Math.floor(Math.random() * 90000) + 10000);
  };

  // Generate puzzle geometry
  const puzzleData = useMemo(() => {
    return generatePuzzleGeometry({
      width,
      height,
      cols,
      rows,
      tabSize,
      neckWidth,
      headWidth,
      jitter,
      seed,
      kerf,
      cutMode,
      pieceSpacing,
      includeFrame,
      frameMargin,
      frameClearance,
      frameNotch,
      notchPosition,
      layoutMode,
    });
  }, [
    width,
    height,
    cols,
    rows,
    tabSize,
    neckWidth,
    headWidth,
    jitter,
    seed,
    kerf,
    cutMode,
    pieceSpacing,
    includeFrame,
    frameMargin,
    frameClearance,
    frameNotch,
    notchPosition,
    layoutMode,
  ]);

  // Export generators
  const getSvgString = () => {
    const { svgPaths, pieces, dimensions } = puzzleData;
    let pathsXml = '';

    // Cut Paths
    pathsXml += `  <g id="puzzle-cuts" class="cut">\n`;
    for (const p of svgPaths) {
      pathsXml += `    <path d="${p.d}" id="${p.id}" class="cut" />\n`;
    }
    pathsXml += `  </g>\n`;

    // Optional Engraved Piece Numbers
    if (engraveNumbers && pieces && pieces.length > 0) {
      pathsXml += `  <g id="puzzle-engrave-numbers" class="engrave">\n`;
      let num = 1;
      for (const piece of pieces) {
        let posX = piece.center[0];
        let posY = piece.center[1];
        const isSeparated = includeFrame && (layoutMode === 'separated' || cutMode === 'pieces');
        const isAssembled = includeFrame && layoutMode === 'assembled' && cutMode !== 'pieces';
        if (isAssembled) {
          posX += frameMargin + frameClearance;
          posY += frameMargin + frameClearance;
        } else if (isSeparated) {
          posX += (puzzleData.frame.outerWidth + 15);
        }
        if (cutMode === 'pieces') {
          posX += piece.col * pieceSpacing;
          posY += piece.row * pieceSpacing;
        }
        pathsXml += `    <text x="${posX.toFixed(2)}" y="${posY.toFixed(2)}" font-family="monospace" font-size="3" text-anchor="middle" dominant-baseline="middle" class="engrave">${num}</text>\n`;
        num++;
      }
      pathsXml += `  </g>\n`;
    }

    return buildLaserSvgDocument({
      widthMm: dimensions.totalWidthMm,
      heightMm: dimensions.totalHeightMm,
      contentXml: pathsXml,
      title: `Puzzle_${cols}x${rows}_${dimensions.puzzleWidthMm}x${dimensions.puzzleHeightMm}mm`,
      description: `Jigsaw Puzzle Generator - ${dimensions.pieceCount} pieces, Mode: ${cutMode}, Kerf: ${kerf}mm`,
    });
  };

  const getDxfString = () => {
    const { dxfPolylines, dimensions } = puzzleData;
    const doc = new DxfDocument(dimensions.totalHeightMm);

    // Add all cut polylines
    for (const poly of dxfPolylines) {
      doc.addPolyline(poly.points, poly.isClosed, poly.layer || 'CUT');
    }

    // Optional piece number centers (as small alignment markers in ENGRAVE)
    if (engraveNumbers && puzzleData.pieces) {
      let num = 1;
      for (const piece of puzzleData.pieces) {
        let posX = piece.center[0];
        let posY = piece.center[1];
        const isSeparated = includeFrame && (layoutMode === 'separated' || cutMode === 'pieces');
        const isAssembled = includeFrame && layoutMode === 'assembled' && cutMode !== 'pieces';
        if (isAssembled) {
          posX += frameMargin + frameClearance;
          posY += frameMargin + frameClearance;
        } else if (isSeparated) {
          posX += (puzzleData.frame.outerWidth + 15);
        }
        if (cutMode === 'pieces') {
          posX += piece.col * pieceSpacing;
          posY += piece.row * pieceSpacing;
        }
        // Small 1.5mm cross marker in ENGRAVE layer
        doc.addLine(posX - 0.75, posY, posX + 0.75, posY, 'ENGRAVE');
        doc.addLine(posX, posY - 0.75, posX, posY + 0.75, 'ENGRAVE');
        num++;
      }
    }

    return doc.buildDxf();
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-950 text-slate-100">
      {/* Central Interactive Viewport (2D SvgViewer or 3D Three.js Preview) */}
      <div className="flex-1 h-full relative flex flex-col overflow-hidden">
        {/* Dedicated Non-Overlapping 2D / 3D Top Bar */}
        <div className="shrink-0 bg-[#0b111b] border-b border-slate-800/90 px-3 py-2 flex flex-wrap items-center justify-between gap-2 z-20">
          <div className="flex items-center gap-2">
            <div className="flex bg-slate-950 border border-slate-700/80 rounded-xl p-0.5 shadow-inner">
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === '2d'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                {t('Plano 2D', '2D Plan')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === '3d'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                {t('Vista 3D', '3D View')}
              </button>
            </div>

            {viewMode === '2d' && (
              <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/80" />
                {t('Cambia a Vista 3D para previsualizar piezas extruidas y levantar piezas con clic', 'Switch to 3D View to inspect extruded pieces and click-to-lift')}
              </span>
            )}
          </div>

          {viewMode === '3d' && (
            <div className="flex flex-wrap items-center gap-2 bg-slate-950/90 border border-slate-800 rounded-xl px-3 py-1 shadow-inner text-[11px]">
              {/* Finish */}
              <div className="flex items-center gap-1">
                {[
                  { id: 'birch', label: t('Abedul', 'Birch') },
                  { id: 'walnut', label: t('Nogal', 'Walnut') },
                  { id: 'pastel', label: t('Color', 'Pastel') },
                  { id: 'acrylic', label: t('Acrílico', 'Acrylic') },
                  { id: 'photo', label: t('Foto', 'Photo') },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFinish3d(f.id)}
                    className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition ${
                      finish3d === f.id
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {finish3d === 'photo' && (
                <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
                  {EXAMPLE_IMAGES.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => setPhotoUrl(ex.src)}
                      className={`w-5 h-5 rounded overflow-hidden border cursor-pointer ${
                        photoUrl === ex.src ? 'border-emerald-400' : 'border-slate-700'
                      }`}
                      title={`${t(ex.shortName, ex.shortNameEn)} — ${t(ex.description, ex.descriptionEn)}`}
                    >
                      <img src={ex.src} alt={t(ex.shortName, ex.shortNameEn)} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              {/* Thickness */}
              <div className="flex items-center gap-1.5 border-l border-slate-800 pl-2 font-mono text-slate-300">
                <span className="text-slate-500">{t('Grosor:', 'Thickness:')}</span>
                <select
                  value={thicknessMm}
                  onChange={(e) => setThicknessMm(Number(e.target.value))}
                  className="bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-[11px] text-white"
                >
                  {[2, 3, 4, 5, 6].map((mm) => (
                    <option key={mm} value={mm}>{mm}mm</option>
                  ))}
                </select>
              </div>

              {/* Explode Slider */}
              <div className="flex items-center gap-1.5 border-l border-slate-800 pl-2">
                <span className="text-slate-400">{t('Separar', 'Explode')}</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={explode3d}
                  onChange={(e) => setExplode3d(Number(e.target.value))}
                  className="w-20 accent-emerald-400"
                />
              </div>

              <button
                type="button"
                onClick={() => setAutoRotate3d((v) => !v)}
                title={t('Auto-rotación 3D', '3D Auto-rotate')}
                className={`p-1 rounded cursor-pointer ${autoRotate3d ? 'text-emerald-400' : 'text-slate-400 hover:text-white'}`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${autoRotate3d ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleSave3dPng}
                title={t('Guardar captura PNG', 'Save PNG snapshot')}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
        {viewMode === '3d' ? (
          <PuzzleViewport3D
            ref={viewport3dRef}
            puzzleData={puzzleData}
            thicknessMm={thicknessMm}
            explode={explode3d}
            finishId={finish3d}
            photoUrl={photoUrl}
            autoRotate={autoRotate3d}
          />
        ) : (
        <SvgViewer
          widthMm={puzzleData.dimensions.totalWidthMm}
          heightMm={puzzleData.dimensions.totalHeightMm}
          title={t(`Puzzle Paramétrico (${cols}×${rows} piezas)`, `Parametric Puzzle (${cols}×${rows} pieces)`)}
          onExport={() => setIsExportOpen(true)}
          kerf={kerf}
        >
          {/* Render Puzzle SVG Geometries */}
          <g id="puzzle-scene">
            {puzzleData.svgPaths.map((p) => (
              <path
                key={p.id}
                d={p.d}
                fill={p.fill || 'none'}
                stroke={p.stroke || '#3b82f6'}
                strokeWidth={p.strokeWidth || 0.35}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Engraved Piece Numbers Preview */}
            {engraveNumbers && puzzleData.pieces && (
              <g id="engraved-numbers">
                {puzzleData.pieces.map((piece, idx) => {
                  let posX = piece.center[0];
                  let posY = piece.center[1];
                  const isSeparated = includeFrame && (layoutMode === 'separated' || cutMode === 'pieces');
                  const isAssembled = includeFrame && layoutMode === 'assembled' && cutMode !== 'pieces';
                  if (isAssembled) {
                    posX += frameMargin + frameClearance;
                    posY += frameMargin + frameClearance;
                  } else if (isSeparated) {
                    posX += (puzzleData.frame.outerWidth + 15);
                  }
                  if (cutMode === 'pieces') {
                    posX += piece.col * pieceSpacing;
                    posY += piece.row * pieceSpacing;
                  }
                  return (
                    <text
                      key={`num-${idx}`}
                      x={posX}
                      y={posY}
                      fill="#ef4444"
                      fontSize={Math.max(2.5, Math.min(pieceW, pieceH) * 0.18)}
                      fontFamily="monospace"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      opacity="0.85"
                    >
                      {idx + 1}
                    </text>
                  );
                })}
              </g>
            )}
          </g>
        </SvgViewer>
        )}
        </div>
      </div>

      {/* Right Sidebar Controls Panel */}
      <div className="w-96 h-full bg-slate-900 border-l border-slate-800 flex flex-col shrink-0 shadow-2xl z-10 overflow-y-auto">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/60 sticky top-0 z-20 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-600/20 text-blue-400 rounded-lg border border-blue-500/30">
              <Puzzle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm text-white">Puzzle Generator</h2>
              <p className="text-[11px] text-slate-400">{t('Rompecabezas 2D / 3D para Corte Láser', '2D / 3D Jigsaw Puzzles for Laser Cutting')}</p>
            </div>
          </div>
          <button
            onClick={() => setIsExportOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-semibold rounded-lg shadow-lg shadow-blue-950/40 transition-all"
            title={t('Exportar archivo SVG / DXF', 'Export SVG / DXF file')}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('Exportar', 'Export')}</span>
          </button>
        </div>

        <div className="p-4 space-y-5 text-xs">
          {/* Quick 2D / 3D Mode Selector */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950/80 border border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                viewMode === '2d'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {t('Plano 2D', '2D Plan')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                viewMode === '3d'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              {t('Vista 3D', '3D View')}
            </button>
          </div>
          {/* Quick Presets */}
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-slate-300 uppercase tracking-wider text-[10px] mb-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{t('Plantillas Rápidas (Presets)', 'Quick Templates (Presets)')}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => applyPreset('standard-20')}
                className="p-2 bg-slate-800/60 hover:bg-slate-700/70 border border-slate-700/60 rounded-lg text-left transition-all group"
              >
                <div className="font-semibold text-slate-200 group-hover:text-blue-400">{t('Estándar 20p', 'Standard 20pc')}</div>
                <div className="text-[10px] text-slate-400">5×4 (200×150 mm)</div>
              </button>
              <button
                onClick={() => applyPreset('mini-kids')}
                className="p-2 bg-slate-800/60 hover:bg-slate-700/70 border border-slate-700/60 rounded-lg text-left transition-all group"
              >
                <div className="font-semibold text-slate-200 group-hover:text-blue-400">{t('Mini Infantil 9p', 'Mini Kids 9pc')}</div>
                <div className="text-[10px] text-slate-400">{t('3×3 + Marco bandeja', '3×3 + Container tray')}</div>
              </button>
              <button
                onClick={() => applyPreset('photo-postcard')}
                className="p-2 bg-slate-800/60 hover:bg-slate-700/70 border border-slate-700/60 rounded-lg text-left transition-all group"
              >
                <div className="font-semibold text-slate-200 group-hover:text-blue-400">{t('Postal 24p', 'Postcard 24pc')}</div>
                <div className="text-[10px] text-slate-400">6×4 (180×120 mm)</div>
              </button>
              <button
                onClick={() => applyPreset('square-challenge')}
                className="p-2 bg-slate-800/60 hover:bg-slate-700/70 border border-slate-700/60 rounded-lg text-left transition-all group"
              >
                <div className="font-semibold text-slate-200 group-hover:text-blue-400">{t('Reto 64p', 'Challenge 64pc')}</div>
                <div className="text-[10px] text-slate-400">8×8 (240×240 mm)</div>
              </button>
            </div>
          </div>

          {/* Section: Dimensions & Grid */}
          <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/80 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Ruler className="w-3.5 h-3.5 text-blue-400" />
                <span>{t('Dimensiones y Rejilla', 'Dimensions & Grid')}</span>
              </div>
              {/* Toggle Total vs Piece */}
              <div className="flex bg-slate-900 border border-slate-700/70 rounded-md p-0.5 text-[10px]">
                <button
                  onClick={() => setDimMode('total')}
                  className={`px-2 py-0.5 rounded transition-colors ${
                    dimMode === 'total' ? 'bg-blue-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t('Total', 'Total')}
                </button>
                <button
                  onClick={() => setDimMode('piece')}
                  className={`px-2 py-0.5 rounded transition-colors ${
                    dimMode === 'piece' ? 'bg-blue-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t('Por Pieza', 'Per Piece')}
                </button>
              </div>
            </div>

            {dimMode === 'total' ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                    <span>{t('Ancho Total', 'Total Width')}</span>
                    <span className="text-blue-400 font-mono font-bold">{width} mm</span>
                  </div>
                  <input
                    type="range"
                    min="60"
                    max="500"
                    step="5"
                    value={width}
                    onChange={(e) => handleWidthChange(e.target.value)}
                    className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                    <span>{t('Alto Total', 'Total Height')}</span>
                    <span className="text-blue-400 font-mono font-bold">{height} mm</span>
                  </div>
                  <input
                    type="range"
                    min="60"
                    max="400"
                    step="5"
                    value={height}
                    onChange={(e) => handleHeightChange(e.target.value)}
                    className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                    <span>{t('Ancho Pieza', 'Piece Width')}</span>
                    <span className="text-blue-400 font-mono font-bold">{pieceW} mm</span>
                  </div>
                  <input
                    type="range"
                    min="15"
                    max="80"
                    step="1"
                    value={pieceW}
                    onChange={(e) => handlePieceWChange(e.target.value)}
                    className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                    <span>{t('Alto Pieza', 'Piece Height')}</span>
                    <span className="text-blue-400 font-mono font-bold">{pieceH} mm</span>
                  </div>
                  <input
                    type="range"
                    min="15"
                    max="80"
                    step="1"
                    value={pieceH}
                    onChange={(e) => handlePieceHChange(e.target.value)}
                    className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* Grid Rows × Cols */}
            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-800/60">
              <div>
                <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                  <span>{t('Columnas (X)', 'Columns (X)')}</span>
                  <span className="text-cyan-400 font-mono font-bold">{cols}</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="20"
                  step="1"
                  value={cols}
                  onChange={(e) => handleColsChange(e.target.value)}
                  className="w-full accent-cyan-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                  <span>{t('Filas (Y)', 'Rows (Y)')}</span>
                  <span className="text-cyan-400 font-mono font-bold">{rows}</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="20"
                  step="1"
                  value={rows}
                  onChange={(e) => handleRowsChange(e.target.value)}
                  className="w-full accent-cyan-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
            </div>

            {/* Piece Summary Badge */}
            <div className="p-2 bg-slate-900/80 rounded-lg border border-slate-800 text-[11px] font-mono flex items-center justify-between text-slate-300">
              <span>{t('Total:', 'Total:')} <strong className="text-white">{puzzleData.dimensions.pieceCount} {t('piezas', 'pieces')}</strong></span>
              <span className="text-slate-400">({puzzleData.dimensions.pieceWidthMm} × {puzzleData.dimensions.pieceHeightMm} mm {t('c/u', 'each')})</span>
            </div>
          </div>

          {/* Section: Tab / Joint Styling */}
          <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/80 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Sliders className="w-3.5 h-3.5 text-blue-400" />
                <span>{t('Morfología de Encajes (Tabs)', 'Interlocking Tab Morphology')}</span>
              </div>
              <button
                onClick={randomizeSeed}
                className="flex items-center gap-1 text-[10px] text-cyan-400 hover:text-cyan-300 bg-cyan-950/40 border border-cyan-800/60 px-2 py-0.5 rounded transition-colors"
                title={t('Aleatorizar orientación y sutiles variaciones', 'Randomize tab orientation and subtle variations')}
              >
                <RefreshCw className="w-3 h-3" />
                <span>{t('Variar', 'Shuffle')}</span>
              </button>
            </div>

            <div>
              <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                <span>{t('Altura del Encaje (Tab Size)', 'Tab Height (Tab Size)')}</span>
                <span className="text-slate-300 font-mono">{Math.round(tabSize * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.15"
                max="0.32"
                step="0.01"
                value={tabSize}
                onChange={(e) => setTabSize(Number(e.target.value))}
                className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                  <span>{t('Anchura Cuello', 'Neck Width')}</span>
                  <span className="text-slate-300 font-mono">{Math.round(neckWidth * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.07"
                  max="0.14"
                  step="0.01"
                  value={neckWidth}
                  onChange={(e) => setNeckWidth(Number(e.target.value))}
                  className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                  <span>{t('Anchura Cabeza', 'Head Width')}</span>
                  <span className="text-slate-300 font-mono">{Math.round(headWidth * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.13"
                  max="0.25"
                  step="0.01"
                  value={headWidth}
                  onChange={(e) => setHeadWidth(Number(e.target.value))}
                  className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                  <span>{t('Asimetría Orgánica', 'Organic Jitter')}</span>
                  <span className="text-slate-300 font-mono">{Math.round(jitter * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="0.15"
                  step="0.01"
                  value={jitter}
                  onChange={(e) => setJitter(Number(e.target.value))}
                  className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                  <span>{t('Semilla (Seed)', 'Seed')}</span>
                  <span className="text-slate-300 font-mono">#{seed}</span>
                </div>
                <input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(Number(e.target.value) || 1)}
                  className="w-full bg-slate-900 border border-slate-700/80 rounded px-2 py-1 text-slate-200 text-xs font-mono outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Section: Cut Mode & Laser Kerf */}
          <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/80 space-y-3.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Scissors className="w-3.5 h-3.5 text-blue-400" />
              <span>{t('Modo de Corte y Compensación de Kerf', 'Cut Mode & Kerf Compensation')}</span>
            </div>

            {/* Mode Selector Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-lg text-center">
              <button
                onClick={() => handleCutModeChange('grid')}
                className={`py-1.5 px-2 rounded-md font-medium text-[11px] transition-all ${
                  cutMode === 'grid'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t('Líneas Compartidas', 'Shared Lines')}
              </button>
              <button
                onClick={() => handleCutModeChange('pieces')}
                className={`py-1.5 px-2 rounded-md font-medium text-[11px] transition-all ${
                  cutMode === 'pieces'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t('Piezas Separadas', 'Separate Pieces')}
              </button>
            </div>

            {cutMode === 'grid' ? (
              <p className="text-[11px] text-slate-400 leading-relaxed bg-slate-900/50 p-2 rounded-lg border border-slate-800/80">
                ⚡ <strong>{t('Modo A (Recomendado):', 'Mode A (Recommended):')}</strong> {t('Cada arista interna se corta exactamente 1 vez. Máxima velocidad de corte láser y cero desperdicio de material.', 'Each internal edge is cut exactly once. Maximum laser cutting speed and zero material waste.')}
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-[11px] text-slate-400 leading-relaxed bg-slate-900/50 p-2 rounded-lg border border-slate-800/80">
                  🧩 <strong>{t('Modo B (Despiece):', 'Mode B (Exploded):')}</strong> {t('Cada pieza es un trazado cerrado con compensación de sangría (+Kerf/2) para ajuste con fricción (press-fit).', 'Each piece is a closed path with kerf compensation (+Kerf/2) for a snug press-fit.')}
                </p>
                <div>
                  <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                    <span>{t('Separación entre piezas', 'Piece spacing')}</span>
                    <span className="text-cyan-400 font-mono font-bold">{pieceSpacing} mm</span>
                  </div>
                  <input
                    type="range"
                    min="2"
                    max="15"
                    step="1"
                    value={pieceSpacing}
                    onChange={(e) => setPieceSpacing(Number(e.target.value))}
                    className="w-full accent-cyan-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* Kerf slider */}
            <div>
              <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                <span>{t('Compensación de Kerf (Sangría)', 'Kerf Compensation')}</span>
                <span className="text-amber-400 font-mono font-bold">{kerf.toFixed(2)} mm</span>
              </div>
              <input
                type="range"
                min="0.00"
                max="0.40"
                step="0.01"
                value={kerf}
                onChange={(e) => setKerf(Number(e.target.value))}
                className="w-full accent-amber-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                <span>{t('0.00 (Teórico)', '0.00 (Theoretical)')}</span>
                <span>{t('0.15 (Láser CO2 estándar)', '0.15 (Standard CO2 laser)')}</span>
                <span>{t('0.40 (Holgura alta)', '0.40 (High clearance)')}</span>
              </div>
            </div>

            {/* Engrave numbers switch */}
            <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
              <span className="text-slate-300 text-[11px]">{t('Grabar números guía en piezas', 'Engrave guide numbers on pieces')}</span>
              <input
                type="checkbox"
                checked={engraveNumbers}
                onChange={(e) => setEngraveNumbers(e.target.checked)}
                className="w-4 h-4 accent-red-500 cursor-pointer rounded"
              />
            </div>
          </div>

          {/* Section: Perimeter Container Tray / Frame */}
          <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/80 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Bookmark className="w-3.5 h-3.5 text-blue-400" />
                <span>{t('Marco Bandeja Contenedora', 'Container Tray Frame')}</span>
              </div>
              <input
                type="checkbox"
                checked={includeFrame}
                onChange={(e) => setIncludeFrame(e.target.checked)}
                className="w-4 h-4 accent-blue-500 cursor-pointer rounded"
              />
            </div>

            {includeFrame && (
              <div className="space-y-3 pt-1 border-t border-slate-800/60">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                      <span>{t('Margen Marco', 'Frame Margin')}</span>
                      <span className="text-blue-400 font-mono">{frameMargin} mm</span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="40"
                      step="2"
                      value={frameMargin}
                      onChange={(e) => setFrameMargin(Number(e.target.value))}
                      className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1 text-[11px]">
                      <span>{t('Holgura Montaje', 'Assembly Clearance')}</span>
                      <span className="text-blue-400 font-mono">{frameClearance.toFixed(2)} mm</span>
                    </div>
                    <input
                      type="range"
                      min="0.10"
                      max="0.80"
                      step="0.05"
                      value={frameClearance}
                      onChange={(e) => setFrameClearance(Number(e.target.value))}
                      className="w-full accent-blue-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>

                {/* Finger push notch */}
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 text-[11px]">{t('Muesca para dedo (extracción fácil)', 'Thumb notch (easy removal)')}</span>
                  <input
                    type="checkbox"
                    checked={frameNotch}
                    onChange={(e) => setFrameNotch(e.target.checked)}
                    className="w-4 h-4 accent-blue-500 cursor-pointer rounded"
                  />
                </div>

                {frameNotch && (
                  <div className="flex items-center justify-between bg-slate-900/60 p-2 rounded-lg border border-slate-800 text-[11px]">
                    <span className="text-slate-400">{t('Posición muesca:', 'Notch position:')}</span>
                    <div className="flex gap-2">
                      {['left', 'bottom', 'right'].map((pos) => (
                        <button
                          key={pos}
                          onClick={() => setNotchPosition(pos)}
                          className={`px-2 py-0.5 rounded capitalize ${
                            notchPosition === pos ? 'bg-blue-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {pos === 'left' ? t('Izq.', 'Left') : pos === 'bottom' ? t('Abajo', 'Bottom') : t('Der.', 'Right')}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Layout Mode */}
                <div className="flex items-center justify-between bg-slate-900/60 p-2 rounded-lg border border-slate-800 text-[11px]">
                  <span className="text-slate-400">{t('Disposición:', 'Layout:')}</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setLayoutMode('assembled')}
                      disabled={cutMode === 'pieces'}
                      className={`px-2 py-0.5 rounded transition-colors ${
                        cutMode === 'pieces'
                          ? 'opacity-40 cursor-not-allowed text-slate-500'
                          : layoutMode === 'assembled'
                          ? 'bg-blue-600 text-white font-medium'
                          : 'text-slate-400 hover:text-white'
                      }`}
                      title={cutMode === 'pieces' ? t('No disponible en piezas separadas (evita solapamiento con el marco)', 'Not available in separate pieces mode (prevents overlap with frame)') : t('Montar puzzle en bandeja', 'Assemble puzzle inside tray')}
                    >
                      {t('Montado', 'Assembled')}
                    </button>
                    <button
                      onClick={() => setLayoutMode('separated')}
                      className={`px-2 py-0.5 rounded transition-colors ${
                        layoutMode === 'separated' || cutMode === 'pieces'
                          ? 'bg-blue-600 text-white font-medium'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t('Separado', 'Separated')}
                    </button>
                  </div>
                </div>
                {cutMode === 'pieces' && (
                  <p className="text-[10px] text-amber-400/90 leading-tight">
                    {t('* En piezas separadas, la bandeja contenedora se dispone al lado para evitar solapamientos con las piezas expandidas.', '* In separate pieces mode, the container tray is placed alongside to prevent overlap with expanded pieces.')}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Section: Fabrication & Cut Metrics */}
          <div className="bg-slate-950/70 p-3.5 rounded-xl border border-slate-800 space-y-2 text-[11px] font-mono">
            <div className="flex items-center gap-1.5 font-bold text-slate-300 text-xs mb-1">
              <Info className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t('Resumen de Fabricación', 'Fabrication Summary')}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>{t('Área total de plancha:', 'Total sheet area:')}</span>
              <span className="text-cyan-400 font-bold">{puzzleData.dimensions.totalWidthMm} × {puzzleData.dimensions.totalHeightMm} mm</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>{t('Longitud total de corte:', 'Total cut length:')}</span>
              <span className="text-emerald-400 font-bold">{puzzleData.dimensions.totalCutLengthM} m</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>{t('Tiempo est. de corte (@30mm/s):', 'Est. cut time (@30mm/s):')}</span>
              <span className="text-slate-200">~{puzzleData.dimensions.estimatedCutTimeSec} s</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>{t('Vértices generados (DXF):', 'Generated vertices (DXF):')}</span>
              <span className="text-slate-200">{puzzleData.dimensions.vertexCount} pts</span>
            </div>
          </div>
        </div>
      </div>

      {/* Universal Laser Export Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        defaultFilename={`puzzle_${cols}x${rows}_${puzzleData.dimensions.puzzleWidthMm}x${puzzleData.dimensions.puzzleHeightMm}mm`}
        widthMm={puzzleData.dimensions.totalWidthMm}
        heightMm={puzzleData.dimensions.totalHeightMm}
        getSvgString={getSvgString}
        getDxfString={getDxfString}
      />
    </div>
  );
}
