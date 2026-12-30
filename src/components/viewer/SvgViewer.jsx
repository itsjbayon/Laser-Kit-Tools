import React, { useState, useRef, useEffect, useCallback } from 'react';
import ViewerControls from './ViewerControls';
import { Crosshair, Move, Maximize, Ruler } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../theme/ThemeContext';

export default function SvgViewer({
  widthMm = 200,
  heightMm = 150,
  bedWidthMm = 600,
  bedHeightMm = 400,
  children,
  title,
  onExport,
  canExport = true,
  kerf = 0,
}) {
  const { t } = useI18n();
  const { isLight } = useTheme();
  const resolvedTitle = title || t('Pieza Láser', 'Laser Part');
  const accentColor = isLight ? '#ea580c' : '#ff7e38';
  const gridMajorColor = isLight ? '#ea580c' : '#ff7e38';
  const gridMinorColor = isLight ? '#94a3b8' : '#525663';
  const containerRef = useRef(null);

  const [zoom, setZoom] = useState(1.5);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [mouseMm, setMouseMm] = useState({ x: 0, y: 0 });
  const [showGrid, setShowGrid] = useState(true);
  const [showRulers, setShowRulers] = useState(true);
  const [bedType, setBedType] = useState('dark');

  // Fit to screen on initial mount or when dimensions change
  const fitToScreen = useCallback(() => {
    if (!containerRef.current) return;
    const { clientWidth, clientHeight } = containerRef.current;
    if (clientWidth === 0 || clientHeight === 0) return;

    // Margin padding
    const pad = 60;
    const availableW = clientWidth - pad * 2;
    const availableH = clientHeight - pad * 2;

    const scaleW = availableW / Math.max(widthMm, 10);
    const scaleH = availableH / Math.max(heightMm, 10);
    const newZoom = Math.min(Math.max(Math.min(scaleW, scaleH), 0.2), 10);

    const centerX = (clientWidth - widthMm * newZoom) / 2;
    const centerY = (clientHeight - heightMm * newZoom) / 2;

    setZoom(newZoom);
    setPan({ x: centerX, y: centerY });
  }, [widthMm, heightMm]);

  useEffect(() => {
    fitToScreen();
  }, [fitToScreen]);

  // Handle Wheel Zoom around mouse pointer
  const handleWheel = (e) => {
    e.preventDefault();
    if (!containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const zoomFactor = e.deltaY < 0 ? 1.15 : 0.85;
    const newZoom = Math.min(Math.max(zoom * zoomFactor, 0.1), 25);

    // Zoom towards mouse coordinate
    const newPanX = mouseX - (mouseX - pan.x) * (newZoom / zoom);
    const newPanY = mouseY - (mouseY - pan.y) * (newZoom / zoom);

    setZoom(newZoom);
    setPan({ x: newPanX, y: newPanY });
  };

  // Mouse drag pan
  const handleMouseDown = (e) => {
    // Middle button (1) or Left button (0)
    if (e.button === 0 || e.button === 1) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleMouseMove = (e) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const currentX = e.clientX - rect.left;
    const currentY = e.clientY - rect.top;

    // Calculate mm coordinate on the workpiece
    const mmX = (currentX - pan.x) / zoom;
    const mmY = (currentY - pan.y) / zoom;
    setMouseMm({ x: mmX.toFixed(1), y: mmY.toFixed(1) });

    if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const resetView = () => {
    setZoom(1.0);
    if (!containerRef.current) return;
    const { clientWidth, clientHeight } = containerRef.current;
    setPan({
      x: (clientWidth - widthMm * 1.0) / 2,
      y: (clientHeight - heightMm * 1.0) / 2,
    });
  };

  return (
    <div 
      className="relative flex-1 h-full w-full overflow-hidden select-none bg-slate-950"
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      style={{ cursor: isDragging ? 'grabbing' : 'crosshair' }}
    >
      {/* Background Bed Grid */}
      <div 
        className={`absolute inset-0 pointer-events-none transition-all duration-300 ${
          bedType === 'honeycomb' ? 'laser-grid-honeycomb' : 'laser-grid-dark'
        }`}
      />

      {/* Top HUD / Info Bar */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-2 pointer-events-none">
        <div className="px-3 py-1.5 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-lg shadow-lg flex items-center gap-3 text-xs font-mono text-slate-300">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="font-semibold text-white uppercase tracking-wider">{resolvedTitle}</span>
          </div>
          <div className="h-3 w-px bg-slate-700"></div>
          <div>
            <span className="text-slate-400">Dim: </span>
            <span className="text-cyan-400 font-bold">{widthMm} × {heightMm} mm</span>
          </div>
          {kerf > 0 && (
            <>
              <div className="h-3 w-px bg-slate-700"></div>
              <div>
                <span className="text-slate-400">Kerf: </span>
                <span className="text-amber-400 font-bold">{kerf} mm</span>
              </div>
            </>
          )}
        </div>

        {/* Live Coordinate Crosshair indicator */}
        <div className="px-3 py-1.5 bg-slate-900/80 backdrop-blur-md border border-slate-800 rounded-lg shadow-lg text-xs font-mono text-slate-400 flex items-center gap-2">
          <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
          <span>X: <strong className="text-slate-200">{mouseMm.x}</strong> mm</span>
          <span>Y: <strong className="text-slate-200">{mouseMm.y}</strong> mm</span>
        </div>
      </div>

      {/* Layer Legend in top right */}
      <div className="absolute top-4 right-4 z-20 pointer-events-none flex flex-col gap-1.5">
        <div className="px-3 py-2 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-lg shadow-lg text-[11px] font-mono flex items-center gap-4 text-slate-300">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-blue-500 rounded"></span>
            <span className="text-blue-400 font-bold">{t('CORTE (Cut)', 'CUT')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-red-500 rounded"></span>
            <span className="text-red-400 font-bold">{t('GRABADO (Engrave)', 'ENGRAVE')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-purple-400 rounded"></span>
            <span className="text-purple-300">{t('MARCADO (Score)', 'SCORE')}</span>
          </div>
        </div>
      </div>

      {/* SVG Canvas Transform Stage */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ overflow: 'visible' }}
      >
        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Workpiece Bed / Area Shadow */}
          <rect
            x="0"
            y="0"
            width={widthMm}
            height={heightMm}
            fill={isLight ? '#ffffff' : '#18191c'}
            fillOpacity={isLight ? '0.92' : '0.82'}
            stroke={accentColor}
            strokeWidth={0.5 / zoom}
            strokeDasharray={`${3 / zoom}, ${3 / zoom}`}
            rx={1}
          />

          {/* Millimeter Grid Inside the Piece */}
          {showGrid && (
            <g opacity={isLight ? '0.45' : '0.32'}>
              {/* 10mm Sub-grid */}
              {Array.from({ length: Math.floor(widthMm / 10) + 1 }).map((_, i) => {
                const x = i * 10;
                const isMajor = x % 50 === 0;
                return (
                  <line
                    key={`gx-${x}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={heightMm}
                    stroke={isMajor ? gridMajorColor : gridMinorColor}
                    strokeWidth={(isMajor ? 0.35 : 0.15) / zoom}
                  />
                );
              })}
              {Array.from({ length: Math.floor(heightMm / 10) + 1 }).map((_, i) => {
                const y = i * 10;
                const isMajor = y % 50 === 0;
                return (
                  <line
                    key={`gy-${y}`}
                    x1={0}
                    y1={y}
                    x2={widthMm}
                    y2={y}
                    stroke={isMajor ? gridMajorColor : gridMinorColor}
                    strokeWidth={(isMajor ? 0.35 : 0.15) / zoom}
                  />
                );
              })}
            </g>
          )}

          {/* User Design / Tool SVG Geometry */}
          <g id="laser-geometry">
            {children}
          </g>

          {/* Dimension Guidelines / Callouts */}
          {showRulers && (
            <g className="ruler-overlays" opacity="0.9">
              {/* Width dimension at top */}
              <line
                x1={0}
                y1={-6 / zoom}
                x2={widthMm}
                y2={-6 / zoom}
                stroke={accentColor}
                strokeWidth={1 / zoom}
              />
              <line
                x1={0}
                y1={-9 / zoom}
                x2={0}
                y2={-3 / zoom}
                stroke={accentColor}
                strokeWidth={1 / zoom}
              />
              <line
                x1={widthMm}
                y1={-9 / zoom}
                x2={widthMm}
                y2={-3 / zoom}
                stroke={accentColor}
                strokeWidth={1 / zoom}
              />
              <text
                x={widthMm / 2}
                y={-9 / zoom}
                textAnchor="middle"
                fill={accentColor}
                fontSize={10 / zoom}
                fontFamily="monospace"
                fontWeight="bold"
              >
                {widthMm} mm
              </text>

              {/* Height dimension on left */}
              <line
                x1={-6 / zoom}
                y1={0}
                x2={-6 / zoom}
                y2={heightMm}
                stroke={accentColor}
                strokeWidth={1 / zoom}
              />
              <line
                x1={-9 / zoom}
                y1={0}
                x2={-3 / zoom}
                y2={0}
                stroke={accentColor}
                strokeWidth={1 / zoom}
              />
              <line
                x1={-9 / zoom}
                y1={heightMm}
                x2={-3 / zoom}
                y2={heightMm}
                stroke={accentColor}
                strokeWidth={1 / zoom}
              />
              <text
                x={-9 / zoom}
                y={heightMm / 2}
                textAnchor="middle"
                dominantBaseline="central"
                transform={`rotate(-90 ${-9 / zoom} ${heightMm / 2})`}
                fill={accentColor}
                fontSize={10 / zoom}
                fontFamily="monospace"
                fontWeight="bold"
              >
                {heightMm} mm
              </text>
            </g>
          )}

          {/* CAM Laser Origin Point (0,0) */}
          <g transform="translate(0, 0)">
            <circle r={2.5 / zoom} fill="#ef4444" />
            <line x1={0} y1={0} x2={12 / zoom} y2={0} stroke="#ef4444" strokeWidth={1.5 / zoom} />
            <line x1={0} y1={0} x2={0} y2={12 / zoom} stroke="#10b981" strokeWidth={1.5 / zoom} />
            <text x={4 / zoom} y={-3 / zoom} fill="#ef4444" fontSize={8 / zoom} fontWeight="bold" fontFamily="monospace">
              X
            </text>
            <text x={-7 / zoom} y={8 / zoom} fill="#10b981" fontSize={8 / zoom} fontWeight="bold" fontFamily="monospace">
              Y
            </text>
          </g>
        </g>
      </svg>

      {/* Floating Toolbar Controls */}
      <ViewerControls
        zoom={zoom}
        onZoomIn={() => setZoom(z => Math.min(z * 1.25, 25))}
        onZoomOut={() => setZoom(z => Math.max(z * 0.8, 0.1))}
        onFit={fitToScreen}
        onReset={resetView}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid(!showGrid)}
        showRulers={showRulers}
        onToggleRulers={() => setShowRulers(!showRulers)}
        bedType={bedType}
        onChangeBedType={setBedType}
        onOpenExport={onExport}
        canExport={canExport}
      />
    </div>
  );
}
