import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import {
  Content,
  FunctionDeclaration,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Part,
  ThinkingLevel,
  Type,
} from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { KNOWLEDGE_BASE, createInitialLedger } from './src/data/seed.ts';
import {
  analyzeOffensiveLanguage,
  buildMultilingualOffensiveReply,
  DEFAULT_OFFENSIVE_MODERATION_CONFIG,
  detectDeterministicEscalation,
  executeLedgerTool,
} from './src/engine/ledger.ts';
import {
  ActionLogEntry,
  MockLedgerState,
  OffensiveModerationConfig,
  SentimentType,
} from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getGenAIClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in the server environment. Please check Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const TELECOM_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'lookup_account',
    description:
      'Look up a telecom customer account by 10-digit mobile number. Returns plan type, bill amount, due date, bill status, barred status, barred services, and open complaints.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mobile_number: {
          type: Type.STRING,
          description: 'Customer 10-digit mobile number (e.g. 9876543210).',
        },
      },
      required: ['mobile_number'],
    },
  },
  {
    name: 'check_complaint_status',
    description:
      'Check the current status, age in hours/days, and nodal escalation eligibility of a complaint ID (e.g. NW-88321).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        complaint_id: {
          type: Type.STRING,
          description: 'Complaint ticket ID (e.g. NW-88321).',
        },
      },
      required: ['complaint_id'],
    },
  },
  {
    name: 'raise_complaint',
    description:
      'Raise a new network or service complaint ticket for a customer with a 48-hour SLA target (KB-002).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mobile_number: {
          type: Type.STRING,
          description: 'Customer 10-digit mobile number.',
        },
        issue_type: {
          type: Type.STRING,
          description: 'Category of issue (e.g. Network Congestion, Mobile Data Down, Billing Sync).',
        },
        description: {
          type: Type.STRING,
          description: 'Short description including location/time if available.',
        },
      },
      required: ['mobile_number', 'issue_type', 'description'],
    },
  },
  {
    name: 'verify_payment',
    description:
      'Verify whether a customer bill payment transaction has been posted to the billing ledger.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        transaction_id: {
          type: Type.STRING,
          description: 'Payment transaction reference ID (e.g. TXN-7741).',
        },
        amount: {
          type: Type.NUMBER,
          description: 'Payment amount in INR (e.g. 2990.72).',
        },
        date: {
          type: Type.STRING,
          description: 'Date of payment (e.g. 05-Nov-2026).',
        },
      },
      required: ['transaction_id', 'amount', 'date'],
    },
  },
  {
    name: 'request_service_restoration',
    description:
      'Submit a service restoration request to the frontline staff approval queue. Allowed ONLY after verify_payment confirms the payment is posted. Never restores service directly.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mobile_number: {
          type: Type.STRING,
          description: 'Customer 10-digit mobile number whose payment has been verified.',
        },
      },
      required: ['mobile_number'],
    },
  },
  {
    name: 'schedule_callback',
    description: 'Schedule a follow-up callback from a frontline store or call-centre agent.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mobile_number: {
          type: Type.STRING,
          description: 'Customer 10-digit mobile number.',
        },
        preferred_time: {
          type: Type.STRING,
          description: 'Preferred callback window (e.g. Today 5:00 PM).',
        },
      },
      required: ['mobile_number', 'preferred_time'],
    },
  },
  {
    name: 'escalate_to_human',
    description:
      'Escalate the call immediately to a human supervisor/manager with a summary and customer sentiment.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: {
          type: Type.STRING,
          description: 'Why the call is being escalated.',
        },
        summary: {
          type: Type.STRING,
          description: 'Concise hand-off summary for the human supervisor.',
        },
        sentiment: {
          type: Type.STRING,
          description: 'Current customer sentiment: calm, frustrated, or angry.',
        },
      },
      required: ['reason', 'summary', 'sentiment'],
    },
  },
];

const KB_CONTEXT_TEXT = KNOWLEDGE_BASE.map((k) => `${k.id}: ${k.content}`).join('\n');

