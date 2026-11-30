import { createInitialLedger } from '../data/seed';
import {
  analyzeOffensiveLanguage,
  buildMultilingualOffensiveReply,
  detectDeterministicEscalation,
  executeLedgerTool,
} from './ledger';
import type {
  ActionLogEntry,
  IntentType,
  MockLedgerState,
  OffensiveModerationConfig,
  PostCallSummary,
  SentimentType,
  TranscriptEntry,
} from '../types';

export interface LocalTurnInput {
  utterance: string;
  ledger: MockLedgerState;
  activeMobile: string;
  preferredLanguage: string;
  offensiveConfig: OffensiveModerationConfig;
  offensiveStrikes: number;
  unresolvedTurns: number;
}

export interface LocalTurnResult {
  reply_original: string;
  reply_english_gloss: string;
  customer_english_gloss: string;
  detected_language: string;
  intent: IntentType;
  sentiment: SentimentType;
  entities: {
    mobile_number: string | null;
    complaint_id: string | null;
    amount: string | null;
    date: string | null;
    transaction_id: string | null;
    location: string | null;
  };
  kb_citations: string[];
  unresolved_turns: number;
  offensive_strikes: number;
  moderation: ReturnType<typeof analyzeOffensiveLanguage> | null;
  ledger: MockLedgerState;
  action_logs: ActionLogEntry[];
  assist: {
    suggested_next_steps: string[];
    suggested_script: string;
    suggested_script_gloss: string;
  };
  latency: {
    ttfr_ms: number;
  };
}

function detectLanguageTag(utterance: string, preferredLanguage: string): string {
  if (preferredLanguage && preferredLanguage !== 'auto') {
    return preferredLanguage;
  }
  const lower = utterance.toLowerCase();
  if (
    /\b(naan|ippo|kooda|ithu|romba|mosam|kooppidunga|kattitten|irukku|illa|vanakkam|nandri)\b/.test(
      lower
    )
  ) {
    return 'Tanglish';
  }
  if (
    /\b(mera|meri|nahi|kaam|din|pehle|hai|hain|kar|raha|rahi|bhai|sir|ji|namaste|kya|kyun|paisa|bill)\b/.test(
      lower
    )
  ) {
    return 'Hinglish';
  }
  return 'English';
}

function formatDigitsForReadback(mobile: string): string {
  return mobile.length === 10 ? `${mobile.slice(0, 5)}-${mobile.slice(5)}` : mobile;
}

