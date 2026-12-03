/**
 * JSON Schema for Gemini Structured Output matching the Official Paper Decoder contract.
 */
export const DECODER_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    doc_type: {
      type: "string",
      enum: ["property_tax_notice", "e_challan", "land_record_7_12", "other"],
    },
    summary_simple: { type: "string" },
    key_fields: {
      type: "object",
      properties: {
        issuer: { type: ["string", "null"] },
        notice_number: { type: ["string", "null"] },
        amount_inr: { type: ["number", "null"] },
        due_date: { type: ["string", "null"] },
        property_or_vehicle_id: { type: ["string", "null"] },
      },
      required: [
        "issuer",
        "notice_number",
        "amount_inr",
        "due_date",
        "property_or_vehicle_id",
      ],
    },
    deadline: {
      type: "object",
      properties: {
        date: { type: ["string", "null"] },
        source: { type: "string", enum: ["document", "rules"] },
      },
      required: ["date", "source"],
    },
    penalty: {
      type: "object",
      properties: {
        description: { type: ["string", "null"] },
        source: { type: "string", enum: ["document", "rules"] },
      },
      required: ["description", "source"],
    },
    next_steps: {
      type: "array",
      items: { type: "string" },
    },
    office: {
      type: "object",
      properties: {
        name: { type: ["string", "null"] },
        portal_or_address: { type: ["string", "null"] },
        source_url: { type: ["string", "null"] },
      },
      required: ["name", "portal_or_address", "source_url"],
    },
    documents_to_carry: {
      type: "array",
      items: { type: "string" },
    },
    grievance_suggestion: { type: "string" },
    confidence: { type: "number" },
    unclear_fields: {
      type: "array",
      items: { type: "string" },
    },
    verify_note: { type: "string" },
  },
  required: [
    "doc_type",
    "summary_simple",
    "key_fields",
    "deadline",
    "penalty",
    "next_steps",
    "office",
    "documents_to_carry",
    "grievance_suggestion",
    "confidence",
    "unclear_fields",
    "verify_note",
  ],
};

export const GRIEVANCE_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    application_type: {
      type: "string",
      enum: ["grievance", "rti"],
    },
    subject: { type: "string" },
    addressed_to: { type: "string" },
    draft_text: { type: "string" },
    submission_channel: { type: "string" },
    verify_note: { type: "string" },
  },
  required: [
    "application_type",
    "subject",
    "addressed_to",
    "draft_text",
    "submission_channel",
    "verify_note",
  ],
};
