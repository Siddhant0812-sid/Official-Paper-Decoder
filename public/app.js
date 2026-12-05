let currentLang = "mr";
let lastDecodedDoc = null;
let lastPreviewDataUrl = null;
let recentScans = [];
let recognition = null;
let isListening = false;

let originalImageObj = null;
let isDrawing = false;

let mediaRecorder = null;
let audioChunks = [];
let recordedAudioBase64 = null;
let recordedAudioMime = null;
let recordTimeoutId = null;

let activeTtsAudio = null;
let isSpeaking = false;
const RECENT_STORAGE_KEY = "docudecode_recent_v1";

let selectedAgentGoal =
  "Run full civic safety verification, deadline and penalty calculation, office helpline lookup, calendar reminder, WhatsApp family summary, and auto-draft a formal letter if helpful.";
let lastAgentArtifacts = null;
let isAgentRunning = false;
let deferredInstallPrompt = null;

const splashScreen = document.getElementById("splashScreen");
const scannerScreen = document.getElementById("scannerScreen");
const resultsSection = document.getElementById("resultsSection");
const getStartedBtn = document.getElementById("getStartedBtn");
const backToScannerBtn = document.getElementById("backToScannerBtn");
const printTopBtn = document.getElementById("printTopBtn");
const navTabs = document.querySelectorAll(".tab-item");
const navResultsBtn = document.getElementById("navResultsBtn");
const navGrievanceBtn = document.getElementById("navGrievanceBtn");

const searchInput = document.getElementById("searchInput");
const bellBtn = document.getElementById("bellBtn");
const recentList = document.getElementById("recentList");
const langButtons = document.querySelectorAll(".lang-btn");
const docInput = document.getElementById("docInput");
const vfStatusLabel = document.getElementById("vfStatusLabel");
const canvasWrap = document.getElementById("canvasWrap");
const redactCanvas = document.getElementById("redactCanvas");
const resetCanvasBtn = document.getElementById("resetCanvasBtn");
const decodeForm = document.getElementById("decodeForm");
const decodeBtn = document.getElementById("decodeBtn");
const sampleTriggers = document.querySelectorAll(".sample-trigger");
const statusBox = document.getElementById("statusBox");

const scamAlertBox = document.getElementById("scamAlertBox");
const scamReason = document.getElementById("scamReason");
const scamLinks = document.getElementById("scamLinks");
const scamWarning = document.getElementById("scamWarning");

const encumbranceBox = document.getElementById("encumbranceBox");
const encumbranceEntries = document.getElementById("encumbranceEntries");
const encumbranceWarning = document.getElementById("encumbranceWarning");

const detailTopTitle = document.getElementById("detailTopTitle");
const detailHeroTitle = document.getElementById("detailHeroTitle");
const confidenceBadge = document.getElementById("confidenceBadge");
const resultThumbImg = document.getElementById("resultThumbImg");
const resultTextThumb = document.getElementById("resultTextThumb");
const thumbDocTitle = document.getElementById("thumbDocTitle");
const thumbDocRef = document.getElementById("thumbDocRef");
const thumbDocIssuer = document.getElementById("thumbDocIssuer");

const heroAmount = document.getElementById("heroAmount");
const docTypeBadge = document.getElementById("docTypeBadge");
const listenBtn = document.getElementById("listenBtn");
const metaType = document.getElementById("metaType");
const metaAuth = document.getElementById("metaAuth");
const metaDeadline = document.getElementById("metaDeadline");

const summaryText = document.getElementById("summaryText");
const unclearBox = document.getElementById("unclearBox");
const unclearList = document.getElementById("unclearList");
const guidanceChecklist = document.getElementById("guidanceChecklist");
const documentsToCarryBox = document.getElementById("documentsToCarryBox");
const documentsToCarryList = document.getElementById("documentsToCarryList");
const officeName = document.getElementById("officeName");
const officeLink = document.getElementById("officeLink");
const legalCitation = document.getElementById("legalCitation");

const agentGoalChips = document.querySelectorAll(".agent-goal-chip");
const agentGoalInput = document.getElementById("agentGoalInput");
const runAgentBtn = document.getElementById("runAgentBtn");
const agentUrgencyPill = document.getElementById("agentUrgencyPill");
const agentStatus = document.getElementById("agentStatus");
const agentStepsList = document.getElementById("agentStepsList");
const agentSummaryBox = document.getElementById("agentSummaryBox");
const agentHelpline = document.getElementById("agentHelpline");
const agentDeliverables = document.getElementById("agentDeliverables");
const downloadIcsBtn = document.getElementById("downloadIcsBtn");
const copyWhatsappBtn = document.getElementById("copyWhatsappBtn");
const openAutoDraftBtn = document.getElementById("openAutoDraftBtn");

const findOfficesBtn = document.getElementById("findOfficesBtn");
const mapsStatus = document.getElementById("mapsStatus");
const mapsSummary = document.getElementById("mapsSummary");
const mapsLinksList = document.getElementById("mapsLinksList");

const offlineBanner = document.getElementById("offlineBanner");
const pwaInstallBtn = document.getElementById("pwaInstallBtn");
const iosInstallModal = document.getElementById("iosInstallModal");
const closeIosModalBtn = document.getElementById("closeIosModalBtn");

