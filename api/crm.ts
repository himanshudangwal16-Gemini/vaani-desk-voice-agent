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

interface AccountRecord {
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

interface ComplaintRecord {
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

interface TransactionRecord {
  transaction_id: string;
  mobile_number: string;
  amount: number;
  date: string;
  channel: string;
  status: 'posted' | 'not_posted';
}

interface ApprovalItem {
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

interface EscalationRecord {
  escalation_id: string;
  reason: string;
  summary: string;
  sentiment: 'calm' | 'frustrated' | 'angry';
  mobile_number?: string;
  auto_triggered: boolean;
  created_at: string;
  acknowledged: boolean;
}

interface LedgerState {
  accounts: Record<string, AccountRecord>;
  complaints: Record<string, ComplaintRecord>;
  transactions: Record<string, TransactionRecord>;
  callbacks: Array<{
    callback_id: string;
    mobile_number: string;
    preferred_time: string;
    status: 'SCHEDULED' | 'COMPLETED';
    created_at: string;
  }>;
  approvals: ApprovalItem[];
  escalations: EscalationRecord[];
}

function createSeedLedger(): LedgerState {
  return {
    accounts: {
      '9876543210': {
        mobile_number: '9876543210',
        customer_name: 'Ramesh Kumar',
        city: 'Jaipur',
        plan_type: 'postpaid',
        plan_name: 'Postpaid Pro 999',
        bill_amount: 2990.72,
        bill_generated_date: '09-Nov-2026',
        due_date: '19-Nov-2026',
        bill_status: 'OVERDUE',
        barred: true,
        barred_services: ['Outgoing Calls', 'Mobile Data'],
        open_complaints: ['NW-88321'],
        payment_verified: false,
        verified_transaction_id: null,
      },
      '9123456780': {
        mobile_number: '9123456780',
        customer_name: 'Priya Nair',
        city: 'Coimbatore',
        plan_type: 'prepaid',
        plan_name: 'Unlimited 5G 299',
        bill_amount: null,
        bill_generated_date: null,
        due_date: null,
        bill_status: 'ACTIVE',
        barred: false,
        barred_services: [],
        open_complaints: [],
        payment_verified: true,
        verified_transaction_id: null,
      },
    },
    complaints: {
      'NW-88321': {
        complaint_id: 'NW-88321',
        mobile_number: '9876543210',
        issue_type: 'No Mobile Data / Internet Down',
        description: 'Customer reports no internet connectivity for 3 days in Jaipur.',
        status: 'OPEN',
        created_date: '27-Nov-2026',
        age_hours: 74,
        age_label: '3 days (74 hours)',
        target_sla_hours: 48,
      },
    },
    transactions: {
      'TXN-7741': {
        transaction_id: 'TXN-7741',
        mobile_number: '9876543210',
        amount: 2990.72,
        date: '05-Nov-2026',
        channel: 'UPI / Retail Kiosk',
        status: 'posted',
      },
    },
    callbacks: [],
    approvals: [],
    escalations: [],
  };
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
  return digits.length > 10 ? digits.slice(-10) : digits;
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

function runTool(ledger: LedgerState, toolName: string, args: Record<string, unknown>) {
  const next: LedgerState = JSON.parse(JSON.stringify(ledger)) as LedgerState;
  const ts = nowTime();
  let result: Record<string, unknown> = { found: false };
  let status: 'success' | 'blocked' | 'queued' | 'escalated' | 'staff' = 'success';

  if (toolName === 'lookup_account') {
    const mobile = normalizePhone(args.mobile_number || '9876543210');
    const acct = next.accounts[mobile];
    result = acct ? { found: true, account: acct } : { found: false, mobile_number: mobile };
  } else if (toolName === 'check_complaint_status') {
    const cmpId = String(args.complaint_id || 'NW-88321').toUpperCase();
    const cmp = next.complaints[cmpId];
    result = cmp ? { found: true, complaint: cmp } : { found: false, complaint_id: cmpId };
  } else if (toolName === 'verify_payment') {
    const txnId = String(args.transaction_id || 'TXN-7741').toUpperCase();
    const txn = next.transactions[txnId];
    if (txn && txn.status === 'posted') {
      const acct = next.accounts[txn.mobile_number];
      if (acct) {
        acct.payment_verified = true;
        acct.verified_transaction_id = txnId;
      }
      result = { verified: true, status: 'posted', transaction: txn };
    } else {
      result = { verified: false, status: 'not_posted', transaction_id: txnId };
    }
  } else if (toolName === 'request_service_restoration') {
    const mobile = normalizePhone(args.mobile_number || '9876543210');
    const txnId = String(args.transaction_id || 'TXN-7741').toUpperCase();
    const item: ApprovalItem = {
      id: `APR-${Date.now().toString().slice(-4)}`,
      type: 'SERVICE_RESTORATION',
      mobile_number: mobile,
      summary: `Restore Outgoing Calls & Mobile Data for ${mobile} (verified ${txnId})`,
      transaction_id: txnId,
      amount: next.transactions[txnId]?.amount,
      created_at: ts,
      status: 'PENDING',
    };
    next.approvals.unshift(item);
    status = 'queued';
    result = { queued: true, approval: item };
  } else if (toolName === 'escalate_to_human') {
    const mobile = normalizePhone(args.mobile_number || '9876543210');
    const esc: EscalationRecord = {
      escalation_id: `ESC-${Date.now().toString().slice(-4)}`,
      reason: String(args.reason || 'Customer requested supervisor'),
      summary: `Live call escalated for ${mobile}`,
      sentiment: 'angry',
      mobile_number: mobile,
      auto_triggered: true,
      created_at: ts,
      acknowledged: false,
    };
    next.escalations.unshift(esc);
    status = 'escalated';
    result = { escalated: true, escalation: esc };
  }

  return {
    ledger: next,
    result,
    logEntry: {
      id: `LOG-${Date.now()}`,
      timestamp: ts,
      tool_name: toolName,
      args,
      result,
      status,
      duration_ms: 4,
    },
  };
}

function reviewApproval(
  ledger: LedgerState,
  approvalId: string,
  decision: 'APPROVED' | 'REJECTED'
) {
  const next: LedgerState = JSON.parse(JSON.stringify(ledger)) as LedgerState;
  const ts = nowTime();
  const target = next.approvals.find((a) => a.id === approvalId);
  if (target) {
    target.status = decision;
    target.reviewed_at = ts;
    target.reviewed_by = 'Frontline Supervisor';
    if (decision === 'APPROVED') {
      const acct = next.accounts[target.mobile_number];
      if (acct) {
        acct.barred = false;
        acct.barred_services = [];
        acct.bill_status = 'PAID';
      }
    }
  }
  return {
    ledger: next,
    logEntry: {
      id: `STAFF-${Date.now()}`,
      timestamp: ts,
      tool_name: `staff_${decision.toLowerCase()}`,
      args: { approval_id: approvalId, decision },
      result: { approval_id: approvalId, status: decision },
      status: 'staff' as const,
      duration_ms: 3,
    },
  };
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
  const currentLedger = (body.ledger as LedgerState) || createSeedLedger();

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
    const out = runTool(currentLedger, toolName, args);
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
    const out = reviewApproval(currentLedger, approvalId, decision);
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
