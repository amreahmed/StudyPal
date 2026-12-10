import { create } from 'zustand';
import type { ChatMessage, PlanStep, ThemeId, ToolActivity } from '@/types/agent';

export type ToolId =
  | 'select'
  | 'hand'
  | 'text'
  | 'draw'
  | 'rectangle'
  | 'ellipse'
  | 'diamond'
  | 'arrow'
  | 'equation'
  | 'note'
  | 'eraser';

interface StyleOptions {
  activeColor: string;
  activeSize: 's' | 'm' | 'l' | 'xl';
  textBold: boolean;
  textItalic: boolean;
  textUnderline: boolean;
  textAlign: 'left' | 'center' | 'right';
}

interface AppState extends StyleOptions {
  theme: ThemeId;
  crystalGlass: boolean;
  activeTool: ToolId;
  rightPanelOpen: boolean;
  zoomPercent: number;
  canUndo: boolean;
  canRedo: boolean;
  shapeCount: number;
  selectedModel: string;
  backendConnected: boolean;
  providerName: string;
  focusFirstTextOnFinish: boolean;

  isRunning: boolean;
  activeRunId: string | null;
  statusLabel: string;
  messages: ChatMessage[];
  errorBanner: string | null;

  setTheme: (theme: ThemeId) => void;
  toggleCrystalGlass: () => void;
  setActiveTool: (tool: ToolId) => void;
  toggleRightPanel: () => void;
  toggleFocusFirstTextOnFinish: () => void;
  setStyleOptions: (patch: Partial<StyleOptions>) => void;
  setCanvasMetrics: (m: { zoomPercent?: number; canUndo?: boolean; canRedo?: boolean; shapeCount?: number }) => void;
  setBackendStatus: (connected: boolean, provider: string, defaultModel: string) => void;
  setSelectedModel: (model: string) => void;

  startRun: (prompt: string, modality?: 'text' | 'voice') => string;
  setRunId: (runId: string) => void;
  setStatusLabel: (label: string) => void;
  updateLatestPlan: (steps: PlanStep[]) => void;
  upsertLatestTool: (tool: ToolActivity) => void;
  setLatestSuggestions: (items: string[]) => void;
  appendAssistantDelta: (delta: string) => void;
  finishRun: (errorMessage?: string) => void;
  clearError: () => void;
}

export function isDarkTheme(theme: ThemeId): boolean {
  return theme === 'obsidian-dark' || theme === 'midnight-crystal';
}

export const useAppStore = create<AppState>((set) => ({
  theme: 'studio-white',
  crystalGlass: false,
  activeTool: 'select',
  rightPanelOpen: true,
  zoomPercent: 100,
  canUndo: false,
  canRedo: false,
  shapeCount: 0,
  selectedModel: 'gemini-3.5-flash-lite',
  backendConnected: false,
  providerName: 'gemini',
  focusFirstTextOnFinish: true,

  activeColor: 'black',
  activeSize: 'm',
  textBold: false,
  textItalic: false,
  textUnderline: false,
  textAlign: 'left',

  isRunning: false,
  activeRunId: null,
  statusLabel: 'Ready',
  messages: [],
  errorBanner: null,

  setTheme: (theme) =>
    set({
      theme,
      crystalGlass: theme === 'aurora-crystal' || theme === 'midnight-crystal',
    }),
  toggleCrystalGlass: () => set((s) => ({ crystalGlass: !s.crystalGlass })),
  setActiveTool: (activeTool) => set({ activeTool }),
  toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
  toggleFocusFirstTextOnFinish: () =>
    set((s) => ({ focusFirstTextOnFinish: !s.focusFirstTextOnFinish })),
  setStyleOptions: (patch) => set((s) => ({ ...s, ...patch })),
  setCanvasMetrics: (m) => set((s) => ({ ...s, ...m })),
  setBackendStatus: (backendConnected, providerName, defaultModel) =>
    set((s) => ({
      backendConnected,
      providerName,
      selectedModel: defaultModel || s.selectedModel,
    })),
  setSelectedModel: (selectedModel) => set({ selectedModel }),

  startRun: (prompt, modality = 'text') => {
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: prompt,
      inputModality: modality,
      timestamp: Date.now(),
    };
    const asstId = `a_${Date.now() + 1}`;
    const asstMsg: ChatMessage = {
      id: asstId,
      role: 'assistant',
      content: '',
      plan: [],
      tools: [],
      suggestions: [],
      topicPrompt: prompt,
      timestamp: Date.now(),
    };
    set((s) => ({
      isRunning: true,
      statusLabel: 'Analyzing request...',
      errorBanner: null,
      rightPanelOpen: true,
      messages: [...s.messages, userMsg, asstMsg],
    }));
    return asstId;
  },

  setRunId: (activeRunId) => set({ activeRunId }),
  setStatusLabel: (statusLabel) => set({ statusLabel }),

  updateLatestPlan: (steps) =>
    set((s) => {
      const msgs = [...s.messages];
      const last = msgs[msgs.length - 1];
      if (!last || last.role !== 'assistant') return s;
      msgs[msgs.length - 1] = { ...last, plan: steps };
      return { messages: msgs };
    }),

  upsertLatestTool: (tool) =>
    set((s) => {
      const msgs = [...s.messages];
      const last = msgs[msgs.length - 1];
      if (!last || last.role !== 'assistant') return s;
      const prevTools = last.tools ?? [];
      const idx = prevTools.findIndex((t) => t.id === tool.id);
      const nextTools =
        idx >= 0 ? prevTools.map((t, i) => (i === idx ? tool : t)) : [...prevTools, tool];
      msgs[msgs.length - 1] = { ...last, tools: nextTools };
      return { messages: msgs };
    }),

  setLatestSuggestions: (items) =>
    set((s) => {
      const msgs = [...s.messages];
      const last = msgs[msgs.length - 1];
      if (!last || last.role !== 'assistant') return s;
      msgs[msgs.length - 1] = { ...last, suggestions: items };
      return { messages: msgs };
    }),

  appendAssistantDelta: (delta) =>
    set((s) => {
      const msgs = [...s.messages];
      const last = msgs[msgs.length - 1];
      if (!last || last.role !== 'assistant') return s;
      msgs[msgs.length - 1] = { ...last, content: last.content + delta };
      return { messages: msgs };
    }),

  finishRun: (errorMessage) =>
    set({
      isRunning: false,
      activeRunId: null,
      statusLabel: errorMessage ? 'Error' : 'Ready',
      errorBanner: errorMessage ?? null,
    }),

  clearError: () => set({ errorBanner: null }),
}));
