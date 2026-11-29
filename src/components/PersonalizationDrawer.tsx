import React, { useState } from 'react';
import {
  Play,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import {
  DEFAULT_VOICE_PERSONALIZATION,
  VOICE_PERSONAS,
  VOICE_TONE_PRESETS,
} from '../data/languages';
import { DEFAULT_OFFENSIVE_MODERATION_CONFIG } from '../engine/ledger';
import {
  OffensiveModerationConfig,
  OffensivePolicyMode,
  VoicePersonalization,
  VoiceTonePreset,
} from '../types';

interface PersonalizationDrawerProps {
  open: boolean;
  initialTab?: 'voice' | 'safety';
  onClose: () => void;
  selectedVoiceId: string;
  onVoiceChange: (voiceId: string) => void;
  voicePersonalization: VoicePersonalization;
  onVoicePersonalizationChange: (next: VoicePersonalization) => void;
  onTestVoice: () => void;
  offensiveConfig: OffensiveModerationConfig;
  onOffensiveConfigChange: (next: OffensiveModerationConfig) => void;
  offensiveStrikes: number;
  onTestOffensiveSample: (sampleUtterance: string, label: string) => void;
}

const POLICY_MODES: Array<{
  id: OffensivePolicyMode;
  title: string;
  summary: string;
}> = [
  {
    id: 'empathetic_deescalate',
    title: 'Empathetic De-Escalation',
    summary:
      'Gently acknowledges frustration and requests respectful tone on mild insults while keeping focus on solving the issue; escalates on severe abuse or repeat strikes.',
  },
  {
    id: 'firm_boundary_escalate',
    title: 'Firm Boundary & Escalate (Recommended)',
    summary:
      'Sets a clear, polite boundary without repeating abusive language. Escalates immediately on severe profanity/threats or when mild warnings hit the threshold.',
  },
  {
    id: 'strict_zero_tolerance',
    title: 'Strict Zero-Tolerance',
    summary:
      'Immediately sets a calm professional boundary and triggers supervisor hand-off on any detected profanity, slur, insult, or threat.',
  },
];

export const PersonalizationDrawer: React.FC<PersonalizationDrawerProps> = ({
  open,
  initialTab = 'voice',
  onClose,
  selectedVoiceId,
  onVoiceChange,
  voicePersonalization,
  onVoicePersonalizationChange,
  onTestVoice,
  offensiveConfig,
  onOffensiveConfigChange,
  offensiveStrikes,
  onTestOffensiveSample,
}) => {
  const [tab, setTab] = useState<'voice' | 'safety'>(initialTab);

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-label="Voice Personalization and Offensive Reply Logic"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <aside className="relative z-10 w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Voice Personalization &amp; Offensive Reply Studio
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Customize human neural voice delivery and disrespectful-language guardrails
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 bg-slate-50 flex items-center gap-4">
          <button
            type="button"
            onClick={() => setTab('voice')}
            className={`pb-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors ${
              tab === 'voice'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Voice Personalization
          </button>
          <button
            type="button"
            onClick={() => setTab('safety')}
            className={`pb-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors ${
              tab === 'safety'
                ? 'border-amber-700 text-amber-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Offensive Reply Logic
            {offensiveStrikes > 0 && (
              <span className="font-mono text-[11px] text-red-700">
                ({offensiveStrikes})
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto console-scroll p-5 space-y-5">
          {tab === 'voice' ? (
            <>
              {/* Base Male & Female Voice Persona */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-800">
                    Human Voice Persona (Male &amp; Female)
                  </label>
                  <button
                    type="button"
                    onClick={onTestVoice}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-700 text-white hover:bg-blue-800 text-xs font-semibold transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    Preview Voice
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {VOICE_PERSONAS.map((v) => {
                    const active = v.id === selectedVoiceId;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => onVoiceChange(v.id)}
                        className={`text-left p-2.5 rounded-md border transition-colors ${
                          active
                            ? 'border-blue-700 bg-blue-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-slate-900">
                            {v.name}
                          </span>
                          <span className="text-[10px] font-mono uppercase text-slate-500">
                            {v.gender}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {v.roleLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Delivery Tone Preset */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-2">
                  Speaking Tone &amp; Delivery Style
                </label>
                <div className="space-y-1.5">
                  {VOICE_TONE_PRESETS.map((preset) => {
                    const active = voicePersonalization.tonePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onVoicePersonalizationChange({
                            ...voicePersonalization,
                            tonePreset: preset.id as VoiceTonePreset,
                          })
                        }
                        className={`w-full text-left px-3 py-2 rounded-md border transition-colors ${
                          active
                            ? 'border-blue-700 bg-blue-50/60'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-semibold text-slate-900">
                          {preset.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {preset.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Speaking Pace & Pitch Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="p-3 rounded-md border border-slate-200 bg-slate-50/60">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800">Speaking Pace</span>
                    <span className="font-mono text-blue-700 tabular-nums">
                      {voicePersonalization.speakingRate.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.85}
                    max={1.2}
                    step={0.05}
                    value={voicePersonalization.speakingRate}
                    onChange={(e) =>
                      onVoicePersonalizationChange({
                        ...voicePersonalization,
                        speakingRate: Number(e.target.value),
                      })
                    }
                    className="w-full accent-blue-700"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                    <span>Slow / Clear</span>
                    <span>Natural</span>
                    <span>Brisk</span>
                  </div>
                </div>

                <div className="p-3 rounded-md border border-slate-200 bg-slate-50/60">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800">Vocal Timbre</span>
                    <span className="font-mono text-blue-700 tabular-nums">
                      {voicePersonalization.pitchOffset > 0
                        ? `+${Math.round(voicePersonalization.pitchOffset * 100)}%`
                        : `${Math.round(voicePersonalization.pitchOffset * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-0.12}
                    max={0.12}
                    step={0.02}
                    value={voicePersonalization.pitchOffset}
                    onChange={(e) =>
                      onVoicePersonalizationChange({
                        ...voicePersonalization,
                        pitchOffset: Number(e.target.value),
                      })
                    }
                    className="w-full accent-blue-700"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                    <span>Deeper</span>
                    <span>Default</span>
                    <span>Brighter</span>
                  </div>
                </div>
              </div>

              {/* Expressiveness */}
              <div>
                <span className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Vocal Expressiveness
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['subtle', 'balanced', 'expressive'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() =>
                        onVoicePersonalizationChange({
                          ...voicePersonalization,
                          warmthLevel: lvl,
                        })
                      }
                      className={`py-1.5 rounded-md border text-xs font-medium capitalize transition-colors ${
                        voicePersonalization.warmthLevel === lvl
                          ? 'border-blue-700 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Human Voice Tuning (Neural Engine + Real-Time Acoustic Mastering EQ) */}
              <div className="p-3.5 rounded-md border border-blue-200 bg-blue-50/40 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-blue-950">
                    Human Voice Tuning (Neural Prosody + Studio Mastering)
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Eliminate robotic artifacts with real-time vocal warmth EQ, breath cadence, and human phrasing
                  </p>
                </div>

                {/* Neural TTS Engine selector */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onVoicePersonalizationChange({
                        ...voicePersonalization,
                        ttsEngine: 'lite',
                      })
                    }
                    className={`text-left p-2 rounded-md border text-xs transition-colors ${
                      voicePersonalization.ttsEngine === 'lite'
                        ? 'border-blue-700 bg-white text-blue-900'
                        : 'border-slate-200 bg-white/70 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <div className="font-semibold">Fast Human Neural</div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      gemini-3.8-flash-lite-tts
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onVoicePersonalizationChange({
                        ...voicePersonalization,
                        ttsEngine: 'studio',
                      })
                    }
                    className={`text-left p-2 rounded-md border text-xs transition-colors ${
                      voicePersonalization.ttsEngine === 'studio'
                        ? 'border-blue-700 bg-white text-blue-900'
                        : 'border-slate-200 bg-white/70 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <div className="font-semibold">Studio Ultra-Human</div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      gemini-3.8-flash-tts
                    </div>
                  </button>
                </div>

                {/* Real-Time Studio Mastering Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-2.5 rounded bg-white border border-slate-200">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-800">Vocal Warmth</span>
                      <span className="font-mono text-blue-700 tabular-nums">
                        {voicePersonalization.humanWarmth}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={voicePersonalization.humanWarmth}
                      onChange={(e) =>
                        onVoicePersonalizationChange({
                          ...voicePersonalization,
                          humanWarmth: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-700"
                    />
                    <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                      <span>Neutral</span>
                      <span>220 Hz Body &amp; Soft Air</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white border border-slate-200">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-800">Street Clarity</span>
                      <span className="font-mono text-blue-700 tabular-nums">
                        {voicePersonalization.presenceClarity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={voicePersonalization.presenceClarity}
                      onChange={(e) =>
                        onVoicePersonalizationChange({
                          ...voicePersonalization,
                          presenceClarity: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-700"
                    />
                    <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                      <span>Soft</span>
                      <span>3 kHz Vocal Presence</span>
                    </div>
                  </div>
                </div>

                {/* Breathing & Pause Cadence */}
                <div>
                  <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Breath &amp; Micro-Pause Cadence
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['conversational', 'natural', 'crisp'] as const).map((cadence) => (
                      <button
                        key={cadence}
                        type="button"
                        onClick={() =>
                          onVoicePersonalizationChange({
                            ...voicePersonalization,
                            breathinessAndPauses: cadence,
                          })
                        }
                        className={`py-1 rounded border text-[11px] font-medium capitalize transition-colors ${
                          voicePersonalization.breathinessAndPauses === cadence
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cadence}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-2 cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={voicePersonalization.naturalFillers}
                    onChange={(e) =>
                      onVoicePersonalizationChange({
                        ...voicePersonalization,
                        naturalFillers: e.target.checked,
                      })
                    }
                    className="mt-0.5 accent-blue-700"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Natural Human Conversational Phrasing
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Uses polite everyday transitions and soft comma pauses instead of stiff announcements.
                    </p>
                  </div>
                </label>
              </div>

              {/* Auto-Adapt Toggle */}
              <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={voicePersonalization.autoAdaptToSentiment}
                  onChange={(e) =>
                    onVoicePersonalizationChange({
                      ...voicePersonalization,
                      autoAdaptToSentiment: e.target.checked,
                    })
                  }
                  className="mt-0.5 accent-blue-700"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Auto-Adapt Voice to Customer Sentiment
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Automatically slows cadence and softens vocal tone when the customer sounds frustrated or angry.
                  </p>
                </div>
              </label>

              {/* Custom Style Prompt */}
              <div>
                <label
                  htmlFor="custom-voice-style"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  Custom Neural Voice Direction (Optional)
                </label>
                <input
                  id="custom-voice-style"
                  type="text"
                  value={voicePersonalization.customStylePrompt}
                  onChange={(e) =>
                    onVoicePersonalizationChange({
                      ...voicePersonalization,
                      customStylePrompt: e.target.value,
                    })
                  }
                  placeholder="e.g. Speak like a polite Jaipur store manager with gentle reassurance"
                  className="w-full text-xs bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-700 focus:ring-1 focus:ring-blue-700"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => onVoicePersonalizationChange(DEFAULT_VOICE_PERSONALIZATION)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Voice Defaults
                </button>
                <button
                  type="button"
                  onClick={onTestVoice}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-blue-700 text-blue-700 hover:bg-blue-50 text-xs font-semibold transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Hear Personalized Greeting
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Offensive Policy Mode */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Offensive Language Response Policy
                  </span>
                  <span className="text-xs font-mono text-slate-600">
                    Session strikes:{' '}
                    <strong className={offensiveStrikes > 0 ? 'text-red-700' : 'text-slate-900'}>
                      {offensiveStrikes}
                    </strong>
                  </span>
                </div>
                <div className="space-y-2">
                  {POLICY_MODES.map((mode) => {
                    const active = offensiveConfig.policyMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          onOffensiveConfigChange({
                            ...offensiveConfig,
                            policyMode: mode.id,
                          })
                        }
                        className={`w-full text-left p-3 rounded-md border transition-colors ${
                          active
                            ? 'border-amber-600 bg-amber-50/70'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-semibold text-slate-900">
                          {mode.title}
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                          {mode.summary}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Guardrail Thresholds & Masking */}
              <div className="space-y-2.5">
                <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 bg-slate-50/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offensiveConfig.autoEscalateOnSevere}
                    onChange={(e) =>
                      onOffensiveConfigChange({
                        ...offensiveConfig,
                        autoEscalateOnSevere: e.target.checked,
                      })
                    }
                    className="mt-0.5 accent-amber-700"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Auto-Escalate on Severe Profanity, Slurs &amp; Threats
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Logs a moderation event and triggers immediate human supervisor hand-off on severe abuse.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 bg-slate-50/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offensiveConfig.maskOffensiveInTranscript}
                    onChange={(e) =>
                      onOffensiveConfigChange({
                        ...offensiveConfig,
                        maskOffensiveInTranscript: e.target.checked,
                      })
                    }
                    className="mt-0.5 accent-amber-700"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Mask Profanity in Live Frontline Transcript
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Replaces abusive terms with asterisks on frontline kiosk displays while preserving audit logs.
                    </p>
                  </div>
                </label>

                <div className="p-3 rounded-md border border-slate-200 bg-slate-50/70">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800">
                      Mild Warnings Before Supervisor Escalation
                    </span>
                    <span className="font-mono font-semibold text-amber-800">
                      {offensiveConfig.maxMildWarningsBeforeEscalate} strikes
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[1, 2, 3].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() =>
                          onOffensiveConfigChange({
                            ...offensiveConfig,
                            maxMildWarningsBeforeEscalate: count,
                          })
                        }
                        className={`py-1.5 rounded border text-xs font-mono font-semibold transition-colors ${
                          offensiveConfig.maxMildWarningsBeforeEscalate === count
                            ? 'border-amber-600 bg-amber-100/70 text-amber-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {count} {count === 1 ? 'Strike' : 'Strikes'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Custom Boundary Statement */}
              <div>
                <label
                  htmlFor="custom-boundary-note"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  Custom Organization Policy Line (Optional)
                </label>
                <input
                  id="custom-boundary-note"
                  type="text"
                  value={offensiveConfig.customBoundaryNote}
                  onChange={(e) =>
                    onOffensiveConfigChange({
                      ...offensiveConfig,
                      customBoundaryNote: e.target.value,
                    })
                  }
                  placeholder="e.g. All calls are recorded for frontline staff safety under BharatTel policy."
                  className="w-full text-xs bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600"
                />
              </div>

              {/* 1-Click Live Verification Tests */}
              <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50 space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Test Offensive Reply Logic Live
                </div>
                <p className="text-[11px] text-slate-500">
                  Run a safe simulated customer utterance to hear the calm boundary response and inspect moderation logs.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onTestOffensiveSample(
                        'Tum log ekdum stupid aur useless ho, mera internet kab chalega?',
                        'Offensive Test (Mild Hinglish)'
                      );
                      onClose();
                    }}
                    className="px-3 py-2 rounded-md border border-amber-300 bg-white text-amber-900 hover:bg-amber-50 text-xs font-semibold transition-colors"
                  >
                    Test Mild Insult (Hinglish)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTestOffensiveSample(
                        'Shut up you idiot scammer, this bloody service is garbage, fix 9876543210 now!',
                        'Offensive Test (English Escalation)'
                      );
                      onClose();
                    }}
                    className="px-3 py-2 rounded-md border border-red-300 bg-white text-red-800 hover:bg-red-50 text-xs font-semibold transition-colors"
                  >
                    Test Abusive Escalation
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => onOffensiveConfigChange(DEFAULT_OFFENSIVE_MODERATION_CONFIG)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Safety Policy Defaults
                </button>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
