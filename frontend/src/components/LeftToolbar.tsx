import {
  ArrowUpRight,
  Circle,
  Diamond,
  Eraser,
  Hand,
  MousePointer2,
  Pencil,
  Sigma,
  Square,
  StickyNote,
  Type,
} from 'lucide-react';
import { ToolId, useAppStore } from '@/stores/appStore';

interface LeftToolbarProps {
  onSelectTool: (tool: ToolId) => void;
}

const TOOLS: Array<{ id: ToolId; label: string; keyHint: string; icon: typeof MousePointer2 }> = [
  { id: 'select', label: 'Select', keyHint: 'V', icon: MousePointer2 },
  { id: 'hand', label: 'Pan', keyHint: 'H', icon: Hand },
  { id: 'text', label: 'Text', keyHint: 'T', icon: Type },
  { id: 'draw', label: 'Draw', keyHint: 'P', icon: Pencil },
  { id: 'rectangle', label: 'Rectangle', keyHint: 'R', icon: Square },
  { id: 'ellipse', label: 'Ellipse / Neuron', keyHint: 'O', icon: Circle },
  { id: 'diamond', label: 'Diamond', keyHint: 'D', icon: Diamond },
  { id: 'arrow', label: 'Connector Arrow', keyHint: 'A', icon: ArrowUpRight },
  { id: 'equation', label: 'Math Equation', keyHint: 'M', icon: Sigma },
  { id: 'note', label: 'Sticky Note', keyHint: 'N', icon: StickyNote },
  { id: 'eraser', label: 'Eraser', keyHint: 'E', icon: Eraser },
];

export function LeftToolbar({ onSelectTool }: LeftToolbarProps) {
  const activeTool = useAppStore((s) => s.activeTool);

  return (
    <aside className="concept-panel fixed left-3 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-1 rounded-2xl p-1.5">
      {TOOLS.map((item) => {
        const Icon = item.icon;
        const active = activeTool === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onSelectTool(item.id)}
            title={`${item.label} (${item.keyHint})`}
            className={`group relative w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
              active
                ? 'bg-indigo-500/18 text-indigo-500 ring-1 ring-indigo-500/35 shadow-sm'
                : 'concept-hover'
            }`}
            style={!active ? { color: 'var(--text-secondary)' } : undefined}
          >
            <Icon className="w-[17px] h-[17px]" strokeWidth={1.75} />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-12 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg flex items-center gap-2">
              {item.label}
              <kbd className="font-mono text-[10px] text-slate-300 bg-white/15 px-1 rounded">
                {item.keyHint}
              </kbd>
            </span>
          </button>
        );
      })}
    </aside>
  );
}