const toggleReportBtn = document.getElementById("toggleReportBtn");
const escalationDrawer = document.getElementById("escalationDrawer");
const grievanceSuggestion = document.getElementById("grievanceSuggestion");
const presetChips = document.querySelectorAll(".preset-chip");
const voiceNote = document.getElementById("voiceNote");
const recordAudioBtn = document.getElementById("recordAudioBtn");
const micBtn = document.getElementById("micBtn");
const audioStatus = document.getElementById("audioStatus");
const grievanceStatusBox = document.getElementById("grievanceStatusBox");
const draftGrievanceBtn = document.getElementById("draftGrievanceBtn");
const grievanceResult = document.getElementById("grievanceResult");
const grievanceSubject = document.getElementById("grievanceSubject");
const grievanceAddressedTo = document.getElementById("grievanceAddressedTo");
const grievanceDraftText = document.getElementById("grievanceDraftText");
const grievanceChannel = document.getElementById("grievanceChannel");
const grievanceVerify = document.getElementById("grievanceVerify");
const copyDraftBtn = document.getElementById("copyDraftBtn");
const printDraftBtn = document.getElementById("printDraftBtn");

const DOC_TYPE_LABELS = {
  property_tax_notice: "PMC Property Tax",
  e_challan: "Traffic e-Challan",
  land_record_7_12: "7/12 Satbara",
  electricity_bill_msedcl: "MSEDCL Electricity Bill",
  water_tax_notice: "PMC/PCMC Water Tax",
  other: "Official Notice",
};

const SAMPLES = {
  pmc: `PUNE MUNICIPAL CORPORATION - PROPERTY TAX DEPARTMENT
DEMAND NOTICE / मिळकत कर देयक (FY 2026-27)
Notice No: PMC/PT/2026/KOT-048192
Property ID: O/12/0456/00123 (Kothrud Ward Office)
Owner: Rajesh Kulkarni (Aadhaar: 4821 9912 7345)
Tax Amount Due: Rs. 8,450/-
Due Date: 2026-12-31
Note: 2% per month penalty applies after due date. Pay at propertytax.punecorporation.org or nearest Ward Office.`,

  challan: `MAHARASHTRA TRAFFIC POLICE - E-CHALLAN
Challan No: MH12TR2026009182
Vehicle No: MH12AB1234
Offence: Signal Jumping at FC Road, Pune
Fine Amount: Rs. 1,000/-
Due Date: 2026-12-20
Pay online at https://mahatrafficechallan.gov.in/`,

  satbara: `महाराष्ट्र शासन महसूल विभाग - गाव नमुना ७/१२ (सातबारा उतारा)
जिल्हा: पुणे | तालुका: हवेली | गाव: बाणेर
गट क्र.: 142/2 | क्षेत्र: 0.45 हे.आर.
भोगवटादार वर्ग-१: सुरेश रामचंद्र पाटील
पीक पाहणी: भात 0.45 हे.आर.
इतर हक्क (Itar Adhikar): बँक ऑफ महाराष्ट्र कर्ज बोजा रु. 5,00,000/- (फेरफार क्र. 3812), मनाई हुकूम प्रलंबित नाही.`,

  msedcl: `MAHARASHTRA STATE ELECTRICITY DISTRIBUTION CO. LTD. (MSEDCL / महावितरण)
ELECTRICITY BILL & SECTION 56 NOTICE — PUNE URBAN CIRCLE
Consumer No: 170012345678 | Billing Unit (BU): 4521 (Shivajinagar)
Bill Month: November 2026 | Units Consumed: 285 kWh
Amount Payable: Rs. 3,420/-
Due Date: 2026-12-18
Pay online only at https://wss.mahadiscom.in/wss/wss or Mahavitaran App.`,

  water: `PUNE MUNICIPAL CORPORATION — WATER SUPPLY DEPARTMENT (पाणीपट्टी देयक)
Consumer / Connection No: PMC/WTR/2026/AUN-77214 (Aundh Ward)
Bill Period: Apr 2026 – Sep 2026 | Metered Domestic Connection
Total Water Tax Due: Rs. 2,180/-
Due Date: 2026-12-24
Pay online at https://watertax.punecorporation.org/ before due date to avoid late fee.`,

  scam: `URGENT TRAFFIC E-CHALLAN NOTICE
Vehicle No: MH12XY9988
Challan No: MH12-99210
Your vehicle has an unpaid fine of Rs. 2,000. Pay within 2 hours to avoid license suspension.
Click to pay immediately: https://mahatraffic-echallan-pay.xyz/verify or UPI: trafficfine.pune99@okicici`,
};

function stopTtsPlayback() {
  if (activeTtsAudio) {
    activeTtsAudio.pause();
    activeTtsAudio.currentTime = 0;
    activeTtsAudio = null;
  }
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
  isSpeaking = false;
  if (listenBtn) {
    listenBtn.classList.remove("playing");
    listenBtn.disabled = false;
    listenBtn.textContent = "🔊 Listen";
  }
}

function showScreen(target) {
  if (target !== "results") {
    stopTtsPlayback();
  }
  splashScreen.classList.toggle("hidden", target !== "splash");
  scannerScreen.classList.toggle("hidden", target !== "scanner");
  resultsSection.classList.toggle("hidden", target !== "results");

  navTabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.nav === target);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

if (sessionStorage.getItem("docudecode_onboarded") === "1") {
  showScreen("scanner");
} else {
  showScreen("splash");
}

