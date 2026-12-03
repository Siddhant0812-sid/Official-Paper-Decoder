/**
 * Privacy & PII masking utilities.
 * Ensures Aadhaar (12-digit) and PAN (AAAAA9999A) numbers are masked
 * even if they appear in extracted text or model output.
 */

const AADHAAR_REGEX = /\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/g;
const PAN_REGEX = /\b([A-Z]{5})(\d{4})([A-Z])\b/g;

/**
 * Mask Aadhaar and PAN numbers in a string, keeping only the last 4 characters.
 * @param {string} text
 * @returns {string}
 */
export function maskSensitiveText(text) {
  if (typeof text !== "string") return text;
  return text
    .replace(AADHAAR_REGEX, "XXXX-XXXX-$3")
    .replace(PAN_REGEX, (_, prefix, digits, lastChar) => `XXXXXX${digits.slice(-3)}${lastChar}`);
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
