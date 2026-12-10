import { Calculator, Mic, Sparkles } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';

interface SelectionAiPopoverProps {
  rect: { x: number; y: number; w: number; h: number } | null;
  selectedCount: number;
  onExplainSelection: () => void;
  onSolveSelection: () => void;
  onVoiceSelection: () => void;
}

export function SelectionAiPopover({
  rect,
  selectedCount,
  onExplainSelection,
  onSolveSelection,
  onVoiceSelection,
}: SelectionAiPopoverProps) {
  const { isRunning, rightPanelOpen } = useAppStore();

  if (!rect || selectedCount === 0 || isRunning) return null;

  // Position cleanly above the selected shapes, clamped within safe viewport bounds
  const maxRight = window.innerWidth - (rightPanelOpen ? 390 : 24);
  const centerX = Math.max(220, Math.min(maxRight - 180, rect.x + rect.w / 2));
  const topY = Math.max(118, Math.min(window.innerHeight - 130, rect.y - 54));

  return (
    <div
      className="pointer-events-auto concept-panel concept-animate-enter fixed z-40 -translate-x-1/2 flex items-center gap-1 rounded-xl px-1.5 py-1 shadow-[0_12px_32px_rgba(15,23,42,0.16)]"
      style={{ left: `${centerX}px`, top: `${topY}px` }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        onClick={onExplainSelection}
        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 text-white px-2.5 py-1.5 text-[12px] font-semibold shadow-sm transition-all"
      >
        <Sparkles className="w-3.5 h-3.5" />
        Explain with AI
      </button>

      <button
        onClick={onSolveSelection}
        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1.5 text-[12px] font-semibold shadow-sm transition-all"
      >
        <Calculator className="w-3.5 h-3.5" />
        Solve with AI
      </button>

      <div className="w-px h-4 mx-0.5" style={{ background: 'var(--divider)' }} />

      <button
        onClick={onVoiceSelection}
        title="Speak about this selection"
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] font-medium concept-hover transition-colors"
        style={{ color: 'var(--text-primary)' }}
      >
        <Mic className="w-3.5 h-3.5 text-indigo-500" />
        <span className="hidden sm:inline">Voice</span>
      </button>
    </div>
  );
}