getStartedBtn.addEventListener("click", () => {
  sessionStorage.setItem("docudecode_onboarded", "1");
  showScreen("scanner");
});

backToScannerBtn.addEventListener("click", () => showScreen("scanner"));
printTopBtn.addEventListener("click", () => {
  document.body.classList.remove("print-letter-only");
  window.print();
});

navTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.nav;
    if (target === "grievance") {
      if (!lastDecodedDoc) return;
      showScreen("results");
      escalationDrawer.classList.remove("hidden");
      escalationDrawer.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (target === "results" && !lastDecodedDoc) return;
    showScreen(target);
  });
});

langButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    langButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentLang = btn.dataset.lang || "mr";
  });
});

searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim().toLowerCase();
  document.querySelectorAll("#categoryStrip .cat-chip").forEach((chip) => {
    chip.classList.toggle("hidden", q && !chip.textContent.toLowerCase().includes(q));
  });
});

if (bellBtn) {
  bellBtn.addEventListener("click", () => {
    setStatus("Privacy active: photos stay in memory only, Aadhaar & PAN are auto-masked, and Scam-Shield checks payment links.");
  });
}

function drawOriginalToCanvas() {
  if (!originalImageObj) return;
  const maxW = 1000;
  const scale = Math.min(1, maxW / originalImageObj.width);
  redactCanvas.width = Math.round(originalImageObj.width * scale);
  redactCanvas.height = Math.round(originalImageObj.height * scale);
  const ctx = redactCanvas.getContext("2d");
  ctx.drawImage(originalImageObj, 0, 0, redactCanvas.width, redactCanvas.height);
}

docInput.addEventListener("change", () => {
  const file = docInput.files?.[0];
  if (!file) {
    canvasWrap.classList.add("hidden");
    originalImageObj = null;
    return;
  }
  vfStatusLabel.textContent = `✓ ${file.name} loaded`;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      originalImageObj = img;
      drawOriginalToCanvas();
      canvasWrap.classList.remove("hidden");
    };
    img.src = e.target?.result || "";
  };
  reader.readAsDataURL(file);
});

resetCanvasBtn.addEventListener("click", drawOriginalToCanvas);

function getCanvasPoint(evt) {
  const rect = redactCanvas.getBoundingClientRect();
  const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
  const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
  return {
    x: ((clientX - rect.left) / rect.width) * redactCanvas.width,
    y: ((clientY - rect.top) / rect.height) * redactCanvas.height,
  };
}

function paintRedaction(evt) {
  if (!isDrawing) return;
  evt.preventDefault();
  const ctx = redactCanvas.getContext("2d");
  const { x, y } = getCanvasPoint(evt);
  const radius = Math.max(12, Math.round(redactCanvas.width * 0.025));
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

redactCanvas.addEventListener("mousedown", (e) => { isDrawing = true; paintRedaction(e); });
redactCanvas.addEventListener("mousemove", paintRedaction);
window.addEventListener("mouseup", () => { isDrawing = false; });
redactCanvas.addEventListener("touchstart", (e) => { isDrawing = true; paintRedaction(e); });
redactCanvas.addEventListener("touchmove", paintRedaction);
window.addEventListener("touchend", () => { isDrawing = false; });

function setStatus(message, isError = false) {
  if (!message) {
    statusBox.classList.add("hidden");
    return;
  }
  statusBox.textContent = message;
  statusBox.classList.toggle("error", isError);
  statusBox.classList.remove("hidden");
}

function setGrievanceStatus(message, isError = false) {
  if (!grievanceStatusBox) return;
  if (!message) {
    grievanceStatusBox.classList.add("hidden");
    return;
  }
  grievanceStatusBox.textContent = message;
  grievanceStatusBox.classList.toggle("error", isError);
  grievanceStatusBox.classList.remove("hidden");
}

function addChecklistRow(icon, iconClass, label, text) {
  const li = document.createElement("li");
  const ico = document.createElement("span");
  ico.className = iconClass;
  ico.textContent = icon;
  const body = document.createElement("span");
  body.innerHTML = `<strong>${label}:</strong> `;
  const val = document.createTextNode(text);
  body.appendChild(val);
  li.append(ico, body);
  guidanceChecklist.appendChild(li);
}

function renderRecentScans() {
  if (!recentScans.length) return;
  recentList.innerHTML = "";
  recentScans.forEach((item) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "recent-mini";
    const label = DOC_TYPE_LABELS[item.doc_type] || item.doc_type;
    const ref = item.key_fields?.notice_number || item.key_fields?.property_or_vehicle_id || "Verified";
    card.innerHTML = `<div class="mini-thumb"><div class="mini-doc"><div class="p-line w-80"></div><div class="p-line w-65"></div><div class="p-line w-90"></div></div></div><div class="mini-title"></div><div class="mini-sub"></div>`;
    card.querySelector(".mini-title").textContent = label;
    card.querySelector(".mini-sub").textContent = `Decoded • ${ref}`;
    card.addEventListener("click", () => {
      lastPreviewDataUrl = null;
      renderResult(item);
      showScreen("results");
    });
    recentList.appendChild(card);
  });
}

function addRecentScan(data) {
  recentScans.unshift(data);
  if (recentScans.length > 5) recentScans.pop();
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentScans));
  } catch {
    // Ignore storage quota errors
  }
  renderRecentScans();
}

