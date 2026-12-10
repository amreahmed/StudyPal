import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Underline,
} from 'lucide-react';
import { DefaultColorStyle, DefaultSizeStyle, Editor } from 'tldraw';
import { ACCENT_MAP } from '@/canvas/shapes/palette';
import { useAppStore } from '@/stores/appStore';

interface StyleFormatBarProps {
  editor: Editor | null;
}

const COLOR_SWATCHES = [
  { key: 'black', hex: '#0F172A', label: 'Obsidian' },
  { key: 'indigo', hex: '#4338CA', label: 'Royal Indigo' },
  { key: 'blue', hex: '#2563EB', label: 'Sapphire' },
  { key: 'violet', hex: '#7C3AED', label: 'Amethyst' },
  { key: 'emerald', hex: '#059669', label: 'Jade Emerald' },
  { key: 'amber', hex: '#D97706', label: 'Warm Gold' },
  { key: 'rose', hex: '#E11D48', label: 'Crimson' },
  { key: 'cyan', hex: '#0891B2', label: 'Ocean Teal' },
];

const SIZES: Array<{ id: 's' | 'm' | 'l' | 'xl'; label: string; dot: string }> = [
  { id: 's', label: 'Thin / Small', dot: 'w-1.5 h-1.5' },
  { id: 'm', label: 'Medium', dot: 'w-2 h-2' },
  { id: 'l', label: 'Thick / Large', dot: 'w-2.5 h-2.5' },
  { id: 'xl', label: 'Extra Thick', dot: 'w-3.5 h-3.5' },
];

