# Official Paper Decoder — Google AI Studio Handoff & Context Document

Use this document as your **System Context / Prompt** when continuing this project in Google AI Studio.

---

## 1. Project Overview
- **Project Name:** Official Paper Decoder (DocuDecode)
- **Track & Goal:** Civic Tech Hackathon (Google AI Studio + Google Cloud Run). A mobile-first web app for citizens in **Pune / Maharashtra** to photograph confusing government notices and get a plain-language **Marathi or Hindi** action plan, grounded in official rules, plus a follow-up Grievance/RTI drafter.
- **Scope ("Deep-3 Pune Stack"):**
  1. `property_tax_notice` — Pune Municipal Corporation (PMC) Property Tax
  2. `e_challan` — Maharashtra / Pune City Traffic Police e-Challan
  3. `land_record_7_12` — Revenue Department 7/12 Extract (*Satbara Utara* / Mahabhulekh)
- **GitHub Repo:** `https://github.com/Siddhant0812-sid/Official-Paper-Decoder`

---

## 2. Tech Stack & Architecture
- **Runtime:** Node.js (`type: "module"`), Express (`server.js`), Multer (`multer.memoryStorage()`, 10 MB max, zero disk writes)
- **Gemini SDK:** `@google/genai` (`^3.5.0`, installed `3.7.0`) using `new GoogleGenAI({ apiKey, apiVersion: "v1beta" })` and `client.interactions.create(...)`
- **Model Configuration:** Primary `gemini-3.5-flash-lite` (fast, sub-3s, verified 100% eval) with automatic retry & fallback to `gemini-4-hydrogen` on `429` / `503` errors (`createInteractionWithRetry` in `lib/decoder.js`).
- **Stateless Privacy:** `store: false` on every Gemini interaction; uploaded image buffers are cleared after decoding; Aadhaar & PAN numbers are masked both in the system prompt and via regex post-processing (`maskSensitiveText` / `maskSensitiveObject` in `lib/privacy.js`).
- **Frontend:** Vanilla HTML/CSS/JS (`public/index.html`, `public/styles.css`, `public/app.js`) styled as a 3-screen iOS-inspired mobile frame (`max-width: 400px`).

---

## 3. Repository File Map
- `server.js` — Express server (`PORT=8080`):
  - `GET /health` — Service health + `has_api_key` + active model
  - `GET /api/rules` — Serves `rules.json`
  - `POST /api/decode` — Accepts `multipart/form-data` (`document` image or `textOverride` + `language` `"mr" | "hi"`)
  - `POST /api/grievance` — Accepts `{ decodedDoc, userVoiceNote, audioBase64, audioMimeType, language, applicationType }` (`"grievance" | "rti"`)
- `lib/decoder.js` — `loadRules()`, `decodeDocument()`, `draftGrievance()`, `createInteractionWithRetry()`, and `buildDecodeSystemInstruction()`
- `lib/schema.js` — Strict JSON Schemas (`DECODER_RESPONSE_SCHEMA`, `GRIEVANCE_RESPONSE_SCHEMA`) passed via `response_mime_type: "application/json"` and `response_format`
- `lib/privacy.js` — `maskSensitiveText()` and `maskSensitiveObject()` for Aadhaar (`XXXX-XXXX-1234`) and PAN (`XXXXXX123F`)
- `rules.json` — Curated Pune/Maharashtra rules with `issuer`, `authority_designation`, `source_act_or_gr`, `effective_date`, `office.portal`, `documents_to_carry`, `penalty_rules`, `common_next_steps`, `encumbrance_check_rules` (for 7/12), and `last_verified`
- `public/index.html`, `public/styles.css`, `public/app.js` — 3-screen UI:
  - **Screen 1 (Splash):** Editorial serif `"Decode Documents Instantly"` + `"Get Started →"`
  - **Screen 2 (Dashboard & Scanner):** Search pill, category/demo chips (`Property Tax`, `e-Challan`, `7/12 Satbara`, `Scam Check`), desk-toned viewfinder, on-device `<canvas>` PII redaction brush, Recent Scans strip, and 4-icon floating bottom bar
  - **Screen 3 (Detail View):** Document preview with `[✓ Decoded • %]` pill, **Scam-Shield** banner, **7/12 Encumbrance (`इतर हक्क / बोजा`)** alert, 3-column metadata grid, `"User Guidance & Action Steps"` checklist, and expandable `"View Filing Guidance Report"` drawer (with quick-tap chips, 10s `MediaRecorder` native audio sent to Gemini, browser `SpeechRecognition`, and Print/PDF)
