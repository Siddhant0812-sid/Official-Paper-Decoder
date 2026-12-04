import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeDocument, draftGrievance, loadRules } from "./lib/decoder.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 8080;

// Keep uploaded images strictly in memory; never write them to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Unsupported image format. Please upload JPG, PNG, or WebP."));
    }
  },
});

app.use(express.json({ limit: "6mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "official-paper-decoder",
    has_api_key: Boolean(process.env.GEMINI_API_KEY),
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  });
});

app.get("/api/rules", (_req, res) => {
  try {
    res.json(loadRules());
  } catch (err) {
    res.status(500).json({ error: "Failed to load rules.json" });
  }
});

app.post("/api/decode", upload.single("document"), async (req, res) => {
  try {
    const language = req.body?.language === "hi" ? "hi" : "mr";
    const textOverride = req.body?.textOverride || null;

    if (!req.file && !textOverride) {
      return res.status(400).json({ error: "Please upload a document photo." });
    }

    const imageBase64 = req.file ? req.file.buffer.toString("base64") : null;
    const mimeType = req.file ? req.file.mimetype : null;

    const result = await decodeDocument({
      imageBase64,
      mimeType,
      language,
      textOverride,
    });

    // Clear buffer reference explicitly
    if (req.file) {
      req.file.buffer = Buffer.alloc(0);
    }

    res.json(result);
  } catch (err) {
    console.error("Decode error:", err?.message || err);
    res.status(500).json({
      error: err?.message || "Failed to decode document.",
    });
  }
});

app.post("/api/grievance", async (req, res) => {
  try {
    const {
      decodedDoc,
      userVoiceNote,
      audioBase64,
      audioMimeType,
      language,
      applicationType,
    } = req.body || {};
    if (!decodedDoc) {
      return res.status(400).json({ error: "Missing decodedDoc payload." });
    }

    const result = await draftGrievance({
      decodedDoc,
      userVoiceNote: userVoiceNote || "",
      audioBase64: audioBase64 || null,
      audioMimeType: audioMimeType || null,
      language: language === "hi" ? "hi" : "mr",
      applicationType: applicationType === "rti" ? "rti" : "grievance",
    });

    res.json(result);
  } catch (err) {
    console.error("Grievance draft error:", err?.message || err);
    res.status(500).json({
      error: err?.message || "Failed to draft application.",
    });
  }
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err?.message || "Invalid request." });
});

app.listen(port, () => {
  console.log(`Official Paper Decoder listening on http://localhost:${port}`);
});
