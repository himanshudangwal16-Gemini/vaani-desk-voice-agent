/**
 * Zero-cost browser audio utilities:
 * 1. MarketNoiseEngine: Web Audio API synthesizer for Indian Tier-2 market/traffic ambient noise
 * 2. SpeechSynthesisManager: Code-switched TTS with instant barge-in cancellation
 * 3. LivePcmAudioBridge: 16kHz PCM mic capture + 24kHz gapless PCM playback for Gemini Live API
 */

export type AmbientProfile =
  | 'storefront'
  | 'street'
  | 'call_centre'
  | 'in_vehicle'
  | 'public_place';

export class MarketNoiseEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private accentTimer: number | null = null;
  private running = false;
  private currentProfile: AmbientProfile | null = null;

  start(volume = 0.24, profile: AmbientProfile = 'street'): void {
    if (this.running && this.currentProfile === profile) return;
    if (this.running) {
      this.stop();
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = volume;
    this.masterGain.connect(ctx.destination);

    const bufferSize = ctx.sampleRate * 3;

    // 1. Low-frequency base layer (traffic rumble / engine drone / HVAC hum)
    const brownBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const brownData = brownBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      brownData[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = brownData[i];
      brownData[i] *= 3.2;
    }
    const baseSource = ctx.createBufferSource();
    baseSource.buffer = brownBuffer;
    baseSource.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value =
      profile === 'in_vehicle'
        ? 190
        : profile === 'call_centre'
        ? 260
        : profile === 'storefront'
        ? 300
        : 360;

    const baseGain = ctx.createGain();
    baseGain.gain.value =
      profile === 'in_vehicle'
        ? 0.9
        : profile === 'street'
        ? 0.68
        : profile === 'call_centre'
        ? 0.35
        : 0.48;

    baseSource.connect(lowpass);
    lowpass.connect(baseGain);
    baseGain.connect(this.masterGain);
    baseSource.start();

    // 2. Mid-band chatter / crowd / cabin tire layer (pink noise shaped per setting)
    const crowdBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const crowdData = crowdBuffer.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      crowdData[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
    }
    const crowdSource = ctx.createBufferSource();
    crowdSource.buffer = crowdBuffer;
    crowdSource.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value =
      profile === 'call_centre'
        ? 1350
        : profile === 'public_place'
        ? 980
        : profile === 'in_vehicle'
        ? 620
        : 1150;
    bandpass.Q.value = profile === 'public_place' ? 0.9 : 1.4;

    const crowdGain = ctx.createGain();
    crowdGain.gain.value =
      profile === 'public_place'
        ? 0.72
        : profile === 'storefront' || profile === 'call_centre'
        ? 0.55
        : profile === 'in_vehicle'
        ? 0.32
        : 0.46;

    crowdSource.connect(bandpass);
    bandpass.connect(crowdGain);
    crowdGain.connect(this.masterGain);
    crowdSource.start();

    // 3. Setting-specific transient cues (street horns / storefront POS chime / cabin engine hum)
    if (profile === 'in_vehicle') {
      const engineOsc = ctx.createOscillator();
      engineOsc.type = 'triangle';
      engineOsc.frequency.value = 64;
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.12;
      engineOsc.connect(engineGain);
      engineGain.connect(this.masterGain);
      engineOsc.start();
    }

    const triggerAccent = () => {
      if (!this.running || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;

      if (profile === 'street' || profile === 'public_place') {
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const hornGain = this.ctx.createGain();
        const hornFilter = this.ctx.createBiquadFilter();

        osc1.type = 'sawtooth';
        osc2.type = 'sawtooth';
        const baseFreq = Math.random() > 0.5 ? 410 : 495;
        osc1.frequency.setValueAtTime(baseFreq, now);
        osc2.frequency.setValueAtTime(baseFreq * 1.25, now);

        hornFilter.type = 'bandpass';
        hornFilter.frequency.value = 900;
        hornFilter.Q.value = 2.2;

        hornGain.gain.setValueAtTime(0.0001, now);
        hornGain.gain.exponentialRampToValueAtTime(
          profile === 'street' ? 0.08 : 0.045,
          now + 0.03
        );
        hornGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

        osc1.connect(hornFilter);
        osc2.connect(hornFilter);
        hornFilter.connect(hornGain);
        hornGain.connect(this.masterGain);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.3);
        osc2.stop(now + 0.3);
      } else if (profile === 'storefront') {
        // Subtle distant counter scanner/register beep
        const beep = this.ctx.createOscillator();
        const beepGain = this.ctx.createGain();
        beep.type = 'sine';
        beep.frequency.setValueAtTime(1760, now);
        beepGain.gain.setValueAtTime(0.0001, now);
        beepGain.gain.exponentialRampToValueAtTime(0.03, now + 0.01);
        beepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        beep.connect(beepGain);
        beepGain.connect(this.masterGain);
        beep.start(now);
        beep.stop(now + 0.12);
      }

      const nextDelay = 3000 + Math.random() * 4800;
      this.accentTimer = window.setTimeout(triggerAccent, nextDelay);
    };

    this.running = true;
    this.currentProfile = profile;
    if (profile === 'street' || profile === 'public_place' || profile === 'storefront') {
      this.accentTimer = window.setTimeout(triggerAccent, 1800);
    }
  }

  setVolume(volume: number): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
    }
  }

  stop(): void {
    this.running = false;
    this.currentProfile = null;
    if (this.accentTimer !== null) {
      clearTimeout(this.accentTimer);
      this.accentTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }

  isRunning(): boolean {
    return this.running;
  }
}

