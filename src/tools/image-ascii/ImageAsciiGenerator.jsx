import React, { useState, useEffect, useRef, useMemo } from 'react';
import SvgViewer from '../../components/viewer/SvgViewer';
import ExportModal from '../../components/export/ExportModal';
import { processImageToGrid, CHARACTER_RAMPS } from './asciiRasterLogic';
import { DxfDocument } from '../../utils/dxfExporter';
import { buildLaserSvgDocument } from '../../utils/svgExporter';
import { EXAMPLE_IMAGES } from '../../utils/exampleImages';
import { useI18n } from '../../i18n/I18nContext';
import { 
  Upload, 
  Terminal, 
  CircleDot, 
  Sliders, 
  Sun, 
  Contrast, 
  RotateCcw, 
  Layers, 
  Sparkles, 
  Download,
  Image as ImageIcon,
  Check
} from 'lucide-react';

export default function ImageAsciiGenerator() {
  const { t, lang } = useI18n();
  const defaultSample = EXAMPLE_IMAGES.find((img) => img.id === 'steve-jobs') || EXAMPLE_IMAGES[0];
  const [activeExampleId, setActiveExampleId] = useState(defaultSample.id);
  const [imageSrc, setImageSrc] = useState(defaultSample.src);
  const [loadedImage, setLoadedImage] = useState(null);

  // Settings
  const [mode, setMode] = useState('ascii'); // 'ascii' | 'dots' | 'blocks'
  const [cols, setCols] = useState(60);
  const [physicalWidthMm, setPhysicalWidthMm] = useState(120);
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(25);
  const [invert, setInvert] = useState(false);
  const [selectedRamp, setSelectedRamp] = useState('standard');
  const [customRampText, setCustomRampText] = useState('@%#*+=-:. ');
  const [minDotRadius, setMinDotRadius] = useState(0.2); // mm, filter out tiny dots
  const [includeCutFrame, setIncludeCutFrame] = useState(true);
  const [frameCornerRadius, setFrameCornerRadius] = useState(4);
  const [frameMargin, setFrameMargin] = useState(6);

  const [isExportOpen, setIsExportOpen] = useState(false);
  const fileInputRef = useRef(null);

  // Select real example image
  const handleSelectExample = (example) => {
    setActiveExampleId(example.id);
    setImageSrc(example.src);
  };

  // When imageSrc changes, create Image object
  useEffect(() => {
    if (!imageSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setLoadedImage(img);
    img.src = imageSrc;
  }, [imageSrc]);

  // Handle file upload
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setActiveExampleId(null);
      setImageSrc(event.target?.result);
    };
    reader.readAsDataURL(file);
  };

  // Determine active character ramp
  const activeRamp = useMemo(() => {
    if (mode === 'blocks') return CHARACTER_RAMPS.blocks;
    if (selectedRamp === 'custom') return customRampText || '@ ';
    return CHARACTER_RAMPS[selectedRamp] || CHARACTER_RAMPS.standard;
  }, [mode, selectedRamp, customRampText]);

  // Process image into grid
  const rasterResult = useMemo(() => {
    if (!loadedImage) return null;
    return processImageToGrid({
      imageElement: loadedImage,
      cols,
      physicalWidthMm,
      brightness,
      contrast,
      invert,
      characterRamp: activeRamp,
      mode,
    });
  }, [
    loadedImage,
    cols,
    physicalWidthMm,
    brightness,
    contrast,
    invert,
    activeRamp,
    mode,
  ]);

  // Frame dimensions
  const totalWidthMm = useMemo(() => {
    if (!rasterResult) return 100;
    return includeCutFrame ? rasterResult.physicalWidthMm + frameMargin * 2 : rasterResult.physicalWidthMm;
  }, [rasterResult, includeCutFrame, frameMargin]);

  const totalHeightMm = useMemo(() => {
    if (!rasterResult) return 100;
    return includeCutFrame ? rasterResult.physicalHeightMm + frameMargin * 2 : rasterResult.physicalHeightMm;
  }, [rasterResult, includeCutFrame, frameMargin]);

  // Flattened elements for quick rendering
  const elements = useMemo(() => {
    if (!rasterResult) return { dots: [], texts: [] };
    const dots = [];
    const texts = [];
    const offsetX = includeCutFrame ? frameMargin : 0;
    const offsetY = includeCutFrame ? frameMargin : 0;

    for (let r = 0; r < rasterResult.gridData.length; r++) {
      const row = rasterResult.gridData[r];
      let rowString = '';
      let rowStartX = row[0]?.xMm + offsetX;
      let rowY = row[0]?.yMm + offsetY;

      for (let c = 0; c < row.length; c++) {
        const item = row[c];
        if (mode === 'dots') {
          if (item.dotRadiusMm >= minDotRadius) {
            dots.push({
              cx: item.xMm + offsetX,
              cy: item.yMm + offsetY,
              r: item.dotRadiusMm,
            });
          }
        } else {
          rowString += item.char;
        }
      }

      if (mode !== 'dots') {
        texts.push({
          text: rowString,
          x: offsetX,
          y: rowY,
          fontSizeMm: rasterResult.cellHeightMm * 0.95,
        });
      }
    }

    return { dots, texts };
  }, [rasterResult, mode, minDotRadius, includeCutFrame, frameMargin]);

  // SVG Export string generator
  const getSvgString = () => {
    if (!rasterResult) return '';
    let xml = '';

    // Outer Cut Frame
    if (includeCutFrame) {
      xml += `<rect x="0" y="0" width="${totalWidthMm}" height="${totalHeightMm}" rx="${frameCornerRadius}" class="cut" />\n`;
    }

    // Halftone dots or ASCII texts
    if (mode === 'dots') {
      xml += `<g id="halftone-dots" class="engrave" fill="#ef4444">\n`;
      for (const dot of elements.dots) {
        xml += `  <circle cx="${dot.cx.toFixed(3)}" cy="${dot.cy.toFixed(3)}" r="${dot.r.toFixed(3)}" />\n`;
      }
      xml += `</g>\n`;
    } else {
      xml += `<g id="ascii-lines" class="engrave" fill="#ef4444" font-family="monospace" xml:space="preserve">\n`;
      for (const item of elements.texts) {
        // Escape special XML characters
        const safeText = item.text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        xml += `  <text x="${item.x.toFixed(3)}" y="${item.y.toFixed(3)}" font-size="${item.fontSizeMm.toFixed(3)}">${safeText}</text>\n`;
      }
      xml += `</g>\n`;
    }

    return buildLaserSvgDocument({
      widthMm: Math.round(totalWidthMm),
      heightMm: Math.round(totalHeightMm),
      contentXml: xml,
      title: `Laser_Raster_Art_${mode.toUpperCase()}`,
      description: `Laser Kit - Image to ${mode.toUpperCase()} Art Generator`,
    });
  };

  // DXF Export generator
  const getDxfString = () => {
    if (!rasterResult) return '';
    const doc = new DxfDocument(totalHeightMm);

    // Frame cut
    if (includeCutFrame) {
      doc.addRect(0, 0, totalWidthMm, totalHeightMm, 'CUT');
    }

    // Entities
    if (mode === 'dots') {
      for (const dot of elements.dots) {
        doc.addCircle(dot.cx, dot.cy, dot.r, 'ENGRAVE');
      }
    } else {
      // In DXF, output dots or horizontal scan tracks
      // For ASCII text in DXF, we can sample character locations as engrave marks
      for (const item of elements.texts) {
        // Approximate baseline score line or engrave points
        doc.addLine(item.x, item.y, item.x + rasterResult.physicalWidthMm, item.y, 'SCORE');
      }
    }

    return doc.buildDxf();
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-950">
      {/* Central SVG Viewer */}
      <div className="flex-1 h-full relative">
        <SvgViewer
          widthMm={Math.round(totalWidthMm)}
          heightMm={Math.round(totalHeightMm)}
          title={t(`Grabado Raster Art (${mode.toUpperCase()})`, `Raster Art Engraving (${mode.toUpperCase()})`)}
          onExport={() => setIsExportOpen(true)}
        >
          {/* Outer Cut Frame */}
          {includeCutFrame && (
            <rect
              x="0"
              y="0"
              width={totalWidthMm}
              height={totalHeightMm}
              rx={frameCornerRadius}
              fill="rgba(30, 41, 59, 0.4)"
              stroke="#3b82f6"
              strokeWidth="0.4"
            />
          )}

          {/* Dot Matrix Mode */}
          {mode === 'dots' && (
            <g id="viewer-dots">
              {elements.dots.map((dot, idx) => (
                <circle
                  key={idx}
                  cx={dot.cx}
                  cy={dot.cy}
                  r={dot.r}
                  fill="#ef4444"
                  stroke="none"
                />
              ))}
            </g>
          )}

          {/* ASCII Text Mode */}
          {mode !== 'dots' && (
            <g id="viewer-ascii">
              {elements.texts.map((item, idx) => (
                <text
                  key={idx}
                  x={item.x}
                  y={item.y}
                  fill="#ef4444"
                  fontSize={item.fontSizeMm}
                  fontFamily="monospace"
                  letterSpacing="0.05px"
                  dominantBaseline="central"
                >
                  {item.text}
                </text>
              ))}
            </g>
          )}
        </SvgViewer>
      </div>

      {/* Right Parameters Sidebar */}
      <div className="w-96 h-full bg-slate-900 border-l border-slate-800 flex flex-col z-30 shadow-2xl overflow-y-auto">
        <div className="p-4 border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5 text-cyan-400" />
            <h2 className="font-bold text-sm text-white">Image to ASCII & Raster Art</h2>
          </div>
          <button
            onClick={() => setIsExportOpen(true)}
            className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold shadow transition-all"
          >
            {t('Exportar', 'Export')}
          </button>
        </div>

        <div className="p-4 space-y-6 text-xs text-slate-300">
          {/* Image Upload Button */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              {t('Imagen de Origen', 'Source Image')}
            </label>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept="image/*"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 border-dashed rounded-xl text-slate-300 hover:text-white transition-all group"
            >
              <Upload className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform" />
              <span className="font-medium">{t('Subir Imagen (PNG, JPG, SVG)', 'Upload Image (PNG, JPG, SVG)')}</span>
            </button>

            {/* Real Example Images */}
            <div className="mt-3">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                {t('Imágenes de ejemplo', 'Example images')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {EXAMPLE_IMAGES.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => handleSelectExample(ex)}
                    title={t(ex.description, ex.descriptionEn)}
                    className={`rounded-lg overflow-hidden border transition cursor-pointer flex flex-col bg-slate-950 ${
                      activeExampleId === ex.id
                        ? 'border-cyan-400 ring-1 ring-cyan-400/50'
                        : 'border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <img
                      src={ex.src}
                      alt={t(ex.shortName, ex.shortNameEn)}
                      className="w-full h-14 object-cover object-top bg-white"
                    />
                    <span className="text-[10px] text-center py-0.5 text-slate-300 truncate px-1">
                      {t(ex.shortName, ex.shortNameEn)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Mode Selector */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              {t('Estilo de Vectorizado', 'Vectorization Style')}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => setMode('ascii')}
                className={`py-2 px-2 rounded-xl border text-center transition-all ${
                  mode === 'ascii'
                    ? 'bg-cyan-500/20 border-cyan-500 text-white font-semibold'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-mono font-bold">ASCII</div>
                <div className="text-[10px] text-slate-400">{t('Texto retro', 'Retro text')}</div>
              </button>

              <button
                onClick={() => setMode('dots')}
                className={`py-2 px-2 rounded-xl border text-center transition-all ${
                  mode === 'dots'
                    ? 'bg-cyan-500/20 border-cyan-500 text-white font-semibold'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-mono font-bold">Halftone</div>
                <div className="text-[10px] text-slate-400">{t('Puntos variable', 'Variable dots')}</div>
              </button>

              <button
                onClick={() => setMode('blocks')}
                className={`py-2 px-2 rounded-xl border text-center transition-all ${
                  mode === 'blocks'
                    ? 'bg-cyan-500/20 border-cyan-500 text-white font-semibold'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-mono font-bold">{t('Bloques', 'Blocks')}</div>
                <div className="text-[10px] text-slate-400">{t('Mallas █▓▒░', 'Shades █▓▒░')}</div>
              </button>
            </div>
          </div>

          {/* Density & Dimensions */}
          <div className="space-y-3 p-3 bg-slate-950/70 border border-slate-800 rounded-xl">
            <span className="font-bold text-white uppercase text-[10px] tracking-wider block">
              {t('Resolución & Dimensiones Físicas', 'Resolution & Physical Dimensions')}
            </span>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">{t('Densidad (Columnas):', 'Density (Columns):')}</span>
                <span className="text-cyan-400 font-mono font-bold">{cols} cols</span>
              </div>
              <input
                type="range"
                min="20"
                max="120"
                value={cols}
                onChange={(e) => setCols(parseInt(e.target.value) || 20)}
                className="w-full accent-cyan-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>{t('Rápido (30)', 'Fast (30)')}</span>
                <span>{t('Óptimo (60)', 'Optimal (60)')}</span>
                <span>{t('Fino (100)', 'Fine (100)')}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">{t('Ancho físico de grabado:', 'Physical engraving width:')}</span>
                <span className="text-white font-mono font-bold">{physicalWidthMm} mm</span>
              </div>
              <input
                type="range"
                min="30"
                max="400"
                step="5"
                value={physicalWidthMm}
                onChange={(e) => setPhysicalWidthMm(parseInt(e.target.value) || 30)}
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>

            {rasterResult && (
              <div className="flex justify-between text-[11px] pt-1 border-t border-slate-800">
                <span className="text-slate-400">{t('Alto resultante:', 'Resulting height:')}</span>
                <span className="text-amber-400 font-mono font-bold">
                  {rasterResult.physicalHeightMm} mm ({rasterResult.rows} {t('filas', 'rows')})
                </span>
              </div>
            )}
          </div>

          {/* Image Adjustments */}
          <div className="space-y-3">
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {t('Ajustes de Imagen Láser', 'Laser Image Adjustments')}
            </label>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">{t('Brillo:', 'Brightness:')}</span>
                <span className="text-white font-mono">{brightness > 0 ? `+${brightness}` : brightness}%</span>
              </div>
              <input
                type="range"
                min="-80"
                max="80"
                value={brightness}
                onChange={(e) => setBrightness(parseInt(e.target.value) || 0)}
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">{t('Contraste:', 'Contrast:')}</span>
                <span className="text-white font-mono">{contrast > 0 ? `+${contrast}` : contrast}%</span>
              </div>
              <input
                type="range"
                min="-60"
                max="80"
                value={contrast}
                onChange={(e) => setContrast(parseInt(e.target.value) || 0)}
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>

            <div className="pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={invert}
                  onChange={(e) => setInvert(e.target.checked)}
                  className="accent-cyan-500 rounded"
                />
                <span className="text-slate-200">
                  {t(
                    'Invertir blanco/negro (pizarra, metacrilato negro o metal pintado)',
                    'Invert black/white (slate, black acrylic, or painted metal)'
                  )}
                </span>
              </label>
            </div>
          </div>

          {/* Mode-specific settings */}
          {mode === 'dots' ? (
            <div className="space-y-2">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">{t('Radio mínimo de punto (filtro):', 'Min dot radius (filter):')}</span>
                <span className="text-cyan-400 font-mono">{minDotRadius} mm</span>
              </div>
              <input
                type="range"
                min="0.1"
                max="0.8"
                step="0.05"
                value={minDotRadius}
                onChange={(e) => setMinDotRadius(parseFloat(e.target.value))}
                className="w-full accent-cyan-500 cursor-pointer"
              />
              <div className="text-[10px] text-slate-500">
                {t(
                  'Evita micro-puntos que puedan quemar o manchar el material.',
                  'Prevents micro-dots that can scorch or smudge the material.'
                )}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                {t('Paleta de Caracteres (Ramp)', 'Character Palette (Ramp)')}
              </label>
              <div className="grid grid-cols-2 gap-1.5 mb-2">
                {[
                  { id: 'standard', label: 'Estándar (@%#*-.)', labelEn: 'Standard (@%#*-.)' },
                  { id: 'detailed', label: 'Alta Definición', labelEn: 'High Definition' },
                  { id: 'matrix', label: 'Matrix (0 y 1)', labelEn: 'Matrix (0 & 1)' },
                  { id: 'custom', label: 'Personalizado', labelEn: 'Custom' },
                ].map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setSelectedRamp(r.id)}
                    className={`py-1 px-2 rounded-lg text-left text-[11px] border transition-colors ${
                      selectedRamp === r.id
                        ? 'bg-cyan-500/20 border-cyan-500 text-white font-medium'
                        : 'bg-slate-800/40 border-slate-700/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t(r.label, r.labelEn)}
                  </button>
                ))}
              </div>
              {selectedRamp === 'custom' && (
                <input
                  type="text"
                  value={customRampText}
                  onChange={(e) => setCustomRampText(e.target.value)}
                  placeholder={t('Caracteres de oscuro a claro', 'Characters from dark to light')}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-white font-mono text-xs"
                />
              )}
            </div>
          )}

          {/* Outer Cut Frame */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCutFrame}
                onChange={(e) => setIncludeCutFrame(e.target.checked)}
                className="accent-rose-500 rounded"
              />
              <span className="font-semibold text-white">{t('Incluir marco exterior de corte', 'Include outer cut frame')}</span>
            </label>

            {includeCutFrame && (
              <div className="grid grid-cols-2 gap-2 pl-4">
                <div>
                  <span className="text-slate-400 text-[10px] block mb-1">{t('Margen marco (mm)', 'Frame margin (mm)')}</span>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={frameMargin}
                    onChange={(e) => setFrameMargin(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                  />
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block mb-1">{t('Radio esquinas (mm)', 'Corner radius (mm)')}</span>
                  <input
                    type="number"
                    min="0"
                    max="30"
                    value={frameCornerRadius}
                    onChange={(e) => setFrameCornerRadius(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Telemetry */}
          <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-1 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              {t('Telemetría de Grabado', 'Engraving Telemetry')}
            </span>
            <div className="flex justify-between">
              <span className="text-slate-400">{t('Total elementos:', 'Total elements:')}</span>
              <span className="text-cyan-400 font-mono font-bold">
                {mode === 'dots' ? `${elements.dots.length} ${t('puntos', 'dots')}` : `${elements.texts.length} ${t('líneas', 'lines')}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{t('Área total pieza:', 'Total piece area:')}</span>
              <span className="text-white font-mono">
                {Math.round(totalWidthMm)} × {Math.round(totalHeightMm)} mm
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Universal Export Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        defaultFilename={`raster-art-${mode}-${Math.round(totalWidthMm)}x${Math.round(totalHeightMm)}mm`}
        widthMm={Math.round(totalWidthMm)}
        heightMm={Math.round(totalHeightMm)}
        getSvgString={getSvgString}
        getDxfString={getDxfString}
      />
    </div>
  );
}
