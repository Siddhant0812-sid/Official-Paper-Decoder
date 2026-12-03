import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeDocument } from "../lib/decoder.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = path.resolve(__dirname, "..", "samples", "eval-dataset.json");

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    console.error("Set GEMINI_API_KEY in .env before running evaluation.");
    process.exit(1);
  }

  const dataset = JSON.parse(fs.readFileSync(DATASET_PATH, "utf8"));
  let total = dataset.length;
  let docTypeHits = 0;
  let amountHits = 0;
  let dueDateHits = 0;
  let officeHits = 0;

  for (const item of dataset) {
    const out = await decodeDocument({
      language: item.language,
      textOverride: item.text,
    });

    const docTypeOk = out.doc_type === item.expected.doc_type;
    const amountOk = out.key_fields?.amount_inr === item.expected.amount_inr;
    const dueDateOk = out.key_fields?.due_date === item.expected.due_date;
    const officeOk =
      (out.office?.source_url || "").includes(
        new URL(item.expected.office_url).hostname
      );

    if (docTypeOk) docTypeHits++;
    if (amountOk) amountHits++;
    if (dueDateOk) dueDateHits++;
    if (officeOk) officeHits++;

    console.log(
      `[${item.id}] doc_type=${docTypeOk} amount=${amountOk} due_date=${dueDateOk} office=${officeOk}`
    );
  }

  const pct = (n) => `${Math.round((n / total) * 100)}% (${n}/${total})`;
  console.log("\n--- Evaluation Summary ---");
  console.log(`Document Type Accuracy : ${pct(docTypeHits)}`);
  console.log(`Amount Accuracy        : ${pct(amountHits)}`);
  console.log(`Due Date Accuracy      : ${pct(dueDateHits)}`);
  console.log(`Office Grounding       : ${pct(officeHits)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