const FEMALE_VOICE_HINTS =
  /(female|woman|heera|kalpana|veena|lekha|neerja|swara|pallavi|shruti|shreya|samantha|victoria|karen|zira|aria|jenny|sonia|natasha|tessa|moira|fiona|amelie|monica|paulina|kyoko|mei-jia|yuna|sara|google हिन्दी|google தமிழ்)/i;
const MALE_VOICE_HINTS =
  /(male|man|ravi|hemant|prabhat|madhur|valluvar|david|mark|daniel|alex|george|ryan|guy|christopher|thomas|jorge|diego|otoya|yuri|kangkang|arjun|vikram)/i;

function resolveLocaleFromLanguage(languageTag: string, explicitLocale?: string): string {
  if (explicitLocale && explicitLocale !== 'auto') return explicitLocale;
  const lower = languageTag.toLowerCase();
  if (lower.includes('hindi') && !lower.includes('hinglish')) return 'hi-IN';
  if (lower.includes('tamil') && !lower.includes('tanglish')) return 'ta-IN';
  if (lower.includes('telugu') && !lower.includes('tenglish')) return 'te-IN';
  if (lower.includes('kannada') && !lower.includes('kanglish')) return 'kn-IN';
  if (lower.includes('malayalam') && !lower.includes('manglish')) return 'ml-IN';
  if (lower.includes('bengali') && !lower.includes('benglish')) return 'bn-IN';
  if (lower.includes('marathi')) return 'mr-IN';
  if (lower.includes('gujarati')) return 'gu-IN';
  if (lower.includes('punjabi')) return 'pa-IN';
  if (lower.includes('odia')) return 'or-IN';
  if (lower.includes('urdu')) return 'ur-IN';
  if (lower.includes('spanish')) return 'es-ES';
  if (lower.includes('french')) return 'fr-FR';
  if (lower.includes('german')) return 'de-DE';
  if (lower.includes('arabic')) return 'ar-SA';
  if (lower.includes('japanese')) return 'ja-JP';
  if (lower.includes('chinese') || lower.includes('mandarin')) return 'zh-CN';
  if (lower.includes('korean')) return 'ko-KR';
  if (lower.includes('portuguese')) return 'pt-BR';
  if (lower.includes('russian')) return 'ru-RU';
  if (lower.includes('us') || lower.includes('global')) return 'en-US';
  return 'en-IN';
}

export interface SpeakVoiceOptions {
  gender?: 'female' | 'male';
  pitch?: number;
  rate?: number;
  ttsLocale?: string;
}

