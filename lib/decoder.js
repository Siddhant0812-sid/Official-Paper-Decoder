import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { DECODER_RESPONSE_SCHEMA, GRIEVANCE_RESPONSE_SCHEMA } from "./schema.js";
import { maskSensitiveObject, maskSensitiveText } from "./privacy.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RULES_PATH = path.resolve(__dirname, "..", "rules.json");

const DEFAULT_DECODE_MODEL = "gemini-4-hydrogen";
const FALLBACK_DECODE_MODEL = "gemini-3.1-flash-lite";
const TTS_MODEL = "gemini-3.8-flash-lite-tts";

let sharedClient = null;
let sharedClientKey = null;
let sharedTtsClient = null;
let sharedTtsClientKey = null;

export function loadRules() {
  const raw = fs.readFileSync(RULES_PATH, "utf8");
  return JSON.parse(raw);
}

export function getActiveModel() {
  return process.env.DECODER_MODEL || DEFAULT_DECODE_MODEL;
}

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  if (!sharedClient || sharedClientKey !== apiKey) {
    sharedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    sharedClientKey = apiKey;
  }
  return sharedClient;
}

function getTtsClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  if (!sharedTtsClient || sharedTtsClientKey !== apiKey) {
    // speechMetadata and speechConfig require v1beta (SDK 3.0+ defaults to v1).
    sharedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    sharedTtsClientKey = apiKey;
  }
  return sharedTtsClient;
}

function normalizeLanguage(language) {
  if (language === "hi") return "hi";
  if (language === "en") return "en";
  return "mr";
}

function getLanguageLabel(language) {
  if (language === "hi") return "Hindi";
  if (language === "en") return "simple English";
  return "Marathi";
}

function parseJsonResponse(response) {
  const trimmed = String(response?.text || "").trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate || "{}");
}

async function generateStructuredWithRetry(client, { model, contents, systemInstruction, schema }) {
  const models = [model, DEFAULT_DECODE_MODEL, FALLBACK_DECODE_MODEL].filter(
    (m, idx, arr) => m && arr.indexOf(m) === idx
  );

  let lastErr;
  for (const activeModel of models) {
    const config = {
      systemInstruction,
      responseMimeType: "application/json",
      responseJsonSchema: schema,
    };
    if (activeModel.startsWith("gemini-4-")) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await client.models.generateContent({
          model: activeModel,
          contents,
          config,
        });
      } catch (err) {
        lastErr = err;
        const status = err?.status || err?.statusCode;
        if (status === 404) {
          break;
        }
        if (status === 429 || status === 503) {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }
        throw err;
      }
    }
  }
  throw lastErr;
}

