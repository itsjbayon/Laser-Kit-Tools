import React, { useState } from 'react';
import {
  Search,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  X,
  Heart,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

export default function Sidebar({
  tools,
  activeToolId,
  onSelectTool,
  isExpanded,
  onToggleExpand,
  onOpenCredits,
}) {
  const { t, getCategoryName, getPhaseName, getToolMeta } = useI18n();
  const [search, setSearch] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState({});

  const categories = Array.from(new Set(tools.map((tool) => tool.category)));
  const readyCount = tools.filter((tool) => tool.status === 'ready').length;

  const toggleCategory = (cat) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [cat]: !prev[cat],
    }));
  };

  const filteredTools = tools.filter((tool) => {
    const meta = getToolMeta(tool);
    const catName = getCategoryName(tool.category);
    const q = search.toLowerCase();
    return (
      meta.title.toLowerCase().includes(q) ||
      meta.shortDesc.toLowerCase().includes(q) ||
      catName.toLowerCase().includes(q)
    );
  });

  // ==========================================================================
  // COLLAPSED COMPACT ICON RAIL (Option 1 Industrial Carbon Rail)
  // ==========================================================================
  if (!isExpanded) {
    return (
      <aside className="w-[56px] h-full bg-[var(--lk-surface-alt)] border-r border-[var(--lk-border)] flex flex-col items-center py-2.5 gap-1 shrink-0 select-none z-30 overflow-y-auto transition-colors duration-200">
        {categories.map((category, catIdx) => {
          const catTools = tools.filter((tool) => tool.category === category);
          if (catTools.length === 0) return null;
          return (
            <div key={category} className="w-full flex flex-col items-center gap-1">
              {catIdx > 0 && <div className="w-6 h-px bg-[var(--lk-border)] my-1.5" />}
              {catTools.map((tool) => {
                const Icon = tool.icon;
                const isActive = activeToolId === tool.id;
                const isReady = tool.status === 'ready';
                const meta = getToolMeta(tool);

                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => onSelectTool(tool.id)}
                    title={`${meta.title} — ${meta.shortDesc}`}
                    className={`relative w-10 h-10 rounded-lg flex items-center justify-center transition-all cursor-pointer group ${
                      isActive
                        ? 'bg-[var(--lk-accent-soft)] text-[var(--lk-accent)] border border-[var(--lk-accent-border)]'
                        : isReady
                          ? 'text-[var(--lk-text-muted)] hover:text-[var(--lk-text)] hover:bg-[var(--lk-elevated)] border border-transparent'
                          : 'text-[var(--lk-text-muted)] opacity-55 hover:opacity-90 hover:bg-[var(--lk-elevated)] border border-transparent'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute -left-[8px] top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[var(--lk-accent)]" />
                    )}
                    <Icon className="w-[18px] h-[18px]" />
                  </button>
                );
              })}
            </div>
          );
        })}

        <div className="mt-auto pt-2 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenCredits}
            title={t('Créditos — Javier Bayón (@itsjbayon)', 'Credits — Javier Bayón (@itsjbayon)')}
            className="w-9 h-9 rounded-lg text-[var(--lk-accent)] hover:bg-[var(--lk-accent-soft)] border border-[var(--lk-border)] hover:border-[var(--lk-accent-border)] flex items-center justify-center cursor-pointer transition"
          >
            <Heart className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleExpand}
            title={t('Expandir panel de herramientas', 'Expand tools sidebar')}
            className="w-9 h-8 rounded-lg text-[10px] font-mono font-bold text-[var(--lk-text-muted)] hover:text-[var(--lk-accent)] hover:bg-[var(--lk-elevated)] border border-[var(--lk-border)] flex items-center justify-center cursor-pointer transition"
          >
            {readyCount}/{tools.length}
          </button>
        </div>
      </aside>
    );
  }

  // ==========================================================================
  // EXPANDED FULL TOOL DRAWER
  // ==========================================================================
  return (
    <aside className="w-[268px] h-full bg-[var(--lk-surface)] border-r border-[var(--lk-border)] flex flex-col shrink-0 select-none z-30 shadow-2xl transition-colors duration-200">
      {/* Search Bar */}
      <div className="p-3 border-b border-[var(--lk-border)]">
        <div className="flex items-center gap-2 bg-[var(--lk-surface-alt)] border border-[var(--lk-border)] rounded-lg px-2.5 py-1.5 focus-within:border-[var(--lk-accent)] transition-colors text-xs">
          <Search className="w-3.5 h-3.5 text-[var(--lk-text-muted)] shrink-0" />
          <input
            type="text"
            placeholder={t(`Buscar (${tools.length} módulos)...`, `Search (${tools.length} tools)...`)}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-transparent w-full outline-none text-[var(--lk-text)] placeholder-[var(--lk-text-muted)] font-sans"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-[var(--lk-text-muted)] hover:text-[var(--lk-text)] p-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Categorized Tool List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3.5">
        {categories.map((category) => {
          const categoryTools = filteredTools.filter((tool) => tool.category === category);
          if (categoryTools.length === 0) return null;

          const isCollapsed = collapsedCategories[category];

          return (
            <div key={category} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleCategory(category)}
                className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-bold text-[var(--lk-text-muted)] hover:text-[var(--lk-text)] uppercase tracking-widest transition-colors rounded-md hover:bg-[var(--lk-elevated)] cursor-pointer"
              >
                <span>{getCategoryName(category)}</span>
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {!isCollapsed && (
                <div className="space-y-1 pt-0.5">
                  {categoryTools.map((tool) => {
                    const Icon = tool.icon;
                    const isActive = activeToolId === tool.id;
                    const isReady = tool.status === 'ready';
                    const meta = getToolMeta(tool);

                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => onSelectTool(tool.id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[var(--lk-accent-soft)] border border-[var(--lk-accent-border)] text-[var(--lk-text)]'
                            : 'hover:bg-[var(--lk-elevated)] border border-transparent text-[var(--lk-text-secondary)]'
                        }`}
                      >
                        <div
                          className={`p-1.5 rounded-md shrink-0 transition-colors ${
                            isActive
                              ? 'bg-[var(--lk-accent)] text-white lk-on-accent'
                              : isReady
                                ? 'bg-[var(--lk-surface-alt)] border border-[var(--lk-border)] text-[var(--lk-accent)]'
                                : 'bg-[var(--lk-surface-alt)] text-[var(--lk-text-muted)]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-semibold text-xs truncate text-[var(--lk-text)]">
                              {meta.title}
                            </span>
                            {isReady ? (
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0 bg-[var(--lk-accent)]"
                                title={t('Herramienta activa', 'Active tool')}
                              />
                            ) : (
                              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[var(--lk-surface-alt)] text-[var(--lk-text-muted)] border border-[var(--lk-border)] shrink-0">
                                {getPhaseName(tool.phase)}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-[var(--lk-text-muted)] truncate mt-0.5">
                            {meta.shortDesc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Status + Credits Seal */}
      <div className="p-2.5 border-t border-[var(--lk-border)] bg-[var(--lk-surface-alt)] space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[var(--lk-text-muted)] px-0.5">
          <div>
            <span className="text-[var(--lk-text)] font-semibold">
              {tools.length} {t('Módulos', 'Tools')}
            </span>
            <span className="block text-[10px] text-[var(--lk-text-muted)] font-mono">Laser Kit v1.2.0</span>
          </div>
          <div className="flex items-center gap-1.5 text-[var(--lk-accent)] text-[10px] font-mono font-semibold bg-[var(--lk-accent-soft)] border border-[var(--lk-accent-border)] px-2 py-0.5 rounded-full">
            <CheckCircle2 className="w-3 h-3" />
            <span>{readyCount} {t('Activas', 'Ready')}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCredits}
          className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--lk-surface)] hover:bg-[var(--lk-elevated)] border border-[var(--lk-border)] hover:border-[var(--lk-accent-border)] text-[10px] text-[var(--lk-text-secondary)] hover:text-[var(--lk-text)] text-center transition cursor-pointer"
        >
          {t('Creado con 🧡 por ', 'Created with 🧡 by ')}<span className="font-bold text-[var(--lk-accent)]">@itsjbayon</span>
        </button>
      </div>
    </aside>
  );
}
