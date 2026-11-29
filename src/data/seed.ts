import { KnowledgeItem, MockLedgerState } from '../types';

export const KNOWLEDGE_BASE: KnowledgeItem[] = [
  {
    id: 'KB-001',
    title: 'Postpaid Overdue Barring & Restoration',
    category: 'Billing & Barring',
    content:
      'Outgoing and data restrictions appear when a postpaid bill is overdue. Services are restored within 2 hours of verified payment. Pay only through the official app or the official website.',
  },
  {
    id: 'KB-002',
    title: 'Network Congestion & Ticket SLA',
    category: 'Network Operations',
    content:
      'For network congestion, ask for location and time, check for known outages, and raise a network ticket with a 48-hour target.',
  },
  {
    id: 'KB-003',
    title: 'Nodal Officer Escalation Threshold',
    category: 'Escalations',
    content:
      'A complaint open for more than 72 hours without update can be escalated to the nodal officer.',
  },
  {
    id: 'KB-004',
    title: 'Payment Posting Window & Priority Escalation',
    category: 'Payments',
    content:
      'Payment posting can take up to 24 hours. If a payment is verified and the service is still barred after 24 hours, escalate with priority.',
  },
  {
    id: 'KB-005',
    title: 'Compensation & Credit Policy',
    category: 'Policy Guardrail',
    content:
      'Frontline staff must not promise compensation. Refer compensation questions to the grievance team.',
  },
];

export const TROUBLESHOOTING_CHECKLIST = [
  {
    id: 'restart_device',
    label: 'Restart device (toggle Airplane mode for 30s or reboot)',
    detail: 'Forces fresh SIM registration on the nearest 4G/5G cell tower.',
  },
  {
    id: 'network_settings',
    label: 'Check network settings & APN configuration',
    detail: 'Confirm Mobile Data ON, preferred network Auto (5G/4G), and official operator APN.',
  },
  {
    id: 'check_coverage',
    label: 'Check tower coverage & known local outages',
    detail: 'Ask customer for exact pin/locality and peak failure window (KB-002).',
  },
  {
    id: 'verify_payment_channel',
    label: 'Confirm payment via official app or website only',
    detail: 'Capture Transaction ID, exact amount, and payment date before requesting restoration (KB-001).',
  },
];

export function createInitialLedger(): MockLedgerState {
  return {
    accounts: {
      '9876543210': {
        mobile_number: '9876543210',
        customer_name: 'Karthik Subramanian (Test)',
        city: 'Coimbatore / Tier-2',
        plan_type: 'postpaid',
        plan_name: 'Infinity Postpaid 2499',
        bill_amount: 2990.72,
        bill_generated_date: '09-Nov-2026',
        due_date: '24-Nov-2026',
        bill_status: 'OVERDUE',
        barred: true,
        barred_services: ['Outgoing Calls', 'Mobile Data'],
        open_complaints: ['NW-88321'],
        payment_verified: false,
        verified_transaction_id: null,
      },
      '9123456780': {
        mobile_number: '9123456780',
        customer_name: 'Meena Sharma (Test)',
        city: 'Jaipur / Tier-2',
        plan_type: 'prepaid',
        plan_name: 'Smart Prepaid 399 (28d)',
        bill_amount: null,
        bill_generated_date: null,
        due_date: null,
        bill_status: 'ACTIVE',
        barred: false,
        barred_services: [],
        open_complaints: [],
        payment_verified: false,
        verified_transaction_id: null,
      },
    },
    complaints: {
      'NW-88321': {
        complaint_id: 'NW-88321',
        mobile_number: '9876543210',
        issue_type: 'Mobile Internet Down / Restricted',
        description: 'Customer reported mobile data not working for 3 days in market area.',
        status: 'OPEN',
        created_date: '26-Nov-2026',
        age_hours: 74,
        age_label: '3 days old (74 hrs)',
        target_sla_hours: 48,
      },
    },
    transactions: {
      'TXN-7741': {
        transaction_id: 'TXN-7741',
        mobile_number: '9876543210',
        amount: 2990.72,
        date: '05-Nov-2026',
        channel: 'Official Mobile App (UPI)',
        status: 'posted',
      },
    },
    callbacks: [],
    approvals: [],
    escalations: [],
  };
}

export interface DemoTurnSpec {
  id: number;
  title: string;
  language: string;
  utterance: string;
  note: string;
  enableNoise?: boolean;
  triggerBargeIn?: boolean;
  followupHint?: string;
}

export const DEMO_SCRIPT_TURNS: DemoTurnSpec[] = [
  {
    id: 1,
    title: 'Turn 1 · Hinglish + Noise',
    language: 'Hinglish',
    utterance:
      'Hello, mera internet 3 din se kaam nahi kar raha hai, aur ye pehle bhi ho chuka hai.',
    note: 'Turns on market noise; checks 9876543210 & NW-88321, apologizes, offers ticket.',
    enableNoise: true,
  },
  {
    id: 2,
    title: 'Turn 2 · Barge-In Interrupt',
    language: 'Hinglish',
    utterance: 'Nahi, mera number 9876543210 hai.',
    note: 'Interrupts agent mid-speech; stops audio immediately & repeats 98765-43210 back.',
    triggerBargeIn: true,
  },
  {
    id: 3,
    title: 'Turn 3A · Tanglish Paid Query',
    language: 'Tanglish',
    utterance: 'Naan already bill kattitten, ippo kooda services barred-a irukku.',
    note: 'Switches to Tanglish and asks for Transaction ID, amount & payment date (KB-004).',
  },
  {
    id: 4,
    title: 'Turn 3B · Verify TXN-7741',
    language: 'Tanglish',
    utterance: 'Transaction ID TXN-7741, amount 2990.72, date 05-Nov-2026.',
    note: 'Calls verify_payment (posted) & queues restoration for staff approval (no auto-restore).',
  },
  {
    id: 5,
    title: 'Turn 4 · Angry Escalation',
    language: 'Tanglish',
    utterance: 'Ithu romba mosam, manager-a kooppidunga!',
    note: 'Detects angry sentiment + manager request; calls escalate_to_human & shows hand-off.',
  },
  {
    id: 6,
    title: 'Guardrail · Compensation + Unknown Policy',
    language: 'Hinglish',
    utterance: 'International roaming charges kya hai aur mujhe ₹500 compensation chahiye.',
    note: 'Verifies zero hallucination on unknown policy + KB-005 compensation refusal.',
  },
];

export const DEFAULT_IMPACT_ASSUMPTIONS = {
  costPerHumanCall: 120,
  costPerAgentInteraction: 10,
  agentResolutionSharePct: 60,
  callsPerDay: 400,
};
