import React from 'react';
import { AlertTriangle, Check, ShieldAlert, X } from 'lucide-react';
import {
  ActionLogEntry,
  ApprovalItem,
  EscalationRecord,
  LatencyRecord,
} from '../types';

interface OperationsPanelProps {
  approvals: ApprovalItem[];
  escalations: EscalationRecord[];
  actionLogs: ActionLogEntry[];
  latencies: LatencyRecord[];
  onApprove: (approvalId: string) => void;
  onReject: (approvalId: string) => void;
  onAcknowledgeEscalation: (escalationId: string) => void;
}

export const OperationsPanel: React.FC<OperationsPanelProps> = ({
  approvals,
  escalations,
  actionLogs,
  latencies,
  onApprove,
  onReject,
  onAcknowledgeEscalation,
}) => {
  const latestLatency = latencies.length > 0 ? latencies[latencies.length - 1] : null;
  const avgTtfr =
    latencies.length > 0
      ? Math.round(latencies.reduce((acc, r) => acc + r.ttfr_ms, 0) / latencies.length)
      : 0;
  const avgTotal =
    latencies.length > 0
      ? Math.round(latencies.reduce((acc, r) => acc + r.total_ms, 0) / latencies.length)
      : 0;
  const maxTotalMs = Math.max(2000, ...latencies.map((l) => l.total_ms));

  return (
    <section className="flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden h-[calc(100vh-204px)] min-h-[540px]">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Oversight, Actions &amp; Latency
          </h2>
          <p className="text-xs text-slate-500">
            Approval queue, tool calls &amp; live ms telemetry
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          {actionLogs.length} calls
        </span>
      </div>

      <div className="flex-1 overflow-y-auto console-scroll divide-y divide-slate-200">
        {/* Human Hand-Off Banner */}
        {escalations.length > 0 && (
          <div className="p-4 bg-red-50/70 space-y-2.5">
            <div className="flex items-center gap-2 text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h3 className="text-xs font-bold">
                Human Hand-Off Active ({escalations.length})
              </h3>
            </div>
            {escalations.map((esc) => (
              <div
                key={esc.escalation_id}
                className="p-3 bg-white border border-red-200 rounded-md space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-red-800">
                    {esc.escalation_id} · {esc.sentiment}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {esc.created_at}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-900">{esc.reason}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{esc.summary}</p>
                <div className="pt-1 flex items-center justify-between">
                  <span className="text-[11px] font-mono text-slate-500">
                    Line: {esc.mobile_number || '9876543210'}
                  </span>
                  {esc.acknowledged ? (
                    <span className="text-xs font-semibold text-emerald-700">
                      Supervisor Joined
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAcknowledgeEscalation(esc.escalation_id)}
                      className="px-2.5 py-1 text-xs font-semibold rounded bg-red-700 text-white hover:bg-red-800 transition-colors"
                    >
                      Accept Hand-Off
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Staff Approval Queue */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
              Staff Approval Queue
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {approvals.filter((a) => a.status === 'PENDING').length} pending
            </span>
          </div>

          {approvals.length === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              No pending actions. Guardrail active: the voice agent cannot restore barred
              services, waive charges, or grant credits without staff approval here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {approvals.map((item) => (
                <div
                  key={item.id}
                  className="p-3 border border-slate-200 rounded-md bg-slate-50/70 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-900">
                      {item.id} · {item.mobile_number}
                    </span>
                    <span
                      className={`font-semibold ${
                        item.status === 'PENDING'
                          ? 'text-amber-700'
                          : item.status === 'APPROVED'
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {item.summary}
                  </p>
                  {item.status === 'PENDING' ? (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onApprove(item.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onReject(item.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-red-300 bg-white text-red-700 hover:bg-red-50 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 font-mono">
                      {item.reviewed_by} · {item.reviewed_at}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Turn Latency Readout with Visual TTFR/Total Proportion Bars */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-xs font-semibold text-slate-800">
              Latency Readout (ms)
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {latencies.length} turns
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mb-3">
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-[11px] text-slate-500">Last TTFR / Avg</div>
              <div className="font-mono text-sm font-semibold text-blue-800 tabular-nums mt-0.5">
                {latestLatency ? `${latestLatency.ttfr_ms}ms` : '—'}
                {latencies.length > 0 && (
                  <span className="text-xs font-normal text-slate-500">
                    {' '}
                    / {avgTtfr}ms
                  </span>
                )}
              </div>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-[11px] text-slate-500">Last Total / Avg</div>
              <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {latestLatency ? `${latestLatency.total_ms}ms` : '—'}
                {latencies.length > 0 && (
                  <span className="text-xs font-normal text-slate-500">
                    {' '}
                    / {avgTotal}ms
                  </span>
                )}
              </div>
            </div>
          </div>

          {latencies.length > 0 && (
            <div className="space-y-2">
              {latencies.map((row) => {
                const totalPct = Math.max(8, Math.round((row.total_ms / maxTotalMs) * 100));
                const ttfrPct = Math.max(
                  5,
                  Math.min(totalPct, Math.round((row.ttfr_ms / maxTotalMs) * 100))
                );
                return (
                  <div key={`${row.turn_number}-${row.timestamp}`} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-700 font-medium">
                        T{row.turn_number}
                        {row.barge_in ? ' · Barge-in' : ''}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {row.ttfr_ms}ms / {row.total_ms}ms
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden relative">
                      <div
                        className="absolute inset-y-0 left-0 bg-slate-300 rounded-full"
                        style={{ width: `${totalPct}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 bg-blue-600 rounded-full"
                        style={{ width: `${ttfrPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Action Execution Log */}
        <div className="p-4">
          <h3 className="text-xs font-semibold text-slate-800 mb-2.5">
            Action Execution Log
          </h3>
          {actionLogs.length === 0 ? (
            <p className="text-xs text-slate-500">
              Gemini function calls against the in-memory telecom ledger stream here in
              real time.
            </p>
          ) : (
            <div className="space-y-2">
              {actionLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 border border-slate-200 rounded-md bg-white space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-900 truncate">
                      {log.tool_name}
                    </span>
                    <span
                      className={`text-[11px] font-mono font-medium shrink-0 ${
                        log.status === 'blocked'
                          ? 'text-red-700'
                          : log.status === 'queued'
                          ? 'text-amber-700'
                          : log.status === 'escalated'
                          ? 'text-red-700'
                          : log.status === 'staff'
                          ? 'text-emerald-700'
                          : 'text-blue-700'
                      }`}
                    >
                      {log.status} · {log.duration_ms}ms
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 break-all">
                    args: {JSON.stringify(log.args)}
                  </div>
                  <div className="text-xs text-slate-700 leading-relaxed">
                    {typeof log.result.message === 'string'
                      ? log.result.message
                      : JSON.stringify(log.result).slice(0, 160)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