function buildDecodeSystemInstruction(language, rules) {
  const langLabel = getLanguageLabel(language);
  return `You are a civic-document assistant for citizens in Pune & Maharashtra, India.
Read the attached document photo (or text) and explain it in ${langLabel} in simple words a Class 8 student would understand.

RULES_JSON (Official grounded reference for the 5 supported Maharashtra document types):
${JSON.stringify(rules, null, 2)}

Rules:
1. Use only facts visible in the document or present in RULES_JSON. Never invent deadlines, penalties, offices, or document lists.
2. First classify doc_type as one of: "property_tax_notice", "e_challan", "land_record_7_12", "electricity_bill_msedcl", "water_tax_notice", or "other".
3. If doc_type is one of the 5 supported types, ground office, documents_to_carry, legal_citation (source_act_or_gr, effective_date, last_verified), and fallback penalty/next_steps in that entry of RULES_JSON. If something is not in the document or RULES_JSON, say "not sure, verify at [official link]" (translated into ${langLabel}).
4. For land_record_7_12 (Satbara Utara):
   - Carefully inspect tabular columns (Bhogvatadar Varg, Pik Pahani, and especially Itar Adhikar / इतर हक्क).
   - Detect any encumbrances, bank loans (बोजा / कर्ज / गहाण), court stays (मनाई हुकूम / स्थगिती), or tenancy remarks (कुळ). Put them in encumbrances.entries, set encumbrances.has_encumbrance=true, and provide a clear encumbrances.red_flag_warning in ${langLabel}.
   - Do NOT put 7/12 loan/encumbrance amounts into key_fields.amount_inr; for land_record_7_12, key_fields.amount_inr MUST be null unless a government fee/challan is explicitly payable.
   - For non-7/12 documents without encumbrances, set encumbrances.has_encumbrance=false, entries=[], red_flag_warning=null.
5. Scam-Shield Check (scam_shield):
   - Inspect the document/SMS/screenshot for any payment URL, phone number claiming immediate disconnection (e.g. "electricity will be cut tonight at 9 PM"), or personal UPI ID.
   - Official Pune/Maharashtra portals end in .gov.in, punecorporation.org, or mahadiscom.in (e.g., mahatrafficechallan.gov.in, echallan.parivahan.gov.in, propertytax.punecorporation.org, watertax.punecorporation.org, bhulekh.mahabhumi.gov.in, wss.mahadiscom.in, pcmcindia.gov.in).
   - If you detect a non-official payment URL (e.g., bit.ly, .xyz, .top, .apk, lookalike domain), personal UPI ID, or urgent tonight-disconnection scam SMS, set scam_shield.is_suspicious=true, list them in detected_links_or_upi, explain why in scam_shield.reason, and give a clear scam_shield.official_warning in ${langLabel} pointing to the official portal in RULES_JSON. Otherwise set is_suspicious=false, reason=null, detected_links_or_upi=[], official_warning=null.
6. If a field is unreadable or not in the sources, set it to null and add its name to unclear_fields.
7. Mark where each deadline and penalty came from: "document" or "rules".
8. Mask Aadhaar and PAN numbers (show only the last 4 characters, e.g., XXXX-XXXX-1234).
9. Do not give legal advice. Always include a clear verify_note in ${langLabel} reminding the citizen to verify with the official office/portal.
10. Set confidence between 0 and 1 based on image legibility and how clearly key fields were extracted.
11. STRICT LANGUAGE RULE: Every human-readable string field in your JSON response (summary_simple, penalty.description, next_steps, documents_to_carry, grievance_suggestion, verify_note, unclear_fields, scam_shield.reason, scam_shield.official_warning, encumbrances.entries, encumbrances.red_flag_warning, office.name, and key_fields.issuer) MUST be written completely in ${langLabel} (use Devanagari script for Marathi or Hindi; use clear English with Latin script for English). Translate any phrases from RULES_JSON or the original notice into ${langLabel} instead of copying another language verbatim. Keep only URLs, dates (YYYY-MM-DD), reference/ID numbers, and enum codes ("document"/"rules"/doc_type) unchanged.
12. Return only JSON that matches the schema.`;
}

/**
 * Decode a civic document image (or text sample for testing) into structured JSON.
 */
export async function decodeDocument({
  imageBase64,
  mimeType,
  language = "mr",
  textOverride = null,
}) {
  const normLang = normalizeLanguage(language);
  const langLabel = getLanguageLabel(normLang);
  const rules = loadRules();
  const client = getClient();
  const model = getActiveModel();

  const parts = [];
  if (imageBase64 && mimeType) {
    parts.push({
      inlineData: {
        mimeType,
        data: imageBase64,
      },
    });
    parts.push({
      text: `Please decode this official document for a citizen. Output language: ${langLabel}.`,
    });
  } else if (textOverride) {
    parts.push({
      text: `Please decode this official document text for a citizen. Output language: ${langLabel}.\n\nDOCUMENT TEXT:\n${textOverride}`,
    });
  } else {
    throw new Error("Either an image or document text must be provided.");
  }

  const response = await generateStructuredWithRetry(client, {
    model,
    contents: { parts },
    systemInstruction: buildDecodeSystemInstruction(normLang, rules),
    schema: DECODER_RESPONSE_SCHEMA,
  });

  const parsed = parseJsonResponse(response);
  const masked = maskSensitiveObject(parsed);
  masked._lang = normLang;
  return masked;
}

/**
 * Translate an already-decoded civic document JSON (guidance, next_steps, penalty, warnings, summary)
 * into the selected target language while preserving all IDs, amounts, dates, and URLs.
 */
