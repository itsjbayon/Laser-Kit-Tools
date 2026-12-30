import React from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  Grid,
  Eye,
  Download,
  Layers,
  Sparkles,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

export default function ViewerControls({
  zoom,
  onZoomIn,
  onZoomOut,
  onFit,
  onReset,
  showGrid,
  onToggleGrid,
  showRulers,
  onToggleRulers,
  bedType,
  onChangeBedType,
  onOpenExport,
  canExport = true,
}) {
  const { t } = useI18n();
  return (
    <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-2 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl text-slate-200">
      {/* Zoom Controls */}
      <div className="flex items-center gap-1 pr-2 border-r border-slate-700/80">
        <button
          onClick={onZoomOut}
          title={t('Alejar (Rueda abajo)', 'Zoom Out (Scroll down)')}
          className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition-colors"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="text-xs font-mono w-14 text-center text-cyan-400 select-none">
          {Math.round(zoom * 100)}%
        </span>
        <button
          onClick={onZoomIn}
          title={t('Acercar (Rueda arriba)', 'Zoom In (Scroll up)')}
          className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition-colors"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={onFit}
          title={t('Ajustar a pantalla', 'Fit to screen')}
          className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition-colors ml-0.5"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          onClick={onReset}
          title={t('Reiniciar vista (1:1)', 'Reset view (1:1)')}
          className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Grid & Rulers Toggle */}
      <div className="flex items-center gap-1 px-2 border-r border-slate-700/80">
        <button
          onClick={onToggleGrid}
          title={t('Alternar cuadrícula milimétrica', 'Toggle millimeter grid')}
          className={`p-1.5 rounded-lg transition-colors ${
            showGrid 
              ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' 
              : 'hover:bg-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          <Grid className="w-4 h-4" />
        </button>
        <button
          onClick={onToggleRulers}
          title={t('Reglas milimétricas', 'Millimeter rulers')}
          className={`p-1.5 rounded-lg transition-colors ${
            showRulers 
              ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' 
              : 'hover:bg-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          <span className="text-xs font-bold font-mono px-0.5">mm</span>
        </button>
        <button
          onClick={() => onChangeBedType(bedType === 'dark' ? 'honeycomb' : 'dark')}
          title={t('Cambiar fondo (Mesa láser / Honeycomb)', 'Toggle background (Laser bed / Honeycomb)')}
          className={`p-1.5 rounded-lg transition-colors ${
            bedType === 'honeycomb'
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
              : 'hover:bg-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>
      </div>

      {/* Export Quick Button */}
      {canExport && (
        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 px-3 py-1.5 lk-btn-primary text-xs font-semibold rounded-lg transition-all hover:scale-105 active:scale-95 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t('Exportar', 'Export')}</span>
        </button>
      )}
    </div>
  );
}
