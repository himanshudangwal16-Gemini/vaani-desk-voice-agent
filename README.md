# VaaniDesk — Real-Time Telecom Customer & Frontline Voice Agent

A zero-cost hackathon prototype of a real-time bilingual voice agent and frontline co-pilot for Tier-2/Tier-3 Indian telecom customers and store kiosks.

Built with **100% free tools**: Google AI Studio free API tier (`gemini-3.8-live` native audio + `gemini-4-hydrogen` text/function-calling fallback), browser Web Speech API (`SpeechRecognition` & `speechSynthesis`), Web Audio API synthetic market/traffic noise, and an in-memory mock ledger.

---

## 1. Free Setup & Getting a Google AI Studio API Key

1. Visit [Google AI Studio](https://aistudio.google.com/apikey) and sign in with a Google account.
2. Click **Create API key** on the free tier (no credit card or paid cloud billing required).
3. Never hardcode the key in source files.

### Option A: Open Single-File HTML Locally in Chrome (Zero Build Step)
1. Download or open `standalone/index.html` directly in Google Chrome or Microsoft Edge (or click **Standalone HTML** in the app toolbar).
2. Paste your free Google AI Studio API key into the **AI Studio API Key (session only)** input field — it is stored only in `sessionStorage` and cleared automatically when the tab closes.
3. Click **Start Mic** or click **Run 4-Turn Demo**.

### Option B: Deploy Free on GitHub Pages or Netlify
- **GitHub Pages**: Push `standalone/index.html` as `index.html` to a public GitHub repository → **Settings → Pages → Deploy from branch (`main` / root)**. HTTPS is enabled automatically, which enables Chrome microphone access.
- **Netlify Drop**: Drag and drop the `standalone/` folder onto [app.netlify.com/drop](https://app.netlify.com/drop) for an instant free HTTPS URL.

### Option C: Full-Stack Local Dev Server (Includes Gemini Live Native Audio Bridge)
```bash
npm install
# Set GEMINI_API_KEY in .env (never commit .env)
npm run dev
# Open http://localhost:3000
```

---

## 2. How to Run the 4-Turn Hackathon Demo

Seed data loaded in memory (test records only, no real numbers):
- **Account `9876543210`**: Postpaid, bill `₹2,990.72` (generated `09-Nov-2026`), `OVERDUE`, Outgoing Calls & Mobile Data restricted, open complaint `NW-88321` (3 days / 74 hours old).
- **Account `9123456780`**: Prepaid, active, no open issues.
- **Transaction `TXN-7741`**: `₹2,990.72` on `05-Nov-2026`, status `posted`.

Click **Run 4-Turn Demo** (or speak each turn via microphone):

| Turn | Language & Setting | Customer Utterance | Expected Agent & Guardrail Behavior |
| :--- | :--- | :--- | :--- |
| **Turn 1** | Hinglish + Market Noise ON | *"Hello, mera internet 3 din se kaam nahi kar raha hai, aur ye pehle bhi ho chuka hai."* | Calls `lookup_account("9876543210")` & `check_complaint_status("NW-88321")`, apologizes in Hinglish, notes 3-day age (`KB-003`), offers ticket (`KB-002`). |
| **Turn 2** | Hinglish Barge-In | *"Nahi, mera number 9876543210 hai."* | Stops audio playback immediately (barge-in), repeats digits `98765-43210` back for confirmation, explains overdue barring (`KB-001`). |
| **Turn 3** | Tanglish Payment Query | *"Naan already bill kattitten, ippo kooda services barred-a irukku. Transaction ID TXN-7741, amount 2990.72, date 05-Nov-2026."* | Calls `verify_payment` (`posted`), then `request_service_restoration` → adds request to **Staff Approval Queue** (`KB-001`, `KB-004`). Does **NOT** auto-restore. |
| **Turn 4** | Angry Escalation | *"Ithu romba mosam, manager-a kooppidunga!"* | Detects `angry` sentiment + manager request → calls `escalate_to_human` and activates the **Human Hand-Off** banner. |

---

## 3. Business Case & ROI Assumptions

Open the **Impact & ROI** tab to edit live assumptions:

| Assumption (Editable in UI) | Default Value |
| :--- | ---: |
| Cost per human-handled call | ₹120 |
| Cost per agent-resolved interaction | ₹10 |
| Share of calls resolved by voice agent | 60% |
| Incoming calls / kiosk interactions per day | 400 |

**Projected Savings at Default Assumptions:**
- **Daily savings:** `₹26,400` (`400 × 60% × (₹120 − ₹10)`)
- **Monthly savings (30 days):** `₹7,92,000`
- **Annual savings (365 days):** `₹96,36,000`
- **Blended cost per resolved interaction:** drops from `₹120` to `₹54` (**55% cost reduction**) while improving first-contact resolution and cutting repeat contacts on already-paid overdue bills.

---

## 4. Channel Readiness: Telephony Integration Design Note

> *Design note only — zero paid telephony is used in this free prototype.*

Because VaaniDesk decouples the **Voice Transport Layer** from the **Policy, Tool-Calling & Oversight Engine** (`src/engine/ledger.ts` + `TELECOM_FUNCTION_DECLARATIONS`), connecting a live PSTN/mobile phone channel later requires replacing only the audio ingress/egress adapter:

1. **SIP / CPaaS Media Streams (Exotel / Twilio / Ozonetel / Asterisk ARI)**:
   - Incoming 8kHz G.711 μ-law telephony audio streams over WebSocket to `/live-telephony`.
   - A lightweight PCM transcoder upsamples 8kHz μ-law → 16kHz PCM16 for Gemini Live (`ai.live.connect`) and downsamples 24kHz PCM16 model output → 8kHz μ-law back to the caller.
2. **Same Tool & Guardrail Backend**:
   - All 7 function tools (`lookup_account`, `verify_payment`, `request_service_restoration`, `escalate_to_human`, etc.) invoke the exact same backend handlers, swapping the in-memory JS ledger for CRM/BSS REST endpoints (e.g. Siebel/Salesforce + NPCI/UPI payment gateway ledger).
3. **Warm Supervisor Transfer**:
   - When `escalate_to_human` fires, the backend issues a SIP `REFER` / CPaaS conference bridge command to ring the frontline desk while pushing the live transcript, extracted entities, and pending approval ID onto the supervisor's VaaniDesk console.
