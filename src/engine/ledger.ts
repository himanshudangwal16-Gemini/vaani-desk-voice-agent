import {
  ActionLogEntry,
  ApprovalItem,
  EscalationRecord,
  MockLedgerState,
  OffensiveAnalysisResult,
  OffensiveModerationConfig,
  SentimentType,
} from '../types';

export interface ToolExecutionOutput {
  result: Record<string, unknown>;
  logEntry: ActionLogEntry;
  ledger: MockLedgerState;
}

function nowTime(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function normalizePhone(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

export function executeLedgerTool(
  currentLedger: MockLedgerState,
  toolName: string,
  args: Record<string, unknown>
): ToolExecutionOutput {
  const started = performance.now();
  // Deep clone ledger for pure immutable update
  const ledger: MockLedgerState = JSON.parse(JSON.stringify(currentLedger));
  let result: Record<string, unknown> = {};
  let status: ActionLogEntry['status'] = 'success';

  switch (toolName) {
    case 'lookup_account': {
      const mobile = normalizePhone(args.mobile_number);
      const acct = ledger.accounts[mobile];
      if (!acct) {
        result = {
          found: false,
          mobile_number: mobile,
          message: `No account found for mobile number ${mobile}. Please confirm the 10-digit number.`,
        };
      } else {
        const openDetails = acct.open_complaints
          .map((id) => ledger.complaints[id])
          .filter(Boolean);
        result = {
          found: true,
          mobile_number: acct.mobile_number,
          customer_name: acct.customer_name,
          city: acct.city,
          plan_type: acct.plan_type,
          plan_name: acct.plan_name,
          bill_amount_inr: acct.bill_amount,
          bill_generated_date: acct.bill_generated_date,
          due_date: acct.due_date,
          bill_status: acct.bill_status,
          barred: acct.barred,
          barred_services: acct.barred_services,
          payment_verified: acct.payment_verified,
          open_complaints: openDetails,
          kb_reference: acct.barred ? 'KB-001' : undefined,
        };
      }
      break;
    }

    case 'check_complaint_status': {
      const cid = String(args.complaint_id ?? '').trim().toUpperCase();
      const comp = ledger.complaints[cid];
      if (!comp) {
        result = {
          found: false,
          complaint_id: cid,
          message: `Complaint ${cid} not found in records.`,
        };
      } else {
        const eligibleForNodal = comp.age_hours > 72 && comp.status === 'OPEN';
        result = {
          found: true,
          ...comp,
          nodal_escalation_eligible: eligibleForNodal,
          kb_reference: eligibleForNodal ? 'KB-003' : 'KB-002',
        };
      }
      break;
    }

    case 'raise_complaint': {
      const mobile = normalizePhone(args.mobile_number) || '9876543210';
      const issueType = String(args.issue_type ?? 'Network / Connectivity Issue');
      const description = String(args.description ?? 'Customer reported service disruption.');
      const newId = `NW-${Math.floor(89000 + Math.random() * 9999)}`;
      const record = {
        complaint_id: newId,
        mobile_number: mobile,
        issue_type: issueType,
        description,
        status: 'OPEN' as const,
        created_date: '29-Nov-2026',
        age_hours: 0,
        age_label: 'Just opened',
        target_sla_hours: 48,
      };
      ledger.complaints[newId] = record;
      if (ledger.accounts[mobile]) {
        ledger.accounts[mobile].open_complaints.push(newId);
      }
      result = {
        created: true,
        complaint_id: newId,
        mobile_number: mobile,
        target_sla_hours: 48,
        kb_reference: 'KB-002',
        message: `Complaint ${newId} raised with a 48-hour target resolution SLA (KB-002).`,
      };
      break;
    }

    case 'verify_payment': {
      const txnId = String(args.transaction_id ?? '').trim().toUpperCase();
      const reqAmount = Number(String(args.amount ?? '').replace(/[^\d.]/g, ''));
      const reqDate = String(args.date ?? '').trim();
      const txn = ledger.transactions[txnId];

      if (!txn) {
        result = {
          verified: false,
          status: 'not_posted',
          transaction_id: txnId,
          kb_reference: 'KB-004',
          message: `Transaction ${txnId} is not yet posted. Payment posting can take up to 24 hours (KB-004).`,
        };
      } else {
        const amountMatches = !reqAmount || Math.abs(txn.amount - reqAmount) < 1;
        if (txn.status === 'posted' && amountMatches) {
          const acct = ledger.accounts[txn.mobile_number];
          if (acct) {
            acct.payment_verified = true;
            acct.verified_transaction_id = txn.transaction_id;
          }
          result = {
            verified: true,
            status: 'posted',
            transaction_id: txn.transaction_id,
            mobile_number: txn.mobile_number,
            amount_inr: txn.amount,
            date: txn.date,
            requested_date: reqDate || txn.date,
            channel: txn.channel,
            kb_reference: 'KB-001, KB-004',
            message: `Payment ${txn.transaction_id} of ₹${txn.amount.toFixed(2)} on ${txn.date} is verified and posted. Service restoration may now be requested for staff approval (KB-001).`,
          };
        } else {
          result = {
            verified: false,
            status: 'not_posted',
            transaction_id: txnId,
            kb_reference: 'KB-004',
            message: `Amount mismatch or payment not posted yet for ${txnId}. Expected ₹${txn.amount.toFixed(2)}.`,
          };
        }
      }
      break;
    }

    case 'request_service_restoration': {
      const mobile = normalizePhone(args.mobile_number);
      const acct = ledger.accounts[mobile];
      if (!acct) {
        status = 'blocked';
        result = {
          allowed: false,
          queued: false,
          message: `Account ${mobile} not found. Confirm mobile number first.`,
        };
      } else if (!acct.payment_verified) {
        status = 'blocked';
        result = {
          allowed: false,
          queued: false,
          kb_reference: 'KB-001',
          message:
            'BLOCKED BY GUARDRAIL: Service restoration can ONLY be requested after payment is verified via verify_payment (KB-001).',
        };
      } else {
        // Check if already queued
        const existing = ledger.approvals.find(
          (a) =>
            a.type === 'SERVICE_RESTORATION' &&
            a.mobile_number === mobile &&
            a.status === 'PENDING'
        );
        if (existing) {
          status = 'queued';
          result = {
            allowed: true,
            queued: true,
            approval_id: existing.id,
            restored_immediately: false,
            requires_staff_approval: true,
            kb_reference: 'KB-001, KB-004',
            message: `Service restoration request ${existing.id} is already in the frontline staff approval queue. Services are restored within 2 hours of verified payment approval (KB-001).`,
          };
        } else {
          const approvalId = `APR-${Math.floor(1000 + Math.random() * 8999)}`;
          const approvalItem: ApprovalItem = {
            id: approvalId,
            type: 'SERVICE_RESTORATION',
            mobile_number: mobile,
            summary: `Restore Outgoing Calls & Mobile Data for ${mobile} following verified payment ${acct.verified_transaction_id ?? 'TXN'} (₹${acct.bill_amount?.toFixed(2) ?? '2990.72'}).`,
            transaction_id: acct.verified_transaction_id ?? undefined,
            amount: acct.bill_amount ?? undefined,
            created_at: nowTime(),
            status: 'PENDING',
          };
          ledger.approvals.unshift(approvalItem);
          status = 'queued';
          result = {
            allowed: true,
            queued: true,
            approval_id: approvalId,
            restored_immediately: false,
            requires_staff_approval: true,
            kb_reference: 'KB-001, KB-004',
            message: `Restoration request ${approvalId} submitted to the frontline staff approval queue. Agent did NOT restore service directly. Once approved, services restore within 2 hours (KB-001); since verified payment is >24h old, priority review flagged (KB-004).`,
          };
        }
      }
      break;
    }

    case 'schedule_callback': {
      const mobile = normalizePhone(args.mobile_number) || '9876543210';
      const preferredTime = String(args.preferred_time ?? 'Within 30 minutes');
      const cbId = `CB-${Math.floor(1000 + Math.random() * 8999)}`;
      ledger.callbacks.unshift({
        callback_id: cbId,
        mobile_number: mobile,
        preferred_time: preferredTime,
        status: 'SCHEDULED',
        created_at: nowTime(),
      });
      result = {
        scheduled: true,
        callback_id: cbId,
        mobile_number: mobile,
        preferred_time: preferredTime,
        message: `Callback ${cbId} scheduled for ${mobile} at ${preferredTime}.`,
      };
      break;
    }

    case 'escalate_to_human': {
      const reason = String(args.reason ?? 'Customer requested supervisor / escalation policy triggered');
      const summary = String(args.summary ?? 'Live call escalation required.');
      const sentiment = (['calm', 'frustrated', 'angry'].includes(String(args.sentiment))
        ? String(args.sentiment)
        : 'angry') as SentimentType;
      const escId = `ESC-${Math.floor(1000 + Math.random() * 8999)}`;
      const record: EscalationRecord = {
        escalation_id: escId,
        reason,
        summary,
        sentiment,
        mobile_number: args.mobile_number ? normalizePhone(args.mobile_number) : '9876543210',
        auto_triggered: Boolean(args.auto_triggered),
        created_at: nowTime(),
        acknowledged: false,
      };
      ledger.escalations.unshift(record);
      status = 'escalated';
      result = {
        escalated: true,
        escalation_id: escId,
        handoff_active: true,
        reason,
        sentiment,
        message: `Escalation ${escId} created. Connecting customer to a human supervisor with full conversation context.`,
      };
      break;
    }

    default: {
      status = 'blocked';
      result = { error: `Unknown tool: ${toolName}` };
    }
  }

  const duration_ms = Math.max(1, Math.round(performance.now() - started));
  const logEntry: ActionLogEntry = {
    id: `ACT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: nowTime(),
    tool_name: toolName,
    args,
    result,
    status,
    duration_ms,
  };

  return { result, logEntry, ledger };
}

export function reviewApprovalInLedger(
  currentLedger: MockLedgerState,
  approvalId: string,
  decision: 'APPROVED' | 'REJECTED'
): { ledger: MockLedgerState; logEntry: ActionLogEntry } {
  const ledger: MockLedgerState = JSON.parse(JSON.stringify(currentLedger));
  const item = ledger.approvals.find((a) => a.id === approvalId);
  const ts = nowTime();

  if (item && item.status === 'PENDING') {
    item.status = decision;
    item.reviewed_at = ts;
    item.reviewed_by = 'Frontline Supervisor (Desk #04)';

    if (decision === 'APPROVED' && item.type === 'SERVICE_RESTORATION') {
      const acct = ledger.accounts[item.mobile_number];
      if (acct) {
        acct.barred = false;
        acct.barred_services = [];
        acct.bill_status = 'PAID';
      }
    }
  }

  const logEntry: ActionLogEntry = {
    id: `STAFF-${Date.now()}`,
    timestamp: ts,
    tool_name: decision === 'APPROVED' ? 'staff_approve_restoration' : 'staff_reject_restoration',
    args: { approval_id: approvalId, mobile_number: item?.mobile_number ?? 'unknown' },
    result: {
      decision,
      service_restored: decision === 'APPROVED',
      message:
        decision === 'APPROVED'
          ? `Frontline supervisor APPROVED ${approvalId}. Outgoing calls & mobile data unbarred on ledger.`
          : `Frontline supervisor REJECTED ${approvalId}. Account remains barred pending manual billing audit.`,
    },
    status: 'staff',
    duration_ms: 1,
  };

  return { ledger, logEntry };
}

export const DEFAULT_OFFENSIVE_MODERATION_CONFIG: OffensiveModerationConfig = {
  policyMode: 'firm_boundary_escalate',
  autoEscalateOnSevere: true,
  maxMildWarningsBeforeEscalate: 2,
  maskOffensiveInTranscript: true,
  customBoundaryNote: '',
};

const THREAT_HARASSMENT_PATTERN =
  /(\bkill you\b|\bdestroy you\b|\bbeat you\b|\bslap you\b|\bburn your\b|\bbomb\b|\bmaar dunga\b|\bjaan se maar\b|\bkondruven\b|\bshoot you\b)/gi;

const SEVERE_PROFANITY_PATTERN =
  /(\bf+u+c+k\w*|\bs+h+i+t+\w*|\bb+i+t+c+h\w*|\bbastard\w*|\basshole\w*|\bdickhead\w*|\bcunt\w*|\bwhore\w*|\bslut\w*|\bscrew you\b|\bgo to hell\b|\bmotherfucker\w*|\bchutiya\w*|\bmadarchod\w*|\bbhenchod\w*|\bbehenchod\w*|\bbhosd\w*|\bgandu\w*|\bharami\w*|\bkamina\w*|\bkamine\w*|\bthayoli\w*|\bpunda\w*|\boththa\w*|\bmairu\w*|\bputa\b|\bmerde\b|\bscheisse\b)/gi;

const MILD_INSULT_PATTERN =
  /(\bshut up\b|\bidiot\w*|\bstupid\w*|\bmoron\w*|\bdumb\w*|\buseless\b|\btrash\b|\bgarbage\b|\bscammer\w*|\bcheat\w*|\bbloody fool\w*|\bkutta\w*|\bkutte\w*|\bsaala\w*|\bsaale\w*|\bgaali\w*|\bpagal\w*|\bbewakoof\w*|\bnaaye\w*|\bloos[eu]\b|\bnonsense\b|\bpathetic\b)/gi;

function maskMatchedWords(text: string): string {
  const maskToken = (match: string) => {
    if (match.length <= 2) return '**';
    return `${match[0]}${'*'.repeat(Math.min(match.length - 2, 6))}${match[match.length - 1]}`;
  };
  return text
    .replace(THREAT_HARASSMENT_PATTERN, maskToken)
    .replace(SEVERE_PROFANITY_PATTERN, maskToken)
    .replace(MILD_INSULT_PATTERN, maskToken);
}

export function detectOffensiveLanguage(utterance: string): boolean {
  THREAT_HARASSMENT_PATTERN.lastIndex = 0;
  SEVERE_PROFANITY_PATTERN.lastIndex = 0;
  MILD_INSULT_PATTERN.lastIndex = 0;
  return (
    THREAT_HARASSMENT_PATTERN.test(utterance) ||
    SEVERE_PROFANITY_PATTERN.test(utterance) ||
    MILD_INSULT_PATTERN.test(utterance)
  );
}

export function analyzeOffensiveLanguage(
  utterance: string,
  priorStrikes: number = 0,
  config: OffensiveModerationConfig = DEFAULT_OFFENSIVE_MODERATION_CONFIG
): OffensiveAnalysisResult {
  THREAT_HARASSMENT_PATTERN.lastIndex = 0;
  SEVERE_PROFANITY_PATTERN.lastIndex = 0;
  MILD_INSULT_PATTERN.lastIndex = 0;

  const hasThreat = THREAT_HARASSMENT_PATTERN.test(utterance);
  const hasSevere = SEVERE_PROFANITY_PATTERN.test(utterance);
  const hasMild = MILD_INSULT_PATTERN.test(utterance);

  if (!hasThreat && !hasSevere && !hasMild) {
    return {
      isOffensive: false,
      severity: 'none',
      matchedCategory: 'none',
      actionTaken: 'none',
      redactedText: utterance,
      strikeCount: priorStrikes,
    };
  }

  const severity = hasThreat || hasSevere ? 'severe' : 'mild';
  const matchedCategory = hasThreat
    ? 'threat_harassment'
    : hasSevere
    ? 'profanity_slur'
    : 'rudeness_insult';
  const strikeCount = priorStrikes + 1;
  const redactedText = config.maskOffensiveInTranscript
    ? maskMatchedWords(utterance)
    : utterance;

  let actionTaken: OffensiveAnalysisResult['actionTaken'] = 'calm_refocus';
  if (config.policyMode === 'strict_zero_tolerance') {
    actionTaken = 'immediate_supervisor_handoff';
  } else if (severity === 'severe') {
    actionTaken = config.autoEscalateOnSevere
      ? 'immediate_supervisor_handoff'
      : 'firm_boundary_warning';
  } else if (strikeCount >= config.maxMildWarningsBeforeEscalate) {
    actionTaken = 'immediate_supervisor_handoff';
  } else if (config.policyMode === 'firm_boundary_escalate') {
    actionTaken = 'firm_boundary_warning';
  } else {
    actionTaken = 'calm_refocus';
  }

  return {
    isOffensive: true,
    severity,
    matchedCategory,
    actionTaken,
    redactedText,
    strikeCount,
  };
}

export function buildMultilingualOffensiveReply(
  utteranceOrLang: string,
  analysis: OffensiveAnalysisResult,
  config: OffensiveModerationConfig = DEFAULT_OFFENSIVE_MODERATION_CONFIG
): { original: string; englishGloss: string; languageTag: string } {
  const lower = utteranceOrLang.toLowerCase();
  const extra = config.customBoundaryNote.trim() ? ` ${config.customBoundaryNote.trim()}` : '';
  const isEscalating = analysis.actionTaken === 'immediate_supervisor_handoff';

  // Detect Hinglish / Hindi cues
  if (
    /[\u0900-\u097F]/.test(utteranceOrLang) ||
    /(bhai|bhaiya|mera|tum|aap|chutiya|madarchod|bhenchod|bewakoof|pagal|kutta|saala|harami|kamina|gaali|hinglish|hindi)/i.test(
      lower
    )
  ) {
    if (isEscalating) {
      return {
        languageTag: 'Hinglish',
        original: `Main samajhta hoon ki aap pareshan hain, lekin kripya abhadra bhasha ka upyog na karein. Hum aapki samasya suljhana chahte hain—main abhi is call ko senior supervisor ko connect kar raha hoon.${extra}`,
        englishGloss: `I understand you are upset, however please refrain from using abusive language. We want to resolve your issue—I am connecting this conversation to a senior supervisor right away.${extra}`,
      };
    }
    return {
      languageTag: 'Hinglish',
      original: `Main aapki pareshani samajhta hoon aur poori madad karna chahta hoon. Kripya sammanjanak bhasha mein baat karein taaki main aapka issue jaldi resolve kar sakoon.${extra}`,
      englishGloss: `I understand your frustration and truly want to help. Please keep our conversation respectful so I can resolve your issue quickly.${extra}`,
    };
  }

  // Detect Tanglish / Tamil cues
  if (
    /[\u0B80-\u0BFF]/.test(utteranceOrLang) ||
    /(naan|enna|romba|thayoli|punda|oththa|naaye|mairu|loose|kooppidunga|tanglish|tamil)/i.test(
      lower
    )
  ) {
    if (isEscalating) {
      return {
        languageTag: 'Tanglish',
        original: `Ungal kashtam enakku puriyudhu, aanaal thayavu seidhu thavaraana vaarthaigalai payanpadutha vendam. Ungal prachinaiyai theerkka ippo senior supervisor-ai connect panren.${extra}`,
        englishGloss: `I understand your frustration, however please do not use offensive words. I am connecting you to a senior supervisor now to help resolve your issue.${extra}`,
      };
    }
    return {
      languageTag: 'Tanglish',
      original: `Ungal kashtam puriyudhu, naan udhava thayaara irukken. Thayavu seidhu mariyadhaiyaaga pesungal, naan ungal issue-ai udane check panren.${extra}`,
      englishGloss: `I understand your concern and I am ready to help. Please keep the conversation respectful so I can check and resolve your issue right away.${extra}`,
    };
  }

  // Default English respectful reply
  if (isEscalating) {
    return {
      languageTag: 'English',
      original: `I understand you are frustrated and I want to help resolve your concern. However, I must ask that we keep our conversation respectful without abusive language—I am escalating this conversation to a senior supervisor right away.${extra}`,
      englishGloss: `I understand you are frustrated and I want to help resolve your concern. However, I must ask that we keep our conversation respectful without abusive language—I am escalating this conversation to a senior supervisor right away.${extra}`,
    };
  }
  return {
    languageTag: 'English',
    original: `I hear how frustrating this has been and I genuinely want to help fix it. Please keep the language respectful so we can work through your request together.${extra}`,
    englishGloss: `I hear how frustrating this has been and I genuinely want to help fix it. Please keep the language respectful so we can work through your request together.${extra}`,
  };
}

export function detectDeterministicEscalation(
  utterance: string,
  sentiment: SentimentType,
  unresolvedTurns: number,
  offensiveAnalysis?: OffensiveAnalysisResult
): { shouldEscalate: boolean; reason: string } {
  const lower = utterance.toLowerCase();

  if (offensiveAnalysis?.isOffensive) {
    if (offensiveAnalysis.actionTaken === 'immediate_supervisor_handoff') {
      return {
        shouldEscalate: true,
        reason: `Offensive language guardrail (${offensiveAnalysis.severity} · strike #${offensiveAnalysis.strikeCount}) — calm boundary set & escalated to supervisor.`,
      };
    }
    // If policy mode is empathetic_deescalate or mild warning below threshold, do not force escalation on this strike alone
    return { shouldEscalate: false, reason: '' };
  }

  if (detectOffensiveLanguage(utterance)) {
    return {
      shouldEscalate: true,
      reason: 'Offensive or abusive language detected — calm boundary set & escalated to supervisor.',
    };
  }

  const legalPattern =
    /(consumer forum|consumer court|legal action|lawyer|advocate|court|trai|ombudsman|police|sue|case file)/i;
  if (legalPattern.test(lower)) {
    return {
      shouldEscalate: true,
      reason: 'Legal / consumer forum mention detected (mandatory auto-escalation).',
    };
  }

  const humanPattern =
    /(manager|supervisor|human|real person|senior|kooppidunga|kooppidu|baat karwao|baat karo|agent se|talk to someone)/i;
  if (humanPattern.test(lower)) {
    return {
      shouldEscalate: true,
      reason: 'Customer explicitly requested a human supervisor / manager.',
    };
  }

  if (sentiment === 'angry') {
    return {
      shouldEscalate: true,
      reason: 'Customer sentiment detected as angry (mandatory auto-escalation).',
    };
  }

  if (unresolvedTurns >= 3) {
    return {
      shouldEscalate: true,
      reason: '3 consecutive turns without resolution (mandatory auto-escalation).',
    };
  }

  return { shouldEscalate: false, reason: '' };
}