let activeSpeechToken = 0;
let activePauseTimer: number | null = null;

const NEURAL_VOICE_HINTS =
  /\b(natural|neural|online|google|wavenet|studio|enhanced|premium|neerja|prabhat|swara|madhur|pallavi|valluvar|aria|jenny|guy)\b/i;

function scoreBrowserVoice(
  voice: SpeechSynthesisVoice,
  targetLocale: string,
  langPrefix: string,
  genderRegex: RegExp
): number {
  let score = 0;
  const vLang = voice.lang.toLowerCase();
  const tLang = targetLocale.toLowerCase();

  if (vLang === tLang) score += 100;
  else if (vLang.startsWith(langPrefix)) score += 65;
  else if (vLang === 'en-in') score += 55;
  else if (vLang.startsWith('en')) score += 35;

  if (NEURAL_VOICE_HINTS.test(voice.name)) score += 80;
  if (!voice.localService) score += 25;
  if (genderRegex.test(voice.name)) score += 30;
  if (/microsoft\s+(david|zira|mark|heera|ravi)\b/i.test(voice.name)) score -= 25;

  return score;
}

function humanizeSpeechText(text: string): string {
  return text
    .replace(/\[KB-\d+\]/g, '')
    .replace(/₹\s*([0-9,]+(?:\.[0-9]+)?)/g, '$1 rupees')
    .replace(/\b(\d{5})-(\d{5})\b/g, '$1, $2')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speakWithBargeIn(
  text: string,
  languageTag: string,
  callbacks: {
    onStart?: () => void;
    onEnd?: () => void;
  },
  voiceOpts?: SpeakVoiceOptions
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks.onEnd?.();
    return;
  }

  stopAllSpeechSynthesis();
  const token = ++activeSpeechToken;
  const cleanText = humanizeSpeechText(text);
  if (!cleanText) {
    callbacks.onEnd?.();
    return;
  }

  const voices = window.speechSynthesis.getVoices();
  const targetLocale = resolveLocaleFromLanguage(languageTag, voiceOpts?.ttsLocale);
  const langPrefix = targetLocale.split('-')[0].toLowerCase();
  const desiredGender = voiceOpts?.gender ?? 'female';
  const genderRegex = desiredGender === 'male' ? MALE_VOICE_HINTS : FEMALE_VOICE_HINTS;

  const rankedVoices = [...voices].sort(
    (a, b) =>
      scoreBrowserVoice(b, targetLocale, langPrefix, genderRegex) -
      scoreBrowserVoice(a, targetLocale, langPrefix, genderRegex)
  );
  const matchedVoice = rankedVoices[0];
  const isNeuralVoice = matchedVoice ? NEURAL_VOICE_HINTS.test(matchedVoice.name) : false;

  const baseRate = voiceOpts?.rate ?? (isNeuralVoice ? 0.98 : 1.0);
  const matchedMatchesGender = matchedVoice ? genderRegex.test(matchedVoice.name) : false;
  const basePitch = isNeuralVoice
    ? Math.max(0.95, Math.min(1.05, voiceOpts?.pitch ?? 1.0))
    : voiceOpts?.pitch !== undefined
      ? matchedMatchesGender
        ? Math.max(0.92, Math.min(1.1, voiceOpts.pitch))
        : voiceOpts.pitch
      : desiredGender === 'male'
        ? 0.92
        : 1.04;

  const sentences = cleanText
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks = sentences.length > 0 ? sentences : [cleanText];

  let started = false;
  const speakChunk = (idx: number) => {
    if (token !== activeSpeechToken) return;
    if (idx >= chunks.length) {
      callbacks.onEnd?.();
      return;
    }

    const chunk = chunks[idx];
    const utterance = new SpeechSynthesisUtterance(chunk);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }
    utterance.lang = matchedVoice?.lang || targetLocale;

    const isQuestion = chunk.endsWith('?');
    const isWarmEmpathetic = /\b(maafi|sorry|dhanyavaad|nandri|mannikkavum|apologize)\b/i.test(
      chunk
    );
    utterance.rate = isWarmEmpathetic ? Math.max(0.9, baseRate - 0.04) : baseRate;
    utterance.pitch = isQuestion ? Math.min(1.08, basePitch + 0.03) : basePitch;

    utterance.onstart = () => {
      if (token === activeSpeechToken && !started) {
        started = true;
        callbacks.onStart?.();
      }
    };
    utterance.onend = () => {
      if (token !== activeSpeechToken) return;
      if (idx + 1 >= chunks.length) {
        callbacks.onEnd?.();
        return;
      }
      activePauseTimer = window.setTimeout(() => speakChunk(idx + 1), 120);
    };
    utterance.onerror = () => {
      if (token === activeSpeechToken) {
        callbacks.onEnd?.();
      }
    };

    window.speechSynthesis.speak(utterance);
  };

  speakChunk(0);
}

