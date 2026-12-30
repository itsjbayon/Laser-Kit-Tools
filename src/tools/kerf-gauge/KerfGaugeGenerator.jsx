import React, { useState, useMemo } from 'react';
import SvgViewer from '../../components/viewer/SvgViewer';
import ExportModal from '../../components/export/ExportModal';
import { generateKerfGauge } from './kerfGaugeLogic';
import { DxfDocument } from '../../utils/dxfExporter';
import { buildLaserSvgDocument } from '../../utils/svgExporter';
import { useI18n } from '../../i18n/I18nContext';
import { 
  Sliders, 
  Ruler, 
  Gauge, 
  CheckCircle, 
  Info, 
  Layers, 
  Sparkles, 
  Copy, 
  Download,
  Key
} from 'lucide-react';

export default function KerfGaugeGenerator() {
  const { t, lang } = useI18n();

  // Parameters
  const [materialLabel, setMaterialLabel] = useState('MDF 3mm');
  const [nominalThickness, setNominalThickness] = useState(3.0);
  const [minWidth, setMinWidth] = useState(2.70);
  const [maxWidth, setMaxWidth] = useState(3.30);
  const [step, setStep] = useState(0.05);
  const [slotDepth, setSlotDepth] = useState(15);
  const [spacing, setSpacing] = useState(10);
  const [holeDiameter, setHoleDiameter] = useState(5);
  const [includePlug, setIncludePlug] = useState(true);

  // Kerf Calculator Assistant
  const [caliperMeasured, setCaliperMeasured] = useState(3.05);
  const [bestFittingSlot, setBestFittingSlot] = useState(2.95);
  const [copiedKerf, setCopiedKerf] = useState(false);

  const [isExportOpen, setIsExportOpen] = useState(false);

  // Presets
  const applyPreset = (presetKey) => {
    if (presetKey === 'mdf3') {
      setMaterialLabel(t('MDF / Chopo 3mm', 'MDF / Poplar 3mm'));
      setNominalThickness(3.0);
      setMinWidth(2.70);
      setMaxWidth(3.30);
      setStep(0.05);
    } else if (presetKey === 'acrylic3') {
      setMaterialLabel(t('Acrílico 3mm', 'Acrylic 3mm'));
      setNominalThickness(3.0);
      setMinWidth(2.60);
      setMaxWidth(3.20);
      setStep(0.05);
    } else if (presetKey === 'wood4') {
      setMaterialLabel(t('Contrachapado 4mm', 'Plywood 4mm'));
      setNominalThickness(4.0);
      setMinWidth(3.70);
      setMaxWidth(4.30);
      setStep(0.05);
    } else if (presetKey === 'fine') {
      setMaterialLabel(t('Test Fino 3mm', 'Fine Test 3mm'));
      setNominalThickness(3.0);
      setMinWidth(2.86);
      setMaxWidth(3.14);
      setStep(0.02);
    }
  };

  // Generate geometry
  const gaugeData = useMemo(() => {
    return generateKerfGauge({
      nominalThickness,
      minWidth,
      maxWidth,
      step,
      slotDepth,
      spacing,
      margin: 8,
      holeDiameter,
      includePlug,
      materialLabel,
      lang,
    });
  }, [
    nominalThickness,
    minWidth,
    maxWidth,
    step,
    slotDepth,
    spacing,
    holeDiameter,
    includePlug,
    materialLabel,
    lang,
  ]);

  // Calculated Kerf
  const calculatedKerf = Math.max(0, parseFloat((caliperMeasured - bestFittingSlot).toFixed(3)));

  // SVG Polygon path string
  const perimeterSvgPath = useMemo(() => {
    const pts = gaugeData.perimeterPoints;
    if (!pts || pts.length === 0) return '';
    return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ') + ' Z';
  }, [gaugeData.perimeterPoints]);

  // Export generators
  const getSvgString = () => {
    let xml = '';

    // Main gauge comb cut perimeter
    xml += `<path d="${perimeterSvgPath}" class="cut" />\n`;

    // Hanger hole cut
    if (gaugeData.hole) {
      xml += `<circle cx="${gaugeData.hole.cx}" cy="${gaugeData.hole.cy}" r="${gaugeData.hole.r}" class="cut" />\n`;
    }

    // Plug piece cut
    if (gaugeData.plugGeometry) {
      const p = gaugeData.plugGeometry;
      xml += `
      <g id="test-plug" class="cut">
        <rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="3" />
        <circle cx="${p.x + p.width / 2}" cy="${p.y + 6}" r="2" />
      </g>\n`;
    }

    // Engraved labels
    xml += `<g id="labels" class="engrave" fill="#ef4444" font-family="monospace" text-anchor="middle">\n`;
    for (const lbl of gaugeData.labels) {
      xml += `  <text x="${lbl.x}" y="${lbl.y}" font-size="3.2" transform="rotate(-90 ${lbl.x} ${lbl.y})">${lbl.text}</text>\n`;
    }
    // Header title
    xml += `  <text x="${gaugeData.headerText.x}" y="${gaugeData.headerText.y}" font-size="3.5" font-weight="bold" text-anchor="start">${gaugeData.headerText.title}</text>\n`;
    xml += `  <text x="${gaugeData.headerText.x}" y="${gaugeData.headerText.y + 5}" font-size="2.4" text-anchor="start">${gaugeData.headerText.subtitle}</text>\n`;
    xml += `</g>\n`;

    return buildLaserSvgDocument({
      widthMm: Math.round(gaugeData.pieceWidth),
      heightMm: Math.round(gaugeData.pieceHeight),
      contentXml: xml,
      title: `Kerf_Gauge_${materialLabel.replace(/\s+/g, '_')}`,
      description: `Laser Kit - Kerf & Fit Gauge Generator for ${materialLabel}`,
    });
  };

  const getDxfString = () => {
    const doc = new DxfDocument(gaugeData.pieceHeight);

    // Perimeter polyline
    doc.addPolyline(gaugeData.perimeterPoints, true, 'CUT');

    // Hanger hole
    if (gaugeData.hole) {
      doc.addCircle(gaugeData.hole.cx, gaugeData.hole.cy, gaugeData.hole.r, 'CUT');
    }

    // Plug
    if (gaugeData.plugGeometry) {
      const p = gaugeData.plugGeometry;
      doc.addRect(p.x, p.y, p.width, p.height, 'CUT');
      doc.addCircle(p.x + p.width / 2, p.y + 6, 2, 'CUT');
    }

    return doc.buildDxf();
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-950">
      {/* Central SVG Viewer */}
      <div className="flex-1 h-full relative">
        <SvgViewer
          widthMm={Math.round(gaugeData.pieceWidth)}
          heightMm={Math.round(gaugeData.pieceHeight)}
          title={t(`Calibre de Holguras (${materialLabel})`, `Kerf & Tolerance Gauge (${materialLabel})`)}
          onExport={() => setIsExportOpen(true)}
        >
          {/* Main Comb Piece */}
          <path
            d={perimeterSvgPath}
            fill="rgba(30, 41, 59, 0.45)"
            stroke="#3b82f6"
            strokeWidth="0.4"
          />

          {/* Hanger Hole */}
          {gaugeData.hole && (
            <circle
              cx={gaugeData.hole.cx}
              cy={gaugeData.hole.cy}
              r={gaugeData.hole.r}
              fill="rgba(15, 23, 42, 0.9)"
              stroke="#3b82f6"
              strokeWidth="0.4"
            />
          )}

          {/* Slot Width Engraved Labels */}
          <g id="slot-labels">
            {gaugeData.labels.map((lbl, idx) => (
              <text
                key={idx}
                x={lbl.x}
                y={lbl.y}
                fill="#ef4444"
                fontSize="3.2"
                fontFamily="monospace"
                fontWeight="bold"
                textAnchor="middle"
                transform={`rotate(-90 ${lbl.x} ${lbl.y})`}
              >
                {lbl.text}
              </text>
            ))}
          </g>

          {/* Header Title & Specs */}
          <g id="header-text">
            <text
              x={gaugeData.headerText.x}
              y={gaugeData.headerText.y}
              fill="#ef4444"
              fontSize="3.5"
              fontWeight="bold"
              fontFamily="monospace"
            >
              {gaugeData.headerText.title}
            </text>
            <text
              x={gaugeData.headerText.x}
              y={gaugeData.headerText.y + 5}
              fill="#f87171"
              fontSize="2.4"
              fontFamily="monospace"
            >
              {gaugeData.headerText.subtitle}
            </text>
          </g>

          {/* Optional Test Plug Key */}
          {gaugeData.plugGeometry && (
            <g id="test-plug-preview">
              <rect
                x={gaugeData.plugGeometry.x}
                y={gaugeData.plugGeometry.y}
                width={gaugeData.plugGeometry.width}
                height={gaugeData.plugGeometry.height}
                rx="3"
                fill="rgba(30, 41, 59, 0.45)"
                stroke="#3b82f6"
                strokeWidth="0.4"
              />
              <circle
                cx={gaugeData.plugGeometry.x + gaugeData.plugGeometry.width / 2}
                cy={gaugeData.plugGeometry.y + 6}
                r="2"
                fill="rgba(15, 23, 42, 0.9)"
                stroke="#3b82f6"
                strokeWidth="0.4"
              />
              <text
                x={gaugeData.plugGeometry.x + gaugeData.plugGeometry.width / 2}
                y={gaugeData.plugGeometry.y + 14}
                fill="#ef4444"
                fontSize="2.6"
                fontWeight="bold"
                fontFamily="monospace"
                textAnchor="middle"
              >
                TEST PIN
              </text>
              <text
                x={gaugeData.plugGeometry.x + gaugeData.plugGeometry.width / 2}
                y={gaugeData.plugGeometry.y + 19}
                fill="#f87171"
                fontSize="2.2"
                fontFamily="monospace"
                textAnchor="middle"
              >
                {nominalThickness}mm
              </text>
            </g>
          )}
        </SvgViewer>
      </div>

      {/* Right Parameters Sidebar */}
      <div className="w-96 h-full bg-slate-900 border-l border-slate-800 flex flex-col z-30 shadow-2xl overflow-y-auto">
        <div className="p-4 border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gauge className="w-5 h-5 text-cyan-400" />
            <h2 className="font-bold text-sm text-white">{t('Calibre de Holguras Kerf', 'Kerf & Tolerance Gauge')}</h2>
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
              {t('Plantillas de Material', 'Material Presets')}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => applyPreset('mdf3')}
                className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded-lg text-center font-medium transition-colors"
              >
                {t('MDF 3mm (±0.3mm)', 'MDF 3mm (±0.3mm)')}
              </button>
              <button
                onClick={() => applyPreset('acrylic3')}
                className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded-lg text-center font-medium transition-colors"
              >
                {t('Metacrilato 3mm', 'Acrylic 3mm')}
              </button>
              <button
                onClick={() => applyPreset('wood4')}
                className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded-lg text-center font-medium transition-colors"
              >
                {t('Contrachapado 4mm', 'Plywood 4mm')}
              </button>
              <button
                onClick={() => applyPreset('fine')}
                className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 rounded-lg text-center font-medium transition-colors"
              >
                {t('Alta Precisión (0.02)', 'High Precision (0.02)')}
              </button>
            </div>
          </div>

          {/* Material Name input */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              {t('Etiqueta Grabada del Material', 'Engraved Material Label')}
            </label>
            <input
              type="text"
              value={materialLabel}
              onChange={(e) => setMaterialLabel(e.target.value)}
              placeholder={t('Ej: DM 3mm Leroy Merlin', 'e.g. 3mm Birch Plywood')}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
            />
          </div>

          {/* Slot Range & Step */}
          <div className="space-y-3 p-3 bg-slate-950/70 border border-slate-800 rounded-xl">
            <span className="font-bold text-white uppercase text-[10px] tracking-wider block">
              {t('Rango de Ranuras de Prueba (mm)', 'Test Slot Range (mm)')}
            </span>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Ancho Mínimo', 'Min Width')}</span>
                <input
                  type="number"
                  step="0.05"
                  value={minWidth}
                  onChange={(e) => setMinWidth(parseFloat(e.target.value) || 1)}
                  className="w-full bg-slate-900 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Ancho Máximo', 'Max Width')}</span>
                <input
                  type="number"
                  step="0.05"
                  value={maxWidth}
                  onChange={(e) => setMaxWidth(parseFloat(e.target.value) || 1)}
                  className="w-full bg-slate-900 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
            </div>

            <div>
              <span className="text-slate-400 text-[10px] block mb-1.5">{t('Incremento / Paso entre ranuras', 'Slot Increment / Step')}</span>
              <div className="grid grid-cols-3 gap-1.5">
                {[0.02, 0.05, 0.10].map((s) => (
                  <button
                    key={s}
                    onClick={() => setStep(s)}
                    className={`py-1 rounded text-center font-mono font-semibold transition-all ${
                      step === s
                        ? 'bg-cyan-500 text-slate-950 shadow-sm'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    +{s.toFixed(2)} mm
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
              <span className="text-slate-400">{t('Total de ranuras graduadas:', 'Total graduated slots:')}</span>
              <span className="font-mono text-cyan-400 font-bold">{gaugeData.stats.slotCount} {t('ranuras', 'slots')}</span>
            </div>
          </div>

          {/* Geometry Details */}
          <div className="space-y-3">
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {t('Geometría del Peine', 'Comb Geometry')}
            </label>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Profundidad ranura', 'Slot depth')}</span>
                <input
                  type="number"
                  value={slotDepth}
                  onChange={(e) => setSlotDepth(parseInt(e.target.value) || 5)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Separación ranuras', 'Slot spacing')}</span>
                <input
                  type="number"
                  value={spacing}
                  onChange={(e) => setSpacing(parseInt(e.target.value) || 5)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-400">{t('Orificio para llavero / colgador:', 'Keychain / hanger hole:')}</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={holeDiameter}
                  onChange={(e) => setHoleDiameter(parseInt(e.target.value) || 0)}
                  className="w-16 bg-slate-950 border border-slate-700 rounded p-1 text-right text-white font-mono"
                />
                <span className="text-slate-500">mm</span>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePlug}
                  onChange={(e) => setIncludePlug(e.target.checked)}
                  className="accent-cyan-500 rounded"
                />
                <span className="text-slate-200">{t('Incluir pieza macho de inserción', 'Include test plug insert')}</span>
              </label>
            </div>
          </div>

          {/* Kerf Deduction Assistant */}
          <div className="p-3.5 bg-gradient-to-br from-slate-950 to-slate-900 border border-cyan-900/60 rounded-xl space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <span className="font-bold text-white text-xs">{t('Calculador de Kerf Real', 'Actual Kerf Calculator')}</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-normal">
              {t(
                'Tras cortar esta pieza y probar el material, introduce tus medidas para obtener el Kerf exacto del láser:',
                'After cutting this gauge and test-fitting your material, enter your measurements to calculate exact laser kerf:'
              )}
            </p>

            <div className="space-y-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('1. Grosor real con calibre digital (mm):', '1. Real thickness via digital caliper (mm):')}</span>
                <input
                  type="number"
                  step="0.01"
                  value={caliperMeasured}
                  onChange={(e) => setCaliperMeasured(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('2. Ranura donde encajó a presión (mm):', '2. Tight press-fit slot width (mm):')}</span>
                <input
                  type="number"
                  step="0.01"
                  value={bestFittingSlot}
                  onChange={(e) => setBestFittingSlot(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-white font-mono"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-slate-400 text-[10px] block">{t('Kerf del Haz Láser:', 'Laser Beam Kerf:')}</span>
                <span className="text-amber-400 font-mono font-bold text-sm">
                  {calculatedKerf.toFixed(3)} mm
                </span>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(calculatedKerf.toFixed(3));
                  setCopiedKerf(true);
                  setTimeout(() => setCopiedKerf(false), 2000);
                }}
                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded text-[11px] flex items-center gap-1 transition-colors"
              >
                {copiedKerf ? (
                  <>
                    <CheckCircle className="w-3 h-3 text-emerald-400" />
                    <span>{t('Copiado', 'Copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>{t('Copiar', 'Copy')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Universal Export Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        defaultFilename={`${t('calibre-kerf', 'kerf-gauge')}-${materialLabel.replace(/\s+/g, '-').toLowerCase()}`}
        widthMm={Math.round(gaugeData.pieceWidth)}
        heightMm={Math.round(gaugeData.pieceHeight)}
        getSvgString={getSvgString}
        getDxfString={getDxfString}
      />
    </div>
  );
}