try {
  const saved = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || "[]");
  if (Array.isArray(saved) && saved.length > 0) {
    recentScans = saved.slice(0, 5);
    renderRecentScans();
  }
} catch {
  // Ignore malformed localStorage
}

function resetAgentPanel() {
  lastAgentArtifacts = null;
  if (agentUrgencyPill) {
    agentUrgencyPill.className = "urgency-pill hidden";
    agentUrgencyPill.textContent = "";
  }
  if (agentStatus) {
    agentStatus.classList.add("hidden");
    agentStatus.classList.remove("error");
    agentStatus.textContent = "";
  }
  if (agentStepsList) {
    agentStepsList.innerHTML = "";
    agentStepsList.classList.add("hidden");
  }
  if (agentSummaryBox) {
    agentSummaryBox.textContent = "";
    agentSummaryBox.classList.add("hidden");
  }
  if (agentHelpline) {
    agentHelpline.textContent = "";
    agentHelpline.classList.add("hidden");
  }
  if (agentDeliverables) agentDeliverables.classList.add("hidden");
  if (downloadIcsBtn) downloadIcsBtn.classList.add("hidden");
  if (copyWhatsappBtn) copyWhatsappBtn.classList.add("hidden");
  if (openAutoDraftBtn) openAutoDraftBtn.classList.add("hidden");
  if (mapsStatus) {
    mapsStatus.classList.add("hidden");
    mapsStatus.classList.remove("error");
    mapsStatus.textContent = "";
  }
  if (mapsSummary) {
    mapsSummary.textContent = "";
    mapsSummary.classList.add("hidden");
  }
  if (mapsLinksList) {
    mapsLinksList.innerHTML = "";
    mapsLinksList.classList.add("hidden");
  }
}

function renderResult(data) {
  stopTtsPlayback();
  resetAgentPanel();
  lastDecodedDoc = data;
  navResultsBtn.disabled = false;
  if (navGrievanceBtn) navGrievanceBtn.disabled = false;
  escalationDrawer.classList.add("hidden");
  grievanceResult.classList.add("hidden");
  setGrievanceStatus("");
  recordedAudioBase64 = null;
  recordedAudioMime = null;
  voiceNote.value = "";
  audioStatus.classList.add("hidden");

  const label = DOC_TYPE_LABELS[data.doc_type] || data.doc_type;
  detailTopTitle.textContent = `${label} Decoder`;
  detailHeroTitle.textContent = label;
  docTypeBadge.textContent = "✓ Official Guidance";

  if (lastPreviewDataUrl) {
    resultThumbImg.src = lastPreviewDataUrl;
    resultThumbImg.classList.remove("hidden");
    resultTextThumb.classList.add("hidden");
  } else {
    resultThumbImg.classList.add("hidden");
    resultTextThumb.classList.remove("hidden");
    thumbDocTitle.textContent = label;
    thumbDocRef.textContent = data.key_fields?.notice_number || data.key_fields?.property_or_vehicle_id || "";
    thumbDocIssuer.textContent = data.key_fields?.issuer || "";
  }

  if (data.scam_shield?.is_suspicious) {
    scamReason.textContent = data.scam_shield.reason || "Suspicious payment link or UPI detected.";
    scamLinks.textContent = (data.scam_shield.detected_links_or_upi || []).length
      ? `Flagged: ${data.scam_shield.detected_links_or_upi.join(", ")}`
      : "";
    scamWarning.textContent = data.scam_shield.official_warning || "";
    scamAlertBox.classList.remove("hidden");
  } else {
    scamAlertBox.classList.add("hidden");
  }

  if (data.encumbrances?.has_encumbrance) {
    encumbranceEntries.innerHTML = "";
    (data.encumbrances.entries || []).forEach((entry) => {
      const li = document.createElement("li");
      li.textContent = entry;
      encumbranceEntries.appendChild(li);
    });
    encumbranceWarning.textContent = data.encumbrances.red_flag_warning || "";
    encumbranceBox.classList.remove("hidden");
  } else {
    encumbranceBox.classList.add("hidden");
  }

  const pct = Math.round((Number(data.confidence) || 0) * 100);
  confidenceBadge.textContent = `✓ Decoded • ${pct}%`;
  confidenceBadge.classList.toggle("low", pct < 75);

  const kf = data.key_fields || {};
  heroAmount.textContent = kf.amount_inr != null ? `₹${kf.amount_inr}` : "₹0.00";
  metaType.textContent = label;
  metaAuth.textContent = data.scam_shield?.is_suspicious ? "Suspicious" : "Verified";
  metaDeadline.textContent = data.deadline?.date || "Check office";

  summaryText.textContent = data.summary_simple || "";

  if (Array.isArray(data.unclear_fields) && data.unclear_fields.length > 0) {
    unclearList.textContent = data.unclear_fields.join(", ");
    unclearBox.classList.remove("hidden");
  } else {
    unclearBox.classList.add("hidden");
  }

  guidanceChecklist.innerHTML = "";
  addChecklistRow("✓", "ico-ok", "Verified Notice / ID", kf.notice_number || kf.property_or_vehicle_id || "Grounded in official rules");
  if (data.penalty?.description) {
    addChecklistRow("▲", "ico-warn", `Penalty (${data.penalty.source || "rules"})`, data.penalty.description);
  }
  if (data.deadline?.date) {
    addChecklistRow("ⓘ", "ico-info", `Deadline (${data.deadline.source || "rules"})`, data.deadline.date);
  }
  (data.next_steps || []).forEach((step, idx) => {
    addChecklistRow("✦", "ico-doc", `Step ${idx + 1}`, step);
  });

  if (documentsToCarryBox && documentsToCarryList) {
    documentsToCarryList.innerHTML = "";
    const docs = Array.isArray(data.documents_to_carry) ? data.documents_to_carry : [];
    if (docs.length > 0) {
      docs.forEach((docItem) => {
        const li = document.createElement("li");
        li.textContent = docItem;
        documentsToCarryList.appendChild(li);
      });
      documentsToCarryBox.classList.remove("hidden");
    } else {
      documentsToCarryBox.classList.add("hidden");
    }
  }

  officeName.textContent = data.office?.name || "Concerned Municipal / Revenue Office";
  const url = data.office?.source_url || data.office?.portal_or_address || "";
  if (url.startsWith("http")) {
    officeLink.href = url;
    officeLink.textContent = url;
  } else {
    officeLink.removeAttribute("href");
    officeLink.textContent = url || "Check local office";
  }

  const cit = data.legal_citation || {};
  legalCitation.textContent = cit.source_act_or_gr
    ? `${cit.source_act_or_gr} • Verified: ${cit.last_verified || "2026-12-03"}`
    : (data.verify_note || "");

  grievanceSuggestion.textContent = data.grievance_suggestion || "";
}