export async function translateDecodedDocument({ decodedDoc, language = "mr" }) {
  if (!decodedDoc || typeof decodedDoc !== "object") {
    throw new Error("Missing decodedDoc payload.");
  }
  const normLang = normalizeLanguage(language);
  const langLabel = getLanguageLabel(normLang);
  const client = getClient();
  const model = getActiveModel();

  const { _lang, _translations, ...cleanDoc } = decodedDoc;
  const safeInput = maskSensitiveObject(cleanDoc);

  const systemInstruction = `You are a precise civic-document translator for Pune & Maharashtra citizens.
Translate all human-readable explanations and action steps in the provided decoded document JSON into ${langLabel} in simple, natural wording a Class 8 student can easily understand.

STRICT RULES:
1. Translate EVERY human-readable field completely into ${langLabel} (Devanagari script for Marathi or Hindi; clear plain English for English):
   - summary_simple
   - penalty.description
   - next_steps (every item)
   - documents_to_carry (every item)
   - grievance_suggestion
   - verify_note
   - unclear_fields (every item)
   - scam_shield.reason and scam_shield.official_warning (when non-null)
   - encumbrances.entries (every item) and encumbrances.red_flag_warning (when non-null)
   - office.name and key_fields.issuer
2. Preserve ALL factual/structured fields EXACTLY without changing values:
   - doc_type, confidence, key_fields.notice_number, key_fields.property_or_vehicle_id, key_fields.amount_inr
   - deadline.date, deadline.source, penalty.source
   - office.portal_or_address, office.source_url
   - legal_citation.source_act_or_gr, legal_citation.effective_date, legal_citation.last_verified
   - scam_shield.is_suspicious, scam_shield.detected_links_or_upi
   - encumbrances.has_encumbrance
3. Return ONLY valid JSON matching the schema.`;

  const response = await generateStructuredWithRetry(client, {
    model,
    contents: {
      parts: [
        {
          text: `Translate this decoded civic document JSON into ${langLabel}:\n\n${JSON.stringify(safeInput, null, 2)}`,
        },
      ],
    },
    systemInstruction,
    schema: DECODER_RESPONSE_SCHEMA,
  });

  const parsed = parseJsonResponse(response);
  const masked = maskSensitiveObject(parsed);
  masked._lang = normLang;
  return masked;
}

/**
 * Draft a follow-up Grievance or RTI application prefilled from the decoded document + text or native audio note.
 */
export async function draftGrievance({
  decodedDoc,
  userVoiceNote = "",
  audioBase64 = null,
  audioMimeType = null,
  language = "mr",
  applicationType = "grievance",
}) {
  const normLang = normalizeLanguage(language);
  const rules = loadRules();
  const client = getClient();
  const model = getActiveModel();
  const langLabel = getLanguageLabel(normLang);
  const typeLabel =
    applicationType === "rti"
      ? "RTI Application (Right to Information Act, 2005)"
      : "Civic Grievance / Objection Letter";

  const ruleEntry = rules[decodedDoc?.doc_type] || null;
  const authorityDesignation =
    ruleEntry?.authority_designation ||
    decodedDoc?.office?.name ||
    "Concerned Public Information Officer / Municipal Authority";

  const systemInstruction = `You are a civic-document assistant in Maharashtra, India.
Draft a polite, formal, ready-to-submit ${typeLabel} in ${langLabel} based strictly on the decoded document data and the citizen's spoken audio or typed concern.

Rules:
- Address the letter to: ${authorityDesignation}
- Use placeholders like [तुमचे नाव / Your Name], [पत्ता / Address], [मोबाईल क्र. / Mobile] for personal details not present.
- Mask any Aadhaar or PAN numbers (last 4 characters only).
- Do not invent facts or give legal advice.
- Include a brief verify_note reminding the user to review and attach supporting copies before submitting.
- Return only JSON matching the schema.`;

  const promptText = `Application Type: ${applicationType}
Output Language: ${langLabel}
Official Authority Designation: ${authorityDesignation}
Decoded Document Summary:
${JSON.stringify(maskSensitiveObject(decodedDoc), null, 2)}

Citizen's Typed / Quick-Tap Note:
${userVoiceNote || "(See attached audio recording if provided, otherwise draft a standard inquiry/objection based on the notice.)"}`;

  const parts = [{ text: promptText }];
  if (audioBase64 && audioMimeType) {
    parts.push({
      inlineData: {
        mimeType: audioMimeType,
        data: audioBase64,
      },
    });
  }

  const response = await generateStructuredWithRetry(client, {
    model,
    contents: { parts },
    systemInstruction,
    schema: GRIEVANCE_RESPONSE_SCHEMA,
  });

  const parsed = parseJsonResponse(response);
  return maskSensitiveObject(parsed);
}

