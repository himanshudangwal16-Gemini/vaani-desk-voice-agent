import React, { useState } from 'react';
import { CheckSquare, ShieldCheck, Square, Volume2 } from 'lucide-react';
import { FrontlineRole } from '../data/environments';
import { KNOWLEDGE_BASE, TROUBLESHOOTING_CHECKLIST } from '../data/seed';
import { LiveUnderstanding, OffensiveModerationConfig, SentimentType } from '../types';

interface UnderstandingPanelProps {
  understanding: LiveUnderstanding;
  agentAssist: boolean;
  frontlineRole: FrontlineRole;
  offensiveConfig: OffensiveModerationConfig;
  onOpenSafetySettings: () => void;
  onUseStaffScript: (script: string, gloss: string) => void;
}

const INTENT_LABELS: Record<string, string> = {
  complaint: 'Service Issue / Complaint',
  status_check: 'Ticket Status Check',
  payment_query: 'Payment Verification Request',
  barring_issue: 'Service Barring / Restoration',
  human_request: 'Human Supervisor Request',
  feedback: 'Customer Feedback',
  general: 'Customer Question / Inquiry',
};

function sentimentMeta(sentiment: SentimentType): {
  label: string;
  colorClass: string;
  barWidth: string;
  barColor: string;
} {
  if (sentiment === 'angry') {
    return {
      label: 'Angry (Escalation Trigger)',
      colorClass: 'text-red-700',
      barWidth: '100%',
      barColor: 'bg-red-600',
    };
  }
  if (sentiment === 'frustrated') {
    return {
      label: 'Frustrated',
      colorClass: 'text-amber-700',
      barWidth: '64%',
      barColor: 'bg-amber-500',
    };
  }
  return {
    label: 'Calm',
    colorClass: 'text-emerald-700',
    barWidth: '28%',
    barColor: 'bg-emerald-600',
  };
}