async function runDecode(formData) {
  setStatus("Decoding document with Gemini and grounded Pune rules...");
  decodeBtn.disabled = true;
  sampleTriggers.forEach((b) => (b.disabled = true));

  try {
    const res = await fetch("/api/decode", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to decode document.");
    setStatus("");
    renderResult(data);
    addRecentScan(data);
    showScreen("results");
  } catch (err) {
    setStatus(err.message || "Something went wrong.", true);
  } finally {
    decodeBtn.disabled = false;
    sampleTriggers.forEach((b) => (b.disabled = false));
  }
}

decodeForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!originalImageObj) {
    setStatus("Please scan or upload an image first.", true);
    return;
  }
  lastPreviewDataUrl = redactCanvas.toDataURL("image/jpeg", 0.7);
  const blob = await new Promise((resolve) => redactCanvas.toBlob(resolve, "image/jpeg", 0.9));
  const fd = new FormData();
  fd.append("document", blob, "redacted-document.jpg");
  fd.append("language", currentLang);
  await runDecode(fd);
});

sampleTriggers.forEach((btn) => {
  btn.addEventListener("click", async () => {
    const key = btn.dataset.sample;
    const text = SAMPLES[key];
    if (!text) return;
    lastPreviewDataUrl = null;
    const fd = new FormData();
    fd.append("language", currentLang);
    fd.append("textOverride", text);
    await runDecode(fd);
  });
});

toggleReportBtn.addEventListener("click", () => {
  escalationDrawer.classList.toggle("hidden");
  if (!escalationDrawer.classList.contains("hidden")) {
    escalationDrawer.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

function buildSpeechScript(doc) {
  const parts = [];
  if (doc.scam_shield?.is_suspicious && doc.scam_shield.official_warning) {
    parts.push(doc.scam_shield.official_warning);
  }
  if (doc.encumbrances?.has_encumbrance && doc.encumbrances.red_flag_warning) {
    parts.push(doc.encumbrances.red_flag_warning);
  }
  if (doc.summary_simple) {
    parts.push(doc.summary_simple);
  }
  if (Array.isArray(doc.next_steps) && doc.next_steps.length > 0) {
    parts.push(doc.next_steps.slice(0, 2).join(" "));
  }
  return parts.join(" ").trim();
}

if (listenBtn) {
  listenBtn.addEventListener("click", async () => {
    if (!lastDecodedDoc) return;
    if (isSpeaking) {
      stopTtsPlayback();
      return;
    }

    const script = buildSpeechScript(lastDecodedDoc);
    if (!script) return;

    listenBtn.disabled = true;
    listenBtn.textContent = "⏳ Loading audio...";

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: script, language: currentLang }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || "TTS failed");
      }

      const audio = new Audio(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
      activeTtsAudio = audio;
      isSpeaking = true;
      listenBtn.disabled = false;
      listenBtn.classList.add("playing");
      listenBtn.textContent = "⏹️ Stop";

      audio.onended = () => stopTtsPlayback();
      audio.onerror = () => stopTtsPlayback();
      await audio.play();
    } catch {
      // Fallback to browser SpeechSynthesis if Gemini TTS is unavailable
      if (window.speechSynthesis) {
        const utter = new SpeechSynthesisUtterance(script);
        utter.lang = currentLang === "hi" ? "hi-IN" : currentLang === "en" ? "en-IN" : "mr-IN";
        isSpeaking = true;
        listenBtn.disabled = false;
        listenBtn.classList.add("playing");
        listenBtn.textContent = "⏹️ Stop";
        utter.onend = () => stopTtsPlayback();
        utter.onerror = () => stopTtsPlayback();
        window.speechSynthesis.speak(utter);
      } else {
        stopTtsPlayback();
      }
    }
  });
}

presetChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const note = chip.dataset.note || "";
    voiceNote.value = voiceNote.value ? `${voiceNote.value} ${note}` : note;
  });
});

