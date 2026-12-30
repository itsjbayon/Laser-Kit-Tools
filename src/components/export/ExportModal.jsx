import React, { useState } from 'react';
import { X, FileCode, Download, CheckCircle, Settings, Layers, Info } from 'lucide-react';
import { downloadSvgFile, buildLaserSvgDocument } from '../../utils/svgExporter';
import { downloadDxfFile } from '../../utils/dxfExporter';
import { useI18n } from '../../i18n/I18nContext';

export default function ExportModal({
  isOpen,
  onClose,
  defaultFilename = 'laser-design',
  widthMm = 100,
  heightMm = 100,
  getSvgString,
  getDxfString,
}) {
  const { t } = useI18n();
  const [filename, setFilename] = useState(defaultFilename);
  const [downloadStatus, setDownloadStatus] = useState(null);

  if (!isOpen) return null;

  const handleExportSvg = () => {
    try {
      const svg = getSvgString ? getSvgString() : null;
      if (!svg) throw new Error(t('No hay datos SVG disponibles', 'No SVG data available'));
      downloadSvgFile(filename, svg);
      setDownloadStatus('svg');
      setTimeout(() => setDownloadStatus(null), 2500);
    } catch (e) {
      console.error(e);
      alert(t('Error generando SVG: ', 'Error generating SVG: ') + e.message);
    }
  };

  const handleExportDxf = () => {
    try {
      const dxf = getDxfString ? getDxfString() : null;
      if (!dxf) throw new Error(t('No hay datos DXF disponibles', 'No DXF data available'));
      downloadDxfFile(filename, dxf);
      setDownloadStatus('dxf');
      setTimeout(() => setDownloadStatus(null), 2500);
    } catch (e) {
      console.error(e);
      alert(t('Error generando DXF: ', 'Error generating DXF: ') + e.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-[var(--lk-surface)] border border-[var(--lk-border-strong)] rounded-2xl shadow-2xl overflow-hidden flex flex-col text-[var(--lk-text)]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--lk-border)] flex items-center justify-between bg-[var(--lk-surface-alt)]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[var(--lk-accent)] text-white lk-on-accent shadow-lg">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-[var(--lk-text)]">{t('Exportador Universal Láser', 'Universal Laser Exporter')}</h3>
              <p className="text-xs text-[var(--lk-text-muted)]">{t('Compatible con LightBurn, RDWorks, LaserCAD, Illustrator', 'Compatible with LightBurn, RDWorks, LaserCAD, Illustrator')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[var(--lk-text-muted)] hover:text-[var(--lk-text)] hover:bg-[var(--lk-elevated)] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Filename input */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
              {t('Nombre de archivo base', 'Base filename')}
            </label>
            <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm focus-within:border-cyan-500 transition-colors">
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                placeholder={t('nombre-de-corte', 'cut-filename')}
                className="bg-transparent flex-1 outline-none text-white font-mono"
              />
              <span className="text-slate-500 text-xs font-mono ml-2">.svg / .dxf</span>
            </div>
          </div>

          {/* Piece Specs Card */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center justify-between text-xs font-mono">
            <div>
              <span className="text-slate-400 block mb-1">{t('Dimensiones de la pieza', 'Part dimensions')}</span>
              <span className="text-cyan-400 font-bold text-sm">{widthMm} × {heightMm} mm</span>
            </div>
            <div className="text-right">
              <span className="text-slate-400 block mb-1">{t('Unidades y Sistema', 'Units & Scale')}</span>
              <span className="text-emerald-400 font-bold text-sm">{t('Métrico (mm) 1:1', 'Metric (mm) 1:1')}</span>
            </div>
          </div>

          {/* Export Options Grid */}
          <div className="grid grid-cols-2 gap-4">
            {/* SVG Option */}
            <div className="p-4 bg-slate-800/40 border border-slate-700/60 rounded-xl hover:border-slate-600 transition-all flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider">Vector SVG</span>
                  <span className="px-2 py-0.5 text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800 rounded-full font-mono">1:1 mm</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed mb-4">
                  {t(
                    'SVG estándar con capas y estilos CSS listos para corte láser o diseño vectorial.',
                    'Standard SVG with layers and CSS styles ready for laser cutting or vector editing.'
                  )}
                </p>
              </div>
              <button
                onClick={handleExportSvg}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-3 lk-btn-primary font-semibold text-xs rounded-xl transition-all active:scale-95 cursor-pointer"
              >
                {downloadStatus === 'svg' ? (
                  <>
                    <CheckCircle className="w-4 h-4 text-emerald-300" />
                    <span>{t('¡Descargado!', 'Downloaded!')}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>{t('Descargar .SVG', 'Download .SVG')}</span>
                  </>
                )}
              </button>
            </div>

            {/* DXF Option */}
            <div className="p-4 bg-slate-800/40 border border-slate-700/60 rounded-xl hover:border-slate-600 transition-all flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-red-400 uppercase tracking-wider">AutoCAD DXF</span>
                  <span className="px-2 py-0.5 text-[10px] bg-red-950 text-red-400 border border-red-800 rounded-full font-mono">R12 CAM</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed mb-4">
                  {t(
                    'Formato nativo para LightBurn, RDWorks y CNCs con capas de corte y grabado.',
                    'Native format for LightBurn, RDWorks, and CNC controllers with cut and engrave layers.'
                  )}
                </p>
              </div>
              <button
                onClick={handleExportDxf}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-red-600 hover:bg-red-500 text-white font-medium text-xs rounded-xl shadow-lg shadow-rose-950/40 transition-all active:scale-95"
              >
                {downloadStatus === 'dxf' ? (
                  <>
                    <CheckCircle className="w-4 h-4 text-emerald-300" />
                    <span>{t('¡Descargado!', 'Downloaded!')}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>{t('Descargar .DXF', 'Download .DXF')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400 bg-slate-950/40 p-3 rounded-lg border border-slate-800">
            <Info className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              {t(
                'Los cortes se asignan automáticamente a la capa azul (CUT / Layer 5) y el grabado a la capa roja (ENGRAVE / Layer 1).',
                'Cuts are automatically assigned to the blue layer (CUT / Layer 5) and engraving to the red layer (ENGRAVE / Layer 1).'
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