export function stopAllSpeechSynthesis(): void {
  activeSpeechToken++;
  if (activePauseTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(activePauseTimer);
    activePauseTimer = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Convert Float32 PCM samples (-1..1) to 16-bit Little-Endian Base64 PCM for Gemini Live (16kHz)
 */
export function float32ToBase64Pcm16(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Gapless 24kHz PCM playback scheduler for Gemini Live & Gemini Neural TTS with instant barge-in stop
 * and real-time studio human vocal mastering (warmth shelf, vocal presence, de-harshness, gentle compression).
 */
export class LivePcmPlayer {
  private ctx: AudioContext | null = null;
  private inputNode: AudioNode | null = null;
  private warmthFilter: BiquadFilterNode | null = null;
  private presenceFilter: BiquadFilterNode | null = null;
  private airSoftenerFilter: BiquadFilterNode | null = null;
  private nextStartTime = 0;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private streamFinished = false;
  private onDrainedCallback: (() => void) | null = null;
  private warmthSetting = 68;
  private claritySetting = 62;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate: 24000 });
      this.ctx = ctx;

      // Real-time Human Voice Mastering Chain:
      // 1) 220Hz Low-Shelf Warmth (adds natural chest body)
      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowshelf';
      warmth.frequency.value = 220;
      this.warmthFilter = warmth;

      // 2) 3000Hz Vocal Presence Peak (cuts through street/storefront noise)
      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 3000;
      presence.Q.value = 1.1;
      this.presenceFilter = presence;

      // 3) 7600Hz High-Shelf Softener (removes digital metallic sibilance)
      const airSoft = ctx.createBiquadFilter();
      airSoft.type = 'highshelf';
      airSoft.frequency.value = 7600;
      this.airSoftenerFilter = airSoft;

      // 4) Gentle Broadcast Compressor (evens out natural speech dynamics)
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 18;
      compressor.ratio.value = 2.4;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.14;

      warmth.connect(presence);
      presence.connect(airSoft);
      airSoft.connect(compressor);
      compressor.connect(ctx.destination);
      this.inputNode = warmth;

      this.applyFilterGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyFilterGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.warmthFilter) {
      // Map 0..100 -> -1.5 dB .. +4.5 dB
      const gainDb = -1.5 + (this.warmthSetting / 100) * 6.0;
      this.warmthFilter.gain.setTargetAtTime(gainDb, now, 0.03);
    }
    if (this.presenceFilter) {
      // Map 0..100 -> -1.0 dB .. +3.5 dB
      const gainDb = -1.0 + (this.claritySetting / 100) * 4.5;
      this.presenceFilter.gain.setTargetAtTime(gainDb, now, 0.03);
    }
    if (this.airSoftenerFilter) {
      // Warmer settings softly roll off digital sibilance (-2.6 dB to -0.4 dB)
      const softDb = -0.4 - (this.warmthSetting / 100) * 2.2;
      this.airSoftenerFilter.gain.setTargetAtTime(softDb, now, 0.03);
    }
  }

  setVocalTuning(humanWarmth: number, presenceClarity: number): void {
    this.warmthSetting = Math.max(0, Math.min(100, humanWarmth));
    this.claritySetting = Math.max(0, Math.min(100, presenceClarity));
    this.applyFilterGains();
  }

  prepareStream(onDrained?: () => void): void {
    this.interrupt();
    this.ensureContext();
    this.streamFinished = false;
    this.onDrainedCallback = onDrained ?? null;
  }

  markStreamFinished(): void {
    this.streamFinished = true;
    if (this.activeSources.size === 0 && this.onDrainedCallback) {
      const cb = this.onDrainedCallback;
      this.onDrainedCallback = null;
      cb();
    }
  }

  enqueueBase64Pcm24k(base64: string): void {
    const ctx = this.ensureContext();
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const sampleCount = Math.floor(bytes.byteLength / 2);
    if (sampleCount === 0) return;

    const float32 = new Float32Array(sampleCount);
    const view = new DataView(bytes.buffer);
    for (let i = 0; i < sampleCount; i++) {
      float32[i] = view.getInt16(i * 2, true) / 32768;
    }

    const audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.inputNode || ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextStartTime);
    source.start(startAt);
    this.nextStartTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.streamFinished && this.activeSources.size === 0 && this.onDrainedCallback) {
        const cb = this.onDrainedCallback;
        this.onDrainedCallback = null;
        cb();
      }
    };
  }

  interrupt(): void {
    this.streamFinished = true;
    this.onDrainedCallback = null;
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // Ignore already stopped nodes
      }
    }
    this.activeSources.clear();
    if (this.ctx) {
      this.nextStartTime = this.ctx.currentTime;
    }
  }

  isPlaying(): boolean {
    return this.activeSources.size > 0;
  }

  close(): void {
    this.interrupt();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.inputNode = null;
      this.warmthFilter = null;
      this.presenceFilter = null;
      this.airSoftenerFilter = null;
    }
  }
}