recordAudioBtn.addEventListener("click", async () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    clearTimeout(recordTimeoutId);
    mediaRecorder.stop();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    setGrievanceStatus("Audio recording not supported; use Dictate or type.", true);
    return;
  }
  try {
    setGrievanceStatus("");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
    mediaRecorder = new MediaRecorder(stream, { mimeType });
    mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      recordAudioBtn.classList.remove("listening");
      recordAudioBtn.textContent = "🎙️ Record Audio (10s)";
      const blob = new Blob(audioChunks, { type: mimeType });
      const reader = new FileReader();
      reader.onloadend = () => {
        recordedAudioBase64 = String(reader.result || "").split(",")[1] || null;
        recordedAudioMime = mimeType;
        audioStatus.textContent = "✅ Audio recorded for Gemini.";
        audioStatus.classList.remove("hidden");
      };
      reader.readAsDataURL(blob);
    };
    mediaRecorder.start();
    recordAudioBtn.classList.add("listening");
    recordAudioBtn.textContent = "⏹️ Stop";
    audioStatus.textContent = "🔴 Recording (max 10s)...";
    audioStatus.classList.remove("hidden");
    recordTimeoutId = setTimeout(() => {
      if (mediaRecorder?.state === "recording") mediaRecorder.stop();
    }, 10000);
  } catch (err) {
    setGrievanceStatus(`Microphone error: ${err.message}`, true);
  }
});

micBtn.addEventListener("click", () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    setGrievanceStatus("Speech-to-text unavailable; use Record Audio or type.", true);
    return;
  }
  if (isListening && recognition) { recognition.stop(); return; }
  setGrievanceStatus("");
  recognition = new SpeechRecognition();
  recognition.lang = currentLang === "hi" ? "hi-IN" : currentLang === "en" ? "en-IN" : "mr-IN";
  recognition.onstart = () => { isListening = true; micBtn.textContent = "⏹️ Stop"; };
  recognition.onresult = (e) => {
    const t = e.results?.[0]?.[0]?.transcript || "";
    if (t) voiceNote.value = voiceNote.value ? `${voiceNote.value} ${t}` : t;
  };
  recognition.onend = () => { isListening = false; micBtn.textContent = "🗣️ Dictate"; };
  recognition.start();
});

