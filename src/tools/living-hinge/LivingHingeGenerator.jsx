import React, { useState, useMemo } from 'react';
import SvgViewer from '../../components/viewer/SvgViewer';
import ExportModal from '../../components/export/ExportModal';
import { generateLivingHinge } from './livingHingeLogic';
import { DxfDocument } from '../../utils/dxfExporter';
import { buildLaserSvgDocument } from '../../utils/svgExporter';
import { useI18n } from '../../i18n/I18nContext';
import { 
  Sliders, 
  RotateCw, 
  Wrench, 
  Layers, 
  Sparkles, 
  Activity, 
  FileText,
  HelpCircle,
  Maximize2
} from 'lucide-react';

export default function LivingHingeGenerator() {
  const { t, lang } = useI18n();

  // Parameters
  const [pieceWidth, setPieceWidth] = useState(180);
  const [pieceHeight, setPieceHeight] = useState(100);
  const [hingeStartX, setHingeStartX] = useState(50);
  const [hingeWidth, setHingeWidth] = useState(80);
  const [cutLength, setCutLength] = useState(14);
  const [gapLength, setGapLength] = useState(2.8);
  const [linePitch, setLinePitch] = useState(2.5);
  const [patternType, setPatternType] = useState('straight');
  const [materialThickness, setMaterialThickness] = useState(3.0);
  const [cornerRadius, setCornerRadius] = useState(4);
  const [kerf, setKerf] = useState(0.15);
  const [includeOuterCut, setIncludeOuterCut] = useState(true);

  const [isExportOpen, setIsExportOpen] = useState(false);

  // Apply Presets
  const applyPreset = (preset) => {
    if (preset === 'book') {
      setPieceWidth(240);
      setPieceHeight(160);
      setHingeStartX(90);
      setHingeWidth(60);
      setCutLength(16);
      setGapLength(3.0);
      setLinePitch(2.5);
      setPatternType('straight');
      setMaterialThickness(3.0);
    } else if (preset === 'tight-box') {
      setPieceWidth(160);
      setPieceHeight(80);
      setHingeStartX(60);
      setHingeWidth(40);
      setCutLength(12);
      setGapLength(2.0);
      setLinePitch(2.0);
      setPatternType('honeycomb');
      setMaterialThickness(3.0);
    } else if (preset === 'bracelet') {
      setPieceWidth(200);
      setPieceHeight(35);
      setHingeStartX(15);
      setHingeWidth(170);
      setCutLength(8);
      setGapLength(2.0);
      setLinePitch(1.8);
      setPatternType('wave');
      setMaterialThickness(2.0);
    }
  };

  const centerHinge = () => {
    const newStart = Math.max(0, Math.round((pieceWidth - hingeWidth) / 2));
    setHingeStartX(newStart);
  };

  // Generate pattern data
  const hingeData = useMemo(() => {
    return generateLivingHinge({
      pieceWidth,
      pieceHeight,
      hingeStartX,
      hingeWidth,
      cutLength,
      gapLength,
      linePitch,
      patternType,
      materialThickness,
      cornerRadius,
      kerf,
      lang,
    });
  }, [
    pieceWidth,
    pieceHeight,
    hingeStartX,
    hingeWidth,
    cutLength,
    gapLength,
    linePitch,
    patternType,
    materialThickness,
    cornerRadius,
    kerf,
    lang,
  ]);

  // Exporter Generators
  const getSvgString = () => {
    const { cutLines } = hingeData;
    let paths = '';

    // Outer boundary
    if (includeOuterCut) {
      if (cornerRadius > 0) {
        paths += `<rect x="0" y="0" width="${pieceWidth}" height="${pieceHeight}" rx="${cornerRadius}" class="cut" />\n`;
      } else {
        paths += `<rect x="0" y="0" width="${pieceWidth}" height="${pieceHeight}" class="cut" />\n`;
      }
    }

    // Cut lines
    paths += `<g id="hinge-cuts" class="cut">\n`;
    for (const line of cutLines) {
      paths += `  <line x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" />\n`;
    }
    paths += `</g>\n`;

    return buildLaserSvgDocument({
      widthMm: pieceWidth,
      heightMm: pieceHeight,
      contentXml: paths,
      title: `Living_Hinge_${pieceWidth}x${pieceHeight}mm`,
      description: `Living Hinge Generator - Pattern: ${patternType}, Thickness: ${materialThickness}mm`,
    });
  };

  const getDxfString = () => {
    const { cutLines } = hingeData;
    const doc = new DxfDocument(pieceHeight);

    // Outer boundary
    if (includeOuterCut) {
      doc.addRect(0, 0, pieceWidth, pieceHeight, 'CUT');
    }

    // Cut lines
    for (const line of cutLines) {
      doc.addLine(line.x1, line.y1, line.x2, line.y2, 'CUT');
    }

    return doc.buildDxf();
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-950">
      {/* Central Interactive Viewer */}
      <div className="flex-1 h-full relative">
        <SvgViewer
          widthMm={pieceWidth}
          heightMm={pieceHeight}
          title={t(`Bisagra Flexible (${patternType.toUpperCase()})`, `Living Hinge (${patternType.toUpperCase()})`)}
          onExport={() => setIsExportOpen(true)}
          kerf={kerf}
        >
          {/* Outer Boundary Piece */}
          {includeOuterCut && (
            <rect
              x="0"
              y="0"
              width={pieceWidth}
              height={pieceHeight}
              rx={cornerRadius}
              fill="rgba(30, 41, 59, 0.4)"
              stroke="#3b82f6"
              strokeWidth="0.4"
            />
          )}

          {/* Hinge zone guide indicator (soft cyan shade) */}
          <rect
            x={hingeStartX}
            y="0"
            width={hingeWidth}
            height={pieceHeight}
            fill="rgba(56, 189, 248, 0.05)"
            stroke="rgba(56, 189, 248, 0.25)"
            strokeWidth="0.2"
            strokeDasharray="2, 2"
          />

          {/* Living hinge cut paths */}
          <g id="hinge-lines">
            {hingeData.cutLines.map((line, idx) => (
              <line
                key={idx}
                x1={line.x1}
                y1={line.y1}
                x2={line.x2}
                y2={line.y2}
                stroke="#3b82f6"
                strokeWidth="0.35"
                strokeLinecap="round"
              />
            ))}
          </g>
        </SvgViewer>
      </div>

      {/* Right Parameters Sidebar */}
      <div className="w-96 h-full bg-slate-900 border-l border-slate-800 flex flex-col z-30 shadow-2xl overflow-y-auto">
        {/* Panel Header */}
        <div className="p-4 border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-rose-500" />
            <h2 className="font-bold text-sm text-white tracking-wide">Living Hinge Studio</h2>
          </div>
          <button
            onClick={() => setIsExportOpen(true)}
            className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold shadow transition-all"
          >
            {t('Exportar', 'Export')}
          </button>
        </div>

        <div className="p-4 space-y-6 text-xs text-slate-300">
          {/* Presets */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              {t('Plantillas Rápidas', 'Quick Presets')}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => applyPreset('book')}
                className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded-lg text-center font-medium transition-colors"
              >
                {t('Lomo Libreta', 'Book Spine')}
              </button>
              <button
                onClick={() => applyPreset('tight-box')}
                className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded-lg text-center font-medium transition-colors"
              >
                {t('Caja 90°', '90° Box')}
              </button>
              <button
                onClick={() => applyPreset('bracelet')}
                className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded-lg text-center font-medium transition-colors"
              >
                {t('Brazalete', 'Bracelet')}
              </button>
            </div>
          </div>

          {/* Pattern Type */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              {t('Patrón de Flexión', 'Flexure Pattern')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'straight', label: 'Línea Recta', labelEn: 'Straight Line', desc: 'Clásico & resistente', descEn: 'Classic & strong' },
                { id: 'honeycomb', label: 'Nido de Abeja', labelEn: 'Honeycomb', desc: 'Curva tridimensional', descEn: '3D multi-axis bend' },
                { id: 'wave', label: 'Onda Sinusoidal', labelEn: 'Sine Wave', desc: 'Orgánico y suave', descEn: 'Organic & smooth' },
                { id: 'crosshatch', label: 'Diamante Flex', labelEn: 'Flex Diamond', desc: 'Alta torsión', descEn: 'High torsion' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPatternType(p.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    patternType === p.id
                      ? 'bg-rose-500/15 border-rose-500 text-white font-medium shadow-sm'
                      : 'bg-slate-800/50 border-slate-700/60 hover:bg-slate-800 text-slate-400'
                  }`}
                >
                  <div className="font-semibold text-xs text-white">{t(p.label, p.labelEn)}</div>
                  <div className="text-[10px] text-slate-400">{t(p.desc, p.descEn)}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Material & Mechanical Card */}
          <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">{t('Espesor del Material:', 'Material Thickness:')}</span>
              <span className="text-cyan-400 font-bold font-mono">{materialThickness} mm</span>
            </div>
            <input
              type="range"
              min="1"
              max="6"
              step="0.5"
              value={materialThickness}
              onChange={(e) => setMaterialThickness(parseFloat(e.target.value))}
              className="w-full accent-rose-500 cursor-pointer"
            />
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
              <div>
                <span className="text-slate-400 block">{t('Radio mín. curvatura:', 'Min. bend radius:')}</span>
                <span className="text-amber-400 font-bold font-mono">
                  R ≈ {hingeData.stats.estimatedMinRadiusMm} mm
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">{t('Flexibilidad:', 'Flexibility:')}</span>
                <span className="text-emerald-400 font-bold">
                  {hingeData.stats.flexibilityRating}
                </span>
              </div>
            </div>
          </div>

          {/* Piece Dimensions */}
          <div className="space-y-3">
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {t('Dimensiones de la Pieza (mm)', 'Piece Dimensions (mm)')}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Ancho Total (X)', 'Total Width (X)')}</span>
                <input
                  type="number"
                  min="20"
                  max="1200"
                  value={pieceWidth}
                  onChange={(e) => setPieceWidth(Math.max(10, parseInt(e.target.value) || 0))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Alto Total (Y)', 'Total Height (Y)')}</span>
                <input
                  type="number"
                  min="20"
                  max="1200"
                  value={pieceHeight}
                  onChange={(e) => setPieceHeight(Math.max(10, parseInt(e.target.value) || 0))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-400">{t('Radio de esquinas exteriores:', 'Outer corner radius:')}</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={cornerRadius}
                  onChange={(e) => setCornerRadius(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-16 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-right text-white font-mono"
                />
                <span className="text-slate-500">mm</span>
              </div>
            </div>
          </div>

          {/* Hinge Zone Position */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                {t('Zona de Bisagra', 'Hinge Zone')}
              </label>
              <button
                onClick={centerHinge}
                className="text-[10px] text-cyan-400 hover:text-cyan-300 font-medium underline"
              >
                {t('Centrar automáticamente', 'Auto-center')}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Inicio X (mm)', 'Start X (mm)')}</span>
                <input
                  type="number"
                  min="0"
                  max={pieceWidth - 10}
                  value={hingeStartX}
                  onChange={(e) => setHingeStartX(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Ancho Bisagra (mm)', 'Hinge Width (mm)')}</span>
                <input
                  type="number"
                  min="5"
                  max={pieceWidth}
                  value={hingeWidth}
                  onChange={(e) => setHingeWidth(Math.max(5, parseInt(e.target.value) || 0))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* Laser Cut Parameters */}
          <div className="space-y-3">
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {t('Parámetros de Corte y Malla', 'Cut & Lattice Parameters')}
            </label>
            
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">{t('Longitud del corte:', 'Cut length:')}</span>
                <span className="text-white font-mono">{cutLength} mm</span>
              </div>
              <input
                type="range"
                min="4"
                max="40"
                step="0.5"
                value={cutLength}
                onChange={(e) => setCutLength(parseFloat(e.target.value))}
                className="w-full accent-rose-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">{t('Paso / Separación columnas:', 'Column pitch / spacing:')}</span>
                <span className="text-white font-mono">{linePitch} mm</span>
              </div>
              <input
                type="range"
                min="1.0"
                max="6.0"
                step="0.1"
                value={linePitch}
                onChange={(e) => setLinePitch(parseFloat(e.target.value))}
                className="w-full accent-rose-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">{t('Puente / Gap de unión:', 'Bridge / connecting gap:')}</span>
                <span className="text-white font-mono">{gapLength} mm</span>
              </div>
              <input
                type="range"
                min="1.0"
                max="8.0"
                step="0.2"
                value={gapLength}
                onChange={(e) => setGapLength(parseFloat(e.target.value))}
                className="w-full accent-rose-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-400">{t('Compensación Kerf:', 'Kerf compensation:')}</span>
                <span className="text-amber-400 font-mono">{kerf} mm</span>
              </div>
              <input
                type="range"
                min="0.0"
                max="0.5"
                step="0.02"
                value={kerf}
                onChange={(e) => setKerf(parseFloat(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Machine Cutting Stats */}
          <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              {t('Telemetría de Corte CAM', 'CAM Cut Telemetry')}
            </span>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">{t('Segmentos de corte:', 'Cut segments:')}</span>
              <span className="font-mono text-cyan-400 font-semibold">{hingeData.stats.lineCount}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">{t('Corte interno flexible:', 'Internal hinge cuts:')}</span>
              <span className="font-mono text-white">{(hingeData.stats.totalInternalCutMm / 1000).toFixed(2)} m</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">{t('Longitud total láser:', 'Total laser cut length:')}</span>
              <span className="font-mono text-rose-400 font-bold">{(hingeData.stats.totalCutLengthMm / 1000).toFixed(2)} m</span>
            </div>
          </div>

          <div className="pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeOuterCut}
                onChange={(e) => setIncludeOuterCut(e.target.checked)}
                className="accent-rose-500 rounded"
              />
              <span className="text-slate-300">{t('Incluir perímetro exterior en el corte', 'Include outer perimeter cut')}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Universal Export Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        defaultFilename={`living-hinge-${patternType}-${pieceWidth}x${pieceHeight}mm`}
        widthMm={pieceWidth}
        heightMm={pieceHeight}
        getSvgString={getSvgString}
        getDxfString={getDxfString}
      />
    </div>
  );
}
