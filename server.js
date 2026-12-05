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
  translateDecodedDocument,
} from "./lib/decoder.js";
import { runCivicAgent } from "./lib/agent.js";
import {
  claimFirstRunAdmin,
  deleteCitizenById,
  extractBearerToken,
  getAdminOverview,
  getAdminSetupStatus,
  getPublicAnnouncement,
  getSessionIdentity,
  loginAdmin,
  loginCitizen,
  markRuleVerified,
  recordAgentMetric,
  recordDecodeMetric,
  recordGrievanceMetric,
  registerCitizen,
  requireAdmin,
  requireCitizen,
  revokeSessionToken,
  setPublicAnnouncement,
  updateCitizenProfile,
} from "./lib/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3000;

function parseLanguage(value) {
  if (value === "hi") return "hi";
  if (value === "en") return "en";
  return "mr";
}

function formatApiError(err, fallback) {
  const status = err?.status || err?.statusCode;
  const raw = String(err?.message || "").trim();
  if (status === 429 || raw.includes("RESOURCE_EXHAUSTED") || raw.includes("quota")) {
    return {
      status: 429,
      message: "AI service rate limit reached. Please wait a moment and try again.",
    };
  }
  if (status === 503 || raw.includes("UNAVAILABLE") || raw.includes("overloaded")) {
    return {
      status: 503,
      message: "AI service is temporarily busy. Please try again in a few seconds.",
    };
  }
  // Never expose raw nested JSON dumps from upstream SDKs to the browser UI
  if (!raw || raw.startsWith("{") || raw.length > 220) {
    return { status: 500, message: fallback };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: raw };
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
app.use(
  express.static(path.join(__dirname, "public"), {
    setHeaders(res, filePath) {
      if (/\.(html|css|js)$/.test(filePath)) {
        res.setHeader("Cache-Control", "no-cache, must-revalidate");
      }
    },
  })
);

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

app.get("/api/announcement", (_req, res) => {
  res.json(getPublicAnnouncement());
});

/* ---- Citizen Auth Endpoints ---- */
app.post("/api/auth/register", (req, res) => {
  const { name, email, password, ward, language } = req.body || {};
  const result = registerCitizen({ name, email, password, ward, language });
  if (result.error) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  res.status(201).json(result);
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const result = loginCitizen({ email, password, clientIp: req.ip });
  if (result.needsAdminSetup) {
    return res.status(202).json(result);
  }
  if (result.error) {
    return res.status(result.status || 401).json({ error: result.error });
  }
  res.json(result);
});

app.post("/api/auth/logout", (req, res) => {
  const token = extractBearerToken(req);
  if (token) revokeSessionToken(token);
  res.json({ ok: true });
});

app.get("/api/auth/me", (req, res) => {
  const identity = getSessionIdentity(req);
  if (!identity) {
    return res.status(401).json({ error: "Not signed in." });
  }
  if (identity.role === "admin") {
    return res.json({ role: "admin", adminId: identity.adminId });
  }
  return res.json({ role: "citizen", user: identity.user });
});

app.put("/api/auth/profile", requireCitizen, (req, res) => {
  const { name, ward, language } = req.body || {};
  const result = updateCitizenProfile(req.identity.user.id, { name, ward, language });
  if (result.error) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  res.json(result);
});

/* ---- Separate Admin Auth & Management Endpoints ---- */
app.get("/api/admin/status", (_req, res) => {
  res.json(getAdminSetupStatus());
});

app.post("/api/admin/setup", (req, res) => {
  const { adminId, passcode } = req.body || {};
  const result = claimFirstRunAdmin({ adminId, passcode });
  if (result.error) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  res.status(201).json(result);
});

app.post("/api/admin/login", (req, res) => {
  const { adminId, passcode } = req.body || {};
  const result = loginAdmin({ adminId, passcode, clientIp: req.ip });
  if (result.error) {
    return res.status(result.status || 401).json({ error: result.error });
  }
  res.json(result);
});

app.get("/api/admin/overview", requireAdmin, (_req, res) => {
  try {
    res.json(getAdminOverview(loadRules()));
  } catch (err) {
    res.status(500).json({ error: "Failed to load admin overview." });
  }
});

app.post("/api/admin/announcement", requireAdmin, (req, res) => {
  const { announcement } = req.body || {};
  res.json(setPublicAnnouncement(announcement));
});

app.post("/api/admin/rules/verify", requireAdmin, (req, res) => {
  const { ruleKey } = req.body || {};
  const result = markRuleVerified(ruleKey, loadRules());
  if (result.error) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  res.json(result);
});

app.delete("/api/admin/users/:id", requireAdmin, (req, res) => {
  const result = deleteCitizenById(req.params.id);
  if (result.error) {
    return res.status(result.status || 404).json({ error: result.error });
  }
  res.json(result);
});

app.post("/api/decode", upload.single("document"), async (req, res) => {
  try {
    const language = parseLanguage(req.body?.language);
    const rawOverride = typeof req.body?.textOverride === "string" ? req.body.textOverride.trim() : null;
    const textOverride = rawOverride ? rawOverride.slice(0, 15000) : null;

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

    recordDecodeMetric({
      docType: result?.doc_type,
      language,
      isSuspicious: Boolean(result?.scam_shield?.is_suspicious),
    });

    res.json(result);
  } catch (err) {
    console.error("Decode error:", err?.message || err);
    const formatted = formatApiError(err, "Failed to decode document. Please try again.");
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/translate-doc", async (req, res) => {
  try {
    const { decodedDoc, language } = req.body || {};
    if (!decodedDoc || typeof decodedDoc !== "object") {
      return res.status(400).json({ error: "Missing decodedDoc payload." });
    }
    const normLang = parseLanguage(language);
    const translated = await translateDecodedDocument({
      decodedDoc,
      language: normLang,
    });
    res.json(translated);
  } catch (err) {
    console.error("Translate doc error:", err?.message || err);
    const formatted = formatApiError(err, "Failed to translate decoded guidance. Please try again.");
    res.status(formatted.status).json({ error: formatted.message });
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
    if (!decodedDoc || typeof decodedDoc !== "object") {
      return res.status(400).json({ error: "Missing decodedDoc payload." });
    }
    if (typeof audioBase64 === "string" && audioBase64.length > 7_000_000) {
      return res.status(400).json({ error: "Audio note is too large. Please keep recordings under 10 seconds." });
    }

    const safeVoiceNote = typeof userVoiceNote === "string" ? userVoiceNote.slice(0, 4000) : "";
    const result = await draftGrievance({
      decodedDoc,
      userVoiceNote: safeVoiceNote,
      audioBase64: typeof audioBase64 === "string" ? audioBase64 : null,
      audioMimeType: typeof audioMimeType === "string" ? audioMimeType : null,
      language: parseLanguage(language),
      applicationType: applicationType === "rti" ? "rti" : "grievance",
    });

    recordGrievanceMetric({
      applicationType: applicationType === "rti" ? "rti" : "grievance",
      language: parseLanguage(language),
    });

    res.json(result);
  } catch (err) {
    console.error("Grievance draft error:", err?.message || err);
    const formatted = formatApiError(err, "Failed to draft application. Please try again.");
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/tts", async (req, res) => {
  try {
    const { text, language } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "Missing text to read aloud." });
    }

    const audio = await synthesizeGuidanceAudio({
      text: String(text).slice(0, 1200),
      language: parseLanguage(language),
    });

    res.json(audio);
  } catch (err) {
    console.error("TTS error:", err?.message || err);
    const formatted = formatApiError(err, "Voice audio is temporarily unavailable.");
    res.status(formatted.status).json({ error: formatted.message });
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
          ? goal.trim().slice(0, 500)
          : "Run full civic safety verification, deadline/penalty check, calendar reminder, WhatsApp family summary, and auto-draft an escalation letter if helpful.",
      language: parseLanguage(language),
      onEvent: sendEvent,
    });

    recordAgentMetric({
      docType: decodedDoc?.doc_type,
      language: parseLanguage(language),
    });

    if (useSse) {
      if (!res.writableEnded) res.end();
    } else {
      res.json(result);
    }
  } catch (err) {
    console.error("Agent automation error:", err?.message || err);
    const formatted = formatApiError(err, "Agent automation failed. Please try again.");
    if (useSse) {
      sendEvent({
        type: "error",
        error: formatted.message,
      });
      if (!res.writableEnded) res.end();
    } else {
      res.status(formatted.status).json({
        error: formatted.message,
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
