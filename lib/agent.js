import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { draftGrievance, getActiveModel, loadRules } from "./decoder.js";
import { maskSensitiveObject, maskSensitiveText } from "./privacy.js";

const DEFAULT_AGENT_MODEL = "gemini-4-hydrogen";
const FALLBACK_AGENT_MODEL = "gemini-3.1-flash-lite";

const OFFICIAL_DOMAINS = [
  "gov.in",
  "nic.in",
  "punecorporation.org",
  "mahadiscom.in",
  "pcmcindia.gov.in",
  "mahabhumi.gov.in",
  "parivahan.gov.in",
  "aaplesarkar.mahaonline.gov.in",
];

const HELPLINES_BY_TYPE = {
  property_tax_notice: "PMC Toll-Free: 1800-1030-222 | PMC Care WhatsApp: 8888251001",
  e_challan: "Pune Traffic Police Helpline: 020-26208250 | Cybercrime: 1930",
  land_record_7_12: "Mahabhulekh / Revenue Helpline: 020-26122114 | Aaple Sarkar: 1800-120-8040",
  electricity_bill_msedcl: "MSEDCL Toll-Free: 1912 / 19120 / 1800-212-3435",
  water_tax_notice: "PMC Water Helpline: 1800-1030-222 | PCMC Sarathi: 8888006666",
  other: "Maharashtra Citizen Helpline (Aaple Sarkar): 1800-120-8040",
};

let sharedAgentClient = null;
let sharedAgentClientKey = null;

function getAgentClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  if (!sharedAgentClient || sharedAgentClientKey !== apiKey) {
    sharedAgentClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    sharedAgentClientKey = apiKey;
  }
  return sharedAgentClient;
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

function isOfficialDomain(rawUrl) {
  try {
    const parsed = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
    const host = parsed.hostname.toLowerCase();
    return OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatIcsDate(dateObj) {
  return `${dateObj.getUTCFullYear()}${pad2(dateObj.getUTCMonth() + 1)}${pad2(dateObj.getUTCDate())}`;
}

function escapeIcsText(str) {
  return String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/**
 * Tool declarations exposed to Gemini for autonomous multi-step civic workflow execution.
 */
const AGENT_FUNCTION_DECLARATIONS = [
  {
    name: "verify_official_links_and_scam_risk",
    description:
      "Programmatically verify all URLs or UPI IDs in the notice against official Maharashtra government domains (.gov.in, punecorporation.org, mahadiscom.in) and return a trust score and cybercrime escalation details.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        doc_type: {
          type: Type.STRING,
          description: "Classified document type (e.g. property_tax_notice, e_challan, land_record_7_12, electricity_bill_msedcl, water_tax_notice, other).",
        },
        detected_links_or_upi: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Any URLs or UPI IDs found in the document or scam_shield field.",
        },
        portal_url: {
          type: Type.STRING,
          description: "Official portal URL from the decoded document if present.",
        },
      },
      required: ["doc_type"],
    },
  },
  {
    name: "calculate_penalty_and_urgency",
    description:
      "Calculate exact days remaining until due date, urgency tier (CRITICAL, HIGH, NORMAL, INFO), and estimated late fee/interest in INR based on Maharashtra rules.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        doc_type: { type: Type.STRING, description: "Document type key." },
        amount_inr: {
          type: Type.NUMBER,
          description: "Payable amount in INR (0 if none or unknown).",
        },
        due_date: {
          type: Type.STRING,
          description: "Due date in YYYY-MM-DD format if available, otherwise empty string.",
        },
      },
      required: ["doc_type"],
    },
  },
  {
    name: "lookup_office_and_checklist",
    description:
      "Retrieve grounded Pune/Maharashtra office details, official portal link, citizen helpline numbers, statutory act citation, and documents-to-carry checklist from rules.json.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        doc_type: { type: Type.STRING, description: "Document type key." },
      },
      required: ["doc_type"],
    },
  },
  {
    name: "generate_calendar_reminder_ics",
    description:
      "Generate a downloadable .ics calendar reminder file scheduled 3 days before the notice due date (or tomorrow if urgent/no date) with amount, notice number, and official portal URL.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Short calendar event title." },
        due_date: {
          type: Type.STRING,
          description: "Due date in YYYY-MM-DD format (optional).",
        },
        amount_inr: { type: Type.NUMBER, description: "Amount in INR (0 if not applicable)." },
        reference_id: { type: Type.STRING, description: "Notice number or vehicle/property/consumer ID." },
        official_portal: { type: Type.STRING, description: "Official verified portal URL." },
      },
      required: ["title"],
    },
  },
  {
    name: "prepare_whatsapp_family_summary",
    description:
      "Create a clean, PII-masked Marathi, Hindi, or English WhatsApp message summarizing the notice, urgency, amount, scam/encumbrance alert, and verified portal link so citizens can share with family.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        headline: { type: Type.STRING, description: "Short headline in the user's selected language." },
        key_summary: { type: Type.STRING, description: "Plain-language 2-sentence summary in the user's selected language." },
        action_line: { type: Type.STRING, description: "Most important next step in the user's selected language." },
        official_portal: { type: Type.STRING, description: "Official portal URL to include." },
        alert_line: { type: Type.STRING, description: "Optional red-flag scam or 7/12 encumbrance warning." },
      },
      required: ["headline", "key_summary", "action_line"],
    },
  },
  {
    name: "auto_draft_escalation_letter",
    description:
      "Autonomously draft a formal ready-to-submit Grievance, RTI, or Scam Report letter addressed to the exact grounded Maharashtra authority based on the notice context.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        application_type: {
          type: Type.STRING,
          description: "Either 'grievance' or 'rti'.",
        },
        reason_summary: {
          type: Type.STRING,
          description: "Specific concern or objective for the drafted letter (e.g., verify bill/arrears, request 7/12 Boja removal status, report fake payment link, dispute e-challan).",
        },
      },
      required: ["application_type", "reason_summary"],
    },
  },
];

