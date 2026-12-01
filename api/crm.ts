import { executeLedgerTool, reviewApprovalInLedger } from '../src/engine/ledger';
import { createInitialLedger } from '../src/data/seed';
import type { MockLedgerState } from '../src/types';

interface ApiReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiRes {
  status: (code: number) => ApiRes;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function parseBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return raw as Record<string, unknown>;
}

export default async function handler(req: ApiReq, res: ApiRes) {
  const started = Date.now();
  res.setHeader('Cache-Control', 'no-store');

  const externalCrmUrl = process.env.CRM_API_BASE_URL || process.env.BILLING_API_BASE_URL;
  const externalApiKey = process.env.CRM_API_KEY || process.env.BILLING_API_KEY;
  const mode = externalCrmUrl ? 'external_crm' : 'serverless_rest';

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      mode,
      endpoint: externalCrmUrl || '/api/crm',
      external_configured: Boolean(externalCrmUrl),
      http_latency_ms: Math.max(1, Date.now() - started),
      checked_at: new Date().toISOString(),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = parseBody(req.body);
  const action = String(body.action || '');
  const currentLedger = (body.ledger as MockLedgerState) || createInitialLedger();

  // If external enterprise CRM/Billing URL is configured, proxy to it with Bearer auth
  if (externalCrmUrl) {
    try {
      const upstreamResp = await fetch(`${externalCrmUrl.replace(/\/$/, '')}/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(externalApiKey ? { Authorization: `Bearer ${externalApiKey}` } : {}),
        },
        body: JSON.stringify(body),
      });
      if (upstreamResp.ok) {
        const upstreamData = (await upstreamResp.json()) as Record<string, unknown>;
        return res.status(200).json({
          ...upstreamData,
          ok: true,
          mode: 'external_crm',
          endpoint: externalCrmUrl,
          http_latency_ms: Math.max(1, Date.now() - started),
        });
      }
    } catch {
      // Fall through to serverless REST adapter if upstream CRM is unreachable
    }
  }

  if (action === 'execute_tool') {
    const toolName = String(body.toolName || '');
    const args = (body.args as Record<string, unknown>) || {};
    const out = executeLedgerTool(currentLedger, toolName, args);
    return res.status(200).json({
      ok: true,
      mode,
      endpoint: '/api/crm',
      http_latency_ms: Math.max(1, Date.now() - started),
      result: out.result,
      logEntry: out.logEntry,
      ledger: out.ledger,
    });
  }

  if (action === 'review_approval') {
    const approvalId = String(body.approvalId || '');
    const decision = body.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    const out = reviewApprovalInLedger(currentLedger, approvalId, decision);
    return res.status(200).json({
      ok: true,
      mode,
      endpoint: '/api/crm',
      http_latency_ms: Math.max(1, Date.now() - started),
      logEntry: out.logEntry,
      ledger: out.ledger,
    });
  }

  return res.status(400).json({ ok: false, error: `Unknown CRM action: ${action}` });
}