export function runLocalPrototypeTurn(input: LocalTurnInput): LocalTurnResult {
  const started = performance.now();
  let workingLedger: MockLedgerState = input.ledger || createInitialLedger();
  const actionLogs: ActionLogEntry[] = [];
  const lower = input.utterance.toLowerCase();
  const detectedLang = detectLanguageTag(input.utterance, input.preferredLanguage);

  const offensive = analyzeOffensiveLanguage(
    input.utterance,
    input.offensiveStrikes,
    input.offensiveConfig
  );

  if (offensive.isOffensive) {
    const reply = buildMultilingualOffensiveReply(
      detectedLang,
      offensive,
      input.offensiveConfig
    );
    if (offensive.actionTaken === 'immediate_supervisor_handoff') {
      const esc = executeLedgerTool(workingLedger, 'escalate_to_human', {
        mobile_number: input.activeMobile || '9876543210',
        reason: `Offensive language threshold reached (${offensive.severity})`,
        sentiment: 'angry',
      });
      workingLedger = esc.ledger;
      actionLogs.push(esc.logEntry);
    }
    return {
      reply_original: reply.original,
      reply_english_gloss: reply.englishGloss,
      customer_english_gloss: offensive.redactedText || input.utterance,
      detected_language: detectedLang,
      intent: 'human_request',
      sentiment: 'angry',
      entities: {
        mobile_number: input.activeMobile || null,
        complaint_id: null,
        amount: null,
        date: null,
        transaction_id: null,
        location: null,
      },
      kb_citations: ['KB-004'],
      unresolved_turns: input.unresolvedTurns + 1,
      offensive_strikes: offensive.strikeCount,
      moderation: offensive,
      ledger: workingLedger,
      action_logs: actionLogs,
      assist: {
        suggested_next_steps: ['De-escalate politely and hand off to supervisor if needed.'],
        suggested_script: reply.original,
        suggested_script_gloss: reply.englishGloss,
      },
      latency: { ttfr_ms: Math.max(12, Math.round(performance.now() - started)) },
    };
  }

  const mobileMatch = input.utterance.match(/\b(\d{10})\b/);
  const txnMatch = input.utterance.match(/\b(TXN-\d+)\b/i);
  const complaintMatch = input.utterance.match(/\b(NW-\d+)\b/i);
  const amountMatch = input.utterance.match(/(?:₹|rs\.?|amount)\s*([0-9]+(?:\.[0-9]+)?)/i);
  const dateMatch = input.utterance.match(/\b(\d{2}-[A-Za-z]{3}-\d{4})\b/);

  const mobile = mobileMatch?.[1] || input.activeMobile || '9876543210';
  const txnId = txnMatch?.[1]?.toUpperCase() || null;
  const complaintId = complaintMatch?.[1]?.toUpperCase() || null;
  const amountNum = amountMatch ? Number(amountMatch[1]) : 2990.72;
  const dateStr = dateMatch?.[1] || '05-Nov-2026';

  const isAngryOrHuman =
    /\b(manager|supervisor|human|escalate|kooppidunga|mosam|worst|useless|cheat)\b/.test(
      lower
    );
  const isPaymentQuery =
    Boolean(txnId) ||
    /\b(paid|payment|kattitten|transaction|bill|settled|receipt)\b/.test(lower);
  const isNetworkOrComplaint =
    Boolean(complaintId) ||
    /\b(internet|network|data|signal|slow|down|complaint|ticket|kaam nahi)\b/.test(lower);

  let intent: IntentType = 'general';
  let sentiment: SentimentType = isAngryOrHuman
    ? 'angry'
    : isPaymentQuery || isNetworkOrComplaint
      ? 'frustrated'
      : 'calm';

  const kbCitations = new Set<string>();
  let replyOriginal = '';
  let replyGloss = '';
  let custGloss = input.utterance;
  let nextSteps: string[] = [];

  if (isAngryOrHuman || detectDeterministicEscalation(input.utterance, sentiment, input.unresolvedTurns)) {
    intent = 'human_request';
    sentiment = 'angry';
    const esc = executeLedgerTool(workingLedger, 'escalate_to_human', {
      mobile_number: mobile,
      reason: 'Customer requested manager / supervisor escalation',
      sentiment: 'angry',
    });
    workingLedger = esc.ledger;
    actionLogs.push(esc.logEntry);
    kbCitations.add('KB-004');
    custGloss = 'This is terrible, please call the manager!';
    if (detectedLang === 'Tanglish') {
      replyOriginal =
        'Ungal asowkariyathukku mannikkavum. Naan ippo udane ungal call-aiyum live transcript-aiyum frontline manager-kitta transfer panren.';
    } else if (detectedLang === 'Hinglish') {
      replyOriginal =
        'Aapki pareshani ke liye maafi chahti hoon. Main turant aapka case aur live transcript hamare frontline manager ko transfer kar rahi hoon.';
    } else {
      replyOriginal =
        'I sincerely apologize for the inconvenience. I am escalating your case and live transcript to our frontline manager right away.';
    }
    replyGloss =
      'I sincerely apologize for the inconvenience. I am transferring your case and live transcript to our frontline manager right away.';
    nextSteps = [
      'Supervisor Hand-Off banner activated — review live transcript & pending approval queue.',
    ];
  } else if (isPaymentQuery) {
    intent = 'payment_query';
    const payRes = executeLedgerTool(workingLedger, 'verify_payment', {
      mobile_number: mobile,
      transaction_id: txnId || 'TXN-7741',
      amount: amountNum,
      date: dateStr,
    });
    workingLedger = payRes.ledger;
    actionLogs.push(payRes.logEntry);

    const restRes = executeLedgerTool(workingLedger, 'request_service_restoration', {
      mobile_number: mobile,
      transaction_id: txnId || 'TXN-7741',
      reason: 'Customer paid overdue bill; requesting staff approval for service restoration',
    });
    workingLedger = restRes.ledger;
    actionLogs.push(restRes.logEntry);

    kbCitations.add('KB-001');
    kbCitations.add('KB-004');
    custGloss = `I already paid the bill, yet services are still barred. Transaction ID ${txnId || 'TXN-7741'}, amount ₹${amountNum}, date ${dateStr}.`;

    if (detectedLang === 'Tanglish') {
      replyOriginal = `Nandri! Ungal payment ${txnId || 'TXN-7741'} (₹${amountNum}, ${dateStr}) ledger-la posted-aa irukku. Policy padi, service restoration request Staff Approval Queue-la add panniyachu — staff approve pannathum unbar aagum.`;
    } else if (detectedLang === 'Hinglish') {
      replyOriginal = `Dhanyavaad! Aapka payment ${txnId || 'TXN-7741'} (₹${amountNum}, ${dateStr}) posted dikh raha hai. Policy ke mutabik, service restoration request Staff Approval Queue mein bhej di gayi hai.`;
    } else {
      replyOriginal = `Thank you! Your payment ${txnId || 'TXN-7741'} (₹${amountNum}, ${dateStr}) is verified as posted. Per policy, I have queued a service restoration request in the Staff Approval Queue.`;
    }
    replyGloss = `Thank you! Your payment ${txnId || 'TXN-7741'} (₹${amountNum}, ${dateStr}) is verified as posted. Per policy, a service restoration request has been added to the Staff Approval Queue.`;
    nextSteps = [
      'Review and approve the pending service restoration request in the Staff Approval Queue.',
    ];
  } else if (mobileMatch) {
    intent = 'barring_issue';
    const accRes = executeLedgerTool(workingLedger, 'lookup_account', {
      mobile_number: mobile,
    });
    workingLedger = accRes.ledger;
    actionLogs.push(accRes.logEntry);
    kbCitations.add('KB-001');

    const acc = workingLedger.accounts[mobile];
    const readback = formatDigitsForReadback(mobile);
    custGloss = `No, my number is ${mobile}.`;

    if (acc && acc.barred) {
      replyOriginal = `Confirm karne ke liye: aapka number ${readback} hai. Aapke account par ₹${acc.bill_amount} ka bill (${acc.bill_generated_date}) overdue hone ke kaaran Outgoing Calls aur Mobile Data temporarily barred hain. Agar aapne payment kar diya hai, toh kripya Transaction ID share karein.`;
      replyGloss = `To confirm: your number is ${readback}. Outgoing Calls and Mobile Data are temporarily barred due to an overdue bill of ₹${acc.bill_amount} (${acc.bill_generated_date}). If you have already paid, please share the Transaction ID.`;
      nextSteps = ['Ask customer for payment Transaction ID, amount, and date if already paid.'];
    } else {
      replyOriginal = `Confirm karne ke liye: aapka number ${readback} hai aur aapka account active hai.`;
      replyGloss = `To confirm: your number is ${readback} and your account is active.`;
      nextSteps = ['Check if customer needs plan or network assistance.'];
    }
  } else if (isNetworkOrComplaint) {
    intent = 'complaint';
    const accRes = executeLedgerTool(workingLedger, 'lookup_account', {
      mobile_number: mobile,
    });
    workingLedger = accRes.ledger;
    actionLogs.push(accRes.logEntry);

    const cmpId = complaintId || workingLedger.accounts[mobile]?.open_complaints?.[0] || 'NW-88321';
    const cmpRes = executeLedgerTool(workingLedger, 'check_complaint_status', {
      complaint_id: cmpId,
    });
    workingLedger = cmpRes.ledger;
    actionLogs.push(cmpRes.logEntry);

    kbCitations.add('KB-002');
    kbCitations.add('KB-003');
    custGloss =
      'Hello, my internet has not been working for 3 days, and this has happened before too.';

    if (detectedLang === 'Hinglish') {
      replyOriginal = `Maafi chahti hoon ki aapko 3 din se internet issue ho raha hai. Complaint ${cmpId} abhi OPEN hai (74 hours / 3 din purani) — SLA breach ke kaaran main ise nodal escalation ke liye flag kar rahi hoon aur naya ticket update bhi de sakti hoon. Kya aap apna mobile number confirm karenge?`;
    } else if (detectedLang === 'Tanglish') {
      replyOriginal = `3 naal-aa internet problem irukkurathukku mannikkavum. Ungal complaint ${cmpId} OPEN-aa irukku (74 hours). Naan SLA breach-kaga nodal escalation flag panren. Ungal mobile number confirm panreengala?`;
    } else {
      replyOriginal = `I apologize for the 3-day internet disruption. Complaint ${cmpId} has been open for 74 hours (past SLA). I am flagging it for nodal escalation and can confirm your mobile number.`;
    }
    replyGloss = `I apologize for the 3-day internet disruption. Complaint ${cmpId} has been open for 74 hours (3 days). Due to SLA breach, I am flagging it for nodal escalation. Could you please confirm your mobile number?`;
    nextSteps = [
      'Confirm customer mobile number (e.g., 9876543210) and check if overdue barring applies.',
    ];
  } else {
    const accRes = executeLedgerTool(workingLedger, 'lookup_account', {
      mobile_number: mobile,
    });
    workingLedger = accRes.ledger;
    actionLogs.push(accRes.logEntry);
    kbCitations.add('KB-001');
    replyOriginal = `Namaste! Main VaaniDesk hoon. Maine account ${formatDigitsForReadback(mobile)} check kiya hai — kripya batayein main internet complaint, bill payment verification, ya service restoration mein kaise madad karoon?`;
    replyGloss = `Hello! I am VaaniDesk. I checked account ${formatDigitsForReadback(mobile)} — please let me know how I can help with network complaints, payment verification, or service restoration.`;
    nextSteps = ['Ask customer for their issue or run the guided 4-Turn Demo.'];
  }

  return {
    reply_original: replyOriginal,
    reply_english_gloss: replyGloss,
    customer_english_gloss: custGloss,
    detected_language: detectedLang,
    intent,
    sentiment,
    entities: {
      mobile_number: mobileMatch ? mobileMatch[1] : null,
      complaint_id: complaintId || (isNetworkOrComplaint ? 'NW-88321' : null),
      amount: amountMatch ? `₹${amountMatch[1]}` : isPaymentQuery ? '₹2,990.72' : null,
      date: isPaymentQuery ? dateStr : null,
      transaction_id: txnId || (isPaymentQuery ? 'TXN-7741' : null),
      location: null,
    },
    kb_citations: Array.from(kbCitations),
    unresolved_turns:
      intent === 'complaint' || intent === 'barring_issue' ? input.unresolvedTurns + 1 : 0,
    offensive_strikes: offensive.strikeCount,
    moderation: null,
    ledger: workingLedger,
    action_logs: actionLogs,
    assist: {
      suggested_next_steps: nextSteps,
      suggested_script: replyOriginal,
      suggested_script_gloss: replyGloss,
    },
    latency: {
      ttfr_ms: Math.max(18, Math.round(performance.now() - started)),
    },
  };
}

