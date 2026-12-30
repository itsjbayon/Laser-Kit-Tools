import React from 'react';
import SvgViewer from '../../components/viewer/SvgViewer';
import { Construction } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

export default function ToolPlaceholder({ tool }) {
  const { t, getToolMeta } = useI18n();
  const meta = getToolMeta(tool);
  const displayTitle = meta.title || t('Herramienta en Desarrollo', 'Tool in Development');
  const displayPhase = meta.phase || tool?.phase || '';

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-950">
      {/* Central SVG Viewer showing blueprint silhouette */}
      <div className="flex-1 h-full relative">
        <SvgViewer
          widthMm={160}
          heightMm={120}
          title={displayTitle}
          canExport={false}
        >
          {/* Blueprint mock graphic */}
          <rect
            x="10"
            y="10"
            width="140"
            height="100"
            rx="6"
            fill="none"
            stroke="#06b6d4"
            strokeWidth="0.5"
            strokeDasharray="3, 3"
          />
          <circle cx="80" cy="60" r="35" fill="none" stroke="#ef4444" strokeWidth="0.4" />
          <line x1="20" y1="60" x2="140" y2="60" stroke="#a855f7" strokeWidth="0.3" strokeDasharray="2, 2" />
          <line x1="80" y1="20" x2="80" y2="100" stroke="#a855f7" strokeWidth="0.3" strokeDasharray="2, 2" />

          <text
            x="80"
            y="58"
            fill="#38bdf8"
            fontSize="5"
            textAnchor="middle"
            fontFamily="monospace"
            fontWeight="bold"
          >
            {displayTitle.toUpperCase() || 'LASER KIT'}
          </text>
          <text
            x="80"
            y="65"
            fill="#94a3b8"
            fontSize="3.2"
            textAnchor="middle"
            fontFamily="monospace"
          >
            {t(`MÓDULO HOJA DE RUTA (${displayPhase})`, `ROADMAP MODULE (${displayPhase})`)}
          </text>
        </SvgViewer>
      </div>

      {/* Right Info Panel */}
      <div className="w-96 h-full bg-slate-900 border-l border-slate-800 flex flex-col p-6 z-30 shadow-2xl justify-between overflow-y-auto">
        <div className="space-y-6">
          <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-2xl flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-950 border border-cyan-800/60 text-cyan-400">
              <Construction className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-cyan-400 font-mono font-bold block">
                {displayPhase}
              </span>
              <h2 className="font-bold text-base text-white">{displayTitle}</h2>
            </div>
          </div>

          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
              {t('Descripción del Módulo', 'Module Description')}
            </span>
            <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/40 p-3.5 rounded-xl border border-slate-800">
              {meta.description || t('Herramienta programada en la hoja de ruta de Laser Kit.', 'Scheduled module on the Laser Kit roadmap.')}
            </p>
          </div>

          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
              {t('Especificaciones Técnicas CAM', 'CAM Technical Specifications')}
            </span>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                <span>{t('Motor de cálculo paramétrico en mm (escala 1:1)', 'Parametric calculation engine in mm (1:1 scale)')}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                <span>{t('Compensación automática de Kerf del rayo láser', 'Automatic laser beam kerf compensation')}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                <span>{t('Generador DXF R12 y exportador SVG de alta resolución', 'DXF R12 generator and high-resolution SVG exporter')}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                <span>{t('Enlace e integración con Nesting Maker Pro', 'Direct link and integration with Nesting Maker Pro')}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="p-4 bg-slate-950/60 border border-slate-800/80 rounded-2xl text-center space-y-2">
          <div className="text-[11px] text-slate-400">
            {t(
              'Este componente se desarrollará en el siguiente sprint de la hoja de ruta.',
              'This module is scheduled for development in the next roadmap sprint.'
            )}
          </div>
          <div className="text-xs font-mono text-cyan-400 font-semibold">
            {t('Estado: Listo para implementación', 'Status: Ready for implementation')}
          </div>
        </div>
      </div>
    </div>
  );
}