export const UnderstandingPanel: React.FC<UnderstandingPanelProps> = ({
  understanding,
  agentAssist,
  frontlineRole,
  offensiveConfig,
  onOpenSafetySettings,
  onUseStaffScript,
}) => {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  const toggleChecklist = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const sentInfo = sentimentMeta(understanding.sentiment);
  const citedEntries = KNOWLEDGE_BASE.filter((kb) =>
    understanding.kb_citations.includes(kb.id)
  );

  const entityRows = [
    { label: 'Mobile Number', value: understanding.entities.mobile_number },
    { label: 'Complaint ID', value: understanding.entities.complaint_id },
    { label: 'Transaction ID', value: understanding.entities.transaction_id },
    { label: 'Amount', value: understanding.entities.amount },
    { label: 'Payment Date', value: understanding.entities.date },
    { label: 'Location', value: understanding.entities.location },
  ];

  return (
    <section className="flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden h-[calc(100vh-204px)] min-h-[540px]">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Real-Time Understanding
          </h2>
          <p className="text-xs text-slate-500">
            Intent, sentiment trajectory, entities &amp; KB grounding
          </p>
        </div>
        <span className="text-xs font-mono text-slate-600 font-medium">
          {understanding.detected_language}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto console-scroll divide-y divide-slate-200">
        {/* Intent, Sentiment Meter & Escalation Counter */}
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-slate-500">Detected Intent</div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">
                {INTENT_LABELS[understanding.intent] || understanding.intent}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Customer Sentiment</div>
              <div className={`text-sm font-semibold mt-0.5 ${sentInfo.colorClass}`}>
                {sentInfo.label}
              </div>
            </div>
          </div>

          {/* Sentiment Pressure Meter */}
          <div className="space-y-1.5">
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${sentInfo.barColor}`}
                style={{ width: sentInfo.barWidth }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>
                Unresolved turns:{' '}
                <strong
                  className={`font-mono tabular-nums ${
                    understanding.unresolved_turns >= 3
                      ? 'text-red-700'
                      : 'text-slate-900'
                  }`}
                >
                  {understanding.unresolved_turns} / 3
                </strong>
              </span>
              {understanding.sentiment_history.length > 0 && (
                <span className="font-mono truncate max-w-[200px]">
                  {understanding.sentiment_history.join(' → ')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Extracted Entities */}
        <div className="p-4">
          <h3 className="text-xs font-semibold text-slate-800 mb-2">
            Extracted Entities
          </h3>
          <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
            {entityRows.map((row) => (
              <div
                key={row.label}
                className="py-1.5 flex items-center justify-between text-xs gap-3"
              >
                <span className="text-slate-500">{row.label}</span>
                <span
                  className={`font-mono tabular-nums ${
                    row.value ? 'font-semibold text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {row.value || '—'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Cited Knowledge Base Entries */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-slate-800">
              Grounded KB Citations
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {citedEntries.length} / {KNOWLEDGE_BASE.length} cited
            </span>
          </div>
          {citedEntries.length === 0 ? (
            <p className="text-xs text-slate-500">
              Policy citations from KB-001 through KB-005 appear here live as the agent
              answers. Unlisted policies are explicitly declined.
            </p>
          ) : (
            <div className="space-y-2">
              {citedEntries.map((kb) => (
                <div
                  key={kb.id}
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-md"
                >
                  <div className="text-xs font-mono font-semibold text-blue-800 mb-0.5">
                    {kb.id} · {kb.title}
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {kb.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Policy Guardrails Strip */}
        <div className="px-4 py-3 bg-slate-50/70 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              Human-in-Control Guardrails
            </div>
            <button
              type="button"
              onClick={onOpenSafetySettings}
              className="text-[11px] font-semibold text-blue-700 hover:underline"
            >
              Configure Policy
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-600">
            <span>· No direct unbarring</span>
            <span>· No waivers / credits (KB-005)</span>
            <span>· Noisy-env digit repeat-back</span>
            <span>
              · Abuse policy:{' '}
              <strong className="text-slate-800">
                {offensiveConfig.policyMode === 'strict_zero_tolerance'
                  ? 'Zero-Tolerance'
                  : offensiveConfig.policyMode === 'empathetic_deescalate'
                  ? 'Empathetic'
                  : 'Firm Boundary'}
              </strong>
            </span>
          </div>
          {understanding.offensive_strikes > 0 && (
            <div className="px-2.5 py-1.5 rounded border border-amber-300 bg-amber-50 text-[11px] text-amber-900 flex items-center justify-between gap-2">
              <span className="font-medium">
                Offensive guardrail active ·{' '}
                {understanding.last_moderation?.actionTaken
                  ? understanding.last_moderation.actionTaken.replace(/_/g, ' ')
                  : 'respectful boundary set'}
              </span>
              <span className="font-mono font-semibold text-red-700 shrink-0">
                Strike #{understanding.offensive_strikes}
              </span>
            </div>
          )}
        </div>

        {/* Agent-Assist Co-Pilot (Visible when toggled ON) */}
        {agentAssist && (
          <div className="p-4 bg-blue-50/40 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-blue-900">
                  Frontline Co-Pilot · {frontlineRole.shortLabel}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Right answer &amp; action in the moment
                </p>
              </div>
              <span className="text-[11px] font-medium text-blue-700 shrink-0">
                Human in control
              </span>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-700 mb-1">
                Suggested Next Steps
              </div>
              <ol className="space-y-1 text-xs text-slate-700 list-decimal list-inside">
                {understanding.assist.suggested_next_steps.map((step, i) => (
                  <li key={i} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-700 mb-1.5">
                Troubleshooting Checklist
              </div>
              <div className="space-y-1.5">
                {TROUBLESHOOTING_CHECKLIST.map((item) => {
                  const checked = Boolean(checkedItems[item.id]);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleChecklist(item.id)}
                      className="w-full text-left flex items-start gap-2 p-2 rounded bg-white border border-slate-200 hover:border-blue-300 transition-colors"
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div
                          className={`text-xs font-medium ${
                            checked
                              ? 'line-through text-slate-400'
                              : 'text-slate-800'
                          }`}
                        >
                          {item.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.detail}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3 bg-white border border-blue-200 rounded-md">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-semibold text-slate-800">
                  Suggested Staff Script
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUseStaffScript(
                      understanding.assist.suggested_script,
                      understanding.assist.suggested_script_gloss
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap transition-colors"
                >
                  <Volume2 className="w-3 h-3" />
                  Speak as Staff
                </button>
              </div>
              <p className="text-xs text-slate-900 leading-relaxed">
                “{understanding.assist.suggested_script}”
              </p>
              {understanding.assist.suggested_script_gloss && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Gloss: {understanding.assist.suggested_script_gloss}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
