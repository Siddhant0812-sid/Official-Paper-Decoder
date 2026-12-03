import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { DECODER_RESPONSE_SCHEMA, GRIEVANCE_RESPONSE_SCHEMA } from "./schema.js";
import { maskSensitiveObject } from "./privacy.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RULES_PATH = path.resolve(__dirname, "..", "rules.json");

export function loadRules() {
  const raw = fs.readFileSync(RULES_PATH, "utf8");
  return JSON.parse(raw);
}

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  return new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
}

function getModel() {
  return process.env.GEMINI_MODEL || "gemini-4-hydrogen";
}

async function createInteractionWithRetry(client, params) {
  const models = [params.model, "gemini-3.5-flash-lite"].filter(
    (m, idx, arr) => m && arr.indexOf(m) === idx
  );

  let lastErr;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await client.interactions.create({ ...params, model });
      } catch (err) {
        lastErr = err;
        const status = err?.status || err?.statusCode;
        if (status === 429 || status === 503) {
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
          continue;
        }
        throw err;
      }
    }
  }
  throw lastErr;
}

function buildDecodeSystemInstruction(language, rules) {
  const langLabel = language === "hi" ? "Hindi" : "Marathi";
  return `You are a civic-document assistant for citizens in Pune, Maharashtra, India.
Read the attached document photo (or text) and explain it in ${langLabel} in simple words a Class 8 student would understand.

RULES_JSON (Official grounded reference for the 3 supported document types):
${JSON.stringify(rules, null, 2)}

Rules:
1. Use only facts visible in the document or present in RULES_JSON. Never invent deadlines, penalties, offices, or document lists.
2. First classify doc_type as one of: "property_tax_notice", "e_challan", "land_record_7_12", or "other".
3. If doc_type is one of the 3 supported types, ground office, documents_to_carry, and fallback penalty/next_steps in that entry of RULES_JSON. If something is not in the document or RULES_JSON, say "not sure, verify at [official link]" (translated into ${langLabel}).
4. If a field is unreadable or not in the sources, set it to null and add its name to unclear_fields.
5. Mark where each deadline and penalty came from: "document" or "rules".
6. Mask Aadhaar and PAN numbers (show only the last 4 characters, e.g., XXXX-XXXX-1234).
7. Do not give legal advice. Always include a clear verify_note in ${langLabel} reminding the citizen to verify with the official office/portal.
8. Set confidence between 0 and 1 based on image legibility and how clearly key fields were extracted.
9. Return only JSON that matches the schema.`;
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
  const rules = loadRules();
  const client = getClient();
  const model = getModel();

  const input = [];
  if (imageBase64 && mimeType) {
    input.push({
      type: "text",
      text: `Please decode this official document for a citizen. Output language: ${
        language === "hi" ? "Hindi" : "Marathi"
      }.`,
    });
    input.push({
      type: "image",
      data: imageBase64,
      mime_type: mimeType,
    });
  } else if (textOverride) {
    input.push({
      type: "text",
      text: `Please decode this official document text for a citizen. Output language: ${
        language === "hi" ? "Hindi" : "Marathi"
      }.\n\nDOCUMENT TEXT:\n${textOverride}`,
    });
  } else {
    throw new Error("Either an image or document text must be provided.");
  }

  const interaction = await createInteractionWithRetry(client, {
    model,
    system_instruction: buildDecodeSystemInstruction(language, rules),
    input,
    response_mime_type: "application/json",
    response_format: DECODER_RESPONSE_SCHEMA,
    store: false,
  });

  const parsed = JSON.parse(interaction.output_text || "{}");
  return maskSensitiveObject(parsed);
}

/**
 * Draft a follow-up Grievance or RTI application prefilled from the decoded document + voice note.
 */
export async function draftGrievance({
  decodedDoc,
  userVoiceNote = "",
  language = "mr",
  applicationType = "grievance",
}) {
  const client = getClient();
  const model = getModel();
  const langLabel = language === "hi" ? "Hindi" : "Marathi";
  const typeLabel = applicationType === "rti" ? "RTI Application (Right to Information Act, 2005)" : "Civic Grievance / Objection Letter";

  const systemInstruction = `You are a civic-document assistant in Maharashtra, India.
Draft a polite, clear, ready-to-submit ${typeLabel} in ${langLabel} based strictly on the decoded document data and the citizen's spoken/typed concern.

Rules:
- Use placeholders like [तुमचे नाव / Your Name], [पत्ता / Address], [मोबाईल क्र. / Mobile] for personal details not present.
- Mask any Aadhaar or PAN numbers (last 4 characters only).
- Do not invent facts or give legal advice.
- Include a brief verify_note reminding the user to review and attach supporting copies before submitting.
- Return only JSON matching the schema.`;

  const prompt = `Application Type: ${applicationType}
Output Language: ${langLabel}
Decoded Document Summary:
${JSON.stringify(maskSensitiveObject(decodedDoc), null, 2)}

Citizen's Voice/Text Note:
${userVoiceNote || "Please help me draft an application regarding the above notice / issue."}`;

  const interaction = await createInteractionWithRetry(client, {
    model,
    system_instruction: systemInstruction,
    input: prompt,
    response_mime_type: "application/json",
    response_format: GRIEVANCE_RESPONSE_SCHEMA,
    store: false,
  });

  const parsed = JSON.parse(interaction.output_text || "{}");
  return maskSensitiveObject(parsed);
}
