import type { SentimentType, VoicePersonalization, VoiceTonePreset } from '../types';

export interface LanguageOption {
  code: string;
  label: string;
  nativeName: string;
  sttLocale: string;
  ttsLocale: string;
  group: 'Auto' | 'Indian Code-Switch' | 'Indian Regional' | 'Global';
  sampleGreeting: string;
}

export interface VoicePersona {
  id: string;
  name: string;
  gender: 'female' | 'male';
  roleLabel: string;
  geminiLiveVoice: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
  ttsStyle: string;
  ttsPitch: number;
  ttsRate: number;
  accentHex: string;
}

export const LANGUAGE_GROUPS: ReadonlyArray<LanguageOption['group']> = [
  'Auto',
  'Indian Code-Switch',
  'Indian Regional',
  'Global',
];

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'auto',
    label: 'Auto-Detect (Any Language)',
    nativeName: 'Auto / Multi',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    group: 'Auto',
    sampleGreeting: 'Namaste! Welcome to BharatTel VaaniDesk. Aap kisi bhi bhasha mein baat kar sakte hain.',
  },
  // Indian Code-Switched Mixes
  {
    code: 'Hinglish',
    label: 'Hinglish (Hindi + English)',
    nativeName: 'Hinglish',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    group: 'Indian Code-Switch',
    sampleGreeting: 'Namaste! BharatTel support mein aapka swagat hai, main aapki kaise help kar sakti hoon?',
  },
  {
    code: 'Tanglish',
    label: 'Tanglish (Tamil + English)',
    nativeName: 'Tanglish',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    group: 'Indian Code-Switch',
    sampleGreeting: 'Vanakkam! BharatTel support-kku varaverkirom, ungalukku enna udhavi venum?',
  },
  {
    code: 'Tenglish',
    label: 'Tenglish (Telugu + English)',
    nativeName: 'Tenglish',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    group: 'Indian Code-Switch',
    sampleGreeting: 'Namaskaram! BharatTel support ki swagatham, meeku ela help cheyagalanu?',
  },
  {
    code: 'Kanglish',
    label: 'Kanglish (Kannada + English)',
    nativeName: 'Kanglish',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    group: 'Indian Code-Switch',
    sampleGreeting: 'Namaskara! BharatTel support ge swagatha, nimge enu help beku?',
  },
  {
    code: 'Manglish',
    label: 'Manglish (Malayalam + English)',
    nativeName: 'Manglish',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    group: 'Indian Code-Switch',
    sampleGreeting: 'Namaskaram! BharatTel support ilekku swagatham, njan engane sahayikkam?',
  },
  {
    code: 'Benglish',
    label: 'Benglish (Bengali + English)',
    nativeName: 'Benglish',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    group: 'Indian Code-Switch',
    sampleGreeting: 'Nomoshkar! BharatTel support e shagoto, ami apnake kibhabe help korte pari?',
  },
  // Indian Regional Languages
  {
    code: 'Hindi',
    label: 'Hindi',
    nativeName: 'हिन्दी',
    sttLocale: 'hi-IN',
    ttsLocale: 'hi-IN',
    group: 'Indian Regional',
    sampleGreeting: 'नमस्ते! भारतटेल सहायता केंद्र में आपका स्वागत है। कृपया अपनी समस्या बताएं।',
  },
  {
    code: 'Tamil',
    label: 'Tamil',
    nativeName: 'தமிழ்',
    sttLocale: 'ta-IN',
    ttsLocale: 'ta-IN',
    group: 'Indian Regional',
    sampleGreeting: 'வணக்கம்! பாரட்டெல் வாடிக்கையாளர் சேவைக்கு வரவேற்கிறோம். உங்களுக்கு என்ன உதவி தேவை?',
  },
  {
    code: 'Telugu',
    label: 'Telugu',
    nativeName: 'తెలుగు',
    sttLocale: 'te-IN',
    ttsLocale: 'te-IN',
    group: 'Indian Regional',
    sampleGreeting: 'నమస్కారం! భారత్‌టెల్ కస్టమర్ సపోర్ట్‌కు స్వాగతం. మీకు ఎలా సహాయం చేయగలను?',
  },
  {
    code: 'Kannada',
    label: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    sttLocale: 'kn-IN',
    ttsLocale: 'kn-IN',
    group: 'Indian Regional',
    sampleGreeting: 'ನಮಸ್ಕಾರ! ಭಾರತ್‌ಟೆಲ್ ಗ್ರಾಹಕ ಸೇವೆಗೆ ಸ್ವಾಗತ. ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?',
  },
  {
    code: 'Malayalam',
    label: 'Malayalam',
    nativeName: 'മലയാളം',
    sttLocale: 'ml-IN',
    ttsLocale: 'ml-IN',
    group: 'Indian Regional',
    sampleGreeting: 'നമസ്കാരം! ഭാരത്‌ടെൽ കസ്റ്റമർ സപ്പോർട്ടിലേക്ക് സ്വാഗതം. എങ്ങനെ സഹായിക്കാം?',
  },
  {
    code: 'Bengali',
    label: 'Bengali',
    nativeName: 'বাংলা',
    sttLocale: 'bn-IN',
    ttsLocale: 'bn-IN',
    group: 'Indian Regional',
    sampleGreeting: 'নমস্কার! ভারতটেল গ্রাহক পরিষেবায় স্বাগতম। কীভাবে সাহায্য করতে পারি?',
  },
  {
    code: 'Marathi',
    label: 'Marathi',
    nativeName: 'मराठी',
    sttLocale: 'mr-IN',
    ttsLocale: 'mr-IN',
    group: 'Indian Regional',
    sampleGreeting: 'नमस्कार! भारतटेल ग्राहक सेवेमध्ये आपले स्वागत आहे. मी आपली कशी मदत करू?',
  },
  {
    code: 'Gujarati',
    label: 'Gujarati',
    nativeName: 'ગુજરાતી',
    sttLocale: 'gu-IN',
    ttsLocale: 'gu-IN',
    group: 'Indian Regional',
    sampleGreeting: 'નમસ્તે! ભારતટેલ ગ્રાહક સેવામાં આપનું સ્વાગત છે. હું તમને કેવી રીતે મદદ કરી શકું?',
  },
  {
    code: 'Punjabi',
    label: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    sttLocale: 'pa-IN',
    ttsLocale: 'pa-IN',
    group: 'Indian Regional',
    sampleGreeting: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਭਾਰਤਟੈਲ ਸਪੋਰਟ ਵਿੱਚ ਤੁਹਾਡਾ ਸਵਾਗਤ ਹੈ। ਮੈਂ ਤੁਹਾਡੀ ਕੀ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?',
  },
  {
    code: 'Odia',
    label: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    sttLocale: 'or-IN',
    ttsLocale: 'or-IN',
    group: 'Indian Regional',
    sampleGreeting: 'ନମସ୍କାର! ଭାରତଟେଲ ଗ୍ରାହକ ସେବାରେ ଆପଣଙ୍କୁ ସ୍ୱାଗତ। ମୁଁ କିପରି ସାହାଯ୍ୟ କରିପାରିବି?',
  },
  {
    code: 'Urdu',
    label: 'Urdu',
    nativeName: 'اردو',
    sttLocale: 'ur-IN',
    ttsLocale: 'ur-IN',
    group: 'Indian Regional',
    sampleGreeting: 'آداب! بھارت ٹیل کسٹمر سپورٹ میں خوش آمدید۔ میں آپ کی کیا مدد کر سکتا ہوں؟',
  },
  {
    code: 'Assamese',
    label: 'Assamese',
    nativeName: 'অসমীয়া',
    sttLocale: 'as-IN',
    ttsLocale: 'as-IN',
    group: 'Indian Regional',
    sampleGreeting: 'নমস্কাৰ! ভাৰতটেল গ্ৰাহক সেৱালৈ স্বাগতম। মই আপোনাক কেনেকৈ সহায় কৰিব পাৰোঁ?',
  },
  // Global Languages
  {
    code: 'English (India)',
    label: 'English (India)',
    nativeName: 'English (IN)',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    group: 'Global',
    sampleGreeting: 'Hello! Welcome to BharatTel Mobility support. How may I assist you today?',
  },
  {
    code: 'English (Global)',
    label: 'English (US / Global)',
    nativeName: 'English (US)',
    sttLocale: 'en-US',
    ttsLocale: 'en-US',
    group: 'Global',
    sampleGreeting: 'Hello! Welcome to BharatTel Mobility support. How can I help you today?',
  },
  {
    code: 'Spanish',
    label: 'Spanish',
    nativeName: 'Español',
    sttLocale: 'es-ES',
    ttsLocale: 'es-ES',
    group: 'Global',
    sampleGreeting: '¡Hola! Bienvenido al soporte de BharatTel. ¿Cómo puedo ayudarte hoy?',
  },
  {
    code: 'French',
    label: 'French',
    nativeName: 'Français',
    sttLocale: 'fr-FR',
    ttsLocale: 'fr-FR',
    group: 'Global',
    sampleGreeting: 'Bonjour ! Bienvenue sur le support BharatTel. Comment puis-je vous aider ?',
  },
  {
    code: 'German',
    label: 'German',
    nativeName: 'Deutsch',
    sttLocale: 'de-DE',
    ttsLocale: 'de-DE',
    group: 'Global',
    sampleGreeting: 'Hallo! Willkommen beim BharatTel-Support. Wie kann ich Ihnen heute helfen?',
  },
  {
    code: 'Arabic',
    label: 'Arabic',
    nativeName: 'العربية',
    sttLocale: 'ar-SA',
    ttsLocale: 'ar-SA',
    group: 'Global',
    sampleGreeting: 'مرحباً! أهلاً بك في دعم بهارات تيل. كيف يمكنني مساعدتك اليوم؟',
  },
  {
    code: 'Japanese',
    label: 'Japanese',
    nativeName: '日本語',
    sttLocale: 'ja-JP',
    ttsLocale: 'ja-JP',
    group: 'Global',
    sampleGreeting: 'こんにちは！BharatTelサポートへようこそ。本日はどのようなご用件でしょうか？',
  },
  {
    code: 'Chinese',
    label: 'Mandarin Chinese',
    nativeName: '中文',
    sttLocale: 'zh-CN',
    ttsLocale: 'zh-CN',
    group: 'Global',
    sampleGreeting: '您好！欢迎致电 BharatTel 客户支持。请问有什么可以帮您？',
  },
  {
    code: 'Korean',
    label: 'Korean',
    nativeName: '한국어',
    sttLocale: 'ko-KR',
    ttsLocale: 'ko-KR',
    group: 'Global',
    sampleGreeting: '안녕하세요! BharatTel 고객 지원입니다. 무엇을 도와드릴까요?',
  },
  {
    code: 'Portuguese',
    label: 'Portuguese',
    nativeName: 'Português',
    sttLocale: 'pt-BR',
    ttsLocale: 'pt-BR',
    group: 'Global',
    sampleGreeting: 'Olá! Bem-vindo ao suporte da BharatTel. Como posso ajudar hoje?',
  },
  {
    code: 'Russian',
    label: 'Russian',
    nativeName: 'Русский',
    sttLocale: 'ru-RU',
    ttsLocale: 'ru-RU',
    group: 'Global',
    sampleGreeting: 'Здравствуйте! Добро пожаловать в поддержку BharatTel. Чем я могу вам помочь?',
  },
];

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: 'ananya_female',
    name: 'Ananya',
    gender: 'female',
    roleLabel: 'Female · Warm Care',
    geminiLiveVoice: 'Kore',
    ttsStyle:
      'Warm, empathetic, natural human female customer support advisor speaking conversationally with soft breathing pauses and gentle reassurance',
    ttsPitch: 1.06,
    ttsRate: 1.0,
    accentHex: '#3B82F6',
  },
  {
    id: 'kavya_female',
    name: 'Kavya',
    gender: 'female',
    roleLabel: 'Female · Crisp Kiosk',
    geminiLiveVoice: 'Zephyr',
    ttsStyle:
      'Bright, friendly, lively human female store specialist speaking clearly and naturally with an upbeat conversational cadence',
    ttsPitch: 1.12,
    ttsRate: 1.03,
    accentHex: '#6366F1',
  },
  {
    id: 'meera_female',
    name: 'Meera',
    gender: 'female',
    roleLabel: 'Female · Calm Guide',
    geminiLiveVoice: 'Kore',
    ttsStyle:
      'Soothing, unhurried, deeply reassuring human female care counselor speaking smoothly with calm warmth and natural pauses',
    ttsPitch: 1.0,
    ttsRate: 0.96,
    accentHex: '#0EA5E9',
  },
  {
    id: 'arjun_male',
    name: 'Arjun',
    gender: 'male',
    roleLabel: 'Male · Clear Desk',
    geminiLiveVoice: 'Puck',
    ttsStyle:
      'Friendly, approachable, natural human male customer care advisor speaking conversationally with clear articulation and warmth',
    ttsPitch: 0.9,
    ttsRate: 1.0,
    accentHex: '#1D4ED8',
  },
  {
    id: 'vikram_male',
    name: 'Vikram',
    gender: 'male',
    roleLabel: 'Male · Deep Supervisor',
    geminiLiveVoice: 'Charon',
    ttsStyle:
      'Grounded, calm, deep-voiced human male senior supervisor speaking thoughtfully with reassuring confidence and natural pacing',
    ttsPitch: 0.82,
    ttsRate: 0.96,
    accentHex: '#D97706',
  },
  {
    id: 'rohan_male',
    name: 'Rohan',
    gender: 'male',
    roleLabel: 'Male · Fast Tech',
    geminiLiveVoice: 'Fenrir',
    ttsStyle:
      'Energetic, helpful, natural human male technical support specialist speaking crisply and warmly like a real person on a phone call',
    ttsPitch: 0.94,
    ttsRate: 1.04,
    accentHex: '#059669',
  },
];

