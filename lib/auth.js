import crypto from "node:crypto";

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString("hex");

const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const MAX_LOGIN_FAILURES = 8;
const LOCKOUT_WINDOW_MS = 1000 * 60 * 5; // 5 minutes

const ALLOWED_WARDS = new Set([
  "Kothrud Ward",
  "Shivajinagar Ward",
  "Baner–Balewadi",
  "Aundh Ward",
  "Hadapsar Ward",
  "Deccan Gymkhana",
  "Pimpri-Chinchwad",
  "Bibwewadi Ward",
]);

const ALLOWED_LANGS = new Set(["mr", "hi", "en"]);

// In-memory server-side stores (zero plaintext password storage)
const usersByEmail = new Map();
const usersById = new Map();
const revokedJtis = new Set();
const loginAttempts = new Map();

// One-time claimed admin credential (used only when process.env.ADMIN_PASSCODE is unset)
let claimedAdmin = null; // { adminId, salt, hashHex, claimedAt }

// Privacy-safe server telemetry & civic broadcast managed by Admin
const adminState = {
  announcement: "",
  announcementUpdatedAt: null,
  ruleVerificationOverrides: {},
  stats: {
    totalDecodes: 0,
    scamAlertsDetected: 0,
    grievancesDrafted: 0,
    agentRuns: 0,
  },
  recentEvents: [],
};

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 120;
}

function sanitizeWard(ward) {
  const val = String(ward || "").trim();
  return ALLOWED_WARDS.has(val) ? val : "Kothrud Ward";
}

function sanitizeLanguage(lang) {
  const val = String(lang || "").trim().toLowerCase();
  return ALLOWED_LANGS.has(val) ? val : "mr";
}

function hashSecret(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hashHex: derived };
}

function verifySecretHash(password, salt, expectedHashHex) {
  if (!password || !salt || !expectedHashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHashHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeStringCompare(a, b) {
  const bufA = crypto.createHash("sha256").update(String(a || "")).digest();
  const bufB = crypto.createHash("sha256").update(String(b || "")).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function checkRateLimit(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) return { allowed: true };
  if (now - entry.firstAt > LOCKOUT_WINDOW_MS) {
    loginAttempts.delete(key);
    return { allowed: true };
  }
  if (entry.count >= MAX_LOGIN_FAILURES) {
    return { allowed: false, retryAfterSec: Math.ceil((LOCKOUT_WINDOW_MS - (now - entry.firstAt)) / 1000) };
  }
  return { allowed: true };
}

function recordLoginFailure(key) {
  const now = Date.now();
  if (loginAttempts.size > 500) {
    for (const [k, v] of loginAttempts.entries()) {
      if (now - v.firstAt > LOCKOUT_WINDOW_MS) loginAttempts.delete(k);
    }
  }
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.firstAt > LOCKOUT_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAt: now });
  } else {
    entry.count += 1;
  }
}

function clearLoginFailures(key) {
  loginAttempts.delete(key);
}

function signToken(payload) {
  const body = {
    ...payload,
    jti: crypto.randomUUID(),
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload || typeof payload !== "object") return null;
    if (!payload.exp || Date.now() > payload.exp) return null;
    if (payload.jti && revokedJtis.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function extractBearerToken(req) {
  const authHeader = req.headers?.authorization || "";
  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) return null;
  return authHeader.slice(7).trim();
}

export function revokeSessionToken(token) {
  const payload = verifyToken(token);
  if (payload?.jti) {
    if (revokedJtis.size > 2000) {
      revokedJtis.clear();
    }
    revokedJtis.add(payload.jti);
    return true;
  }
  return false;
}

function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    ward: user.ward,
    language: user.language,
    role: "citizen",
    createdAt: user.createdAt,
  };
}

