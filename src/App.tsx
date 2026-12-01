import { useCallback, useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { CallStageBar } from './components/CallStageBar';
import { ThreeKioskStage } from './components/ThreeKioskStage';
import { TranscriptPanel } from './components/TranscriptPanel';
import { UnderstandingPanel } from './components/UnderstandingPanel';
import { OperationsPanel } from './components/OperationsPanel';
import { ImpactTab } from './components/ImpactTab';
import { KnowledgeBaseView, LedgerView } from './components/LedgerAndKbViews';
import { PersonalizationDrawer } from './components/PersonalizationDrawer';
import {
  AcousticEnvironmentId,
  FrontlineRoleId,
  getAcousticEnvironment,
  getFrontlineRole,
} from './data/environments';
import {
  buildPersonalizedVoiceProfile,
  DEFAULT_VOICE_PERSONALIZATION,
  getLanguageOption,
  getVoicePersona,
} from './data/languages';
import {
  createInitialLedger,
  DEFAULT_IMPACT_ASSUMPTIONS,
  DEMO_SCRIPT_TURNS,
  DemoTurnSpec,
} from './data/seed';
import {
  DEFAULT_OFFENSIVE_MODERATION_CONFIG,
  reviewApprovalInLedger,
} from './engine/ledger';
import {
  pingCrmApi,
  syncApprovalViaCrmApi,
  syncToolViaCrmApi,
} from './engine/crmClient';
import {
  buildLocalPostCallSummary,
  runLocalPrototypeTurn,
} from './engine/localFallback';
import {
  ActionLogEntry,
  CrmApiStatus,
  FcrMetricsState,
  ImpactAssumptions,
  IntentType,
  LatencyRecord,
  LiveUnderstanding,
  MockLedgerState,
  NavTab,
  NoiseBenchmarkResult,
  OffensiveModerationConfig,
  PostCallSummary,
  SentimentType,
  TranscriptEntry,
  TranscriptionRecord,
  VoiceMode,
  VoicePersonalization,
} from './types';
import {
  AmbientProfile,
  AudioClipRecorder,
  float32ToBase64Pcm16,
  LivePcmPlayer,
  MarketNoiseEngine,
  NeuralSpeechPlayer,
  stopAllSpeechSynthesis,
} from './utils/audio';

function nowTimestamp(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function createInitialUnderstanding(): LiveUnderstanding {
  return {
    intent: 'general',
    sentiment: 'calm',
    sentiment_history: [],
    entities: {
      mobile_number: null,
      complaint_id: null,
      amount: null,
      date: null,
      transaction_id: null,
      location: null,
    },
    kb_citations: [],
    unresolved_turns: 0,
    offensive_strikes: 0,
    last_moderation: null,
    detected_language: 'Ready',
    assist: {
      suggested_next_steps: [
        'Greet the customer in their preferred language mix (Hindi, Tamil, Hinglish, Tanglish, or English).',
        'Repeat back mobile numbers and rupee amounts aloud before executing billing actions.',
        'Verify payment via TXN ID before queuing any service restoration for staff approval (KB-001).',
      ],
      suggested_script:
        'Namaste! BharatTel support mein aapka swagat hai. Kripya apna 10-digit mobile number aur samasya batayein.',
      suggested_script_gloss:
        'Hello! Welcome to BharatTel support. Please share your 10-digit mobile number and your issue.',
      active_checklist_ids: [],
    },
  };
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onspeechstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('studio3d');
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('speech_fallback');
  const [modelName, setModelName] = useState<string>('gemini-3.1-flash-lite');
  const [selectedLanguageId, setSelectedLanguageId] = useState<string>('auto');
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('ananya_female');
  const [frontlineRoleId, setFrontlineRoleId] = useState<FrontlineRoleId>('site_operator');
  const [environmentId, setEnvironmentId] = useState<AcousticEnvironmentId>('quiet');
  const [agentAssist, setAgentAssist] = useState<boolean>(true);
  const [micActive, setMicActive] = useState<boolean>(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [liveConnected, setLiveConnected] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [liveStepStatus, setLiveStepStatus] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [demoRunning, setDemoRunning] = useState<boolean>(false);
  const [interimSpeech, setInterimSpeech] = useState<string>('');
  const [callSeconds, setCallSeconds] = useState<number>(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [ledger, setLedger] = useState<MockLedgerState>(() => createInitialLedger());
  const [crmStatus, setCrmStatus] = useState<CrmApiStatus>({
    connected: false,
    mode: 'serverless_rest',
    endpoint: '/api/crm',
    last_latency_ms: null,
    last_checked_at: null,
    total_api_calls: 0,
  });
  const [fcrMetrics, setFcrMetrics] = useState<FcrMetricsState>(() => {
    try {
      const saved = localStorage.getItem('vaanidesk_fcr_metrics_v1');
      if (saved) return JSON.parse(saved) as FcrMetricsState;
    } catch {
      // ignore storage errors
    }
    return {
      totalContacts: 0,
      firstContactResolved: 0,
      pendingStaffApproval: 0,
      escalatedToHuman: 0,
      repeatContacts: 0,
      recentSessions: [],
    };
  });
  const [noiseBenchmark, setNoiseBenchmark] = useState<NoiseBenchmarkResult | null>(null);
  const [benchmarkRunning, setBenchmarkRunning] = useState<boolean>(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [understanding, setUnderstanding] = useState<LiveUnderstanding>(() =>
    createInitialUnderstanding()
  );
  const [actionLogs, setActionLogs] = useState<ActionLogEntry[]>([]);
  const [latencies, setLatencies] = useState<LatencyRecord[]>([]);
  const [assumptions, setAssumptions] = useState<ImpactAssumptions>(
    DEFAULT_IMPACT_ASSUMPTIONS
  );
  const [csatRatings, setCsatRatings] = useState<number[]>([5, 4, 5]);
  const [postCallSummary, setPostCallSummary] = useState<PostCallSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState<boolean>(false);

  useEffect(() => {
    pingCrmApi().then((status) => setCrmStatus(status));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vaanidesk_fcr_metrics_v1', JSON.stringify(fcrMetrics));
    } catch {
      // ignore storage errors
    }
  }, [fcrMetrics]);

  const handlePingCrm = useCallback(async () => {
    const status = await pingCrmApi();
    setCrmStatus((prev) => ({
      ...status,
      total_api_calls: prev.total_api_calls + 1,
    }));
  }, []);

  // Voice Personalization & Offensive Reply Logic state
  const [voicePersonalization, setVoicePersonalization] = useState<VoicePersonalization>(
    DEFAULT_VOICE_PERSONALIZATION
  );
  const [offensiveConfig, setOffensiveConfig] = useState<OffensiveModerationConfig>(
    DEFAULT_OFFENSIVE_MODERATION_CONFIG
  );
  const [personalizationOpen, setPersonalizationOpen] = useState<boolean>(false);
  const [personalizationTab, setPersonalizationTab] = useState<'voice' | 'safety'>('voice');

  // Gemini 3.5 Transcribe Microphone Recorder state
  const [isRecordingClip, setIsRecordingClip] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [lastTranscription, setLastTranscription] = useState<TranscriptionRecord | null>(null);
  const [autoSendTranscription, setAutoSendTranscription] = useState<boolean>(true);
  const [transcribedDraft, setTranscribedDraft] = useState<string>('');

  const selectedLanguage = getLanguageOption(selectedLanguageId);
  const selectedVoice = getVoicePersona(selectedVoiceId);
  const frontlineRole = getFrontlineRole(frontlineRoleId);
  const environment = getAcousticEnvironment(environmentId);
  const noiseEnabled = environment.isNoisy;

  const ledgerRef = useRef(ledger);
  const understandingRef = useRef(understanding);
  const historyRef = useRef<Array<{ role: 'user' | 'model'; text: string }>>([]);
  const turnCountRef = useRef<number>(0);
  const isSpeakingRef = useRef<boolean>(false);
  const noiseEnabledRef = useRef<boolean>(noiseEnabled);
  const modelNameRef = useRef<string>(modelName);
  const micActiveRef = useRef<boolean>(micActive);
  const selectedLanguageRef = useRef(selectedLanguage);
  const selectedVoiceRef = useRef(selectedVoice);
  const frontlineRoleRef = useRef(frontlineRole);
  const environmentRef = useRef(environment);
  const voicePersonalizationRef = useRef(voicePersonalization);
  const offensiveConfigRef = useRef(offensiveConfig);
  const autoSendTranscriptionRef = useRef(autoSendTranscription);

  const noiseEngineRef = useRef<MarketNoiseEngine | null>(null);
  const neuralSpeechRef = useRef<NeuralSpeechPlayer | null>(null);
  const clipRecorderRef = useRef<AudioClipRecorder | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const liveWsRef = useRef<WebSocket | null>(null);
  const livePlayerRef = useRef<LivePcmPlayer | null>(null);
  const liveInputCtxRef = useRef<AudioContext | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const meterStreamRef = useRef<MediaStream | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);

  useEffect(() => {
    ledgerRef.current = ledger;
  }, [ledger]);

  useEffect(() => {
    understandingRef.current = understanding;
  }, [understanding]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    noiseEnabledRef.current = noiseEnabled;
  }, [noiseEnabled]);

  useEffect(() => {
    modelNameRef.current = modelName;
  }, [modelName]);

  useEffect(() => {
    micActiveRef.current = micActive;
  }, [micActive]);

  useEffect(() => {
    selectedLanguageRef.current = selectedLanguage;
    if (recognitionRef.current) {
      recognitionRef.current.lang = selectedLanguage.sttLocale;
    }
  }, [selectedLanguage]);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
  }, [selectedVoice]);

  useEffect(() => {
    frontlineRoleRef.current = frontlineRole;
  }, [frontlineRole]);

  useEffect(() => {
    environmentRef.current = environment;
  }, [environment]);

  useEffect(() => {
    voicePersonalizationRef.current = voicePersonalization;
    neuralSpeechRef.current?.setVocalTuning(
      voicePersonalization.humanWarmth,
      voicePersonalization.presenceClarity
    );
    livePlayerRef.current?.setVocalTuning(
      voicePersonalization.humanWarmth,
      voicePersonalization.presenceClarity
    );
  }, [voicePersonalization]);

  useEffect(() => {
    offensiveConfigRef.current = offensiveConfig;
  }, [offensiveConfig]);

  useEffect(() => {
    autoSendTranscriptionRef.current = autoSendTranscription;
  }, [autoSendTranscription]);

  // Call duration clock runs whenever a call has started or mic is active
  useEffect(() => {
    if (!micActive && transcript.length === 0) return;
    const timer = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [micActive, transcript.length]);

  const stopMicMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    meterCtxRef.current?.close().catch(() => {});
    meterCtxRef.current = null;
    meterStreamRef.current?.getTracks().forEach((t) => t.stop());
    meterStreamRef.current = null;
    setMicLevel(0);
  }, []);

  const startMicMeter = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      meterStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      meterCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!meterCtxRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128;
          sum += norm * norm;
        }
        const rms = Math.sqrt(sum / data.length);
        setMicLevel(rms);
        meterRafRef.current = requestAnimationFrame(tick);
      };
      meterRafRef.current = requestAnimationFrame(tick);
    } catch {
      // Non-fatal if mic RMS meter cannot open
    }
  }, []);

  useEffect(() => {
    return () => {
      noiseEngineRef.current?.stop();
      neuralSpeechRef.current?.close();
      clipRecorderRef.current?.cancel();
      stopAllSpeechSynthesis();
      stopMicMeter();
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      liveWsRef.current?.close();
      livePlayerRef.current?.close();
      liveInputCtxRef.current?.close().catch(() => {});
      liveStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [stopMicMeter]);

  const handleVoiceModeChange = (mode: VoiceMode) => {
    if (micActive) {
      stopMic();
    }
    setVoiceMode(mode);
    setModelName(mode === 'live' ? 'gemini-3.8-live' : 'gemini-3.1-flash-lite');
    setErrorBanner(null);
  };

  const handleInterruptSpeech = useCallback(() => {
    neuralSpeechRef.current?.stop();
    stopAllSpeechSynthesis();
    livePlayerRef.current?.interrupt();
    if (isSpeakingRef.current) {
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setActionLogs((prev) => [
        {
          id: `BARGE-${Date.now()}`,
          timestamp: nowTimestamp(),
          tool_name: 'barge_in_interrupt',
          args: { audio_stopped: true },
          result: {
            message:
              'Customer speech detected mid-response — agent playback halted immediately.',
          },
          status: 'success',
          duration_ms: 1,
        },
        ...prev,
      ]);
    }
  }, []);

  const handleEnvironmentChange = useCallback((nextEnvId: AcousticEnvironmentId) => {
    const env = getAcousticEnvironment(nextEnvId);
    if (!noiseEngineRef.current) {
      noiseEngineRef.current = new MarketNoiseEngine();
    }
    if (env.isNoisy) {
      noiseEngineRef.current.start(0.22, nextEnvId as AmbientProfile);
    } else {
      noiseEngineRef.current.stop();
    }
    setEnvironmentId(nextEnvId);
    environmentRef.current = env;
    noiseEnabledRef.current = env.isNoisy;
  }, []);

  const handleFrontlineRoleChange = useCallback(
    (nextRoleId: FrontlineRoleId) => {
      const role = getFrontlineRole(nextRoleId);
      setFrontlineRoleId(nextRoleId);
      frontlineRoleRef.current = role;
      if (environmentRef.current.isNoisy) {
        handleEnvironmentChange(role.defaultEnv);
      }
    },
    [handleEnvironmentChange]
  );

  const ensureNeuralSpeech = useCallback(() => {
    if (!neuralSpeechRef.current) {
      neuralSpeechRef.current = new NeuralSpeechPlayer();
    }
    return neuralSpeechRef.current;
  }, []);

  const handleReplayAudio = useCallback(
    (
      text: string,
      lang: string,
      opts?: { sentiment?: SentimentType; isOffensiveTurn?: boolean }
    ) => {
      const activeVoice = selectedVoiceRef.current;
      const activeLang = selectedLanguageRef.current;
      const profile = buildPersonalizedVoiceProfile(
        activeVoice,
        voicePersonalizationRef.current,
        opts?.sentiment ?? understandingRef.current.sentiment,
        opts?.isOffensiveTurn
      );
      ensureNeuralSpeech().speak(
        text,
        lang,
        {
          onStart: () => {
            setIsSpeaking(true);
            isSpeakingRef.current = true;
          },
          onEnd: () => {
            setIsSpeaking(false);
            isSpeakingRef.current = false;
          },
        },
        {
          voiceName: activeVoice.geminiLiveVoice,
          style: profile.style,
          gender: activeVoice.gender,
          pitch: profile.pitch,
          rate: profile.rate,
          ttsEngine: profile.ttsEngine,
          humanWarmth: profile.humanWarmth,
          presenceClarity: profile.presenceClarity,
          ttsLocale: activeLang.code !== 'auto' ? activeLang.ttsLocale : undefined,
        }
      );
    },
    [ensureNeuralSpeech]
  );

  const handleTestVoice = useCallback(() => {
    const activeVoice = selectedVoiceRef.current;
    const activeLang = selectedLanguageRef.current;
    const profile = buildPersonalizedVoiceProfile(
      activeVoice,
      voicePersonalizationRef.current,
      'calm',
      false
    );
    ensureNeuralSpeech().speak(
      activeLang.sampleGreeting,
      activeLang.code !== 'auto' ? activeLang.label : 'Hinglish',
      {
        onStart: () => {
          setIsSpeaking(true);
          isSpeakingRef.current = true;
        },
        onEnd: () => {
          setIsSpeaking(false);
          isSpeakingRef.current = false;
        },
      },
      {
        voiceName: activeVoice.geminiLiveVoice,
        style: profile.style,
        gender: activeVoice.gender,
        pitch: profile.pitch,
        rate: profile.rate,
        ttsEngine: profile.ttsEngine,
        humanWarmth: profile.humanWarmth,
        presenceClarity: profile.presenceClarity,
        ttsLocale: activeLang.ttsLocale,
      }
    );
  }, [ensureNeuralSpeech]);

  // Real-time SSE turn streaming: live tool calls & ledger updates stream mid-turn!
  const sendTextTurn = useCallback(
    async (
      utterance: string,
      opts?: {
        bargeIn?: boolean;
        label?: string;
        speakReply?: boolean;
        transcribedVia?: string;
      }
    ) => {
      const wasSpeaking = isSpeakingRef.current;
      const isBargeIn = Boolean(opts?.bargeIn || wasSpeaking);
      if (isBargeIn) {
        handleInterruptSpeech();
      }

      const nextTurnNum = turnCountRef.current + 1;
      turnCountRef.current = nextTurnNum;
      const custEntryId = `CUST-${Date.now()}-${nextTurnNum}`;
      const ts = nowTimestamp();

      setErrorBanner(null);
      setIsProcessing(true);
      setLiveStepStatus('Streaming request to Gemini...');

      setTranscript((prev) => [
        ...prev,
        {
          id: custEntryId,
          turn_number: nextTurnNum,
          role: 'customer',
          original_text: utterance,
          english_gloss: '',
          language_tag: 'Detecting...',
          timestamp: ts,
          barge_in: isBargeIn,
          transcribed_via: opts?.transcribedVia,
        },
      ]);

      const clientStart = performance.now();
      const streamedToolIds = new Set<string>();
      const voiceProfile = buildPersonalizedVoiceProfile(
        selectedVoiceRef.current,
        voicePersonalizationRef.current,
        understandingRef.current.sentiment,
        false
      );

      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let finalData: any = null;

        try {
          const resp = await fetch('/api/agent/turn-stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              utterance,
              history: historyRef.current,
              ledger: ledgerRef.current,
              model:
                modelNameRef.current === 'gemini-3.8-live'
                  ? 'gemini-3.1-flash-lite'
                  : modelNameRef.current,
              noiseEnabled: environmentRef.current.isNoisy,
              frontlineRole: frontlineRoleRef.current.label,
              environmentLabel: environmentRef.current.label,
              offensiveConfig: offensiveConfigRef.current,
              offensiveStrikes: understandingRef.current.offensive_strikes,
              voiceStyleDirective: voiceProfile.style,
              naturalFillers: voiceProfile.naturalFillers,
              unresolvedTurns: understandingRef.current.unresolved_turns,
              bargeIn: isBargeIn,
              activeMobile:
                understandingRef.current.entities.mobile_number || '9876543210',
              preferredLanguage:
                selectedLanguageRef.current.code === 'auto'
                  ? 'auto'
                  : selectedLanguageRef.current.label,
            }),
          });

          if (!resp.ok || !resp.body) {
            throw new Error(`Stream request failed (${resp.status})`);
          }

          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const blocks = buffer.split('\n\n');
            buffer = blocks.pop() ?? '';

            for (const block of blocks) {
              const lines = block.split('\n');
              let eventType = 'message';
              let dataStr = '';
              for (const line of lines) {
                if (line.startsWith('event:')) {
                  eventType = line.slice(6).trim();
                } else if (line.startsWith('data:')) {
                  dataStr += line.slice(5).trim();
                }
              }
              if (!dataStr) continue;
              const parsedEv = JSON.parse(dataStr);

              if (eventType === 'status' && parsedEv.message) {
                setLiveStepStatus(parsedEv.message);
              } else if (eventType === 'ttfr') {
                setLiveStepStatus(`First response in ${parsedEv.ttfr_ms}ms (${parsedEv.model})`);
              } else if (eventType === 'tool') {
                if (parsedEv.ledger) {
                  setLedger(parsedEv.ledger);
                  ledgerRef.current = parsedEv.ledger;
                }
                if (parsedEv.logEntry) {
                  streamedToolIds.add(parsedEv.logEntry.id);
                  setLiveStepStatus(
                    `Executed ${parsedEv.logEntry.tool_name} (${parsedEv.logEntry.status})`
                  );
                  setActionLogs((prev) => [parsedEv.logEntry, ...prev]);
                }
              } else if (eventType === 'final') {
                finalData = parsedEv;
              } else if (eventType === 'error') {
                throw new Error(parsedEv.error || 'Agent turn failed');
              }
            }
          }
        } catch {
          setLiveStepStatus('Running local prototype ledger engine (no API key required)...');
          finalData = runLocalPrototypeTurn({
            utterance,
            ledger: ledgerRef.current,
            activeMobile:
              understandingRef.current.entities.mobile_number || '9876543210',
            preferredLanguage:
              selectedLanguageRef.current.code === 'auto'
                ? 'auto'
                : selectedLanguageRef.current.label,
            offensiveConfig: offensiveConfigRef.current,
            offensiveStrikes: understandingRef.current.offensive_strikes,
            unresolvedTurns: understandingRef.current.unresolved_turns,
          });
        }

        if (!finalData) {
          throw new Error('Incomplete response from agent stream.');
        }

        const totalClientMs = Math.round(performance.now() - clientStart);
        const ttfrMs = Math.min(finalData.latency?.ttfr_ms ?? totalClientMs, totalClientMs);

        historyRef.current = [
          ...historyRef.current,
          { role: 'user', text: utterance },
          { role: 'model', text: finalData.reply_original },
        ];

        if (finalData.ledger) {
          setLedger(finalData.ledger);
          ledgerRef.current = finalData.ledger;
        }
        if (Array.isArray(finalData.action_logs)) {
          const remaining = finalData.action_logs.filter(
            (l: ActionLogEntry) => !streamedToolIds.has(l.id)
          );
          if (remaining.length > 0) {
            setActionLogs((prev) => [...remaining.reverse(), ...prev]);
          }
        }

        const moderation = finalData.moderation || null;
        const isOffensiveTurn = Boolean(moderation?.isOffensive);
        const moderationTag = isOffensiveTurn
          ? `Offensive Guardrail · ${String(moderation.actionTaken || 'boundary').replace(/_/g, ' ')}`
          : undefined;

        setTranscript((prev) => {
          const updated = prev.map((entry) =>
            entry.id === custEntryId
              ? {
                  ...entry,
                  original_text:
                    isOffensiveTurn && moderation?.redactedText
                      ? moderation.redactedText
                      : entry.original_text,
                  english_gloss: finalData.customer_english_gloss || entry.original_text,
                  language_tag: finalData.detected_language || 'Hinglish',
                  moderation_tag: isOffensiveTurn
                    ? `${moderation.severity} abuse · strike #${moderation.strikeCount}`
                    : undefined,
                }
              : entry
          );
          return [
            ...updated,
            {
              id: `AGENT-${Date.now()}-${nextTurnNum}`,
              turn_number: nextTurnNum,
              role: 'agent',
              original_text: finalData.reply_original,
              english_gloss: finalData.reply_english_gloss,
              language_tag: finalData.detected_language || 'Hinglish',
              timestamp: nowTimestamp(),
              moderation_tag: moderationTag,
              kb_citations: finalData.kb_citations || [],
              ttfr_ms: ttfrMs,
              total_ms: totalClientMs,
            },
          ];
        });

        const prevEnt = understandingRef.current.entities;
        const newEnt = finalData.entities || {};
        const mergedEntities = {
          mobile_number: newEnt.mobile_number || prevEnt.mobile_number,
          complaint_id: newEnt.complaint_id || prevEnt.complaint_id,
          amount: newEnt.amount || prevEnt.amount,
          date: newEnt.date || prevEnt.date,
          transaction_id: newEnt.transaction_id || prevEnt.transaction_id,
          location: newEnt.location || prevEnt.location,
        };

        const mergedCitations = Array.from(
          new Set([
            ...understandingRef.current.kb_citations,
            ...(finalData.kb_citations || []),
          ])
        );

        const nextUnderstanding: LiveUnderstanding = {
          intent: (finalData.intent || 'general') as IntentType,
          sentiment: (finalData.sentiment || 'calm') as SentimentType,
          sentiment_history: [
            ...understandingRef.current.sentiment_history,
            (finalData.sentiment || 'calm') as SentimentType,
          ].slice(-6),
          entities: mergedEntities,
          kb_citations: mergedCitations,
          unresolved_turns: finalData.unresolved_turns ?? 0,
          offensive_strikes:
            typeof finalData.offensive_strikes === 'number'
              ? finalData.offensive_strikes
              : understandingRef.current.offensive_strikes,
          last_moderation: isOffensiveTurn
            ? moderation
            : understandingRef.current.last_moderation,
          detected_language: finalData.detected_language || 'Hinglish',
          assist: {
            suggested_next_steps:
              finalData.assist?.suggested_next_steps ||
              understandingRef.current.assist.suggested_next_steps,
            suggested_script:
              finalData.assist?.suggested_script || finalData.reply_original,
            suggested_script_gloss:
              finalData.assist?.suggested_script_gloss || finalData.reply_english_gloss,
            active_checklist_ids: understandingRef.current.assist.active_checklist_ids,
          },
        };
        setUnderstanding(nextUnderstanding);
        understandingRef.current = nextUnderstanding;

        setLatencies((prev) => [
          ...prev,
          {
            turn_number: nextTurnNum,
            label: opts?.label || `Turn ${nextTurnNum}`,
            mode: 'speech_fallback',
            ttfr_ms: ttfrMs,
            total_ms: totalClientMs,
            barge_in: isBargeIn,
            noisy: environmentRef.current.isNoisy,
            environment: environmentRef.current.id,
            timestamp: nowTimestamp(),
          },
        ]);

        setIsProcessing(false);
        setLiveStepStatus(null);

        if (opts?.speakReply !== false) {
          handleReplayAudio(
            finalData.reply_original,
            finalData.detected_language || 'Hinglish',
            {
              sentiment: (finalData.sentiment || 'calm') as SentimentType,
              isOffensiveTurn,
            }
          );
        }
      } catch (err) {
        setIsProcessing(false);
        setLiveStepStatus(null);
        const msg = err instanceof Error ? err.message : 'Failed to process turn';
        setErrorBanner(msg);
      }
    },
    [handleInterruptSpeech, handleReplayAudio]
  );

  // Microphone Audio Recording + Transcription using gemini-3.5-transcribe
  const handleToggleTranscribeRecording = useCallback(async () => {
    if (isRecordingClip) {
      setIsRecordingClip(false);
      setIsTranscribing(true);
      setErrorBanner(null);
      try {
        const clip = await clipRecorderRef.current?.stop();
        setMicLevel(0);
        if (!clip) {
          throw new Error('No recorded audio captured.');
        }

        const resp = await fetch('/api/audio/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: clip.base64,
            mimeType: clip.mimeType,
            languageHint:
              selectedLanguageRef.current.code === 'auto'
                ? 'auto'
                : selectedLanguageRef.current.label,
            environmentLabel: environmentRef.current.label,
          }),
        });

        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Audio transcription failed');
        }

        const text = String(data.text || '').trim();
        if (!text) {
          throw new Error('No speech detected in the recording. Please try speaking closer to the mic.');
        }

        setLastTranscription({
          text,
          model: data.model || 'gemini-3.5-transcribe',
          latency_ms: data.latency_ms ?? 0,
          duration_sec: clip.durationSec,
          timestamp: nowTimestamp(),
        });

        if (autoSendTranscriptionRef.current) {
          await sendTextTurn(text, {
            transcribedVia: 'gemini-3.5-transcribe',
            label: 'Transcribed Mic',
          });
        } else {
          setTranscribedDraft(text);
        }
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'Failed to transcribe microphone audio.'
        );
      } finally {
        setIsTranscribing(false);
        setRecordingSeconds(0);
      }
      return;
    }

    // Start new clip recording with instant barge-in
    handleInterruptSpeech();
    setErrorBanner(null);
    try {
      if (!clipRecorderRef.current) {
        clipRecorderRef.current = new AudioClipRecorder();
      }
      await clipRecorderRef.current.start({
        onLevel: (rms) => setMicLevel(rms),
        onDuration: (sec) => setRecordingSeconds(sec),
      });
      setIsRecordingClip(true);
    } catch (err) {
      setErrorBanner(
        `Microphone access error: ${
          err instanceof Error ? err.message : 'Permission denied'
        }.`
      );
    }
  }, [handleInterruptSpeech, isRecordingClip, sendTextTurn]);

  const startSpeechFallbackMic = useCallback(() => {
    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      setErrorBanner(
        'Browser Web Speech Recognition is not supported in this browser. Use Chrome/Edge or type directly below.'
      );
      return;
    }

    const rec = new SpeechRecCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = selectedLanguageRef.current.sttLocale;

    rec.onspeechstart = () => {
      if (isSpeakingRef.current) {
        handleInterruptSpeech();
      }
    };

    rec.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalChunk += res[0].transcript;
        } else {
          interim += res[0].transcript;
        }
      }
      if (interim && isSpeakingRef.current) {
        handleInterruptSpeech();
      }
      setInterimSpeech(interim);
      if (finalChunk.trim()) {
        setInterimSpeech('');
        sendTextTurn(finalChunk.trim());
      }
    };

    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') {
        return;
      }
      if (e.error === 'network' || e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        micActiveRef.current = false;
        setMicActive(false);
        setInterimSpeech('');
        stopMicMeter();
        recognitionRef.current = null;
        if (e.error === 'network') {
          setErrorBanner(
            'Speech recognition network error: browser Web Speech API cannot reach Google speech servers (common in embedded webviews, Brave, or VPNs). Open in desktop Chrome/Edge, or use Record Clip / Run 4-Turn Demo / text input.'
          );
          return;
        }
        setErrorBanner(
          'Microphone access was denied or blocked by this browser. Allow mic permission in browser settings, or use Run 4-Turn Demo / text input.'
        );
        return;
      }
      setErrorBanner(`Speech recognition error: ${e.error}`);
    };

    rec.onend = () => {
      if (micActiveRef.current && voiceMode === 'speech_fallback') {
        try {
          rec.start();
        } catch {
          // ignore restart race
        }
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      startMicMeter();
      setMicActive(true);
      micActiveRef.current = true;
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Could not start microphone recognition.'
      );
    }
  }, [handleInterruptSpeech, sendTextTurn, startMicMeter, stopMicMeter, voiceMode]);

  const startLiveAudioMic = useCallback(async () => {
    setErrorBanner(null);
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const targetLiveModel = modelNameRef.current.includes('live')
      ? modelNameRef.current
      : 'gemini-3.8-live';
    const liveVoiceProfile = buildPersonalizedVoiceProfile(
      selectedVoiceRef.current,
      voicePersonalizationRef.current,
      understandingRef.current.sentiment,
      false
    );
    const wsParams = new URLSearchParams({
      model: targetLiveModel,
      voice: selectedVoiceRef.current.geminiLiveVoice,
      lang:
        selectedLanguageRef.current.code === 'auto'
          ? 'auto'
          : selectedLanguageRef.current.label,
      role: frontlineRoleRef.current.label,
      env: environmentRef.current.label,
      voiceStyle: liveVoiceProfile.style,
      offensivePolicy: offensiveConfigRef.current.policyMode,
    });
    const wsUrl = `${protocol}//${window.location.host}/live?${wsParams.toString()}`;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      liveStreamRef.current = stream;

      const ws = new WebSocket(wsUrl);
      liveWsRef.current = ws;
      const player = new LivePcmPlayer();
      livePlayerRef.current = player;

      let currentInputBuf = '';
      let currentOutputBuf = '';
      let currentTurnTtfr = 0;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'sync_ledger', ledger: ledgerRef.current }));

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const inputCtx = new AudioCtx({ sampleRate: 16000 });
        liveInputCtxRef.current = inputCtx;

        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        source.connect(processor);
        processor.connect(inputCtx.destination);

        processor.onaudioprocess = (ev) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const samples = ev.inputBuffer.getChannelData(0);
          // Compute RMS for live waveform visualizer
          let sum = 0;
          for (let i = 0; i < samples.length; i += 8) {
            sum += samples[i] * samples[i];
          }
          setMicLevel(Math.sqrt(sum / (samples.length / 8)));
          const base64 = float32ToBase64Pcm16(samples);
          ws.send(JSON.stringify({ type: 'audio', data: base64 }));
        };

        setMicActive(true);
        micActiveRef.current = true;
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'connected') {
          setLiveConnected(true);
        } else if (msg.type === 'audio' && msg.data) {
          if (msg.ttfr_ms) {
            currentTurnTtfr = msg.ttfr_ms;
          }
          setIsSpeaking(true);
          isSpeakingRef.current = true;
          player.enqueueBase64Pcm24k(msg.data);
        } else if (msg.type === 'interrupted') {
          player.interrupt();
          setIsSpeaking(false);
          isSpeakingRef.current = false;
        } else if (msg.type === 'input_transcript' && msg.text) {
          currentInputBuf += msg.text;
          setInterimSpeech(currentInputBuf);
        } else if (msg.type === 'output_transcript' && msg.text) {
          currentOutputBuf += msg.text;
        } else if (msg.type === 'tool_executed') {
          if (msg.ledger) {
            setLedger(msg.ledger);
            ledgerRef.current = msg.ledger;
          }
          if (msg.logEntry) {
            setActionLogs((prev) => [msg.logEntry, ...prev]);
          }
        } else if (msg.type === 'turn_complete') {
          const turnNum = turnCountRef.current + 1;
          turnCountRef.current = turnNum;
          const totalMs = msg.total_ms || currentTurnTtfr || 420;
          const ttfrMs = currentTurnTtfr || Math.round(totalMs * 0.6);

          if (currentInputBuf.trim()) {
            const inputText = currentInputBuf.trim();
            setTranscript((prev) => [
              ...prev,
              {
                id: `LIVE-U-${Date.now()}`,
                turn_number: turnNum,
                role: 'customer',
                original_text: inputText,
                english_gloss: '',
                language_tag: 'Live Audio',
                timestamp: nowTimestamp(),
              },
            ]);
          }
          if (currentOutputBuf.trim()) {
            const outText = currentOutputBuf.trim();
            setTranscript((prev) => [
              ...prev,
              {
                id: `LIVE-A-${Date.now()}`,
                turn_number: turnNum,
                role: 'agent',
                original_text: outText,
                english_gloss: '',
                language_tag: 'Gemini Live',
                timestamp: nowTimestamp(),
                ttfr_ms: ttfrMs,
                total_ms: totalMs,
              },
            ]);
            setLatencies((prev) => [
              ...prev,
              {
                turn_number: turnNum,
                label: `Live T${turnNum}`,
                mode: 'live',
                ttfr_ms: ttfrMs,
                total_ms: totalMs,
                barge_in: false,
                timestamp: nowTimestamp(),
              },
            ]);
          }
          currentInputBuf = '';
          currentOutputBuf = '';
          currentTurnTtfr = 0;
          setInterimSpeech('');
          setIsSpeaking(false);
          isSpeakingRef.current = false;
        } else if (msg.type === 'live_error') {
          ws.close();
          setLiveConnected(false);
          setVoiceMode('speech_fallback');
          setModelName('gemini-3.1-flash-lite');
          setErrorBanner(
            `Gemini Live unavailable (${msg.message}). Automatically switched to Web Speech + Function Calling mode.`
          );
          startSpeechFallbackMic();
        }
      };

      ws.onclose = () => {
        setLiveConnected(false);
      };
    } catch (err) {
      setErrorBanner(
        `Microphone / Live Audio error: ${
          err instanceof Error ? err.message : 'Permission denied'
        }. You can still type or run the guided demo.`
      );
    }
  }, [startSpeechFallbackMic]);

  const stopMic = useCallback(() => {
    setMicActive(false);
    micActiveRef.current = false;
    setLiveConnected(false);
    setInterimSpeech('');
    stopMicMeter();
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    liveWsRef.current?.close();
    liveWsRef.current = null;
    liveInputCtxRef.current?.close().catch(() => {});
    liveInputCtxRef.current = null;
    liveStreamRef.current?.getTracks().forEach((t) => t.stop());
    liveStreamRef.current = null;
    livePlayerRef.current?.interrupt();
  }, [stopMicMeter]);

  const handleToggleMic = () => {
    if (micActive) {
      stopMic();
    } else if (voiceMode === 'live') {
      startLiveAudioMic();
    } else {
      startSpeechFallbackMic();
    }
  };

  const handleRunDemoTurn = async (turn: DemoTurnSpec) => {
    if (turn.enableNoise && !environmentRef.current.isNoisy) {
      handleEnvironmentChange('street');
    }
    await sendTextTurn(turn.utterance, {
      bargeIn: Boolean(turn.triggerBargeIn),
      label: turn.title,
    });
  };

  const handleRunFullDemo = async () => {
    setDemoRunning(true);
    setActiveTab('console');
    handleResetSession();
    await new Promise((r) => setTimeout(r, 150));

    // Turn 1: Hinglish + Busy Street / Market Noise
    handleEnvironmentChange('street');
    await sendTextTurn(DEMO_SCRIPT_TURNS[0].utterance, {
      label: DEMO_SCRIPT_TURNS[0].title,
    });

    // Turn 2: Real Barge-In interruption while Turn 1 TTS is speaking
    await new Promise((r) => setTimeout(r, 1100));
    await sendTextTurn(DEMO_SCRIPT_TURNS[1].utterance, {
      bargeIn: true,
      label: DEMO_SCRIPT_TURNS[1].title,
    });

    // Turn 3A: Tanglish paid claim -> asks for Transaction ID & date
    await new Promise((r) => setTimeout(r, 850));
    await sendTextTurn(DEMO_SCRIPT_TURNS[2].utterance, {
      label: DEMO_SCRIPT_TURNS[2].title,
    });

    // Turn 3B: Provide TXN-7741 -> verify_payment -> request_service_restoration (Staff Queue)
    await new Promise((r) => setTimeout(r, 850));
    await sendTextTurn(DEMO_SCRIPT_TURNS[3].utterance, {
      label: DEMO_SCRIPT_TURNS[3].title,
    });

    // Turn 4: Angry Tanglish manager escalation -> Human Hand-Off
    await new Promise((r) => setTimeout(r, 850));
    await sendTextTurn(DEMO_SCRIPT_TURNS[4].utterance, {
      label: DEMO_SCRIPT_TURNS[4].title,
    });

    setDemoRunning(false);
  };

  const handleApprove = async (approvalId: string) => {
    const synced = await syncApprovalViaCrmApi(ledgerRef.current, approvalId, 'APPROVED');
    const nextLedger = synced.ledger;
    const logEntry = synced.logEntry;
    setCrmStatus((prev) => ({
      ...prev,
      connected: synced.mode !== 'local_fallback',
      mode: synced.mode,
      last_latency_ms: synced.latencyMs,
      last_checked_at: nowTimestamp(),
      total_api_calls: prev.total_api_calls + 1,
    }));
    setLedger(nextLedger);
    ledgerRef.current = nextLedger;
    setActionLogs((prev) => [logEntry, ...prev]);
    setTranscript((prev) => [
      ...prev,
      {
        id: `SYS-${Date.now()}`,
        turn_number: turnCountRef.current,
        role: 'system',
        original_text: `Frontline Supervisor APPROVED ${approvalId} via CRM API (${synced.latencyMs}ms): Outgoing calls & mobile data unbarred for 9876543210 (KB-001).`,
        english_gloss: '',
        language_tag: 'Oversight',
        timestamp: nowTimestamp(),
      },
    ]);
  };

  const handleReject = async (approvalId: string) => {
    const synced = await syncApprovalViaCrmApi(ledgerRef.current, approvalId, 'REJECTED');
    const nextLedger = synced.ledger;
    const logEntry = synced.logEntry;
    setCrmStatus((prev) => ({
      ...prev,
      connected: synced.mode !== 'local_fallback',
      mode: synced.mode,
      last_latency_ms: synced.latencyMs,
      last_checked_at: nowTimestamp(),
      total_api_calls: prev.total_api_calls + 1,
    }));
    setLedger(nextLedger);
    ledgerRef.current = nextLedger;
    setActionLogs((prev) => [logEntry, ...prev]);
    setTranscript((prev) => [
      ...prev,
      {
        id: `SYS-${Date.now()}`,
        turn_number: turnCountRef.current,
        role: 'system',
        original_text: `Frontline Supervisor REJECTED ${approvalId} via CRM API (${synced.latencyMs}ms): Account remains barred pending billing audit.`,
        english_gloss: '',
        language_tag: 'Oversight',
        timestamp: nowTimestamp(),
      },
    ]);
  };

  const handleAcknowledgeEscalation = (escalationId: string) => {
    setLedger((prev) => ({
      ...prev,
      escalations: prev.escalations.map((e) =>
        e.escalation_id === escalationId ? { ...e, acknowledged: true } : e
      ),
    }));
    setTranscript((prev) => [
      ...prev,
      {
        id: `SYS-ESC-${Date.now()}`,
        turn_number: turnCountRef.current,
        role: 'system',
        original_text: `Supervisor joined call for ${escalationId}. AI voice agent muted; human supervisor now in control.`,
        english_gloss: '',
        language_tag: 'Hand-off',
        timestamp: nowTimestamp(),
      },
    ]);
    handleInterruptSpeech();
  };

  const handleUseStaffScript = (script: string, gloss: string) => {
    handleInterruptSpeech();
    setTranscript((prev) => [
      ...prev,
      {
        id: `STAFF-${Date.now()}`,
        turn_number: turnCountRef.current,
        role: 'staff',
        original_text: script,
        english_gloss: gloss,
        language_tag:
          understandingRef.current.detected_language || 'Frontline Script',
        timestamp: nowTimestamp(),
      },
    ]);
    handleReplayAudio(
      script,
      understandingRef.current.detected_language || 'Hinglish'
    );
  };

  const handleResetSession = () => {
    handleInterruptSpeech();
    handleEnvironmentChange('quiet');
    clipRecorderRef.current?.cancel();
    setIsRecordingClip(false);
    setRecordingSeconds(0);
    setLastTranscription(null);
    const freshLedger = createInitialLedger();
    setLedger(freshLedger);
    ledgerRef.current = freshLedger;
    setTranscript([]);
    const freshUnderstanding = createInitialUnderstanding();
    setUnderstanding(freshUnderstanding);
    understandingRef.current = freshUnderstanding;
    setActionLogs([]);
    setLatencies([]);
    setPostCallSummary(null);
    setErrorBanner(null);
    setCallSeconds(0);
    setLiveStepStatus(null);
    historyRef.current = [];
    turnCountRef.current = 0;
  };

  const handleGenerateSummary = useCallback(async () => {
    if (transcript.length === 0) return;
    setSummaryLoading(true);
    setErrorBanner(null);
    try {
      const resp = await fetch('/api/agent/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: transcript.map((t) => ({
            role: t.role,
            original_text: t.original_text,
            english_gloss: t.english_gloss,
          })),
          model:
            modelNameRef.current === 'gemini-3.8-live'
              ? 'gemini-3.1-flash-lite'
              : modelNameRef.current,
        }),
      });
      if (!resp.ok) {
        setPostCallSummary(buildLocalPostCallSummary(transcript, ledgerRef.current));
        return;
      }
      const data = await resp.json();
      setPostCallSummary(data);
    } catch {
      setPostCallSummary(buildLocalPostCallSummary(transcript, ledgerRef.current));
    } finally {
      setSummaryLoading(false);
    }
  }, [transcript]);

  const handleRunNoiseBenchmark = useCallback(async () => {
    setBenchmarkRunning(true);
    try {
      const benchLedger = createInitialLedger();
      const quietTtfrs: number[] = [];
      const noiseTtfrs: number[] = [];
      const noiseTotals: number[] = [];

      const quietQueries = [
        'Mera number 9876543210 hai, bill status check karo.',
        'Hello, internet complaint NW-88321 status kya hai?',
      ];
      for (const q of quietQueries) {
        const t0 = performance.now();
        const res = runLocalPrototypeTurn({
          utterance: q,
          ledger: benchLedger,
          activeMobile: '9876543210',
          preferredLanguage: 'Hinglish',
          offensiveConfig: offensiveConfigRef.current,
          offensiveStrikes: 0,
          unresolvedTurns: 0,
        });
        await syncToolViaCrmApi(benchLedger, 'lookup_account', { mobile_number: '9876543210' });
        quietTtfrs.push(Math.max(res.latency.ttfr_ms, Math.round(performance.now() - t0)));
      }

      handleEnvironmentChange('street');
      const noiseQueries = [
        'Hello, mera internet 3 din se kaam nahi kar raha hai!',
        'Naan already bill kattitten TXN-7741 amount 2990.72 date 05-Nov-2026.',
      ];
      for (const q of noiseQueries) {
        const t0 = performance.now();
        const res = runLocalPrototypeTurn({
          utterance: q,
          ledger: benchLedger,
          activeMobile: '9876543210',
          preferredLanguage: 'auto',
          offensiveConfig: offensiveConfigRef.current,
          offensiveStrikes: 0,
          unresolvedTurns: 0,
        });
        const apiOut = await syncToolViaCrmApi(benchLedger, 'verify_payment', {
          mobile_number: '9876543210',
          transaction_id: 'TXN-7741',
          amount: 2990.72,
          date: '05-Nov-2026',
        });
        setCrmStatus((prev) => ({
          ...prev,
          connected: apiOut.mode !== 'local_fallback',
          mode: apiOut.mode,
          last_latency_ms: apiOut.latencyMs,
          last_checked_at: nowTimestamp(),
          total_api_calls: prev.total_api_calls + 1,
        }));
        const total = Math.round(performance.now() - t0);
        noiseTtfrs.push(res.latency.ttfr_ms);
        noiseTotals.push(total);
      }
      handleEnvironmentChange('quiet');

      const avg = (arr: number[]) =>
        arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
      const sortedNoise = [...noiseTtfrs].sort((a, b) => a - b);
      const p95 = sortedNoise[Math.max(0, Math.ceil(sortedNoise.length * 0.95) - 1)] || 0;

      setNoiseBenchmark({
        ran_at: nowTimestamp(),
        quiet_avg_ttfr_ms: avg(quietTtfrs),
        noise_avg_ttfr_ms: avg(noiseTtfrs),
        noise_p95_ttfr_ms: p95,
        noise_avg_total_ms: avg(noiseTotals),
        sub_second_passed: p95 < 1000 && avg(noiseTotals) < 1000,
        turns_tested: quietQueries.length + noiseQueries.length,
      });
    } finally {
      setBenchmarkRunning(false);
    }
  }, [handleEnvironmentChange]);

  const handleEndCallAndSummarize = () => {
    stopMic();
    handleInterruptSpeech();
    handleEnvironmentChange('quiet');
    if (transcript.length > 0) {
      const activeMob = understandingRef.current.entities.mobile_number || '9876543210';
      const hasEsc = ledgerRef.current.escalations.length > 0;
      const hasPending = ledgerRef.current.approvals.some((a) => a.status === 'PENDING');
      const isRepeat = fcrMetrics.recentSessions.some((s) => s.mobile_number === activeMob);
      const outcome: FcrMetricsState['recentSessions'][number]['outcome'] = hasEsc
        ? 'escalated_human'
        : hasPending
          ? 'pending_staff_approval'
          : isRepeat
            ? 'repeat_contact'
            : 'resolved_first_contact';
      const avgTtfr =
        latencies.length > 0
          ? Math.round(latencies.reduce((s, r) => s + r.ttfr_ms, 0) / latencies.length)
          : 0;
      const hadNoise = latencies.some((l) => l.noisy);

      setFcrMetrics((prev) => ({
        totalContacts: prev.totalContacts + 1,
        firstContactResolved:
          prev.firstContactResolved + (outcome === 'resolved_first_contact' ? 1 : 0),
        pendingStaffApproval:
          prev.pendingStaffApproval + (outcome === 'pending_staff_approval' ? 1 : 0),
        escalatedToHuman: prev.escalatedToHuman + (outcome === 'escalated_human' ? 1 : 0),
        repeatContacts: prev.repeatContacts + (outcome === 'repeat_contact' ? 1 : 0),
        recentSessions: [
          {
            session_id: `CALL-${Date.now()}`,
            mobile_number: activeMob,
            outcome,
            turns: turnCountRef.current || transcript.length,
            noisy: hadNoise,
            avg_ttfr_ms: avgTtfr,
            timestamp: nowTimestamp(),
          },
          ...prev.recentSessions,
        ].slice(0, 20),
      }));
    }
    setActiveTab('impact');
    handleGenerateSummary();
  };

  const pendingApprovalsCount = ledger.approvals.filter(
    (a) => a.status === 'PENDING'
  ).length;

  const activeMobileKey =
    understanding.entities.mobile_number &&
    ledger.accounts[understanding.entities.mobile_number]
      ? understanding.entities.mobile_number
      : '9876543210';
  const activeAccount = ledger.accounts[activeMobileKey] || null;

  const lastAgentEntry = [...transcript].reverse().find((t) => t.role === 'agent') || null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        micActive={micActive}
        onToggleMic={handleToggleMic}
        voiceMode={voiceMode}
        onVoiceModeChange={handleVoiceModeChange}
        modelName={modelName}
        onModelNameChange={setModelName}
        selectedLanguageId={selectedLanguageId}
        onLanguageChange={setSelectedLanguageId}
        selectedVoiceId={selectedVoiceId}
        onVoiceChange={setSelectedVoiceId}
        onTestVoice={handleTestVoice}
        frontlineRoleId={frontlineRoleId}
        onFrontlineRoleChange={handleFrontlineRoleChange}
        environmentId={environmentId}
        onEnvironmentChange={handleEnvironmentChange}
        agentAssist={agentAssist}
        onToggleAgentAssist={() => setAgentAssist((v) => !v)}
        noiseEnabled={noiseEnabled}
        onResetSession={handleResetSession}
        onOpenPersonalization={(tab = 'voice') => {
          setPersonalizationTab(tab);
          setPersonalizationOpen(true);
        }}
        offensiveStrikes={understanding.offensive_strikes}
        liveConnected={liveConnected}
        pendingApprovalsCount={pendingApprovalsCount}
      />

      {activeTab === 'console' && (
        <CallStageBar
          activeAccount={activeAccount}
          voicePersona={selectedVoice}
          environment={environment}
          frontlineRole={frontlineRole}
          callSeconds={callSeconds}
          micActive={micActive || isRecordingClip}
          isSpeaking={isSpeaking}
          isProcessing={isProcessing || isTranscribing}
          noiseEnabled={noiseEnabled}
          micLevel={micLevel}
          escalated={ledger.escalations.length > 0}
          selectedLanguageId={selectedLanguageId}
          onLanguageChange={setSelectedLanguageId}
          onInterrupt={handleInterruptSpeech}
          onEndCallAndSummarize={handleEndCallAndSummarize}
          hasTranscript={transcript.length > 0}
        />
      )}

      {errorBanner && (
        <div className="max-w-[1600px] w-full mx-auto px-6 pt-3">
          <div className="px-4 py-2.5 bg-red-50 border border-red-200 rounded-md flex items-center justify-between gap-4 text-xs text-red-800">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'studio3d' && (
          <ThreeKioskStage
            activeAccount={activeAccount}
            voicePersona={selectedVoice}
            selectedLanguage={selectedLanguage}
            environment={environment}
            frontlineRole={frontlineRole}
            micActive={micActive || isRecordingClip}
            micLevel={micLevel}
            isSpeaking={isSpeaking}
            isProcessing={isProcessing || isTranscribing}
            noiseEnabled={noiseEnabled}
            escalated={ledger.escalations.length > 0}
            sentiment={understanding.sentiment}
            detectedLanguage={understanding.detected_language}
            lastAgentReply={lastAgentEntry?.original_text || ''}
            lastAgentGloss={lastAgentEntry?.english_gloss || ''}
            lastKbCitations={
              lastAgentEntry?.kb_citations && lastAgentEntry.kb_citations.length > 0
                ? lastAgentEntry.kb_citations
                : understanding.kb_citations
            }
            liveStepStatus={
              isTranscribing
                ? 'Transcribing microphone audio via gemini-3.5-transcribe...'
                : liveStepStatus
            }
            interimSpeech={
              isRecordingClip
                ? `Recording mic clip (${recordingSeconds.toFixed(1)}s) for Gemini 3.5 Transcribe...`
                : interimSpeech
            }
            pendingApprovalsCount={pendingApprovalsCount}
            onSendUtterance={(text) => sendTextTurn(text)}
            onToggleMic={handleToggleMic}
            onInterrupt={handleInterruptSpeech}
            onVoiceChange={setSelectedVoiceId}
            onLanguageChange={setSelectedLanguageId}
            onEnvironmentChange={handleEnvironmentChange}
            onTestVoice={handleTestVoice}
            onOpenPersonalization={(tab = 'voice') => {
              setPersonalizationTab(tab);
              setPersonalizationOpen(true);
            }}
            isRecordingClip={isRecordingClip}
            recordingSeconds={recordingSeconds}
            isTranscribing={isTranscribing}
            onToggleTranscribeRecording={handleToggleTranscribeRecording}
            onRunDemoTurn={handleRunDemoTurn}
            onSwitchToConsole={() => setActiveTab('console')}
          />
        )}

        {activeTab === 'console' && (
          <div className="max-w-[1600px] mx-auto px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5">
              <TranscriptPanel
                transcript={transcript}
                interimSpeech={interimSpeech}
                liveStepStatus={liveStepStatus}
                isProcessing={isProcessing}
                isSpeaking={isSpeaking}
                micActive={micActive}
                demoRunning={demoRunning}
                isRecordingClip={isRecordingClip}
                recordingSeconds={recordingSeconds}
                isTranscribing={isTranscribing}
                lastTranscription={lastTranscription}
                autoSendTranscription={autoSendTranscription}
                onToggleAutoSendTranscription={() =>
                  setAutoSendTranscription((v) => !v)
                }
                onToggleTranscribeRecording={handleToggleTranscribeRecording}
                draftOverride={transcribedDraft}
                onConsumeDraftOverride={() => setTranscribedDraft('')}
                onSendUtterance={sendTextTurn}
                onRunDemoTurn={handleRunDemoTurn}
                onRunFullDemo={handleRunFullDemo}
                onInterruptSpeech={handleInterruptSpeech}
                onReplayAudio={handleReplayAudio}
              />
            </div>

            <div className="lg:col-span-4">
              <UnderstandingPanel
                understanding={understanding}
                agentAssist={agentAssist}
                frontlineRole={frontlineRole}
                offensiveConfig={offensiveConfig}
                onOpenSafetySettings={() => {
                  setPersonalizationTab('safety');
                  setPersonalizationOpen(true);
                }}
                onUseStaffScript={handleUseStaffScript}
              />
            </div>

            <div className="lg:col-span-3">
              <OperationsPanel
                approvals={ledger.approvals}
                escalations={ledger.escalations}
                actionLogs={actionLogs}
                latencies={latencies}
                onApprove={handleApprove}
                onReject={handleReject}
                onAcknowledgeEscalation={handleAcknowledgeEscalation}
              />
            </div>
          </div>
        )}

        {activeTab === 'impact' && (
          <ImpactTab
            assumptions={assumptions}
            onChangeAssumptions={setAssumptions}
            latencies={latencies}
            transcript={transcript}
            csatRatings={csatRatings}
            onSubmitCsat={(rating) => setCsatRatings((prev) => [...prev, rating])}
            postCallSummary={postCallSummary}
            summaryLoading={summaryLoading}
            onGenerateSummary={handleGenerateSummary}
            fcrMetrics={fcrMetrics}
            onResetFcr={() =>
              setFcrMetrics({
                totalContacts: 0,
                firstContactResolved: 0,
                pendingStaffApproval: 0,
                escalatedToHuman: 0,
                repeatContacts: 0,
                recentSessions: [],
              })
            }
            noiseBenchmark={noiseBenchmark}
            benchmarkRunning={benchmarkRunning}
            onRunNoiseBenchmark={handleRunNoiseBenchmark}
          />
        )}

        {activeTab === 'ledger' && (
          <LedgerView
            ledger={ledger}
            crmStatus={crmStatus}
            onPingCrm={handlePingCrm}
          />
        )}

        {activeTab === 'kb' && <KnowledgeBaseView />}
      </main>

      <PersonalizationDrawer
        open={personalizationOpen}
        initialTab={personalizationTab}
        onClose={() => setPersonalizationOpen(false)}
        selectedVoiceId={selectedVoiceId}
        onVoiceChange={setSelectedVoiceId}
        voicePersonalization={voicePersonalization}
        onVoicePersonalizationChange={setVoicePersonalization}
        onTestVoice={handleTestVoice}
        offensiveConfig={offensiveConfig}
        onOffensiveConfigChange={setOffensiveConfig}
        offensiveStrikes={understanding.offensive_strikes}
        onTestOffensiveSample={(utterance, label) => {
          setActiveTab('console');
          sendTextTurn(utterance, { label });
        }}
      />
    </div>
  );
}