export function getLanguageOption(code: string): LanguageOption {
  return (
    LANGUAGE_OPTIONS.find(
      (l) => l.code.toLowerCase() === code.toLowerCase()
    ) || LANGUAGE_OPTIONS[0]
  );
}

export function getVoicePersona(id: string): VoicePersona {
  return VOICE_PERSONAS.find((v) => v.id === id) || VOICE_PERSONAS[0];
}

export const DEFAULT_VOICE_PERSONALIZATION: VoicePersonalization = {
  tonePreset: 'persona_default',
  ttsEngine: 'lite',
  speakingRate: 1.0,
  pitchOffset: 0,
  warmthLevel: 'balanced',
  humanWarmth: 68,
  presenceClarity: 62,
  breathinessAndPauses: 'conversational',
  naturalFillers: true,
  autoAdaptToSentiment: true,
  customStylePrompt: '',
};

export const VOICE_TONE_PRESETS: Array<{
  id: VoiceTonePreset;
  label: string;
  description: string;
  styleDirective: string;
}> = [
  {
    id: 'persona_default',
    label: 'Persona Default',
    description: 'Uses the selected Male or Female voice natural style',
    styleDirective: '',
  },
  {
    id: 'warm_empathetic',
    label: 'Warm & Empathetic',
    description: 'Gentle reassurance with caring pauses for stressed customers',
    styleDirective:
      'Speak with deep warmth, empathy, soft breathing pauses, and genuine care like a trusted neighborhood advisor',
  },
  {
    id: 'crisp_professional',
    label: 'Crisp & Professional',
    description: 'Clear articulation ideal for noisy storefronts and call centres',
    styleDirective:
      'Speak with crisp, clear, steady articulation and calm executive professionalism, enunciating numbers clearly',
  },
  {
    id: 'calm_deescalation',
    label: 'Calm De-Escalation',
    description: 'Low-tension, measured pacing for angry callers or disputes',
    styleDirective:
      'Speak slowly, calmly, and evenly in a soothing, composed, non-defensive voice designed to de-escalate tension',
  },
  {
    id: 'friendly_conversational',
    label: 'Friendly Conversational',
    description: 'Upbeat, natural neighborly chat style for everyday requests',
    styleDirective:
      'Speak naturally and warmly like a friendly human colleague having a relaxed, helpful conversation',
  },
  {
    id: 'energetic_field',
    label: 'Energetic Field Support',
    description: 'Confident, upbeat projection for outdoor street & dispatch work',
    styleDirective:
      'Speak with confident, energetic clarity and upbeat helpfulness suitable for busy outdoor and field interactions',
  },
];

