/**
 * Privacy & PII masking utilities.
 * Ensures Aadhaar (12-digit) and PAN (AAAAA9999A) numbers are masked
 * even if they appear in extracted text or model output.
 */

const AADHAAR_REGEX = /(?<!Consumer\s*No[:.\s#-]{0,4})\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/gi;
const PAN_REGEX = /\b([A-Z]{5})(\d{4})([A-Z])\b/g;
const MOBILE_REGEX = /(?:\+91[\s-]?|(?<!\d)0)?\b([6-9]\d{5})(\d{4})\b/g;

// Known official Pune/Maharashtra civic helplines that must remain visible to citizens
const OFFICIAL_HELPLINES = new Set(["8888251001", "8888006666"]);

/**
 * Mask Aadhaar, PAN, and personal Indian mobile numbers, keeping only the last 4 characters.
 * @param {string} text
 * @returns {string}
 */
export function maskSensitiveText(text) {
  if (typeof text !== "string") return text;
  return text
    .replace(AADHAAR_REGEX, (match, g1, g2, g3, offset, full) => {
      const before = full.slice(Math.max(0, offset - 22), offset).toLowerCase();
      if (/consumer\s*(?:no|num|id)|account\s*(?:no|id)/.test(before)) {
        return match;
      }
      return `XXXX-XXXX-${g3}`;
    })
    .replace(PAN_REGEX, (_, _prefix, digits, lastChar) => `XXXXXX${digits.slice(-3)}${lastChar}`)
    .replace(MOBILE_REGEX, (match, first6, last4) => {
      if (OFFICIAL_HELPLINES.has(`${first6}${last4}`)) return match;
      const hasPrefix = match.trim().startsWith("+91");
      return `${hasPrefix ? "+91 " : ""}XXXXXX${last4}`;
    });
}

/**
 * Recursively mask strings inside an object or array.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function maskSensitiveObject(value) {
  if (typeof value === "string") {
    return /** @type {T} */ (maskSensitiveText(value));
  }
  if (Array.isArray(value)) {
    return /** @type {T} */ (value.map((item) => maskSensitiveObject(item)));
  }
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = maskSensitiveObject(v);
    }
    return /** @type {T} */ (out);
  }
  return value;
}
