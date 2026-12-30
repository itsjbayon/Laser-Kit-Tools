import React, { useState, useEffect, useRef, useMemo } from 'react';
import SvgViewer from '../../components/viewer/SvgViewer';
import ExportModal from '../../components/export/ExportModal';
import {
  SAMPLE_PRESETS,
  generatePresetDataUrl,
  runVectorizationPipeline,
  buildVectorizerSvgString,
  buildVectorizerDxfString,
} from './vectorizerLogic';
import { EXAMPLE_IMAGES } from '../../utils/exampleImages';
import { useI18n } from '../../i18n/I18nContext';
import {
  Image as ImageIcon,
  Upload,
  Sliders,
  Sparkles,
  Download,
  Wand2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Scissors,
  Layers,
  Info,
  RotateCcw,
} from 'lucide-react';

export default function PngToSvgGenerator() {
  const { t, lang } = useI18n();
  // 1. Image State — starts with real Banksy Style example image
  const [activePreset, setActivePreset] = useState(EXAMPLE_IMAGES[0].id);
  const [imageSrc, setImageSrc] = useState(EXAMPLE_IMAGES[0].src);
  const [loadedImg, setLoadedImg] = useState(null);
  const [sourceName, setSourceName] = useState(EXAMPLE_IMAGES[0].name);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef(null);

  // 2. Preprocessing & Binarization Controls
  const [threshold, setThreshold] = useState(128);
  const [contrast, setContrast] = useState(20);
  const [brightness, setBrightness] = useState(0);
  const [invert, setInvert] = useState(false);
  const [useOtsu, setUseOtsu] = useState(true);

  // 3. Potrace (Inkscape) Vector Tuning Controls
  const [turdSize, setTurdSize] = useState(4);             // Suppress speckles (px)
  const [alphaMax, setAlphaMax] = useState(1.0);           // Smooth corners (0..1.334)
  const [optCurve, setOptCurve] = useState(true);          // Optimize curves
  const [optTolerance, setOptTolerance] = useState(0.2);   // Optimization tolerance

  // 4. Physical Dimensions & Aspect Ratio
  const [physicalWidthMm, setPhysicalWidthMm] = useState(120);
  const [physicalHeightMm, setPhysicalHeightMm] = useState(120);
  const [aspectRatioLocked, setAspectRatioLocked] = useState(true);

  // 5. CAM Layer Mode & Exact Stroke Width (DEFAULT: Red fill + Blue 0.125 mm border!)
  const [layerMode, setLayerMode] = useState('fill-stroke'); // 'fill-stroke' | 'cut' | 'engrave'
  const [strokeWidthMm, setStrokeWidthMm] = useState(0.125);

  // 6. Visualization Overlays
  const [showGhostOverlay, setShowGhostOverlay] = useState(false);
  const [showCutOrder, setShowCutOrder] = useState(false);

  // 7. Export Modal
  const [isExportOpen, setIsExportOpen] = useState(false);

  // Load Image element whenever imageSrc changes
  useEffect(() => {
    if (!imageSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setLoadedImg(img);
      const aspect = (img.naturalWidth || img.width) / (img.naturalHeight || img.height);
      if (aspectRatioLocked && aspect > 0) {
        setPhysicalHeightMm(Number((physicalWidthMm / aspect).toFixed(1)));
      }
    };
    img.src = imageSrc;
  }, [imageSrc, physicalWidthMm, aspectRatioLocked]);

  // Handle Real Example Selection
  const handleSelectExample = (example) => {
    setActivePreset(example.id);
    setImageSrc(example.src);
    setUseOtsu(true);
    setSourceName(example.name);
  };

  // Handle Preset Selection
  const handleSelectPreset = (presetId) => {
    setActivePreset(presetId);
    const dataUrl = generatePresetDataUrl(presetId, 500);
    setImageSrc(dataUrl);
    setUseOtsu(false);
    const presetObj = SAMPLE_PRESETS.find((p) => p.id === presetId);
    setSourceName(presetObj ? presetObj.name : presetId);
  };

  // Handle File Input
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      loadUserFile(file);
    }
  };

  // Handle Drag & Drop
  const handleDrop = (e) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      loadUserFile(file);
    }
  };

  const loadUserFile = (file) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        setImageSrc(ev.target.result);
        setActivePreset(null);
        setSourceName(file.name.replace(/\.[^/.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
  };

  // Handle Width change with aspect ratio sync
  const handleWidthChange = (val) => {
    const w = Math.max(10, Math.min(1000, Number(val) || 10));
    setPhysicalWidthMm(w);
    if (aspectRatioLocked && loadedImg) {
      const aspect =
        (loadedImg.naturalWidth || loadedImg.width) /
        (loadedImg.naturalHeight || loadedImg.height);
      if (aspect > 0) {
        setPhysicalHeightMm(Number((w / aspect).toFixed(1)));
      }
    }
  };

  // Handle Height change with aspect ratio sync
  const handleHeightChange = (val) => {
    const h = Math.max(10, Math.min(1000, Number(val) || 10));
    setPhysicalHeightMm(h);
    if (aspectRatioLocked && loadedImg) {
      const aspect =
        (loadedImg.naturalWidth || loadedImg.width) /
        (loadedImg.naturalHeight || loadedImg.height);
      if (aspect > 0) {
        setPhysicalWidthMm(Number((h * aspect).toFixed(1)));
      }
    }
  };

  // Reset Adjustments to Default (Inkscape Potrace Defaults + Red Fill / Blue 0.125mm)
  const handleResetAdjustments = () => {
    setThreshold(128);
    setContrast(20);
    setBrightness(0);
    setInvert(false);
    setUseOtsu(true);
    setTurdSize(4);
    setAlphaMax(1.0);
    setOptCurve(true);
    setOptTolerance(0.2);
    setLayerMode('fill-stroke');
    setStrokeWidthMm(0.125);
  };

  // Run Potrace Vectorization Pipeline
  const vectorResult = useMemo(() => {
    if (!loadedImg) return null;
    return runVectorizationPipeline({
      imageElement: loadedImg,
      targetWidthMm: physicalWidthMm,
      targetHeightMm: aspectRatioLocked ? null : physicalHeightMm,
      threshold,
      contrast,
      brightness,
      invert,
      useOtsu,
      turdSize,
      alphaMax,
      optCurve,
      optTolerance,
      layerMode,
      strokeWidthMm,
    });
  }, [
    loadedImg,
    physicalWidthMm,
    physicalHeightMm,
    aspectRatioLocked,
    threshold,
    contrast,
    brightness,
    invert,
    useOtsu,
    turdSize,
    alphaMax,
    optCurve,
    optTolerance,
    layerMode,
    strokeWidthMm,
  ]);

  const displaySourceName = useMemo(() => {
    const ex = EXAMPLE_IMAGES.find((img) => img.id === activePreset);
    if (ex) return t(ex.shortName, ex.shortNameEn);
    const preset = SAMPLE_PRESETS.find((p) => p.id === activePreset);
    if (preset) return t(preset.name, preset.nameEn);
    return sourceName;
  }, [activePreset, sourceName, t]);

  const activeWidthMm = vectorResult?.dimensions.widthMm || physicalWidthMm;
  const activeHeightMm = vectorResult?.dimensions.heightMm || physicalHeightMm;

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-950">
      {/* 1. Main Viewport Area with SvgViewer */}
      <div className="flex-1 h-full relative flex flex-col">
        <SvgViewer
          title={t('Vectorizado PNG to SVG', 'PNG to SVG Vectorizer')}
          widthMm={activeWidthMm}
          heightMm={activeHeightMm}
          canExport={true}
          onExport={() => setIsExportOpen(true)}
        >
          {/* Optional Ghost Overlay of original raster image */}
          {showGhostOverlay && imageSrc && (
            <image
              href={imageSrc}
              x="0"
              y="0"
              width={activeWidthMm}
              height={activeHeightMm}
              opacity="0.28"
              preserveAspectRatio="none"
              style={{ pointerEvents: 'none' }}
            />
          )}

          {/* Render Compound Potrace Vector Artwork (Exact Red Fill + Blue 0.125mm Stroke) */}
          {vectorResult && vectorResult.compoundSvgPathD && (
            <g id="vectorized-contours">
              <path
                d={vectorResult.compoundSvgPathD}
                fill={layerMode === 'cut' ? 'none' : '#ef4444'}
                fillRule="evenodd"
                stroke={layerMode === 'engrave' ? 'none' : '#2563eb'}
                strokeWidth={layerMode === 'engrave' ? 0 : strokeWidthMm}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Optional Cut Order & Start Point Markers */}
          {showCutOrder && vectorResult && (
            <g id="cam-order-indicators" className="pointer-events-none select-none">
              {vectorResult.contours.map((c, i) => {
                const pt = c.startPtMm || c.pointsMm?.[0] || [0, 0];
                return (
                  <g key={`order_${c.id}`} transform={`translate(${pt[0]}, ${pt[1]})`}>
                    <circle
                      r="1.2"
                      fill={c.isHole ? '#9333ea' : '#2563eb'}
                      stroke="#ffffff"
                      strokeWidth="0.2"
                    />
                    <text
                      x="2"
                      y="0.8"
                      fontSize="2.2"
                      fontFamily="monospace"
                      fontWeight="bold"
                      fill="#e2e8f0"
                    >
                      {i + 1}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </SvgViewer>

        {/* Floating Overlay Controls on Top Center */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-slate-900/90 border border-slate-700/80 backdrop-blur-md px-3 py-1.5 rounded-full shadow-xl text-xs text-slate-300">
          <button
            onClick={() => setShowGhostOverlay(!showGhostOverlay)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-colors ${
              showGhostOverlay
                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                : 'hover:bg-slate-800 text-slate-400'
            }`}
            title={t('Superponer imagen de mapa de bits de origen', 'Overlay original source bitmap image')}
          >
            {showGhostOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{t('Overlay original', 'Original overlay')}</span>
          </button>

          <span className="w-px h-4 bg-slate-800" />

          <button
            onClick={() => setShowCutOrder(!showCutOrder)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-colors ${
              showCutOrder
                ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                : 'hover:bg-slate-800 text-slate-400'
            }`}
            title={t('Mostrar secuencia de corte CAM de islas e interiores', 'Show CAM cut order for islands and inner holes')}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>{t('Orden de corte', 'Cut order')}</span>
          </button>
        </div>
      </div>

      {/* 2. Right Parameters & Adjustments Sidebar */}
      <div className="w-96 h-full bg-slate-900 border-l border-slate-800 flex flex-col z-30 shadow-2xl overflow-y-auto">
        {/* Sticky Header */}
        <div className="p-4 border-b border-slate-800 bg-slate-900/90 sticky top-0 backdrop-blur-md z-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-950/40">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm text-white">{t('Vectorizador PNG', 'PNG Vectorizer')}</h2>
              <p className="text-[11px] text-slate-400">{t('Motor Potrace (Inkscape) a SVG y DXF', 'Potrace Engine (Inkscape) to SVG & DXF')}</p>
            </div>
          </div>
          <button
            onClick={() => setIsExportOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold shadow-md shadow-cyan-950/40 transition-all active:scale-95"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('Exportar', 'Export')}</span>
          </button>
        </div>

        <div className="p-4 space-y-6 flex-1 text-slate-200">
          {/* Section 1: Image Ingestion & Sample Presets */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t('Imagen de Entrada', 'Input Image')}</span>
              </label>
              <span className="text-[10px] text-slate-500 font-mono">PNG / JPG / BMP</span>
            </div>

            {/* Drag & Drop File Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`p-4 border-2 border-dashed rounded-xl cursor-pointer text-center transition-all ${
                isDraggingFile
                  ? 'border-cyan-400 bg-cyan-950/30 text-cyan-300'
                  : 'border-slate-700 hover:border-slate-600 bg-slate-950/60 text-slate-400'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/bmp,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <Upload className="w-6 h-6 mx-auto mb-2 text-slate-500" />
              <p className="text-xs font-medium text-slate-300">
                {t('Arrastra tu imagen o haz clic aquí', 'Drag your image or click here')}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {displaySourceName}
              </p>
            </div>

            {/* Real Example Images */}
            <div className="mt-3">
              <span className="text-[11px] text-slate-400 block mb-1.5 font-medium">
                {t('Imágenes de Ejemplo:', 'Example Images:')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {EXAMPLE_IMAGES.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => handleSelectExample(ex)}
                    title={t(ex.description, ex.descriptionEn)}
                    className={`rounded-lg overflow-hidden border transition-all cursor-pointer flex flex-col bg-slate-950 ${
                      activePreset === ex.id
                        ? 'border-cyan-400 ring-1 ring-cyan-400/50'
                        : 'border-slate-700/70 hover:border-slate-500'
                    }`}
                  >
                    <img
                      src={ex.src}
                      alt={t(ex.shortName, ex.shortNameEn)}
                      className="w-full h-14 object-cover object-top bg-white"
                    />
                    <span className="text-[10px] font-medium text-center py-0.5 text-slate-300 truncate px-1">
                      {t(ex.shortName, ex.shortNameEn)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Geometric Vector Presets */}
            <div className="mt-3">
              <span className="text-[11px] text-slate-400 block mb-1.5 font-medium">
                {t('Siluetas Geométricas:', 'Geometric Silhouettes:')}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {SAMPLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => handleSelectPreset(preset.id)}
                    title={t(preset.description, preset.descriptionEn)}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-medium border text-left transition-all ${
                      activePreset === preset.id
                        ? 'bg-cyan-950/60 border-cyan-500 text-cyan-300 shadow-sm'
                        : 'bg-slate-800/40 border-slate-700/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    <div className="font-semibold text-[11px] truncate">{t(preset.name, preset.nameEn)}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section 2: Image Processing (Threshold, Contrast, Invert) */}
          <div className="border-t border-slate-800 pt-5">
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t('Binarización y Contraste', 'Binarization & Contrast')}</span>
              </label>
              <button
                onClick={handleResetAdjustments}
                className="text-[10px] text-slate-500 hover:text-slate-300 flex items-center gap-1"
                title={t('Restablecer valores', 'Reset values')}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('Reset', 'Reset')}</span>
              </button>
            </div>

            {/* Threshold Slider + Auto Otsu */}
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">{t('Umbral (Threshold)', 'Threshold')}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-cyan-400 font-mono font-bold">{threshold}</span>
                    <button
                      onClick={() => setUseOtsu(!useOtsu)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 transition-colors ${
                        useOtsu
                          ? 'bg-cyan-500 text-white'
                          : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                      title={t('Calcular umbral óptimo automáticamente con el algoritmo de Otsu', 'Automatically compute optimal threshold using Otsu algorithm')}
                    >
                      <Wand2 className="w-2.5 h-2.5" />
                      <span>{t('Auto', 'Auto')}</span>
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min="0"
                  max="255"
                  value={threshold}
                  onChange={(e) => {
                    setUseOtsu(false);
                    setThreshold(Number(e.target.value));
                  }}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              {/* Contrast Slider */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">{t('Contraste', 'Contrast')}</span>
                  <span className="text-cyan-400 font-mono font-bold">{contrast}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              {/* Brightness Slider */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">{t('Brillo', 'Brightness')}</span>
                  <span className="text-cyan-400 font-mono font-bold">{brightness}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>

              {/* Invert Toggle */}
              <div className="flex items-center justify-between p-2.5 bg-slate-950/60 border border-slate-800 rounded-xl">
                <div>
                  <span className="text-xs font-semibold text-slate-200 block">{t('Invertir Colores', 'Invert Colors')}</span>
                  <span className="text-[10px] text-slate-500">{t('Invertir áreas negras / blancas', 'Invert black / white areas')}</span>
                </div>
                <button
                  onClick={() => setInvert(!invert)}
                  className={`w-10 h-6 flex items-center rounded-full p-1 transition-colors ${
                    invert ? 'bg-cyan-600 justify-end' : 'bg-slate-700 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 rounded-full bg-white shadow-md" />
                </button>
              </div>
            </div>
          </div>

          {/* Section 3: Potrace (Inkscape) Vector Tuning */}
          <div className="border-t border-slate-800 pt-5">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-3 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t('Motor Potrace (estilo Inkscape)', 'Potrace Engine (Inkscape-style)')}</span>
            </label>

            <div className="space-y-4">
              {/* Suppress Speckles (turdSize) */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">{t('Suprimir manchas (Speckles)', 'Suppress Speckles')}</span>
                  <span className="text-cyan-400 font-mono font-bold">{turdSize} px</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={turdSize}
                  onChange={(e) => setTurdSize(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                  <span>{t('0 px (todo detalle)', '0 px (full detail)')}</span>
                  <span>{t('100 px (muy limpio)', '100 px (very clean)')}</span>
                </div>
              </div>

              {/* Smooth Corners (alphaMax) */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">{t('Suavizar esquinas', 'Smooth Corners')}</span>
                  <span className="text-cyan-400 font-mono font-bold">{alphaMax.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1.334"
                  step="0.02"
                  value={alphaMax}
                  onChange={(e) => setAlphaMax(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                  <span>{t('0.0 (esquinas vivas)', '0.0 (sharp corners)')}</span>
                  <span>1.0 Inkscape</span>
                  <span>{t('1.33 (curvo)', '1.33 (curved)')}</span>
                </div>
              </div>

              {/* Optimize Curves Toggle + Tolerance */}
              <div className="p-2.5 bg-slate-950/60 border border-slate-800 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">{t('Optimizar curvas Bézier', 'Optimize Bézier Curves')}</span>
                    <span className="text-[10px] text-slate-500">{t('Reduce nodos uniendo curvas suaves', 'Reduces nodes by merging smooth curves')}</span>
                  </div>
                  <button
                    onClick={() => setOptCurve(!optCurve)}
                    className={`w-10 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                      optCurve ? 'bg-cyan-600 justify-end' : 'bg-slate-700 justify-start'
                    }`}
                  >
                    <div className="w-4 h-4 rounded-full bg-white shadow-md" />
                  </button>
                </div>

                {optCurve && (
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">{t('Tolerancia de optimización', 'Optimization tolerance')}</span>
                      <span className="text-cyan-400 font-mono font-bold">{optTolerance.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0.05"
                      max="1.0"
                      step="0.05"
                      value={optTolerance}
                      onChange={(e) => setOptTolerance(Number(e.target.value))}
                      className="w-full accent-cyan-500 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section 4: Physical Scale (mm) */}
          <div className="border-t border-slate-800 pt-5">
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t('Dimensiones Físicas (1:1 mm)', 'Physical Dimensions (1:1 mm)')}</span>
              </label>
              <button
                onClick={() => setAspectRatioLocked(!aspectRatioLocked)}
                className={`p-1.5 rounded-lg border text-xs transition-colors ${
                  aspectRatioLocked
                    ? 'bg-cyan-950/60 border-cyan-500 text-cyan-400'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
                title={aspectRatioLocked ? t('Bloqueo proporcional activo', 'Aspect ratio lock active') : t('Proporción libre', 'Free aspect ratio')}
              >
                {aspectRatioLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-slate-400 block mb-1">{t('Ancho (mm)', 'Width (mm)')}</span>
                <input
                  type="number"
                  min="10"
                  max="1000"
                  value={physicalWidthMm}
                  onChange={(e) => handleWidthChange(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-cyan-500 outline-none"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block mb-1">{t('Alto (mm)', 'Height (mm)')}</span>
                <input
                  type="number"
                  min="10"
                  max="1000"
                  value={physicalHeightMm}
                  onChange={(e) => handleHeightChange(e.target.value)}
                  disabled={aspectRatioLocked}
                  className={`w-full bg-slate-950 border rounded-lg px-2.5 py-1.5 text-xs text-white font-mono outline-none ${
                    aspectRatioLocked
                      ? 'border-slate-800 opacity-80 cursor-not-allowed'
                      : 'border-slate-700 focus:border-cyan-500'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Section 5: CAM Style & Stroke Width (Red Fill + Blue 0.125 mm Default) */}
          <div className="border-t border-slate-800 pt-5 space-y-3">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t('Estilo CAM (Relleno y Trazo)', 'CAM Style (Fill & Stroke)')}</span>
            </label>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setLayerMode('fill-stroke')}
                className={`w-full py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                  layerMode === 'fill-stroke'
                    ? 'bg-gradient-to-r from-red-600/20 to-blue-600/20 border-blue-400 text-white shadow-md'
                    : 'bg-slate-800/40 border-slate-700/60 text-slate-400 hover:border-slate-600'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-sm bg-red-500 border-2 border-blue-500 inline-block" />
                  <span>{t('Relleno Rojo + Borde Azul', 'Red Fill + Blue Stroke')}</span>
                </span>
                <span className="font-mono text-[10px] text-blue-300">{strokeWidthMm} mm</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLayerMode('cut')}
                  className={`py-1.5 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    layerMode === 'cut'
                      ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                      : 'bg-slate-800/40 border-slate-700/60 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  <span>{t('Solo Corte Azul', 'Blue Cut Only')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLayerMode('engrave')}
                  className={`py-1.5 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    layerMode === 'engrave'
                      ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                      : 'bg-slate-800/40 border-slate-700/60 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  <span>{t('Solo Relleno Rojo', 'Red Fill Only')}</span>
                </button>
              </div>
            </div>

            {layerMode !== 'engrave' && (
              <div className="flex items-center justify-between gap-2 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2">
                <span className="text-[11px] text-slate-300 font-medium">{t('Grosor borde azul', 'Blue stroke width')}</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0.01"
                    max="2.0"
                    step="0.005"
                    value={strokeWidthMm}
                    onChange={(e) => setStrokeWidthMm(Math.max(0.01, Number(e.target.value) || 0.125))}
                    className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-blue-300 font-bold text-right outline-none focus:border-blue-500"
                  />
                  <span className="text-[11px] font-mono text-slate-500">mm</span>
                </div>
              </div>
            )}

            <div className="flex items-start gap-2 text-[11px] text-slate-400 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
              <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                {t('Trazado compuesto', 'Compound path')} <code className="text-slate-200">evenodd</code> {t('(idéntico a Inkscape): el relleno rojo respeta todos los huecos internos y el contorno azul sale a', '(identical to Inkscape): the red fill preserves all inner holes and the blue outline outputs at exact')} <strong>{strokeWidthMm} mm</strong>{t(' reales.', '.')}
              </span>
            </div>
          </div>

          {/* Section 6: Stats Card */}
          {vectorResult && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2 text-xs font-mono">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">{t('Contornos totales', 'Total contours')}</span>
                <span className="text-white font-bold">{vectorResult.stats.totalContours}</span>
              </div>
              <div className="flex justify-between items-center text-[11px]">
                <span className="text-slate-500">{t('Perímetros exteriores', 'Outer perimeters')}</span>
                <span className="text-cyan-400">{vectorResult.stats.outerCount}</span>
              </div>
              <div className="flex justify-between items-center text-[11px]">
                <span className="text-slate-500">{t('Islas y orificios internos', 'Islands & inner holes')}</span>
                <span className="text-purple-400">{vectorResult.stats.holeCount}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">{t('Vértices poligonales', 'Polygon vertices')}</span>
                <span className="text-slate-300">{vectorResult.stats.totalVertices}</span>
              </div>
              <div className="flex justify-between items-center border-t border-slate-800 pt-1.5">
                <span className="text-slate-400">{t('Longitud corte estimada', 'Estimated cut length')}</span>
                <span className="text-emerald-400 font-bold">
                  {(vectorResult.stats.totalCutLengthMm / 1000).toFixed(2)} m ({vectorResult.stats.totalCutLengthMm} mm)
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Universal Export Dialog */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        defaultFilename={`vector-${sourceName.toLowerCase().replace(/\s+/g, '-')}`}
        widthMm={Math.round(activeWidthMm)}
        heightMm={Math.round(activeHeightMm)}
        getSvgString={() =>
          buildVectorizerSvgString({
            vectorResult,
            title: t(`Vectorizado_${displaySourceName}`, `Vectorized_${displaySourceName}`),
            description: `Laser Kit Vectorizer - ${displaySourceName}, Mode: ${layerMode}`,
            lang,
          })
        }
        getDxfString={() => buildVectorizerDxfString(vectorResult)}
      />
    </div>
  );
}
