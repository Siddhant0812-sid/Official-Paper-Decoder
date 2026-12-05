# Official Paper Decoder: From Confusing Notice to Clear Next Step

**Track:** Civic Track (Google AI Studio + Cloud Run)

## Problem
Many citizens in Pune and across Maharashtra receive property tax notices, traffic e-challans, and 7/12 land records in dense English or formal legal Marathi. They often do not know what the document means, how much time they have, what penalty applies if they ignore it, or which exact office to visit with which papers. Missed deadlines turn into avoidable penalties or reliance on paid middlemen.

## What We Built
A mobile-first web app where a citizen photographs a document and gets, in **Marathi, Hindi, or simple English**:
1. A plain-language explanation (Class 8 reading level) with one-tap **Voice Read-Aloud** (Gemini 3.8 TTS) for senior citizens and low-literacy users
2. Key extracted fields (amount, due date, notice/reference number, property/vehicle/consumer ID)
3. The exact deadline, penalty for ignoring it, **Scam-Shield** alerts, and **7/12 Encumbrance (`बोजा`)** checks
4. The exact office, official portal link, and documents to carry
5. A voice-powered **"Draft a Grievance / RTI"** follow-up button prefilled from the decoded document
6. **AI Civic Auto-Pilot (Agentic Automation):** A multi-step Gemini Function-Calling agent that autonomously verifies links against official domains, calculates exact days-remaining & late penalties, generates downloadable `.ics` calendar reminders, formats PII-masked WhatsApp family alerts, and auto-drafts formal Grievance/RTI/Cybercrime letters with live tool execution proof-of-work.

## How It Works
- **Gemini (`gemini-4-hydrogen` + `gemini-3.8-flash-lite-tts` via `@google/genai`):** Reads the uploaded document image into strict structured JSON (`responseJsonSchema`), runs an autonomous multi-turn Function-Calling agent loop (`POST /api/agent/run` over SSE), and synthesizes Marathi/Hindi/English voice read-aloud audio.
- **Grounded Rules (`rules.json`):** Deadlines, penalties, official portals, and document checklists are grounded in a curated rules file for **Pune & Maharashtra across 5 document types (PMC Property Tax Notice, Maharashtra/Pune Traffic e-Challan, Mahabhulekh 7/12 Extract, MSEDCL Electricity Bill, and PMC/PCMC Water Tax Notice)**—not model memory. Uncertain or unreadable fields are set to `null` and flagged in `unclear_fields`.
- **Privacy & Trust:** Images are processed strictly in memory (`multer.memoryStorage()`, `store: false`), Aadhaar and PAN numbers are masked both in the prompt and via regex post-processing (`lib/privacy.js`), on-device canvas redaction lets users scrub PII before upload, and every result includes a verification note.
- **Deployment:** Containerized for Google Cloud Run (`--allow-unauthenticated`, `--min-instances 1`, `GEMINI_API_KEY` via Secret Manager).
  - Live app: `[Cloud Run URL]`
  - Code: `https://github.com/Siddhant0812-sid/Official-Paper-Decoder`

## Why It Is Different
Existing tools either explain documents generically or draft RTIs separately. We connect them into one guided, India-specific workflow: **understand → act → escalate**.

## Results
- Evaluated on **22 realistic Pune & Maharashtra sample notices** (`samples/eval-dataset.json` via `npm run eval`, covering PMC Property Tax, Traffic e-Challan, 7/12 Satbara, MSEDCL Electricity Bills, PMC/PCMC Water Tax, Scam-Shield, and blurred edge cases):
  - **Document Type Classification:** **100% (22/22)**
  - **Due Date Extraction:** **100% (22/22)** (including blurred/missing-field edge cases)
  - **Amount Extraction:** **100% (22/22)** (correctly distinguishes payable tax/bill/challan dues from 7/12 `बोजा` loan encumbrances)
  - **Office & Portal Grounding:** **100% (22/22)**
  - **Scam-Shield & 7/12 Encumbrance Detection:** **100%** (flags `.xyz` lookalike links & personal UPI IDs; detects `इतर हक्क` bank loan `बोजा`)
- Verified **AI Civic Auto-Pilot** end-to-end over SSE (6 autonomous Function-Calling tools generating `.ics` calendar reminders, PII-masked WhatsApp family alerts, helpline lookups, and auto-drafted Grievance/RTI/Cybercrime letters) plus **Gemini 3.8 TTS** audio read-aloud.

## Impact
Helps Pune and Maharashtra residents—especially senior citizens, two-wheeler/car owners, and small property holders—understand official notices in their own language (Marathi, Hindi, or English) and automate their next steps without paying middlemen or missing statutory deadlines.

## Limitations and Next Steps
- Expand `rules.json` to additional Maharashtra corporations (BMC, NMC) and court/legal summons.
- Add direct official payment & grievance portal deep-linking once municipal APIs open up.
