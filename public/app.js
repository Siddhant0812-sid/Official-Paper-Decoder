let currentLang = "mr";
let lastDecodedDoc = null;
let recognition = null;
let isListening = false;

// On-device canvas redaction state
let originalImageObj = null;
let isDrawing = false;

// Native Gemini audio recording state
let mediaRecorder = null;
let audioChunks = [];
let recordedAudioBase64 = null;
let recordedAudioMime = null;
let recordTimeoutId = null;

const langButtons = document.querySelectorAll(".lang-btn");
const docInput = document.getElementById("docInput");
const canvasWrap = document.getElementById("canvasWrap");
const redactCanvas = document.getElementById("redactCanvas");
const resetCanvasBtn = document.getElementById("resetCanvasBtn");
const decodeForm = document.getElementById("decodeForm");
const decodeBtn = document.getElementById("decodeBtn");
const sampleTriggers = document.querySelectorAll(".sample-trigger");
const statusBox = document.getElementById("statusBox");
const resultsSection = document.getElementById("resultsSection");

const scamAlertBox = document.getElementById("scamAlertBox");
const scamReason = document.getElementById("scamReason");
const scamLinks = document.getElementById("scamLinks");
const scamWarning = document.getElementById("scamWarning");

const encumbranceBox = document.getElementById("encumbranceBox");
const encumbranceEntries = document.getElementById("encumbranceEntries");
const encumbranceWarning = document.getElementById("encumbranceWarning");

const docTypeBadge = document.getElementById("docTypeBadge");
const confidenceBadge = document.getElementById("confidenceBadge");
const summaryText = document.getElementById("summaryText");
const unclearBox = document.getElementById("unclearBox");
const unclearList = document.getElementById("unclearList");
const keyFieldsList = document.getElementById("keyFieldsList");
const deadlineDate = document.getElementById("deadlineDate");
const deadlineSource = document.getElementById("deadlineSource");
const penaltyDesc = document.getElementById("penaltyDesc");
const penaltySource = document.getElementById("penaltySource");
const nextStepsList = document.getElementById("nextStepsList");
const officeName = document.getElementById("officeName");
const officeLink = document.getElementById("officeLink");
const legalCitation = document.getElementById("legalCitation");
const docsList = document.getElementById("docsList");
const verifyNote = document.getElementById("verifyNote");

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
  property_tax_notice: "PMC Property Tax Notice",
  e_challan: "Traffic e-Challan",
  land_record_7_12: "7/12 Land Extract (Satbara)",
  other: "Other Official Document",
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

langButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    langButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentLang = btn.dataset.lang || "mr";
  });
});

function drawOriginalToCanvas() {
  if (!originalImageObj) return;
  const maxW = 1200;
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
  const radius = Math.max(12, Math.round(redactCanvas.width * 0.022));
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

redactCanvas.addEventListener("mousedown", (e) => {
  isDrawing = true;
  paintRedaction(e);
});
redactCanvas.addEventListener("mousemove", paintRedaction);
window.addEventListener("mouseup", () => {
  isDrawing = false;
});
redactCanvas.addEventListener("touchstart", (e) => {
  isDrawing = true;
  paintRedaction(e);
});
redactCanvas.addEventListener("touchmove", paintRedaction);
window.addEventListener("touchend", () => {
  isDrawing = false;
});

function setStatus(message, isError = false) {
  if (!message) {
    statusBox.classList.add("hidden");
    return;
  }
  statusBox.textContent = message;
  statusBox.classList.toggle("error", isError);
  statusBox.classList.remove("hidden");
}

function formatKeyField(label, value) {
  const dt = document.createElement("dt");
  dt.textContent = label;
  const dd = document.createElement("dd");
  dd.textContent =
    value !== null && value !== undefined && value !== ""
      ? String(value)
      : "Not clear / N/A";
  keyFieldsList.append(dt, dd);
}

function renderResult(data) {
  lastDecodedDoc = data;
  resultsSection.classList.remove("hidden");
  grievanceResult.classList.add("hidden");

  // Scam-Shield Banner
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

  // 7/12 Encumbrance / Boja Alert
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

  docTypeBadge.textContent = DOC_TYPE_LABELS[data.doc_type] || data.doc_type;

  const pct = Math.round((Number(data.confidence) || 0) * 100);
  confidenceBadge.textContent = `Confidence: ${pct}%`;
  confidenceBadge.classList.toggle("low", pct < 75);

  summaryText.textContent = data.summary_simple || "";

  if (Array.isArray(data.unclear_fields) && data.unclear_fields.length > 0) {
    unclearList.textContent = data.unclear_fields.join(", ");
    unclearBox.classList.remove("hidden");
  } else {
    unclearBox.classList.add("hidden");
  }

  keyFieldsList.innerHTML = "";
  const kf = data.key_fields || {};
  formatKeyField("Issuer", kf.issuer);
  formatKeyField("Notice / Ref No.", kf.notice_number);
  formatKeyField("Amount (INR)", kf.amount_inr != null ? `₹${kf.amount_inr}` : null);
  formatKeyField("Due Date", kf.due_date);
  formatKeyField("Property / Vehicle ID", kf.property_or_vehicle_id);

  deadlineDate.textContent = data.deadline?.date || "Not specified (verify at office)";
  deadlineSource.textContent = `Source: ${data.deadline?.source || "rules"}`;

  penaltyDesc.textContent = data.penalty?.description || "Not specified";
  penaltySource.textContent = `Source: ${data.penalty?.source || "rules"}`;

  nextStepsList.innerHTML = "";
  (data.next_steps || []).forEach((step) => {
    const li = document.createElement("li");
    li.textContent = step;
    nextStepsList.appendChild(li);
  });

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
  if (cit.source_act_or_gr) {
    legalCitation.textContent = `Rule Basis: ${cit.source_act_or_gr} • Effective: ${
      cit.effective_date || "N/A"
    } • Verified: ${cit.last_verified || "N/A"}`;
    legalCitation.classList.remove("hidden");
  } else {
    legalCitation.classList.add("hidden");
  }

  docsList.innerHTML = "";
  (data.documents_to_carry || []).forEach((doc) => {
    const li = document.createElement("li");
    li.textContent = doc;
    docsList.appendChild(li);
  });

  verifyNote.textContent = data.verify_note || "Please verify details with the official office.";
  grievanceSuggestion.textContent = data.grievance_suggestion || "";
}

async function runDecode(formData) {
  setStatus("Reading document with Gemini and checking grounded Pune/Maharashtra rules...");
  decodeBtn.disabled = true;
  sampleTriggers.forEach((b) => (b.disabled = true));

  try {
    const res = await fetch("/api/decode", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to decode document.");
    }
    setStatus("");
    renderResult(data);
    resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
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
    setStatus("Please take a photo or select an image first (or click an Instant Judge Demo below).", true);
    return;
  }

  // Export the on-device redacted canvas so raw unmasked pixels are never sent
  const blob = await new Promise((resolve) =>
    redactCanvas.toBlob(resolve, "image/jpeg", 0.9)
  );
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
    const fd = new FormData();
    fd.append("language", currentLang);
    fd.append("textOverride", text);
    await runDecode(fd);
  });
});

presetChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const note = chip.dataset.note || "";
    voiceNote.value = voiceNote.value ? `${voiceNote.value} ${note}` : note;
  });
});

// Native Gemini Audio Recording (resilient in noisy rooms)
recordAudioBtn.addEventListener("click", async () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    clearTimeout(recordTimeoutId);
    mediaRecorder.stop();
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus("Audio recording is not supported in this browser. Use Quick-Tap Reasons or type.", true);
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
    mediaRecorder = new MediaRecorder(stream, { mimeType });

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      recordAudioBtn.classList.remove("listening");
      recordAudioBtn.textContent = "🎙️ Record Audio";

      const blob = new Blob(audioChunks, { type: mimeType });
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = String(reader.result || "");
        recordedAudioBase64 = result.split(",")[1] || null;
        recordedAudioMime = mimeType;
        audioStatus.textContent = "✅ Audio clip recorded (will be sent directly to Gemini).";
        audioStatus.classList.remove("hidden");
      };
      reader.readAsDataURL(blob);
    };

    mediaRecorder.start();
    recordAudioBtn.classList.add("listening");
    recordAudioBtn.textContent = "⏹️ Stop (max 10s)";
    audioStatus.textContent = "🔴 Recording... speak in Marathi, Hindi, or English.";
    audioStatus.classList.remove("hidden");

    recordTimeoutId = setTimeout(() => {
      if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
      }
    }, 10000);
  } catch (err) {
    setStatus(`Microphone permission error: ${err.message}`, true);
  }
});

// Browser SpeechRecognition fallback
micBtn.addEventListener("click", () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    setStatus("Browser speech-to-text is unavailable; use Record Audio or Quick-Tap Reasons.", true);
    return;
  }

  if (isListening && recognition) {
    recognition.stop();
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = currentLang === "hi" ? "hi-IN" : "mr-IN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    isListening = true;
    micBtn.textContent = "⏹️ Stop";
  };

  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || "";
    if (transcript) {
      voiceNote.value = voiceNote.value ? `${voiceNote.value} ${transcript}` : transcript;
    }
  };

  recognition.onerror = (event) => {
    setStatus(`Dictation error: ${event.error}`, true);
  };

  recognition.onend = () => {
    isListening = false;
    micBtn.textContent = "🗣️ Dictate";
  };

  recognition.start();
});

draftGrievanceBtn.addEventListener("click", async () => {
  if (!lastDecodedDoc) return;
  const applicationType =
    document.querySelector('input[name="appType"]:checked')?.value || "grievance";

  draftGrievanceBtn.disabled = true;
  draftGrievanceBtn.textContent = "Drafting...";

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
    if (!res.ok) {
      throw new Error(data.error || "Failed to draft application.");
    }

    grievanceSubject.textContent = `Subject: ${data.subject}`;
    grievanceAddressedTo.textContent = `To: ${data.addressed_to}`;
    grievanceDraftText.textContent = data.draft_text;
    grievanceChannel.textContent = `Where to submit: ${data.submission_channel}`;
    grievanceVerify.textContent = data.verify_note;
    grievanceResult.classList.remove("hidden");
  } catch (err) {
    setStatus(err.message || "Failed to draft application.", true);
  } finally {
    draftGrievanceBtn.disabled = false;
    draftGrievanceBtn.textContent = "Draft Grievance / RTI";
  }
});

copyDraftBtn.addEventListener("click", async () => {
  const text = grievanceDraftText.textContent || "";
  if (!text) return;
  await navigator.clipboard.writeText(text);
  copyDraftBtn.textContent = "Copied!";
  setTimeout(() => {
    copyDraftBtn.textContent = "Copy Draft";
  }, 1500);
});

printDraftBtn.addEventListener("click", () => {
  window.print();
});