export function StyleFormatBar({ editor }: StyleFormatBarProps) {
  const {
    activeColor,
    activeSize,
    textBold,
    textItalic,
    textUnderline,
    textAlign,
    rightPanelOpen,
    setStyleOptions,
    isRunning,
  } = useAppStore();

  if (isRunning) return null;

  const applyColor = (key: string, hex: string) => {
    setStyleOptions({ activeColor: key });
    if (!editor) return;
    const tlColor = ACCENT_MAP[key]?.tldrawColor ?? 'black';
    editor.setStyleForNextShapes(DefaultColorStyle, tlColor);
    editor.setStyleForSelectedShapes(DefaultColorStyle, tlColor);

    for (const s of editor.getSelectedShapes()) {
      if (s.type === 'text-card') {
        editor.updateShape({ id: s.id, type: 'text-card', props: { textColor: hex, color: key } } as never);
      } else if (s.type === 'math-equation' || s.type === 'function-graph') {
        editor.updateShape({ id: s.id, type: s.type, props: { color: key } } as never);
      }
    }
  };

  const applySize = (size: 's' | 'm' | 'l' | 'xl') => {
    setStyleOptions({ activeSize: size });
    if (!editor) return;
    editor.setStyleForNextShapes(DefaultSizeStyle, size);
    editor.setStyleForSelectedShapes(DefaultSizeStyle, size);
    for (const s of editor.getSelectedShapes()) {
      if (s.type === 'text-card') {
        editor.updateShape({ id: s.id, type: 'text-card', props: { fontSize: size } } as never);
      }
    }
  };

  const toggleTextProp = (prop: 'bold' | 'italic' | 'underline') => {
    const nextVal =
      prop === 'bold' ? !textBold : prop === 'italic' ? !textItalic : !textUnderline;
    setStyleOptions(
      prop === 'bold'
        ? { textBold: nextVal }
        : prop === 'italic'
          ? { textItalic: nextVal }
          : { textUnderline: nextVal }
    );
    if (!editor) return;
    for (const s of editor.getSelectedShapes()) {
      if (s.type === 'text-card') {
        editor.updateShape({ id: s.id, type: 'text-card', props: { [prop]: nextVal } } as never);
      }
    }
  };

  const applyAlign = (align: 'left' | 'center' | 'right') => {
    setStyleOptions({ textAlign: align });
    if (!editor) return;
    for (const s of editor.getSelectedShapes()) {
      if (s.type === 'text-card') {
        editor.updateShape({ id: s.id, type: 'text-card', props: { align } } as never);
      }
    }
  };

  return (
    <div
      className={`pointer-events-auto concept-panel fixed top-[64px] -translate-x-1/2 z-30 hidden md:flex items-center gap-2 rounded-xl px-2.5 py-1.5 transition-all ${
        rightPanelOpen ? 'left-[calc(50%-178px)]' : 'left-1/2'
      }`}
    >
      {/* Premium Jewel Color Swatches */}
      <div className="flex items-center gap-1 pr-2 border-r" style={{ borderColor: 'var(--divider)' }}>
        {COLOR_SWATCHES.map((c) => {
          const active = activeColor === c.key;
          return (
            <button
              key={c.key}
              onClick={() => applyColor(c.key, c.hex)}
              title={`Color: ${c.label}`}
              className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110 border border-white/30 ${
                active ? 'ring-2 ring-offset-1 ring-indigo-500 scale-105' : ''
              }`}
              style={{ background: c.hex }}
            />
          );
        })}
      </div>

      {/* Stroke Thickness / Font Size */}
      <div className="flex items-center gap-0.5 pr-2 border-r" style={{ borderColor: 'var(--divider)' }}>
        {SIZES.map((sz) => (
          <button
            key={sz.id}
            onClick={() => applySize(sz.id)}
            title={sz.label}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
              activeSize === sz.id
                ? 'bg-indigo-500/15 text-indigo-500 ring-1 ring-indigo-500/30'
                : 'concept-hover'
            }`}
            style={activeSize !== sz.id ? { color: 'var(--text-secondary)' } : undefined}
          >
            <span className={`rounded-full bg-current ${sz.dot}`} />
          </button>
        ))}
      </div>

      {/* Bold / Italic / Underline */}
      <div className="flex items-center gap-0.5 pr-2 border-r" style={{ borderColor: 'var(--divider)' }}>
        <button
          onClick={() => toggleTextProp('bold')}
          title="Bold"
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
            textBold ? 'bg-indigo-500/15 text-indigo-500 ring-1 ring-indigo-500/30' : 'concept-hover'
          }`}
          style={!textBold ? { color: 'var(--text-secondary)' } : undefined}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => toggleTextProp('italic')}
          title="Italic"
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
            textItalic ? 'bg-indigo-500/15 text-indigo-500 ring-1 ring-indigo-500/30' : 'concept-hover'
          }`}
          style={!textItalic ? { color: 'var(--text-secondary)' } : undefined}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => toggleTextProp('underline')}
          title="Underline"
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
            textUnderline ? 'bg-indigo-500/15 text-indigo-500 ring-1 ring-indigo-500/30' : 'concept-hover'
          }`}
          style={!textUnderline ? { color: 'var(--text-secondary)' } : undefined}
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Text Alignment */}
      <div className="flex items-center gap-0.5">
        <button
          onClick={() => applyAlign('left')}
          title="Align Left"
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
            textAlign === 'left' ? 'bg-indigo-500/15 text-indigo-500 ring-1 ring-indigo-500/30' : 'concept-hover'
          }`}
          style={textAlign !== 'left' ? { color: 'var(--text-secondary)' } : undefined}
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => applyAlign('center')}
          title="Align Center"
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
            textAlign === 'center' ? 'bg-indigo-500/15 text-indigo-500 ring-1 ring-indigo-500/30' : 'concept-hover'
          }`}
          style={textAlign !== 'center' ? { color: 'var(--text-secondary)' } : undefined}
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => applyAlign('right')}
          title="Align Right"
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
            textAlign === 'right' ? 'bg-indigo-500/15 text-indigo-500 ring-1 ring-indigo-500/30' : 'concept-hover'
          }`}
          style={textAlign !== 'right' ? { color: 'var(--text-secondary)' } : undefined}
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
