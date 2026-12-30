import React, { useState } from 'react';
import Header from './Header';
import Sidebar from './Sidebar';
import CreditsModal from './CreditsModal';
import { TOOLS_REGISTRY } from '../../tools';

export default function SuiteLayout({ activeToolId, onSelectTool, children }) {
  // Left menu starts collapsed by default for maximum CAD workspace
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [isCreditsOpen, setIsCreditsOpen] = useState(false);

  const activeTool = TOOLS_REGISTRY.find((t) => t.id === activeToolId) || TOOLS_REGISTRY[0];

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--lk-bg)] font-sans text-[var(--lk-text)] transition-colors duration-200">
      {/* Slim Pro CAD Top Header */}
      <Header
        activeTool={activeTool}
        onSelectTool={onSelectTool}
        isSidebarExpanded={isSidebarExpanded}
        onToggleSidebar={() => setIsSidebarExpanded((v) => !v)}
        onOpenCredits={() => setIsCreditsOpen(true)}
      />

      {/* Main Workspace: Collapsible Rail/Drawer + Active Tool */}
      <div className="flex flex-1 w-full h-[calc(100vh-3rem)] overflow-hidden relative">
        <Sidebar
          tools={TOOLS_REGISTRY}
          activeToolId={activeToolId}
          onSelectTool={onSelectTool}
          isExpanded={isSidebarExpanded}
          onToggleExpand={() => setIsSidebarExpanded((v) => !v)}
          onOpenCredits={() => setIsCreditsOpen(true)}
        />
        <main className="flex-1 h-full overflow-hidden relative bg-[var(--lk-viewport)]">
          {children}
        </main>
      </div>

      {/* Credits Modal */}
      <CreditsModal isOpen={isCreditsOpen} onClose={() => setIsCreditsOpen(false)} />
    </div>
  );
}
