import { useState } from 'react';
import katex from 'katex';
import { BaseBoxShapeUtil, HTMLContainer, RecordProps, T, TLBaseShape } from 'tldraw';
import { ACCENT_MAP } from './palette';

export type MathEquationShape = TLBaseShape<
  'math-equation',
  {
    w: number;
    h: number;
    latex: string;
    title: string;
    annotation: string;
    color: string;
  }
>;

export class MathEquationShapeUtil extends BaseBoxShapeUtil<MathEquationShape> {
  static override type = 'math-equation' as const;

  static override props: RecordProps<MathEquationShape> = {
    w: T.number,
    h: T.number,
    latex: T.string,
    title: T.string,
    annotation: T.string,
    color: T.string,
  };

  override getDefaultProps(): MathEquationShape['props'] {
    return {
      w: 380,
      h: 120,
      latex: 'y = x^2 - 4',
      title: 'Equation',
      annotation: '',
      color: 'violet',
    };
  }

  override canEdit = () => true;

  override component(shape: MathEquationShape) {
    const isEditing = this.editor.getEditingShapeId() === shape.id;
    const accent = ACCENT_MAP[shape.props.color] ?? ACCENT_MAP.violet;

    return (
      <HTMLContainer
        id={shape.id}
        style={{ width: shape.props.w, height: shape.props.h, pointerEvents: 'all' }}
      >
        <EquationCard
          shape={shape}
          accent={accent}
          isEditing={isEditing}
          onSave={(nextLatex) => {
            this.editor.updateShape<MathEquationShape>({
              id: shape.id,
              type: 'math-equation',
              props: { latex: nextLatex },
            });
            this.editor.setEditingShape(null);
          }}
        />
      </HTMLContainer>
    );
  }

  override indicator(shape: MathEquationShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={14} />;
  }
}

function EquationCard({
  shape,
  accent,
  isEditing,
  onSave,
}: {
  shape: MathEquationShape;
  accent: { border: string; bg: string; badge: string; stroke: string };
  isEditing: boolean;
  onSave: (latex: string) => void;
}) {
  const [draft, setDraft] = useState(shape.props.latex);

  let html = '';
  let renderError = false;
  try {
    html = katex.renderToString(isEditing ? draft : shape.props.latex, {
      displayMode: true,
      throwOnError: false,
      trust: false,
      strict: 'ignore',
    });
  } catch {
    renderError = true;
  }

  return (
    <div
      className="concept-animate-enter w-full h-full rounded-[14px] flex flex-col justify-between px-5 py-3.5 select-none overflow-hidden backdrop-blur-xl"
      style={{
        background: 'var(--card-bg)',
        border: `1.5px solid ${accent.border}`,
        boxShadow: 'var(--card-shadow)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="font-handwriting-title text-[18px] font-bold px-2.5 py-0.5 rounded-md leading-tight"
          style={{ background: accent.bg, color: accent.badge }}
        >
          {shape.props.title || 'Equation'}
        </span>
        <span className="text-[10px] font-mono text-slate-400">
          {isEditing ? 'Enter to save' : 'Double-click to edit'}
        </span>
      </div>

      {isEditing ? (
        <div
          className="my-1.5 flex flex-col gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') onSave(draft);
            }}
            onBlur={() => onSave(draft)}
            className="w-full rounded-lg bg-slate-50 border border-indigo-400 px-2.5 py-1.5 text-xs font-mono text-slate-900 outline-none"
          />
          <div
            className="text-center overflow-x-auto py-0.5"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      ) : (
        <div className="my-auto py-1 flex items-center justify-center overflow-x-auto">
          {renderError ? (
            <code className="text-xs font-mono text-rose-600">{shape.props.latex}</code>
          ) : (
            <div dangerouslySetInnerHTML={{ __html: html }} />
          )}
        </div>
      )}

      {shape.props.annotation && !isEditing && (
        <p className="font-handwriting text-[15px] text-slate-500 leading-snug text-center truncate">
          {shape.props.annotation}
        </p>
      )}
    </div>
  );
}
