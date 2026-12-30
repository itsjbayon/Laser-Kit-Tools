import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  STENCIL_MATERIALS,
  buildPhotoStencil,
  renderStencilLayerToCanvas,
  renderSprayedResultToCanvas,
  exportStencilCutSvg,
  exportStencilPrintableSvg,
  exportStencilDxf,
  exportStencilCombinedSvg,
  exportStencilCombinedDxf,
  buildStencilReadmeTxt,
} from './stencilLogic';
import { EXAMPLE_IMAGES } from '../../utils/exampleImages';
import { downloadSvgFile } from '../../utils/svgExporter';
import { downloadDxfFile } from '../../utils/dxfExporter';
import { downloadZipFile, dataUrlToBytes } from '../../utils/zipExporter';
import { useI18n } from '../../i18n/I18nContext';
import {
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Minus,
  Layers,
  Scissors,
  SlidersHorizontal,
  Image as ImageIcon,
  FileCode2,
  Printer,
  Sparkles,
  Archive,
  LayoutGrid,
} from 'lucide-react';

// Helper sub-canvas for rendering a specific layer inside the 2x2 Layers Grid
function LayerPreviewCard({ result, layerIndex, showBridges, onDownloadSvg, onDownloadDxf }) {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  const layer = result?.layers?.[layerIndex];

  useEffect(() => {
    if (canvasRef.current && result && layer) {
      renderStencilLayerToCanvas(canvasRef.current, result, layerIndex, showBridges);
    }
  }, [result, layerIndex, showBridges, layer]);

  if (!layer) return null;

  return (
    <div className="bg-[#0b111c] border border-slate-800/90 rounded-xl p-2.5 flex flex-col gap-2 shadow-lg">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-slate-200 truncate">
          {t(layer.nameEs || layer.name, layer.nameEn || layer.name)}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onDownloadSvg(layerIndex)}
            className="px-1.5 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 font-mono text-[10px] cursor-pointer transition"
          >
            SVG
          </button>
          <button
            type="button"
            onClick={() => onDownloadDxf(layerIndex)}
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-mono text-[10px] cursor-pointer transition"
          >
            DXF
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center bg-[#06090f] rounded-lg p-2 overflow-hidden min-h-[160px]">
        <canvas
          ref={canvasRef}
          className="max-w-full max-h-[240px] object-contain rounded shadow-md"
        />
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
        <span>
          {layer.floatingCount} {t('islas', 'islands')} · {layer.bridgeCount} {t('puentes', 'bridges')}
        </span>
        <span className={layer.isOnePiece ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>
          {layer.isOnePiece ? t('una pieza ✓', 'one piece ✓') : t('revisar', 'check')}
        </span>
      </div>
    </div>
  );
}

export default function StencilMaker() {
  const { t, lang } = useI18n();
  // Source image state — defaults to real Banksy Style sample image
  const [activeSampleId, setActiveSampleId] = useState(EXAMPLE_IMAGES[0].id);
  const [sourceDataUrl, setSourceDataUrl] = useState(EXAMPLE_IMAGES[0].src);
  const [sourceName, setSourceName] = useState(EXAMPLE_IMAGES[0].name);
  const [loadedImg, setLoadedImg] = useState(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Stencil parameters (LaserBurnAI architecture)
  const [layerCount, setLayerCount] = useState(1); // 1 | 2 | 3
  const [detail, setDetail] = useState(0.5); // 0..1
  const [materialId, setMaterialId] = useState('mylar');
  const [unit, setUnit] = useState('mm'); // 'mm' | 'in'
  const [widthMm, setWidthMm] = useState(200);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [invert, setInvert] = useState(false);
  const [thresholdOffset, setThresholdOffset] = useState(0); // -6..+6
  const [bridgeWidthOverride, setBridgeWidthOverride] = useState(0); // 0 = Auto
  const [frameMm, setFrameMm] = useState(10);

  // Preview UI state
  const [previewTab, setPreviewTab] = useState('stencil'); // 'stencil' | 'sprayed' | 'before-after' | 'layers' | 'vector'
  const [showBridges, setShowBridges] = useState(true);
  const [splitPercent, setSplitPercent] = useState(50);
  const [isBuilding, setIsBuilding] = useState(false);
  const [result, setResult] = useState(null);

  const fileInputRef = useRef(null);
  const mainCanvasRef = useRef(null);
  const sprayedGridCanvasRef = useRef(null);

  const activeMaterial = STENCIL_MATERIALS.find((m) => m.id === materialId) || STENCIL_MATERIALS[0];

  // Auto-switch preview tab cleanly when switching between 1-layer and multi-layer
  useEffect(() => {
    if (layerCount === 1 && (previewTab === 'sprayed' || previewTab === 'layers')) {
      setPreviewTab('stencil');
    } else if (layerCount > 1 && (previewTab === 'stencil' || previewTab === 'vector')) {
      setPreviewTab('sprayed');
    }
  }, [layerCount, previewTab]);

  // Load Image object whenever sourceDataUrl changes
  useEffect(() => {
    if (!sourceDataUrl) return;
    const img = new Image();
    img.onload = () => setLoadedImg(img);
    img.src = sourceDataUrl;
  }, [sourceDataUrl]);

  const loadImageFile = useCallback(
    (file) => {
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        setActiveSampleId(null);
        setSourceName(file.name.replace(/\.[^.]+$/, '') || t('imagen', 'image'));
        setSourceDataUrl(ev.target.result);
      };
      reader.readAsDataURL(file);
    },
    [t]
  );

  // Clipboard Ctrl+V paste support
  useEffect(() => {
    const onPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) loadImageFile(file);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadImageFile]);

  const handleSelectSample = (sampleId) => {
    const meta = EXAMPLE_IMAGES.find((s) => s.id === sampleId);
    if (!meta) return;
    setActiveSampleId(meta.id);
    setSourceName(meta.name);
    setSourceDataUrl(meta.src);
  };

  // Run Stencil Engine (debounced slightly for smooth slider response)
  useEffect(() => {
    if (!loadedImg) return;
    setIsBuilding(true);

    const timer = setTimeout(() => {
      const res = buildPhotoStencil({
        imageElement: loadedImg,
        layerCount,
        detail,
        materialId,
        widthMm,
        frameMm,
        invert,
        thresholdOffset,
        bridgeWidthOverride,
        lang,
      });
      setResult(res);
      setIsBuilding(false);
    }, 45);

    return () => clearTimeout(timer);
  }, [
    loadedImg,
    layerCount,
    detail,
    materialId,
    widthMm,
    frameMm,
    invert,
    thresholdOffset,
    bridgeWidthOverride,
    lang,
  ]);

  // Paint Main Preview Canvas when result or tab changes
  useEffect(() => {
    if (!result) return;
    if (mainCanvasRef.current && (previewTab === 'stencil' || previewTab === 'sprayed' || previewTab === 'before-after')) {
      if (layerCount === 1 && previewTab !== 'sprayed') {
        renderStencilLayerToCanvas(mainCanvasRef.current, result, 0, showBridges);
      } else {
        renderSprayedResultToCanvas(mainCanvasRef.current, result);
      }
    }
    if (sprayedGridCanvasRef.current && previewTab === 'layers') {
      renderSprayedResultToCanvas(sprayedGridCanvasRef.current, result);
    }
  }, [result, previewTab, showBridges, layerCount]);

  // Detail semantic label
  const detailLabel =
    detail <= 0.25
      ? t('Grueso y sencillo', 'Bold & simple')
      : detail >= 0.75
        ? t('Detalle fino', 'Fine detail')
        : t('Equilibrado', 'Balanced');

  // Threshold semantic label
  const thresholdLabel =
    thresholdOffset === 0
      ? t('Auto', 'Auto')
      : thresholdOffset < 0
        ? t(`${thresholdOffset} (menos pintura)`, `${thresholdOffset} (less paint)`)
        : t(`+${thresholdOffset} (más pintura)`, `+${thresholdOffset} (more paint)`);

  // Unit conversions
  const displayWidth = unit === 'in' ? Number((widthMm / 25.4).toFixed(2)) : Math.round(widthMm);
  const handleWidthInput = (valStr) => {
    const num = Number(valStr);
    if (isNaN(num) || num <= 0) return;
    const mm = unit === 'in' ? num * 25.4 : num;
    setWidthMm(Math.max(30, Math.min(3000, mm)));
  };

  // Export handlers (Single layer direct, Multi-layer ZIP + All-in-1 combined sheet)
  const buildSprayPreviewBytes = useCallback((res) => {
    const tmp = document.createElement('canvas');
    renderSprayedResultToCanvas(tmp, res);
    return dataUrlToBytes(tmp.toDataURL('image/png'));
  }, []);

  const handleDownloadCutSvg = useCallback(
    (specificLayerIdx = null) => {
      if (!result) return;
      const slug = sourceName.replace(/\s+/g, '-').toLowerCase();
      const wTag = Math.round(result.totalWidthMm);

      // Single specific layer clicked from Capas 2x2 grid
      if (specificLayerIdx !== null) {
        const svg = exportStencilCutSvg(result, specificLayerIdx, lang);
        downloadSvgFile(
          t(
            `stencil-${slug}-capa${specificLayerIdx + 1}-${wTag}mm-cut.svg`,
            `stencil-${slug}-layer${specificLayerIdx + 1}-${wTag}mm-cut.svg`
          ),
          svg
        );
        return;
      }

      // 1-layer mode: direct SVG download
      if (result.layerCount === 1) {
        const svg = exportStencilCutSvg(result, 0, lang);
        downloadSvgFile(`stencil-${slug}-${wTag}mm-cut.svg`, svg);
        return;
      }

      // Multi-layer mode (2 or 3 layers): single ZIP with all Cut SVGs, Printable SVGs, PNG & README
      const entries = [];
      result.layers.forEach((_, idx) => {
        const n = idx + 1;
        entries.push({
          name: t(
            `corte-laser/capa-${n}-de-${result.layerCount}-${slug}-${wTag}mm-cut.svg`,
            `laser-cut/layer-${n}-of-${result.layerCount}-${slug}-${wTag}mm-cut.svg`
          ),
          content: exportStencilCutSvg(result, idx, lang),
        });
        entries.push({
          name: t(
            `imprimible/capa-${n}-de-${result.layerCount}-${slug}-${wTag}mm-imprimible.svg`,
            `printable/layer-${n}-of-${result.layerCount}-${slug}-${wTag}mm-printable.svg`
          ),
          content: exportStencilPrintableSvg(result, idx, lang),
        });
      });
      entries.push({
        name: t(
          `todo-en-1-${slug}-${result.layerCount}capas-${wTag}mm-cut.svg`,
          `all-in-1-${slug}-${result.layerCount}layers-${wTag}mm-cut.svg`
        ),
        content: exportStencilCombinedSvg(result, 12, lang),
      });
      entries.push({
        name: t(`resultado-spray-${slug}.png`, `spray-preview-${slug}.png`),
        content: buildSprayPreviewBytes(result),
      });
      entries.push({
        name: t('LEEME-orden-pintado.txt', 'README-spray-order.txt'),
        content: buildStencilReadmeTxt(result, slug, lang),
      });

      downloadZipFile(
        t(
          `stencil-${slug}-${result.layerCount}capas-${wTag}mm-svg.zip`,
          `stencil-${slug}-${result.layerCount}layers-${wTag}mm-svg.zip`
        ),
        entries
      );
    },
    [result, sourceName, buildSprayPreviewBytes, lang, t]
  );

  const handleDownloadCombinedSvg = useCallback(() => {
    if (!result) return;
    const slug = sourceName.replace(/\s+/g, '-').toLowerCase();
    const svg = exportStencilCombinedSvg(result, 12, lang);
    downloadSvgFile(
      t(
        `stencil-${slug}-${result.layerCount}capas-todo-en-1-${Math.round(result.totalWidthMm)}mm.svg`,
        `stencil-${slug}-${result.layerCount}layers-all-in-1-${Math.round(result.totalWidthMm)}mm.svg`
      ),
      svg
    );
  }, [result, sourceName, lang, t]);

  const handleDownloadCombinedDxf = useCallback(() => {
    if (!result) return;
    const slug = sourceName.replace(/\s+/g, '-').toLowerCase();
    const dxf = exportStencilCombinedDxf(result);
    downloadDxfFile(
      t(
        `stencil-${slug}-${result.layerCount}capas-todo-en-1-${Math.round(result.totalWidthMm)}mm.dxf`,
        `stencil-${slug}-${result.layerCount}layers-all-in-1-${Math.round(result.totalWidthMm)}mm.dxf`
      ),
      dxf
    );
  }, [result, sourceName, t]);

  const handleDownloadPrintableSvg = useCallback(() => {
    if (!result) return;
    const slug = sourceName.replace(/\s+/g, '-').toLowerCase();
    const svg = exportStencilPrintableSvg(result, 0, lang);
    downloadSvgFile(
      t(
        `stencil-${slug}-${Math.round(result.totalWidthMm)}mm-imprimible.svg`,
        `stencil-${slug}-${Math.round(result.totalWidthMm)}mm-printable.svg`
      ),
      svg
    );
  }, [result, sourceName, lang, t]);

  const handleDownloadDxf = useCallback(
    (specificLayerIdx = null) => {
      if (!result) return;
      const slug = sourceName.replace(/\s+/g, '-').toLowerCase();
      const wTag = Math.round(result.totalWidthMm);

      if (specificLayerIdx !== null) {
        const dxf = exportStencilDxf(result, specificLayerIdx);
        downloadDxfFile(
          t(
            `stencil-${slug}-capa${specificLayerIdx + 1}-${wTag}mm.dxf`,
            `stencil-${slug}-layer${specificLayerIdx + 1}-${wTag}mm.dxf`
          ),
          dxf
        );
        return;
      }

      if (result.layerCount === 1) {
        const dxf = exportStencilDxf(result, 0);
        downloadDxfFile(`stencil-${slug}-${wTag}mm.dxf`, dxf);
        return;
      }

      // Multi-layer mode: single ZIP containing every layer's DXF + All-in-1 DXF + PNG + README
      const entries = [];
      result.layers.forEach((_, idx) => {
        const n = idx + 1;
        entries.push({
          name: t(
            `capa-${n}-de-${result.layerCount}-${slug}-${wTag}mm.dxf`,
            `layer-${n}-of-${result.layerCount}-${slug}-${wTag}mm.dxf`
          ),
          content: exportStencilDxf(result, idx),
        });
      });
      entries.push({
        name: t(
          `todo-en-1-${slug}-${result.layerCount}capas-${wTag}mm.dxf`,
          `all-in-1-${slug}-${result.layerCount}layers-${wTag}mm.dxf`
        ),
        content: exportStencilCombinedDxf(result),
      });
      entries.push({
        name: t(`resultado-spray-${slug}.png`, `spray-preview-${slug}.png`),
        content: buildSprayPreviewBytes(result),
      });
      entries.push({
        name: t('LEEME-orden-pintado.txt', 'README-spray-order.txt'),
        content: buildStencilReadmeTxt(result, slug, lang),
      });

      downloadZipFile(
        t(
          `stencil-${slug}-${result.layerCount}capas-${wTag}mm-dxf.zip`,
          `stencil-${slug}-${result.layerCount}layers-${wTag}mm-dxf.zip`
        ),
        entries
      );
    },
    [result, sourceName, buildSprayPreviewBytes, lang, t]
  );

  const handleDownloadPng = useCallback(() => {
    if (!result) return;
    const tmp = document.createElement('canvas');
    if (result.layerCount === 1) {
      renderStencilLayerToCanvas(tmp, result, 0, false);
    } else {
      renderSprayedResultToCanvas(tmp, result);
    }
    const link = document.createElement('a');
    link.href = tmp.toDataURL('image/png');
    link.download = `stencil-${sourceName.replace(/\s+/g, '-').toLowerCase()}-${Math.round(result.totalWidthMm)}mm.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [result, sourceName]);

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#070b12] text-slate-100">
      {/* ====================================================================
          LEFT COLUMN: INPUT + MATERIAL-FIRST CONTROLS + EXPORTS
         ==================================================================== */}
      <aside className="w-[372px] shrink-0 border-r border-slate-800/80 bg-[#0b111b] flex flex-col h-full">
        {/* Module Header */}
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between bg-[#080d16]">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400">
              <Scissors className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-white">Stencil Maker</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 border border-orange-500/30 font-mono font-bold">
                  {t('AUTO-PUENTES', 'AUTO-BRIDGES')}
                </span>
              </div>
              <p className="text-[10px] text-slate-400">{t('Foto a plantilla de una sola pieza · 100% local', 'Photo to one-piece stencil · 100% local')}</p>
            </div>
          </div>
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* 1. UPLOAD DROPZONE */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const file = e.dataTransfer?.files?.[0];
              if (file) loadImageFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`relative rounded-xl border border-dashed p-3 transition cursor-pointer flex items-center gap-3 ${
              isDraggingFile
                ? 'border-sky-400 bg-sky-500/10'
                : 'border-slate-700 hover:border-sky-500/60 bg-[#070b12]/80'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                if (e.target.files?.[0]) loadImageFile(e.target.files[0]);
              }}
              className="hidden"
            />
            {sourceDataUrl ? (
              <img
                src={sourceDataUrl}
                alt="Original"
                className="w-12 h-12 rounded-lg object-cover border border-slate-700 bg-slate-900 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5 text-slate-400" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="truncate">{t('Arrastra, pega (Ctrl+V) o sube foto', 'Drop, paste (Ctrl+V) or upload photo')}</span>
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {t('JPG, PNG o WebP · Procesado 100% en tu ordenador', 'JPG, PNG or WebP · 100% processed on your device')}
              </p>
            </div>
          </div>

          {/* 2. REAL EXAMPLE IMAGES */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-400">{t('Imágenes de ejemplo', 'Example images')}</span>
              <span className="text-[10px] text-slate-500 font-mono">{t('1 clic para probar', '1-click to try')}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {EXAMPLE_IMAGES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectSample(s.id)}
                  title={t(s.description, s.descriptionEn)}
                  className={`group rounded-lg overflow-hidden border transition cursor-pointer flex flex-col bg-[#070b12] ${
                    activeSampleId === s.id
                      ? 'border-sky-400 ring-1 ring-sky-400/50'
                      : 'border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <img
                    src={s.src}
                    alt={t(s.shortName, s.shortNameEn)}
                    className="w-full h-16 object-cover object-top bg-white"
                  />
                  <span className="text-[10px] font-medium text-center py-1 text-slate-300 group-hover:text-white truncate px-1">
                    {t(s.shortName, s.shortNameEn)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 3. LAYERS (1 / 2 / 3 SPRAY LAYERS) */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              {t('Capas de spray', 'Spray layers')}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { n: 1, label: t('1 · única', '1 · single') },
                { n: 2, label: t('2 · capas', '2 · layers') },
                { n: 3, label: t('3 · capas', '3 · layers') },
              ].map((opt) => (
                <button
                  key={opt.n}
                  type="button"
                  onClick={() => setLayerCount(opt.n)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    layerCount === opt.n
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#070b12] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {layerCount > 1 && (
              <p className="text-[10px] text-slate-400 leading-relaxed bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                {t(
                  'Pinta primero la capa más clara; cada capa oscura entra sobre la anterior. Se añaden ',
                  'Spray the lightest layer first; each darker layer goes on top. '
                )}
                <strong className="text-slate-200">
                  {t('3 taladros asimétricos de registro', '3 asymmetric registration holes')}
                </strong>
                {t(
                  ' en el marco para alinear sin error.',
                  ' are added to the frame for foolproof alignment.'
                )}
              </p>
            )}
          </div>

          {/* 4. DETAIL SLIDER */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-300">{t('Detalle', 'Detail')}</span>
              <span className="text-[11px] font-mono text-sky-300">{detailLabel}</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={detail}
              onChange={(e) => setDetail(Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </div>

          {/* 5. MATERIAL PRESETS */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">{t('Material', 'Material')}</label>
            <div className="flex flex-wrap gap-1.5">
              {STENCIL_MATERIALS.map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => setMaterialId(mat.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                    materialId === mat.id
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200 font-semibold'
                      : 'bg-[#070b12] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  {t(mat.name, mat.nameEn)}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-slate-400 bg-[#070b12] border border-slate-800/80 rounded-lg px-2.5 py-1.5">
              <div className="text-slate-300">{t(activeMaterial.desc, activeMaterial.descEn)}</div>
              <div className="font-mono text-slate-500 mt-0.5">
                {t('Detalle mín.:', 'Min. detail:')} {activeMaterial.minFeatureMm} mm · {t('Puente auto:', 'Auto bridge:')} {activeMaterial.bridgeWidthMm} mm
              </div>
            </div>
          </div>

          {/* 6. DIMENSIONS (MM / IN) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                {t('Ancho del stencil (con marco)', 'Stencil width (with frame)')}
              </label>
              <div className="flex bg-[#070b12] border border-slate-800 rounded-md p-0.5 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => setUnit('mm')}
                  className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                    unit === 'mm' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  mm
                </button>
                <button
                  type="button"
                  onClick={() => setUnit('in')}
                  className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                    unit === 'in' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  in
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-[#070b12] border border-slate-800 rounded-lg px-3 py-1.5 focus-within:border-sky-500">
              <input
                type="number"
                step={unit === 'in' ? '0.25' : '5'}
                value={displayWidth}
                onChange={(e) => handleWidthInput(e.target.value)}
                className="w-full bg-transparent text-sm font-mono font-bold text-white outline-none"
              />
              <span className="text-xs font-mono text-slate-500">{unit}</span>
            </div>
          </div>

          {/* 7. MORE OPTIONS ACCORDION */}
          <div className="rounded-xl border border-slate-800 bg-[#070b12]/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMoreOptions((v) => !v)}
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-300 hover:bg-slate-800/40 transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                {t('Más opciones', 'More options')}
              </span>
              {showMoreOptions ? <Minus className="w-3.5 h-3.5 text-slate-400" /> : <Plus className="w-3.5 h-3.5 text-slate-400" />}
            </button>

            {showMoreOptions && (
              <div className="px-3 pb-3 pt-1 space-y-3 border-t border-slate-800/80">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={invert}
                    onChange={(e) => setInvert(e.target.checked)}
                    className="accent-sky-400 w-3.5 h-3.5 rounded"
                  />
                  {t('Invertir (pintar zonas claras)', 'Invert (spray light areas)')}
                </label>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">{t('Umbral (Threshold)', 'Threshold')}</span>
                    <span className="font-mono text-sky-300">{thresholdLabel}</span>
                  </div>
                  <input
                    type="range"
                    min="-6"
                    max="6"
                    step="1"
                    value={thresholdOffset}
                    onChange={(e) => setThresholdOffset(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">{t('Ancho de puente', 'Bridge width')}</span>
                    <span className="font-mono text-orange-300">
                      {bridgeWidthOverride === 0
                        ? `Auto (${activeMaterial.bridgeWidthMm} mm)`
                        : `${bridgeWidthOverride.toFixed(1)} mm`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="8"
                    step="0.5"
                    value={bridgeWidthOverride}
                    onChange={(e) => setBridgeWidthOverride(Number(e.target.value))}
                    className="w-full accent-orange-400"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">{t('Marco exterior (Frame)', 'Outer frame')}</span>
                    <span className="font-mono text-slate-200">{frameMm} mm</span>
                  </div>
                  <input
                    type="range"
                    min="3"
                    max="40"
                    step="1"
                    value={frameMm}
                    onChange={(e) => setFrameMm(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 8. EXPORT BLOCK (STICKY FOOTER) */}
        <div className="p-3.5 border-t border-slate-800/80 bg-[#080d16] space-y-2">
          <button
            type="button"
            disabled={!result}
            onClick={() => handleDownloadCutSvg(null)}
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 hover:from-sky-400 hover:to-emerald-400 text-slate-950 font-bold text-xs tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-sky-950/50 transition cursor-pointer disabled:opacity-40"
          >
            {layerCount === 1 ? <Download className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
            {layerCount === 1
              ? t('Descargar SVG (Corte láser)', 'Download SVG (Laser Cut)')
              : t(`Descargar ${layerCount} capas (SVG .zip)`, `Download ${layerCount} layers (SVG .zip)`)}
          </button>

          {layerCount === 1 ? (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={!result}
                onClick={handleDownloadPrintableSvg}
                title={t(
                  'SVG relleno en negro para imprimir y cortar a mano',
                  'Solid black-filled SVG for printing and hand-cutting'
                )}
                className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35"
              >
                <Printer className="w-3 h-3 text-slate-400" />
                {t('Imprimible', 'Printable')}
              </button>
              <button
                type="button"
                disabled={!result}
                onClick={handleDownloadPng}
                className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35"
              >
                <ImageIcon className="w-3 h-3 text-slate-400" />
                PNG
              </button>
              <button
                type="button"
                disabled={!result}
                onClick={() => handleDownloadDxf(null)}
                title={t(
                  'AutoCAD R12 DXF en capa CUT Azul (ACI 5)',
                  'AutoCAD R12 DXF on Blue CUT layer (ACI 5)'
                )}
                className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-blue-500/40 text-blue-300 text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35"
              >
                <FileCode2 className="w-3 h-3 text-blue-400" />
                DXF
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {/* All-in-1 Combined Sheet Buttons (Direct to LightBurn) */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!result}
                  onClick={handleDownloadCombinedSvg}
                  title={t(
                    'Un único SVG con todas las capas colocadas lado a lado listo para LightBurn',
                    'Single SVG with all layers placed side-by-side, ready for LightBurn'
                  )}
                  className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35"
                >
                  <LayoutGrid className="w-3 h-3 text-emerald-400" />
                  {t('Todo en 1 SVG', 'All-in-1 SVG')}
                </button>
                <button
                  type="button"
                  disabled={!result}
                  onClick={handleDownloadCombinedDxf}
                  title={t(
                    'Un único DXF R12 con todas las capas lado a lado listo para LightBurn',
                    'Single R12 DXF with all layers side-by-side, ready for LightBurn'
                  )}
                  className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-blue-500/40 text-blue-300 text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35"
                >
                  <LayoutGrid className="w-3 h-3 text-blue-400" />
                  {t('Todo en 1 DXF', 'All-in-1 DXF')}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!result}
                  onClick={() => handleDownloadDxf(null)}
                  title={t(
                    'Archivo ZIP con cada capa en DXF separado + guía',
                    'ZIP archive with each layer as a separate DXF + guide'
                  )}
                  className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35"
                >
                  <Archive className="w-3 h-3 text-blue-400" />
                  DXF (.zip)
                </button>
                <button
                  type="button"
                  disabled={!result}
                  onClick={handleDownloadPng}
                  className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35"
                >
                  <ImageIcon className="w-3 h-3 text-slate-400" />
                  {t('PNG Spray', 'Spray PNG')}
                </button>
              </div>
            </div>
          )}

          {result && (
            <div className="text-[10px] text-slate-500 font-mono text-center pt-0.5">
              {t('Generado en', 'Generated in')} {result.buildTimeSec.toFixed(2)} s · {t('Escala 1:1 mm · Corte Azul (#2563eb)', '1:1 mm Scale · Blue Cut (#2563eb)')}
            </div>
          )}
        </div>
      </aside>

      {/* ====================================================================
          RIGHT COLUMN: PHYSICAL STENCIL PREVIEW + INTEGRITY STATUS BAR
         ==================================================================== */}
      <main className="flex-1 flex flex-col h-full overflow-hidden bg-[#06090f]">
        {/* Top Preview Mode Bar */}
        <div className="h-12 px-5 border-b border-slate-800/80 bg-[#0a1019]/90 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-1 bg-[#070b12] border border-slate-800 rounded-xl p-1">
            {layerCount === 1 ? (
              <>
                {[
                  { id: 'stencil', label: t('Stencil', 'Stencil') },
                  { id: 'before-after', label: t('Antes / después', 'Before / after') },
                  { id: 'vector', label: t('Vector CAM', 'CAM Vector') },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewTab(tab.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      previewTab === tab.id
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-500/50'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </>
            ) : (
              <>
                {[
                  { id: 'sprayed', label: t('Resultado spray', 'Spray preview') },
                  { id: 'before-after', label: t('Antes / después', 'Before / after') },
                  { id: 'layers', label: t(`Capas (${layerCount})`, `Layers (${layerCount})`) },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewTab(tab.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      previewTab === tab.id
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-500/50'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </>
            )}
          </div>

          <div className="flex items-center gap-4">
            {isBuilding && (
              <span className="text-[11px] font-mono text-sky-300 px-2.5 py-0.5 rounded-full bg-sky-950/70 border border-sky-700/60 animate-pulse">
                {t('Actualizando...', 'Updating...')}
              </span>
            )}

            {(previewTab === 'stencil' || previewTab === 'layers') && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showBridges}
                  onChange={(e) => setShowBridges(e.target.checked)}
                  className="accent-orange-500 w-3.5 h-3.5 rounded"
                />
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-orange-500" />
                  {t('Mostrar puentes', 'Show bridges')}
                </span>
              </label>
            )}
          </div>
        </div>

        {/* Preview Stage */}
        <div className="flex-1 overflow-auto p-6 flex items-center justify-center relative">
          {/* MODE A: STENCIL SHEET OR SPRAYED RESULT */}
          {(previewTab === 'stencil' || previewTab === 'sprayed') && (
            <div className="relative max-w-full max-h-full flex items-center justify-center">
              <canvas
                ref={mainCanvasRef}
                className="max-w-full max-h-[calc(100vh-11.5rem)] object-contain rounded-lg shadow-2xl shadow-black/80 ring-1 ring-white/10"
              />
            </div>
          )}

          {/* MODE B: INTERACTIVE BEFORE / AFTER SPLIT SLIDER */}
          {previewTab === 'before-after' && result && (
            <div className="flex flex-col items-center gap-3 max-w-full max-h-full">
              <div className="relative inline-block rounded-lg overflow-hidden shadow-2xl shadow-black/80 ring-1 ring-white/10">
                <canvas
                  ref={mainCanvasRef}
                  className="block max-w-full max-h-[calc(100vh-14rem)] object-contain"
                />
                {/* Original photo clipped to left side, aligned inside frame padding */}
                <div
                  className="absolute inset-0 overflow-hidden pointer-events-none"
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                >
                  <div
                    className="w-full h-full bg-[#101216] flex items-center justify-center"
                    style={{
                      padding: `${(result.framePx / result.workH) * 100}% ${(result.framePx / result.workW) * 100}%`,
                    }}
                  >
                    <img
                      src={sourceDataUrl}
                      alt={t('Foto original', 'Original photo')}
                      className="w-full h-full object-fill"
                    />
                  </div>
                </div>
                {/* Vertical Split Divider Line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.9)] pointer-events-none"
                  style={{ left: `${splitPercent}%` }}
                />
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] font-mono text-slate-200 border border-slate-700">
                  Original
                </span>
                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] font-mono text-emerald-300 border border-emerald-700/60">
                  Stencil
                </span>
              </div>

              <div className="w-72 flex items-center gap-3 text-[11px] font-mono text-slate-400">
                <span>Original</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={splitPercent}
                  onChange={(e) => setSplitPercent(Number(e.target.value))}
                  className="flex-1 accent-sky-400"
                />
                <span>Stencil</span>
              </div>
            </div>
          )}

          {/* MODE C: VECTOR CAM PATH INSPECTION (1-LAYER) */}
          {previewTab === 'vector' && result && (
            <div className="w-full h-full flex items-center justify-center p-2">
              <svg
                viewBox={`-4 -4 ${result.totalWidthMm + 8} ${result.totalHeightMm + 8}`}
                className="max-w-full max-h-[calc(100vh-11.5rem)] rounded-lg bg-[#080d16] border border-slate-800 shadow-2xl"
              >
                <rect
                  x="0"
                  y="0"
                  width={result.totalWidthMm}
                  height={result.totalHeightMm}
                  rx="2"
                  fill="rgba(37, 99, 235, 0.04)"
                  stroke="#2563eb"
                  strokeWidth={result.totalWidthMm * 0.0028}
                />
                {result.layers[0]?.openingPolygons.map((poly, idx) => (
                  <polygon
                    key={idx}
                    points={poly.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}
                    fill="rgba(37, 99, 235, 0.08)"
                    stroke="#3b82f6"
                    strokeWidth={result.totalWidthMm * 0.0024}
                  />
                ))}
              </svg>
            </div>
          )}

          {/* MODE D: MULTI-LAYER 2x2 GRID */}
          {previewTab === 'layers' && result && (
            <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-3.5 my-auto">
              {result.layers.map((_, idx) => (
                <LayerPreviewCard
                  key={idx}
                  result={result}
                  layerIndex={idx}
                  showBridges={showBridges}
                  onDownloadSvg={handleDownloadCutSvg}
                  onDownloadDxf={handleDownloadDxf}
                />
              ))}

              {/* Combined Sprayed Result Card */}
              <div className="bg-[#0b111c] border border-emerald-800/60 rounded-xl p-2.5 flex flex-col gap-2 shadow-lg">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    {t('Resultado combinado (spray)', 'Combined result (spray)')}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {result.layerCount} {t('pasadas', 'passes')}
                  </span>
                </div>
                <div className="flex-1 flex items-center justify-center bg-[#06090f] rounded-lg p-2 overflow-hidden min-h-[160px]">
                  <canvas
                    ref={sprayedGridCanvasRef}
                    className="max-w-full max-h-[240px] object-contain rounded shadow-md"
                  />
                </div>
                <div className="text-[10px] font-mono text-slate-400 text-center">
                  {t('3 taladros de registro en esquinas para alineación exacta', '3 corner registration holes for exact alignment')}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Integrity & Verification Status Bar */}
        <div className="h-10 px-5 border-t border-slate-800/80 bg-[#0a1019] flex items-center justify-between text-xs font-mono shrink-0">
          {result ? (
            <div className="flex flex-wrap items-center gap-2 text-slate-300">
              <span>{result.totalFloating} {t('islas flotantes detectadas', 'floating islands detected')}</span>
              <span className="text-slate-600">·</span>
              <span className="text-orange-300">{result.totalBridges} {t('puentes añadidos', 'bridges added')}</span>
              <span className="text-slate-600">·</span>
              {result.allOnePiece ? (
                <span className="text-emerald-400 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {result.layerCount > 1
                    ? t('todas las capas en una pieza ✓', 'all layers one piece ✓')
                    : t('una sola pieza ✓', 'one piece ✓')}
                </span>
              ) : (
                <span className="text-amber-400 font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {t('revisar islas', 'check islands')}
                </span>
              )}
            </div>
          ) : (
            <span className="text-slate-500">{t('Cargando motor de stencil...', 'Loading stencil engine...')}</span>
          )}

          {result && (
            <div className="text-slate-400 hidden sm:block">
              {Math.round(result.totalWidthMm)} × {Math.round(result.totalHeightMm)} mm · {t(result.material.name, result.material.nameEn)}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
