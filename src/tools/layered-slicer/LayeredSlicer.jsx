import React, { useState, useMemo, useRef } from 'react';
import SlicerViewport3D from './SlicerViewport3D';
import SvgViewer from '../../components/viewer/SvgViewer';
import {
  SAMPLE_3D_MODELS,
  buildSampleMesh,
  parseMeshFile,
  runLayeredSlicer,
  exportSlicerSvg,
  exportSlicerDxf,
} from './slicerLogic';
import { downloadSvgFile } from '../../utils/svgExporter';
import { downloadDxfFile } from '../../utils/dxfExporter';
import { useI18n } from '../../i18n/I18nContext';
import {
  Layers,
  Upload,
  Box,
  Download,
  FileCode2,
  Sliders,
  Camera,
  CheckCircle2,
} from 'lucide-react';

export default function LayeredSlicer() {
  const { t, lang } = useI18n();
  const [activeSampleId, setActiveSampleId] = useState('vase');
  const [meshName, setMeshName] = useState('Jarrón Escultórico');
  const [mesh, setMesh] = useState(() => buildSampleMesh('vase'));

  const activeSample = activeSampleId ? SAMPLE_3D_MODELS.find((m) => m.id === activeSampleId) : null;
  const displayMeshName = activeSample ? t(activeSample.name, activeSample.nameEn) : meshName;

  // Slicer settings
  const [targetSizeMm, setTargetSizeMm] = useState(110);
  const [thicknessMm, setThicknessMm] = useState(4.0);
  const [sliceAxis, setSliceAxis] = useState('Z'); // 'Z' | 'Y' | 'X'
  const [includeDowels, setIncludeDowels] = useState(true);
  const [dowelDiameterMm, setDowelDiameterMm] = useState(3.0);
  const [includeLabels, setIncludeLabels] = useState(true);

  // Viewport settings
  const [viewMode, setViewMode] = useState('3d'); // '3d' | '2d'
  const [renderStyle, setRenderStyle] = useState('slices'); // 'slices' | 'hybrid' | 'mesh'
  const [materialMode, setMaterialMode] = useState('birch');
  const [explode, setExplode] = useState(0);
  const [layerLimit, setLayerLimit] = useState(999);

  const fileRef = useRef(null);
  const viewportRef = useRef(null);

  const data = useMemo(
    () =>
      runLayeredSlicer({
        mesh,
        targetSizeMm,
        thicknessMm,
        sliceAxis,
        includeDowels,
        dowelDiameterMm,
      }),
    [mesh, targetSizeMm, thicknessMm, sliceAxis, includeDowels, dowelDiameterMm]
  );

  const totalSlices = data?.stats?.sliceCount || 1;
  const clampedLimit = Math.min(layerLimit, totalSlices);

  const handleSelectSample = (sampleId) => {
    setActiveSampleId(sampleId);
    const meta = SAMPLE_3D_MODELS.find((m) => m.id === sampleId);
    setMeshName(meta?.name || sampleId);
    setMesh(buildSampleMesh(sampleId));
    setLayerLimit(999);
  };

  const handleFileUpload = async (file) => {
    if (!file) return;
    const buf = await file.arrayBuffer();
    const parsed = parseMeshFile(buf, file.name);
    if (!parsed || parsed.triangles.length === 0) {
      alert(t('No se encontraron triángulos válidos en el archivo STL/OBJ.', 'No valid triangles found in the STL/OBJ file.'));
      return;
    }
    setActiveSampleId(null);
    setMeshName(file.name.replace(/\.[^.]+$/, ''));
    setMesh(parsed);
    setLayerLimit(999);
  };

  const handleDownloadSvg = () => {
    if (!data) return;
    const slug = displayMeshName.replace(/\s+/g, '-').toLowerCase();
    downloadSvgFile(`sliced-${slug}-${data.stats.sliceCount}${t('capas', 'layers')}.svg`, exportSlicerSvg(data, { includeLabels, lang }));
  };

  const handleDownloadDxf = () => {
    if (!data) return;
    const slug = displayMeshName.replace(/\s+/g, '-').toLowerCase();
    downloadDxfFile(`sliced-${slug}-${data.stats.sliceCount}${t('capas', 'layers')}.dxf`, exportSlicerDxf(data));
  };

  const handleSavePng = () => {
    const url = viewportRef.current?.capturePng();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `slicer-${displayMeshName.replace(/\s+/g, '-').toLowerCase()}.png`;
    a.click();
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#070b12] text-slate-100">
      {/* LEFT SIDEBAR */}
      <aside className="w-[355px] shrink-0 border-r border-slate-800/80 bg-[#0b111b] flex flex-col h-full">
        <div className="px-4 py-3 border-b border-slate-800/80 bg-[#080d16] flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm text-white">Layered Slicer</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-mono font-bold">
                STL / OBJ
              </span>
            </div>
            <p className="text-[10px] text-slate-400">{t('Rebanador de modelos 3D a láminas láser 2D', 'Slice 3D models into flat 2D laser layers')}</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Upload STL/OBJ */}
          <div className="space-y-2">
            <input
              ref={fileRef}
              type="file"
              accept=".stl,.obj"
              onChange={(e) => {
                if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full p-3 rounded-xl border border-dashed border-slate-700 hover:border-indigo-400 bg-[#070b12] flex items-center gap-3 cursor-pointer transition text-left"
            >
              <div className="p-2 rounded-lg bg-indigo-500/15 text-indigo-400">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-200 truncate">
                  {t('Cargar archivo 3D (.STL / .OBJ)', 'Load 3D file (.STL / .OBJ)')}
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  {t('Activo:', 'Active:')} {displayMeshName} ({mesh?.triangleCount || 0} {t('triángulos', 'triangles')})
                </div>
              </div>
            </button>

            {/* Sample 3D Models */}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {SAMPLE_3D_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectSample(m.id)}
                  title={t(m.desc, m.descEn)}
                  className={`p-2 rounded-lg border text-left transition cursor-pointer ${
                    activeSampleId === m.id
                      ? 'bg-indigo-500/15 border-indigo-400 text-indigo-200'
                      : 'bg-[#070b12] border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{t(m.name, m.nameEn)}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Slicing Controls */}
          <div className="space-y-3 border-t border-slate-800/80 pt-4">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-indigo-400" />
              {t('Parámetros de Rebanado', 'Slicing Parameters')}
            </label>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">{t('Tamaño máximo 3D', 'Max 3D size')}</span>
                <span className="font-mono text-sky-300 font-bold">{targetSizeMm} mm</span>
              </div>
              <input type="range" min="40" max="280" step="5" value={targetSizeMm} onChange={(e) => setTargetSizeMm(Number(e.target.value))} className="w-full accent-sky-400" />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">{t('Grosor del material (capa)', 'Material thickness (layer)')}</span>
                <span className="font-mono text-emerald-400 font-bold">{thicknessMm.toFixed(1)} mm</span>
              </div>
              <input type="range" min="1.5" max="10.0" step="0.5" value={thicknessMm} onChange={(e) => setThicknessMm(Number(e.target.value))} className="w-full accent-emerald-400" />
            </div>

            <div>
              <span className="text-xs text-slate-400 block mb-1.5">{t('Eje de corte', 'Slicing axis')}</span>
              <div className="grid grid-cols-3 gap-1.5">
                {['Z', 'Y', 'X'].map((axis) => (
                  <button
                    key={axis}
                    type="button"
                    onClick={() => setSliceAxis(axis)}
                    className={`py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer transition ${
                      sliceAxis === axis
                        ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                        : 'bg-[#070b12] border-slate-800 text-slate-400'
                    }`}
                  >
                    {t('Eje', 'Axis')} {axis}
                  </button>
                ))}
              </div>
            </div>

            {/* Alignment Dowel Holes */}
            <div className="p-2.5 rounded-xl bg-[#070b12] border border-slate-800 space-y-2">
              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>{t('Taladros para varillas guía', 'Alignment dowel holes')}</span>
                <input
                  type="checkbox"
                  checked={includeDowels}
                  onChange={(e) => setIncludeDowels(e.target.checked)}
                  className="accent-indigo-400 w-4 h-4 rounded"
                />
              </label>
              {includeDowels && (
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">{t('Diámetro pasador', 'Dowel diameter')}</span>
                    <span className="font-mono text-indigo-300">Ø {dowelDiameterMm.toFixed(1)} mm</span>
                  </div>
                  <input type="range" min="2.0" max="8.0" step="0.5" value={dowelDiameterMm} onChange={(e) => setDowelDiameterMm(Number(e.target.value))} className="w-full accent-indigo-400" />
                </div>
              )}
            </div>
          </div>

          {/* 3D Inspection Sliders */}
          <div className="space-y-3 border-t border-slate-800/80 pt-4">
            <div className="grid grid-cols-3 gap-1 bg-[#070b12] p-1 rounded-lg border border-slate-800 text-[11px]">
              {[
                { id: 'slices', label: t('Láminas', 'Slices') },
                { id: 'hybrid', label: t('Híbrido', 'Hybrid') },
                { id: 'mesh', label: t('Malla 3D', '3D Mesh') },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setRenderStyle(st.id)}
                  className={`py-1 rounded font-semibold cursor-pointer ${
                    renderStyle === st.id ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              {[
                { id: 'birch', label: t('Abedul', 'Birch') },
                { id: 'walnut', label: t('Nogal', 'Walnut') },
                { id: 'acrylic', label: t('Acrílico', 'Acrylic') },
              ].map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => setMaterialMode(mat.id)}
                  className={`py-1 rounded-lg border cursor-pointer ${
                    materialMode === mat.id
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200 font-semibold'
                      : 'bg-[#070b12] border-slate-800 text-slate-400'
                  }`}
                >
                  {mat.label}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">{t('Inspección capa por capa', 'Layer-by-layer inspection')}</span>
                <span className="font-mono text-sky-300">{clampedLimit} / {totalSlices}</span>
              </div>
              <input
                type="range"
                min="1"
                max={totalSlices}
                value={clampedLimit}
                onChange={(e) => setLayerLimit(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">{t('Separación explotada', 'Exploded spacing')}</span>
                <span className="font-mono text-emerald-400">{explode}%</span>
              </div>
              <input type="range" min="0" max="100" value={explode} onChange={(e) => setExplode(Number(e.target.value))} className="w-full accent-emerald-400" />
            </div>
          </div>
        </div>

        {/* Export Footer */}
        <div className="p-3.5 border-t border-slate-800/80 bg-[#080d16] space-y-2">
          {data && (
            <div className="flex justify-between text-[11px] font-mono text-slate-400">
              <span className="text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> {data.stats.sliceCount} {t('láminas', 'layers')}
              </span>
              <span>{data.stats.sheetW}×{data.stats.sheetH} mm · {data.stats.totalCutM} m</span>
            </div>
          )}
          <button
            type="button"
            disabled={!data}
            onClick={handleDownloadSvg}
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-400 hover:to-sky-400 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            {t('Descargar SVG (Láminas 1:1 mm)', 'Download SVG (1:1 mm Layers)')}
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={handleDownloadDxf}
            className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-blue-500/40 text-blue-300 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-40"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            {t('Descargar DXF (AutoCAD R12)', 'Download DXF (AutoCAD R12)')}
          </button>
        </div>
      </aside>

      {/* RIGHT VIEWPORT */}
      <main className="flex-1 relative h-full overflow-hidden bg-[#080d14]">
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
              {t('Vista 3D Rebanada', '3D Sliced View')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                viewMode === '2d' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {t('Plancha 2D', '2D Sheet')} ({data?.stats?.sliceCount || 0})
            </button>
          </div>

          {viewMode === '3d' && (
            <button
              type="button"
              onClick={handleSavePng}
              title={t('Guardar captura PNG', 'Save PNG snapshot')}
              className="pointer-events-auto p-2 rounded-xl bg-slate-950/85 border border-slate-800 text-slate-300 hover:text-white cursor-pointer shadow-xl"
            >
              <Camera className="w-4 h-4" />
            </button>
          )}
        </div>

        {viewMode === '3d' ? (
          <SlicerViewport3D
            ref={viewportRef}
            data={data}
            renderStyle={renderStyle}
            explode={explode}
            visibleLayerCount={clampedLimit}
            materialMode={materialMode}
          />
        ) : (
          data && (
            <div className="w-full h-full pt-14">
              <SvgViewer
                widthMm={data.sheetWidthMm}
                heightMm={data.sheetHeightMm}
                title={t(`Layered Slicer 2D — ${data.stats.sliceCount} capas`, `Layered Slicer 2D — ${data.stats.sliceCount} layers`)}
                onExport={handleDownloadSvg}
              >
                <g id="slicer-2d">
                  {data.placedSlices.map((sl) => (
                    <g key={sl.id}>
                      {sl.svgOuters.map((outer, idx) => (
                        <polygon
                          key={`o-${idx}`}
                          points={outer.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}
                          fill="rgba(37, 99, 235, 0.06)"
                          stroke="#2563eb"
                          strokeWidth="0.35"
                        />
                      ))}
                      {sl.svgHoles.map((hole, idx) => (
                        <polygon
                          key={`h-${idx}`}
                          points={hole.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}
                          fill="#070b12"
                          stroke="#2563eb"
                          strokeWidth="0.32"
                        />
                      ))}
                      {includeLabels && (
                        <text
                          x={sl.labelX}
                          y={sl.labelY}
                          fill="#ef4444"
                          fontSize="3.2"
                          fontFamily="monospace"
                          fontWeight="bold"
                          textAnchor="middle"
                          dominantBaseline="central"
                        >
                          {sl.name}
                        </text>
                      )}
                    </g>
                  ))}
                </g>
              </SvgViewer>
            </div>
          )
        )}
      </main>
    </div>
  );
}
