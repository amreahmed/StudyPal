import katex from 'katex';
import { Fragment } from 'react';
import { isRtlText } from '@/canvas/shapes/palette';

interface AssistantMarkdownProps {
  content: string;
}

/**
 * Lightweight, XSS-safe Markdown + KaTeX inline/display math renderer for the AI Assistant panel.
 * Renders headings, bullet/numbered lists, bold, italic, inline code, and LaTeX ($...$, \(...\), $$...$$, \[...\]).
 */
export function AssistantMarkdown({ content }: AssistantMarkdownProps) {
  const rtl = isRtlText(content);
  const lines = content.split('\n');

  return (
    <div
      dir={rtl ? 'rtl' : 'ltr'}
      className="space-y-1.5 text-[13px] leading-relaxed px-1"
      style={{ color: 'var(--text-secondary)' }}
    >
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        // Headings (### / ## / #)
        const hMatch = line.match(/^(#{1,3})\s+(.*)$/);
        if (hMatch) {
          return (
            <div
              key={idx}
              className="font-semibold text-[13.5px] pt-1"
              style={{ color: 'var(--text-primary)' }}
            >
              {renderInline(hMatch[2])}
            </div>
          );
        }

        // Bullet items (- or *)
        const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-2 shrink-0" />
              <div className="flex-1">{renderInline(bulletMatch[1])}</div>
            </div>
          );
        }

        // Numbered list items (1. ...)
        const numMatch = line.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="font-semibold text-indigo-600 text-[12px] mt-0.5 shrink-0">
                {numMatch[1]}.
              </span>
              <div className="flex-1">{renderInline(numMatch[2])}</div>
            </div>
          );
        }

        return <p key={idx}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

function renderKatexSafe(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      trust: false,
      strict: 'ignore',
    });
  } catch {
    return tex;
  }
}

function renderInline(text: string): React.ReactNode[] {
  // Tokenize display math ($$...$$, \[...\]), inline math ($...$, \(...\)), bold (**...**), inline code (`...`), italic (*...*)
  const tokenRegex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$|\*\*([^*]+?)\*\*|`([^`]+?)`|\*([^*]+?)\*)/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<Fragment key={key++}>{text.slice(lastIndex, match.index)}</Fragment>);
    }

    const full = match[0];
    if (full.startsWith('$$') || full.startsWith('\\[')) {
      const inner = full.startsWith('$$') ? full.slice(2, -2) : full.slice(2, -2);
      nodes.push(
        <span
          key={key++}
          className="block my-1.5 overflow-x-auto text-center"
          dangerouslySetInnerHTML={{ __html: renderKatexSafe(inner, true) }}
        />
      );
    } else if (full.startsWith('\\(') || full.startsWith('$')) {
      const inner = full.startsWith('\\(') ? full.slice(2, -2) : (match[2] ?? full.slice(1, -1));
      nodes.push(
        <span
          key={key++}
          className="inline-block align-middle mx-0.5 text-[0.95em]"
          dangerouslySetInnerHTML={{ __html: renderKatexSafe(inner, false) }}
        />
      );
    } else if (match[3]) {
      nodes.push(
        <strong key={key++} className="font-semibold" style={{ color: 'var(--text-primary)' }}>
          {renderInline(match[3])}
        </strong>
      );
    } else if (match[4]) {
      nodes.push(
        <code
          key={key++}
          className="rounded px-1.5 py-0.5 font-mono text-[11.5px] text-indigo-500"
          style={{ background: 'var(--panel-bg-subtle)' }}
        >
          {match[4]}
        </code>
      );
    } else if (match[5]) {
      nodes.push(
        <em key={key++} className="italic" style={{ color: 'var(--text-primary)' }}>
          {match[5]}
        </em>
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={key++}>{text.slice(lastIndex)}</Fragment>);
  }

  return nodes;
}
