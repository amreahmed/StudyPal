import { useCallback, useEffect, useRef, useState } from 'react';
import { createShapeId, Editor, GeoShapeGeoStyle, Tldraw } from 'tldraw';
import { CUSTOM_SHAPE_UTILS } from '@/canvas/shapes';
import { CanvasExecutor } from '@/canvas/canvasExecutor';
import { BottomDock } from '@/components/BottomDock';
import { EmptyStateCard } from '@/components/EmptyStateCard';
import { LeftToolbar } from '@/components/LeftToolbar';
import { RightAssistantPanel } from '@/components/RightAssistantPanel';
import { SelectionAiPopover } from '@/components/SelectionAiPopover';
import { StyleFormatBar } from '@/components/StyleFormatBar';
import { TopBar } from '@/components/TopBar';
import { cancelAgentRun, checkBackendHealth, streamAgentRun } from '@/services/agentClient';
import { isDarkTheme, ToolId, useAppStore } from '@/stores/appStore';

export function App() {
  const editorRef = useRef<Editor | null>(null);
  const [editorState, setEditorState] = useState<Editor | null>(null);
  const executorRef = useRef<CanvasExecutor | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const voiceTriggerRef = useRef<(() => void) | null>(null);
  const [selectionRect, setSelectionRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [selectedCount, setSelectedCount] = useState(0);

  const {
    theme,
    crystalGlass,
    setActiveTool,
    setCanvasMetrics,
    setBackendStatus,
    startRun,
    setRunId,
    setStatusLabel,
    updateLatestPlan,
    upsertLatestTool,
    setLatestSuggestions,
    appendAssistantDelta,
    finishRun,
  } = useAppStore();

  // Sync theme + crystal glass attributes to <html> and tldraw editor instantaneously
  useEffect(() => {
    const dark = isDarkTheme(theme);
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.mode = dark ? 'dark' : 'light';
    root.dataset.glass = crystalGlass ? 'true' : 'false';
    editorRef.current?.user.updateUserPreferences({ colorScheme: dark ? 'dark' : 'light' });
  }, [theme, crystalGlass]);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await checkBackendHealth();
        if (active) {
          setBackendStatus(res.key_configured, res.provider, res.default_model);
        }
      } catch {
        if (active) setBackendStatus(false, 'offline', '');
      }
    };
    void poll();
    const timer = window.setInterval(poll, 8000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [setBackendStatus]);

  const handleMount = useCallback(
    (editor: Editor) => {
      editorRef.current = editor;
      setEditorState(editor);
      // Crisp white studio board by default
      editor.user.updateUserPreferences({ colorScheme: 'light' });

      const executor = new CanvasExecutor(editor);
      executorRef.current = executor;

      const syncMetrics = () => {
        const zoom = Math.round(editor.getZoomLevel() * 100);
        const shapes = editor.getCurrentPageShapes();
        setCanvasMetrics({
          zoomPercent: zoom,
          canUndo: editor.getCanUndo(),
          canRedo: editor.getCanRedo(),
          shapeCount: shapes.length,
        });

        const selectedIds = editor.getSelectedShapeIds();
        setSelectedCount(selectedIds.length);
        if (selectedIds.length > 0 && !editor.isInAny('select.brushing', 'select.translating', 'select.resizing')) {
          const pageBounds = editor.getSelectionPageBounds();
          if (pageBounds) {
            const topLeft = editor.pageToScreen({ x: pageBounds.minX, y: pageBounds.minY });
            const bottomRight = editor.pageToScreen({ x: pageBounds.maxX, y: pageBounds.maxY });
            setSelectionRect({
              x: topLeft.x,
              y: topLeft.y,
              w: Math.max(40, bottomRight.x - topLeft.x),
              h: Math.max(40, bottomRight.y - topLeft.y),
            });
          } else {
            setSelectionRect(null);
          }
        } else {
          setSelectionRect(null);
        }
      };

      syncMetrics();
      const unsub = editor.store.listen(syncMetrics, { scope: 'all' });

      const onManualCam = () => {
        if (useAppStore.getState().isRunning) {
          executor.setUserCameraOverride(true);
        }
      };
      const container = editor.getContainer();
      container.addEventListener('wheel', onManualCam, { passive: true });
      container.addEventListener('pointerdown', onManualCam, { passive: true });

      return () => {
        unsub();
        container.removeEventListener('wheel', onManualCam);
        container.removeEventListener('pointerdown', onManualCam);
      };
    },
    [setCanvasMetrics]
  );

  const handleSelectTool = useCallback(
    (tool: ToolId) => {
      setActiveTool(tool);
      const editor = editorRef.current;
      if (!editor) return;

      if (tool === 'equation') {
        const vp = editor.getViewportPageBounds();
        const sid = createShapeId(`eq_${Date.now()}`);
        editor.createShape({
          id: sid,
          type: 'math-equation',
          x: vp.midX - 190,
          y: vp.midY - 60,
          props: {
            w: 380,
            h: 120,
            latex: 'y = ax^2 + bx + c',
            title: 'Equation',
            annotation: 'Double-click to edit LaTeX',
            color: 'violet',
          },
        } as never);
        editor.select(sid);
        editor.setCurrentTool('select');
        setActiveTool('select');
        return;
      }

      if (tool === 'rectangle') {
        editor.setStyleForNextShapes(GeoShapeGeoStyle, 'rectangle');
        editor.setCurrentTool('geo');
        return;
      }
      if (tool === 'ellipse') {
        editor.setStyleForNextShapes(GeoShapeGeoStyle, 'ellipse');
        editor.setCurrentTool('geo');
        return;
      }
      if (tool === 'diamond') {
        editor.setStyleForNextShapes(GeoShapeGeoStyle, 'diamond');
        editor.setCurrentTool('geo');
        return;
      }

      const map: Record<string, string> = {
        select: 'select',
        hand: 'hand',
        text: 'text',
        draw: 'draw',
        arrow: 'arrow',
        note: 'note',
        eraser: 'eraser',
      };
      editor.setCurrentTool(map[tool] ?? 'select');
    },
    [setActiveTool]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const keyMap: Record<string, ToolId> = {
        v: 'select',
        h: 'hand',
        t: 'text',
        p: 'draw',
        r: 'rectangle',
        o: 'ellipse',
        d: 'diamond',
        a: 'arrow',
        m: 'equation',
        n: 'note',
        e: 'eraser',
      };
      const found = keyMap[e.key.toLowerCase()];
      if (found) {
        e.preventDefault();
        handleSelectTool(found);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectTool]);

  const handleStopRun = useCallback(() => {
    const runId = useAppStore.getState().activeRunId;
    if (runId) void cancelAgentRun(runId);
    abortRef.current?.abort();
    abortRef.current = null;
    executorRef.current?.stop();
    finishRun();
  }, [finishRun]);

  const captureCanvasImage = useCallback(async (preferSelection: boolean): Promise<{ base64: string | null; hasSelection: boolean }> => {
    const ed = editorRef.current;
    if (!ed) return { base64: null, hasSelection: false };
    const selectedIds = ed.getSelectedShapeIds();
    const allShapes = ed.getCurrentPageShapes();
    const hasFreehand = allShapes.some((s) => s.type === 'draw');

    let targetIds = selectedIds;
    let hasSelection = selectedIds.length > 0;
    if (!hasSelection && !preferSelection && hasFreehand) {
      targetIds = allShapes.slice(-30).map((s) => s.id);
    }
    if (!targetIds.length) return { base64: null, hasSelection: false };

    try {
      const { blob } = await ed.toImage(targetIds, {
        format: 'png',
        background: true,
        scale: 2,
        padding: 28,
      });
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to encode canvas snapshot'));
        reader.readAsDataURL(blob);
      });
      return { base64, hasSelection };
    } catch {
      return { base64: null, hasSelection: false };
    }
  }, []);

  const handleSubmitPrompt = useCallback(
    async (prompt: string, modality: 'text' | 'voice' = 'text', preferSelection = false) => {
      if (useAppStore.getState().isRunning) return;

      const prevHistory = useAppStore
        .getState()
        .messages.slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));
      const selectedModel = useAppStore.getState().selectedModel;

      // Capture selected shapes or freehand handwriting snapshot before clearing selection
      const { base64: canvasImage, hasSelection } = await captureCanvasImage(preferSelection);

      startRun(prompt, modality);
      executorRef.current?.resetForNewRun();

      const existing = executorRef.current?.extractSummary() ?? [];
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await streamAgentRun(
          {
            prompt,
            model: selectedModel,
            existing_elements: existing,
            history: prevHistory,
            canvas_image_base64: canvasImage,
            has_selection: hasSelection,
          },
          {
            onRunStarted: (d) => setRunId(d.run_id),
            onStatus: (d) => setStatusLabel(d.label),
            onPlan: (d) => updateLatestPlan(d.steps),
            onToolStart: (d) =>
              upsertLatestTool({
                id: d.tool_call_id,
                toolName: d.tool_name,
                label: d.label,
                status: 'running',
                elementIds: [],
              }),
            onCanvasOp: (op) => executorRef.current?.enqueue(op),
            onToolDone: (d) =>
              upsertLatestTool({
                id: d.tool_call_id,
                toolName: d.tool_name,
                label: d.label,
                status: d.ok ? 'done' : 'error',
                elementIds: d.element_ids,
                error: d.error,
              }),
            onTextDelta: (delta) => appendAssistantDelta(delta),
            onSuggestions: (items) => setLatestSuggestions(items),
            onDone: () => {
              finishRun();
              const { focusFirstTextOnFinish, rightPanelOpen } = useAppStore.getState();
              window.setTimeout(() => {
                if (focusFirstTextOnFinish) {
                  executorRef.current?.focusFirstText(rightPanelOpen);
                } else {
                  executorRef.current?.fitAllWithPadding(rightPanelOpen);
                }
              }, 700);
            },
            onCancelled: () => finishRun(),
            onError: (msg) => finishRun(msg),
          },
          controller.signal
        );
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          finishRun();
        } else {
          finishRun((err as Error).message || 'Failed to connect to AI backend.');
        }
      } finally {
        abortRef.current = null;
      }
    },
    [
      appendAssistantDelta,
      captureCanvasImage,
      finishRun,
      setRunId,
      setStatusLabel,
      startRun,
      updateLatestPlan,
      upsertLatestTool,
      setLatestSuggestions,
    ]
  );

  const handleExportPng = useCallback(async () => {
    const ed = editorRef.current;
    if (!ed) return;
    const ids = ed.getCurrentPageShapes().map((s) => s.id);
    if (!ids.length) return;
    try {
      const { blob } = await ed.toImage(ids, {
        format: 'png',
        background: true,
        scale: 2,
        padding: 48,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `studypal-whiteboard-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error('PNG export failed:', err);
    }
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-white">
      {/* Full-Bleed White Infinite Whiteboard */}
      <div className="concept-canvas-wrap absolute inset-0">
        <Tldraw
          hideUi
          shapeUtils={CUSTOM_SHAPE_UTILS}
          onMount={handleMount}
        />
      </div>

      {/* Floating Chrome */}
      <TopBar
        onUndo={() => editorRef.current?.undo()}
        onRedo={() => editorRef.current?.redo()}
        onFitView={() => executorRef.current?.fitAllWithPadding(useAppStore.getState().rightPanelOpen)}
        onFocusFirstText={() => executorRef.current?.focusFirstText(useAppStore.getState().rightPanelOpen)}
        onExportPng={() => void handleExportPng()}
        onClear={() => {
          const ed = editorRef.current;
          if (!ed) return;
          const ids = ed.getCurrentPageShapes().map((s) => s.id);
          if (ids.length) ed.deleteShapes(ids);
        }}
      />

      {/* Color, Thickness & Bold/Italic/Underline/Align Formatting Bar */}
      <StyleFormatBar editor={editorState} />

      <LeftToolbar onSelectTool={handleSelectTool} />

      {/* Floating Selection Menu for Handwriting / Shapes: Explain with AI, Solve with AI, Voice */}
      <SelectionAiPopover
        rect={selectionRect}
        selectedCount={selectedCount}
        onExplainSelection={() =>
          void handleSubmitPrompt(
            'Read my selected handwriting or diagram in the attached image and explain it clearly and visually on the whiteboard.',
            'text',
            true
          )
        }
        onSolveSelection={() =>
          void handleSubmitPrompt(
            'Read my selected handwritten problem or equation in the attached image, transcribe it cleanly, and solve it step-by-step on the whiteboard with verified equations and a graph if applicable.',
            'text',
            true
          )
        }
        onVoiceSelection={() => voiceTriggerRef.current?.()}
      />

      <EmptyStateCard onSelectPrompt={handleSubmitPrompt} />

      <RightAssistantPanel
        onFocusElements={(ids) => executorRef.current?.focusElementIds(ids)}
        onStopRun={handleStopRun}
        onSkipAnimations={() => executorRef.current?.skipAnimations()}
        onSelectSuggestion={(p) => void handleSubmitPrompt(p, 'text')}
      />

      <BottomDock
        onSubmitPrompt={handleSubmitPrompt}
        onStopRun={handleStopRun}
        onZoomIn={() => editorRef.current?.zoomIn(undefined, { animation: { duration: 180 } })}
        onZoomOut={() => editorRef.current?.zoomOut(undefined, { animation: { duration: 180 } })}
        onResetZoom={() => editorRef.current?.resetZoom(undefined, { animation: { duration: 200 } })}
        registerVoiceTrigger={(fn) => {
          voiceTriggerRef.current = fn;
        }}
      />
    </div>
  );
}
