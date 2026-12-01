export type IntentType =
  | 'complaint'
  | 'status_check'
  | 'payment_query'
  | 'barring_issue'
  | 'human_request'
  | 'feedback'
  | 'general';

export type SentimentType = 'calm' | 'frustrated' | 'angry';

export type VoiceMode = 'live' | 'speech_fallback';

export type NavTab = 'studio3d' | 'console' | 'impact' | 'ledger' | 'kb';

export interface KnowledgeItem {
  id: string;
  title: string;
  content: string;
  category: string;
}

export interface AccountRecord {
  mobile_number: string;
  customer_name: string;
  city: string;
  plan_type: 'postpaid' | 'prepaid';
  plan_name: string;
  bill_amount: number | null;
  bill_generated_date: string | null;
  due_date: string | null;
  bill_status: 'OVERDUE' | 'PAID' | 'ACTIVE';
  barred: boolean;
  barred_services: string[];
  open_complaints: string[];
  payment_verified: boolean;
  verified_transaction_id: string | null;
}

export interface ComplaintRecord {
  complaint_id: string;
  mobile_number: string;
  issue_type: string;
  description: string;
  status: 'OPEN' | 'ESCALATED_NODAL' | 'RESOLVED';
  created_date: string;
  age_hours: number;
  age_label: string;
  target_sla_hours: number;
}

export interface TransactionRecord {
  transaction_id: string;
  mobile_number: string;
  amount: number;
  date: string;
  channel: string;
  status: 'posted' | 'not_posted';
}

export interface CallbackRecord {
  callback_id: string;
  mobile_number: string;
  preferred_time: string;
  status: 'SCHEDULED' | 'COMPLETED';
  created_at: string;
}

export interface ApprovalItem {
  id: string;
  type: 'SERVICE_RESTORATION' | 'ESCALATION_HANDOFF';
  mobile_number: string;
  summary: string;
  transaction_id?: string;
  amount?: number;
  created_at: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewed_at?: string;
  reviewed_by?: string;
}

export interface EscalationRecord {
  escalation_id: string;
  reason: string;
  summary: string;
  sentiment: SentimentType;
  mobile_number?: string;
  auto_triggered: boolean;
  created_at: string;
  acknowledged: boolean;
}

export interface MockLedgerState {
  accounts: Record<string, AccountRecord>;
  complaints: Record<string, ComplaintRecord>;
  transactions: Record<string, TransactionRecord>;
  callbacks: CallbackRecord[];
  approvals: ApprovalItem[];
  escalations: EscalationRecord[];
}

export interface ExtractedEntities {
  mobile_number: string | null;
  complaint_id: string | null;
  amount: string | null;
  date: string | null;
  transaction_id: string | null;
  location: string | null;
}

export interface ActionLogEntry {
  id: string;
  timestamp: string;
  tool_name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
  status: 'success' | 'blocked' | 'queued' | 'escalated' | 'staff';
  duration_ms: number;
}

export interface LatencyRecord {
  turn_number: number;
  label: string;
  mode: VoiceMode;
  ttfr_ms: number;
  total_ms: number;
  barge_in: boolean;
  noisy?: boolean;
  environment?: string;
  timestamp: string;
}

export interface CrmApiStatus {
  connected: boolean;
  mode: 'external_crm' | 'serverless_rest' | 'local_fallback';
  endpoint: string;
  last_latency_ms: number | null;
  last_checked_at: string | null;
  total_api_calls: number;
}

export interface FcrSessionRecord {
  session_id: string;
  mobile_number: string;
  outcome: 'resolved_first_contact' | 'pending_staff_approval' | 'escalated_human' | 'repeat_contact';
  turns: number;
  noisy: boolean;
  avg_ttfr_ms: number;
  timestamp: string;
}

export interface FcrMetricsState {
  totalContacts: number;
  firstContactResolved: number;
  pendingStaffApproval: number;
  escalatedToHuman: number;
  repeatContacts: number;
  recentSessions: FcrSessionRecord[];
}

export interface NoiseBenchmarkResult {
  ran_at: string;
  quiet_avg_ttfr_ms: number;
  noise_avg_ttfr_ms: number;
  noise_p95_ttfr_ms: number;
  noise_avg_total_ms: number;
  sub_second_passed: boolean;
  turns_tested: number;
}

export type VoiceTonePreset =
  | 'persona_default'
  | 'warm_empathetic'
  | 'crisp_professional'
  | 'calm_deescalation'
  | 'friendly_conversational'
  | 'energetic_field';

export type VoiceTtsEngine = 'lite' | 'studio';
export type BreathCadence = 'natural' | 'conversational' | 'crisp';

export interface VoicePersonalization {
  tonePreset: VoiceTonePreset;
  ttsEngine: VoiceTtsEngine;
  speakingRate: number;
  pitchOffset: number;
  warmthLevel: 'subtle' | 'balanced' | 'expressive';
  humanWarmth: number;
  presenceClarity: number;
  breathinessAndPauses: BreathCadence;
  naturalFillers: boolean;
  autoAdaptToSentiment: boolean;
  customStylePrompt: string;
}

export type OffensivePolicyMode =
  | 'empathetic_deescalate'
  | 'firm_boundary_escalate'
  | 'strict_zero_tolerance';

export type OffensiveSeverity = 'none' | 'mild' | 'severe';

export interface OffensiveModerationConfig {
  policyMode: OffensivePolicyMode;
  autoEscalateOnSevere: boolean;
  maxMildWarningsBeforeEscalate: number;
  maskOffensiveInTranscript: boolean;
  customBoundaryNote: string;
}

export interface OffensiveAnalysisResult {
  isOffensive: boolean;
  severity: OffensiveSeverity;
  matchedCategory: 'none' | 'rudeness_insult' | 'profanity_slur' | 'threat_harassment';
  actionTaken:
    | 'none'
    | 'calm_refocus'
    | 'firm_boundary_warning'
    | 'immediate_supervisor_handoff';
  redactedText: string;
  strikeCount: number;
}

export interface TranscriptionRecord {
  text: string;
  model: string;
  latency_ms: number;
  duration_sec: number;
  timestamp: string;
}

export interface TranscriptEntry {
  id: string;
  turn_number: number;
  role: 'customer' | 'agent' | 'staff' | 'system';
  original_text: string;
  english_gloss: string;
  language_tag: string;
  timestamp: string;
  barge_in?: boolean;
  transcribed_via?: string;
  moderation_tag?: string;
  kb_citations?: string[];
  ttfr_ms?: number;
  total_ms?: number;
}

export interface AgentAssistData {
  suggested_next_steps: string[];
  suggested_script: string;
  suggested_script_gloss: string;
  active_checklist_ids: string[];
}

export interface LiveUnderstanding {
  intent: IntentType;
  sentiment: SentimentType;
  sentiment_history: SentimentType[];
  entities: ExtractedEntities;
  kb_citations: string[];
  unresolved_turns: number;
  offensive_strikes: number;
  last_moderation?: OffensiveAnalysisResult | null;
  detected_language: string;
  assist: AgentAssistData;
}

export interface PostCallSummary {
  generated_at: string;
  top_complaint_themes: string[];
  sentiment_trend: string;
  resolution_status: string;
  suggested_faq: Array<{
    question: string;
    answer: string;
    kb_ref: string;
  }>;
}

export interface ImpactAssumptions {
  costPerHumanCall: number;
  costPerAgentInteraction: number;
  agentResolutionSharePct: number;
  callsPerDay: number;
}
