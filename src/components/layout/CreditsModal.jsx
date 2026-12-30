import React from 'react';
import { X, Heart, Sparkles, Layers, Cpu, CheckCircle2, ExternalLink } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

export default function CreditsModal({ isOpen, onClose }) {
  const { t } = useI18n();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[var(--lk-surface)] border border-[var(--lk-border-strong)] rounded-2xl shadow-2xl overflow-hidden text-[var(--lk-text)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Banner */}
        <div className="relative px-6 py-5 border-b border-[var(--lk-border)] bg-[var(--lk-surface-alt)] flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <img
              src="./icon.png"
              alt="Laser Kit"
              className="w-12 h-12 rounded-xl shadow-md ring-1 ring-[var(--lk-border-strong)]"
            />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-lg tracking-tight text-[var(--lk-text)]">Laser Kit</h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--lk-accent-soft)] text-[var(--lk-accent)] border border-[var(--lk-accent-border)] font-mono font-bold">
                  v1.2.0
                </span>
              </div>
              <p className="text-xs text-[var(--lk-text-muted)]">
                {t('Suite Profesional de Diseño Láser & CNC', 'Professional Laser & CNC CAM Design Suite')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--lk-text-muted)] hover:text-[var(--lk-text)] hover:bg-[var(--lk-elevated)] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Official Author Seal */}
          <div className="p-4 rounded-xl bg-[var(--lk-surface-alt)] border border-[var(--lk-accent-border)] text-center space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--lk-accent-soft)] border border-[var(--lk-accent-border)] text-[var(--lk-accent)] text-[10px] font-mono uppercase tracking-wider font-bold">
              <Heart className="w-3 h-3 fill-current" />
              {t('Créditos y Autoría', 'Credits & Author')}
            </div>

            <p className="text-sm sm:text-base font-bold text-[var(--lk-text)] tracking-tight">
              {t(
                'Creado con 🧡 por Javier Bayón (@itsjbayon at GitHub)',
                'Created with 🧡 by Javier Bayón (@itsjbayon on GitHub)'
              )}
            </p>

            <div className="pt-1">
              <a
                href="https://github.com/itsjbayon"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[var(--lk-surface)] hover:bg-[var(--lk-elevated)] border border-[var(--lk-border-strong)] hover:border-[var(--lk-accent)] text-xs font-mono text-[var(--lk-text)] transition"
              >
                <svg
                  className="w-3.5 h-3.5 text-[var(--lk-accent)] fill-current"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
                </svg>
                <span>github.com/itsjbayon</span>
                <ExternalLink className="w-3 h-3 text-[var(--lk-text-muted)]" />
              </a>
            </div>
          </div>

          {/* Tech & CAM Standards */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[var(--lk-surface-alt)] border border-[var(--lk-border)] space-y-1.5">
              <div className="font-semibold text-[var(--lk-text)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--lk-accent)]" />
                {t('Estándar CAM', 'CAM Color Standard')}
              </div>
              <div className="space-y-1 font-mono text-[11px] text-[var(--lk-text-muted)]">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  <span>{t('Corte: Azul (ACI 5)', 'Cut: Blue (ACI 5)')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500" />
                  <span>{t('Grabado: Rojo (ACI 1)', 'Engrave: Red (ACI 1)')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-purple-500" />
                  <span>{t('Marcado: Magenta (ACI 6)', 'Score: Magenta (ACI 6)')}</span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--lk-surface-alt)] border border-[var(--lk-border)] space-y-1.5">
              <div className="font-semibold text-[var(--lk-text)] flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[var(--lk-accent)]" />
                {t('Arquitectura 100% Local', '100% Offline Engine')}
              </div>
              <ul className="space-y-1 text-[11px] text-[var(--lk-text-muted)]">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-[var(--lk-accent)] shrink-0" />
                  <span>Three.js WebGL 3D CAD</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-[var(--lk-accent)] shrink-0" />
                  <span>Potrace · DXF R12 · SVG 1:1</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-[var(--lk-accent)] shrink-0" />
                  <span>PNG 16-bit · Binary STL · ZIP</span>
                </li>
              </ul>
            </div>
          </div>

          {/* License note */}
          <div className="flex items-center justify-between text-[11px] text-[var(--lk-text-muted)] pt-1 border-t border-[var(--lk-border)]">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--lk-accent)]" />
              {t('Procesamiento local · Sin nube ni suscripciones', 'Local processing · No cloud or subscriptions')}
            </span>
            <span className="font-mono">MIT License</span>
          </div>
        </div>
      </div>
    </div>
  );
}