export function registerCitizen({ name, email, password, ward, language }) {
  const cleanName = String(name || "").trim();
  const cleanEmail = normalizeEmail(email);
  const cleanPassword = String(password || "");

  if (cleanName.length < 2 || cleanName.length > 48) {
    return { error: "Name must be between 2 and 48 characters.", status: 400 };
  }
  if (!isValidEmail(cleanEmail)) {
    return { error: "Please enter a valid email address.", status: 400 };
  }
  if (cleanPassword.length < 8 || cleanPassword.length > 128) {
    return { error: "Password must be at least 8 characters.", status: 400 };
  }
  const reservedAdminId = claimedAdmin ? claimedAdmin.adminId : getConfiguredAdminId();
  if (safeStringCompare(cleanEmail, reservedAdminId)) {
    return { error: "This email is reserved. Please use another email address.", status: 409 };
  }
  if (usersByEmail.has(cleanEmail)) {
    return { error: "An account with this email already exists. Please sign in.", status: 409 };
  }

  const { salt, hashHex } = hashSecret(cleanPassword);
  const user = {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    ward: sanitizeWard(ward),
    language: sanitizeLanguage(language),
    salt,
    hashHex,
    createdAt: new Date().toISOString(),
  };

  usersByEmail.set(cleanEmail, user);
  usersById.set(user.id, user);
  recordAdminEvent("REGISTER", `Citizen registered (${user.ward})`);

  const token = signToken({ sub: user.id, role: "citizen", email: user.email });
  return { role: "citizen", user: toPublicUser(user), token };
}

export function loginUnified({ email, password, clientIp }) {
  const cleanEmail = normalizeEmail(email);
  const cleanPassword = String(password || "");
  const rateKey = `login:${clientIp || "local"}:${cleanEmail}`;

  const rl = checkRateLimit(rateKey);
  if (!rl.allowed) {
    return { error: `Too many login attempts. Try again in ${rl.retryAfterSec}s.`, status: 429 };
  }

  // 1. Check Admin credentials first (process.env.ADMIN_PASSCODE always overrides claimed hash)
  const envPasscode = getConfiguredAdminPasscode();
  if (envPasscode) {
    const expectedAdminId = getConfiguredAdminId();
    if (safeStringCompare(cleanEmail, expectedAdminId)) {
      const exactOk = safeStringCompare(cleanPassword, envPasscode);
      const trimmedOk = safeStringCompare(cleanPassword.trim(), envPasscode);
      if (exactOk || trimmedOk) {
        clearLoginFailures(rateKey);
        recordAdminEvent("ADMIN_LOGIN", `Admin signed in (${expectedAdminId})`);
        const token = signToken({ sub: "admin", role: "admin", adminId: expectedAdminId });
        return { role: "admin", admin: { role: "admin", adminId: expectedAdminId }, token };
      }
      recordLoginFailure(rateKey);
      return { error: "Invalid email or password.", status: 401 };
    }
  } else if (claimedAdmin && safeStringCompare(cleanEmail, claimedAdmin.adminId)) {
    if (verifySecretHash(cleanPassword, claimedAdmin.salt, claimedAdmin.hashHex)) {
      clearLoginFailures(rateKey);
      recordAdminEvent("ADMIN_LOGIN", `Admin signed in (${claimedAdmin.adminId})`);
      const token = signToken({ sub: "admin", role: "admin", adminId: claimedAdmin.adminId });
      return { role: "admin", admin: { role: "admin", adminId: claimedAdmin.adminId }, token };
    }
    recordLoginFailure(rateKey);
    return { error: "Invalid email or password.", status: 401 };
  } else if (!claimedAdmin && safeStringCompare(cleanEmail, getConfiguredAdminId())) {
    // First-run unclaimed admin email entered in the normal login form
    return {
      needsAdminSetup: true,
      adminIdHint: getConfiguredAdminId(),
      error: "First-time admin setup: confirm your new admin passcode below to claim Admin Console access.",
      status: 202,
    };
  }

  // 2. Check registered Citizen credentials
  const user = usersByEmail.get(cleanEmail);
  if (!user || !verifySecretHash(cleanPassword, user.salt, user.hashHex)) {
    recordLoginFailure(rateKey);
    return { error: "Invalid email or password.", status: 401 };
  }

  clearLoginFailures(rateKey);
  const token = signToken({ sub: user.id, role: "citizen", email: user.email });
  return { role: "citizen", user: toPublicUser(user), token };
}

export function loginCitizen(args) {
  return loginUnified(args);
}

export function getSessionIdentity(req) {
  const token = extractBearerToken(req);
  const payload = verifyToken(token);
  if (!payload) return null;

  if (payload.role === "admin") {
    return {
      role: "admin",
      adminId: payload.adminId || "admin",
      token,
    };
  }

  if (payload.role === "citizen") {
    const user = usersById.get(payload.sub);
    if (!user) return null;
    return {
      role: "citizen",
      user: toPublicUser(user),
      token,
    };
  }

  return null;
}