export interface NeuralSpeakOptions extends SpeakVoiceOptions {
  voiceName: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
  style: string;
  ttsEngine?: 'lite' | 'studio';
  humanWarmth?: number;
  presenceClarity?: number;
}

/**
 * Streams natural human neural speech from /api/tts/stream (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts)
 * with studio vocal mastering, <5ms barge-in interruption, and automatic browser speechSynthesis fallback.
 */
export class NeuralSpeechPlayer {
  private player = new LivePcmPlayer();
  private abortController: AbortController | null = null;
  private activeToken = 0;

  setVocalTuning(humanWarmth: number, presenceClarity: number): void {
    this.player.setVocalTuning(humanWarmth, presenceClarity);
  }

  async speak(
    text: string,
    languageTag: string,
    callbacks: { onStart?: () => void; onEnd?: () => void },
    opts: NeuralSpeakOptions
  ): Promise<void> {
    this.stop();
    const token = ++this.activeToken;

    const cleanText = text.replace(/\[KB-\d+\]/gi, '').replace(/\s+/g, ' ').trim();
    if (!cleanText) {
      callbacks.onEnd?.();
      return;
    }

    if (opts.humanWarmth !== undefined && opts.presenceClarity !== undefined) {
      this.player.setVocalTuning(opts.humanWarmth, opts.presenceClarity);
    }

    const controller = new AbortController();
    this.abortController = controller;
    let started = false;
    let receivedChunks = 0;

    try {
      this.player.prepareStream(() => {
        if (this.activeToken === token) {
          callbacks.onEnd?.();
        }
      });

      const resp = await fetch('/api/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleanText,
          voiceName: opts.voiceName,
          style: opts.style,
          language: languageTag,
          ttsEngine: opts.ttsEngine || 'lite',
        }),
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`Neural TTS unavailable (${resp.status})`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done || this.activeToken !== token) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          if (this.activeToken !== token) break;
          const lines = block.split('\n');
          let eventType = 'message';
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;
          const parsed = JSON.parse(dataStr);

