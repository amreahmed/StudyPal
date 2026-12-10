import { Brain, FunctionSquare, GitBranch, Sparkles, TrendingUp } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';

interface EmptyStateCardProps {
  onSelectPrompt: (prompt: string) => void;
}

const STARTERS = [
  {
    icon: Brain,
    tag: 'AI & Deep Learning',
    title: 'Explain how neural networks work',
    prompt:
      'Explain how neural networks work, including neurons, weights, biases, and how information flows through the network.',
    accent: 'text-violet-600 bg-violet-500/12 border-violet-500/25',
  },
  {
    icon: FunctionSquare,
    tag: 'Mathematics & Graphing',
    title: 'Quadratic equations & plot y = x² - 4',
    prompt:
      'Explain quadratic equations, show the quadratic formula, and plot y = x² - 4 with its roots and vertex marked.',
    accent: 'text-indigo-600 bg-indigo-500/12 border-indigo-500/25',
  },
  {
    icon: TrendingUp,
    tag: 'Calculus',
    title: 'Derivative of f(x) = x³ - 3x',
    prompt:
      "Explain derivatives visually by plotting f(x) = x^3 - 3x together with its derivative f'(x) = 3x^2 - 3 and marking the critical points.",
    accent: 'text-emerald-600 bg-emerald-500/12 border-emerald-500/25',
  },
  {
    icon: GitBranch,
    tag: 'Computer Science',
    title: 'How HTTP request-response works',
    prompt:
      'Draw a clear architecture diagram explaining how an HTTP request flows from Browser to DNS, Load Balancer, API Server, and Database with labeled arrows and varied shapes.',
    accent: 'text-blue-600 bg-blue-500/12 border-blue-500/25',
  },
];

export function EmptyStateCard({ onSelectPrompt }: EmptyStateCardProps) {
  const { shapeCount, isRunning, rightPanelOpen } = useAppStore();
  if (shapeCount > 0 || isRunning) return null;

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-20 flex items-center justify-center pl-[68px] pr-6 transition-all ${
        rightPanelOpen ? 'pr-[380px]' : ''
      }`}
    >
      <div className="pointer-events-auto concept-panel max-w-[540px] w-full rounded-2xl p-6">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            What would you like to explore visually?
          </h2>
        </div>
        <p className="text-[12.5px] mb-4 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Draw freely, type, or click the mic to speak in English or Arabic — StudyPal builds editable diagrams, equations, and plots live.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {STARTERS.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.title}
                onClick={() => onSelectPrompt(s.prompt)}
                className="group text-left rounded-xl border p-3.5 concept-hover hover:border-indigo-400/45 transition-all"
                style={{
                  background: 'var(--panel-bg-subtle)',
                  borderColor: 'var(--divider)',
                }}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className={`w-6 h-6 rounded-md border flex items-center justify-center ${s.accent}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span
                    className="text-[10.5px] font-medium uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {s.tag}
                  </span>
                </div>
                <div
                  className="text-[13px] font-semibold leading-snug"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {s.title}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
