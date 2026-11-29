import React, { useEffect, useMemo, useRef } from 'react';
import { PhoneCall, ShieldAlert, ShieldCheck, Square } from 'lucide-react';
import { AcousticEnvironment, FrontlineRole } from '../data/environments';
import { LANGUAGE_GROUPS, LANGUAGE_OPTIONS, VoicePersona } from '../data/languages';
import { AccountRecord } from '../types';

interface CallStageBarProps {
  activeAccount: AccountRecord | null;
  voicePersona: VoicePersona;
  environment: AcousticEnvironment;
  frontlineRole: FrontlineRole;
  callSeconds: number;
  micActive: boolean;
  isSpeaking: boolean;
  isProcessing: boolean;
  noiseEnabled: boolean;
  micLevel: number;
  escalated: boolean;
  selectedLanguageId: string;
  onLanguageChange: (langId: string) => void;
  onInterrupt: () => void;
  onEndCallAndSummarize: () => void;
  hasTranscript: boolean;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const CallStageBar: React.FC<CallStageBarProps> = ({
  activeAccount,
  voicePersona,
  environment,
  frontlineRole,
  callSeconds,
  micActive,
  isSpeaking,
  isProcessing,
  noiseEnabled,
  micLevel,
  escalated,
  selectedLanguageId,
  onLanguageChange,
  onInterrupt,
  onEndCallAndSummarize,
  hasTranscript,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ micActive, isSpeaking, isProcessing, noiseEnabled, micLevel, escalated });

  const groupedLanguages = useMemo(
    () =>
      LANGUAGE_GROUPS.map((group) => ({
        group,
        items: LANGUAGE_OPTIONS.filter((l) => l.group === group),
      })),
    []
  );

