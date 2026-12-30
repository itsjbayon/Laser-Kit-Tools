import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import BoxViewport3D from './BoxViewport3D';
import SvgViewer from '../../components/viewer/SvgViewer';
import {
  BOX_PRESETS,
  MATERIAL_PRESETS,
  LID_TYPES,
  SHEET_PRESETS,
  generateBoxStudio,
  exportBoxStudioDxf,
  exportBoxStudioSvg,
} from './boxStudioEngine';
import { downloadSvgFile } from '../../utils/svgExporter';
import { downloadDxfFile } from '../../utils/dxfExporter';
import { useI18n } from '../../i18n/I18nContext';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Download,
  RotateCcw,
  Play,
  Pause,
  RefreshCw,
  Ruler,
  Eye,
  EyeOff,
  Camera,
  Layers,
  Grid,
  Undo2,
  X,
  CheckCircle2,
  AlertTriangle,
  DoorOpen,
  Cpu,
  Sliders,
  Sparkles,
} from 'lucide-react';

// ============================================================================
// COLLAPSIBLE NUMBERED ACCORDION SECTION
// ============================================================================

function AccordionSection({ number, title, isOpen, onToggle, badge, children }) {
  return (
    <div className="border-b border-[var(--lk-border)]">
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-[var(--lk-elevated)]/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-bold text-[var(--lk-accent)]">{number}</span>
          <span className="text-[11px] font-bold tracking-wider uppercase text-[var(--lk-text)]">{title}</span>
        </div>
        <div className="flex items-center gap-2">
          {badge && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--lk-surface-alt)] text-[var(--lk-text-secondary)] border border-[var(--lk-border)]">
              {badge}
            </span>
          )}
          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5 text-[var(--lk-text-muted)]" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[var(--lk-text-muted)]" />
          )}
        </div>
      </button>
      {isOpen && <div className="px-4 pb-4 pt-1 space-y-3">{children}</div>}
    </div>
  );
}

// ============================================================================
// MAIN BOX STUDIO 3D COMPONENT
// ============================================================================

const DEFAULT_STATE = {
  measureMode: 'inside',
  width: 150,
  height: 55,
  depth: 100,
  thickness: 3.0,
  kerf: 0.15,
  fingerSize: 10,
  alternateCorners: false,
  hasFeet: false,
  footHeight: 10,
  columns: 1,
  rows: 1,
  enableXDividers: true,
  enableYDividers: true,
  dividerBaseTabs: true,
  xDividerRatios: [],
  yDividerRatios: [],
  dividerHeightRatio: 1.0,
  lidType: 'none',
  lidClearance: 0.4,
  slipLidHeight: 22,
  slopeDeg: 0,
};

