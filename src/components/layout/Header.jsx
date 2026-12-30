import React from 'react';
import {
  PanelLeftOpen,
  PanelLeftClose,
  Boxes,
  Crosshair,
  Heart,
  Sun,
  Moon,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../theme/ThemeContext';

function LaserBrandMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5 text-[var(--lk-accent)] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
      <line x1="12" y1="2.5" x2="12" y2="7" />
      <line x1="12" y1="17" x2="12" y2="21.5" />
      <line x1="2.5" y1="12" x2="7" y2="12" />
      <line x1="17" y1="12" x2="21.5" y2="12" />
      <line x1="5.2" y1="5.2" x2="8.4" y2="8.4" />
      <line x1="15.6" y1="15.6" x2="18.8" y2="18.8" />
      <line x1="18.8" y1="5.2" x2="15.6" y2="8.4" />
      <line x1="8.4" y1="15.6" x2="5.2" y2="18.8" />
    </svg>
  );
}

export default function Header({
  activeTool,
  onSelectTool,
  isSidebarExpanded,
  onToggleSidebar,
  onOpenCredits,
}) {
  const { lang, setLang, t, getToolMeta } = useI18n();
  const { theme, setTheme } = useTheme();
  const toolMeta = getToolMeta(activeTool);

  return (
    <header className="h-12 bg-[var(--lk-surface)] border-b border-[var(--lk-border)] px-3 flex items-center justify-between select-none z-40 shrink-0 transition-colors duration-200">
      {/* Left: Sidebar Toggle + Laser Kit Brand + Active Module */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={
            isSidebarExpanded
              ? t('Contraer menú lateral', 'Collapse sidebar menu')
              : t('Desplegar menú de herramientas', 'Expand tools menu')
          }
          className="w-8 h-8 rounded-lg bg-[var(--lk-surface-alt)] hover:bg-[var(--lk-elevated)] border border-[var(--lk-border)] text-[var(--lk-text-secondary)] hover:text-[var(--lk-text)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          {isSidebarExpanded ? (
            <PanelLeftClose className="w-4 h-4 text-[var(--lk-accent)]" />
          ) : (
            <PanelLeftOpen className="w-4 h-4" />
          )}
        </button>

        {/* Brand Logo — Industrial Carbon & Laser Amber */}
        <div className="flex items-center gap-2 pr-1">
          <div className="w-7 h-7 rounded-lg bg-[var(--lk-accent-soft)] border border-[var(--lk-accent-border)] flex items-center justify-center">
            <LaserBrandMark />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-[14px] tracking-tight text-[var(--lk-text)]">
              Laser Kit
            </span>
            <span className="text-[9px] bg-[var(--lk-accent-soft)] text-[var(--lk-accent)] border border-[var(--lk-accent-border)] px-1.5 py-0.5 rounded font-mono font-bold tracking-wider">
              CAM PRO
            </span>
          </div>
        </div>

        {/* Technical Hairline Separator */}
        <div className="hidden sm:block w-px h-4 bg-[var(--lk-border-strong)] mx-0.5 shrink-0" />

        {/* Active Module Breadcrumb */}
        <div className="hidden sm:flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-semibold text-[var(--lk-text)] truncate">
            {toolMeta.title}
          </span>
          <span className="hidden xl:inline text-[11px] text-[var(--lk-text-muted)] truncate">
            {toolMeta.shortDesc}
          </span>
        </div>
      </div>

      {/* Right: CAM Legend + 1:1 mm + Theme Toggle + Language + Credits + Nesting */}
      <div className="flex items-center gap-2 shrink-0">
        {/* CAM Standard Legend */}
        <div className="hidden 2xl:flex items-center gap-3 px-2.5 py-1 bg-[var(--lk-surface-alt)] border border-[var(--lk-border)] rounded-lg text-[10px] font-mono text-[var(--lk-text-muted)]">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            {t('Corte', 'Cut')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500" />
            {t('Grabado', 'Engrave')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-purple-500" />
            {t('Marcado', 'Score')}
          </span>
        </div>

        {/* 1:1 Metric Pill */}
        <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 bg-[var(--lk-surface-alt)] border border-[var(--lk-border)] rounded-lg text-[11px] font-mono text-[var(--lk-text-secondary)]">
          <Crosshair className="w-3 h-3 text-[var(--lk-accent)]" />
          <span>1:1 mm</span>
        </div>

        {/* Dark / Light Mode Switcher */}
        <div
          className="flex items-center bg-[var(--lk-surface-alt)] border border-[var(--lk-border)] rounded-lg p-0.5"
          role="group"
          aria-label={t('Cambiar tema oscuro o claro', 'Switch dark or light theme')}
        >
          <button
            type="button"
            onClick={() => setTheme('dark')}
            title={t('Modo oscuro (Industrial Carbon)', 'Dark mode (Industrial Carbon)')}
            className={`px-2 py-1 rounded-md flex items-center gap-1 text-[10px] font-mono font-bold transition cursor-pointer ${
              theme === 'dark'
                ? 'bg-[var(--lk-accent)] text-white lk-on-accent shadow-sm'
                : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)]'
            }`}
          >
            <Moon className="w-3 h-3" />
            <span className="hidden xl:inline">{t('Oscuro', 'Dark')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('light')}
            title={t('Modo claro (Daylight Studio)', 'Light mode (Daylight Studio)')}
            className={`px-2 py-1 rounded-md flex items-center gap-1 text-[10px] font-mono font-bold transition cursor-pointer ${
              theme === 'light'
                ? 'bg-[var(--lk-accent)] text-white lk-on-accent shadow-sm'
                : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)]'
            }`}
          >
            <Sun className="w-3 h-3" />
            <span className="hidden xl:inline">{t('Claro', 'Light')}</span>
          </button>
        </div>

        {/* Language Switcher ES | EN */}
        <div
          className="flex items-center bg-[var(--lk-surface-alt)] border border-[var(--lk-border)] rounded-lg p-0.5 text-[10px] font-mono"
          title={t('Cambiar idioma (Español / English)', 'Switch language (Spanish / English)')}
        >
          <button
            type="button"
            onClick={() => setLang('es')}
            className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
              lang === 'es'
                ? 'bg-[var(--lk-elevated)] text-[var(--lk-text)] border border-[var(--lk-border-strong)]'
                : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)] border border-transparent'
            }`}
          >
            ES
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
              lang === 'en'
                ? 'bg-[var(--lk-elevated)] text-[var(--lk-text)] border border-[var(--lk-border-strong)]'
                : 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)] border border-transparent'
            }`}
          >
            EN
          </button>
        </div>

        {/* Credits Button */}
        <button
          type="button"
          onClick={onOpenCredits}
          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[var(--lk-surface-alt)] hover:bg-[var(--lk-elevated)] border border-[var(--lk-border)] hover:border-[var(--lk-accent-border)] rounded-lg text-[var(--lk-text-secondary)] hover:text-[var(--lk-text)] text-xs font-medium transition-all cursor-pointer"
          title={t('Créditos y autoría', 'Credits & author')}
        >
          <Heart className="w-3.5 h-3.5 text-[var(--lk-accent)]" />
          <span className="hidden md:inline">{t('Créditos', 'Credits')}</span>
        </button>

        {/* Nesting Shortcut */}
        <button
          type="button"
          onClick={() => onSelectTool('nesting-maker-pro')}
          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[var(--lk-surface-alt)] hover:bg-[var(--lk-elevated)] border border-[var(--lk-border)] hover:border-[var(--lk-accent-border)] rounded-lg text-[var(--lk-text)] text-xs font-semibold transition-all cursor-pointer"
          title={t('Nesting Maker Pro (Optimización de plancha)', 'Nesting Maker Pro (Sheet Optimization)')}
        >
          <Boxes className="w-3.5 h-3.5 text-[var(--lk-accent)]" />
          <span className="hidden sm:inline">Nesting Pro</span>
        </button>
      </div>
    </header>
  );
}
