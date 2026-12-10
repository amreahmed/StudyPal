import { useState } from 'react';
import { BaseBoxShapeUtil, HTMLContainer, RecordProps, T, TLBaseShape } from 'tldraw';
import { ACCENT_MAP, isRtlText } from './palette';

export type TextCardShape = TLBaseShape<
  'text-card',
  {
    w: number;
    h: number;
    text: string;
    title: string;
    kind: string;
    color: string;
    textColor: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    fontSize: string;
    align: string;
  }
>;

export class TextCardShapeUtil extends BaseBoxShapeUtil<TextCardShape> {
  static override type = 'text-card' as const;

  static override props: RecordProps<TextCardShape> = {
    w: T.number,
    h: T.number,
    text: T.string,
    title: T.string,
    kind: T.string,
    color: T.string,
    textColor: T.string,
    bold: T.boolean,
    italic: T.boolean,
    underline: T.boolean,
    fontSize: T.string,
    align: T.string,
  };

  override getDefaultProps(): TextCardShape['props'] {
    return {
      w: 380,
      h: 96,
      text: 'Double-click to edit...',
      title: '',
      kind: 'body',
      color: 'indigo',
      textColor: '#0F172A',
      bold: false,
      italic: false,
      underline: false,
      fontSize: 'm',
      align: 'auto',
    };
  }

  override canEdit = () => true;

  override component(shape: TextCardShape) {
    const isEditing = this.editor.getEditingShapeId() === shape.id;
    const accent = ACCENT_MAP[shape.props.color] ?? ACCENT_MAP.indigo;

    return (
      <HTMLContainer id={shape.id} style={{ width: shape.props.w, height: shape.props.h, pointerEvents: 'all' }}>
        <CardContent
          shape={shape}
          accent={accent}
          isEditing={isEditing}
          onSave={(nextText) => {
            this.editor.updateShape<TextCardShape>({
              id: shape.id,
              type: 'text-card',
              props: { text: nextText },
            });
            this.editor.setEditingShape(null);
          }}
        />
      </HTMLContainer>
    );
  }

  override indicator(shape: TextCardShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={12} />;
  }
}

const FONT_SIZE_MAP: Record<string, string> = {
  s: '15px',
  m: '18px',
  l: '21px',
  xl: '26px',
};

function CardContent({
  shape,
  accent,
  isEditing,
  onSave,
}: {
  shape: TextCardShape;
  accent: { border: string; bg: string; badge: string; stroke: string; textHex: string };
  isEditing: boolean;
  onSave: (val: string) => void;
}) {
  const [draft, setDraft] = useState(shape.props.text);
  const { kind, title, text, textColor, bold, italic, underline, fontSize, align } = shape.props;
  const rtl = isRtlText(text || title);
  const resolvedAlign =
    align === 'auto' ? (rtl ? 'right' : 'left') : (align as 'left' | 'center' | 'right');

  const isDefaultInk = !textColor || textColor.toUpperCase() === '#0F172A';
  const textStyle: React.CSSProperties = {
    color: isDefaultInk ? 'var(--text-primary)' : textColor,
    fontWeight: bold ? 700 : kind === 'title' ? 700 : kind === 'heading' ? 600 : 400,
    fontStyle: italic ? 'italic' : 'normal',
    textDecoration: underline ? 'underline' : 'none',
    textAlign: resolvedAlign,
  };

  if (kind === 'title') {
    return (
      <div
        dir={rtl ? 'rtl' : 'ltr'}
        className="concept-animate-enter w-full h-full flex flex-col justify-center px-2 select-none"
      >
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-10 rounded-full shrink-0" style={{ background: accent.stroke }} />
          {isEditing ? (
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') onSave(draft);
              }}
              onBlur={() => onSave(draft)}
              style={textStyle}
              className="font-handwriting-title w-full bg-transparent text-[38px] tracking-normal outline-none border-b-2 border-indigo-500"
            />
          ) : (
            <h1 style={textStyle} className="font-handwriting-title w-full text-[38px] leading-tight">
              {text}
            </h1>
          )}
        </div>
      </div>
    );
  }

  if (kind === 'heading') {
    return (
      <div
        dir={rtl ? 'rtl' : 'ltr'}
        className="concept-animate-enter w-full h-full flex items-center px-1.5 select-none"
      >
        {isEditing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') onSave(draft);
            }}
            onBlur={() => onSave(draft)}
            style={{ ...textStyle, color: accent.badge }}
            className="font-handwriting-title w-full bg-transparent text-[22px] outline-none border-b border-indigo-500"
          />
        ) : (
          <div className="flex items-center gap-2 w-full">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: accent.stroke }} />
            <h2
              style={{ ...textStyle, color: textColor !== '#0F172A' ? textColor : accent.badge }}
              className="font-handwriting-title text-[22px] flex-1 leading-none"
            >
              {text}
            </h2>
          </div>
        )}
      </div>
    );
  }

  const isCallout = kind === 'callout';

  return (
    <div
      dir={rtl ? 'rtl' : 'ltr'}
      className="concept-animate-enter w-full h-full rounded-[16px] px-4 py-3 flex flex-col gap-1 overflow-hidden select-none backdrop-blur-xl"
      style={{
        background: isCallout ? accent.bg : 'var(--card-bg)',
        border: `1.5px dashed ${isCallout ? accent.border : 'var(--card-border)'}`,
        boxShadow: 'var(--card-shadow)',
      }}
    >
      {title && (
        <div
          className="font-handwriting-title text-[19px] font-bold leading-tight"
          style={{ color: accent.badge, textAlign: resolvedAlign }}
        >
          {title}
        </div>
      )}
      {isEditing ? (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onBlur={() => onSave(draft)}
          style={{ ...textStyle, fontSize: FONT_SIZE_MAP[fontSize] ?? '18px' }}
          className="font-handwriting w-full flex-1 bg-slate-50/70 border border-indigo-400/50 rounded-lg p-2 resize-none outline-none leading-snug"
        />
      ) : (
        <div
          style={{ ...textStyle, fontSize: FONT_SIZE_MAP[fontSize] ?? '18px' }}
          className="font-handwriting leading-snug whitespace-pre-wrap overflow-y-auto"
        >
          {text}
        </div>
      )}
    </div>
  );
}