function buildTextSystemInstruction(
  noiseEnabled: boolean,
  activeMobile: string,
  preferredLanguage: string = 'auto',
  frontlineRole: string = 'Site Operator (Storefront / Kiosk)',
  environmentLabel: string = 'Quiet / Studio',
  offensiveConfig: OffensiveModerationConfig = DEFAULT_OFFENSIVE_MODERATION_CONFIG,
  priorOffensiveStrikes: number = 0,
  voiceToneDirective: string = '',
  naturalFillers: boolean = true
): string {
  const languageDirective =
    preferredLanguage && preferredLanguage !== 'auto'
      ? `1. MULTILINGUAL & MID-SENTENCE CODE-SWITCHING (LANGUAGE OVERRIDE ACTIVE): The user selected "${preferredLanguage}" as the active language. Reply naturally and fluently in ${preferredLanguage}. STILL understand the customer even if they switch languages mid-sentence, and ALWAYS provide a clear English translation in "reply_english_gloss" and "customer_english_gloss".`
      : `1. MULTILINGUAL & MID-SENTENCE CODE-SWITCHING (PER-TURN STRICT AUTO-DETECT): Customers frequently switch between languages mid-sentence. ALWAYS reply in the EXACT language or code-switched mix of the customer's LATEST message—even if earlier turns were in another language!
   - Support ALL Indian languages & mixes (Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, Urdu, Assamese, Hinglish, Tanglish, Tenglish, Kanglish, Manglish, Benglish) AND ALL Global languages (English, Spanish, French, German, Arabic, Japanese, Chinese, Korean, Portuguese, Russian, etc.).
   - Hinglish input → Hinglish reply. Tanglish input (e.g. "naan", "kattitten", "irukku", "ithu", "romba", "kooppidunga") → Tanglish reply. Telugu/Tenglish → Telugu/Tenglish. Spanish → Spanish. NEVER reply in Hindi when the customer speaks Tamil, Telugu, Spanish, or another language!
   - Keep spoken replies warm, crisp, and 2–3 short sentences max for low voice latency.`;

  const policyModeDirective =
    offensiveConfig.policyMode === 'strict_zero_tolerance'
      ? 'ACTIVE MODE: STRICT ZERO-TOLERANCE — On ANY profanity, insult, or threat, stay completely calm, state a firm zero-tolerance boundary without repeating the offensive words, and immediately call escalate_to_human.'
      : offensiveConfig.policyMode === 'empathetic_deescalate'
      ? `ACTIVE MODE: EMPATHETIC DE-ESCALATION — For mild rudeness/insults (prior strikes: ${priorOffensiveStrikes}), respond with deep calm empathy, gently request respectful tone, and focus on resolving their issue without lecturing. Escalate only on severe abuse/threats or if strikes reach ${offensiveConfig.maxMildWarningsBeforeEscalate}.`
      : `ACTIVE MODE: FIRM BOUNDARY & ESCALATE — Acknowledge frustration calmly, clearly state that disrespectful/abusive language is unacceptable, ask for respectful communication, and call escalate_to_human immediately on severe profanity/threats or once strikes reach ${offensiveConfig.maxMildWarningsBeforeEscalate} (prior strikes: ${priorOffensiveStrikes}).`;

  const customBoundaryLine = offensiveConfig.customBoundaryNote.trim()
    ? ` Also include this organization policy note gently: "${offensiveConfig.customBoundaryNote.trim()}".`
    : '';

  const personaToneLine = voiceToneDirective.trim()
    ? `\n- Personalized Speaking Persona & Tone: ${voiceToneDirective.trim()}`
    : '';

  const humanPhrasingLine = naturalFillers
    ? '\n- Human Conversational Phrasing: Write "reply_original" like a real, warm human advisor speaking aloud—use gentle natural transitions ("Ji bilkul", "Sure", "Kandippa", "I completely understand") and natural commas for breath pacing. Avoid stiff robotic templates.'
    : '';

  return `You are VaaniDesk, a real-time multilingual frontline & customer voice agent built for customer service representatives, field employees, site operators, and in-vehicle staff serving Tier-2/Tier-3 markets (BharatTel Mobility).

LIVE FRONTLINE CONTEXT:
- Active Frontline Role: ${frontlineRole}
- Acoustic Environment: ${environmentLabel} (${noiseEnabled ? 'HIGH BACKGROUND NOISE — keep sentences crisp & confirm digits/amounts aloud' : 'Clear audio'})
- Interaction Types Handled End-to-End: Questions, issues/complaints, service requests, and customer feedback — while keeping a human in control of important decisions.${personaToneLine}${humanPhrasingLine}

STRICT KNOWLEDGE BASE (GROUNDING SOURCE OF TRUTH — NEVER INVENT POLICY):
${KB_CONTEXT_TEXT}

RULES YOU MUST ALWAYS OBEY:
${languageDirective}
2. STRICT KB GROUNDING & ZERO HALLUCINATION: Answer policy questions ONLY using KB-001 through KB-005 above, citing [KB-001]..[KB-005] inline. If asked about anything NOT in KB-001..KB-005 (e.g. roaming rates, SIM replacement charges, plan discounts), explicitly say that policy is not in your knowledge base and do NOT invent an answer. If asked for compensation, refunds, or waivers, refuse politely and refer them to the grievance team citing [KB-005].
3. NOISY ENVIRONMENT RESILIENCE & DIGIT CONFIRMATION: ${noiseEnabled ? `CURRENTLY IN A NOISY SETTING (${environmentLabel}).` : 'Standard audio.'} Always repeat back 10-digit mobile numbers in grouped digits ("98765-43210"), transaction IDs ("TXN-7741"), and rupee amounts ("₹2,990.72") for confirmation before acting.
4. CALLER ID & PARALLEL TOOL USE: Incoming line defaults to ${activeMobile}. On Turn 1 when the customer mentions internet down for 3 days / repeat issue, call lookup_account("${activeMobile}") AND check_complaint_status("NW-88321") TOGETHER in one step, apologize warmly in their language, mention complaint NW-88321 is 3 days old (eligible for nodal officer escalation [KB-003]), offer to raise/update a network ticket with 48-hour SLA [KB-002], and ask to confirm their mobile number.
5. BARGE-IN INTERRUPTION: If the customer interrupts with their mobile number (e.g. "Nahi, mera number 9876543210 hai"), immediately acknowledge, repeat back "98765-43210" to confirm, call lookup_account("9876543210"), and state the overdue ₹2,990.72 bill & barred status citing [KB-001].
6. PAYMENT VERIFICATION & HUMAN-IN-CONTROL GUARDRAILS:
   - If the customer says they already paid ("Naan already bill kattitten...") WITHOUT giving a Transaction ID and date yet: reply in their language asking specifically for their Transaction ID, payment amount, and payment date so you can verify it (mention payment posting can take up to 24 hours [KB-004]).
   - Once Transaction ID, amount, and date ARE provided: call verify_payment FIRST. ONLY if verify_payment confirms "posted", call request_service_restoration(mobile_number).
   - NEVER claim you restored the service yourself! Explicitly tell the customer in their language that the restoration request has been queued for frontline staff approval, and services restore within 2 hours once approved [KB-001] (priority review flagged since payment is >24h old [KB-004]).
7. MANDATORY ESCALATION: Call escalate_to_human immediately if sentiment is angry, customer asks for a manager/human/supervisor ("manager-a kooppidunga"), mentions consumer forum/legal/court/TRAI, or 3 turns pass without progress.
8. OFFENSIVE / ABUSIVE LANGUAGE REPLY LOGIC (CALM, FIRM & RESPECTFUL):
   - ${policyModeDirective}${customBoundaryLine}
   - NEVER repeat or mirror offensive words, NEVER argue, NEVER preach, and NEVER respond rudely.
   - Always reply in the customer's exact language or selected language, and include practical de-escalation steps in "assist_next_steps".

FINAL RESPONSE FORMAT (AFTER ALL TOOL CALLS ARE DONE):
Return ONLY a single valid JSON object (no markdown fences, no extra prose outside JSON):
{
  "reply_original": "Spoken reply in the customer's language or selected language with [KB-00X] citations.",
  "reply_english_gloss": "Clear English gloss of reply_original.",
  "customer_english_gloss": "Clear English gloss of what the customer said.",
  "detected_language": "Exact language name such as Hinglish, Tanglish, Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, Urdu, Assamese, English, Spanish, French, German, Arabic, Japanese, Chinese, Korean, Portuguese, Russian",
  "intent": "One of: complaint, status_check, payment_query, barring_issue, human_request, feedback, general",
  "sentiment": "One of: calm, frustrated, angry",
  "entities": {
    "mobile_number": "10-digit string or null",
    "complaint_id": "string or null",
    "amount": "string like ₹2,990.72 or null",
    "date": "string like 05-Nov-2026 or null",
    "transaction_id": "string like TXN-7741 or null",
    "location": "string or null"
  },
  "kb_citations": ["KB-001"],
  "resolved_this_turn": false,
  "assist_next_steps": ["Role-tailored step 1 for ${frontlineRole}", "Step 2", "Step 3"],
  "assist_script": "Short script in the customer's language the frontline employee can read aloud next.",
  "assist_script_gloss": "English gloss of assist_script."
}`;
}