draftGrievanceBtn.addEventListener("click", async () => {
  if (!lastDecodedDoc) return;
  const applicationType = document.querySelector('input[name="appType"]:checked')?.value || "grievance";
  draftGrievanceBtn.disabled = true;
  draftGrievanceBtn.textContent = "Generating...";
  setGrievanceStatus("");
  try {
    const res = await fetch("/api/grievance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decodedDoc: lastDecodedDoc,
        userVoiceNote: voiceNote.value,
        audioBase64: recordedAudioBase64,
        audioMimeType: recordedAudioMime,
        language: currentLang,
        applicationType,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to draft.");
    grievanceSubject.textContent = `Subject: ${data.subject}`;
    grievanceAddressedTo.textContent = `To: ${data.addressed_to}`;
    grievanceDraftText.textContent = data.draft_text;
    grievanceChannel.textContent = `Submit via: ${data.submission_channel}`;
    grievanceVerify.textContent = data.verify_note;
    grievanceResult.classList.remove("hidden");
  } catch (err) {
    setGrievanceStatus(err.message || "Failed to draft.", true);
  } finally {
    draftGrievanceBtn.disabled = false;
    draftGrievanceBtn.textContent = "Generate Formal Letter →";
  }
});

copyDraftBtn.addEventListener("click", async () => {
  const text = grievanceDraftText.textContent || "";
  if (!text) return;
  await navigator.clipboard.writeText(text);
  copyDraftBtn.textContent = "Copied!";
  setTimeout(() => { copyDraftBtn.textContent = "Copy"; }, 1500);
});

printDraftBtn.addEventListener("click", () => {
  document.body.classList.add("print-letter-only");
  window.print();
  setTimeout(() => document.body.classList.remove("print-letter-only"), 300);
});

/* ---- Autonomous Civic Agentic AI Automation ---- */
const TOOL_DISPLAY_LABELS = {
  verify_official_links_and_scam_risk: "Verify Official Links & Scam Shield",
  calculate_penalty_and_urgency: "Calculate Deadline & Penalty Risk",
  lookup_office_and_checklist: "Ground Office & Citizen Helpline",
  generate_calendar_reminder_ics: "Build Calendar Reminder (.ics)",
  prepare_whatsapp_family_summary: "Prepare WhatsApp Family Alert",
  auto_draft_escalation_letter: "Auto-Draft Formal Letter",
};

function formatToolOutcome(tool, result) {
  if (!result || result.error) return result?.error || "Completed";
  if (tool === "verify_official_links_and_scam_risk") {
    return result.trust_verdict === "SCAM_SUSPECTED"
      ? "SCAM DETECTED — Cybercrime Helpline 1930 flagged"
      : `Verified safe • ${result.official_portal || "Official portal"}`;
  }
  if (tool === "calculate_penalty_and_urgency") {
    const days = result.days_remaining != null ? `${result.days_remaining}d left` : "Check date";
    const pen = result.estimated_monthly_penalty_inr ? ` • ~₹${result.estimated_monthly_penalty_inr}/mo late fee` : "";
    return `Urgency: ${result.urgency} (${days}${pen})`;
  }
  if (tool === "lookup_office_and_checklist") {
    return result.helpline || result.office_name || "Office details grounded";
  }
  if (tool === "generate_calendar_reminder_ics") {
    return `Reminder ready for ${result.scheduled_date || "upcoming date"}`;
  }
  if (tool === "prepare_whatsapp_family_summary") {
    return "PII-masked family message ready to copy";
  }
  if (tool === "auto_draft_escalation_letter") {
    return result.subject ? `Drafted: ${result.subject}` : "Formal application ready";
  }
  return "Completed";
}

function setAgentStatusMsg(message, isError = false) {
  if (!agentStatus) return;
  if (!message) {
    agentStatus.classList.add("hidden");
    return;
  }
  agentStatus.textContent = message;
  agentStatus.classList.toggle("error", isError);
  agentStatus.classList.remove("hidden");
}

function upsertAgentStep(tool, status, detailText) {
  if (!agentStepsList) return;
  agentStepsList.classList.remove("hidden");
  let li = agentStepsList.querySelector(`li[data-tool="${tool}"]`);
  if (!li) {
    li = document.createElement("li");
    li.dataset.tool = tool;
    li.innerHTML = `<span class="step-dot"></span><div class="step-meta"><span class="step-name"></span><span class="step-detail"></span></div>`;
    agentStepsList.appendChild(li);
  }
  const dot = li.querySelector(".step-dot");
  dot.className = `step-dot ${status}`;
  dot.textContent = status === "done" ? "✓" : status === "error" ? "✕" : "◌";
  li.querySelector(".step-name").textContent = TOOL_DISPLAY_LABELS[tool] || tool;
  li.querySelector(".step-detail").textContent = detailText;
}

function populateGrievanceDraft(draft) {
  if (!draft) return;
  grievanceSubject.textContent = `Subject: ${draft.subject || ""}`;
  grievanceAddressedTo.textContent = `To: ${draft.addressed_to || ""}`;
  grievanceDraftText.textContent = draft.draft_text || "";
  grievanceChannel.textContent = `Submit via: ${draft.submission_channel || ""}`;
  grievanceVerify.textContent = draft.verify_note || "";
  grievanceResult.classList.remove("hidden");
}

function applyAgentPayload(payload) {
  const artifacts = payload?.artifacts || {};
  lastAgentArtifacts = artifacts;

  if (artifacts.urgency?.urgency && agentUrgencyPill) {
    const u = String(artifacts.urgency.urgency).toLowerCase();
    agentUrgencyPill.className = `urgency-pill ${u}`;
    agentUrgencyPill.textContent = `${artifacts.urgency.urgency} PRIORITY`;
  }

  if (payload?.summary && agentSummaryBox) {
    agentSummaryBox.textContent = payload.summary;
    agentSummaryBox.classList.remove("hidden");
  }

  if (artifacts.office_pack?.helpline && agentHelpline) {
    agentHelpline.textContent = `☎️ ${artifacts.office_pack.helpline}`;
    agentHelpline.classList.remove("hidden");
  }

  let hasAnyDeliverable = false;
  if (artifacts.calendar?.ics_content && downloadIcsBtn) {
    downloadIcsBtn.classList.remove("hidden");
    hasAnyDeliverable = true;
  }
  if (artifacts.whatsapp_message && copyWhatsappBtn) {
    copyWhatsappBtn.classList.remove("hidden");
    hasAnyDeliverable = true;
  }
  if (artifacts.drafted_letter?.draft_text && openAutoDraftBtn) {
    populateGrievanceDraft(artifacts.drafted_letter);
    openAutoDraftBtn.classList.remove("hidden");
    hasAnyDeliverable = true;
  }
  if (hasAnyDeliverable && agentDeliverables) {
    agentDeliverables.classList.remove("hidden");
  }
}

agentGoalChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    agentGoalChips.forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    selectedAgentGoal = chip.dataset.goal || selectedAgentGoal;
  });
});

if (runAgentBtn) {
  runAgentBtn.addEventListener("click", async () => {
    if (!lastDecodedDoc || isAgentRunning) return;
    isAgentRunning = true;
    resetAgentPanel();
    runAgentBtn.disabled = true;
    runAgentBtn.textContent = "⏳ Auto-Pilot Running...";
    setAgentStatusMsg("AI Agent is autonomously verifying and executing civic tools...");

    try {
      const customGoal = agentGoalInput?.value?.trim();
      const res = await fetch("/api/agent/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decodedDoc: lastDecodedDoc,
          goal: customGoal || selectedAgentGoal,
          language: currentLang,
          stream: true,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Agent automation failed.");
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      if (reader) {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() || "";

          for (const frame of frames) {
            const line = frame.split("\n").find((l) => l.startsWith("data:"));
            if (!line) continue;
            const raw = line.slice(5).trim();
            if (!raw) continue;
            const evt = JSON.parse(raw);

            if (evt.type === "status") {
              setAgentStatusMsg(evt.message);
            } else if (evt.type === "tool_start") {
              upsertAgentStep(evt.tool, "running", "Executing tool...");
            } else if (evt.type === "tool_result") {
              upsertAgentStep(evt.tool, evt.status || "done", formatToolOutcome(evt.tool, evt.result));
            } else if (evt.type === "complete") {
              setAgentStatusMsg("");
              applyAgentPayload(evt.payload);
            } else if (evt.type === "error") {
              throw new Error(evt.error || "Agent run failed.");
            }
          }
        }
      }
    } catch (err) {
      setAgentStatusMsg(err.message || "Agent automation failed.", true);
    } finally {
      isAgentRunning = false;
      runAgentBtn.disabled = false;
      runAgentBtn.textContent = "⚡ Re-Run Auto-Pilot Agent";
    }
  });
}

