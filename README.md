# Official Paper Decoder (Pune / Maharashtra)

A civic-tech web app built with **Google AI Studio (Gemini API)** and **Google Cloud Run**. Citizens photograph a confusing government notice and get a plain-language Marathi or Hindi breakdown, grounded deadlines/penalties/office checklists from `rules.json`, and a voice-powered follow-up **Grievance / RTI Drafter**.

## Supported Document Types (Pune / Maharashtra)
1. **Property Tax Notice** (`property_tax_notice`) — Pune Municipal Corporation (PMC)
2. **Traffic e-Challan** (`e_challan`) — Maharashtra / Pune Traffic Police
3. **7/12 Land Extract / Satbara Utara** (`land_record_7_12`) — Mahabhulekh

## Local Development

1. Copy `.env.example` to `.env` and add your `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies and start the server:
   ```bash
   npm install
   npm run dev
   ```
3. Open `http://localhost:8080`.

## Running the Accuracy Evaluation
Add 15–20 real or realistic sample notices to `samples/eval-dataset.json` and run:
```bash
npm run eval
```

## Deploying to Google Cloud Run

```bash
gcloud run deploy official-paper-decoder \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --min-instances 1 \
  --set-env-vars GEMINI_MODEL=gemini-3.5-flash-lite \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
```

> **Privacy & Trust:** Uploaded photos are held in memory only (`multer.memoryStorage()`) and never written to disk or stored in Gemini (`store: false`). Aadhaar and PAN numbers are masked both in the Gemini prompt and via regex post-processing in `lib/privacy.js`.
