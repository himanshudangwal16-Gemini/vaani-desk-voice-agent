import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Loader2,
  Play,
  Send,
  Shield,
  ShieldAlert,
  Square,
  Volume2,
  Zap,
} from 'lucide-react';
import { DEMO_SCRIPT_TURNS, DemoTurnSpec } from '../data/seed';
import { TranscriptEntry, TranscriptionRecord } from '../types';

interface TranscriptPanelProps {
  transcript: TranscriptEntry[];
  interimSpeech: string;
  liveStepStatus: string | null;
  isProcessing: boolean;
  isSpeaking: boolean;
  micActive: boolean;
  demoRunning: boolean;
  isRecordingClip: boolean;
  recordingSeconds: number;
  isTranscribing: boolean;
  lastTranscription: TranscriptionRecord | null;
  autoSendTranscription: boolean;
  onToggleAutoSendTranscription: () => void;
  onToggleTranscribeRecording: () => void;
  draftOverride?: string;
  onConsumeDraftOverride?: () => void;
  onSendUtterance: (text: string, opts?: { bargeIn?: boolean; label?: string }) => void;
  onRunDemoTurn: (turn: DemoTurnSpec) => void;
  onRunFullDemo: () => void;
  onInterruptSpeech: () => void;
  onReplayAudio: (text: string, lang: string) => void;
}