export function buildPersonalizedVoiceProfile(
  persona: VoicePersona,
  personalization: VoicePersonalization,
  sentiment?: SentimentType,
  isOffensiveTurn?: boolean
): {
  style: string;
  rate: number;
  pitch: number;
  ttsEngine: 'lite' | 'studio';
  humanWarmth: number;
  presenceClarity: number;
  naturalFillers: boolean;
} {
  const parts: string[] = [];

  const preset = VOICE_TONE_PRESETS.find((p) => p.id === personalization.tonePreset);
  if (preset && preset.styleDirective) {
    parts.push(preset.styleDirective);
  } else {
    parts.push(persona.ttsStyle);
  }

  // Human breathing & pause cadence
  if (personalization.breathinessAndPauses === 'conversational') {
    parts.push(
      'Sound authentically human with gentle micro-pauses between phrases, subtle natural breaths, and relaxed everyday speech rhythm rather than robotic announcement cadence'
    );
  } else if (personalization.breathinessAndPauses === 'natural') {
    parts.push(
      'Use smooth human breathing cadence and natural sentence-end inflections like a real phone advisor'
    );
  } else {
    parts.push(
      'Keep breathing clean and phrasing crisp with clear enunciation for high-noise environments'
    );
  }

  // Human warmth level
  if (personalization.humanWarmth >= 70) {
    parts.push('Use rich, warm, close-mic human vocal resonance with gentle smile in the voice');
  } else if (personalization.humanWarmth <= 35) {
    parts.push('Use a neutral, clear, direct studio timbre');
  }

  // Pace direction
  if (personalization.speakingRate <= 0.92) {
    parts.push('Deliver at a calm, unhurried, slower pace so every word and digit is effortless to catch');
  } else if (personalization.speakingRate >= 1.1) {
    parts.push('Deliver at a brisk, lively, efficient pace without sounding rushed');
  } else {
    parts.push('Deliver at a natural conversational pace');
  }

  // Expressiveness / warmth
  if (personalization.warmthLevel === 'expressive') {
    parts.push('Use expressive, human intonation with warm inflection');
  } else if (personalization.warmthLevel === 'subtle') {
    parts.push('Keep vocal intonation restrained, steady, and composed');
  }

  // Pitch direction
  if (personalization.pitchOffset <= -0.06) {
    parts.push('Use a slightly deeper, grounded vocal register');
  } else if (personalization.pitchOffset >= 0.06) {
    parts.push('Use a slightly brighter, lighter vocal register');
  }

  // Sentiment & Offensive Auto-Adaptation
  let effectiveRate = persona.ttsRate * personalization.speakingRate;
  let effectivePitch = persona.ttsPitch + personalization.pitchOffset;

  if (isOffensiveTurn) {
    parts.push(
      'Maintain a calm, composed, polite yet firm professional tone with steady pacing to set respectful boundaries'
    );
    effectiveRate = Math.min(effectiveRate, 0.95);
  } else if (personalization.autoAdaptToSentiment && (sentiment === 'angry' || sentiment === 'frustrated')) {
    parts.push(
      'Soften your tone slightly with extra empathy and steady reassuring pauses to help calm the customer'
    );
    effectiveRate = Math.min(effectiveRate, 0.96);
  }

  if (personalization.customStylePrompt.trim()) {
    parts.push(`Additional custom direction: ${personalization.customStylePrompt.trim()}`);
  }

  return {
    style: parts.join('. '),
    rate: Number(Math.max(0.75, Math.min(1.3, effectiveRate)).toFixed(2)),
    pitch: Number(Math.max(0.72, Math.min(1.25, effectivePitch)).toFixed(2)),
    ttsEngine: personalization.ttsEngine,
    humanWarmth: personalization.humanWarmth,
    presenceClarity: personalization.presenceClarity,
    naturalFillers: personalization.naturalFillers,
  };
}