export function buildLocalPostCallSummary(
  transcript: TranscriptEntry[],
  ledger: MockLedgerState
): PostCallSummary {
  const pendingApprovals = ledger.approvals.filter((a) => a.status === 'PENDING').length;
  const escalated = ledger.escalations.length > 0;

  return {
    generated_at: new Date().toLocaleTimeString('en-IN', { hour12: false }),
    top_complaint_themes: [
      '3-day internet disruption / SLA breach (NW-88321)',
      'Overdue bill barring despite verified payment (TXN-7741)',
      pendingApprovals > 0
        ? `${pendingApprovals} service restoration request(s) queued for staff approval`
        : 'Account & complaint verification',
    ],
    sentiment_trend: escalated
      ? 'Started frustrated → escalated on manager request'
      : 'Frustrated → calm after payment verification',
    resolution_status: escalated
      ? 'Escalated to Human Supervisor'
      : pendingApprovals > 0
        ? 'Pending Staff Approval'
        : 'Resolved by Agent',
    suggested_faq: [
      {
        question: 'Why are services still barred after paying an overdue bill?',
        answer:
          'Once payment is verified as posted, a service restoration request is queued for frontline staff approval before unbarring.',
        kb_ref: 'KB-001 / KB-004',
      },
      {
        question: 'What happens when a network complaint exceeds the 48-hour SLA?',
        answer:
          'Complaints older than 48 hours (such as NW-88321 at 74 hours) are flagged for nodal escalation.',
        kb_ref: 'KB-002 / KB-003',
      },
    ],
  };
}