  useEffect(() => {
    stateRef.current = { micActive, isSpeaking, isProcessing, noiseEnabled, micLevel, escalated };
  }, [micActive, isSpeaking, isProcessing, noiseEnabled, micLevel, escalated]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const draw = () => {
      const { micActive: m, isSpeaking: sp, isProcessing: pr, noiseEnabled: nz, micLevel: lvl, escalated: esc } =
        stateRef.current;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Subtle center baseline
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      const bars = 42;
      const gap = w / bars;
      phase += sp ? 0.16 : m ? 0.12 : nz ? 0.08 : 0.04;

      for (let i = 0; i < bars; i++) {
        const normX = i / bars;
        const envelope = Math.sin(normX * Math.PI);

        // Background market noise floor (amber jitter)
        const noiseAmp = nz ? (3 + Math.abs(Math.sin(phase * 1.9 + i * 1.7)) * 5) * envelope : 1.2;

        // Primary voice energy
        let voiceAmp = 0;
        let color = '#64748B';
        if (esc) {
          voiceAmp = (4 + Math.abs(Math.sin(phase + i * 0.45)) * 7) * envelope;
          color = '#F87171';
        } else if (sp) {
          voiceAmp =
            (5 +
              Math.abs(Math.sin(phase * 1.4 + i * 0.52) * Math.cos(phase * 0.7 - i * 0.23)) *
                15) *
            envelope;
          color = '#60A5FA';
        } else if (m) {
          const dynamic = Math.max(0.2, Math.min(1, lvl * 3.5));
          voiceAmp = (4 + Math.abs(Math.sin(phase * 1.3 + i * 0.4)) * 16 * dynamic) * envelope;
          color = '#34D399';
        } else if (pr) {
          voiceAmp = (3 + Math.abs(Math.sin(phase * 2.0 + i * 0.35)) * 8) * envelope;
          color = '#93C5FD';
        } else if (nz) {
          color = '#FBBF24';
        }

        const totalAmp = Math.min(h / 2 - 2, Math.max(2, noiseAmp + voiceAmp));
        const x = i * gap + gap * 0.25;
        const barW = Math.max(2, gap * 0.46);

        ctx.fillStyle = color;
        ctx.fillRect(x, h / 2 - totalAmp, barW, totalAmp * 2);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const stageStatus = escalated
    ? { text: 'Supervisor Hand-Off Active', color: 'text-red-400' }
    : isSpeaking
    ? { text: 'Human Voice Active (Barge-In Ready)', color: 'text-blue-400' }
    : isProcessing
    ? { text: 'Resolving Intent & Ledger Actions', color: 'text-sky-300' }
    : micActive
    ? { text: 'Listening · Mid-Sentence Code-Switch Ready', color: 'text-emerald-400' }
    : { text: `Standby · ${frontlineRole.shortLabel} Ready`, color: 'text-slate-400' };

  const ambientDb = environment.isNoisy ? environment.ambientDb : micActive ? 46 : 36;

  return (
    <div className="bg-[#0F172A] text-slate-100 border-b border-slate-800">
      <div className="max-w-[1600px] mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Live Subscriber Identity & Real-Time Barring State */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2.5">
            <PhoneCall className="w-4 h-4 text-blue-400 shrink-0" />
            <div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono font-semibold text-white tabular-nums">
                  {activeAccount
                    ? `${activeAccount.mobile_number.slice(0, 5)}-${activeAccount.mobile_number.slice(5)}`
                    : '98765-43210'}
                </span>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-300 truncate">
                  {activeAccount ? `${activeAccount.customer_name} (${activeAccount.city})` : 'Frontline Desk'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                <span>{activeAccount?.plan_name ?? 'Infinity Postpaid 2499'}</span>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                {activeAccount?.barred ? (
                  <span className="inline-flex items-center gap-1 text-red-400 font-semibold">
                    <ShieldAlert className="w-3 h-3" />
                    BARRED ({activeAccount.bill_status} ₹{activeAccount.bill_amount?.toFixed(2)})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                    <ShieldCheck className="w-3 h-3" />
                    ACTIVE · {activeAccount?.bill_status ?? 'PAID'}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Center: Live Acoustic Waveform & Channel Status */}
        <div className="flex items-center gap-4">
          <canvas
            ref={canvasRef}
            width={220}
            height={36}
            aria-label="Live voice and ambient audio waveform"
            className="rounded bg-slate-950/60 border border-slate-800 shrink-0"
          />
          <div className="text-xs space-y-0.5 min-w-[215px]">
            <div className={`font-semibold ${stageStatus.color}`}>{stageStatus.text}</div>
            <div className="font-mono text-[11px] text-slate-400 tabular-nums">
              Call {formatClock(callSeconds)} · {environment.shortLabel} (~{ambientDb} dB)
            </div>
          </div>
        </div>

        {/* Right: Active Voice + All-Language Hint + Interrupt + End Call Summary */}
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-300">
            <span
              className="inline-block w-2 h-2 rounded-full"
              style={{ backgroundColor: voicePersona.accentHex }}
            />
            {voicePersona.name} ({voicePersona.gender === 'female' ? 'F' : 'M'})
          </span>

          <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span>Lang</span>
            <select
              value={selectedLanguageId}
              onChange={(e) => onLanguageChange(e.target.value)}
              aria-label="Speech recognition and reply language"
              className="bg-slate-800 border border-slate-700 text-slate-100 text-xs rounded px-2 py-1 max-w-[175px] focus:outline-none focus:border-blue-500"
            >
              {groupedLanguages.map(({ group, items }) => (
                <optgroup key={group} label={group}>
                  {items.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {isSpeaking && (
            <button
              type="button"
              onClick={onInterrupt}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded bg-red-600 text-white hover:bg-red-700 whitespace-nowrap transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
              Interrupt
            </button>
          )}

          <button
            type="button"
            onClick={onEndCallAndSummarize}
            disabled={!hasTranscript}
            className="px-3 py-1.5 text-xs font-semibold rounded border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap transition-colors"
          >
            End Call &amp; Summary
          </button>
        </div>
      </div>
    </div>
  );
};