          if (eventType === 'chunk' && parsed.data) {
            if (!started) {
              started = true;
              callbacks.onStart?.();
            }
            receivedChunks++;
            this.player.enqueueBase64Pcm24k(parsed.data);
          } else if (eventType === 'error') {
            throw new Error(parsed.error || 'Neural TTS stream error');
          }
        }
      }

      if (this.activeToken !== token) return;

      if (receivedChunks === 0) {
        throw new Error('No neural audio chunks returned');
      }

      this.player.markStreamFinished();
    } catch (err) {
      if (controller.signal.aborted || this.activeToken !== token) {
        return;
      }
      console.warn('Falling back to browser speechSynthesis:', err);
      this.player.interrupt();
      speakWithBargeIn(cleanText, languageTag, callbacks, opts);
    }
  }

  stop(): void {
    this.activeToken++;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.player.interrupt();
    stopAllSpeechSynthesis();
  }

  close(): void {
    this.stop();
    this.player.close();
  }
}

export interface RecordedAudioClip {
  base64: string;
  mimeType: string;
  durationSec: number;
}

/**
 * Browser microphone clip recorder for Gemini 3.5 Transcribe (POST /api/audio/transcribe).
 * Captures compressed WebM/Opus or MP4 audio with live RMS metering and clean track teardown.
 */
export class AudioClipRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: BlobPart[] = [];
  private startedAt = 0;
  private timerId: number | null = null;
  private meterCtx: AudioContext | null = null;
  private meterRaf: number | null = null;
  private mimeType = 'audio/webm';

  async start(callbacks?: {
    onLevel?: (rms: number) => void;
    onDuration?: (seconds: number) => void;
  }): Promise<void> {
    this.cleanup();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.stream = stream;

    const preferredTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ];
    const supported = preferredTypes.find(
      (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)
    );
    this.mimeType = supported || 'audio/webm';

    const recorder = supported
      ? new MediaRecorder(stream, { mimeType: supported })
      : new MediaRecorder(stream);

    this.chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    this.mediaRecorder = recorder;
    this.startedAt = performance.now();
    recorder.start(250);

    // Live duration ticker
    if (callbacks?.onDuration) {
      callbacks.onDuration(0);
      this.timerId = window.setInterval(() => {
        const elapsed = (performance.now() - this.startedAt) / 1000;
        callbacks.onDuration?.(elapsed);
      }, 200);
    }

    // Live RMS meter for 3D visualizer & audio feedback
    if (callbacks?.onLevel) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        this.meterCtx = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (!this.meterCtx) return;
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const norm = (data[i] - 128) / 128;
            sum += norm * norm;
          }
          callbacks.onLevel?.(Math.sqrt(sum / data.length));
          this.meterRaf = requestAnimationFrame(tick);
        };
        this.meterRaf = requestAnimationFrame(tick);
      } catch {
        // Non-fatal
      }
    }
  }

  stop(): Promise<RecordedAudioClip> {
    return new Promise((resolve, reject) => {
      const recorder = this.mediaRecorder;
      if (!recorder || recorder.state === 'inactive') {
        this.cleanup();
        reject(new Error('No active recording.'));
        return;
      }

      const durationSec = Math.max(
        0.2,
        Number(((performance.now() - this.startedAt) / 1000).toFixed(1))
      );

      recorder.onstop = () => {
        const cleanMime = (recorder.mimeType || this.mimeType || 'audio/webm')
          .split(';')[0]
          .trim();
        const blob = new Blob(this.chunks, { type: cleanMime });
        this.cleanup();

        if (blob.size < 100) {
          reject(new Error('Recording was too short. Please speak for at least 1 second.'));
          return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || '');
          const commaIdx = dataUrl.indexOf(',');
          const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
          resolve({
            base64,
            mimeType: cleanMime,
            durationSec,
          });
        };
        reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
        reader.readAsDataURL(blob);
      };

      recorder.stop();
    });
  }

  cancel(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.onstop = null;
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.cleanup();
  }

  private cleanup(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.meterRaf !== null) {
      cancelAnimationFrame(this.meterRaf);
      this.meterRaf = null;
    }
    this.meterCtx?.close().catch(() => {});
    this.meterCtx = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.mediaRecorder = null;
    this.chunks = [];
  }
}