/**
 * Execute a deterministic civic automation tool and collect structured artifacts for the UI.
 */
async function executeTool(name, args, ctx) {
  const { decodedDoc, language, rules, artifacts } = ctx;
  const ruleEntry = rules[args?.doc_type || decodedDoc?.doc_type] || null;

  switch (name) {
    case "verify_official_links_and_scam_risk": {
      const links = Array.isArray(args?.detected_links_or_upi)
        ? args.detected_links_or_upi
        : decodedDoc?.scam_shield?.detected_links_or_upi || [];

      const suspiciousItems = [];
      const verifiedItems = [];

      for (const item of links) {
        const s = String(item || "").trim();
        if (!s) continue;
        if (s.includes("@") && !s.startsWith("http")) {
          suspiciousItems.push({ value: s, reason: "Personal UPI ID — official govt notices never ask to pay a personal UPI handle." });
        } else if (isOfficialDomain(s)) {
          verifiedItems.push(s);
        } else {
          suspiciousItems.push({ value: s, reason: "Unofficial domain — does not end in .gov.in, punecorporation.org, or mahadiscom.in." });
        }
      }

      const isScam = Boolean(decodedDoc?.scam_shield?.is_suspicious) || suspiciousItems.length > 0;
      const officialPortal = ruleEntry?.office?.portal || args?.portal_url || decodedDoc?.office?.source_url || "https://aaplesarkar.mahaonline.gov.in/";

      const result = {
        trust_verdict: isScam ? "SCAM_SUSPECTED" : "VERIFIED_SAFE",
        official_portal: officialPortal,
        verified_links: verifiedItems,
        flagged_items: suspiciousItems,
        cybercrime_helpline: isScam ? "National Cyber Crime Helpline: 1930 | https://cybercrime.gov.in/" : null,
      };
      artifacts.verification = result;
      return result;
    }

    case "calculate_penalty_and_urgency": {
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);

      const amount = Number(args?.amount_inr ?? decodedDoc?.key_fields?.amount_inr ?? 0) || 0;
      const rawDate = args?.due_date || decodedDoc?.deadline?.date || decodedDoc?.key_fields?.due_date || "";
      let daysRemaining = null;
      let urgency = "INFO";

      if (rawDate && /^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
        const due = new Date(`${rawDate.slice(0, 10)}T00:00:00Z`);
        if (!Number.isNaN(due.getTime())) {
          daysRemaining = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
          if (daysRemaining < 0) urgency = "CRITICAL";
          else if (daysRemaining <= 7) urgency = "HIGH";
          else if (daysRemaining <= 21) urgency = "NORMAL";
          else urgency = "LOW";
        }
      }

      if (decodedDoc?.scam_shield?.is_suspicious) {
        urgency = "CRITICAL";
      } else if (decodedDoc?.encumbrances?.has_encumbrance && urgency === "INFO") {
        urgency = "HIGH";
      }

      let estimatedMonthlyPenaltyInr = null;
      let penaltyNote = ruleEntry?.penalty_rules?.[0]?.text || "Verify late fee rules on the official portal.";

      if ((args?.doc_type || decodedDoc?.doc_type) === "property_tax_notice" && amount > 0) {
        estimatedMonthlyPenaltyInr = Math.round(amount * 0.02);
        penaltyNote = `2% per month on ₹${amount} = approx. ₹${estimatedMonthlyPenaltyInr}/month if unpaid past due date.`;
      } else if ((args?.doc_type || decodedDoc?.doc_type) === "electricity_bill_msedcl" && amount > 0) {
        estimatedMonthlyPenaltyInr = Math.max(20, Math.round(amount * 0.0125));
        penaltyNote = `Delayed Payment Charges (~1.25% / ~₹${estimatedMonthlyPenaltyInr}) apply after due date; Section 56 requires 15 clear days' written notice before disconnection.`;
      }

      const result = {
        today_iso: today.toISOString().slice(0, 10),
        due_date: rawDate || null,
        days_remaining: daysRemaining,
        urgency,
        payable_amount_inr: amount || null,
        estimated_monthly_penalty_inr: estimatedMonthlyPenaltyInr,
        penalty_note: penaltyNote,
      };
      artifacts.urgency = result;
      return result;
    }

    case "lookup_office_and_checklist": {
      const docType = args?.doc_type || decodedDoc?.doc_type || "other";
      const result = {
        doc_type: docType,
        office_name: ruleEntry?.office?.name || decodedDoc?.office?.name || "Concerned Municipal / Revenue Office",
        authority_designation: ruleEntry?.authority_designation || "Concerned Public Authority",
        official_portal: ruleEntry?.office?.portal || decodedDoc?.office?.source_url || "",
        helpline: HELPLINES_BY_TYPE[docType] || HELPLINES_BY_TYPE.other,
        legal_citation: ruleEntry?.source_act_or_gr || decodedDoc?.legal_citation?.source_act_or_gr || null,
        documents_to_carry: ruleEntry?.documents_to_carry || decodedDoc?.documents_to_carry || [],
      };
      artifacts.office_pack = result;
      return result;
    }

    case "generate_calendar_reminder_ics": {
      const rawDate = args?.due_date || decodedDoc?.deadline?.date || decodedDoc?.key_fields?.due_date || "";
      let targetDate = new Date();
      targetDate.setUTCDate(targetDate.getUTCDate() + 1);

      if (rawDate && /^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
        const due = new Date(`${rawDate.slice(0, 10)}T00:00:00Z`);
        if (!Number.isNaN(due.getTime())) {
          const reminder = new Date(due);
          reminder.setUTCDate(reminder.getUTCDate() - 3);
          const now = new Date();
          targetDate = reminder > now ? reminder : now;
        }
      }

      const nextDay = new Date(targetDate);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);

      const title = maskSensitiveText(args?.title || "Official Notice Action Reminder");
      const refId = maskSensitiveText(args?.reference_id || decodedDoc?.key_fields?.notice_number || decodedDoc?.key_fields?.property_or_vehicle_id || "N/A");
      const amount = Number(args?.amount_inr ?? decodedDoc?.key_fields?.amount_inr ?? 0) || 0;
      const portal = args?.official_portal || ruleEntry?.office?.portal || decodedDoc?.office?.source_url || "";
      const desc = `Official Paper Decoder Reminder\\nRef: ${refId}${amount ? `\\nAmount: INR ${amount}` : ""}${rawDate ? `\\nDue Date: ${rawDate}` : ""}${portal ? `\\nOfficial Portal: ${portal}` : ""}`;

      const icsContent = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Official Paper Decoder//Pune Civic Agent//EN",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        `UID:opd-${Date.now()}@official-paper-decoder`,
        `DTSTAMP:${formatIcsDate(new Date())}T090000Z`,
        `DTSTART;VALUE=DATE:${formatIcsDate(targetDate)}`,
        `DTEND;VALUE=DATE:${formatIcsDate(nextDay)}`,
        `SUMMARY:${escapeIcsText(title)}`,
        `DESCRIPTION:${escapeIcsText(desc)}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "DESCRIPTION:Official Notice Reminder",
        "TRIGGER:-PT0M",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n");

      const filename = `civic-reminder-${formatIcsDate(targetDate)}.ics`;
      const result = {
        scheduled_date: targetDate.toISOString().slice(0, 10),
        filename,
        title,
      };
      artifacts.calendar = { ...result, ics_content: icsContent };
      return result;
    }

    case "prepare_whatsapp_family_summary": {
      const lines = [
        `📋 *${maskSensitiveText(args?.headline || "Official Notice Summary")}*`,
        "",
        maskSensitiveText(args?.key_summary || decodedDoc?.summary_simple || ""),
      ];
      if (args?.alert_line) {
        lines.push("", `⚠️ ${maskSensitiveText(args.alert_line)}`);
      }
      lines.push("", `✅ ${maskSensitiveText(args?.action_line || "")}`);
      const portal = args?.official_portal || ruleEntry?.office?.portal || decodedDoc?.office?.source_url;
      if (portal) {
        lines.push(`🔗 Official Portal: ${portal}`);
      }
      lines.push("", "_Decoded via Official Paper Decoder (Verify on official govt portal)_");

      const message = lines.join("\n");
      artifacts.whatsapp_message = message;
      return { ready: true, preview_length: message.length };
    }

    case "auto_draft_escalation_letter": {
      const appType = args?.application_type === "rti" ? "rti" : "grievance";
      const draft = await draftGrievance({
        decodedDoc,
        userVoiceNote: args?.reason_summary || "Please verify this notice and confirm next official steps.",
        language,
        applicationType: appType,
      });
      artifacts.drafted_letter = draft;
      return {
        drafted: true,
        application_type: draft.application_type,
        subject: draft.subject,
        addressed_to: draft.addressed_to,
      };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}

async function generateAgentTurn(client, { model, contents, systemInstruction }) {
  const models = [model, DEFAULT_AGENT_MODEL, FALLBACK_AGENT_MODEL].filter(
    (m, idx, arr) => m && arr.indexOf(m) === idx
  );

  let lastErr;
  for (const activeModel of models) {
    const config = {
      systemInstruction,
      tools: [{ functionDeclarations: AGENT_FUNCTION_DECLARATIONS }],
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
        if (status === 404) break;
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

/**
 * Run the autonomous multi-step Gemini Civic Automation Agent.
 * Emits live progress events via onEvent(event) for SSE streaming.
 */
export async function runCivicAgent({
  decodedDoc,
  goal = "Run full civic safety verification, deadline/penalty check, calendar reminder, WhatsApp summary, and auto-draft an escalation letter if helpful.",
  language = "mr",
  onEvent = () => {},
}) {
  const normLang = normalizeLanguage(language);
  const langLabel = getLanguageLabel(normLang);
  const rules = loadRules();
  const client = getAgentClient();
  const model = getActiveModel();

  const maskedDoc = maskSensitiveObject(decodedDoc);
  const artifacts = {
    verification: null,
    urgency: null,
    office_pack: null,
    calendar: null,
    whatsapp_message: null,
    drafted_letter: null,
  };
  const trace = [];

  const systemInstruction = `You are the Autonomous Civic Action Agent inside Official Paper Decoder for Pune & Maharashtra citizens.
Your job is to autonomously execute real helper tools to protect the citizen and automate their follow-up work—never ask the user to run tools manually.

Workflow Guidelines:
1. Always call 'verify_official_links_and_scam_risk' and 'calculate_penalty_and_urgency' first to assess safety and deadline urgency.
2. Call 'lookup_office_and_checklist' to retrieve grounded helpline numbers and office details.
3. Call 'generate_calendar_reminder_ics' (unless the notice is a confirmed scam—for a scam, skip calendar payment reminders and instead call 'auto_draft_escalation_letter' to draft a Cybercrime/Police fake-link report!).
4. Call 'prepare_whatsapp_family_summary' in ${langLabel} so the citizen can immediately alert family members.
5. Call 'auto_draft_escalation_letter' when the user's goal requests a letter, OR when there is a scam alert, 7/12 encumbrance (बोजा), unclear fields, or overdue/disputed notice.
6. After your tool calls complete, respond with a concise, reassuring 3–4 bullet action plan in ${langLabel} summarizing what you automated and what the citizen should do next. Do not output raw JSON in the final message.`;

  const userPrompt = `Output Language: ${langLabel}
User Automation Goal: ${goal}

Decoded Notice Payload:
${JSON.stringify(maskedDoc, null, 2)}`;

  const contents = [{ role: "user", parts: [{ text: userPrompt }] }];

  onEvent({
    type: "status",
    message: "Agent analyzing notice and planning automated steps...",
  });

  const MAX_TURNS = 5;
  let finalSummary = "";

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const response = await generateAgentTurn(client, {
      model,
      contents,
      systemInstruction,
    });

    const modelContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls || [];

    if (modelContent) {
      contents.push(modelContent);
    }

    if (!functionCalls.length) {
      finalSummary = maskSensitiveText((response.text || "").trim());
      break;
    }

    const responseParts = [];
    for (const fc of functionCalls) {
      const stepRecord = {
        tool: fc.name,
        args: maskSensitiveObject(fc.args || {}),
        status: "running",
      };
      onEvent({ type: "tool_start", tool: fc.name, args: stepRecord.args });

      let toolResult;
      try {
        toolResult = await executeTool(fc.name, fc.args || {}, {
          decodedDoc: maskedDoc,
          language: normLang,
          rules,
          artifacts,
        });
        stepRecord.status = "done";
        stepRecord.result = maskSensitiveObject(toolResult);
      } catch (err) {
        toolResult = { error: err?.message || "Tool execution failed" };
        stepRecord.status = "error";
        stepRecord.result = toolResult;
      }

      trace.push(stepRecord);
      onEvent({
        type: "tool_result",
        tool: fc.name,
        status: stepRecord.status,
        result: stepRecord.result,
      });

      responseParts.push({
        functionResponse: {
          id: fc.id,
          name: fc.name,
          response: { result: toolResult },
        },
      });
    }

    contents.push({
      role: "user",
      parts: responseParts,
    });
  }

  const finalPayload = {
    summary: finalSummary || "Automated civic verification and action pack completed.",
    trace,
    artifacts: maskSensitiveObject(artifacts),
  };

  onEvent({ type: "complete", payload: finalPayload });
  return finalPayload;
}
