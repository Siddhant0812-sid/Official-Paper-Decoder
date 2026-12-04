# Official Paper Decoder: From Confusing Notice to Clear Next Step

**Track:** Civic Track (Google AI Studio + Cloud Run)

## Problem
Many citizens in Pune and across Maharashtra receive property tax notices, traffic e-challans, and 7/12 land records in dense English or formal legal Marathi. They often do not know what the document means, how much time they have, what penalty applies if they ignore it, or which exact office to visit with which papers. Missed deadlines turn into avoidable penalties or reliance on paid middlemen.

## What We Built
A mobile-first web app where a citizen photographs a document and gets, in **Marathi or Hindi**:
1. A plain-language explanation (Class 8 reading level)
2. Key extracted fields (amount, due date, notice/reference number, property/vehicle ID)
3. The exact deadline and penalty for ignoring it
4. The exact office, official portal link, and documents to carry
5. A voice-powered **"Draft a Grievance / RTI"** follow-up button prefilled from the decoded document.

## How It Works
- **Gemini (`gemini-4-hydrogen` via `@google/genai`):** Reads the uploaded document image and returns strict structured JSON (`response_format` schema).
- **Grounded Rules (`rules.json`):** Deadlines, penalties, official portals, and document checklists are grounded in a curated rules file for **Pune/Maharashtra across 3 document types (PMC Property Tax Notice, Maharashtra/Pune Traffic e-Challan, and Mahabhulekh 7/12 Extract)**—not model memory. Uncertain or unreadable fields are set to `null` and flagged in `unclear_fields`.
- **Privacy & Trust:** Images are processed strictly in memory (`multer.memoryStorage()`, `store: false`), Aadhaar and PAN numbers are masked both in the prompt and via regex post-processing (`lib/privacy.js`), and every result includes a verification note.
- **Deployment:** Containerized for Google Cloud Run (`--allow-unauthenticated`, `--min-instances 1`, `GEMINI_API_KEY` via Secret Manager).
  - Live app: `[Cloud Run URL]`
  - Code: `[GitHub URL]`

## Why It Is Different
Existing tools either explain documents generically or draft RTIs separately. We connect them into one guided, India-specific workflow: **understand → act → escalate**.

## Results
- Evaluated on **16 realistic Pune/Maharashtra sample notices** (`samples/eval-dataset.json` via `npm run eval`, `gemini-3.5-flash-lite`):
  - **Document Type Classification:** **100% (16/16)**
  - **Due Date Extraction:** **100% (16/16)** (including blurred/missing-field edge cases)
  - **Amount Extraction:** **100% (16/16)** (correctly distinguishes payable tax/challan dues from 7/12 `बोजा` loan encumbrances)
  - **Office & Portal Grounding:** **100% (16/16)**
- Verified **7/12 Encumbrance Detection** (`has_encumbrance: true` on `इतर हक्क` bank loan `बोजा`) and **Scam-Shield** (`is_suspicious: true` flagging `.xyz` lookalike links and personal UPI IDs).

## Impact
Helps Pune and Maharashtra residents—especially senior citizens, two-wheeler/car owners, and small property holders—understand official notices in their own language without paying agents or missing statutory deadlines.

## Limitations and Next Steps
- Expand `rules.json` to more Maharashtra municipal corporations (PCMC, BMC, NMC) and more document types (MSEDCL bills, court summons).
- Add more regional languages and direct deep-links to official grievance/payment portals.
