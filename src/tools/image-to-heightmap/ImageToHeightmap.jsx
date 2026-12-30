import React, { useState, useEffect, useRef, useCallback } from 'react';
import HeightmapViewport3D from './HeightmapViewport3D';
import {
  HEIGHTMAP_MODES,
  RELIEF_MATERIALS,
  generateHeightmap,
  renderHeightmap2DCanvas,
  encodeHeightmap16BitPng,
  buildWatertightBinaryStl,
  buildCncReadmeTxt,
} from './heightmapLogic';
import { EXAMPLE_IMAGES } from '../../utils/exampleImages';
import { downloadZipFile, dataUrlToBytes } from '../../utils/zipExporter';
import { useI18n } from '../../i18n/I18nContext';
import {
  Mountain,
  Upload,
  Download,
  Box,
  Image as ImageIcon,
  Sliders,
  Sun,
  RefreshCw,
  Camera,
  Archive,
  Grid,
  Layers,
  CheckCircle2,
} from 'lucide-react';

function downloadBytes(filename, bytes, mime = 'application/octet-stream') {
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function ImageToHeightmap() {
  const { t, lang } = useI18n();
  // Default to Steve Jobs portrait (dramatic sculpted CNC relief!)
  const defaultImg = EXAMPLE_IMAGES.find((i) => i.id === 'steve-jobs') || EXAMPLE_IMAGES[0];
  const [activeExampleId, setActiveExampleId] = useState(defaultImg.id);
  const [sourceUrl, setSourceUrl] = useState(defaultImg.src);
  const [sourceName, setSourceName] = useState(defaultImg.name);
  const activeExample = activeExampleId ? EXAMPLE_IMAGES.find((i) => i.id === activeExampleId) : null;
  const displaySourceName = activeExample ? t(activeExample.shortName, activeExample.shortNameEn) : (sourceName || t('imagen', 'image'));
  const [loadedImg, setLoadedImg] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  // Depth / CNC relief settings
  const [mode, setMode] = useState('sculpted');
  const [resolution, setResolution] = useState(280);
  const [smoothing, setSmoothing] = useState(2.0);
  const [detailStrength, setDetailStrength] = useState(0.5);
  const [gamma, setGamma] = useState(1.0);
  const [invert, setInvert] = useState(false);
  const [flattenBackground, setFlattenBackground] = useState(true);
  const [frameStyle, setFrameStyle] = useState('none'); // 'none' | 'fade' | 'oval' | 'rect-frame'

  // Physical CNC dimensions (mm)
  const [widthMm, setWidthMm] = useState(120);
  const [reliefHeightMm, setReliefHeightMm] = useState(10);
  const [baseThicknessMm, setBaseThicknessMm] = useState(3);

  // Preview UI state
  const [previewMode, setPreviewMode] = useState('3d'); // '3d' | '2d-compare' | '2d-heatmap'
  const [materialId, setMaterialId] = useState('maple');
  const [lightAngleDeg, setLightAngleDeg] = useState(42);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [isBuilding, setIsBuilding] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [result, setResult] = useState(null);

  const fileInputRef = useRef(null);
  const viewportRef = useRef(null);
  const height2dCanvasRef = useRef(null);

  // Load Image object
  useEffect(() => {
    if (!sourceUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setLoadedImg(img);
    img.src = sourceUrl;
  }, [sourceUrl]);

  // Ctrl+V paste support
  useEffect(() => {
    const onPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) handleFile(f);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const handleFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const r = new FileReader();
    r.onload = (ev) => {
      setActiveExampleId(null);
      setSourceName(file.name.replace(/\.[^.]+$/, ''));
      setSourceUrl(ev.target.result);
    };
    r.readAsDataURL(file);
  };

  const handleSelectExample = (ex) => {
    setActiveExampleId(ex.id);
    setSourceName(ex.name);
    setSourceUrl(ex.src);
    if (ex.id === 'banksy-style') {
      setMode('medallion');
    } else if (ex.id === 'steve-jobs') {
      setMode('sculpted');
    } else {
      setMode('sfs');
    }
  };

  // Run Heightmap Generator (debounced for fluid sliders)
  useEffect(() => {
    if (!loadedImg) return;
    setIsBuilding(true);
    const timer = setTimeout(() => {
      const res = generateHeightmap({
        imageElement: loadedImg,
        resolution,
        mode,
        smoothing,
        detailStrength,
        gamma,
        invert,
        flattenBackground,
        frameStyle,
        widthMm,
        reliefHeightMm,
        baseThicknessMm,
      });
      setResult(res);
      setIsBuilding(false);
    }, 45);
    return () => clearTimeout(timer);
  }, [
    loadedImg,
    resolution,
    mode,
    smoothing,
    detailStrength,
    gamma,
    invert,
    flattenBackground,
    frameStyle,
    widthMm,
    reliefHeightMm,
    baseThicknessMm,
  ]);

  // Paint 2D grayscale / heatmap canvas when in 2D modes
  useEffect(() => {
    if (!result || !height2dCanvasRef.current) return;
    if (previewMode === '2d-compare' || previewMode === '2d-heatmap') {
      renderHeightmap2DCanvas(height2dCanvasRef.current, result, previewMode === '2d-heatmap');
    }
  }, [result, previewMode]);

  const slug = (sourceName || t('imagen', 'image')).replace(/\s+/g, '-').toLowerCase();

  // Exports: True 16-bit PNG, Inverted 16-bit PNG, Watertight Binary STL, Full CNC Bundle ZIP
  const handleDownload16BitPng = useCallback(async (inverted = false) => {
    if (!result) return;
    setIsExporting(true);
    try {
      const pngBytes = await encodeHeightmap16BitPng(result, inverted);
      const tag = inverted ? (lang === 'en' ? 'inverted-16bit' : 'invertido-16bit') : '16bit';
      downloadBytes(`heightmap-${slug}-${result.w}x${result.h}-${tag}.png`, pngBytes, 'image/png');
    } finally {
      setIsExporting(false);
    }
  }, [result, slug, lang]);

  const handleDownloadStl = useCallback(() => {
    if (!result) return;
    setIsExporting(true);
    try {
      const stlBytes = buildWatertightBinaryStl(result);
      downloadBytes(`${lang === 'en' ? 'cnc-relief' : 'relieve-cnc'}-${slug}-${Math.round(result.widthMm)}mm.stl`, stlBytes, 'model/stl');
    } finally {
      setIsExporting(false);
    }
  }, [result, slug, lang]);

  const handleDownloadCncBundleZip = useCallback(async () => {
    if (!result) return;
    setIsExporting(true);
    try {
      const pngNormal = await encodeHeightmap16BitPng(result, false);
      const pngInv = await encodeHeightmap16BitPng(result, true);
      const stlBytes = buildWatertightBinaryStl(result);
      const entries = [
        { name: lang === 'en' ? 'heightmap-16bit-white-high.png' : 'heightmap-16bit-blanco-alto.png', content: pngNormal },
        { name: lang === 'en' ? 'heightmap-16bit-inverted.png' : 'heightmap-16bit-invertido.png', content: pngInv },
        { name: lang === 'en' ? `relief-3d-watertight-${Math.round(result.widthMm)}mm.stl` : `relieve-3d-estanco-${Math.round(result.widthMm)}mm.stl`, content: stlBytes },
        { name: lang === 'en' ? 'README-cnc-parameters.txt' : 'LEEME-cnc-parametros.txt', content: buildCncReadmeTxt(result, slug, lang) },
      ];
      const previewDataUrl = viewportRef.current?.capturePng();
      if (previewDataUrl) {
        entries.push({ name: lang === 'en' ? 'preview-3d.png' : 'vista-previa-3d.png', content: dataUrlToBytes(previewDataUrl) });
      }
      downloadZipFile(`cnc-heightmap-${slug}-${Math.round(result.widthMm)}mm.zip`, entries);
    } finally {
      setIsExporting(false);
    }
  }, [result, slug, lang]);

  const handleSavePreviewPng = () => {
    const url = viewportRef.current?.capturePng();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `relief-preview-${slug}.png`;
    a.click();
  };

  const triCountEst = result ? (result.w - 1) * (result.h - 1) * 2 + (result.w + result.h - 2) * 4 + 2 : 0;

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#070b12] text-slate-100">
      {/* ====================================================================
          LEFT PANEL: CNC HEIGHTMAP & RELIEF CONTROLS
         ==================================================================== */}
      <aside className="w-[372px] shrink-0 border-r border-slate-800/80 bg-[#0b111b] flex flex-col h-full">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800/80 bg-[#080d16] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <Mountain className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-white">Image to Heightmap</span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono font-bold">
                  16-BIT CNC
                </span>
              </div>
              <p className="text-[10px] text-slate-400">{t('Relieves 3D CNC, PNG 16-bit y STL estanco', 'CNC 3D Reliefs, 16-bit PNG & Watertight STL')}</p>
            </div>
          </div>
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* 1. Upload Dropzone */}
          <div
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer?.files?.[0]) handleFile(e.dataTransfer.files[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-xl border border-dashed p-3 flex items-center gap-3 cursor-pointer transition ${
              isDragging
                ? 'border-amber-400 bg-amber-500/10'
                : 'border-slate-700 hover:border-amber-500/60 bg-[#070b12]/80'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }}
              className="hidden"
            />
            <img
              src={sourceUrl}
              alt={t('Origen', 'Source')}
              className="w-12 h-12 rounded-lg object-cover object-top bg-white border border-slate-700 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{t('Sube, arrastra o pega (Ctrl+V)', 'Upload, drag, or paste (Ctrl+V)')}</span>
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                {displaySourceName} · {t('100% local sin créditos', '100% local, no credits')}
              </p>
            </div>
          </div>

          {/* Real Example Images */}
          <div className="grid grid-cols-3 gap-2">
            {EXAMPLE_IMAGES.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => handleSelectExample(ex)}
                title={t(ex.description, ex.descriptionEn)}
                className={`rounded-lg overflow-hidden border transition cursor-pointer flex flex-col bg-[#070b12] ${
                  activeExampleId === ex.id
                    ? 'border-amber-400 ring-1 ring-amber-400/50'
                    : 'border-slate-800 hover:border-slate-600'
                }`}
              >
                <img src={ex.src} alt={t(ex.shortName, ex.shortNameEn)} className="w-full h-14 object-cover object-top bg-white" />
                <span className="text-[10px] text-center py-0.5 text-slate-300 truncate px-1">{t(ex.shortName, ex.shortNameEn)}</span>
              </button>
            ))}
          </div>

          {/* 2. Depth / Relief Algorithm */}
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              {t('Modo de Profundidad / Relieve', 'Depth / Relief Mode')}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {HEIGHTMAP_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`p-2 rounded-lg border text-left transition cursor-pointer ${
                    mode === m.id
                      ? 'bg-amber-500/15 border-amber-400 text-amber-200 font-semibold'
                      : 'bg-[#070b12] border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] truncate">{t(m.name, m.nameEn)}</div>
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-400 bg-[#070b12] border border-slate-800/80 rounded-lg px-2.5 py-1.5 leading-relaxed">
              {(() => {
                const activeMode = HEIGHTMAP_MODES.find((m) => m.id === mode);
                return activeMode ? t(activeMode.desc, activeMode.descEn) : '';
              })()}
            </p>
          </div>

          {/* 3. Sculpting & Router Anti-Chatter Tuning */}
          <div className="space-y-3 border-t border-slate-800/80 pt-3">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              {t('Ajustes de Relieve CNC', 'CNC Relief Settings')}
            </label>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">{t('Suavizado anti-vibración (Chatter)', 'Anti-chatter smoothing')}</span>
                <span className="font-mono text-amber-300 font-bold">{smoothing.toFixed(1)}</span>
              </div>
              <input type="range" min="0" max="8" step="0.5" value={smoothing} onChange={(e) => setSmoothing(Number(e.target.value))} className="w-full accent-amber-400" />
            </div>

            {(mode === 'sculpted' || mode === 'sfs') && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">{t('Micro-detalle (ojos, pliegues)', 'Micro-detail (eyes, folds)')}</span>
                  <span className="font-mono text-sky-300">{Math.round(detailStrength * 100)}%</span>
                </div>
                <input type="range" min="0" max="1" step="0.05" value={detailStrength} onChange={(e) => setDetailStrength(Number(e.target.value))} className="w-full accent-sky-400" />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Gamma altura', 'Height gamma')}</span>
                  <span className="font-mono text-slate-200">{gamma.toFixed(2)}</span>
                </div>
                <input type="range" min="0.4" max="2.4" step="0.05" value={gamma} onChange={(e) => setGamma(Number(e.target.value))} className="w-full accent-amber-400" />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Resolución malla', 'Mesh resolution')}</span>
                  <span className="font-mono text-slate-200">{resolution} px</span>
                </div>
                <input type="range" min="160" max="420" step="20" value={resolution} onChange={(e) => setResolution(Number(e.target.value))} className="w-full accent-sky-400" />
              </div>
            </div>

            <div>
              <span className="text-[11px] text-slate-400 block mb-1">{t('Marco / Biselado de bordes', 'Frame / Edge bevel')}</span>
              <div className="grid grid-cols-4 gap-1">
                {[
                  { id: 'none', label: t('Ninguno', 'None') },
                  { id: 'fade', label: t('Suave', 'Fade') },
                  { id: 'oval', label: t('Medallón', 'Medallion') },
                  { id: 'rect-frame', label: t('Marco', 'Frame') },
                ].map((fr) => (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() => setFrameStyle(fr.id)}
                    className={`py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition ${
                      frameStyle === fr.id
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#070b12] border-slate-800 text-slate-400'
                    }`}
                  >
                    {fr.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>{t('Aplanar fondo automáticamente', 'Auto-flatten background')}</span>
                <input type="checkbox" checked={flattenBackground} onChange={(e) => setFlattenBackground(e.target.checked)} className="accent-amber-400 w-4 h-4 rounded" />
              </label>
              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>{t('Invertir relieve (Negro = Alto)', 'Invert relief (Black = High)')}</span>
                <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} className="accent-amber-400 w-4 h-4 rounded" />
              </label>
            </div>
          </div>

          {/* 4. Physical CNC Millimeter Dimensions */}
          <div className="space-y-2.5 border-t border-slate-800/80 pt-3">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              {t('Dimensiones STL / CNC (mm)', 'STL / CNC Dimensions (mm)')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-[#070b12] border border-slate-800 rounded-lg p-2">
                <span className="text-[10px] text-slate-500 block">{t('Ancho X', 'Width X')}</span>
                <input
                  type="number"
                  min="20"
                  max="1000"
                  value={widthMm}
                  onChange={(e) => setWidthMm(Math.max(20, Number(e.target.value) || 120))}
                  className="w-full bg-transparent text-xs font-mono font-bold text-white outline-none mt-0.5"
                />
              </div>
              <div className="bg-[#070b12] border border-slate-800 rounded-lg p-2">
                <span className="text-[10px] text-slate-500 block">{t('Relieve Z', 'Relief Z')}</span>
                <input
                  type="number"
                  min="1"
                  max="80"
                  step="0.5"
                  value={reliefHeightMm}
                  onChange={(e) => setReliefHeightMm(Math.max(1, Number(e.target.value) || 10))}
                  className="w-full bg-transparent text-xs font-mono font-bold text-amber-300 outline-none mt-0.5"
                />
              </div>
              <div className="bg-[#070b12] border border-slate-800 rounded-lg p-2">
                <span className="text-[10px] text-slate-500 block">{t('Base Z', 'Base Z')}</span>
                <input
                  type="number"
                  min="1"
                  max="30"
                  step="0.5"
                  value={baseThicknessMm}
                  onChange={(e) => setBaseThicknessMm(Math.max(1, Number(e.target.value) || 3))}
                  className="w-full bg-transparent text-xs font-mono font-bold text-slate-200 outline-none mt-0.5"
                />
              </div>
            </div>
          </div>
        </div>

        {/* EXPORT BLOCK */}
        <div className="p-3.5 border-t border-slate-800/80 bg-[#080d16] space-y-2">
          <button
            type="button"
            disabled={!result || isExporting}
            onClick={handleDownloadCncBundleZip}
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition cursor-pointer disabled:opacity-40"
          >
            <Archive className="w-4 h-4" />
            {t('Descargar Pack CNC Completo (.zip)', 'Download Full CNC Bundle (.zip)')}
          </button>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={!result || isExporting}
              onClick={() => handleDownload16BitPng(false)}
              title={t('PNG real de 16 bits (65.536 niveles, blanco = alto)', 'True 16-bit PNG (65,536 levels, white = high)')}
              className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer transition"
            >
              PNG 16-bit
            </button>
            <button
              type="button"
              disabled={!result || isExporting}
              onClick={() => handleDownload16BitPng(true)}
              title={t('PNG real de 16 bits invertido (negro = alto)', 'Inverted true 16-bit PNG (black = high)')}
              className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-medium cursor-pointer transition"
            >
              PNG Inv.
            </button>
            <button
              type="button"
              disabled={!result || isExporting}
              onClick={handleDownloadStl}
              title={t('Malla 3D STL binaria estanca lista para Carveco, Aspire, Fusion 360', 'Watertight binary 3D STL mesh ready for Carveco, Aspire, Fusion 360')}
              className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-300 text-[11px] font-bold cursor-pointer transition"
            >
              STL 3D
            </button>
          </div>

          {result && (
            <div className="text-[10px] text-slate-500 font-mono text-center">
              {result.w}×{result.h} px · {triCountEst.toLocaleString(lang === 'en' ? 'en-US' : 'es-ES')} {t('triángulos', 'triangles')} · {result.widthMm}×{result.heightMm}×{result.totalThicknessMm} mm
            </div>
          )}
        </div>
      </aside>

      {/* ====================================================================
          RIGHT VIEWPORT: 3D CARVING RELIEF + 2D HEIGHTMAP COMPARISON
         ==================================================================== */}
      <main className="flex-1 flex flex-col h-full overflow-hidden bg-[#080d14] relative">
        {/* Top Toolbar */}
        <div className="h-12 px-4 border-b border-slate-800/80 bg-[#0a1019]/90 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-1 bg-[#070b12] border border-slate-800 rounded-xl p-1">
            {[
              { id: '3d', label: t('Relieve 3D', '3D Relief'), icon: Box },
              { id: '2d-compare', label: t('Original / 16-bit', 'Original / 16-bit'), icon: ImageIcon },
              { id: '2d-heatmap', label: t('Mapa Térmico Z', 'Z Elevation Heatmap'), icon: Layers },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewMode(tab.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    previewMode === tab.id
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {previewMode === '3d' && (
            <div className="flex items-center gap-2 text-[11px]">
              {/* Material swatches */}
              <div className="hidden lg:flex items-center gap-1 bg-[#070b12] border border-slate-800 rounded-lg p-1">
                {RELIEF_MATERIALS.map((mat) => (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => setMaterialId(mat.id)}
                    className={`px-2 py-0.5 rounded font-medium cursor-pointer transition ${
                      materialId === mat.id
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-500/50'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {t(mat.name, mat.nameEn)}
                  </button>
                ))}
              </div>

              {/* Raking light angle */}
              <div className="flex items-center gap-1.5 bg-[#070b12] border border-slate-800 rounded-lg px-2 py-1">
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <input
                  type="range"
                  min="-75"
                  max="75"
                  value={lightAngleDeg}
                  onChange={(e) => setLightAngleDeg(Number(e.target.value))}
                  className="w-16 accent-amber-400"
                  title={t('Ángulo de luz rasante CNC', 'CNC raking light angle')}
                />
              </div>

              <button
                type="button"
                onClick={() => setWireframe((v) => !v)}
                title={t('Mostrar malla poligonal', 'Toggle polygon wireframe')}
                className={`p-1.5 rounded-lg border cursor-pointer ${
                  wireframe ? 'bg-sky-500/20 border-sky-500 text-sky-300' : 'bg-[#070b12] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                title={t('Auto-rotar 3D', 'Auto-rotate 3D')}
                className={`p-1.5 rounded-lg border cursor-pointer ${
                  autoRotate ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300' : 'bg-[#070b12] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${autoRotate ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleSavePreviewPng}
                title={t('Guardar captura 3D', 'Save 3D snapshot')}
                className="p-1.5 rounded-lg bg-[#070b12] border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Stage */}
        <div className="flex-1 relative overflow-hidden">
          {previewMode === '3d' ? (
            <HeightmapViewport3D
              ref={viewportRef}
              result={result}
              materialId={materialId}
              lightAngleDeg={lightAngleDeg}
              wireframe={wireframe}
              autoRotate={autoRotate}
            />
          ) : (
            <div className="w-full h-full p-6 overflow-auto flex items-center justify-center">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl w-full items-center">
                <div className="bg-[#0b111b] border border-slate-800 rounded-xl p-3 flex flex-col gap-2">
                  <span className="text-xs font-semibold text-slate-300">{t('Foto original', 'Original photo')}</span>
                  <div className="flex items-center justify-center bg-[#06090f] rounded-lg p-3">
                    <img
                      src={sourceUrl}
                      alt={t('Original', 'Original')}
                      className="max-h-[60vh] object-contain rounded bg-white"
                    />
                  </div>
                </div>
                <div className="bg-[#0b111b] border border-amber-500/40 rounded-xl p-3 flex flex-col gap-2">
                  <span className="text-xs font-semibold text-amber-300">
                    {previewMode === '2d-heatmap'
                      ? t('Mapa térmico de elevación Z', 'Z elevation heatmap')
                      : `${t('Heightmap 16-bit', '16-bit Heightmap')} (${invert ? t('negro = alto', 'black = high') : t('blanco = alto', 'white = high')})`}
                  </span>
                  <div className="flex items-center justify-center bg-[#06090f] rounded-lg p-3">
                    <canvas
                      ref={height2dCanvasRef}
                      className="max-h-[60vh] max-w-full object-contain rounded"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {isBuilding && (
            <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-amber-950/80 border border-amber-500/50 text-[11px] font-mono text-amber-300 animate-pulse">
              {t('Esculpiendo relieve...', 'Sculpting relief...')}
            </div>
          )}
        </div>

        {/* Bottom Status Bar */}
        <div className="h-9 px-4 border-t border-slate-800/80 bg-[#0a1019] flex items-center justify-between text-[11px] font-mono text-slate-400 shrink-0">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-slate-200">{t('PNG 16-bit (65.536 niveles) + STL binario estanco listos', '16-bit PNG (65,536 levels) + watertight binary STL ready')}</span>
          </div>
          <div className="hidden sm:block text-slate-500">
            {t('Compatible:', 'Compatible with:')} Carveco · VCarve / Aspire · Fusion 360 · Easel · LightBurn 3D
          </div>
        </div>
      </main>
    </div>
  );
}