if (downloadIcsBtn) {
  downloadIcsBtn.addEventListener("click", () => {
    const cal = lastAgentArtifacts?.calendar;
    if (!cal?.ics_content) return;
    const blob = new Blob([cal.ics_content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = cal.filename || "civic-reminder.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });
}

if (copyWhatsappBtn) {
  copyWhatsappBtn.addEventListener("click", async () => {
    const msg = lastAgentArtifacts?.whatsapp_message;
    if (!msg) return;
    await navigator.clipboard.writeText(msg);
    copyWhatsappBtn.textContent = "✓ Copied!";
    setTimeout(() => { copyWhatsappBtn.textContent = "💬 Copy WhatsApp Alert"; }, 1800);
  });
}

if (openAutoDraftBtn) {
  openAutoDraftBtn.addEventListener("click", () => {
    escalationDrawer.classList.remove("hidden");
    grievanceResult.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

/* ---- Live Google Maps Nearest Office Finder ---- */
function setMapsStatusMsg(message, isError = false) {
  if (!mapsStatus) return;
  if (!message) {
    mapsStatus.classList.add("hidden");
    return;
  }
  mapsStatus.textContent = message;
  mapsStatus.classList.toggle("error", isError);
  mapsStatus.classList.remove("hidden");
}

function getBrowserCoords() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({ latitude: 18.5204, longitude: 73.8567 });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => resolve({ latitude: 18.5204, longitude: 73.8567 }),
      { timeout: 4500, maximumAge: 60000 }
    );
  });
}

if (findOfficesBtn) {
  findOfficesBtn.addEventListener("click", async () => {
    if (!lastDecodedDoc) return;
    findOfficesBtn.disabled = true;
    findOfficesBtn.textContent = "Locating...";
    setMapsStatusMsg("Finding nearest Pune / Maharashtra official offices via Google Maps...");

    try {
      const coords = await getBrowserCoords();
      const wardOrArea =
        lastDecodedDoc?.office?.name ||
        lastDecodedDoc?.key_fields?.issuer ||
        "";

      const res = await fetch("/api/nearby-offices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docType: lastDecodedDoc.doc_type,
          wardOrArea,
          latitude: coords.latitude,
          longitude: coords.longitude,
          language: currentLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.fallbackMapsUrl && mapsLinksList) {
          mapsLinksList.innerHTML = "";
          const a = document.createElement("a");
          a.className = "map-place-link";
          a.href = data.fallbackMapsUrl;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.innerHTML = `<span>📍 Open Nearest Office in Google Maps</span><span class="map-place-arrow">Open →</span>`;
          mapsLinksList.appendChild(a);
          mapsLinksList.classList.remove("hidden");
        }
        throw new Error(data.error || "Could not look up nearby offices.");
      }

      setMapsStatusMsg("");
      if (data.summary && mapsSummary) {
        mapsSummary.textContent = data.summary;
        mapsSummary.classList.remove("hidden");
      }

      if (mapsLinksList) {
        mapsLinksList.innerHTML = "";
        const places = Array.isArray(data.places) ? data.places : [];
        if (places.length > 0) {
          places.forEach((place) => {
            const a = document.createElement("a");
            a.className = "map-place-link";
            a.href = place.uri;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            const nameSpan = document.createElement("span");
            nameSpan.textContent = `📍 ${place.title}`;
            const dirSpan = document.createElement("span");
            dirSpan.className = "map-place-arrow";
            dirSpan.textContent = "Directions →";
            a.append(nameSpan, dirSpan);
            mapsLinksList.appendChild(a);
          });
          mapsLinksList.classList.remove("hidden");
        }
      }
    } catch (err) {
      setMapsStatusMsg(err.message || "Maps lookup failed.", true);
    } finally {
      findOfficesBtn.disabled = false;
      findOfficesBtn.textContent = "Find Nearby";
    }
  });
}

/* ---- PWA Service Worker, In-App Install Prompt & Offline Indicator ---- */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

function updateOnlineIndicator() {
  if (!offlineBanner) return;
  offlineBanner.classList.toggle("hidden", navigator.onLine !== false);
}
window.addEventListener("online", updateOnlineIndicator);
window.addEventListener("offline", updateOnlineIndicator);
updateOnlineIndicator();

(function setupPwaInstall() {
  if (!pwaInstallBtn) return;
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  if (isStandalone) return;

  const isIOS = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
  if (isIOS) {
    pwaInstallBtn.classList.remove("hidden");
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    pwaInstallBtn.classList.remove("hidden");
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    pwaInstallBtn.classList.add("hidden");
  });

  pwaInstallBtn.addEventListener("click", async () => {
    if (deferredInstallPrompt) {
      await deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === "accepted") {
        deferredInstallPrompt = null;
        pwaInstallBtn.classList.add("hidden");
      }
      return;
    }
    if (isIOS && iosInstallModal) {
      iosInstallModal.classList.remove("hidden");
    }
  });

  if (closeIosModalBtn && iosInstallModal) {
    closeIosModalBtn.addEventListener("click", () => {
      iosInstallModal.classList.add("hidden");
    });
  }
})();