export default function BoxStudio3D() {
  const { t, lang } = useI18n();
  // Core Box Config State
  const [cfg, setCfg] = useState(DEFAULT_STATE);
  const [materialId, setMaterialId] = useState('birch');
  const [unit, setUnit] = useState('mm'); // 'mm' | 'in'

  // Viewport & 3D Interaction State
  const [viewMode, setViewMode] = useState('3d'); // '3d' | '2d'
  const [assembly, setAssembly] = useState(100); // 0..100
  const [isPlayingAssembly, setIsPlayingAssembly] = useState(false);
  const [lidOpen, setLidOpen] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showDividers, setShowDividers] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);
  const [blueprintMode, setBlueprintMode] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [cameraPreset, setCameraPreset] = useState('perspective');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [hiddenPartIds, setHiddenPartIds] = useState([]);

  // 2D Cutting Plan / Export Modal State
  const [isSvgModalOpen, setIsSvgModalOpen] = useState(false);
  const [partSpacing, setPartSpacing] = useState(4);
  const [optimizePacking, setOptimizePacking] = useState(false);
  const [allowRotation, setAllowRotation] = useState(true);
  const [includeLabels, setIncludeLabels] = useState(true);
  const [sheetPresetId, setSheetPresetId] = useState('auto');

  // Accordion Open States
  const [openSections, setOpenSections] = useState({
    presets: false,
    material: false,
    dimensions: true,
    dividers: false,
    joints: false,
    lid: true,
    view3d: true,
  });

  const viewportRef = useRef(null);

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const updateCfg = useCallback((patch) => {
    setCfg((prev) => ({ ...prev, ...patch }));
  }, []);

  // Unit formatter helpers
  const fmtDim = (mm) => (unit === 'in' ? `${(mm / 25.4).toFixed(2)} in` : `${mm.toFixed(1)} mm`);
  const toDisplay = (mm) => (unit === 'in' ? Number((mm / 25.4).toFixed(3)) : Number(mm.toFixed(1)));
  const fromDisplay = (val) => (unit === 'in' ? Number(val) * 25.4 : Number(val));

  // Sheet dimensions from preset
  const activeSheetPreset = SHEET_PRESETS.find((s) => s.id === sheetPresetId) || SHEET_PRESETS[0];

  // Generate CAD geometry + 2D packed layout
  const boxData = useMemo(() => {
    return generateBoxStudio({
      ...cfg,
      partSpacing,
      optimizePacking,
      allowRotation,
      sheetLimitW: activeSheetPreset.w,
      sheetLimitH: activeSheetPreset.h,
      lang,
    });
  }, [cfg, partSpacing, optimizePacking, allowRotation, activeSheetPreset, lang]);

  // Reset hidden parts if lidType changes drastically
  useEffect(() => {
    setHiddenPartIds([]);
    if (cfg.lidType === 'none') {
      setLidOpen(false);
    }
  }, [cfg.lidType]);

  // Play Assembly Animation (0% -> 100%)
  useEffect(() => {
    if (!isPlayingAssembly) return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      setAssembly((prev) => {
        const next = prev + dt * 28; // ~3.5s full assembly
        if (next >= 100) {
          setIsPlayingAssembly(false);
          return 100;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlayingAssembly]);

  const handleTogglePlayAssembly = () => {
    if (isPlayingAssembly) {
      setIsPlayingAssembly(false);
    } else {
      if (assembly >= 98) setAssembly(0);
      setIsPlayingAssembly(true);
    }
  };

  // Preset application
  const applyPreset = (preset) => {
    setCfg((prev) => ({
      ...prev,
      measureMode: 'inside',
      width: preset.w,
      height: preset.h,
      depth: preset.d,
      thickness: preset.thickness,
      lidType: preset.lidType,
      columns: preset.cols,
      rows: preset.rows,
      xDividerRatios: [],
      yDividerRatios: [],
      slopeDeg: 0,
    }));
    setLidOpen(false);
    setHiddenPartIds([]);
    setAssembly(100);
    setCameraPreset('perspective');
    setCameraTrigger((c) => c + 1);
  };

  const handleReset = () => {
    setCfg(DEFAULT_STATE);
    setMaterialId('birch');
    setAssembly(100);
    setLidOpen(false);
    setHiddenPartIds([]);
    setBlueprintMode(false);
    setShowDimensions(true);
    setAutoRotate(false);
    setCameraPreset('perspective');
    setCameraTrigger((c) => c + 1);
  };

  // 3D Part Click Handlers
  const handleHidePart = useCallback((partId) => {
    setHiddenPartIds((prev) => (prev.includes(partId) ? prev : [...prev, partId]));
  }, []);

  const handleUndoHide = () => {
    setHiddenPartIds((prev) => prev.slice(0, -1));
  };

  const handleToggleLid = useCallback(() => {
    if (cfg.lidType !== 'none') {
      setLidOpen((prev) => !prev);
    }
  }, [cfg.lidType]);

  // Camera Preset Selector
  const handleSelectCamera = (preset) => {
    setCameraPreset(preset);
    setCameraTrigger((c) => c + 1);
  };

  // Save PNG from 3D Viewport
  const handleSavePng = () => {
    const dataUrl = viewportRef.current?.capturePng();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `box-studio_${Math.round(boxData.dims.extW)}x${Math.round(boxData.dims.extH)}x${Math.round(boxData.dims.extD)}mm.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Direct Export DXF & SVG
  const baseFilename = `box_${Math.round(boxData.dims.extW)}x${Math.round(boxData.dims.extH)}x${Math.round(boxData.dims.extD)}_T${cfg.thickness}`;

  const handleDownloadDxf = () => {
    const dxfStr = exportBoxStudioDxf(boxData, { includeLabels: !optimizePacking && includeLabels });
    downloadDxfFile(`${baseFilename}.dxf`, dxfStr);
  };

  const handleDownloadSvg = () => {
    const svgStr = exportBoxStudioSvg(boxData, { includeLabels: !optimizePacking && includeLabels });
    downloadSvgFile(`${baseFilename}.svg`, svgStr);
  };

  // Update individual divider ratio
  const setDividerRatio = (axis, idx, ratioVal) => {
    const count = axis === 'x' ? cfg.columns - 1 : cfg.rows - 1;
    const key = axis === 'x' ? 'xDividerRatios' : 'yDividerRatios';
    const current = [...(cfg[key] || [])];
    for (let i = 0; i < count; i++) {
      if (current[i] === undefined) current[i] = (i + 1) / (count + 1);
    }
    current[idx] = Math.max(0.1, Math.min(0.9, ratioVal));
    updateCfg({ [key]: current });
  };

  const hasMovableLid = cfg.lidType !== 'none';
  const activeMaterial = MATERIAL_PRESETS.find((m) => m.id === materialId) || MATERIAL_PRESETS[0];
  const activeLidInfo = LID_TYPES.find((l) => l.id === cfg.lidType) || LID_TYPES[0];

  // Helper to render 2D SVG sheet elements
  const render2DSheetElements = () => (
    <g id="box-studio-2d-sheet">
      {/* Optional Laser Bed Limit Frame */}
      {activeSheetPreset.w > 0 && (
        <rect
          x="0"
          y="0"
          width={activeSheetPreset.w}
          height={activeSheetPreset.h}
          fill="none"
          stroke={boxData.fitsSheet ? '#10b981' : '#ef4444'}
          strokeWidth="0.6"
          strokeDasharray="4, 3"
        />
      )}

      {boxData.placedPanels.map((p) => (
        <g key={p.id}>
          {/* Outer Cut Path — Blue CAM Standard */}
          <polygon
            points={p.svgPerimeter.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}
            fill="rgba(37, 99, 235, 0.06)"
            stroke="#2563eb"
            strokeWidth="0.38"
            strokeLinejoin="miter"
          />
          {/* Inner Cut Holes / Mortise Slots — Blue CAM Standard */}
          {(p.svgHoles || []).map((hole, hIdx) => (
            <polygon
              key={`${p.id}-h-${hIdx}`}
              points={hole.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}
              fill="rgba(15, 23, 42, 0.65)"
              stroke="#2563eb"
              strokeWidth="0.35"
            />
          ))}
          {/* Engraved Labels — Red CAM Standard */}
          {!optimizePacking && includeLabels && (
            <g>
              <text
                x={p.labelX}
                y={p.labelY - 1.5}
                fill="#ef4444"
                fontSize="3.8"
                fontFamily="monospace"
                fontWeight="bold"
                textAnchor="middle"
              >
                {p.name}
              </text>
              <text
                x={p.labelX}
                y={p.labelY + 3.2}
                fill="#94a3b8"
                fontSize="2.7"
                fontFamily="monospace"
                textAnchor="middle"
              >
                {Math.round(p.width)}×{Math.round(p.height)} mm
              </text>
            </g>
          )}
        </g>
      ))}
    </g>
  );

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#090e14] text-slate-100">
      {/* ====================================================================
          LEFT CONFIGURATION SIDEBAR (Box Studio V2 Style)
         ==================================================================== */}
      <aside className="w-[345px] flex-shrink-0 border-r border-slate-800/90 bg-[#0d141c] flex flex-col h-full">
        {/* Studio Header */}
        <div className="px-4 py-3 border-b border-slate-800/90 flex items-center justify-between bg-[#0a1017]">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <Box className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tracking-tight text-white">Box Studio</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">
                  3D
                </span>
              </div>
              <p className="text-[10px] text-slate-400">{t('Diseñador paramétrico CAD/CAM', 'Parametric CAD/CAM Box Designer')}</p>
            </div>
          </div>

          {/* Unit Switcher MM | IN */}
          <div className="flex bg-[var(--lk-surface-alt)] border border-[var(--lk-border)] rounded-lg p-0.5 text-[10px] font-mono">
            <button
              type="button"
              onClick={() => setUnit('mm')}
              className={`px-2 py-0.5 rounded font-bold transition cursor-pointer ${
                unit === 'mm' ? 'bg-[var(--lk-accent)] text-white lk-on-accent' : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)]'
              }`}
            >
              MM
            </button>
            <button
              type="button"
              onClick={() => setUnit('in')}
              className={`px-2 py-0.5 rounded font-bold transition cursor-pointer ${
                unit === 'in' ? 'bg-[var(--lk-accent)] text-white lk-on-accent' : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)]'
              }`}
            >
              IN
            </button>
          </div>
        </div>

        {/* Scrollable 7 Numbered Accordion Sections */}
        <div className="flex-1 overflow-y-auto">
          {/* 01 PRESETS */}
          <AccordionSection
            number="01"
            title={t('Presets', 'Presets')}
            isOpen={openSections.presets}
            onToggle={() => toggleSection('presets')}
            badge={`${BOX_PRESETS.length}`}
          >
            <div className="grid grid-cols-2 gap-1.5">
              {BOX_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="p-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 text-left transition cursor-pointer group"
                >
                  <div className="text-xs font-semibold text-slate-200 group-hover:text-emerald-300 truncate">
                    {t(p.name, p.nameEn)}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                    {p.w}×{p.h}×{p.d} mm
                  </div>
                </button>
              ))}
            </div>
          </AccordionSection>

          {/* 02 MATERIAL */}
          <AccordionSection
            number="02"
            title={t('Material', 'Material')}
            isOpen={openSections.material}
            onToggle={() => toggleSection('material')}
            badge={t(activeMaterial.name, activeMaterial.nameEn)}
          >
            <div className="grid grid-cols-2 gap-1.5">
              {MATERIAL_PRESETS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMaterialId(m.id)}
                  className={`px-2.5 py-2 rounded-lg border text-left flex items-center gap-2 transition cursor-pointer ${
                    materialId === m.id
                      ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200'
                      : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-sm border border-white/20 flex-shrink-0 shadow-inner"
                    style={{
                      background: m.id === 'acrylic'
                        ? 'linear-gradient(135deg, rgba(125,211,252,0.7), rgba(56,189,248,0.25))'
                        : `linear-gradient(135deg, ${m.faceColor}, ${m.grainColor})`,
                    }}
                  />
                  <span className="text-xs font-medium truncate">{t(m.name, m.nameEn)}</span>
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-500">
              {t(
                'Solo afecta al renderizado 3D (con cantos quemados por láser). El corte DXF/SVG usa siempre tus capas CAM.',
                'Only affects 3D rendering (with laser-charred edges). DXF/SVG export always uses your CAM layers.'
              )}
            </p>
          </AccordionSection>

          {/* 03 DIMENSIONES */}
          <AccordionSection
            number="03"
            title={t('Dimensiones', 'Dimensions')}
            isOpen={openSections.dimensions}
            onToggle={() => toggleSection('dimensions')}
            badge={`${Math.round(boxData.dims.extW)}×${Math.round(boxData.dims.extH)}×${Math.round(boxData.dims.extD)}`}
          >
            {/* Measure Mode Toggle */}
            <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-[11px]">
              {[
                { id: 'inside', label: t('Interior', 'Inside') },
                { id: 'outside', label: t('Exterior', 'Outside') },
                { id: 'cell', label: t('Por celda', 'Per cell') },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateCfg({ measureMode: m.id })}
                  className={`py-1 rounded font-medium transition cursor-pointer ${
                    cfg.measureMode === m.id
                      ? 'bg-[var(--lk-accent)] text-white lk-on-accent font-bold'
                      : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* W, H, D Numeric Inputs + Sliders */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'width', label: t('Ancho', 'Width'), min: 30, max: 500 },
                { key: 'height', label: t('Alto', 'Height'), min: 20, max: 350 },
                { key: 'depth', label: t('Fondo', 'Depth'), min: 30, max: 500 },
              ].map((f) => (
                <div key={f.key} className="bg-slate-950/80 border border-slate-800 rounded-lg p-2">
                  <label className="text-[10px] text-slate-400 block mb-1">{f.label} ({unit})</label>
                  <input
                    type="number"
                    step={unit === 'in' ? '0.1' : '1'}
                    value={toDisplay(cfg[f.key])}
                    onChange={(e) => {
                      const val = fromDisplay(e.target.value);
                      if (!isNaN(val) && val >= 15 && val <= 900) {
                        updateCfg({ [f.key]: val });
                      }
                    }}
                    className="w-full bg-transparent text-sm font-mono font-bold text-white outline-none"
                  />
                </div>
              ))}
            </div>

            {/* Thickness Slider */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">{t('Grosor del material', 'Material thickness')}</span>
                <span className="font-mono text-emerald-400 font-semibold">{fmtDim(cfg.thickness)}</span>
              </div>
              <input
                type="range"
                min="1.5"
                max="10.0"
                step="0.1"
                value={cfg.thickness}
                onChange={(e) => updateCfg({ thickness: Number(e.target.value) })}
                className="w-full accent-emerald-400 cursor-pointer"
              />
              <div className="flex gap-1 mt-1">
                {[2, 3, 4, 5, 6].map((tVal) => (
                  <button
                    key={tVal}
                    type="button"
                    onClick={() => updateCfg({ thickness: tVal })}
                    className={`flex-1 py-0.5 text-[10px] font-mono rounded border cursor-pointer transition ${
                      Math.abs(cfg.thickness - tVal) < 0.05
                        ? 'bg-[var(--lk-accent)] border-[var(--lk-accent)] text-white lk-on-accent font-bold'
                        : 'bg-[var(--lk-surface-alt)] border-[var(--lk-border)] text-[var(--lk-text-muted)] hover:text-[var(--lk-text)]'
                    }`}
                  >
                    {tVal}mm
                  </button>
                ))}
              </div>
            </div>

            {/* Calculated External / Internal Summary */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 p-2.5 rounded-lg bg-slate-950/70 border border-slate-800/80 text-[10px] font-mono">
              <div className="flex justify-between text-slate-400">
                <span>{t('Ext. Ancho:', 'Ext. Width:')}</span>
                <span className="text-slate-200">{fmtDim(boxData.dims.extW)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>{t('Ext. Alto:', 'Ext. Height:')}</span>
                <span className="text-slate-200">{fmtDim(boxData.dims.extH)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>{t('Ext. Fondo:', 'Ext. Depth:')}</span>
                <span className="text-slate-200">{fmtDim(boxData.dims.extD)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>{t('Int. Fondo:', 'Int. Depth:')}</span>
                <span className="text-emerald-400">{fmtDim(boxData.dims.inD)}</span>
              </div>
            </div>
          </AccordionSection>

          {/* 04 DIVISORES */}
          <AccordionSection
            number="04"
            title={t('Divisores', 'Dividers')}
            isOpen={openSections.dividers}
            onToggle={() => toggleSection('dividers')}
            badge={`${boxData.stats.cellCols}×${boxData.stats.cellRows}`}
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Columnas (X)', 'Columns (X)')}</span>
                  <span className="font-mono text-emerald-400 font-bold">{cfg.columns}</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="6"
                  step="1"
                  value={cfg.columns}
                  onChange={(e) => updateCfg({ columns: Number(e.target.value), xDividerRatios: [] })}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Filas (Y)', 'Rows (Y)')}</span>
                  <span className="font-mono text-emerald-400 font-bold">{cfg.rows}</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="6"
                  step="1"
                  value={cfg.rows}
                  onChange={(e) => updateCfg({ rows: Number(e.target.value), yDividerRatios: [] })}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
            </div>

            {(cfg.columns > 1 || cfg.rows > 1) && (
              <>
                <div className="space-y-1.5 pt-1">
                  <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                    <span>{t('Espigas pasantes en la base', 'Through-tabs into base')}</span>
                    <input
                      type="checkbox"
                      checked={cfg.dividerBaseTabs}
                      onChange={(e) => updateCfg({ dividerBaseTabs: e.target.checked })}
                      className="accent-emerald-400 w-4 h-4 rounded"
                    />
                  </label>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">{t('Altura divisores', 'Divider height')}</span>
                    <span className="font-mono text-slate-200">{Math.round(cfg.dividerHeightRatio * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.35"
                    max="1.0"
                    step="0.05"
                    value={cfg.dividerHeightRatio}
                    onChange={(e) => updateCfg({ dividerHeightRatio: Number(e.target.value) })}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>

                {/* Individual Divider Position Sliders */}
                <div className="space-y-2 pt-1 border-t border-slate-800/80">
                  {Array.from({ length: cfg.columns - 1 }).map((_, idx) => {
                    const ratio = cfg.xDividerRatios[idx] !== undefined
                      ? cfg.xDividerRatios[idx]
                      : (idx + 1) / cfg.columns;
                    return (
                      <div key={`xdiv-${idx}`}>
                        <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                          <span>{t('Posición', 'Position')} X{idx + 1}</span>
                          <span className="font-mono text-cyan-300">{fmtDim(ratio * boxData.dims.inW)}</span>
                        </div>
                        <input
                          type="range"
                          min="0.12"
                          max="0.88"
                          step="0.01"
                          value={ratio}
                          onChange={(e) => setDividerRatio('x', idx, Number(e.target.value))}
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      </div>
                    );
                  })}
                  {Array.from({ length: cfg.rows - 1 }).map((_, idx) => {
                    const ratio = cfg.yDividerRatios[idx] !== undefined
                      ? cfg.yDividerRatios[idx]
                      : (idx + 1) / cfg.rows;
                    return (
                      <div key={`ydiv-${idx}`}>
                        <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                          <span>{t('Posición', 'Position')} Y{idx + 1}</span>
                          <span className="font-mono text-cyan-300">{fmtDim(ratio * boxData.dims.inD)}</span>
                        </div>
                        <input
                          type="range"
                          min="0.12"
                          max="0.88"
                          step="0.01"
                          value={ratio}
                          onChange={(e) => setDividerRatio('y', idx, Number(e.target.value))}
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </AccordionSection>

          {/* 05 ENSAMBLES (JOINTS) */}
          <AccordionSection
            number="05"
            title={t('Ensambles', 'Joints')}
            isOpen={openSections.joints}
            onToggle={() => toggleSection('joints')}
            badge={`Kerf ${cfg.kerf.toFixed(2)}`}
          >
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">{t('Tamaño del diente', 'Finger width')}</span>
                <span className="font-mono text-emerald-400">{fmtDim(cfg.fingerSize)}</span>
              </div>
              <input
                type="range"
                min="5"
                max="36"
                step="1"
                value={cfg.fingerSize}
                onChange={(e) => updateCfg({ fingerSize: Number(e.target.value) })}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">{t('Kerf (compensación láser)', 'Kerf (laser compensation)')}</span>
                <span className="font-mono text-blue-400">{cfg.kerf.toFixed(2)} mm</span>
              </div>
              <input
                type="range"
                min="-0.20"
                max="0.40"
                step="0.01"
                value={cfg.kerf}
                onChange={(e) => updateCfg({ kerf: Number(e.target.value) })}
                className="w-full accent-blue-400 cursor-pointer"
              />
              <p className="text-[10px] text-slate-500 mt-0.5">
                {t('Positivo aprieta el encaje; negativo lo deja más suelto.', 'Positive tightens the fit; negative makes it looser.')}
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>{t('Alternar dientes en esquinas', 'Alternate corner fingers')}</span>
                <input
                  type="checkbox"
                  checked={cfg.alternateCorners}
                  onChange={(e) => updateCfg({ alternateCorners: e.target.checked })}
                  className="accent-emerald-400 w-4 h-4 rounded"
                />
              </label>

              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>{t('Patas integradas en base', 'Integrated base feet')}</span>
                <input
                  type="checkbox"
                  checked={cfg.hasFeet}
                  onChange={(e) => updateCfg({ hasFeet: e.target.checked })}
                  className="accent-emerald-400 w-4 h-4 rounded"
                />
              </label>

              {cfg.hasFeet && (
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                    <span>{t('Altura de patas', 'Foot height')}</span>
                    <span className="font-mono text-slate-200">{fmtDim(cfg.footHeight)}</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="25"
                    step="1"
                    value={cfg.footHeight}
                    onChange={(e) => updateCfg({ footHeight: Number(e.target.value) })}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>
              )}
            </div>
          </AccordionSection>

          {/* 06 TAPA */}
          <AccordionSection
            number="06"
            title={t('Tapa', 'Lid')}
            isOpen={openSections.lid}
            onToggle={() => toggleSection('lid')}
            badge={activeLidInfo.id === 'none' ? t('Sin', 'None') : t(activeLidInfo.name, activeLidInfo.nameEn).split(' ')[0]}
          >
            <div className="grid grid-cols-2 gap-1.5">
              {LID_TYPES.map((lt) => (
                <button
                  key={lt.id}
                  type="button"
                  onClick={() => updateCfg({ lidType: lt.id })}
                  className={`px-2 py-1.5 rounded-lg border text-left text-[11px] font-medium transition cursor-pointer ${
                    cfg.lidType === lt.id
                      ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200 font-semibold'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  {t(lt.name, lt.nameEn)}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-500">{t(activeLidInfo.desc, activeLidInfo.descEn)}</p>

            {/* Open box slope control */}
            {cfg.lidType === 'none' && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Inclinación superior (expositor)', 'Top slope (display tray)')}</span>
                  <span className="font-mono text-emerald-400">{cfg.slopeDeg}°</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="28"
                  step="1"
                  value={cfg.slopeDeg}
                  onChange={(e) => updateCfg({ slopeDeg: Number(e.target.value) })}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
            )}

            {/* Slip-on skirt height */}
            {cfg.lidType === 'slip-on' && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Altura falda de tapa', 'Lid skirt height')}</span>
                  <span className="font-mono text-emerald-400">{fmtDim(cfg.slipLidHeight)}</span>
                </div>
                <input
                  type="range"
                  min="12"
                  max={Math.max(20, Math.round(cfg.height * 0.9))}
                  step="1"
                  value={cfg.slipLidHeight}
                  onChange={(e) => updateCfg({ slipLidHeight: Number(e.target.value) })}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
            )}

            {/* Lid clearance for fitted / sliding / slip-on */}
            {['flat', 'handle', 'slide', 'slip-on'].includes(cfg.lidType) && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Holgura de tapa', 'Lid clearance')}</span>
                  <span className="font-mono text-slate-200">{cfg.lidClearance.toFixed(2)} mm</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1.5"
                  step="0.05"
                  value={cfg.lidClearance}
                  onChange={(e) => updateCfg({ lidClearance: Number(e.target.value) })}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
            )}

            {hasMovableLid && (
              <button
                type="button"
                onClick={() => setLidOpen((v) => !v)}
                className={`w-full py-1.5 px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-2 transition cursor-pointer ${
                  lidOpen
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <DoorOpen className="w-3.5 h-3.5" />
                {lidOpen ? t('Cerrar tapa (animación)', 'Close lid (animation)') : t('Abrir tapa (animación)', 'Open lid (animation)')}
              </button>
            )}
          </AccordionSection>

          {/* 07 VISTA 3D */}
          <AccordionSection
            number="07"
            title={t('Vista 3D', '3D View')}
            isOpen={openSections.view3d}
            onToggle={() => toggleSection('view3d')}
            badge={`${Math.round(assembly)}%`}
          >
            {/* Assembly Slider: Flat <-> Exploded <-> Assembled */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300 font-medium">{t('Ensamblaje', 'Assembly')}</span>
                <span className="font-mono text-emerald-400 font-bold">{Math.round(assembly)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={assembly}
                onChange={(e) => {
                  setIsPlayingAssembly(false);
                  setAssembly(Number(e.target.value));
                }}
                className="w-full accent-emerald-400 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <button type="button" onClick={() => setAssembly(0)} className="hover:text-emerald-400 cursor-pointer">{t('Plano (0%)', 'Flat (0%)')}</button>
                <button type="button" onClick={() => setAssembly(50)} className="hover:text-emerald-400 cursor-pointer">{t('Explotada (50%)', 'Exploded (50%)')}</button>
                <button type="button" onClick={() => setAssembly(100)} className="hover:text-emerald-400 cursor-pointer">{t('Montada (100%)', 'Assembled (100%)')}</button>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>{t('Cotas 3D en el modelo', '3D model dimensions')}</span>
                <input
                  type="checkbox"
                  checked={showDimensions}
                  onChange={(e) => setShowDimensions(e.target.checked)}
                  className="accent-emerald-400 w-4 h-4 rounded"
                />
              </label>

              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>{t('Rejilla de referencia', 'Reference grid')}</span>
                <input
                  type="checkbox"
                  checked={showGrid}
                  onChange={(e) => setShowGrid(e.target.checked)}
                  className="accent-emerald-400 w-4 h-4 rounded"
                />
              </label>

              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>{t('Mostrar divisores', 'Show dividers')}</span>
                <input
                  type="checkbox"
                  checked={showDividers}
                  onChange={(e) => setShowDividers(e.target.checked)}
                  className="accent-emerald-400 w-4 h-4 rounded"
                />
              </label>
            </div>

            <div className="text-[10px] text-slate-500 space-y-0.5 pt-1 leading-relaxed">
              <div>{t('• Clic en pared: ocultar para ver el interior', '• Click wall: hide to inspect interior')}</div>
              <div>{t('• Clic en tapa: abrir / cerrar animación', '• Click lid: toggle open / close animation')}</div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={hiddenPartIds.length === 0}
                onClick={handleUndoHide}
                className="py-1.5 px-2 rounded-lg border border-slate-800 bg-slate-900 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                {t('Deshacer', 'Undo')}
              </button>
              <button
                type="button"
                disabled={hiddenPartIds.length === 0}
                onClick={() => setHiddenPartIds([])}
                className="py-1.5 px-2 rounded-lg border border-slate-800 bg-slate-900 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                {t('Ver todo', 'Show all')} {hiddenPartIds.length > 0 ? `(${hiddenPartIds.length})` : ''}
              </button>
            </div>
          </AccordionSection>
        </div>

        {/* Sticky Export Actions Footer */}
        <div className="p-3.5 border-t border-[var(--lk-border)] bg-[var(--lk-surface-alt)] space-y-2">
          <button
            type="button"
            onClick={() => setIsSvgModalOpen(true)}
            className="w-full py-2.5 px-3 rounded-lg lk-btn-primary font-bold text-xs tracking-wide uppercase flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {t('Descargar SVG (Corte láser)', 'Download SVG (Laser Cut)')}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadDxf}
              className="py-2 px-3 rounded-lg bg-[var(--lk-surface)] hover:bg-[var(--lk-elevated)] text-[var(--lk-text)] font-semibold text-xs border border-[var(--lk-border-strong)] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--lk-accent)]" />
              {t('Exportar DXF', 'Export DXF')}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="py-2 px-3 rounded-lg bg-[var(--lk-surface)] hover:bg-[var(--lk-elevated)] text-[var(--lk-text-muted)] hover:text-[var(--lk-text)] font-semibold text-xs border border-[var(--lk-border)] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          RIGHT MAIN INTERACTIVE VIEWPORT (3D WebGL + 2D CAM Toggle)
         ==================================================================== */}
      <main className="flex-1 relative h-full overflow-hidden bg-[#090e14]">
        {/* TOP FLOATING TELEMETRY HUD */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-3">
          {/* Top-Left: View Switcher + Interior Volume */}
          <div className="pointer-events-auto flex items-center gap-2">
            <div className="flex bg-[var(--lk-hud-bg)] backdrop-blur-md border border-[var(--lk-border)] rounded-xl p-1 shadow-xl">
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === '3d'
                    ? 'bg-[var(--lk-accent)] text-white lk-on-accent'
                    : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)]'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                {t('Vista 3D', '3D View')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === '2d'
                    ? 'bg-[var(--lk-accent)] text-white lk-on-accent'
                    : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                {t('Plano 2D', '2D Cut Plan')}
              </button>
            </div>

            <div className="hidden xl:block px-3.5 py-1.5 rounded-xl bg-[var(--lk-hud-bg)] backdrop-blur-md border border-[var(--lk-border)] shadow-xl">
              <div className="text-[9px] font-mono tracking-widest text-[var(--lk-text-muted)] uppercase">{t('Volumen interior', 'Interior volume')}</div>
              <div className="text-sm font-mono font-bold text-[var(--lk-text)]">
                {boxData.stats.interiorVolumeMm3.toLocaleString(lang === 'en' ? 'en-US' : 'es-ES')}{' '}
                <span className="text-[10px] text-[var(--lk-text-muted)] font-normal">mm³</span>
              </div>
            </div>
          </div>

          {/* Top-Center: Cells Counter Pill */}
          <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--lk-hud-bg)] backdrop-blur-md border border-[var(--lk-border)] shadow-xl font-mono text-xs">
            <span className="text-[var(--lk-text-muted)]">{t('CELDAS:', 'CELLS:')}</span>
            <span className="text-[var(--lk-accent)] font-bold">
              {boxData.stats.cellCols} × {boxData.stats.cellRows} = {boxData.stats.cellCount}
            </span>
          </div>

          {/* Top-Right: Parts / Material / Cut Length Card */}
          <div className="px-3.5 py-2 rounded-xl bg-[var(--lk-hud-bg)] backdrop-blur-md border border-[var(--lk-border)] shadow-xl font-mono text-[11px] space-y-0.5 min-w-[165px]">
            <div className="flex justify-between gap-4">
              <span className="text-[var(--lk-text-muted)]">{t('PIEZAS', 'PARTS')}</span>
              <span className="text-[var(--lk-accent)] font-bold">{boxData.stats.partCount}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[var(--lk-text-muted)]">{t('MATERIAL', 'MATERIAL')}</span>
              <span className="text-[var(--lk-text)] font-bold">{boxData.stats.materialAreaCm2} cm²</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[var(--lk-text-muted)]">{t('CORTE', 'CUT')}</span>
              <span className="text-[var(--lk-accent)] font-bold">{boxData.stats.cutLengthM} m</span>
            </div>
          </div>
        </div>

        {/* MAIN VIEWPORT CONTENT */}
        {viewMode === '3d' ? (
          <>
            <BoxViewport3D
              ref={viewportRef}
              boxData={boxData}
              materialId={materialId}
              assembly={assembly}
              lidOpen={lidOpen}
              showGrid={showGrid}
              showDividers={showDividers}
              showDimensions={showDimensions}
              blueprintMode={blueprintMode}
              autoRotate={autoRotate}
              cameraPreset={cameraPreset}
              cameraTrigger={cameraTrigger}
              hiddenPartIds={hiddenPartIds}
              unit={unit}
              onHidePart={handleHidePart}
              onToggleLid={handleToggleLid}
            />

            {/* Bottom-Left Subtle Control Hints */}
            <div className="pointer-events-none hidden lg:flex items-center gap-3 absolute bottom-4 left-4 z-20 text-[10px] font-mono text-slate-500 tracking-wider">
              <span>{t('ARRASTRAR · ROTAR', 'DRAG · ORBIT')}</span>
              <span>·</span>
              <span>{t('RUEDA · ZOOM', 'SCROLL · ZOOM')}</span>
              <span>·</span>
              <span>{t('DERECHO · MOVER', 'RIGHT-CLICK · PAN')}</span>
            </div>

            {/* Bottom-Center Floating Camera & Tools Pill Bar */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 px-2 py-1.5 rounded-2xl bg-[var(--lk-hud-bg)] backdrop-blur-md border border-[var(--lk-border)] shadow-2xl">
              {/* Camera Views */}
              {[
                { id: 'perspective', label: t('PERSPECTIVA', 'PERSPECTIVE') },
                { id: 'front', label: t('FRENTE', 'FRONT') },
                { id: 'top', label: t('SUPERIOR', 'TOP') },
                { id: 'side', label: t('LATERAL', 'SIDE') },
              ].map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleSelectCamera(cam.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[10px] font-mono font-bold tracking-wide transition cursor-pointer ${
                    cameraPreset === cam.id
                      ? 'bg-[var(--lk-accent)] text-white lk-on-accent'
                      : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)] hover:bg-[var(--lk-elevated)]'
                  }`}
                >
                  {cam.label}
                </button>
              ))}

              <div className="w-px h-5 bg-slate-800 mx-1" />

              {/* Open / Close Lid */}
              <button
                type="button"
                disabled={!hasMovableLid}
                onClick={handleToggleLid}
                title={t('Abrir / cerrar tapa', 'Open / close lid')}
                className={`p-1.5 rounded-xl transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  lidOpen ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <DoorOpen className="w-4 h-4" />
              </button>

              {/* Play Assembly Animation */}
              <button
                type="button"
                onClick={handleTogglePlayAssembly}
                title={t('Reproducir animación de montaje', 'Play assembly animation')}
                className={`p-1.5 rounded-xl transition cursor-pointer ${
                  isPlayingAssembly ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                {isPlayingAssembly ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>

              {/* Auto-Rotate */}
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                title={t('Auto-rotación 360°', '360° auto-rotate')}
                className={`p-1.5 rounded-xl transition cursor-pointer ${
                  autoRotate ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <RefreshCw className={`w-4 h-4 ${autoRotate ? 'animate-spin' : ''}`} />
              </button>

              {/* Show 3D Dimensions */}
              <button
                type="button"
                onClick={() => setShowDimensions((v) => !v)}
                title={t('Mostrar cotas 3D', 'Show 3D dimensions')}
                className={`p-1.5 rounded-xl transition cursor-pointer ${
                  showDimensions ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Ruler className="w-4 h-4" />
              </button>

              {/* Blueprint X-Ray Mode */}
              <button
                type="button"
                onClick={() => setBlueprintMode((v) => !v)}
                title={t('Vista Blueprint (Rayos-X)', 'Blueprint (X-Ray) view')}
                className={`p-1.5 rounded-xl transition cursor-pointer ${
                  blueprintMode ? 'bg-cyan-500/25 text-cyan-300' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Box className="w-4 h-4" />
              </button>

              {/* Save PNG Render */}
              <button
                type="button"
                onClick={handleSavePng}
                title={t('Guardar captura PNG del 3D', 'Save 3D PNG snapshot')}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          /* FULLSCREEN 2D CAM SHEET VIEW */
          <div className="w-full h-full flex flex-col pt-16">
            {/* Compact 2D Sheet Toolbar */}
            <div className="px-4 py-2 border-y border-slate-800 bg-slate-900/70 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  <span className="text-slate-400">{t('Corte:', 'Cut:')}</span>
                  <span className="font-mono text-blue-400 font-semibold">{t('Azul (ACI 5)', 'Blue (ACI 5)')}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  <span className="text-slate-400">{t('Etiquetas:', 'Labels:')}</span>
                  <span className="font-mono text-red-400 font-semibold">{t('Rojo (ACI 1)', 'Red (ACI 1)')}</span>
                </span>
                <span className="font-mono text-emerald-400 font-semibold">
                  {t('Plancha:', 'Sheet:')} {boxData.sheetWidthMm} × {boxData.sheetHeightMm} mm
                </span>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={optimizePacking}
                    onChange={(e) => setOptimizePacking(e.target.checked)}
                    className="accent-emerald-400 rounded"
                  />
                  {t('Empaquetado compacto', 'Compact packing')}
                </label>
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeLabels}
                    disabled={optimizePacking}
                    onChange={(e) => setIncludeLabels(e.target.checked)}
                    className="accent-red-400 rounded"
                  />
                  {t('Etiquetas grabadas', 'Engraved labels')}
                </label>
              </div>
            </div>

            <div className="flex-1 relative">
              <SvgViewer
                widthMm={Math.max(boxData.sheetWidthMm, activeSheetPreset.w || 0)}
                heightMm={Math.max(boxData.sheetHeightMm, activeSheetPreset.h || 0)}
                title={`${t('Plano 2D', '2D Cut Plan')} — ${boxData.sheetWidthMm}×${boxData.sheetHeightMm}mm`}
                kerf={cfg.kerf}
                onExport={() => setIsSvgModalOpen(true)}
              >
                {render2DSheetElements()}
              </SvgViewer>
            </div>
          </div>
        )}
      </main>

      {/* ====================================================================
          2D CUTTING PLAN & SVG/DXF EXPORT MODAL (Box Studio V2 Style)
         ==================================================================== */}
      {isSvgModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[90vh] bg-[#0f1722] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#0a1018]">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">{t('Patrón de Corte Láser — SVG / DXF', 'Laser Cut Pattern — SVG / DXF')}</h3>
                  <p className="text-xs text-slate-400">
                    {t(
                      'Escala 1:1 en milímetros · Corte Azul (#2563eb / ACI 5) · Grabado Rojo (#ef4444 / ACI 1)',
                      '1:1 millimeter scale · Blue Cut (#2563eb / ACI 5) · Red Engrave (#ef4444 / ACI 1)'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSvgModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Options Bar */}
            <div className="px-5 py-3 border-b border-slate-800 bg-slate-900/50 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={optimizePacking}
                    onChange={(e) => setOptimizePacking(e.target.checked)}
                    className="accent-emerald-400 w-4 h-4 rounded"
                  />
                  {t('Optimizado (sin texto, máximo aprovechamiento)', 'Optimized (no text, max material yield)')}
                </label>

                {!optimizePacking && (
                  <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeLabels}
                      onChange={(e) => setIncludeLabels(e.target.checked)}
                      className="accent-red-400 w-3.5 h-3.5 rounded"
                    />
                    {t('Etiquetas grabadas', 'Engraved labels')}
                  </label>
                )}

                {optimizePacking && (
                  <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowRotation}
                      onChange={(e) => setAllowRotation(e.target.checked)}
                      className="accent-emerald-400 w-3.5 h-3.5 rounded"
                    />
                    {t('Rotar piezas 90°', 'Rotate parts 90°')}
                  </label>
                )}

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">{t('Separación:', 'Spacing:')}</span>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    step="0.5"
                    value={partSpacing}
                    onChange={(e) => setPartSpacing(Math.max(1, Number(e.target.value)))}
                    className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 font-mono text-white"
                  />
                  <span className="text-slate-500">mm</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">{t('Cama láser:', 'Laser bed:')}</span>
                  <select
                    value={sheetPresetId}
                    onChange={(e) => setSheetPresetId(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-slate-200 font-mono"
                  >
                    {SHEET_PRESETS.map((sp) => (
                      <option key={sp.id} value={sp.id}>{t(sp.name, sp.nameEn || sp.name)}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Sheet size badge */}
              <div className="flex items-center gap-2 font-mono">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-700/60 text-emerald-300 font-bold">
                  {t('Plancha:', 'Sheet:')} {boxData.sheetWidthMm} × {boxData.sheetHeightMm} mm
                </span>
                {activeSheetPreset.w > 0 && (
                  boxData.fitsSheet ? (
                    <span className="flex items-center gap-1 text-emerald-400 text-[11px]">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t('Cabe', 'Fits')}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-amber-400 text-[11px]">
                      <AlertTriangle className="w-3.5 h-3.5" /> {t('Supera cama', 'Exceeds bed')}
                    </span>
                  )
                )}
              </div>
            </div>

            {/* Interactive 2D Cutting Preview */}
            <div className="h-[420px] relative bg-slate-950">
              <SvgViewer
                widthMm={Math.max(boxData.sheetWidthMm, activeSheetPreset.w || 0)}
                heightMm={Math.max(boxData.sheetHeightMm, activeSheetPreset.h || 0)}
                title={`${t('Corte 2D', '2D Cut')} — ${boxData.stats.partCount} ${t('piezas', 'parts')}`}
                canExport={false}
                kerf={cfg.kerf}
              >
                {render2DSheetElements()}
              </SvgViewer>
            </div>

            {/* Modal Footer Download Buttons */}
            <div className="px-5 py-3.5 border-t border-slate-800 bg-[#0a1018] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-400 font-mono">
                {boxData.stats.partCount} {t('piezas', 'parts')} · {boxData.stats.cutLengthM} {t('m de corte', 'm cut length')} · Kerf {cfg.kerf.toFixed(2)} mm
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadDxf}
                  className="py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {t('Descargar DXF (R12)', 'Download DXF (R12)')}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="py-2 px-4 rounded-xl lk-btn-primary font-bold text-xs flex items-center gap-2 shadow-lg transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {t('Descargar SVG (1:1 mm)', 'Download SVG (1:1 mm)')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