export function updateCitizenProfile(userId, { name, ward, language }) {
  const user = usersById.get(userId);
  if (!user) return { error: "Account not found.", status: 404 };

  if (name !== undefined) {
    const cleanName = String(name || "").trim();
    if (cleanName.length < 2 || cleanName.length > 48) {
      return { error: "Name must be between 2 and 48 characters.", status: 400 };
    }
    user.name = cleanName;
  }
  if (ward !== undefined) {
    user.ward = sanitizeWard(ward);
  }
  if (language !== undefined) {
    user.language = sanitizeLanguage(language);
  }

  return { user: toPublicUser(user) };
}

/* ---- Separate Admin Authentication & First-Run Claim ---- */
function getConfiguredAdminPasscode() {
  const val = process.env.ADMIN_PASSCODE;
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

function getConfiguredAdminId() {
  const val = process.env.ADMIN_ID;
  return typeof val === "string" && val.trim().length > 0 ? val.trim().toLowerCase() : "admin@punecivic.gov";
}

export function getAdminSetupStatus() {
  const envPasscode = getConfiguredAdminPasscode();
  if (envPasscode) {
    return {
      needsSetup: false,
      source: "env",
      adminIdHint: getConfiguredAdminId(),
    };
  }
  if (claimedAdmin) {
    return {
      needsSetup: false,
      source: "claimed",
      adminIdHint: claimedAdmin.adminId,
    };
  }
  return {
    needsSetup: true,
    source: "unclaimed",
    adminIdHint: "admin@punecivic.gov",
  };
}

export function claimFirstRunAdmin({ adminId, passcode }) {
  if (getConfiguredAdminPasscode()) {
    return { error: "Admin passcode is already configured via server environment.", status: 409 };
  }
  if (claimedAdmin) {
    return { error: "Admin credentials have already been claimed. Please sign in.", status: 409 };
  }

  const cleanId = normalizeEmail(adminId || "admin@punecivic.gov");
  const cleanPass = String(passcode || "");
  if (cleanId.length < 3 || cleanId.length > 120) {
    return { error: "Please enter a valid Admin ID or email.", status: 400 };
  }
  if (cleanPass.length < 8 || cleanPass.length > 128) {
    return { error: "Admin passcode must be at least 8 characters.", status: 400 };
  }

  const { salt, hashHex } = hashSecret(cleanPass);
  claimedAdmin = {
    adminId: cleanId,
    salt,
    hashHex,
    claimedAt: new Date().toISOString(),
  };
  recordAdminEvent("ADMIN_SETUP", `Admin account claimed (${cleanId})`);

  const token = signToken({ sub: "admin", role: "admin", adminId: cleanId });
  return { admin: { role: "admin", adminId: cleanId }, token };
}

export function loginAdmin({ adminId, passcode, clientIp }) {
  const rateKey = `admin:${clientIp || "local"}`;
  const rl = checkRateLimit(rateKey);
  if (!rl.allowed) {
    return { error: `Too many admin login attempts. Try again in ${rl.retryAfterSec}s.`, status: 429 };
  }

  const cleanId = normalizeEmail(adminId);
  const cleanPass = String(passcode || "");
  const envPasscode = getConfiguredAdminPasscode();

  if (envPasscode) {
    const expectedId = getConfiguredAdminId();
    const idOk = safeStringCompare(cleanId, expectedId);
    const passOk = safeStringCompare(cleanPass, envPasscode) || safeStringCompare(cleanPass.trim(), envPasscode);
    if (!idOk || !passOk) {
      recordLoginFailure(rateKey);
      return { error: "Invalid Admin ID or passcode.", status: 401 };
    }
    clearLoginFailures(rateKey);
    recordAdminEvent("ADMIN_LOGIN", `Admin signed in (${expectedId})`);
    const token = signToken({ sub: "admin", role: "admin", adminId: expectedId });
    return { admin: { role: "admin", adminId: expectedId }, token };
  }

  if (!claimedAdmin) {
    return { error: "Admin passcode has not been set up yet. Complete first-run setup first.", status: 403 };
  }

  const idOk = safeStringCompare(cleanId, claimedAdmin.adminId);
  const passOk = verifySecretHash(cleanPass, claimedAdmin.salt, claimedAdmin.hashHex);
  if (!idOk || !passOk) {
    recordLoginFailure(rateKey);
    return { error: "Invalid Admin ID or passcode.", status: 401 };
  }

  clearLoginFailures(rateKey);
  recordAdminEvent("ADMIN_LOGIN", `Admin signed in (${claimedAdmin.adminId})`);
  const token = signToken({ sub: "admin", role: "admin", adminId: claimedAdmin.adminId });
  return { admin: { role: "admin", adminId: claimedAdmin.adminId }, token };
}

export function requireCitizen(req, res, next) {
  const identity = getSessionIdentity(req);
  if (!identity || identity.role !== "citizen") {
    return res.status(401).json({ error: "Citizen sign-in required." });
  }
  req.identity = identity;
  next();
}

export function requireAdmin(req, res, next) {
  const identity = getSessionIdentity(req);
  if (!identity || identity.role !== "admin") {
    return res.status(403).json({ error: "Admin authentication required." });
  }
  req.identity = identity;
  next();
}

/* ---- Privacy-Safe Admin State & Telemetry ---- */
export function recordAdminEvent(type, detail) {
  adminState.recentEvents.unshift({
    id: crypto.randomUUID().slice(0, 8),
    type: String(type || "EVENT"),
    detail: String(detail || "").slice(0, 140),
    at: new Date().toISOString(),
  });
  if (adminState.recentEvents.length > 20) {
    adminState.recentEvents.pop();
  }
}

export function recordDecodeMetric({ docType, language, isSuspicious }) {
  adminState.stats.totalDecodes += 1;
  if (isSuspicious) adminState.stats.scamAlertsDetected += 1;
  recordAdminEvent(
    isSuspicious ? "SCAM_ALERT" : "DECODE",
    `${docType || "other"} (${language || "mr"})${isSuspicious ? " — suspicious link flagged" : ""}`
  );
}

export function recordGrievanceMetric({ applicationType, language }) {
  adminState.stats.grievancesDrafted += 1;
  recordAdminEvent("LETTER", `${applicationType || "grievance"} drafted (${language || "mr"})`);
}

export function recordAgentMetric({ docType, language }) {
  adminState.stats.agentRuns += 1;
  recordAdminEvent("AUTO_PILOT", `Agent ran for ${docType || "other"} (${language || "mr"})`);
}

export function getPublicAnnouncement() {
  return {
    announcement: adminState.announcement,
    updatedAt: adminState.announcementUpdatedAt,
  };
}

export function setPublicAnnouncement(text) {
  const cleaned = String(text || "").trim().slice(0, 220);
  adminState.announcement = cleaned;
  adminState.announcementUpdatedAt = cleaned ? new Date().toISOString() : null;
  recordAdminEvent("ANNOUNCEMENT", cleaned ? "Updated civic alert banner" : "Cleared civic alert banner");
  return getPublicAnnouncement();
}

export function markRuleVerified(ruleKey, rulesObj) {
  if (!ruleKey || !Object.prototype.hasOwnProperty.call(rulesObj, ruleKey)) {
    return { error: "Unknown rule category.", status: 404 };
  }
  const today = new Date().toISOString().slice(0, 10);
  adminState.ruleVerificationOverrides[ruleKey] = today;
  recordAdminEvent("RULE_VERIFY", `Verified ${ruleKey} rules (${today})`);
  return { ruleKey, last_verified: today };
}

export function deleteCitizenById(id) {
  const user = usersById.get(id);
  if (!user) return { error: "Citizen account not found.", status: 404 };
  usersById.delete(id);
  usersByEmail.delete(user.email);
  recordAdminEvent("USER_REMOVED", `Removed citizen account (${user.ward})`);
  return { deletedId: id };
}

export function getAdminOverview(rulesObj) {
  const citizens = Array.from(usersById.values())
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map(toPublicUser);

  const rulesSummary = Object.entries(rulesObj || {}).map(([key, rule]) => ({
    key,
    labelEn: rule.doc_type_label?.en || key,
    issuer: rule.issuer || "",
    portal: rule.office?.portal || "",
    last_verified: adminState.ruleVerificationOverrides[key] || rule.last_verified || "2026-12-03",
  }));

  return {
    stats: {
      ...adminState.stats,
      registeredCitizens: citizens.length,
    },
    announcement: adminState.announcement,
    announcementUpdatedAt: adminState.announcementUpdatedAt,
    citizens,
    rules: rulesSummary,
    recentEvents: adminState.recentEvents,
  };
}
