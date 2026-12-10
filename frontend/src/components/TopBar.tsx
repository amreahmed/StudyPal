import {
  Download,
  LocateFixed,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { ThemeMenu } from '@/components/ThemeMenu';
import { useAppStore } from '@/stores/appStore';

interface TopBarProps {
  onUndo: () => void;
  onRedo: () => void;
  onFitView: () => void;
  onFocusFirstText: () => void;
  onExportPng: () => void;
  onClear: () => void;
}

export function TopBar({
  onUndo,
  onRedo,
  onFitView,
  onFocusFirstText,
  onExportPng,
  onClear,
}: TopBarProps) {
  const {
    canUndo,
    canRedo,
    rightPanelOpen,
    toggleRightPanel,
    isRunning,
    statusLabel,
    backendConnected,
    shapeCount,
    focusFirstTextOnFinish,
    toggleFocusFirstTextOnFinish,
  } = useAppStore();

  return (
    <header className="pointer-events-none fixed top-3 left-3 right-3 z-50 flex items-center justify-between gap-3">
      {/* Left Brand + Canvas Actions */}
      <div className="pointer-events-auto concept-panel flex items-center gap-1 rounded-xl px-2.5 py-1.5">
        <div
          className="flex items-center gap-2 pr-2.5 border-r"
          style={{ borderColor: 'var(--divider)' }}
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 flex items-center justify-center shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[13px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              StudyPal
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              AI Whiteboard
            </span>
          </div>
        </div>

        <button
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="p-1.5 rounded-lg concept-hover disabled:opacity-30 disabled:pointer-events-none transition-colors"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          className="p-1.5 rounded-lg concept-hover disabled:opacity-30 disabled:pointer-events-none transition-colors"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="w-px h-4 mx-0.5" style={{ background: 'var(--divider)' }} />

        <button
          onClick={onFitView}
          disabled={shapeCount === 0}
          title="Fit all elements to view"
          className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[12px] font-medium concept-hover disabled:opacity-35 transition-colors"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Fit</span>
        </button>

        <button
          onClick={() => {
            onFocusFirstText();
            toggleFocusFirstTextOnFinish();
          }}
          title="Focus board on first text (Top-Left for English, Top-Right for Arabic)"
          className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[12px] font-medium transition-colors ${
            focusFirstTextOnFinish
              ? 'bg-indigo-500/15 text-indigo-500 ring-1 ring-indigo-500/30'
              : 'concept-hover'
          }`}
          style={!focusFirstTextOnFinish ? { color: 'var(--text-secondary)' } : undefined}
        >
          <LocateFixed className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Focus Text</span>
        </button>

        <button
          onClick={onExportPng}
          disabled={shapeCount === 0}
          title="Export whiteboard as high-resolution PNG"
          className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[12px] font-medium concept-hover disabled:opacity-35 transition-colors"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Export</span>
        </button>

        <button
          onClick={onClear}
          disabled={shapeCount === 0 || isRunning}
          title="Clear canvas"
          className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[12px] font-medium hover:text-rose-500 hover:bg-rose-500/10 disabled:opacity-35 transition-colors"
          style={{ color: 'var(--text-muted)' }}
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Clear</span>
        </button>
      </div>

      {/* Center Live AI Execution Pill */}
      {isRunning && (
        <div className="pointer-events-auto concept-panel flex items-center gap-2.5 rounded-full px-4 py-1.5 border-indigo-400/40">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-500 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500" />
          </span>
          <span className="text-[12px] font-medium max-w-[300px] truncate" style={{ color: 'var(--text-primary)' }}>
            {statusLabel}
          </span>
        </div>
      )}

      {/* Right Theme Picker + Online Status + Panel Toggle */}
      <div className="pointer-events-auto concept-panel flex items-center gap-1.5 rounded-xl px-2.5 py-1.5">
        <ThemeMenu />

        <div className="w-px h-4" style={{ background: 'var(--divider)' }} />

        <div
          className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium"
          style={{ background: 'var(--panel-bg-subtle)', color: 'var(--text-secondary)' }}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              backendConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
            }`}
          />
          <span>{backendConnected ? 'Online' : 'Connecting...'}</span>
        </div>

        <button
          onClick={toggleRightPanel}
          title={rightPanelOpen ? 'Hide AI Assistant' : 'Show AI Assistant'}
          className="p-1.5 rounded-lg concept-hover transition-colors"
          style={{ color: 'var(--text-secondary)' }}
        >
          {rightPanelOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <PanelRightOpen className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