export const TranscriptPanel: React.FC<TranscriptPanelProps> = ({
  transcript,
  interimSpeech,
  liveStepStatus,
  isProcessing,
  isSpeaking,
  micActive,
  demoRunning,
  isRecordingClip,
  recordingSeconds,
  isTranscribing,
  lastTranscription,
  autoSendTranscription,
  onToggleAutoSendTranscription,
  onToggleTranscribeRecording,
  draftOverride,
  onConsumeDraftOverride,
  onSendUtterance,
  onRunDemoTurn,
  onRunFullDemo,
  onInterruptSpeech,
  onReplayAudio,
}) => {
  const [inputText, setInputText] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (draftOverride) {
      setInputText(draftOverride);
      onConsumeDraftOverride?.();
    }
  }, [draftOverride, onConsumeDraftOverride]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, interimSpeech, liveStepStatus]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    const bargeIn = isSpeaking;
    if (bargeIn) {
      onInterruptSpeech();
    }
    setInputText('');
    onSendUtterance(trimmed, { bargeIn });
  };

  return (
    <section className="flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden h-[calc(100vh-204px)] min-h-[540px]">
      {/* Section Header */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Live Transcript</h2>
          <p className="text-xs text-slate-500">
            Code-switched speech with real-time English gloss &amp; latency
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isSpeaking && (
            <button
              type="button"
              onClick={onInterruptSpeech}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded border border-red-300 bg-red-50 text-red-800 hover:bg-red-100 whitespace-nowrap transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
              Barge-In Stop
            </button>
          )}
          <button
            type="button"
            onClick={onRunFullDemo}
            disabled={demoRunning || isProcessing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap transition-colors"
          >
            <Play className="w-3 h-3" />
            {demoRunning ? 'Running Demo...' : 'Run Full Demo'}
          </button>
        </div>
      </div>

      {/* Interactive Demo & Guardrail Triggers */}
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-medium text-slate-600">
            Guided Demo &amp; Policy Stress Tests
          </span>
          <span className="text-[11px] font-mono text-slate-500">
            Click any scenario or speak live
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {DEMO_SCRIPT_TURNS.map((turn) => (
            <button
              key={turn.id}
              type="button"
              onClick={() => onRunDemoTurn(turn)}
              disabled={demoRunning || (isProcessing && !turn.triggerBargeIn)}
              title={turn.note}
              className="text-left px-2.5 py-1.5 rounded border border-slate-200 bg-white hover:border-blue-500 hover:bg-blue-50/40 disabled:opacity-50 transition-colors"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-semibold text-slate-800 truncate">
                  {turn.title}
                </span>
                {turn.triggerBargeIn && (
                  <Zap className="w-3 h-3 text-amber-600 shrink-0" />
                )}
                {turn.id === 6 && (
                  <Shield className="w-3 h-3 text-blue-700 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                {turn.utterance}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Transcript Stream */}
      <div className="flex-1 overflow-y-auto console-scroll px-4 py-4 space-y-3.5">
        {transcript.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-8">
            <p className="text-sm font-semibold text-slate-800">
              BharatTel Kiosk &amp; Call Console Ready
            </p>
            <p className="text-xs text-slate-500 mt-1.5 max-w-md leading-relaxed">
              Click <strong>Run Full Demo</strong> to walk through Turn 1 (Hinglish +
              Noise), Turn 2 (live Barge-In), Turn 3A/3B (Tanglish TXN-7741 verification
              &amp; staff approval queue), and Turn 4 (angry manager hand-off)—or click{' '}
              <strong>Start Mic</strong> to speak directly.
            </p>
          </div>
        ) : (
          transcript.map((entry) => {
            const isCustomer = entry.role === 'customer';
            const isSystem = entry.role === 'system';
            const isStaff = entry.role === 'staff';

            if (isSystem) {
              return (
                <div
                  key={entry.id}
                  className="py-2 px-3 bg-amber-50/80 border border-amber-200 rounded-md text-xs text-amber-900 flex items-center justify-between gap-3"
                >
                  <span className="font-medium">{entry.original_text}</span>
                  <span className="font-mono text-[11px] text-amber-700 tabular-nums shrink-0">
                    {entry.timestamp}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={entry.id}
                className={`pb-3.5 border-b border-slate-100 last:border-b-0 ${
                  isCustomer ? '' : 'bg-slate-50/80 -mx-4 px-4 py-3'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-semibold ${
                        isCustomer
                          ? 'text-slate-900'
                          : isStaff
                          ? 'text-emerald-800'
                          : 'text-blue-800'
                      }`}
                    >
                      {isCustomer
                        ? 'Customer'
                        : isStaff
                        ? 'Frontline Staff'
                        : 'VaaniDesk Agent'}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-500">{entry.language_tag}</span>
                    {entry.transcribed_via && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[10px] text-blue-700">
                          {entry.transcribed_via}
                        </span>
                      </>
                    )}
                    {entry.moderation_tag && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                          <ShieldAlert className="w-3 h-3" />
                          {entry.moderation_tag}
                        </span>
                      </>
                    )}
                    {entry.barge_in && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-semibold text-amber-700">
                          Barge-in interrupt
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                    {entry.ttfr_ms !== undefined && (
                      <span>TTFR {entry.ttfr_ms}ms</span>
                    )}
                    {entry.total_ms !== undefined && (
                      <>
                        <span className="text-slate-300">/</span>
                        <span>Total {entry.total_ms}ms</span>
                      </>
                    )}
                    {!isCustomer && (
                      <button
                        type="button"
                        onClick={() =>
                          onReplayAudio(entry.original_text, entry.language_tag)
                        }
                        title="Replay spoken response"
                        className="p-1 text-slate-400 hover:text-blue-700 transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span>{entry.timestamp}</span>
                  </div>
                </div>

                <p className="text-sm text-slate-900 leading-relaxed">
                  {entry.original_text}
                </p>

                {entry.english_gloss &&
                  entry.english_gloss.trim().toLowerCase() !==
                    entry.original_text.trim().toLowerCase() && (
                    <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                      <span className="font-medium text-slate-600">English gloss: </span>
                      {entry.english_gloss}
                    </p>
                  )}

                {entry.kb_citations && entry.kb_citations.length > 0 && (
                  <div className="mt-1.5 text-xs font-mono text-blue-800">
                    Grounded: {entry.kb_citations.join(' · ')}
                  </div>
                )}
              </div>
            );
          })
        )}

        {(interimSpeech || (micActive && !isProcessing)) && (
          <div className="py-2 px-3 border border-blue-200 bg-blue-50/50 rounded-md text-xs text-blue-900">
            <span className="font-semibold">
              {interimSpeech
                ? 'Live voice capture: '
                : 'Microphone listening — speak naturally (barge-in armed)'}
            </span>
            {interimSpeech && <span className="italic">{interimSpeech}</span>}
          </div>
        )}

        {isProcessing && (
          <div className="py-2.5 px-3 border border-blue-200 bg-slate-50 rounded-md text-xs text-slate-700 font-mono flex items-center justify-between gap-3">
            <span>{liveStepStatus || 'Processing turn & executing ledger tools...'}</span>
            <span className="text-[11px] text-blue-700">Live SSE stream</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Gemini 3.5 Transcribe Status / Last Clip Banner */}
      {(isRecordingClip || isTranscribing || lastTranscription) && (
        <div className="px-3 py-2 border-t border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {isRecordingClip ? (
            <div className="flex items-center gap-2 text-red-700 font-medium">
              <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
              <span>
                Recording microphone audio ({recordingSeconds.toFixed(1)}s) — click Stop to transcribe with{' '}
                <strong className="font-mono">gemini-3.5-transcribe</strong>
              </span>
            </div>
          ) : isTranscribing ? (
            <div className="flex items-center gap-2 text-blue-800 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                Transcribing recorded audio via <strong className="font-mono">gemini-3.5-transcribe</strong>...
              </span>
            </div>
          ) : lastTranscription ? (
            <div className="flex items-center gap-2 text-slate-700 min-w-0 flex-1">
              <AudioLines className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              <span className="font-mono text-[10px] text-blue-800 shrink-0">
                {lastTranscription.model} ({lastTranscription.latency_ms}ms)
              </span>
              <span className="text-slate-500 truncate">
                “{lastTranscription.text}”
              </span>
            </div>
          ) : null}

          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={autoSendTranscription}
              onChange={onToggleAutoSendTranscription}
              className="accent-blue-700"
            />
            Auto-send
          </label>
        </div>
      )}

      {/* Voice / Audio Transcription / Text Utterance Input */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <button
          type="button"
          onClick={onToggleTranscribeRecording}
          disabled={isTranscribing || demoRunning}
          title="Record microphone audio and transcribe using gemini-3.5-transcribe"
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border whitespace-nowrap transition-colors ${
            isRecordingClip
              ? 'bg-red-700 border-red-700 text-white hover:bg-red-800'
              : isTranscribing
              ? 'bg-blue-50 border-blue-200 text-blue-800'
              : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
          }`}
        >
          {isTranscribing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isRecordingClip ? (
            <Square className="w-3 h-3 fill-current" />
          ) : (
            <AudioLines className="w-3.5 h-3.5 text-blue-700" />
          )}
          {isRecordingClip
            ? `Stop (${recordingSeconds.toFixed(0)}s)`
            : isTranscribing
            ? 'Transcribing...'
            : 'Transcribe Mic'}
        </button>

        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Transcribe audio or type in Hindi, Tamil, Hinglish, Tanglish, or English..."
          className="flex-1 text-sm bg-slate-50 border border-slate-300 rounded-md px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-700 focus:ring-1 focus:ring-blue-700"
        />
        <button
          type="submit"
          disabled={!inputText.trim() || (isProcessing && !isSpeaking)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
          {isSpeaking ? 'Interrupt & Send' : 'Send'}
        </button>
      </form>
    </section>
  );
};
