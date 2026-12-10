import type { CanvasOp, PlanStep } from '@/types/agent';

export interface AgentStreamCallbacks {
  onRunStarted?: (data: { run_id: string; provider: string; model: string }) => void;
  onStatus?: (data: { stage: string; label: string }) => void;
  onPlan?: (data: { steps: PlanStep[] }) => void;
  onToolStart?: (data: { tool_call_id: string; tool_name: string; label: string }) => void;
  onCanvasOp?: (op: CanvasOp) => void;
  onToolDone?: (data: {
    tool_call_id: string;
    tool_name: string;
    label: string;
    element_ids: string[];
    ok: boolean;
    error?: string;
  }) => void;
  onTextDelta?: (delta: string) => void;
  onSuggestions?: (items: string[]) => void;
  onDone?: () => void;
  onCancelled?: (reason: string) => void;
  onError?: (message: string) => void;
}

export async function transcribeAudioBlob(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append('audio', blob, 'recording.webm');
  const res = await fetch('/api/voice/transcribe', {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(err || `Voice transcription failed (${res.status})`);
  }
  const data = (await res.json()) as { text?: string };
  return (data.text || '').trim();
}

export async function checkBackendHealth(): Promise<{
  status: string;
  provider: string;
  default_model: string;
  key_configured: boolean;
}> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error(`Health check failed (${res.status})`);
  return res.json();
}

export async function cancelAgentRun(runId: string): Promise<void> {
  try {
    await fetch(`/api/agent/cancel/${encodeURIComponent(runId)}`, { method: 'POST' });
  } catch {
    // Best-effort cancellation
  }
}

export async function streamAgentRun(
  payload: {
    prompt: string;
    model?: string;
    existing_elements: Array<Record<string, unknown>>;
    history: Array<{ role: string; content: string }>;
    canvas_image_base64?: string | null;
    has_selection?: boolean;
  },
  callbacks: AgentStreamCallbacks,
  signal: AbortSignal
): Promise<void> {
  const response = await fetch('/api/agent/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => '');
    throw new Error(text || `Agent request failed (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIdx = buffer.indexOf('\n\n');
    while (sepIdx !== -1) {
      const frame = buffer.slice(0, sepIdx).trim();
      buffer = buffer.slice(sepIdx + 2);
      sepIdx = buffer.indexOf('\n\n');

      if (!frame) continue;
      let eventType = 'message';
      const dataLines: string[] = [];
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (!dataLines.length) continue;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(dataLines.join('\n'));
      } catch {
        continue;
      }

      switch (eventType) {
        case 'run_started':
          callbacks.onRunStarted?.(parsed as { run_id: string; provider: string; model: string });
          break;
        case 'status':
          callbacks.onStatus?.(parsed as { stage: string; label: string });
          break;
        case 'plan':
          callbacks.onPlan?.(parsed as { steps: PlanStep[] });
          break;
        case 'tool_start':
          callbacks.onToolStart?.(parsed as { tool_call_id: string; tool_name: string; label: string });
          break;
        case 'canvas_op':
          callbacks.onCanvasOp?.(parsed as unknown as CanvasOp);
          break;
        case 'tool_done':
          callbacks.onToolDone?.(
            parsed as {
              tool_call_id: string;
              tool_name: string;
              label: string;
              element_ids: string[];
              ok: boolean;
              error?: string;
            }
          );
          break;
        case 'text_delta':
          callbacks.onTextDelta?.(String(parsed.delta ?? ''));
          break;
        case 'suggestions':
          callbacks.onSuggestions?.(Array.isArray(parsed.items) ? (parsed.items as string[]) : []);
          break;
        case 'done':
          callbacks.onDone?.();
          break;
        case 'cancelled':
          callbacks.onCancelled?.(String(parsed.reason ?? 'Stopped'));
          break;
        case 'error':
          callbacks.onError?.(String(parsed.message ?? 'Unknown agent error'));
          break;
      }
    }
  }
}
