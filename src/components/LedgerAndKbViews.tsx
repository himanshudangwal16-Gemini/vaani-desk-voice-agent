import React from 'react';
import { RefreshCw } from 'lucide-react';
import { KNOWLEDGE_BASE } from '../data/seed';
import { CrmApiStatus, MockLedgerState } from '../types';

export const LedgerView: React.FC<{
  ledger: MockLedgerState;
  crmStatus?: CrmApiStatus;
  onPingCrm?: () => void;
}> = ({ ledger, crmStatus, onPingCrm }) => {
  const accounts = Object.values(ledger.accounts);
  const complaints = Object.values(ledger.complaints);
  const transactions = Object.values(ledger.transactions);

  const modeLabel =
    crmStatus?.mode === 'external_crm'
      ? 'Live External CRM/Billing API'
      : crmStatus?.mode === 'serverless_rest'
        ? 'Live Serverless CRM REST (/api/crm)'
        : 'Local Ledger Fallback';

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Live CRM &amp; Billing API Ledger
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Connected via REST adapter (<span className="font-mono">{crmStatus?.endpoint || '/api/crm'}</span>). Every tool call and staff approval syncs with the CRM/Billing API.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                crmStatus?.connected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span className="font-semibold text-slate-800">{modeLabel}</span>
            {crmStatus?.last_latency_ms != null && (
              <span className="font-mono text-slate-500">
                · {crmStatus.last_latency_ms}ms
              </span>
            )}
            {typeof crmStatus?.total_api_calls === 'number' && (
              <span className="font-mono text-slate-500">
                · {crmStatus.total_api_calls} calls
              </span>
            )}
          </div>
          {onPingCrm && (
            <button
              type="button"
              onClick={onPingCrm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Ping CRM API
            </button>
          )}
        </div>
      </div>

      {/* Accounts Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Subscriber Accounts ({accounts.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                <th className="px-4 py-2.5 font-medium">Mobile Number</th>
                <th className="px-4 py-2.5 font-medium">Plan</th>
                <th className="px-4 py-2.5 font-medium text-right">Bill Amount</th>
                <th className="px-4 py-2.5 font-medium">Bill Status</th>
                <th className="px-4 py-2.5 font-medium">Barred Status</th>
                <th className="px-4 py-2.5 font-medium">Payment Verified</th>
                <th className="px-4 py-2.5 font-medium">Open Complaints</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((acct) => (
                <tr key={acct.mobile_number} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                    {acct.mobile_number}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {acct.plan_name} ({acct.plan_type})
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                    {acct.bill_amount !== null
                      ? `₹${acct.bill_amount.toFixed(2)}`
                      : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`font-mono font-semibold ${
                        acct.bill_status === 'OVERDUE'
                          ? 'text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {acct.bill_status}
                    </span>
                    {acct.bill_generated_date && (
                      <span className="text-slate-400 ml-1.5 font-mono">
                        ({acct.bill_generated_date})
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {acct.barred ? (
                      <span className="text-red-700 font-semibold">
                        Barred ({acct.barred_services.join(', ')})
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">Active</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {acct.payment_verified ? (
                      <span className="text-emerald-700 font-semibold">
                        Yes ({acct.verified_transaction_id})
                      </span>
                    ) : (
                      <span className="text-slate-400">No</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-700">
                    {acct.open_complaints.length > 0
                      ? acct.open_complaints.join(', ')
                      : 'None'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Complaints & Transactions Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Complaints Ledger ({complaints.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                  <th className="px-4 py-2.5 font-medium">ID</th>
                  <th className="px-4 py-2.5 font-medium">Mobile</th>
                  <th className="px-4 py-2.5 font-medium">Issue</th>
                  <th className="px-4 py-2.5 font-medium">Age / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {complaints.map((c) => (
                  <tr key={c.complaint_id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                      {c.complaint_id}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700 tabular-nums">
                      {c.mobile_number}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{c.issue_type}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {c.age_label} · {c.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Payment Transactions ({transactions.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                  <th className="px-4 py-2.5 font-medium">TXN ID</th>
                  <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {transactions.map((t) => (
                  <tr key={t.transaction_id}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {t.transaction_id}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      ₹{t.amount.toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{t.date}</td>
                    <td className="px-4 py-2.5 text-emerald-700 font-semibold">
                      {t.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Scheduled Callbacks */}
      {ledger.callbacks.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Scheduled Callbacks ({ledger.callbacks.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {ledger.callbacks.map((cb) => (
              <div
                key={cb.callback_id}
                className="px-4 py-2.5 flex items-center justify-between font-mono"
              >
                <span>
                  {cb.callback_id} · {cb.mobile_number}
                </span>
                <span className="text-slate-600">
                  {cb.preferred_time} · {cb.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export const KnowledgeBaseView: React.FC = () => {
  return (
    <div className="max-w-[1100px] mx-auto px-6 py-6 space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900">
          Grounded Policy Knowledge Base
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          VaaniDesk is strictly restricted to answering policy queries from these 5
          entries and must cite the KB ID inline. Unlisted policies are declined without
          hallucination.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {KNOWLEDGE_BASE.map((item) => (
          <article key={item.id} className="p-5 space-y-1.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-semibold text-blue-800">{item.id}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500">{item.category}</span>
            </div>
            <h2 className="text-sm font-semibold text-slate-900">{item.title}</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{item.content}</p>
          </article>
        ))}
      </div>
    </div>
  );
};
