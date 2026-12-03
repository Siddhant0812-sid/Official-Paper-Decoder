let currentLang = "mr";
let lastDecodedDoc = null;
let recognition = null;
let isListening = false;

const langButtons = document.querySelectorAll(".lang-btn");
const docInput = document.getElementById("docInput");
const previewImg = document.getElementById("previewImg");
const decodeForm = document.getElementById("decodeForm");
const decodeBtn = document.getElementById("decodeBtn");
const sampleBtn = document.getElementById("sampleBtn");
const statusBox = document.getElementById("statusBox");
const resultsSection = document.getElementById("resultsSection");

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
const docsList = document.getElementById("docsList");
const verifyNote = document.getElementById("verifyNote");

const grievanceSuggestion = document.getElementById("grievanceSuggestion");
const voiceNote = document.getElementById("voiceNote");
const micBtn = document.getElementById("micBtn");
const draftGrievanceBtn = document.getElementById("draftGrievanceBtn");
const grievanceResult = document.getElementById("grievanceResult");
const grievanceSubject = document.getElementById("grievanceSubject");
const grievanceAddressedTo = document.getElementById("grievanceAddressedTo");
const grievanceDraftText = document.getElementById("grievanceDraftText");
const grievanceChannel = document.getElementById("grievanceChannel");
const grievanceVerify = document.getElementById("grievanceVerify");
const copyDraftBtn = document.getElementById("copyDraftBtn");

const DOC_TYPE_LABELS = {
  property_tax_notice: "PMC Property Tax Notice",
  e_challan: "Traffic e-Challan",
  land_record_7_12: "7/12 Land Extract (Satbara)",
  other: "Other Official Document",
};

const SAMPLE_NOTICE_TEXT = `PUNE MUNICIPAL CORPORATION - PROPERTY TAX DEPARTMENT
DEMAND NOTICE / मिळकत कर देयक (FY 2026-27)
Notice No: PMC/PT/2026/KOT-048192
Property ID: O/12/0456/00123 (Kothrud Ward Office)
Owner: Rajesh Kulkarni (Aadhaar: 4821 9912 7345)
Tax Amount Due: Rs. 8,450/-
Due Date: 2026-12-31
Note: 2% per month penalty applies after due date. Pay at propertytax.punecorporation.org or nearest Ward Office.`;

langButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    langButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentLang = btn.dataset.lang || "mr";
  });
});

docInput.addEventListener("change", () => {
  const file = docInput.files?.[0];
  if (!file) {
    previewImg.classList.add("hidden");
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    previewImg.src = e.target?.result || "";
    previewImg.classList.remove("hidden");
  };
  reader.readAsDataURL(file);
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
  dd.textContent = value !== null && value !== undefined && value !== "" ? String(value) : "Not clear / N/A";
  keyFieldsList.append(dt, dd);
}

function renderResult(data) {
  lastDecodedDoc = data;
  resultsSection.classList.remove("hidden");
  grievanceResult.classList.add("hidden");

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
  sampleBtn.disabled = true;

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
    sampleBtn.disabled = false;
  }
}

decodeForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = docInput.files?.[0];
  if (!file) {
    setStatus("Please take a photo or select an image first (or click 'Try Sample Notice').", true);
    return;
  }
  const fd = new FormData();
  fd.append("document", file);
  fd.append("language", currentLang);
  await runDecode(fd);
});

sampleBtn.addEventListener("click", async () => {
  const fd = new FormData();
  fd.append("language", currentLang);
  fd.append("textOverride", SAMPLE_NOTICE_TEXT);
  await runDecode(fd);
});

micBtn.addEventListener("click", () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    setStatus("Voice input is not supported in this browser. Please type your note.", true);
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
    micBtn.classList.add("listening");
    micBtn.textContent = "⏹️ Stop";
  };

  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || "";
    if (transcript) {
      voiceNote.value = voiceNote.value ? `${voiceNote.value} ${transcript}` : transcript;
    }
  };

  recognition.onerror = (event) => {
    setStatus(`Voice input error: ${event.error}`, true);
  };

  recognition.onend = () => {
    isListening = false;
    micBtn.classList.remove("listening");
    micBtn.textContent = "🎙️ Speak";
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
