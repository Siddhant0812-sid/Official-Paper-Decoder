import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  decodeDocument,
  draftGrievance,
  findNearbyOffices,
  getActiveModel,
  loadRules,
  synthesizeGuidanceAudio,
} from "./lib/decoder.js";
import { runCivicAgent } from "./lib/agent.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3000;

function parseLanguage(value) {
  if (value === "hi") return "hi";
  if (value === "en") return "en";
  return "mr";
}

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
    model: getActiveModel(),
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
    const language = parseLanguage(req.body?.language);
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
      language: parseLanguage(language),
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

app.post("/api/tts", async (req, res) => {
  try {
    const { text, language } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Missing text to read aloud." });
    }

    const audio = await synthesizeGuidanceAudio({
      text: String(text),
      language: parseLanguage(language),
    });

    res.json(audio);
  } catch (err) {
    console.error("TTS error:", err?.message || err);
    res.status(500).json({
      error: err?.message || "Failed to generate voice audio.",
    });
  }
});

app.post("/api/agent/run", async (req, res) => {
  const { decodedDoc, goal, language, stream } = req.body || {};
  if (!decodedDoc) {
    return res.status(400).json({ error: "Missing decodedDoc payload." });
  }

  const useSse = stream !== false;
  if (useSse) {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
  }

  const sendEvent = (event) => {
    if (!useSse || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  try {
    const result = await runCivicAgent({
      decodedDoc,
      goal:
        typeof goal === "string" && goal.trim()
          ? goal.trim()
          : "Run full civic safety verification, deadline/penalty check, calendar reminder, WhatsApp family summary, and auto-draft an escalation letter if helpful.",
      language: parseLanguage(language),
      onEvent: sendEvent,
    });

    if (useSse) {
      if (!res.writableEnded) res.end();
    } else {
      res.json(result);
    }
  } catch (err) {
    console.error("Agent automation error:", err?.message || err);
    if (useSse) {
      sendEvent({
        type: "error",
        error: err?.message || "Agent automation failed.",
      });
      if (!res.writableEnded) res.end();
    } else {
      res.status(500).json({
        error: err?.message || "Agent automation failed.",
      });
    }
  }
});

app.post("/api/nearby-offices", async (req, res) => {
  try {
    const { docType, wardOrArea, latitude, longitude, language } = req.body || {};
    const result = await findNearbyOffices({
      docType: typeof docType === "string" ? docType : "other",
      wardOrArea: typeof wardOrArea === "string" ? wardOrArea : "",
      latitude,
      longitude,
      language: parseLanguage(language),
    });
    res.json(result);
  } catch (err) {
    console.error("Nearby offices error:", err?.message || err);
    const status = err?.status || err?.statusCode || 500;
    const isQuota = status === 429 || String(err?.message || "").includes("RESOURCE_EXHAUSTED");
    res.status(isQuota ? 429 : 500).json({
      error: isQuota
        ? "Google Maps grounding quota reached on the free tier. Upgrade to a billing-enabled API key in Settings > Secrets, or open Google Maps directly below."
        : err?.message || "Failed to look up nearby offices.",
      fallbackMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${req.body?.wardOrArea || "Pune Municipal Corporation"} office Pune`
      )}`,
    });
  }
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err?.message || "Invalid request." });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Official Paper Decoder listening on http://0.0.0.0:${port}`);
});
