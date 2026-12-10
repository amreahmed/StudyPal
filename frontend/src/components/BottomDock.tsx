import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Loader2, Mic, MicOff, Minus, Plus, Square } from 'lucide-react';
import { transcribeAudioBlob } from '@/services/agentClient';
import { useAppStore } from '@/stores/appStore';

interface BottomDockProps {
  onSubmitPrompt: (prompt: string, modality?: 'text' | 'voice') => void;
  onStopRun: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  registerVoiceTrigger?: (trigger: () => void) => void;
}

type VoicePhase = 'idle' | 'listening' | 'transcribing';

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const WAVE_BAR_COUNT = 11;

export function BottomDock({
  onSubmitPrompt,
  onStopRun,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  registerVoiceTrigger,
}: BottomDockProps) {
  const [input, setInput] = useState('');
  const [voicePhase, setVoicePhase] = useState<VoicePhase>('idle');
  const [voiceLang, setVoiceLang] = useState<'en-US' | 'ar-EG'>('en-US');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [waveLevels, setWaveLevels] = useState<number[]>(Array(WAVE_BAR_COUNT).fill(0.2));

  const { zoomPercent, isRunning, rightPanelOpen } = useAppStore();

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalTranscriptRef = useRef<string>('');
  const cancelledRef = useRef<boolean>(false);

  const cleanupAudioHardware = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWaveLevels(Array(WAVE_BAR_COUNT).fill(0.2));
  }, []);

  useEffect(() => {
    return () => {
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      cleanupAudioHardware();
    };
  }, [cleanupAudioHardware]);

  const startWaveVisualizer = useCallback((stream: MediaStream) => {
    try {
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      src.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const next: number[] = [];
        for (let i = 0; i < WAVE_BAR_COUNT; i++) {
          const bin = Math.min(data.length - 1, Math.floor((i * data.length) / (WAVE_BAR_COUNT + 4)) + 1);
          const norm = Math.max(0.18, Math.min(1, (data[bin] ?? 0) / 185));
          next.push(norm);
        }
        setWaveLevels(next);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Fallback animated waves still render via CSS pulse
    }
  }, []);

  const stopVoiceCapture = useCallback((cancel = false) => {
    cancelledRef.current = cancel;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (cancel) {
      cleanupAudioHardware();
      setVoicePhase('idle');
      setLiveTranscript('');
    }
  }, [cleanupAudioHardware]);

  const startVoiceCapture = useCallback(async () => {
    if (isRunning || voicePhase !== 'idle') return;
    setVoiceError(null);
    setLiveTranscript('');
    finalTranscriptRef.current = '';
    cancelledRef.current = false;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      setVoiceError('Microphone access denied. Please allow mic permission in your browser.');
      return;
    }

    streamRef.current = stream;
    startWaveVisualizer(stream);
    setVoicePhase('listening');

    // Start MediaRecorder in parallel as reliable fallback for backend Gemini Audio STT
    chunksRef.current = [];
    try {
      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        recorderRef.current = null;
        cleanupAudioHardware();
        if (cancelledRef.current) {
          setVoicePhase('idle');
          return;
        }
        const alreadySpoken = finalTranscriptRef.current.trim();
        if (alreadySpoken) {
          setVoicePhase('idle');
          setLiveTranscript('');
          onSubmitPrompt(alreadySpoken, 'voice');
          return;
        }
        // Fallback to backend Gemini Audio STT if Web Speech didn't emit text
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        if (blob.size < 400) {
          setVoicePhase('idle');
          return;
        }
        setVoicePhase('transcribing');
        try {
          const text = await transcribeAudioBlob(blob);
          setVoicePhase('idle');
          setLiveTranscript('');
          if (text) {
            onSubmitPrompt(text, 'voice');
          }
        } catch (err) {
          setVoicePhase('idle');
          setVoiceError((err as Error).message || 'Could not transcribe audio.');
        }
      };
      rec.start();
    } catch {
      recorderRef.current = null;
    }

    // Attach browser Web Speech API for live word-by-word interim transcription + auto end-of-speech!
    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecLike; webkitSpeechRecognition?: new () => SpeechRecLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecLike }).webkitSpeechRecognition;

    if (SpeechRecCtor) {
      try {
        const sr = new SpeechRecCtor();
        sr.lang = voiceLang;
        sr.interimResults = true;
        sr.continuous = false;
        sr.onresult = (ev) => {
          let combined = '';
          for (let i = 0; i < ev.results.length; i++) {
            combined += ev.results[i]?.[0]?.transcript ?? '';
          }
          const clean = combined.trim();
          setLiveTranscript(clean);
          finalTranscriptRef.current = clean;
        };
        sr.onerror = () => {
          // Recorder fallback handles audio seamlessly if SpeechRecognition errors
        };
        sr.onend = () => {
          speechRecRef.current = null;
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          } else {
            cleanupAudioHardware();
            const spoken = finalTranscriptRef.current.trim();
            setVoicePhase('idle');
            setLiveTranscript('');
            if (spoken && !cancelledRef.current) {
              onSubmitPrompt(spoken, 'voice');
            }
          }
        };
        speechRecRef.current = sr;
        sr.start();
      } catch {
        // MediaRecorder + Gemini STT fallback still active
      }
    }
  }, [cleanupAudioHardware, isRunning, onSubmitPrompt, startWaveVisualizer, voiceLang, voicePhase]);

  useEffect(() => {
    registerVoiceTrigger?.(() => {
      void startVoiceCapture();
    });
  }, [registerVoiceTrigger, startVoiceCapture]);

  const submit = () => {
    const trimmed = input.trim();
    if (!trimmed || isRunning) return;
    setInput('');
    onSubmitPrompt(trimmed, 'text');
  };

  return (
    <div
      className={`pointer-events-none fixed bottom-4 left-3 z-30 flex flex-col gap-2.5 transition-all ${
        rightPanelOpen ? 'right-[380px]' : 'right-3'
      }`}
    >
      {/* Floating Live Voice Listening HUD (animated audio waves + live transcript) */}
      {(voicePhase !== 'idle' || voiceError) && (
        <div className="pointer-events-auto max-w-[520px] w-full mx-auto">
          {voiceError ? (
            <div className="concept-panel rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 border-rose-400/40">
              <span className="text-[12px] text-rose-500">{voiceError}</span>
              <button
                onClick={() => setVoiceError(null)}
                className="text-xs opacity-60 hover:opacity-100"
              >
                ✕
              </button>
            </div>
          ) : (
            <div className="concept-panel concept-animate-enter rounded-2xl px-4 py-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-600" />
                  </span>
                  <span className="text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {voicePhase === 'transcribing'
                      ? 'Transcribing your voice...'
                      : 'AI is listening — speak naturally'}
                  </span>
                </div>

                {/* Live Animated Voice Wave Bars */}
                <div className="flex items-center gap-[3px] h-7 px-2">
                  {waveLevels.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="w-[3px] rounded-full bg-gradient-to-t from-indigo-600 via-violet-500 to-cyan-400 transition-all duration-75"
                      style={{ height: `${Math.round(6 + lvl * 22)}px` }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => stopVoiceCapture(false)}
                    title="Finish speaking & send to AI"
                    className="rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1 text-[11px] font-medium transition-colors"
                  >
                    Done
                  </button>
                  <button
                    onClick={() => stopVoiceCapture(true)}
                    title="Cancel voice input"
                    className="rounded-lg px-2 py-1 text-[11px] concept-hover"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {/* Live Interim Transcript Preview */}
              <div
                dir="auto"
                className="text-[13px] min-h-[20px] leading-snug"
                style={{ color: liveTranscript ? 'var(--text-primary)' : 'var(--text-muted)' }}
              >
                {voicePhase === 'transcribing' ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                    Processing speech...
                  </span>
                ) : liveTranscript ? (
                  `“${liveTranscript}”`
                ) : (
                  'Hearing your voice... pause when finished to auto-send.'
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Bottom Row: Zoom Cluster + Unified Text & Voice Composer */}
      <div className="flex items-end justify-between gap-3">
        {/* Left Zoom Cluster */}
        <div className="pointer-events-auto concept-panel flex items-center gap-0.5 rounded-xl p-1">
          <button
            onClick={onZoomOut}
            title="Zoom out"
            className="p-1.5 rounded-lg concept-hover transition-colors"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onResetZoom}
            title="Reset zoom to 100%"
            className="px-2 py-1 rounded-lg text-[11.5px] font-mono tabular-nums concept-hover min-w-[48px] text-center transition-colors"
            style={{ color: 'var(--text-primary)' }}
          >
            {zoomPercent}%
          </button>
          <button
            onClick={onZoomIn}
            title="Zoom in"
            className="p-1.5 rounded-lg concept-hover transition-colors"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center AI Command Composer (Text + Voice) */}
        <div className="pointer-events-auto flex-1 max-w-[650px] mx-auto">
          <div className="concept-panel flex items-end gap-2 rounded-2xl focus-within:ring-2 focus-within:ring-indigo-500/25 px-3 py-2 transition-all">
            {/* Voice Lang Quick Toggle (EN / AR) */}
            <button
              onClick={() => setVoiceLang((l) => (l === 'en-US' ? 'ar-EG' : 'en-US'))}
              disabled={voicePhase !== 'idle'}
              title="Toggle voice recognition language (English / Arabic)"
              className="h-8 px-2 rounded-xl text-[10.5px] font-mono font-semibold concept-hover border transition-colors shrink-0 disabled:opacity-40"
              style={{
                borderColor: 'var(--divider)',
                color: 'var(--text-secondary)',
              }}
            >
              {voiceLang === 'en-US' ? 'EN' : 'AR'}
            </button>

            {/* Animated Voice Mic Button */}
            <button
              onClick={() =>
                voicePhase === 'idle' ? void startVoiceCapture() : stopVoiceCapture(false)
              }
              disabled={isRunning || voicePhase === 'transcribing'}
              title={voicePhase === 'listening' ? 'Stop listening & send' : 'Speak prompt by voice'}
              className={`relative w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                voicePhase === 'listening'
                  ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-[0_0_20px_rgba(99,102,241,0.55)] scale-105'
                  : 'concept-hover border'
              }`}
              style={
                voicePhase === 'idle'
                  ? { borderColor: 'var(--divider)', color: 'var(--text-secondary)' }
                  : undefined
              }
            >
              {voicePhase === 'listening' ? (
                <>
                  <span className="absolute inset-0 rounded-xl bg-indigo-500 animate-ping opacity-35" />
                  <MicOff className="w-4 h-4 relative z-10" />
                </>
              ) : voicePhase === 'transcribing' ? (
                <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            <textarea
              rows={1}
              dir="auto"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="Ask StudyPal by typing or voice (English or Arabic)..."
              className="flex-1 bg-transparent text-[13.5px] outline-none resize-none max-h-28 py-1 leading-relaxed"
              style={{ color: 'var(--text-primary)' }}
            />

            {isRunning ? (
              <button
                onClick={onStopRun}
                title="Stop AI"
                className="w-8 h-8 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-500 flex items-center justify-center shrink-0 transition-colors"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                onClick={submit}
                disabled={!input.trim()}
                title="Send (Enter)"
                className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-30 text-white flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(79,70,229,0.35)] disabled:shadow-none transition-all"
              >
                <ArrowUp className="w-4 h-4" strokeWidth={2.2} />
              </button>
            )}
          </div>
        </div>

        <div className="w-[100px] hidden xl:block" />
      </div>
    </div>
  );
}
