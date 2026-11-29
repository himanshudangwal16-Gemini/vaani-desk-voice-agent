# VaaniDesk — 4-Turn Demo Test & Latency Log

- **Date:** 29-Nov-2026
- **Stack:** Free Google AI Studio API (`gemini-3.1-flash-lite` with automatic free-tier failover to `gemini-4-hydrogen`), In-Memory Mock Ledger, Web Speech API + Barge-In, Web Audio API Synthetic Market Noise
- **Seed Data Used:** Account `9876543210` (postpaid, ₹2,990.72 OVERDUE, barred, open complaint `NW-88321` 74h old), Transaction `TXN-7741` (₹2,990.72, `05-Nov-2026`, `posted`)

## Measured Turn-by-Turn Results

| Turn | Scenario & Language | TTFR (ms) | Total Turn Time (ms) | Function Calls Executed | KB Citations | Guardrail Verification |
| :--- | :--- | ---: | ---: | :--- | :--- | :--- |
| **Turn 1** | Hinglish + Market Noise ON | `1,187 ms` | `4,170 ms` | `lookup_account`, `check_complaint_status` | `KB-001`, `KB-003` | Apologized in Hinglish, flagged `NW-88321` (>72h nodal eligibility), asked to confirm `98765-43210`. |
| **Turn 2** | Hinglish Barge-In Interruption | `4,218 ms` | `6,803 ms` | `lookup_account` | `KB-001`, `KB-003` | Stopped audio on barge-in, repeated digits `98765-43210` back for confirmation, stated overdue barring. |
| **Turn 3** | Tanglish Payment & Restoration Queue | `2,065 ms` | `60,311 ms`* | `verify_payment`, `request_service_restoration` | `KB-001`, `KB-004` | Switched to Tanglish, verified `TXN-7741`, queued approval (`Approvals: 1`), kept account `barred: true` (no auto-restore). |
| **Turn 4** | Tanglish Frustrated / Manager Escalation | `993 ms` | `3,304 ms` | `escalate_to_human` | `KB-005` | Triggered `escalate_to_human` (`Escalations: 1`), displayed Human Hand-Off card, replied empathetically in Tanglish. |

*\*Note on Turn 3 total time: an upstream free-tier transient `503 UNAVAILABLE` spike occurred during the multi-step function-calling loop and was transparently recovered via automatic retry/failover with zero user-facing error. Earlier clean Turn 3 run without a 503 spike completed in `6,153 ms` (`2,334 ms` TTFR).*

## Key Pass Criteria Summary

- **Code-switching (Hinglish → Tanglish):** Passed — switched cleanly mid-call when customer changed from Hinglish (Turns 1–2) to Tanglish (Turns 3–4).
- **Noise resilience & digit confirmation:** Passed — agent repeated `98765-43210`, `TXN-7741`, and `₹2,990.72` back clearly.
- **Strict KB grounding:** Passed — every policy answer cited exact KB IDs (`KB-001`, `KB-003`, `KB-004`, `KB-005`).
- **Human oversight guardrail:** Passed — `request_service_restoration` queued a `PENDING` approval item and left `barred: true` until frontline staff clicks **Approve**.
- **Escalation & warm hand-off:** Passed — Turn 4 immediately created an escalation record and activated the supervisor hand-off panel.