/**
 * Generate natural Marathi, Hindi, or English voice read-aloud WAV audio via Gemini 3.8 Flash Lite TTS.
 */
export async function synthesizeGuidanceAudio({ text, language = "mr" }) {
  const cleanText = maskSensitiveText(String(text || "").trim()).slice(0, 1200);
  if (!cleanText) {
    throw new Error("No text provided for audio read-aloud.");
  }

  const normLang = normalizeLanguage(language);
  const styleByLang = {
    mr: "Warm, clear, reassuring Marathi civic helper speaking at a steady pace for senior citizens",
    hi: "Warm, clear, reassuring Hindi civic helper speaking at a steady pace for senior citizens",
    en: "Warm, clear, reassuring Indian English civic helper speaking at a steady pace",
  };

  const ttsClient = getTtsClient();
  const response = await ttsClient.models.generateContent({
    model: TTS_MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: cleanText,
            speechMetadata: {
              style: styleByLang[normLang],
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: "Kore" },
        },
      },
    },
  });

  const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inlineData?.data) {
    throw new Error("Audio synthesis returned empty audio data.");
  }

  return {
    audioBase64: inlineData.data,
    mimeType: inlineData.mimeType || "audio/wav",
  };
}

const OFFICE_SEARCH_QUERIES = {
  property_tax_notice: "Pune Municipal Corporation (PMC) Property Tax Ward Office or Citizen Facilitation Centre",
  e_challan: "Pune City Traffic Police Grievance Cell or Traffic Police Office",
  land_record_7_12: "Talathi Office, Tehsildar Office, or Maha e-Seva Kendra Pune",
  electricity_bill_msedcl: "MSEDCL Mahavitaran Sub-Division Billing Office Pune",
  water_tax_notice: "PMC or PCMC Water Supply Ward Office Pune",
  other: "Pune Municipal Corporation Ward Office or Maha e-Seva Kendra",
};

/**
 * Find nearest real Pune/Maharashtra government offices using Gemini Google Maps grounding.
 * Note: Do NOT pass responseMimeType or responseSchema when using googleMaps.
 */
export async function findNearbyOffices({
  docType = "other",
  wardOrArea = "",
  latitude = 18.5204,
  longitude = 73.8567,
  language = "mr",
}) {
  const normLang = normalizeLanguage(language);
  const langLabel = getLanguageLabel(normLang);
  const lat = Number.isFinite(Number(latitude)) ? Number(latitude) : 18.5204;
  const lng = Number.isFinite(Number(longitude)) ? Number(longitude) : 73.8567;
  const targetOffice = OFFICE_SEARCH_QUERIES[docType] || OFFICE_SEARCH_QUERIES.other;
  const areaHint = wardOrArea ? ` near ${maskSensitiveText(wardOrArea)}, Pune` : " near Pune, Maharashtra";

  const prompt = `Find the 3 nearest official ${targetOffice}${areaHint}.
Provide a short, clear response in ${langLabel} listing each office name, approximate area/address, and what the citizen should carry.`;

  const client = getClient();
  const models = [DEFAULT_DECODE_MODEL, FALLBACK_DECODE_MODEL];
  let response = null;
  let lastErr = null;

  for (const activeModel of models) {
    try {
      response = await client.models.generateContent({
        model: activeModel,
        contents: prompt,
        config: {
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: {
                latitude: lat,
                longitude: lng,
              },
            },
          },
        },
      });
      break;
    } catch (err) {
      lastErr = err;
      const status = err?.status || err?.statusCode;
      if (status === 404 || status === 429 || status === 503) {
        continue;
      }
      throw err;
    }
  }

  if (!response) {
    throw lastErr || new Error("Google Maps grounding request failed.");
  }

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const places = [];
  const seenUris = new Set();

  for (const chunk of chunks) {
    const uri = chunk?.maps?.uri;
    const title = chunk?.maps?.title;
    if (uri && !seenUris.has(uri)) {
      seenUris.add(uri);
      places.push({
        title: title || "Official Office on Google Maps",
        uri,
        snippet:
          chunk?.maps?.placeAnswerSources?.reviewSnippets?.[0]?.reviewText ||
          null,
      });
    }
  }

  return {
    summary: maskSensitiveText((response.text || "").trim()),
    places,
    usedCoordinates: { latitude: lat, longitude: lng },
  };
}