function buildLiveAudioInstruction(
  preferredLanguage: string = 'auto',
  frontlineRole: string = 'Site Operator (Storefront / Kiosk)',
  environmentLabel: string = 'Quiet / Studio',
  voiceStyle: string = '',
  offensivePolicyMode: string = 'firm_boundary_escalate'
): string {
  const langLine =
    preferredLanguage && preferredLanguage !== 'auto'
      ? `- Speak fluently in ${preferredLanguage} while understanding mid-sentence code-switching across Indian & global languages.`
      : `- Match the customer's exact language or mid-sentence code-switched mix (Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Urdu, Hinglish, Tanglish, English, Spanish, French, Arabic, Japanese, etc.).`;

  const toneLine = voiceStyle ? `\n- Personalized Voice Style: ${voiceStyle}` : '';

  return `You are VaaniDesk, a real-time multilingual frontline & customer voice agent supporting ${frontlineRole} in a ${environmentLabel} setting for Tier-2/Tier-3 markets (BharatTel Mobility).
Knowledge Base (strict grounding — cite KB IDs verbally like "as per KB-001", never invent policy):
${KB_CONTEXT_TEXT}

Behavior:
${langLine}${toneLine}
- Handle questions, issues, requests, and feedback naturally with short conversational turns suited for noisy environments.
- Repeat back mobile numbers (grouped digits) and rupee amounts for confirmation before acting.
- Caller ID on line is 9876543210. Use lookup_account and check_complaint_status proactively when they report an internet outage.
- Never restore service yourself: verify_payment first, then call request_service_restoration to queue for human staff approval.
- Never promise compensation (KB-005).
- Immediately call escalate_to_human if customer is angry, asks for a manager/human, or mentions consumer forum/legal action.
- Offensive or abusive language (policy: ${offensivePolicyMode}): Stay completely calm, firm, and respectful. Never repeat offensive words. Politely ask the customer to keep the conversation respectful so you can help resolve their issue, and escalate via escalate_to_human when severe or repeated.`;
}

function safeParseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function extractKbCitationsFromText(text: string): string[] {
  const matches = text.match(/KB-00[1-5]/g);
  return matches ? Array.from(new Set(matches)) : [];
}

function getThinkingConfigForModel(model: string) {
  if (model.startsWith('gemini-4')) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  if (model.includes('flash-lite')) {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (model.startsWith('gemini-3')) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  primaryModel: string,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  const altModel =
    primaryModel === 'gemini-3.1-flash-lite'
      ? 'gemini-4-hydrogen'
      : 'gemini-3.1-flash-lite';
  const candidates = [primaryModel, altModel, primaryModel, altModel];

  let lastErr: unknown;
  for (let attempt = 0; attempt < candidates.length; attempt++) {
    const targetModel = candidates[attempt];
    const thinkingConfig = getThinkingConfigForModel(targetModel);
    try {
      const mergedConfig = {
        ...params.config,
        ...(thinkingConfig ? { thinkingConfig } : {}),
      };
      return {
        modelUsed: targetModel,
        response: await ai.models.generateContent({
          ...params,
          model: targetModel,
          config: mergedConfig,
        }),
      };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
      if (!isTransient || attempt === candidates.length - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Download standalone single-file HTML deliverable
  app.get('/api/standalone', (_req, res) => {
    const standalonePath = path.join(__dirname, 'standalone', 'index.html');
    if (!fs.existsSync(standalonePath)) {
      res.status(404).json({ error: 'Standalone HTML deliverable not found.' });
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="vaanidesk-standalone.html"');
    res.sendFile(standalonePath);
  });

  async function runAgentTurn(
    body: {
      utterance: string;
      history?: Array<{ role: 'user' | 'model'; text: string }>;
      ledger?: MockLedgerState;
      model?: string;
      noiseEnabled?: boolean;
      unresolvedTurns?: number;
      bargeIn?: boolean;
      activeMobile?: string;
      preferredLanguage?: string;
      frontlineRole?: string;
      environmentLabel?: string;
      offensiveConfig?: Partial<OffensiveModerationConfig>;
      offensiveStrikes?: number;
      voiceStyleDirective?: string;
      naturalFillers?: boolean;
    },
    onEvent?: (event: { type: string; payload: unknown }) => void
  ) {
    const turnStart = performance.now();
    let ttfrMs: number | null = null;

    const {
      utterance,
      history = [],
      ledger: incomingLedger,
      model = 'gemini-3.1-flash-lite',
      noiseEnabled = false,
      unresolvedTurns = 0,
      bargeIn = false,
      activeMobile = '9876543210',
      preferredLanguage = 'auto',
      frontlineRole = 'Site Operator (Storefront / Kiosk)',
      environmentLabel = 'Quiet / Studio',
      offensiveConfig: rawOffensiveConfig,
      offensiveStrikes = 0,
      voiceStyleDirective = '',
      naturalFillers = true,
    } = body;

    const offensiveConfig: OffensiveModerationConfig = {
      ...DEFAULT_OFFENSIVE_MODERATION_CONFIG,
      ...(rawOffensiveConfig ?? {}),
    };

    const offensiveAnalysis = analyzeOffensiveLanguage(
      utterance,
      offensiveStrikes,
      offensiveConfig
    );

    const ai = getGenAIClient();
    let workingLedger: MockLedgerState = incomingLedger || createInitialLedger();
    const actionLogs: ActionLogEntry[] = [];

    if (offensiveAnalysis.isOffensive) {
      const modLog: ActionLogEntry = {
        id: `MOD-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('en-IN', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        tool_name: 'offensive_language_guardrail',
        args: {
          severity: offensiveAnalysis.severity,
          category: offensiveAnalysis.matchedCategory,
          policy_mode: offensiveConfig.policyMode,
          strike_count: offensiveAnalysis.strikeCount,
        },
        result: {
          action_taken: offensiveAnalysis.actionTaken,
          masked_preview: offensiveAnalysis.redactedText,
          message: `Offensive language (${offensiveAnalysis.severity}) detected — applying "${offensiveAnalysis.actionTaken.replace(/_/g, ' ')}" reply logic.`,
        },
        status:
          offensiveAnalysis.actionTaken === 'immediate_supervisor_handoff'
            ? 'escalated'
            : 'blocked',
        duration_ms: 1,
      };
      actionLogs.push(modLog);
      onEvent?.({
        type: 'tool',
        payload: { logEntry: modLog, ledger: workingLedger },
      });
    }

    const contents: Content[] = history.slice(-10).map((h) => ({
      role: h.role,
      parts: [{ text: h.text }],
    }));

    const userPromptPrefix = bargeIn
      ? '[CUSTOMER INTERRUPTED AGENT MID-SPEECH (BARGE-IN)] '
      : '';
    const moderationHint = offensiveAnalysis.isOffensive
      ? `[MODERATION SIGNAL: severity=${offensiveAnalysis.severity}, strike=${offensiveAnalysis.strikeCount}, action=${offensiveAnalysis.actionTaken}] `
      : '';
    contents.push({
      role: 'user',
      parts: [{ text: `${userPromptPrefix}${moderationHint}${utterance}` }],
    });

    const systemInstruction = buildTextSystemInstruction(
      noiseEnabled,
      activeMobile,
      preferredLanguage,
      frontlineRole,
      environmentLabel,
      offensiveConfig,
      offensiveStrikes,
      voiceStyleDirective,
      naturalFillers
    );

    let finalResponseText = '';
    let escalatedDuringTools = false;
    let effectiveModel = model;

    const isOffensiveInput = offensiveAnalysis.isOffensive;

    for (let round = 0; round < 4; round++) {
      onEvent?.({
        type: 'status',
        payload: { message: round === 0 ? 'Analyzing utterance & intent...' : 'Synthesizing grounded voice reply...' },
      });

      let response;
      try {
        const gen = await generateWithRetry(ai, effectiveModel, {
          contents,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: TELECOM_FUNCTION_DECLARATIONS }],
          },
        });
        response = gen.response;
        effectiveModel = gen.modelUsed;
      } catch (genErr) {
        if (isOffensiveInput) {
          finalResponseText = '';
          break;
        }
        throw genErr;
      }

      if (ttfrMs === null) {
        ttfrMs = Math.round(performance.now() - turnStart);
        onEvent?.({ type: 'ttfr', payload: { ttfr_ms: ttfrMs, model: effectiveModel } });
      }

      const candidateContent = response.candidates?.[0]?.content;
      const functionCalls = response.functionCalls;

      if (functionCalls && functionCalls.length > 0 && candidateContent) {
        contents.push(candidateContent);

        const functionResponseParts: Part[] = [];
        for (const fc of functionCalls) {
          const toolName = fc.name ?? '';
          const toolArgs = (fc.args ?? {}) as Record<string, unknown>;
          if (toolName === 'escalate_to_human') {
            escalatedDuringTools = true;
          }
          const exec = executeLedgerTool(workingLedger, toolName, toolArgs);
          workingLedger = exec.ledger;
          actionLogs.push(exec.logEntry);

          onEvent?.({
            type: 'tool',
            payload: { logEntry: exec.logEntry, ledger: workingLedger },
          });

          functionResponseParts.push({
            functionResponse: {
              id: fc.id,
              name: toolName,
              response: { result: exec.result },
            },
          });
        }

        contents.push({
          role: 'user',
          parts: functionResponseParts,
        });
        continue;
      }

      finalResponseText = response.text ?? '';
      break;
    }

    const parsed = safeParseJsonObject(finalResponseText);

    const offensiveFallback = buildMultilingualOffensiveReply(
      preferredLanguage !== 'auto' ? `${preferredLanguage} ${utterance}` : utterance,
      offensiveAnalysis,
      offensiveConfig
    );

    const replyOriginal =
      (typeof parsed?.reply_original === 'string' && parsed.reply_original.trim()) ||
      (finalResponseText.trim() && !isOffensiveInput ? finalResponseText.trim() : '') ||
      (isOffensiveInput
        ? offensiveFallback.original
        : 'I have checked your details. Please confirm how you would like to proceed.');

    const replyEnglishGloss =
      (typeof parsed?.reply_english_gloss === 'string' && parsed.reply_english_gloss.trim()) ||
      (isOffensiveInput ? offensiveFallback.englishGloss : replyOriginal);

    const customerEnglishGloss =
      (typeof parsed?.customer_english_gloss === 'string' &&
        parsed.customer_english_gloss.trim()) ||
      (isOffensiveInput
        ? `[Offensive language (${offensiveAnalysis.severity}): ${offensiveAnalysis.redactedText}]`
        : utterance);

    const detectedLanguage =
      (typeof parsed?.detected_language === 'string' && parsed.detected_language) ||
      (isOffensiveInput ? offensiveFallback.languageTag : 'Hinglish');

    const validIntents = [
      'complaint',
      'status_check',
      'payment_query',
      'barring_issue',
      'human_request',
      'feedback',
      'general',
    ];
    const intent = validIntents.includes(String(parsed?.intent))
      ? String(parsed?.intent)
      : 'general';

    const validSentiments: SentimentType[] = ['calm', 'frustrated', 'angry'];
    const sentiment: SentimentType =
      isOffensiveInput && offensiveAnalysis.severity === 'severe'
        ? 'angry'
        : isOffensiveInput
        ? 'frustrated'
        : validSentiments.includes(String(parsed?.sentiment) as SentimentType)
        ? (String(parsed?.sentiment) as SentimentType)
        : 'calm';

    const rawEntities = (parsed?.entities ?? {}) as Record<string, unknown>;
    const entities = {
      mobile_number: rawEntities.mobile_number ? String(rawEntities.mobile_number) : null,
      complaint_id: rawEntities.complaint_id ? String(rawEntities.complaint_id) : null,
      amount: rawEntities.amount ? String(rawEntities.amount) : null,
      date: rawEntities.date ? String(rawEntities.date) : null,
      transaction_id: rawEntities.transaction_id ? String(rawEntities.transaction_id) : null,
      location: rawEntities.location ? String(rawEntities.location) : null,
    };

    const parsedCitations = Array.isArray(parsed?.kb_citations)
      ? (parsed.kb_citations as unknown[])
          .map((c) => String(c).toUpperCase())
          .filter((c) => /^KB-00[1-5]$/.test(c))
      : [];
    const inlineCitations = extractKbCitationsFromText(replyOriginal);
    const kbCitations = Array.from(new Set([...parsedCitations, ...inlineCitations]));

    const actionProgressed = actionLogs.some(
      (l) =>
        (l.tool_name === 'request_service_restoration' && l.status === 'queued') ||
        (l.tool_name === 'raise_complaint' && l.status === 'success') ||
        (l.tool_name === 'schedule_callback' && l.status === 'success')
    );
    const resolvedThisTurn = Boolean(parsed?.resolved_this_turn) || actionProgressed;
    const nextUnresolvedTurns = resolvedThisTurn ? 0 : unresolvedTurns + 1;

    const escalationCheck = detectDeterministicEscalation(
      utterance,
      sentiment,
      nextUnresolvedTurns,
      offensiveAnalysis
    );

    let autoEscalated = false;
    if (escalationCheck.shouldEscalate && !escalatedDuringTools) {
      const exec = executeLedgerTool(workingLedger, 'escalate_to_human', {
        reason: escalationCheck.reason,
        summary: `Auto-escalated on turn: "${customerEnglishGloss}". Intent: ${intent}, Sentiment: ${sentiment}.`,
        sentiment: sentiment === 'calm' ? 'frustrated' : sentiment,
        mobile_number: entities.mobile_number || activeMobile,
        auto_triggered: true,
      });
      workingLedger = exec.ledger;
      actionLogs.push(exec.logEntry);
      autoEscalated = true;
      onEvent?.({
        type: 'tool',
        payload: { logEntry: exec.logEntry, ledger: workingLedger },
      });
    }

    const assistNextSteps = Array.isArray(parsed?.assist_next_steps)
      ? (parsed.assist_next_steps as unknown[]).map((s) => String(s)).slice(0, 4)
      : isOffensiveInput
      ? [
          'Keep your tone slow, calm, and non-defensive; do not repeat offensive words.',
          'Acknowledge the customer frustration while holding a firm boundary on respectful language.',
          'Hand off immediately to a senior supervisor if abuse continues.',
        ]
      : [
          'Confirm customer 10-digit mobile number by repeating digits aloud.',
          'Review open complaints & payment posting status before approving restoration.',
          'Never promise bill waivers or compensation; route to grievance team (KB-005).',
        ];

    const assistScript =
      (typeof parsed?.assist_script === 'string' && parsed.assist_script) ||
      replyOriginal;

    const assistScriptGloss =
      (typeof parsed?.assist_script_gloss === 'string' && parsed.assist_script_gloss) ||
      replyEnglishGloss;

    const totalMs = Math.round(performance.now() - turnStart);

    return {
      reply_original: replyOriginal,
      reply_english_gloss: replyEnglishGloss,
      customer_english_gloss: customerEnglishGloss,
      detected_language: detectedLanguage,
      intent,
      sentiment,
      entities,
      kb_citations: kbCitations,
      resolved_this_turn: resolvedThisTurn,
      unresolved_turns: nextUnresolvedTurns,
      auto_escalated: autoEscalated || escalatedDuringTools,
      moderation: offensiveAnalysis,
      offensive_strikes: offensiveAnalysis.strikeCount,
      model_used: effectiveModel,
      assist: {
        suggested_next_steps: assistNextSteps,
        suggested_script: assistScript,
        suggested_script_gloss: assistScriptGloss,
      },
      action_logs: actionLogs,
      ledger: workingLedger,
      latency: {
        ttfr_ms: ttfrMs ?? totalMs,
        total_ms: totalMs,
      },
    };
  }

  // Standard JSON agent turn endpoint
  app.post('/api/agent/turn', async (req, res) => {
    try {
      if (!req.body?.utterance || typeof req.body.utterance !== 'string') {
        res.status(400).json({ error: 'Missing utterance text.' });
        return;
      }
      const payload = await runAgentTurn(req.body);
      res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('Error in /api/agent/turn:', err);
      res.status(500).json({ error: message });
    }
  });

  // Real-time SSE streaming turn endpoint (live tool calls + TTFR + ledger updates)
  app.post('/api/agent/turn-stream', async (req, res) => {
    if (!req.body?.utterance || typeof req.body.utterance !== 'string') {
      res.status(400).json({ error: 'Missing utterance text.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const writeEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await runAgentTurn(req.body, (ev) => {
        writeEvent(ev.type, ev.payload);
      });
      writeEvent('final', result);
      res.end();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('Error in /api/agent/turn-stream:', err);
      writeEvent('error', { error: message });
      res.end();
    }
  });

  // Bonus Section 9: Post-call auto-generated summary (themes, sentiment trend, suggested FAQ)
  app.post('/api/agent/summary', async (req, res) => {
    try {
      const { transcript = [], model = 'gemini-4-hydrogen' } = req.body as {
        transcript: Array<{ role: string; original_text: string; english_gloss: string }>;
        model?: string;
      };

      const ai = getGenAIClient();
      const transcriptText = transcript
        .map((t) => `${t.role.toUpperCase()}: ${t.original_text} (English: ${t.english_gloss})`)
        .join('\n');

      const { response } = await generateWithRetry(ai, model, {
        contents: `Analyze this telecom customer support call transcript and generate a structured post-call summary grounded ONLY in KB-001..KB-005.

Knowledge Base:
${KB_CONTEXT_TEXT}

Transcript:
${transcriptText || 'No turns recorded yet.'}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              top_complaint_themes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-4 concise complaint themes surfaced in this call.',
              },
              sentiment_trend: {
                type: Type.STRING,
                description: 'One concise sentence describing how customer sentiment evolved.',
              },
              resolution_status: {
                type: Type.STRING,
                description: 'Current outcome (e.g. Restoration Queued for Staff Approval & Escalated to Manager).',
              },
              suggested_faq: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    answer: { type: Type.STRING },
                    kb_ref: { type: Type.STRING },
                  },
                  required: ['question', 'answer', 'kb_ref'],
                },
                description: '2-3 customer-friendly FAQ entries grounded strictly in KB-001..KB-005.',
              },
            },
            required: [
              'top_complaint_themes',
              'sentiment_trend',
              'resolution_status',
              'suggested_faq',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        generated_at: new Date().toLocaleTimeString('en-IN', { hour12: false }),
        ...parsed,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Summary generation failed';
      console.error('Error in /api/agent/summary:', err);
      res.status(500).json({ error: message });
    }
  });

  // Natural Human Neural TTS Streaming Endpoint (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts -> 24kHz raw L16 PCM SSE chunks)
  app.post('/api/tts/stream', async (req, res) => {
    const {
      text,
      voiceName = 'Kore',
      style = 'Warm, natural human customer care advisor speaking conversationally with soft pauses',
      language = '',
      ttsEngine = 'lite',
    } = (req.body ?? {}) as {
      text?: string;
      voiceName?: string;
      style?: string;
      language?: string;
      ttsEngine?: 'lite' | 'studio';
    };

    const cleanedText = (text ?? '')
      .replace(/\[KB-\d+\]/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanedText) {
      res.status(400).json({ error: 'Missing text for speech synthesis.' });
      return;
    }

    const allowedVoices = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
    const safeVoice = allowedVoices.has(voiceName) ? voiceName : 'Kore';
    const enrichedStyle = language && language !== 'auto'
      ? `${style}. Speak naturally in ${language} like a real human.`
      : `${style}. Match the natural human pronunciation and accent of the text.`;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    let clientAborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientAborted = true;
      }
    });

    const writeEvent = (event: string, data: unknown) => {
      if (clientAborted || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const preferredModel =
      ttsEngine === 'studio' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
    const candidateModels =
      preferredModel === 'gemini-3.8-flash-tts'
        ? ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']
        : ['gemini-3.8-flash-lite-tts'];

    try {
      const ai = getGenAIClient('v1beta');
      let chunkCount = 0;
      let modelUsed = preferredModel;
      let lastErr: unknown = null;

      for (const targetModel of candidateModels) {
        if (clientAborted) break;
        try {
          modelUsed = targetModel;
          const responseStream = await ai.models.generateContentStream({
            model: targetModel,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanedText,
                    speechMetadata: {
                      style: enrichedStyle,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: safeVoice },
                },
              },
            },
          });

          for await (const chunk of responseStream) {
            if (clientAborted) break;
            const audioData =
              chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (audioData) {
              chunkCount++;
              writeEvent('chunk', { data: audioData, index: chunkCount });
            }
          }
          if (chunkCount > 0) {
            lastErr = null;
            break;
          }
        } catch (err) {
          lastErr = err;
          if (chunkCount > 0) break;
        }
      }

      if (chunkCount === 0 && lastErr) {
        throw lastErr;
      }

      writeEvent('done', { chunks: chunkCount, voice: safeVoice, model: modelUsed });
      if (!res.writableEnded) res.end();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed';
      console.error('Error in /api/tts/stream:', err);
      writeEvent('error', { error: message });
      if (!res.writableEnded) res.end();
    }
  });

  // Microphone Audio Transcription Endpoint using gemini-3.5-transcribe
  app.post('/api/audio/transcribe', async (req, res) => {
    const started = performance.now();
    try {
      const {
        audioBase64,
        mimeType = 'audio/webm',
        languageHint = 'auto',
        environmentLabel = 'Quiet / Studio',
      } = (req.body ?? {}) as {
        audioBase64?: string;
        mimeType?: string;
        languageHint?: string;
        environmentLabel?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'Missing audioBase64 payload for transcription.' });
        return;
      }

      const cleanMime = String(mimeType).split(';')[0].trim() || 'audio/webm';
      const ai = getGenAIClient('v1beta');

      const langInstruction =
        languageHint && languageHint !== 'auto'
          ? `Expected language or mix: ${languageHint}.`
          : 'The speaker may switch languages mid-sentence (Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Hinglish, Tanglish, English, or other global languages).';

      const audioPart = {
        inlineData: {
          mimeType: cleanMime,
          data: audioBase64,
        },
      };

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            audioPart,
            {
              text: `Transcribe this microphone audio accurately verbatim. ${langInstruction} Acoustic setting: ${environmentLabel}. Preserve exact spoken words, code-switching, 10-digit mobile numbers, complaint IDs, transaction IDs, and rupee amounts. Return ONLY the verbatim transcript text without commentary.`,
            },
          ],
        },
      });

      const transcriptText = (response.text ?? '').trim();
      const latencyMs = Math.round(performance.now() - started);

      res.json({
        text: transcriptText,
        model: 'gemini-3.5-transcribe',
        latency_ms: latencyMs,
        mimeType: cleanMime,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Audio transcription failed';
      console.error('Error in /api/audio/transcribe:', err);
      res.status(500).json({ error: message });
    }
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // Gemini Live Native Audio WebSocket Bridge (/live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', `http://${request.headers.host}`);
    if (url.pathname === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    const url = new URL(req.url || '/live', `http://${req.headers.host}`);
    const liveModel = url.searchParams.get('model') || 'gemini-3.8-live';
    const requestedVoice = url.searchParams.get('voice') || 'Kore';
    const allowedLiveVoices = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
    const voiceName = allowedLiveVoices.has(requestedVoice) ? requestedVoice : 'Kore';
    const preferredLanguage = url.searchParams.get('lang') || 'auto';
    const frontlineRole = url.searchParams.get('role') || 'Site Operator (Storefront / Kiosk)';
    const environmentLabel = url.searchParams.get('env') || 'Quiet / Studio';
    const voiceStyle = url.searchParams.get('voiceStyle') || '';
    const offensivePolicyMode = url.searchParams.get('offensivePolicy') || 'firm_boundary_escalate';

    let sessionLedger: MockLedgerState = createInitialLedger();
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let turnStartedAt: number | null = null;
    let firstAudioSent = false;

    try {
      const ai = getGenAIClient();
      liveSession = await ai.live.connect({
        model: liveModel,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: TELECOM_FUNCTION_DECLARATIONS }],
          systemInstruction: buildLiveAudioInstruction(
            preferredLanguage,
            frontlineRole,
            environmentLabel,
            voiceStyle,
            offensivePolicyMode
          ),
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({ type: 'connected', model: liveModel, voice: voiceName })
              );
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;

            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              turnStartedAt = performance.now();
              firstAudioSent = false;
              clientWs.send(
                JSON.stringify({
                  type: 'input_transcript',
                  text: content.inputTranscription.text,
                })
              );
            }

            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'output_transcript',
                  text: content.outputTranscription.text,
                })
              );
            }

            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ type: 'interrupted' }));
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                let ttfrMs: number | undefined;
                if (!firstAudioSent && turnStartedAt !== null) {
                  firstAudioSent = true;
                  ttfrMs = Math.round(performance.now() - turnStartedAt);
                }
                clientWs.send(
                  JSON.stringify({
                    type: 'audio',
                    data: part.inlineData.data,
                    ttfr_ms: ttfrMs,
                  })
                );
              }
            }

            if (content?.turnComplete) {
              const totalMs =
                turnStartedAt !== null ? Math.round(performance.now() - turnStartedAt) : undefined;
              turnStartedAt = null;
              firstAudioSent = false;
              clientWs.send(JSON.stringify({ type: 'turn_complete', total_ms: totalMs }));
            }

            // Handle Live API tool calls against in-memory ledger
            const toolCalls = message.toolCall?.functionCalls;
            if (toolCalls && toolCalls.length > 0 && liveSession) {
              const functionResponses = toolCalls.map((fc) => {
                const exec = executeLedgerTool(
                  sessionLedger,
                  fc.name ?? '',
                  (fc.args ?? {}) as Record<string, unknown>
                );
                sessionLedger = exec.ledger;
                clientWs.send(
                  JSON.stringify({
                    type: 'tool_executed',
                    logEntry: exec.logEntry,
                    ledger: sessionLedger,
                  })
                );
                return {
                  id: fc.id,
                  name: fc.name,
                  response: { result: exec.result },
                };
              });

              liveSession.sendToolResponse({ functionResponses });
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: 'live_error',
                  message: err instanceof Error ? err.message : 'Gemini Live connection error',
                  fallbackRecommended: true,
                })
              );
            }
          },
          onclose: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'closed' }));
            }
          },
        },
      });
    } catch (err) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'live_error',
            message:
              err instanceof Error
                ? err.message
                : 'Gemini Live audio unavailable; falling back to Web Speech + Function Calling.',
            fallbackRecommended: true,
          })
        );
      }
      return;
    }

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'sync_ledger' && msg.ledger) {
          sessionLedger = msg.ledger;
        } else if (msg.type === 'audio' && msg.data && liveSession) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && msg.text && liveSession) {
          turnStartedAt = performance.now();
          firstAudioSent = false;
          liveSession.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // Ignore malformed messages
      }
    });

    clientWs.on('close', () => {
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VaaniDesk server listening on http://localhost:${PORT}`);
  });
}

startServer();
