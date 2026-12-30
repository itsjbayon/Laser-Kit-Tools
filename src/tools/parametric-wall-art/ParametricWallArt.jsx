import React, { useState, useMemo, useEffect, useRef } from 'react';
import WallArtViewport3D from './WallArtViewport3D';
import SvgViewer from '../../components/viewer/SvgViewer';
import {
  WAVE_PATTERNS,
  WALL_FINISHES,
  extractImageHeightmap,
  generateParametricWallArt,
  exportWallArtSvg,
  exportWallArtDxf,
} from './wallArtLogic';
import { EXAMPLE_IMAGES } from '../../utils/exampleImages';
import { downloadSvgFile } from '../../utils/svgExporter';
import { downloadDxfFile } from '../../utils/dxfExporter';
import { useI18n } from '../../i18n/I18nContext';
import {
  Waves,
  Box,
  Layers,
  Download,
  FileCode2,
  Sun,
  Camera,
  Sliders,
  Upload,
} from 'lucide-react';

export default function ParametricWallArt() {
  const { t, lang } = useI18n();
  const [patternId, setPatternId] = useState('organic');
  const [widthMm, setWidthMm] = useState(420);
  const [heightMm, setHeightMm] = useState(280);
  const [ribCount, setRibCount] = useState(24);
  const [thicknessMm, setThicknessMm] = useState(4.0);
  const [kerfMm, setKerfMm] = useState(0.15);
  const [baseDepthMm, setBaseDepthMm] = useState(18);
  const [waveAmpMm, setWaveAmpMm] = useState(38);
  const [frequency, setFrequency] = useState(1.6);
  const [phase, setPhase] = useState(0.6);
  const [finishId, setFinishId] = useState('birch');
  const [includeLabels, setIncludeLabels] = useState(true);

  // Heightmap image state (for 'image' relief mode)
  const [imgSrc, setImgSrc] = useState(EXAMPLE_IMAGES[1].src);
  const [heightmap, setHeightmap] = useState(null);
  const fileRef = useRef(null);

  // 3D Viewport controls
  const [viewMode, setViewMode] = useState('3d');
  const [explode, setExplode] = useState(0);
  const [lightAngleDeg, setLightAngleDeg] = useState(38);
  const [showWallBackdrop, setShowWallBackdrop] = useState(true);
  const viewportRef = useRef(null);

  useEffect(() => {
    if (patternId !== 'image' || !imgSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setHeightmap(extractImageHeightmap(img, 96, 96));
    img.src = imgSrc;
  }, [patternId, imgSrc]);

  const data = useMemo(
    () =>
      generateParametricWallArt({
        widthMm,
        heightMm,
        ribCount,
        thicknessMm,
        kerfMm,
        baseDepthMm,
        waveAmpMm,
        patternId,
        frequency,
        phase,
        heightmap,
        lang,
      }),
    [widthMm, heightMm, ribCount, thicknessMm, kerfMm, baseDepthMm, waveAmpMm, patternId, frequency, phase, heightmap, lang]
  );

  const handleUploadImg = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = (ev) => setImgSrc(ev.target.result);
    r.readAsDataURL(file);
  };

  const handleDownloadSvg = () => {
    downloadSvgFile(`wall-art-${patternId}-${widthMm}x${heightMm}mm.svg`, exportWallArtSvg(data, { includeLabels }));
  };

  const handleDownloadDxf = () => {
    downloadDxfFile(`wall-art-${patternId}-${widthMm}x${heightMm}mm.dxf`, exportWallArtDxf(data));
  };

  const handleSavePng = () => {
    const url = viewportRef.current?.capturePng();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `wall-art-${patternId}.png`;
    a.click();
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#070b12] text-slate-100">
      {/* LEFT SIDEBAR */}
      <aside className="w-[355px] shrink-0 border-r border-slate-800/80 bg-[#0b111b] flex flex-col h-full">
        <div className="px-4 py-3 border-b border-slate-800/80 bg-[#080d16] flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
            <Waves className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm text-white">Parametric Wall Art</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono font-bold">
                3D RIBS
              </span>
            </div>
            <p className="text-[10px] text-slate-400">{t('Cuadros de relieve paramétrico en costillas de madera', 'Parametric 3D relief wall sculptures in wooden ribs')}</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Wave Pattern Selector */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              {t('Patrón de Relieve', 'Relief Pattern')}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {WAVE_PATTERNS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPatternId(p.id)}
                  title={t(p.desc, p.descEn)}
                  className={`p-2 rounded-lg border text-left transition cursor-pointer ${
                    patternId === p.id
                      ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200'
                      : 'bg-[#070b12] border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{t(p.name, p.nameEn)}</div>
                </button>
              ))}
            </div>

            {patternId === 'image' && (
              <div className="pt-1 space-y-2">
                <input ref={fileRef} type="file" accept="image/*" onChange={handleUploadImg} className="hidden" />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-dashed border-slate-700 text-xs text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  {t('Subir foto de relieve...', 'Upload relief photo...')}
                </button>
                <div className="grid grid-cols-3 gap-1.5">
                  {EXAMPLE_IMAGES.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => setImgSrc(ex.src)}
                      title={t(ex.description, ex.descriptionEn)}
                      className={`rounded-lg overflow-hidden border cursor-pointer ${
                        imgSrc === ex.src ? 'border-cyan-400' : 'border-slate-800'
                      }`}
                    >
                      <img src={ex.src} alt={t(ex.shortName, ex.shortNameEn)} className="w-full h-12 object-cover object-top bg-white" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sculpture Dimensions */}
          <div className="space-y-3 border-t border-slate-800/80 pt-4">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-cyan-400" />
              {t('Dimensiones y Costillas', 'Dimensions & Ribs')}
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Ancho', 'Width')}</span>
                  <span className="font-mono text-slate-200">{widthMm} mm</span>
                </div>
                <input type="range" min="180" max="900" step="10" value={widthMm} onChange={(e) => setWidthMm(Number(e.target.value))} className="w-full accent-cyan-400" />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Alto', 'Height')}</span>
                  <span className="font-mono text-slate-200">{heightMm} mm</span>
                </div>
                <input type="range" min="140" max="600" step="10" value={heightMm} onChange={(e) => setHeightMm(Number(e.target.value))} className="w-full accent-cyan-400" />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">{t('Número de costillas', 'Number of ribs')}</span>
                <span className="font-mono text-emerald-400 font-bold">{ribCount} {t('láminas', 'ribs')}</span>
              </div>
              <input type="range" min="10" max="42" step="1" value={ribCount} onChange={(e) => setRibCount(Number(e.target.value))} className="w-full accent-emerald-400" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Prof. base', 'Base depth')}</span>
                  <span className="font-mono text-slate-200">{baseDepthMm} mm</span>
                </div>
                <input type="range" min="10" max="40" step="1" value={baseDepthMm} onChange={(e) => setBaseDepthMm(Number(e.target.value))} className="w-full accent-cyan-400" />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Amplitud onda', 'Wave amplitude')}</span>
                  <span className="font-mono text-cyan-300">{waveAmpMm} mm</span>
                </div>
                <input type="range" min="10" max="80" step="2" value={waveAmpMm} onChange={(e) => setWaveAmpMm(Number(e.target.value))} className="w-full accent-cyan-400" />
              </div>
            </div>

            {patternId !== 'image' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">{t('Frecuencia', 'Frequency')}</span>
                    <span className="font-mono text-slate-200">{frequency.toFixed(1)}x</span>
                  </div>
                  <input type="range" min="0.5" max="3.5" step="0.1" value={frequency} onChange={(e) => setFrequency(Number(e.target.value))} className="w-full accent-cyan-400" />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">{t('Fase onda', 'Wave phase')}</span>
                    <span className="font-mono text-slate-200">{phase.toFixed(1)}</span>
                  </div>
                  <input type="range" min="0" max="6.28" step="0.1" value={phase} onChange={(e) => setPhase(Number(e.target.value))} className="w-full accent-cyan-400" />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Grosor madera', 'Wood thickness')}</span>
                  <span className="font-mono text-slate-200">{thicknessMm.toFixed(1)} mm</span>
                </div>
                <input type="range" min="2" max="8" step="0.5" value={thicknessMm} onChange={(e) => setThicknessMm(Number(e.target.value))} className="w-full accent-cyan-400" />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Kerf rieles', 'Rail kerf')}</span>
                  <span className="font-mono text-blue-400">{kerfMm.toFixed(2)} mm</span>
                </div>
                <input type="range" min="0" max="0.35" step="0.01" value={kerfMm} onChange={(e) => setKerfMm(Number(e.target.value))} className="w-full accent-blue-400" />
              </div>
            </div>
          </div>

          {/* Finish & Gallery Lighting */}
          <div className="space-y-3 border-t border-slate-800/80 pt-4">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              {t('Acabado e Iluminación 3D', 'Finish & 3D Lighting')}
            </label>

            <div className="flex flex-wrap gap-1.5">
              {WALL_FINISHES.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFinishId(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] border flex items-center gap-1.5 cursor-pointer transition ${
                    finishId === f.id
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200 font-semibold'
                      : 'bg-[#070b12] border-slate-800 text-slate-400'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: f.face }} />
                  {t(f.name, f.nameEn)}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">{t('Ángulo foco galería', 'Gallery spotlight angle')}</span>
                <span className="font-mono text-amber-300">{lightAngleDeg}°</span>
              </div>
              <input type="range" min="-70" max="70" step="2" value={lightAngleDeg} onChange={(e) => setLightAngleDeg(Number(e.target.value))} className="w-full accent-amber-400" />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">{t('Despiece explotado', 'Exploded view')}</span>
                <span className="font-mono text-emerald-400">{explode}%</span>
              </div>
              <input type="range" min="0" max="100" step="1" value={explode} onChange={(e) => setExplode(Number(e.target.value))} className="w-full accent-emerald-400" />
            </div>
          </div>
        </div>

        {/* Export Footer */}
        <div className="p-3.5 border-t border-slate-800/80 bg-[#080d16] space-y-2">
          <div className="flex justify-between text-[11px] font-mono text-slate-400">
            <span>{t(`${data.stats.partCount} piezas (${data.stats.ribCount} + 2 rieles)`, `${data.stats.partCount} parts (${data.stats.ribCount} + 2 rails)`)}</span>
            <span className="text-cyan-300">{data.stats.totalCutM} m</span>
          </div>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <Download className="w-4 h-4" />
            {t('Descargar SVG (Plancha 1:1 mm)', 'Download SVG (1:1 mm Sheet)')}
          </button>
          <button
            type="button"
            onClick={handleDownloadDxf}
            className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-blue-500/40 text-blue-300 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            {t('Descargar DXF (AutoCAD R12)', 'Download DXF (AutoCAD R12)')}
          </button>
        </div>
      </aside>

      {/* RIGHT VIEWPORT */}
      <main className="flex-1 relative h-full overflow-hidden bg-[#090d14]">
        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
          <div className="pointer-events-auto flex bg-slate-950/85 backdrop-blur-md border border-slate-800 rounded-xl p-1 shadow-xl">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                viewMode === '3d' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              {t('Vista 3D Galería', '3D Gallery View')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                viewMode === '2d' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {t('Despiece 2D', '2D Cut Layout')}
            </button>
          </div>

          {viewMode === '3d' && (
            <div className="pointer-events-auto flex items-center gap-2 bg-slate-950/85 backdrop-blur-md border border-slate-800 rounded-xl px-2.5 py-1 shadow-xl text-xs">
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showWallBackdrop}
                  onChange={(e) => setShowWallBackdrop(e.target.checked)}
                  className="accent-cyan-400 rounded"
                />
                {t('Pared', 'Wall')}
              </label>
              <button
                type="button"
                onClick={handleSavePng}
                title={t('Guardar captura PNG', 'Save PNG snapshot')}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {viewMode === '3d' ? (
          <WallArtViewport3D
            ref={viewportRef}
            data={data}
            finishId={finishId}
            explode={explode}
            lightAngleDeg={lightAngleDeg}
            showWallBackdrop={showWallBackdrop}
          />
        ) : (
          <div className="w-full h-full pt-14">
            <SvgViewer
              widthMm={data.sheetWidthMm}
              heightMm={data.sheetHeightMm}
              title={`Parametric Wall Art 2D — ${data.sheetWidthMm}×${data.sheetHeightMm}mm`}
              onExport={handleDownloadSvg}
            >
              <g id="wall-art-2d">
                {data.placedParts.map((p) => (
                  <g key={p.id}>
                    <polygon
                      points={p.svgOuter.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}
                      fill="rgba(37, 99, 235, 0.06)"
                      stroke="#2563eb"
                      strokeWidth="0.35"
                    />
                    {includeLabels && (
                      <text
                        x={p.labelX}
                        y={p.labelY}
                        fill="#ef4444"
                        fontSize="3.2"
                        fontFamily="monospace"
                        fontWeight="bold"
                        textAnchor="middle"
                      >
                        {p.name}
                      </text>
                    )}
                  </g>
                ))}
              </g>
            </SvgViewer>
          </div>
        )}
      </main>
    </div>
  );
}
