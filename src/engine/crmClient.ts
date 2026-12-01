import { executeLedgerTool, reviewApprovalInLedger } from './ledger';
import type { ActionLogEntry, CrmApiStatus, MockLedgerState } from '../types';

export async function pingCrmApi(): Promise<CrmApiStatus> {
  const started = performance.now();
  try {
    const resp = await fetch('/api/crm?action=status', { method: 'GET' });
    const latency = Math.max(1, Math.round(performance.now() - started));
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as {
      mode?: 'external_crm' | 'serverless_rest';
      endpoint?: string;
    };
    return {
      connected: true,
      mode: data.mode || 'serverless_rest',
      endpoint: data.endpoint || '/api/crm',
      last_latency_ms: latency,
      last_checked_at: new Date().toLocaleTimeString('en-IN', { hour12: false }),
      total_api_calls: 1,
    };
  } catch {
    return {
      connected: false,
      mode: 'local_fallback',
      endpoint: 'local-ledger-fallback',
      last_latency_ms: Math.max(1, Math.round(performance.now() - started)),
      last_checked_at: new Date().toLocaleTimeString('en-IN', { hour12: false }),
      total_api_calls: 0,
    };
  }
}

export async function syncApprovalViaCrmApi(
  currentLedger: MockLedgerState,
  approvalId: string,
  decision: 'APPROVED' | 'REJECTED'
): Promise<{
  ledger: MockLedgerState;
  logEntry: ActionLogEntry;
  mode: CrmApiStatus['mode'];
  latencyMs: number;
}> {
  const started = performance.now();
  try {
    const resp = await fetch('/api/crm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'review_approval',
        approvalId,
        decision,
        ledger: currentLedger,
      }),
    });
    if (!resp.ok) {
      throw new Error(`CRM API ${resp.status}`);
    }
    const data = (await resp.json()) as {
      ledger: MockLedgerState;
      logEntry: ActionLogEntry;
      mode?: CrmApiStatus['mode'];
    };
    return {
      ledger: data.ledger,
      logEntry: data.logEntry,
      mode: data.mode || 'serverless_rest',
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
    };
  } catch {
    const local = reviewApprovalInLedger(currentLedger, approvalId, decision);
    return {
      ledger: local.ledger,
      logEntry: local.logEntry,
      mode: 'local_fallback',
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
    };
  }
}

export async function syncToolViaCrmApi(
  currentLedger: MockLedgerState,
  toolName: string,
  args: Record<string, unknown>
): Promise<{
  ledger: MockLedgerState;
  logEntry: ActionLogEntry;
  mode: CrmApiStatus['mode'];
  latencyMs: number;
}> {
  const started = performance.now();
  try {
    const resp = await fetch('/api/crm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'execute_tool',
        toolName,
        args,
        ledger: currentLedger,
      }),
    });
    if (!resp.ok) {
      throw new Error(`CRM API ${resp.status}`);
    }
    const data = (await resp.json()) as {
      ledger: MockLedgerState;
      logEntry: ActionLogEntry;
      mode?: CrmApiStatus['mode'];
    };
    return {
      ledger: data.ledger,
      logEntry: data.logEntry,
      mode: data.mode || 'serverless_rest',
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
    };
  } catch {
    const local = executeLedgerTool(currentLedger, toolName, args);
    return {
      ledger: local.ledger,
      logEntry: local.logEntry,
      mode: 'local_fallback',
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
    };
  }
}
