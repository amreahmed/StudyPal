import { useEffect, useRef, useState } from 'react';
import { Check, Palette, Sparkles } from 'lucide-react';
import { useAppStore } from '@/stores/appStore';
import type { ThemeId } from '@/types/agent';

const THEMES: Array<{
  id: ThemeId;
  name: string;
  subtitle: string;
  swatchStyle: React.CSSProperties;
  accentDots: string[];
}> = [
  {
    id: 'studio-white',
    name: 'Pure Studio',
    subtitle: 'Crisp gallery white board',
    swatchStyle: { background: 'linear-gradient(135deg, #FFFFFF 0%, #F1F5F9 100%)' },
    accentDots: ['#4338CA', '#059669', '#D97706'],
  },
  {
    id: 'aurora-crystal',
    name: 'Aurora Crystal',
    subtitle: 'Luminous frosted glass UI',
    swatchStyle: {
      background:
        'linear-gradient(135deg, #EEF2FF 0%, #F5F3FF 48%, #E0F2FE 100%)',
    },
    accentDots: ['#6366F1', '#A855F7', '#06B6D4'],
  },
  {
    id: 'obsidian-dark',
    name: 'Obsidian Pro',
    subtitle: 'Deep midnight studio',
    swatchStyle: { background: 'linear-gradient(135deg, #090B12 0%, #171D30 100%)' },
    accentDots: ['#818CF8', '#34D399', '#FBBF24'],
  },
  {
    id: 'midnight-crystal',
    name: 'Midnight Crystal',
    subtitle: 'Dark liquid-crystal glass',
    swatchStyle: {
      background:
        'linear-gradient(135deg, #0B0F26 0%, #1E1B4B 52%, #083344 100%)',
    },
    accentDots: ['#818CF8', '#C084FC', '#22D3EE'],
  },
];

export function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const { theme, crystalGlass, setTheme, toggleCrystalGlass } = useAppStore();
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Appearance & Crystal Glass UI"
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium transition-colors ${
          open ? 'bg-indigo-500/15 text-indigo-600' : 'concept-hover'
        }`}
        style={{ color: open ? '#4F46E5' : 'var(--text-secondary)' }}
      >
        <Palette className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">Theme</span>
      </button>

      {open && (
        <div className="concept-panel concept-animate-enter absolute right-0 top-11 w-[280px] rounded-2xl p-3 z-50">
          <div className="flex items-center justify-between px-1 pb-2.5 mb-2 border-b" style={{ borderColor: 'var(--divider)' }}>
            <div>
              <div className="text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                Themes & Surface
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Board color & premium chrome
              </div>
            </div>
            <Sparkles className="w-4 h-4 text-indigo-500" />
          </div>

          <div className="space-y-1.5 mb-3">
            {THEMES.map((t) => {
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  className={`w-full flex items-center gap-2.5 rounded-xl p-2 text-left transition-all border ${
                    active
                      ? 'border-indigo-500/60 bg-indigo-500/10'
                      : 'border-transparent concept-hover'
                  }`}
                >
                  <div
                    className="w-9 h-9 rounded-lg border border-black/10 shrink-0 shadow-inner flex items-end justify-center gap-0.5 p-1"
                    style={t.swatchStyle}
                  >
                    {t.accentDots.map((c) => (
                      <span
                        key={c}
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12.5px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {t.name}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {t.subtitle}
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 text-indigo-500 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Transparent Crystal Glassy UI Toggle */}
          <div
            className="rounded-xl p-2.5 flex items-center justify-between gap-2 border"
            style={{
              background: 'var(--panel-bg-subtle)',
              borderColor: 'var(--divider)',
            }}
          >
            <div className="min-w-0">
              <div className="text-[12px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                Crystal Glass UI
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                Transparent frosted glass panels
              </div>
            </div>
            <button
              onClick={toggleCrystalGlass}
              role="switch"
              aria-checked={crystalGlass}
              className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${
                crystalGlass ? 'bg-indigo-600' : 'bg-slate-400/40'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                  crystalGlass ? 'translate-x-4.5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
