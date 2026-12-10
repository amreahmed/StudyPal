import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Crosshair,
  FastForward,
  Layers,
  Loader2,
  Mic,
  Sparkles,
  Square,
  Wrench,
} from 'lucide-react';
import { AssistantMarkdown } from '@/components/AssistantMarkdown';
import { useAppStore } from '@/stores/appStore';

interface RightAssistantPanelProps {
  onFocusElements: (ids: string[]) => void;
  onStopRun: () => void;
  onSkipAnimations: () => void;
  onSelectSuggestion: (prompt: string) => void;
}

const DEFAULT_FALLBACK_SUGGESTIONS = [
  'Walk through a concrete worked numerical example step-by-step',
  'Add formal equations and mathematical intuition for each stage',
  'Highlight common pitfalls, edge cases, and real-world applications',
];

export function RightAssistantPanel({
  onFocusElements,
  onStopRun,
  onSkipAnimations,
  onSelectSuggestion,
}: RightAssistantPanelProps) {
  const {
    rightPanelOpen,
    messages,
    isRunning,
    statusLabel,
    selectedModel,
    setSelectedModel,
    providerName,
    errorBanner,
    clearError,
  } = useAppStore();

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, statusLabel]);

  if (!rightPanelOpen) return null;

  return (
    <aside className="concept-panel fixed top-[68px] right-3 bottom-3 w-[360px] max-w-[calc(100vw-24px)] z-30 flex flex-col rounded-2xl overflow-hidden">
      {/* Header */}
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-2"
        style={{
          borderColor: 'var(--divider)',
          background: 'var(--panel-bg-subtle)',
        }}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-500" />
          <span className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            AI Assistant
          </span>
        </div>

        {providerName === 'gemini' ? (
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            disabled={isRunning}
            className="rounded-lg border px-2.5 py-1 text-[11px] font-medium outline-none transition-colors"
            style={{
              background: 'var(--panel-bg)',
              borderColor: 'var(--divider)',
              color: 'var(--text-secondary)',
            }}
          >
            <option value="gemini-3.5-flash-lite">StudyPal Fast</option>
            <option value="gemini-3.5-flash">StudyPal Pro</option>
          </select>
        ) : (
          <span
            className="rounded-lg border px-2.5 py-0.5 text-[11px] font-medium"
            style={{
              background: 'var(--panel-bg)',
              borderColor: 'var(--divider)',
              color: 'var(--text-secondary)',
            }}
          >
            StudyPal AI
          </span>
        )}
      </div>

      {/* Error banner */}
      {errorBanner && (
        <div className="mx-3 mt-3 rounded-xl bg-rose-500/12 border border-rose-500/30 px-3 py-2.5 flex items-start gap-2 text-[12px] text-rose-500">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1 leading-snug">{errorBanner}</div>
          <button onClick={clearError} className="opacity-70 hover:opacity-100 text-xs">
            ✕
          </button>
        </div>
      )}

      {/* Timeline */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/12 border border-indigo-400/30 flex items-center justify-center mb-3">
              <Sparkles className="w-5 h-5 text-indigo-500" />
            </div>
            <p className="text-[13.5px] font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
              Ready to teach visually
            </p>
            <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Type or speak in English or Arabic. StudyPal builds editable diagrams, verified equations, and plots — plus offers Deep Dive follow-ups after every step.
            </p>
          </div>
        ) : (
          messages.map((msg, msgIdx) => {
            const isLatestAssistant =
              msg.role === 'assistant' && msgIdx === messages.length - 1;
            const showSuggestions =
              isLatestAssistant && !isRunning && (msg.content.length > 0 || (msg.tools?.length ?? 0) > 0);
            const suggestions =
              msg.suggestions && msg.suggestions.length > 0
                ? msg.suggestions
                : DEFAULT_FALLBACK_SUGGESTIONS;

            return (
              <div key={msg.id} className="space-y-2.5">
                {msg.role === 'user' ? (
                  <div className="ml-6 rounded-2xl rounded-tr-sm bg-gradient-to-br from-indigo-600 to-violet-600 px-3.5 py-2.5 text-[13px] text-white leading-relaxed shadow-sm">
                    {msg.inputModality === 'voice' && (
                      <div className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-indigo-100/90 mb-1">
                        <Mic className="w-2.5 h-2.5" />
                        Voice prompt
                      </div>
                    )}
                    <div dir="auto">{msg.content}</div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {msg.plan && msg.plan.length > 0 && (
                      <div
                        className="rounded-xl border p-3 space-y-1.5"
                        style={{
                          background: 'var(--panel-bg-subtle)',
                          borderColor: 'var(--divider)',
                        }}
                      >
                        <div
                          className="text-[10px] font-semibold uppercase tracking-wider mb-1"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Execution Plan
                        </div>
                        {msg.plan.map((step, i) => (
                          <div key={i} className="flex items-start gap-2 text-[12px]">
                            {step.status === 'completed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            ) : step.status === 'in_progress' ? (
                              <Loader2 className="w-3.5 h-3.5 text-indigo-500 animate-spin shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-3.5 h-3.5 opacity-30 shrink-0 mt-0.5" />
                            )}
                            <span
                              style={{
                                color:
                                  step.status === 'in_progress'
                                    ? '#6366F1'
                                    : step.status === 'completed'
                                      ? 'var(--text-primary)'
                                      : 'var(--text-muted)',
                              }}
                              className={step.status === 'in_progress' ? 'font-medium' : undefined}
                            >
                              {step.title}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.tools && msg.tools.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.tools
                          .filter((t) => t.toolName !== 'suggest_followups')
                          .map((t) => {
                            const clickable = t.elementIds.length > 0;
                            return (
                              <button
                                key={t.id}
                                disabled={!clickable}
                                onClick={() => clickable && onFocusElements(t.elementIds)}
                                title={clickable ? 'Click to focus element on canvas' : t.label}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] border transition-colors max-w-full ${
                                  t.status === 'error'
                                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                                    : t.status === 'running'
                                      ? 'bg-indigo-500/12 border-indigo-400/40 text-indigo-500'
                                      : 'concept-hover'
                                }`}
                                style={
                                  t.status === 'done'
                                    ? {
                                        background: 'var(--panel-bg-subtle)',
                                        borderColor: 'var(--divider)',
                                        color: 'var(--text-secondary)',
                                      }
                                    : undefined
                                }
                              >
                                {t.status === 'running' ? (
                                  <Loader2 className="w-3 h-3 animate-spin text-indigo-500 shrink-0" />
                                ) : (
                                  <Wrench className="w-3 h-3 opacity-60 shrink-0" />
                                )}
                                <span className="truncate max-w-[235px]">{t.label}</span>
                                {clickable && <Crosshair className="w-3 h-3 text-indigo-500 shrink-0" />}
                              </button>
                            );
                          })}
                      </div>
                    )}

                    {msg.content && <AssistantMarkdown content={msg.content} />}

                    {/* Deep Dive Everything Button + Contextual Follow-up Suggestions */}
                    {showSuggestions && (
                      <div
                        className="pt-2.5 mt-2 border-t space-y-2 concept-animate-enter"
                        style={{ borderColor: 'var(--divider)' }}
                      >
                        <button
                          onClick={() =>
                            onSelectSuggestion(
                              `DEEP DIVE EVERYTHING on "${msg.topicPrompt || 'the current topic'}": expand EVERY part on the whiteboard with detailed step-by-step explanations, formal mathematical derivations/equations, a concrete worked numerical example, supporting graphs or sub-diagrams, and key takeaway callouts.`
                            )
                          }
                          className="w-full flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 hover:brightness-110 text-white px-3.5 py-2.5 text-[12.5px] font-semibold shadow-[0_6px_20px_rgba(79,70,229,0.32)] transition-all"
                        >
                          <span className="flex items-center gap-2">
                            <Layers className="w-4 h-4" />
                            Deep Dive Everything
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>

                        <div className="space-y-1.5">
                          <div
                            className="text-[10px] font-semibold uppercase tracking-wider px-0.5"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Continue Exploring
                          </div>
                          {suggestions.map((sug, i) => (
                            <button
                              key={i}
                              onClick={() => onSelectSuggestion(sug)}
                              className="w-full text-left flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[12px] concept-hover transition-all group"
                              style={{
                                background: 'var(--panel-bg-subtle)',
                                borderColor: 'var(--divider)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              <span className="leading-snug flex-1">{sug}</span>
                              <ArrowRight className="w-3.5 h-3.5 text-indigo-500 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Live Execution Controls Footer */}
      {isRunning && (
        <div
          className="px-3.5 py-2.5 border-t flex items-center justify-between gap-2"
          style={{
            borderColor: 'var(--divider)',
            background: 'var(--panel-bg-subtle)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-3.5 h-3.5 text-indigo-500 animate-spin shrink-0" />
            <span className="text-[11.5px] truncate" style={{ color: 'var(--text-secondary)' }}>
              {statusLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onSkipAnimations}
              title="Finish animations instantly"
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium concept-hover transition-colors"
              style={{ borderColor: 'var(--divider)', color: 'var(--text-primary)' }}
            >
              <FastForward className="w-3 h-3" />
              Skip
            </button>
            <button
              onClick={onStopRun}
              title="Stop AI execution"
              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 px-2.5 py-1 text-[11px] font-medium text-rose-500 transition-colors"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              Stop
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