- `samples/eval-dataset.json` — 16 realistic Pune/Maharashtra sample notices (5 PMC, 5 e-Challan, 5 7/12, 1 blurred edge case)
- `scripts/evaluate.js` — Automated accuracy benchmark (`npm run eval`)
- `Dockerfile` & `.dockerignore` — Node 22 slim container exposing port `8080`
- `WRITEUP.md` & `README.md` — Submission writeup and deployment guide

---

## 4. Key Implemented Features & Guardrails
1. **Grounded Rules Injection:** Full `rules.json` is injected into `system_instruction` so Gemini never hallucinates offices, portals, or penalties. Missing/unreadable fields must be `null` and listed in `unclear_fields`.
2. **7/12 Encumbrance / Lien Detection (`encumbrances`):** Inspects `इतर हक्क` (`Itar Adhikar`) for bank loans (`बोजा`, `कर्ज`, `गहाण`), court stays (`मनाई हुकूम`), or tenancy remarks (`कुळ`), and keeps 7/12 loan amounts out of `key_fields.amount_inr`.
3. **Scam-Shield (`scam_shield`):** Flags non-`.gov.in` / non-`punecorporation.org` payment URLs (e.g., `.xyz`, `.apk`, `bit.ly`) and personal UPI IDs with a red alert pointing to official portals.
4. **On-Device PII Redaction:** Users can scrub Aadhaar/mobile numbers on `<canvas id="redactCanvas">` before `toBlob()` exports the image.
5. **Noisy-Room Resilient Voice Escalation:** Supports 10s native `.webm`/`.mp4` audio recording (`{ type: "audio", data, mime_type }`) directly to Gemini, plus browser dictation and quick-tap preset chips.

---

## 5. Verified Benchmark Results (`npm run eval`)
Tested on **22 sample notices** in `samples/eval-dataset.json` (`gemini-4-hydrogen` + `gemini-3.1-flash-lite` fallback across PMC Property Tax, Traffic e-Challan, 7/12 Satbara, MSEDCL Electricity Bills, and PMC/PCMC Water Tax):
- **Document Type Accuracy:** 100% (22/22)
- **Amount Accuracy:** 100% (22/22)
- **Due Date Accuracy:** 100% (22/22)
- **Office Grounding:** 100% (22/22)
- **Scam-Shield & 7/12 Encumbrance Checks:** 100% verified (`has_encumbrance = true` with `amount_inr = null` on `बोजा`; `is_suspicious = true` on `.xyz` / personal UPI links)

---

## 6. Added Capabilities & Deployment Readiness
- **AI Civic Auto-Pilot (`lib/agent.js`, `POST /api/agent/run`):** Multi-step Gemini Function-Calling agent over SSE with 6 deterministic tools (link/scam verification, deadline & late-penalty calculation, helpline lookup, `.ics` calendar reminder generator, PII-masked WhatsApp family alert, and auto-drafted Grievance/RTI/Cybercrime letter) plus custom goal input.
- **Voice Read-Aloud (`POST /api/tts`):** Gemini 3.8 Flash Lite TTS (`audio/wav`) in Marathi, Hindi, and English with browser fallback.
- **Smart Print/PDF:** Top print button prints a clean 1-page Citizen Action Sheet; letter print button prints only the formal Grievance/RTI letter.
- **Pending Deployment Step:** Push updates to GitHub and deploy to Google Cloud Run (or share the live AI Studio URL), then paste the live URL into `WRITEUP.md`.
