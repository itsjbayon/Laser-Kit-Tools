import React, { useState } from 'react';
import SuiteLayout from './components/layout/SuiteLayout';
import { I18nProvider } from './i18n/I18nContext';
import { ThemeProvider } from './theme/ThemeContext';
import { TOOLS_REGISTRY } from './tools';

export default function App() {
  const [activeToolId, setActiveToolId] = useState('box-studio');

  const activeTool = TOOLS_REGISTRY.find((t) => t.id === activeToolId) || TOOLS_REGISTRY[0];
  const ActiveComponent = activeTool.component;

  return (
    <ThemeProvider>
      <I18nProvider>
        <SuiteLayout activeToolId={activeToolId} onSelectTool={setActiveToolId}>
          <ActiveComponent tool={activeTool} />
        </SuiteLayout>
      </I18nProvider>
    </ThemeProvider>
  );
}
