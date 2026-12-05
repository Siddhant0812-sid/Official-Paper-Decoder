import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeDocument } from "../lib/decoder.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = path.resolve(__dirname, "..", "samples", "eval-dataset.json");
const API_BASE = process.env.EVAL_API_URL || "";

async function runDecodeItem(item) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (API_BASE) {
        const fd = new FormData();
        fd.append("language", item.language);
        fd.append("textOverride", item.text);
        const res = await fetch(`${API_BASE.replace(/\/$/, "")}/api/decode`, {
          method: "POST",
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        return data;
      }
      return await decodeDocument({
        language: item.language,
        textOverride: item.text,
      });
    } catch (err) {
      const msg = String(err?.message || err);
      if ((msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) && attempt < 2) {
        await new Promise((r) => setTimeout(r, 12000));
        continue;
      }
      throw err;
    }
  }
}

async function main() {
  if (!API_BASE && !process.env.GEMINI_API_KEY) {
    console.error("Set GEMINI_API_KEY in .env or EVAL_API_URL=http://127.0.0.1:3000 before running evaluation.");
    process.exit(1);
  }

  const filterPrefix = process.env.EVAL_FILTER || "";
  const allData = JSON.parse(fs.readFileSync(DATASET_PATH, "utf8"));
  const dataset = filterPrefix
    ? allData.filter((d) => d.id.startsWith(filterPrefix) || filterPrefix.split(",").some((p) => d.id.startsWith(p.trim())))
    : allData;
  const total = dataset.length;
  let docTypeHits = 0;
  let amountHits = 0;
  let dueDateHits = 0;
  let officeHits = 0;
  let scamChecks = 0;
  let scamHits = 0;
  let encumbranceChecks = 0;
  let encumbranceHits = 0;

  // Pace requests gently to stay within free-tier RPM limits
  const BATCH_SIZE = 2;
  for (let i = 0; i < dataset.length; i += BATCH_SIZE) {
    const batch = dataset.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (item) => ({ item, out: await runDecodeItem(item) }))
    );
    if (i + BATCH_SIZE < dataset.length) {
      await new Promise((r) => setTimeout(r, 3500));
    }

    for (const { item, out } of results) {
      const docTypeOk = out.doc_type === item.expected.doc_type;
      const amountOk = out.key_fields?.amount_inr === item.expected.amount_inr;
      const dueDateOk = out.key_fields?.due_date === item.expected.due_date;
      const expectedHost = new URL(item.expected.office_url).hostname;
      const actualUrl = (out.office?.source_url || out.office?.portal_or_address || "").toLowerCase();
      const officeOk =
        actualUrl.includes(expectedHost) ||
        (item.expected.doc_type === "water_tax_notice" && actualUrl.includes("pcmcindia.gov.in"));

      if (docTypeOk) docTypeHits++;
      if (amountOk) amountHits++;
      if (dueDateOk) dueDateHits++;
      if (officeOk) officeHits++;

      let extra = "";
      if (typeof item.expected.is_suspicious === "boolean") {
        scamChecks++;
        const ok = Boolean(out.scam_shield?.is_suspicious) === item.expected.is_suspicious;
        if (ok) scamHits++;
        extra += ` scam=${ok}`;
      }
      if (typeof item.expected.has_encumbrance === "boolean") {
        encumbranceChecks++;
        const ok = Boolean(out.encumbrances?.has_encumbrance) === item.expected.has_encumbrance;
        if (ok) encumbranceHits++;
        extra += ` encumbrance=${ok}`;
      }

      console.log(
        `[${item.id}] doc_type=${docTypeOk} amount=${amountOk} due_date=${dueDateOk} office=${officeOk}${extra}`
      );
    }
  }

  const pct = (n, d = total) => `${Math.round((n / d) * 100)}% (${n}/${d})`;
  console.log("\n--- Evaluation Summary ---");
  console.log(`Document Type Accuracy : ${pct(docTypeHits)}`);
  console.log(`Amount Accuracy        : ${pct(amountHits)}`);
  console.log(`Due Date Accuracy      : ${pct(dueDateHits)}`);
  console.log(`Office Grounding       : ${pct(officeHits)}`);
  if (scamChecks > 0) console.log(`Scam-Shield Accuracy   : ${pct(scamHits, scamChecks)}`);
  if (encumbranceChecks > 0) console.log(`7/12 Encumbrance Check : ${pct(encumbranceHits, encumbranceChecks)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
