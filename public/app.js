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
const metaType = document.getElementById("metaType");
const metaAuth = document.getElementById("metaAuth");
const metaDeadline = document.getElementById("metaDeadline");

const summaryText = document.getElementById("summaryText");
const unclearBox = document.getElementById("unclearBox");
const unclearList = document.getElementById("unclearList");
const guidanceChecklist = document.getElementById("guidanceChecklist");
const officeName = document.getElementById("officeName");
const officeLink = document.getElementById("officeLink");
const legalCitation = document.getElementById("legalCitation");

const toggleReportBtn = document.getElementById("toggleReportBtn");
const escalationDrawer = document.getElementById("escalationDrawer");
const grievanceSuggestion = document.getElementById("grievanceSuggestion");
const presetChips = document.querySelectorAll(".preset-chip");
const voiceNote = document.getElementById("voiceNote");
const recordAudioBtn = document.getElementById("recordAudioBtn");
const micBtn = document.getElementById("micBtn");
const audioStatus = document.getElementById("audioStatus");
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

  scam: `URGENT TRAFFIC E-CHALLAN NOTICE
Vehicle No: MH12XY9988
Challan No: MH12-99210
Your vehicle has an unpaid fine of Rs. 2,000. Pay within 2 hours to avoid license suspension.
Click to pay immediately: https://mahatraffic-echallan-pay.xyz/verify or UPI: trafficfine.pune99@okicici`,
};

function showScreen(target) {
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
printTopBtn.addEventListener("click", () => window.print());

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

function addRecentScan(data) {
  recentScans.unshift(data);
  if (recentScans.length > 4) recentScans.pop();

  recentList.innerHTML = "";
  recentScans.forEach((item) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "recent-mini";
    const label = DOC_TYPE_LABELS[item.doc_type] || item.doc_type;
    const ref = item.key_fields?.notice_number || item.key_fields?.property_or_vehicle_id || "Verified";
    card.innerHTML = `<div class="mini-thumb"><div class="mini-doc"><div class="p-line w-80"></div><div class="p-line w-65"></div><div class="p-line w-90"></div></div></div><div class="mini-title">${label}</div><div class="mini-sub">Decoded • ${ref}</div>`;
    card.addEventListener("click", () => {
      renderResult(item);
      showScreen("results");
    });
    recentList.appendChild(card);
  });
}

function renderResult(data) {
  lastDecodedDoc = data;
  navResultsBtn.disabled = false;
  if (navGrievanceBtn) navGrievanceBtn.disabled = false;
  escalationDrawer.classList.add("hidden");
  grievanceResult.classList.add("hidden");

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
  if ((data.next_steps || []).length) {
    addChecklistRow("✦", "ico-doc", "Guidance", data.next_steps[0]);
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
    setStatus("Audio recording not supported; use Dictate or type.", true);
    return;
  }
  try {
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
    setStatus(`Microphone error: ${err.message}`, true);
  }
});

micBtn.addEventListener("click", () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    setStatus("Speech-to-text unavailable; use Record Audio or type.", true);
    return;
  }
  if (isListening && recognition) { recognition.stop(); return; }
  recognition = new SpeechRecognition();
  recognition.lang = currentLang === "hi" ? "hi-IN" : "mr-IN";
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
    setStatus(err.message || "Failed to draft.", true);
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

printDraftBtn.addEventListener("click", () => window.print());
