import React, { useState, useMemo } from 'react';
import SvgViewer from '../../components/viewer/SvgViewer';
import ExportModal from '../../components/export/ExportModal';
import { buildLaserSvgDocument } from '../../utils/svgExporter';
import { DxfDocument } from '../../utils/dxfExporter';
import { useI18n } from '../../i18n/I18nContext';
import { 
  Calculator, 
  Euro, 
  Clock, 
  Layers, 
  TrendingUp, 
  Printer, 
  FileCheck, 
  Tag, 
  ShieldAlert, 
  Percent,
  Package,
  Wrench,
  Download
} from 'lucide-react';

export default function ProfitCalculator() {
  const { t, lang } = useI18n();
  // --- 1. Material Inputs ---
  const [sheetWidth, setSheetWidth] = useState(600); // mm
  const [sheetHeight, setSheetHeight] = useState(400); // mm
  const [sheetPrice, setSheetPrice] = useState(14.50); // €
  const [partWidth, setPartWidth] = useState(150); // mm
  const [partHeight, setPartHeight] = useState(100); // mm
  const [wasteFactorPct, setWasteFactorPct] = useState(15); // %
  const [hardwareCostPerUnit, setHardwareCostPerUnit] = useState(0.50); // € (screws, magnets, glue, packaging)

  // --- 2. Machine & Laser Inputs ---
  const [cutMinutes, setCutMinutes] = useState(2.5); // min per unit
  const [engraveMinutes, setEngraveMinutes] = useState(1.0); // min per unit
  const [laserHourlyRate, setLaserHourlyRate] = useState(45.0); // €/hour machine CAM rate
  const [electricityRateKwh, setElectricityRateKwh] = useState(0.24); // €/kWh
  const [laserDrawKw, setLaserDrawKw] = useState(1.5); // kW total machine draw

  // --- 3. Labor & Workshop Overhead ---
  const [designPrepMinutes, setDesignPrepMinutes] = useState(15); // total order prep
  const [designHourlyRate, setDesignHourlyRate] = useState(30.0); // €/hr
  const [postProcessMinutes, setPostProcessMinutes] = useState(2.0); // sanding/weeding per unit
  const [laborHourlyRate, setLaborHourlyRate] = useState(22.0); // €/hr
  const [overheadPct, setOverheadPct] = useState(15); // % of direct costs

  // --- 4. Order & Margins ---
  const [orderQuantity, setOrderQuantity] = useState(10); // units
  const [profitMarginPct, setProfitMarginPct] = useState(45); // %
  const [rushSurchargePct, setRushSurchargePct] = useState(0); // 0%, 25%, 50%
  const [vatPct, setVatPct] = useState(21); // % IVA

  const [activeTab, setActiveTab] = useState('quote'); // 'quote' | 'tag'
  const [isExportOpen, setIsExportOpen] = useState(false);

  // --- Calculations ---
  const calculations = useMemo(() => {
    const qty = Math.max(1, orderQuantity);

    // Material cost per piece
    const sheetAreaMm2 = sheetWidth * sheetHeight;
    const partAreaMm2 = partWidth * partHeight;
    const effectivePartArea = partAreaMm2 * (1 + wasteFactorPct / 100);
    const materialCostPerUnit = (effectivePartArea / Math.max(1, sheetAreaMm2)) * sheetPrice + hardwareCostPerUnit;
    const totalMaterialCost = materialCostPerUnit * qty;

    // Laser & Electricity running cost
    const totalCutMin = cutMinutes * qty;
    const totalEngraveMin = engraveMinutes * qty;
    const totalLaserHours = (totalCutMin + totalEngraveMin) / 60;
    const laserMachineCost = totalLaserHours * laserHourlyRate;
    const electricityCost = totalLaserHours * laserDrawKw * electricityRateKwh;
    const totalLaserRunCost = laserMachineCost + electricityCost;
    const laserCostPerUnit = totalLaserRunCost / qty;

    // Labor cost
    const designCostTotal = (designPrepMinutes / 60) * designHourlyRate;
    const postProcessHours = (postProcessMinutes * qty) / 60;
    const postProcessCostTotal = postProcessHours * laborHourlyRate;
    const totalLaborCost = designCostTotal + postProcessCostTotal;
    const laborCostPerUnit = totalLaborCost / qty;

    // Direct Cost & Overhead
    const directCostTotal = totalMaterialCost + totalLaserRunCost + totalLaborCost;
    const overheadCostTotal = directCostTotal * (overheadPct / 100);
    const totalCostOfGoods = directCostTotal + overheadCostTotal;
    const costPerUnit = totalCostOfGoods / qty;

    // Margin & Selling Price
    // Price = Cost / (1 - Margin%)
    const marginMultiplier = 1 / (1 - Math.min(profitMarginPct, 95) / 100);
    let baseSubtotal = totalCostOfGoods * marginMultiplier;

    // Rush surcharge
    if (rushSurchargePct > 0) {
      baseSubtotal *= (1 + rushSurchargePct / 100);
    }

    const subtotalPerUnit = baseSubtotal / qty;
    const vatTotal = baseSubtotal * (vatPct / 100);
    const grandTotal = baseSubtotal + vatTotal;
    const grandTotalPerUnit = grandTotal / qty;

    const netProfitTotal = baseSubtotal - totalCostOfGoods;
    const netProfitPerUnit = netProfitTotal / qty;

    // Breakdowns percentages for display
    const matPct = Math.round((totalMaterialCost / totalCostOfGoods) * 100) || 0;
    const laserPct = Math.round((totalLaserRunCost / totalCostOfGoods) * 100) || 0;
    const laborPct = Math.round((totalLaborCost / totalCostOfGoods) * 100) || 0;
    const overPct = Math.round((overheadCostTotal / totalCostOfGoods) * 100) || 0;

    return {
      qty,
      materialCostPerUnit,
      totalMaterialCost,
      laserCostPerUnit,
      totalLaserRunCost,
      laborCostPerUnit,
      totalLaborCost,
      overheadCostTotal,
      costPerUnit,
      totalCostOfGoods,
      subtotalPerUnit,
      baseSubtotal,
      vatTotal,
      grandTotal,
      grandTotalPerUnit,
      netProfitTotal,
      netProfitPerUnit,
      matPct,
      laserPct,
      laborPct,
      overPct,
      wholesaleSuggested: subtotalPerUnit * 0.75, // recommended wholesale price
    };
  }, [
    sheetWidth,
    sheetHeight,
    sheetPrice,
    partWidth,
    partHeight,
    wasteFactorPct,
    hardwareCostPerUnit,
    cutMinutes,
    engraveMinutes,
    laserHourlyRate,
    electricityRateKwh,
    laserDrawKw,
    designPrepMinutes,
    designHourlyRate,
    postProcessMinutes,
    laborHourlyRate,
    overheadPct,
    orderQuantity,
    profitMarginPct,
    rushSurchargePct,
    vatPct,
  ]);

  // SVG Workshop Ticket Dimensions (Job Badge to engrave/cut as sample)
  const tagWidth = 100;
  const tagHeight = 60;

  const getSvgString = () => {
    const xml = `
      <rect x="0" y="0" width="${tagWidth}" height="${tagHeight}" rx="4" class="cut" />
      <circle cx="6" cy="6" r="2.5" class="cut" />
      <g id="engraved-ticket" class="engrave" fill="#06b6d4" font-family="monospace">
        <text x="14" y="10" font-size="4" font-weight="bold">BEAMFORGE WORKSHOP</text>
        <text x="14" y="15" font-size="2.8">${t(`PEDIDO: #${orderQuantity} UNIDADES`, `ORDER: #${orderQuantity} UNITS`)}</text>
        <text x="6" y="24" font-size="2.6">${t('PIEZA:', 'PART:')} ${partWidth}x${partHeight}mm</text>
        <text x="6" y="29" font-size="2.6">${t('TIEMPO:', 'TIME:')} ${(cutMinutes + engraveMinutes).toFixed(1)} ${t('min/ud', 'min/unit')}</text>
        <text x="6" y="34" font-size="2.6">${t('COSTE UNIT:', 'UNIT COST:')} €${calculations.costPerUnit.toFixed(2)}</text>
        <text x="6" y="42" font-size="3.8" font-weight="bold" fill="#ef4444">${t('PVP:', 'PRICE:')} €${calculations.subtotalPerUnit.toFixed(2)} ${t('+ IVA', '+ VAT')}</text>
        <text x="6" y="48" font-size="2.4" fill="#a855f7">TOTAL: €${calculations.grandTotal.toFixed(2)} ${t('(IVA inc)', '(VAT incl.)')}</text>
      </g>
    `;

    return buildLaserSvgDocument({
      widthMm: tagWidth,
      heightMm: tagHeight,
      contentXml: xml,
      title: `Job_Ticket_${orderQuantity}pcs`,
      description: 'Laser Job Ticket and Cost Tag',
    });
  };

  const getDxfString = () => {
    const doc = new DxfDocument(tagHeight);
    doc.addRect(0, 0, tagWidth, tagHeight, 'CUT');
    doc.addCircle(6, 6, 2.5, 'CUT');
    return doc.buildDxf();
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-950">
      {/* Main Workspace (Split between Quote Dashboard & Laser Job Tag Viewer) */}
      <div className="flex-1 h-full flex flex-col overflow-hidden">
        {/* Sub-header navigation tabs */}
        <div className="px-6 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-emerald-400" />
            <h1 className="font-bold text-base text-white">Profit & Workshop Cost Calculator</h1>
            <span className="px-2 py-0.5 text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800 rounded-full font-mono">
              {t('Fase 1: Taller CAM', 'Phase 1: CAM Workshop')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('quote')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'quote'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/40'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <FileCheck className="w-4 h-4" />
              {t('Presupuesto & Rentabilidad', 'Quote & Profitability')}
            </button>
            <button
              onClick={() => setActiveTab('tag')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'tag'
                  ? 'bg-rose-600 text-white shadow-lg shadow-rose-950/40'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Tag className="w-4 h-4" />
              {t('Placa / Etiqueta Láser (SVG)', 'Laser Job Tag (SVG)')}
            </button>
          </div>
        </div>

        {/* Tab 1: Financial Quote & Metrics Dashboard */}
        {activeTab === 'quote' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Top Cards: Big Numbers */}
            <div className="grid grid-cols-4 gap-4">
              <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl">
                <span className="text-xs text-slate-400 block mb-1">{t('Precio Unitario Sugerido (PVP)', 'Suggested Unit Price (Retail)')}</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono text-emerald-400">
                    €{calculations.subtotalPerUnit.toFixed(2)}
                  </span>
                  <span className="text-[11px] text-slate-400">{t('+ IVA', '+ VAT')}</span>
                </div>
                <div className="mt-2 text-[11px] text-slate-500">
                  {t('Total Pedido:', 'Order Subtotal:')} <strong className="text-slate-200">€{calculations.baseSubtotal.toFixed(2)}</strong>
                </div>
              </div>

              <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl">
                <span className="text-xs text-slate-400 block mb-1">{t('Coste Real de Producción', 'Actual Production Cost')}</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono text-amber-400">
                    €{calculations.costPerUnit.toFixed(2)}
                  </span>
                  <span className="text-[11px] text-slate-400">{t('/ unidad', '/ unit')}</span>
                </div>
                <div className="mt-2 text-[11px] text-slate-500">
                  {t('Coste Lote', 'Batch Cost')} ({calculations.qty} {t('uds', 'pcs')}): <strong className="text-slate-200">€{calculations.totalCostOfGoods.toFixed(2)}</strong>
                </div>
              </div>

              <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl">
                <span className="text-xs text-slate-400 block mb-1">{t('Beneficio Neto Limpio', 'Clean Net Profit')}</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono text-cyan-400">
                    €{calculations.netProfitTotal.toFixed(2)}
                  </span>
                  <span className="text-[11px] text-emerald-400 font-bold">({profitMarginPct}%)</span>
                </div>
                <div className="mt-2 text-[11px] text-slate-500">
                  {t('Margen por unidad:', 'Profit per unit:')} <strong className="text-cyan-300">€{calculations.netProfitPerUnit.toFixed(2)}</strong>
                </div>
              </div>

              <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl">
                <span className="text-xs text-slate-400 block mb-1">{t('Total Factura al Cliente', 'Customer Invoice Total')}</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono text-white">
                    €{calculations.grandTotal.toFixed(2)}
                  </span>
                  <span className="text-[11px] text-slate-400">({vatPct}% {t('IVA', 'VAT')})</span>
                </div>
                <div className="mt-2 text-[11px] text-slate-500">
                  €{calculations.grandTotalPerUnit.toFixed(2)} {t('/ ud con IVA', '/ unit incl. VAT')}
                </div>
              </div>
            </div>

            {/* Cost Breakdown Progress Bar */}
            <div className="p-5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200">{t('Desglose de Costes Directos por Unidad', 'Direct Cost Breakdown per Unit')}</span>
                <span className="text-slate-400 font-mono">100% = €{calculations.costPerUnit.toFixed(2)}</span>
              </div>

              <div className="w-full h-4 bg-slate-950 rounded-full overflow-hidden flex shadow-inner">
                <div 
                  style={{ width: `${calculations.matPct}%` }} 
                  className="bg-blue-500 h-full transition-all" 
                  title={`Material: ${calculations.matPct}%`}
                />
                <div 
                  style={{ width: `${calculations.laserPct}%` }} 
                  className="bg-rose-500 h-full transition-all" 
                  title={t(`Máquina Láser: ${calculations.laserPct}%`, `Laser Machine: ${calculations.laserPct}%`)}
                />
                <div 
                  style={{ width: `${calculations.laborPct}%` }} 
                  className="bg-amber-500 h-full transition-all" 
                  title={t(`Mano de Obra: ${calculations.laborPct}%`, `Labor: ${calculations.laborPct}%`)}
                />
                <div 
                  style={{ width: `${calculations.overPct}%` }} 
                  className="bg-purple-500 h-full transition-all" 
                  title={t(`Estructura & Taller: ${calculations.overPct}%`, `Workshop Overhead: ${calculations.overPct}%`)}
                />
              </div>

              <div className="grid grid-cols-4 gap-2 pt-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-blue-500 shrink-0"></span>
                  <div>
                    <div className="text-slate-400 text-[10px]">{t('Material & Consumibles', 'Material & Consumables')}</div>
                    <div className="font-bold font-mono text-slate-200">
                      €{calculations.materialCostPerUnit.toFixed(2)} ({calculations.matPct}%)
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-rose-500 shrink-0"></span>
                  <div>
                    <div className="text-slate-400 text-[10px]">{t('Corte & Desgaste Láser', 'Laser Cutting & Wear')}</div>
                    <div className="font-bold font-mono text-slate-200">
                      €{calculations.laserCostPerUnit.toFixed(2)} ({calculations.laserPct}%)
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-amber-500 shrink-0"></span>
                  <div>
                    <div className="text-slate-400 text-[10px]">{t('Diseño & Mano de Obra', 'Design & Labor')}</div>
                    <div className="font-bold font-mono text-slate-200">
                      €{calculations.laborCostPerUnit.toFixed(2)} ({calculations.laborPct}%)
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-purple-500 shrink-0"></span>
                  <div>
                    <div className="text-slate-400 text-[10px]">{t('Gastos de Taller', 'Workshop Overhead')}</div>
                    <div className="font-bold font-mono text-slate-200">
                      €{(calculations.overheadCostTotal / calculations.qty).toFixed(2)} ({calculations.overPct}%)
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Price Tiers: Retail vs Wholesale vs Rush */}
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  {t('Distribuidor / Mayorista (B2B)', 'Distributor / Wholesale (B2B)')}
                </span>
                <div className="text-xl font-bold font-mono text-cyan-300">
                  €{calculations.wholesaleSuggested.toFixed(2)} {t('/ ud', '/ unit')}
                </div>
                <p className="text-[11px] text-slate-400">
                  {t('Margen 25% para pedidos recurrentes de gran volumen.', '25% discount tier for recurring high-volume orders.')}
                </p>
              </div>

              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  {t('Punto de Equilibrio (Break-Even)', 'Break-Even Point')}
                </span>
                <div className="text-xl font-bold font-mono text-amber-300">
                  €{calculations.costPerUnit.toFixed(2)} {t('/ ud', '/ unit')}
                </div>
                <p className="text-[11px] text-slate-400">
                  {t('Precio mínimo absoluto sin pérdidas ni ganancias.', 'Absolute minimum price with zero profit or loss.')}
                </p>
              </div>

              <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  {t('Servicio Express 24h', '24h Express Service')} (+{rushSurchargePct || 25}%)
                </span>
                <div className="text-xl font-bold font-mono text-rose-300">
                  €{(calculations.subtotalPerUnit * (1 + (rushSurchargePct || 25)/100)).toFixed(2)} {t('/ ud', '/ unit')}
                </div>
                <p className="text-[11px] text-slate-400">
                  {t('Recargo por prioridad de cola de máquina.', 'Surcharge for machine queue priority.')}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Interactive Laser Job Tag Svg Viewer */}
        {activeTab === 'tag' && (
          <div className="flex-1 relative h-full">
            <SvgViewer
              widthMm={tagWidth}
              heightMm={tagHeight}
              title={t(`Etiqueta de Taller (Lote #${orderQuantity} uds)`, `Workshop Tag (Batch #${orderQuantity} pcs)`)}
              onExport={() => setIsExportOpen(true)}
            >
              <rect
                x="0"
                y="0"
                width={tagWidth}
                height={tagHeight}
                rx="4"
                fill="rgba(30, 41, 59, 0.4)"
                stroke="#ef4444"
                strokeWidth="0.4"
              />
              <circle cx="6" cy="6" r="2.5" fill="none" stroke="#ef4444" strokeWidth="0.4" />
              
              {/* Laser Engraved Texts */}
              <text x="14" y="10" fill="#06b6d4" fontSize="4" fontWeight="bold" fontFamily="monospace">
                BEAMFORGE WORKSHOP
              </text>
              <text x="14" y="15" fill="#06b6d4" fontSize="2.8" fontFamily="monospace">
                {t(`PEDIDO: #${orderQuantity} UNIDADES`, `ORDER: #${orderQuantity} UNITS`)}
              </text>
              <line x1="6" y1="18" x2={tagWidth - 6} y2="18" stroke="#a855f7" strokeWidth="0.2" strokeDasharray="1, 1" />
              <text x="6" y="24" fill="#94a3b8" fontSize="2.6" fontFamily="monospace">
                {t('PIEZA:', 'PART:')} {partWidth} × {partHeight} mm
              </text>
              <text x="6" y="29" fill="#94a3b8" fontSize="2.6" fontFamily="monospace">
                {t('TIEMPO LÁSER:', 'LASER TIME:')} {(cutMinutes + engraveMinutes).toFixed(1)} {t('min/ud', 'min/unit')}
              </text>
              <text x="6" y="34" fill="#94a3b8" fontSize="2.6" fontFamily="monospace">
                {t('COSTE UNIT:', 'UNIT COST:')} €{calculations.costPerUnit.toFixed(2)}
              </text>
              <text x="6" y="44" fill="#ef4444" fontSize="4.2" fontWeight="bold" fontFamily="monospace">
                {t('PVP:', 'PRICE:')} €{calculations.subtotalPerUnit.toFixed(2)} {t('+ IVA', '+ VAT')}
              </text>
              <text x="6" y="52" fill="#10b981" fontSize="3" fontWeight="bold" fontFamily="monospace">
                {t('TOTAL LOTE:', 'BATCH TOTAL:')} €{calculations.grandTotal.toFixed(2)} {t('(IVA inc)', '(VAT incl.)')}
              </text>
            </SvgViewer>
          </div>
        )}
      </div>

      {/* Right Side Parameters Panel */}
      <div className="w-96 h-full bg-slate-900 border-l border-slate-800 flex flex-col z-30 shadow-2xl overflow-y-auto">
        <div className="p-4 border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-emerald-400" />
            <h2 className="font-bold text-sm text-white">{t('Parámetros de Taller', 'Workshop Parameters')}</h2>
          </div>
          {activeTab === 'tag' && (
            <button
              onClick={() => setIsExportOpen(true)}
              className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold shadow transition-all"
            >
              {t('Exportar', 'Export')}
            </button>
          )}
        </div>

        <div className="p-4 space-y-6 text-xs text-slate-300">
          {/* Order Batch Quantity */}
          <div className="p-3 bg-emerald-950/30 border border-emerald-800/60 rounded-xl space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-bold text-white uppercase text-[11px]">{t('Cantidad del Pedido:', 'Order Quantity:')}</span>
              <span className="text-emerald-400 font-bold font-mono text-base">{orderQuantity} {t('uds', 'pcs')}</span>
            </div>
            <input
              type="range"
              min="1"
              max="500"
              value={orderQuantity}
              onChange={(e) => setOrderQuantity(parseInt(e.target.value) || 1)}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Profit Margin % */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-bold text-white uppercase text-[11px]">{t('Margen de Beneficio Objetivo:', 'Target Profit Margin:')}</span>
              <span className="text-cyan-400 font-bold font-mono text-sm">{profitMarginPct}%</span>
            </div>
            <input
              type="range"
              min="10"
              max="80"
              step="5"
              value={profitMarginPct}
              onChange={(e) => setProfitMarginPct(parseInt(e.target.value) || 10)}
              className="w-full accent-cyan-500 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>B2B (25%)</span>
              <span>{t('Estándar (45%)', 'Standard (45%)')}</span>
              <span>Retail (65%)</span>
            </div>
          </div>

          {/* 1. Material Specs */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider block">
              {t('1. Plancha & Material', '1. Sheet & Material')}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Plancha (X × Y mm)', 'Sheet (X × Y mm)')}</span>
                <div className="flex gap-1">
                  <input
                    type="number"
                    value={sheetWidth}
                    onChange={(e) => setSheetWidth(parseInt(e.target.value) || 1)}
                    className="w-1/2 bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                  />
                  <input
                    type="number"
                    value={sheetHeight}
                    onChange={(e) => setSheetHeight(parseInt(e.target.value) || 1)}
                    className="w-1/2 bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Precio Plancha (€)', 'Sheet Price (€)')}</span>
                <input
                  type="number"
                  step="0.5"
                  value={sheetPrice}
                  onChange={(e) => setSheetPrice(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Pieza (X × Y mm)', 'Part (X × Y mm)')}</span>
                <div className="flex gap-1">
                  <input
                    type="number"
                    value={partWidth}
                    onChange={(e) => setPartWidth(parseInt(e.target.value) || 1)}
                    className="w-1/2 bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                  />
                  <input
                    type="number"
                    value={partHeight}
                    onChange={(e) => setPartHeight(parseInt(e.target.value) || 1)}
                    className="w-1/2 bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Desperdicio (%)', 'Waste Factor (%)')}</span>
                <input
                  type="number"
                  value={wasteFactorPct}
                  onChange={(e) => setWasteFactorPct(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
            </div>

            <div>
              <span className="text-slate-400 text-[10px] block mb-1">{t('Herrajes / Embalaje por ud (€)', 'Hardware / Packaging per unit (€)')}</span>
              <input
                type="number"
                step="0.1"
                value={hardwareCostPerUnit}
                onChange={(e) => setHardwareCostPerUnit(parseFloat(e.target.value) || 0)}
                className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
              />
            </div>
          </div>

          {/* 2. Machine & Laser Run */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider block">
              {t('2. Máquina Láser & Consumo', '2. Laser Machine & Power')}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Tiempo Corte (min/ud)', 'Cut Time (min/unit)')}</span>
                <input
                  type="number"
                  step="0.1"
                  value={cutMinutes}
                  onChange={(e) => setCutMinutes(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Grabado (min/ud)', 'Engrave (min/unit)')}</span>
                <input
                  type="number"
                  step="0.1"
                  value={engraveMinutes}
                  onChange={(e) => setEngraveMinutes(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Tarifa Máquina (€/h)', 'Machine Rate (€/hr)')}</span>
                <input
                  type="number"
                  value={laserHourlyRate}
                  onChange={(e) => setLaserHourlyRate(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Potencia (kW)', 'Power Draw (kW)')}</span>
                <input
                  type="number"
                  step="0.1"
                  value={laserDrawKw}
                  onChange={(e) => setLaserDrawKw(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* 3. Labor & Workshop Setup */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider block">
              {t('3. Mano de Obra & Preparación', '3. Labor & Setup')}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Diseño / CAM (min)', 'Design / CAM (min)')}</span>
                <input
                  type="number"
                  value={designPrepMinutes}
                  onChange={(e) => setDesignPrepMinutes(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Tarifa Diseño (€/h)', 'Design Rate (€/hr)')}</span>
                <input
                  type="number"
                  value={designHourlyRate}
                  onChange={(e) => setDesignHourlyRate(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Limpieza/Lijado (min/ud)', 'Cleaning/Sanding (min/unit)')}</span>
                <input
                  type="number"
                  step="0.5"
                  value={postProcessMinutes}
                  onChange={(e) => setPostProcessMinutes(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Tarifa Taller (€/h)', 'Workshop Rate (€/hr)')}</span>
                <input
                  type="number"
                  value={laborHourlyRate}
                  onChange={(e) => setLaborHourlyRate(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('Gastos Estructura (%)', 'Overhead (%)')}</span>
                <input
                  type="number"
                  value={overheadPct}
                  onChange={(e) => setOverheadPct(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block mb-1">{t('IVA / Tax (%)', 'VAT / Tax (%)')}</span>
                <input
                  type="number"
                  value={vatPct}
                  onChange={(e) => setVatPct(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1 text-white font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Universal Export Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        defaultFilename={t(`etiqueta-taller-lote-${orderQuantity}uds`, `workshop-tag-batch-${orderQuantity}pcs`)}
        widthMm={tagWidth}
        heightMm={tagHeight}
        getSvgString={getSvgString}
        getDxfString={getDxfString}
      />
    </div>
  );
}
