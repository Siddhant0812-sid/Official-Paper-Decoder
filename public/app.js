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
let isDecoding = false;
const RECENT_STORAGE_KEY = "docudecode_recent_v1";
const PROFILE_STORAGE_KEY = "docudecode_profile_v1";

const DEFAULT_PROFILE = {
  name: "Rajesh Kulkarni",
  ward: "Kothrud Ward",
  language: "mr",
};

const LANG_LABELS = {
  mr: "मराठी (MR)",
  hi: "हिंदी (HI)",
  en: "English (EN)",
};

const SAMPLE_SEARCH_KEYWORDS = {
  satbara: "7/12 satbara land extract boja lien baner talathi mahabhulekh सातबारा जमिनी बोजा खतौनी",
  pmc: "property tax pmc kothrud milkat kar sampatti kar मालमत्ता कर मिळकत संपत्ति कर",
  challan: "vehicle traffic e-challan echallan rto fine signal pune वाहतूक वाहन ई-चलन चालान",
  water: "water bill tax panipatti pmc aundh पाणीपट्टी पाणी बिल पानी बिल",
  msedcl: "electricity bill power msedcl mahavitaran bijli light section 56 महावितरण वीज बिल बिजली",
  scam: "scam check fake fraud phishing upi echallan alert फसवणूक बनावट धोखाधड़ी फर्जी",
};

function safeHttpUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

async function copyTextSafely(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when Clipboard API is restricted in iframes or non-secure contexts
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

const UI_TEXT = {
  en: {
    eyebrow: "OFFICIAL DOCUMENT ASSISTANT",
    splashTitle: "Decode\nDocuments\nInstantly",
    splashSub: "Scan official papers, decode complex legal & administrative terms, and receive instant step-by-step guidance.",
    getStarted: "Get Started →",
    loginBtn: "Login",
    registerBtn: "Register",
    logoutBtn: "Sign Out",
    adminShort: "🔐 Admin",
    adminPortalLink: "🔐 Admin Portal Login",
    openAdmin: "Admin Console",
    greetingPrefix: "Namaskar",
    privateSuffix: "Private",
    searchPlaceholder: "Search decoded archives or document types...",
    chipPmc: "Property Tax",
    chipChallan: "e-Challan",
    chipSatbara: "7/12 Satbara",
    chipMsedcl: "MSEDCL Bill",
    chipWater: "Water Tax",
    chipScam: "Scam Check",
    scanAndDecode: "Scan & Decode",
    preloadedForms: "Preloaded Forms",
    recentScans: "Recent Scans",
    seeAll: "See all",
    showLess: "Show less",
    vfDetected: "Official Notice detected",
    scrubHint: "Scrub Aadhaar/mobile before upload",
    resetBtn: "Reset",
    decodeDocBtn: "Decode Document →",
    metaDocType: "Document Type",
    metaAuth: "Authenticity",
    metaDueDate: "Due Date",
    guidanceTitle: "User Guidance & Action Steps",
    guidanceSub: "Decoded Instructions & Required Actions",
    listenBtn: "🔊 Listen",
    viewReport: "View Filing Guidance Report",
    hideReport: "Hide Filing Guidance Report",
    profileTitle: "Citizen Profile",
    accountAccessTitle: "Account & Portal Access",
    statDecodedDocs: "Decoded Docs",
    statLanguage: "Language",
    statPrivacy: "Privacy",
    inMemoryVal: "In-Memory",
    citizenPrefsTitle: "Citizen Preferences",
    savedLocally: "Saved locally on device",
    savedAccount: "Synced to account",
    fullNameLabel: "Full Name",
    wardLabel: "Pune Ward / Area",
    defaultLangLabel: "Default Language (UI & Decoding)",
    savePrefsBtn: "Save Profile Preferences",
    quickActionsTitle: "Quick Actions & Tools",
    viewLatestNotice: "📄 View Latest Decoded Notice",
    openGrievanceDrafter: "✍️ Open Grievance / RTI Drafter",
    installAppAction: "📲 Install App on Home Screen",
    replayWelcome: "✨ Replay Welcome Screen",
    clearHistory: "🗑️ Clear Saved Scan History",
    privacyGuarantee: "Privacy Guarantee: Uploaded notice photos are processed in server RAM only and never written to disk. Aadhaar, PAN, and mobile numbers are auto-masked before AI decoding.",
    authTitle: "Account Access",
    citizenLoginHeading: "Citizen Sign In",
    citizenRegisterHeading: "Register Citizen Account",
    adminLoginHeading: "🛡️ Admin Portal Login",
    emailLabel: "Email Address",
    passwordLabel: "Password",
    confirmPasswordLabel: "Confirm Password",
    signInCta: "Sign In →",
    createAccountCta: "Create Account →",
    noAccountPrompt: "New citizen? Create an account",
    haveAccountPrompt: "Already registered? Sign in",
    langSwitched: "Language switched to English (EN).",
    resultsTopTitle: "Official Notice Decoder",
    scamAlertHeading: "🚨 SCAM ALERT — Fake Payment Link / UPI",
    encumbranceHeading: "⚠️ 7/12 Encumbrance / Boja Detected",
    agentTitle: "⚡ AI Civic Auto-Pilot",
    agentSub: "Autonomously verify links, calculate penalties, create calendar alerts & draft letters",
    agentGoalFull: "Full Auto-Pack",
    agentGoalSafety: "Safety & Calendar",
    agentGoalDraft: "Auto-Draft Letter",
    agentGoalPlaceholder: "Optional custom goal (e.g. 'Check 5% rebate & draft RTI')...",
    runAgentBtn: "⚡ Run Auto-Pilot Agent",
    reRunAgentBtn: "⚡ Re-Run Auto-Pilot Agent",
    agentRunningBtn: "⏳ Auto-Pilot Running...",
    agentStartingStatus: "AI Agent is autonomously verifying and executing civic tools...",
    saveCalendarBtn: "📅 Save Calendar (.ics)",
    copyWhatsappBtn: "💬 Copy WhatsApp Alert",
    copiedBtn: "✓ Copied!",
    viewAutoDraftBtn: "📄 View Auto-Drafted Letter",
    mapsTitle: "📍 Nearest Official Office",
    mapsSub: "Find live directions via Google Maps",
    findNearbyBtn: "Find Nearby",
    locatingBtn: "Locating...",
    mapsFindingStatus: "Finding nearest Pune / Maharashtra official offices via Google Maps...",
    directionsLabel: "Directions →",
    openMapsFallback: "📍 Open Nearest Office in Google Maps",
    unclearFieldsLabel: "⚠ Unclear Fields:",
    docsToCarryLabel: "Documents to Carry:",
    officeLabel: "Office:",
    officialPortalLabel: "Official Portal:",
    draftGrievanceTitle: "Draft Grievance / RTI",
    radioGrievance: "Grievance",
    radioRti: "RTI",
    presetPaid: "Already Paid",
    presetWrongId: "Wrong ID",
    presetExtension: "15-Day Extension",
    voiceNotePlaceholder: "Speak or type your reason in Marathi, Hindi, or English...",
    recordAudioBtn: "🎙️ Record Audio (10s)",
    dictateBtn: "🗣️ Dictate",
    stopBtn: "⏹️ Stop",
    loadingAudioBtn: "⏳ Loading audio...",
    generateLetterBtn: "Generate Formal Letter →",
    generatingBtn: "Generating...",
    copyBtn: "Copy",
    printPdfBtn: "Print PDF",
    decodedPrefix: "✓ Decoded",
    officialGuidanceBadge: "✓ Official Guidance",
    samplePreviewBadge: "✓ Sample Preview",
    sampleSuffix: "(Sample)",
    decoderSuffix: "Decoder",
    statusVerified: "Verified",
    statusSuspicious: "Suspicious",
    checkOfficeFallback: "Check office",
    verifiedNoticeLabel: "Verified Notice / ID",
    groundedFallback: "Grounded in official rules",
    penaltyLabel: "Penalty",
    deadlineLabel: "Deadline",
    stepLabel: "Step",
    sourceDocument: "document",
    sourceNotice: "notice",
    sourceRules: "rules",
    verifiedDatePrefix: "Verified",
    flaggedPrefix: "Flagged",
    subjectPrefix: "Subject",
    toPrefix: "To",
    submitViaPrefix: "Submit via",
    defaultOfficeName: "Concerned Municipal / Revenue Office",
    checkLocalOffice: "Check local office",
    decodingStatus: "Decoding document with Gemini and grounded Pune rules...",
    translatingResultStatus: "Updating decoded notice into English...",
    prioritySuffix: "PRIORITY",
    executingToolStatus: "Executing tool...",
    completedStatus: "Completed",
  },
  mr: {
    eyebrow: "अधिकृत दस्तऐवज सहाय्यक",
    splashTitle: "शासकीय कागदपत्रे\nझटपट\nसमजून घ्या",
    splashSub: "अधिकृत नोटिसा स्कॅन करा, कठीण कायदेशीर शब्द सोप्या मराठीत वाचा आणि पुढची अचूक कार्यवाही जाणून घ्या.",
    getStarted: "सुरू करा →",
    loginBtn: "लॉगिन",
    registerBtn: "नोंदणी करा",
    logoutBtn: "लॉगआउट",
    adminShort: "🔐 अ‍ॅडमिन",
    adminPortalLink: "🔐 अ‍ॅडमिन पोर्टल लॉगिन",
    openAdmin: "अ‍ॅडमिन कन्सोल",
    greetingPrefix: "नमस्कार",
    privateSuffix: "खाजगी",
    searchPlaceholder: "नोटीस प्रकार किंवा जतन केलेले स्कॅन शोधा...",
    chipPmc: "मालमत्ता कर",
    chipChallan: "ई-चलन",
    chipSatbara: "७/१२ सातबारा",
    chipMsedcl: "महावितरण बिल",
    chipWater: "पाणीपट्टी",
    chipScam: "फसवणूक तपासणी",
    scanAndDecode: "स्कॅन आणि डिकोड",
    preloadedForms: "पूर्वलोड केलेले नमुने",
    recentScans: "अलीकडील स्कॅन",
    seeAll: "सर्व पहा",
    showLess: "कमी दाखवा",
    vfDetected: "अधिकृत नोटीस ओळखली",
    scrubHint: "अपलोडपूर्वी आधार/मोबाईल क्रमांक झाका",
    resetBtn: "रीसेट",
    decodeDocBtn: "कागदपत्र डिकोड करा →",
    metaDocType: "दस्तऐवज प्रकार",
    metaAuth: "विश्वासार्हता",
    metaDueDate: "अंतिम तारीख",
    guidanceTitle: "नागरिक मार्गदर्शन व पुढील पायऱ्या",
    guidanceSub: "सोप्या भाषेतील सूचना व आवश्यक कार्यवाही",
    listenBtn: "🔊 ऐका",
    viewReport: "तक्रार / माहिती अधिकार अहवाल पहा",
    hideReport: "अहवाल लपवा",
    profileTitle: "नागरिक प्रोफाइल",
    accountAccessTitle: "खाते आणि पोर्टल प्रवेश",
    statDecodedDocs: "डिकोड कागदपत्रे",
    statLanguage: "भाषा",
    statPrivacy: "गोपनीयता",
    inMemoryVal: "केवळ मेमरीत",
    citizenPrefsTitle: "नागरिक प्राधान्ये",
    savedLocally: "डिव्हाइसवर जतन",
    savedAccount: "खात्यात जतन",
    fullNameLabel: "पूर्ण नाव",
    wardLabel: "पुणे प्रभाग / परिसर",
    defaultLangLabel: "मूळ भाषा (अ‍ॅप व स्पष्टीकरण)",
    savePrefsBtn: "प्रोफाइल प्राधान्ये जतन करा",
    quickActionsTitle: "त्वरित साधने",
    viewLatestNotice: "📄 नवीनतम डिकोड नोटीस पहा",
    openGrievanceDrafter: "✍️ तक्रार / RTI अर्ज तयार करा",
    installAppAction: "📲 होम स्क्रीनवर अ‍ॅप इन्स्टॉल करा",
    replayWelcome: "✨ स्वागत स्क्रीन पुन्हा पहा",
    clearHistory: "🗑️ जतन स्कॅन इतिहास पुसा",
    privacyGuarantee: "गोपनीयता हमी: अपलोड केलेले फोटो केवळ सर्व्हर RAM मध्ये प्रक्रिया होतात आणि डिस्कवर जतन होत नाहीत. आधार, पॅन आणि मोबाईल क्रमांक आपोआप लपवले जातात.",
    authTitle: "खाते प्रवेश",
    citizenLoginHeading: "नागरिक लॉगिन",
    citizenRegisterHeading: "नवीन नागरिक नोंदणी",
    adminLoginHeading: "🛡️ अ‍ॅडमिन पोर्टल लॉगिन",
    emailLabel: "ईमेल किंवा खाते आयडी",
    passwordLabel: "पासवर्ड",
    confirmPasswordLabel: "पासवर्ड पुन्हा टाका",
    signInCta: "लॉगिन करा →",
    createAccountCta: "खाते तयार करा →",
    noAccountPrompt: "नवीन नागरिक आहात? खाते तयार करा",
    haveAccountPrompt: "आधीच खाते आहे? लॉगिन करा",
    langSwitched: "भाषा मराठी (MR) वर बदलली आहे.",
    resultsTopTitle: "अधिकृत नोटीस स्पष्टीकरण",
    scamAlertHeading: "🚨 फसवणूक इशारा — बनावट पेमेंट लिंक / UPI",
    encumbranceHeading: "⚠️ ७/१२ वर कर्ज / बोजा आढळला",
    agentTitle: "⚡ AI नागरिक ऑटो-पायलट",
    agentSub: "लिंक तपासणी, दंड गणना, कॅलेंडर रिमाइंडर व तक्रार अर्ज आपोआप तयार करा",
    agentGoalFull: "संपूर्ण ऑटो-पॅक",
    agentGoalSafety: "सुरक्षा व कॅलेंडर",
    agentGoalDraft: "अर्ज आपोआप लिहा",
    agentGoalPlaceholder: "ऐच्छिक सूचना (उदा. '५% सूट तपासा व RTI तयार करा')...",
    runAgentBtn: "⚡ ऑटो-पायलट एजंट चालवा",
    reRunAgentBtn: "⚡ ऑटो-पायलट पुन्हा चालवा",
    agentRunningBtn: "⏳ ऑटो-पायलट सुरू आहे...",
    agentStartingStatus: "AI एजंट लिंक तपासणी व नागरिक साधने आपोआप चालवत आहे...",
    saveCalendarBtn: "📅 कॅलेंडर रिमाइंडर (.ics)",
    copyWhatsappBtn: "💬 व्हॉट्सअ‍ॅप संदेश कॉपी करा",
    copiedBtn: "✓ कॉपी झाले!",
    viewAutoDraftBtn: "📄 तयार झालेला अर्ज पहा",
    mapsTitle: "📍 जवळचे अधिकृत कार्यालय",
    mapsSub: "Google Maps वर थेट मार्ग शोधा",
    findNearbyBtn: "जवळचे शोधा",
    locatingBtn: "शोधत आहे...",
    mapsFindingStatus: "Google Maps वर जवळचे पुणे / महाराष्ट्र कार्यालय शोधत आहे...",
    directionsLabel: "मार्ग पहा →",
    openMapsFallback: "📍 Google Maps मध्ये जवळचे कार्यालय उघडा",
    unclearFieldsLabel: "⚠ अस्पष्ट माहिती:",
    docsToCarryLabel: "सोबत न्यावयाची कागदपत्रे:",
    officeLabel: "कार्यालय:",
    officialPortalLabel: "अधिकृत पोर्टल:",
    draftGrievanceTitle: "तक्रार / माहिती अधिकार (RTI) अर्ज",
    radioGrievance: "तक्रार",
    radioRti: "RTI अर्ज",
    presetPaid: "आधीच भरले आहे",
    presetWrongId: "चुकीचा क्रमांक",
    presetExtension: "१५ दिवसांची मुदतवाढ",
    voiceNotePlaceholder: "तुमचे कारण मराठी, हिंदी किंवा इंग्रजीत बोला किंवा लिहा...",
    recordAudioBtn: "🎙️ ऑडिओ रेकॉर्ड करा (१० से.)",
    dictateBtn: "🗣️ बोलून लिहा",
    stopBtn: "⏹️ थांबवा",
    loadingAudioBtn: "⏳ ऑडिओ लोड होत आहे...",
    generateLetterBtn: "अधिकृत अर्ज तयार करा →",
    generatingBtn: "अर्ज तयार होत आहे...",
    copyBtn: "कॉपी",
    printPdfBtn: "प्रिंट PDF",
    decodedPrefix: "✓ डिकोड झाले",
    officialGuidanceBadge: "✓ अधिकृत मार्गदर्शन",
    samplePreviewBadge: "✓ नमुना पूर्वावलोकन",
    sampleSuffix: "(नमुना)",
    decoderSuffix: "स्पष्टीकरण",
    statusVerified: "सत्यापित",
    statusSuspicious: "संशयास्पद",
    checkOfficeFallback: "कार्यालयात तपासा",
    verifiedNoticeLabel: "सत्यापित नोटीस / क्र.",
    groundedFallback: "अधिकृत नियमांवर आधारित",
    penaltyLabel: "दंड / विलंब शुल्क",
    deadlineLabel: "अंतिम मुदत",
    stepLabel: "पायरी",
    sourceDocument: "दस्तऐवज",
    sourceNotice: "नोटीस",
    sourceRules: "नियम",
    verifiedDatePrefix: "सत्यापित",
    flaggedPrefix: "संशयास्पद लिंक",
    subjectPrefix: "विषय",
    toPrefix: "प्रति",
    submitViaPrefix: "सादर करण्याचे माध्यम",
    defaultOfficeName: "संबंधित महापालिका / महसूल कार्यालय",
    checkLocalOffice: "स्थानिक कार्यालयात तपासा",
    decodingStatus: "Gemini आणि पुणे अधिकृत नियमांनुसार कागदपत्र वाचत आहे...",
    translatingResultStatus: "डिकोड केलेली नोटीस मराठीत रूपांतरित होत आहे...",
    prioritySuffix: "प्राधान्य",
    executingToolStatus: "तपासणी सुरू आहे...",
    completedStatus: "पूर्ण झाले",
  },
  hi: {
    eyebrow: "आधिकारिक दस्तावेज़ सहायक",
    splashTitle: "सरकारी नोटिस\nतुरंत\nसमझें",
    splashSub: "आधिकारिक कागज़ स्कैन करें, कठिन कानूनी शब्द सरल हिंदी में समझें और सही अगला कदम जानें।",
    getStarted: "शुरू करें →",
    loginBtn: "लॉगिन",
    registerBtn: "रजिस्टर",
    logoutBtn: "लॉगआउट",
    adminShort: "🔐 एडमिन",
    adminPortalLink: "🔐 एडमिन पोर्टल लॉगिन",
    openAdmin: "एडमिन कंसोल",
    greetingPrefix: "नमस्ते",
    privateSuffix: "निजी",
    searchPlaceholder: "दस्तावेज़ प्रकार या पुराने स्कैन खोजें...",
    chipPmc: "संपत्ति कर",
    chipChallan: "ई-चालान",
    chipSatbara: "७/१२ सातबारा",
    chipMsedcl: "महावितरण बिल",
    chipWater: "पानी बिल",
    chipScam: "धोखाधड़ी जांच",
    scanAndDecode: "स्कैन और डिकोड",
    preloadedForms: "प्रीलोडेड फॉर्म",
    recentScans: "हाल के स्कैन",
    seeAll: "सभी देखें",
    showLess: "कम दिखाएं",
    vfDetected: "आधिकारिक नोटिस पहचाना गया",
    scrubHint: "अपलोड से पहले आधार/मोबाइल छिपाएं",
    resetBtn: "रीसेट",
    decodeDocBtn: "दस्तावेज़ डिकोड करें →",
    metaDocType: "दस्तावेज़ प्रकार",
    metaAuth: "प्रामाणिकता",
    metaDueDate: "अंतिम तिथि",
    guidanceTitle: "नागरिक मार्गदर्शन और अगले कदम",
    guidanceSub: "सरल निर्देश और आवश्यक कार्रवाई",
    listenBtn: "🔊 सुनें",
    viewReport: "शिकायत / RTI रिपोर्ट देखें",
    hideReport: "रिपोर्ट छिपाएं",
    profileTitle: "नागरिक प्रोफाइल",
    accountAccessTitle: "खाता और पोर्टल प्रवेश",
    statDecodedDocs: "डिकोड दस्तावेज़",
    statLanguage: "भाषा",
    statPrivacy: "गोपनीयता",
    inMemoryVal: "केवल मेमोरी में",
    citizenPrefsTitle: "नागरिक प्राथमिकताएं",
    savedLocally: "डिवाइस पर सुरक्षित",
    savedAccount: "खाते से सिंक",
    fullNameLabel: "पूरा नाम",
    wardLabel: "पुणे वार्ड / क्षेत्र",
    defaultLangLabel: "डिफ़ॉल्ट भाषा (ऐप और विवरण)",
    savePrefsBtn: "प्रोफाइल प्राथमिकताएं सहेजें",
    quickActionsTitle: "त्वरित विकल्प",
    viewLatestNotice: "📄 नवीनतम डिकोड नोटिस देखें",
    openGrievanceDrafter: "✍️ शिकायत / RTI पत्र बनाएं",
    installAppAction: "📲 होम स्क्रीन पर ऐप इंस्टॉल करें",
    replayWelcome: "✨ स्वागत स्क्रीन फिर देखें",
    clearHistory: "🗑️ सहेजा गया इतिहास हटाएं",
    privacyGuarantee: "गोपनीयता गारंटी: अपलोड की गई फ़ोटो केवल सर्वर RAM में प्रोसेस होती हैं और डिस्क पर सेव नहीं होतीं। आधार, पैन और मोबाइल नंबर अपने आप मास्क हो जाते हैं।",
    authTitle: "खाता प्रवेश",
    citizenLoginHeading: "नागरिक लॉगिन",
    citizenRegisterHeading: "नया नागरिक पंजीकरण",
    adminLoginHeading: "🛡️ एडमिन पोर्टल लॉगिन",
    emailLabel: "ईमेल या खाता आईडी",
    passwordLabel: "पासवर्ड",
    confirmPasswordLabel: "पासवर्ड की पुष्टि करें",
    signInCta: "लॉगिन करें →",
    createAccountCta: "खाता बनाएं →",
    noAccountPrompt: "नए नागरिक हैं? खाता बनाएं",
    haveAccountPrompt: "पहले से खाता है? लॉगिन करें",
    langSwitched: "भाषा हिंदी (HI) पर बदल दी गई है।",
    resultsTopTitle: "आधिकारिक नोटिस विवरण",
    scamAlertHeading: "🚨 धोखाधड़ी चेतावनी — नकली पेमेंट लिंक / UPI",
    encumbranceHeading: "⚠️ ७/१२ पर ऋण / बोजा पाया गया",
    agentTitle: "⚡ AI नागरिक ऑटो-पायलट",
    agentSub: "लिंक सत्यापन, जुर्माना गणना, कैलेंडर अलर्ट व शिकायत पत्र अपने आप बनाएं",
    agentGoalFull: "पूर्ण ऑटो-पैक",
    agentGoalSafety: "सुरक्षा और कैलेंडर",
    agentGoalDraft: "ऑटो-ड्राफ्ट पत्र",
    agentGoalPlaceholder: "वैकल्पिक निर्देश (जैसे '5% छूट जांचें और RTI लिखें')...",
    runAgentBtn: "⚡ ऑटो-पायलट एजेंट चलाएं",
    reRunAgentBtn: "⚡ ऑटो-पायलट फिर चलाएं",
    agentRunningBtn: "⏳ ऑटो-पायलट चल रहा है...",
    agentStartingStatus: "AI एजेंट लिंक जांच और नागरिक टूल्स अपने आप चला रहा है...",
    saveCalendarBtn: "📅 कैलेंडर रिमाइंडर (.ics)",
    copyWhatsappBtn: "💬 व्हाट्सऐप संदेश कॉपी करें",
    copiedBtn: "✓ कॉपी हो गया!",
    viewAutoDraftBtn: "📄 ऑटो-ड्राफ्ट पत्र देखें",
    mapsTitle: "📍 निकटतम आधिकारिक कार्यालय",
    mapsSub: "Google Maps से सीधा रास्ता खोजें",
    findNearbyBtn: "पास का खोजें",
    locatingBtn: "खोज रहे हैं...",
    mapsFindingStatus: "Google Maps पर निकटतम पुणे / महाराष्ट्र कार्यालय खोजा जा रहा है...",
    directionsLabel: "रास्ता देखें →",
    openMapsFallback: "📍 Google Maps में निकटतम कार्यालय खोलें",
    unclearFieldsLabel: "⚠ अस्पष्ट विवरण:",
    docsToCarryLabel: "साथ ले जाने वाले दस्तावेज़:",
    officeLabel: "कार्यालय:",
    officialPortalLabel: "आधिकारिक पोर्टल:",
    draftGrievanceTitle: "शिकायत / RTI आवेदन लिखें",
    radioGrievance: "शिकायत",
    radioRti: "RTI आवेदन",
    presetPaid: "पहले भुगतान किया",
    presetWrongId: "गलत नंबर",
    presetExtension: "15 दिन की मोहलत",
    voiceNotePlaceholder: "अपना कारण मराठी, हिंदी या अंग्रेज़ी में बोलें या लिखें...",
    recordAudioBtn: "🎙️ ऑडियो रिकॉर्ड करें (10 से.)",
    dictateBtn: "🗣️ बोलकर लिखें",
    stopBtn: "⏹️ रोकें",
    loadingAudioBtn: "⏳ ऑडियो लोड हो रहा है...",
    generateLetterBtn: "औपचारिक पत्र बनाएं →",
    generatingBtn: "पत्र तैयार हो रहा है...",
    copyBtn: "कॉपी",
    printPdfBtn: "प्रिंट PDF",
    decodedPrefix: "✓ डिकोड हुआ",
    officialGuidanceBadge: "✓ आधिकारिक मार्गदर्शन",
    samplePreviewBadge: "✓ नमूना पूर्वावलोकन",
    sampleSuffix: "(नमूना)",
    decoderSuffix: "विवरण",
    statusVerified: "सत्यापित",
    statusSuspicious: "संदिग्ध",
    checkOfficeFallback: "कार्यालय में जांचें",
    verifiedNoticeLabel: "सत्यापित नोटिस / क्रमांक",
    groundedFallback: "आधिकारिक नियमों पर आधारित",
    penaltyLabel: "जुर्माना / विलंब शुल्क",
    deadlineLabel: "अंतिम तिथि",
    stepLabel: "कदम",
    sourceDocument: "दस्तावेज़",
    sourceNotice: "नोटिस",
    sourceRules: "नियम",
    verifiedDatePrefix: "सत्यापित",
    flaggedPrefix: "संदिग्ध लिंक",
    subjectPrefix: "विषय",
    toPrefix: "सेवा में",
    submitViaPrefix: "जमा करने का माध्यम",
    defaultOfficeName: "संबंधित नगर निगम / राजस्व कार्यालय",
    checkLocalOffice: "स्थानीय कार्यालय में जांचें",
    decodingStatus: "Gemini और पुणे के आधिकारिक नियमों से दस्तावेज़ पढ़ा जा रहा है...",
    translatingResultStatus: "डिकोड किए गए नोटिस को हिंदी में बदला जा रहा है...",
    prioritySuffix: "प्राथमिकता",
    executingToolStatus: "जांच चल रही है...",
    completedStatus: "पूर्ण हुआ",
  },
};

function t(key) {
  return (UI_TEXT[currentLang] && UI_TEXT[currentLang][key]) || UI_TEXT.en[key] || key;
}

const DEFAULT_PREVIEW_DOC_BY_LANG = {
  en: {
    doc_type: "property_tax_notice",
    confidence: 0.96,
    summary_simple:
      "Sample preview of a Pune Municipal Corporation (PMC) Property Tax Demand Notice for Kothrud Ward. Tax due is ₹8,450 before 31 Dec 2026; paying early avoids the 2% monthly penalty.",
    key_fields: {
      notice_number: "PMC/PT/2026/KOT-048192",
      property_or_vehicle_id: "O/12/0456/00123",
      issuer: "Pune Municipal Corporation — Kothrud Ward Office",
      amount_inr: 8450,
    },
    deadline: { date: "2026-12-31", source: "notice" },
    penalty: {
      description: "2% per month late fee applies after the due date (Maharashtra Municipal Corporations Act).",
      source: "rules",
    },
    next_steps: [
      "Verify Property ID O/12/0456/00123 on the official PMC portal before paying.",
      "Pay ₹8,450 online at propertytax.punecorporation.org or at Kothrud Ward CFC counter before 2026-12-31.",
      "Download or keep the stamped payment receipt for your annual records.",
    ],
    documents_to_carry: [
      "Property Tax Demand Notice / Property ID slip",
      "Previous year's PMC tax receipt (if paid earlier)",
      "Owner ID proof (only for ward office correction)",
    ],
    office: {
      name: "PMC Kothrud Ward Office (Citizen Facilitation Centre)",
      portal_or_address: "https://propertytax.punecorporation.org/",
      source_url: "https://propertytax.punecorporation.org/",
    },
    legal_citation: {
      source_act_or_gr: "Maharashtra Municipal Corporations Act, 1949 (PMC Property Tax Rules)",
      last_verified: "2026-12-03",
    },
    grievance_suggestion:
      "If you already paid or notice an assessment discrepancy, draft a formal PMC Grievance or RTI below.",
    scam_shield: { is_suspicious: false, reason: "", detected_links_or_upi: [], official_warning: "" },
    encumbrances: { has_encumbrance: false, entries: [], red_flag_warning: "" },
    unclear_fields: [],
    verify_note: "Sample preview grounded in Pune PMC rules. Scan your own notice for personalized decoding.",
  },
  mr: {
    doc_type: "property_tax_notice",
    confidence: 0.96,
    summary_simple:
      "हा कोथरूड प्रभागातील पुणे महानगरपालिका (PMC) मालमत्ता कर देयकाचा नमुना आहे. ३१ डिसेंबर २०२६ पूर्वी ₹८,४५० भरल्यास दरमहा २% दंड टाळता येतो.",
    key_fields: {
      notice_number: "PMC/PT/2026/KOT-048192",
      property_or_vehicle_id: "O/12/0456/00123",
      issuer: "पुणे महानगरपालिका — कोथरूड क्षेत्रीय कार्यालय",
      amount_inr: 8450,
    },
    deadline: { date: "2026-12-31", source: "notice" },
    penalty: {
      description: "अंतिम तारखेनंतर थकीत मालमत्ता करावर दरमहा २% दंड लागू होतो (महाराष्ट्र महानगरपालिका अधिनियम).",
      source: "rules",
    },
    next_steps: [
      "पेमेंट करण्यापूर्वी अधिकृत PMC पोर्टलवर मिळकत क्रमांक O/12/0456/00123 तपासा.",
      "२०२६-१२-३१ पूर्वी propertytax.punecorporation.org किंवा कोथरूड नागरी सुविधा केंद्रात ₹८,४५० भरा.",
      "भविष्यातील नोंदीसाठी अधिकृत पावती डाउनलोड करून जतन करा.",
    ],
    documents_to_carry: [
      "मालमत्ता कर नोटीस / मिळकत क्रमांक स्लिप",
      "मागील वर्षाची PMC कर भरणा पावती",
      "मालकाचे ओळखपत्र (दुरुस्ती असल्यास)",
    ],
    office: {
      name: "PMC कोथरूड क्षेत्रीय कार्यालय (नागरी सुविधा केंद्र)",
      portal_or_address: "https://propertytax.punecorporation.org/",
      source_url: "https://propertytax.punecorporation.org/",
    },
    legal_citation: {
      source_act_or_gr: "महाराष्ट्र महानगरपालिका अधिनियम, १९४९ (PMC मालमत्ता कर नियम)",
      last_verified: "2026-12-03",
    },
    grievance_suggestion:
      "कर आधीच भरला असल्यास किंवा आकारणीत चूक असल्यास खालील तक्रार किंवा RTI मसुदा तयार करा.",
    scam_shield: { is_suspicious: false, reason: "", detected_links_or_upi: [], official_warning: "" },
    encumbrances: { has_encumbrance: false, entries: [], red_flag_warning: "" },
    unclear_fields: [],
    verify_note: "हा पुणे PMC नियमांवर आधारित नमुना आहे. स्वतःच्या नोटिसीसाठी फोटो स्कॅन करा.",
  },
  hi: {
    doc_type: "property_tax_notice",
    confidence: 0.96,
    summary_simple:
      "यह कोथरूड वार्ड के लिए पुणे महानगरपालिका (PMC) संपत्ति कर नोटिस का नमूना है। 31 दिसंबर 2026 से पहले ₹8,450 जमा करने पर 2% मासिक जुर्माना नहीं लगेगा।",
    key_fields: {
      notice_number: "PMC/PT/2026/KOT-048192",
      property_or_vehicle_id: "O/12/0456/00123",
      issuer: "पुणे महानगरपालिका — कोथरूड वार्ड कार्यालय",
      amount_inr: 8450,
    },
    deadline: { date: "2026-12-31", source: "notice" },
    penalty: {
      description: "अंतिम तिथि के बाद बकाया राशि पर 2% प्रतिमाह जुर्माना लगता है (महाराष्ट्र नगर निगम अधिनियम)।",
      source: "rules",
    },
    next_steps: [
      "भुगतान से पहले आधिकारिक PMC पोर्टल पर प्रॉपर्टी आईडी O/12/0456/00123 सत्यापित करें।",
      "2026-12-31 से पहले propertytax.punecorporation.org या कोथरूड नागरिक सुविधा केंद्र में ₹8,450 जमा करें।",
      "रिकॉर्ड के लिए भुगतान रसीद सुरक्षित रखें।",
    ],
    documents_to_carry: [
      "संपत्ति कर नोटिस / प्रॉपर्टी आईडी पर्ची",
      "पिछले वर्ष की PMC कर रसीद",
      "मालिक का पहचान पत्र (सुधार हेतु)",
    ],
    office: {
      name: "PMC कोथरूड वार्ड कार्यालय (नागरिक सुविधा केंद्र)",
      portal_or_address: "https://propertytax.punecorporation.org/",
      source_url: "https://propertytax.punecorporation.org/",
    },
    legal_citation: {
      source_act_or_gr: "महाराष्ट्र नगर निगम अधिनियम, 1949 (PMC संपत्ति कर नियम)",
      last_verified: "2026-12-03",
    },
    grievance_suggestion:
      "यदि भुगतान पहले हो चुका है या बिल में त्रुटि है, तो नीचे शिकायत या RTI पत्र तैयार करें।",
    scam_shield: { is_suspicious: false, reason: "", detected_links_or_upi: [], official_warning: "" },
    encumbrances: { has_encumbrance: false, entries: [], red_flag_warning: "" },
    unclear_fields: [],
    verify_note: "यह पुणे PMC नियमों पर आधारित नमूना है। अपने नोटिस के लिए फ़ोटो स्कैन करें।",
  },
};

let userProfile = { ...DEFAULT_PROFILE };
// In-memory auth session only (Bearer token is NEVER stored in localStorage/sessionStorage)
let authSession = {
  token: null,
  role: null, // "citizen" | "admin" | null
  user: null,
  adminId: null,
};
let isShowingSamplePreview = false;
let lastScanSource = null; // { type: "blob", blob } | { type: "sample", key }
let isRetranslatingResult = false;
let activeAuthTab = "login";
let pendingAdminClaim = false;
let lastScreenBeforeAuth = "scanner";
let selectedAgentGoal =
  "Run full civic safety verification, deadline and penalty calculation, office helpline lookup, calendar reminder, WhatsApp family summary, and auto-draft a formal letter if helpful.";
let lastAgentArtifacts = null;
let isAgentRunning = false;
let deferredInstallPrompt = null;
let isBellOpen = false;

const splashScreen = document.getElementById("splashScreen");
const scannerScreen = document.getElementById("scannerScreen");
const resultsSection = document.getElementById("resultsSection");
const profileScreen = document.getElementById("profileScreen");
const authScreen = document.getElementById("authScreen");
const adminScreen = document.getElementById("adminScreen");
const bottomBar = document.getElementById("bottomBar");
const getStartedBtn = document.getElementById("getStartedBtn");
const splashLoginBtn = document.getElementById("splashLoginBtn");
const splashRegisterBtn = document.getElementById("splashRegisterBtn");
const backToScannerBtn = document.getElementById("backToScannerBtn");
const backFromProfileBtn = document.getElementById("backFromProfileBtn");
const backFromAuthBtn = document.getElementById("backFromAuthBtn");
const backFromAdminBtn = document.getElementById("backFromAdminBtn");
const headerProfileBtn = document.getElementById("headerProfileBtn");
const headerAvatar = document.getElementById("headerAvatar");
const headerGreeting = document.getElementById("headerGreeting");
const headerWardText = document.getElementById("headerWardText");
const printTopBtn = document.getElementById("printTopBtn");
const navTabs = document.querySelectorAll(".tab-item");
const navResultsBtn = document.getElementById("navResultsBtn");
const navGrievanceBtn = document.getElementById("navGrievanceBtn");

const civicBroadcastBanner = document.getElementById("civicBroadcastBanner");
const civicBroadcastText = document.getElementById("civicBroadcastText");
const guestAuthButtons = document.getElementById("guestAuthButtons");
const signedInBar = document.getElementById("signedInBar");
const signedInBadgeText = document.getElementById("signedInBadgeText");
const dashLoginBtn = document.getElementById("dashLoginBtn");
const dashRegisterBtn = document.getElementById("dashRegisterBtn");
const dashOpenAdminBtn = document.getElementById("dashOpenAdminBtn");
const dashLogoutBtn = document.getElementById("dashLogoutBtn");

const profileRoleBadge = document.getElementById("profileRoleBadge");
const profileAccountEmail = document.getElementById("profileAccountEmail");
const profileGuestActions = document.getElementById("profileGuestActions");
const profileSignedInActions = document.getElementById("profileSignedInActions");
const profileLoginBtn = document.getElementById("profileLoginBtn");
const profileRegisterBtn = document.getElementById("profileRegisterBtn");
const profileOpenAdminBtn = document.getElementById("profileOpenAdminBtn");
const profileLogoutBtn = document.getElementById("profileLogoutBtn");
const profileSaveHint = document.getElementById("profileSaveHint");

const profileAvatarLg = document.getElementById("profileAvatarLg");
const profileDisplayName = document.getElementById("profileDisplayName");
const profileWardLine = document.getElementById("profileWardLine");
const profileScanCount = document.getElementById("profileScanCount");
const profileLangSummary = document.getElementById("profileLangSummary");
const profileForm = document.getElementById("profileForm");
const profileNameInput = document.getElementById("profileNameInput");
const profileWardSelect = document.getElementById("profileWardSelect");
const profileLangButtons = document.querySelectorAll(".profile-lang-btn");
const profileStatusBox = document.getElementById("profileStatusBox");
const profileOpenLatestBtn = document.getElementById("profileOpenLatestBtn");
const profileOpenGrievanceBtn = document.getElementById("profileOpenGrievanceBtn");
const profileInstallBtn = document.getElementById("profileInstallBtn");
const replaySplashBtn = document.getElementById("replaySplashBtn");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

// Auth Screen elements
const authModeTag = document.getElementById("authModeTag");
const authTabs = document.querySelectorAll(".auth-tab");
const authStatusBox = document.getElementById("authStatusBox");
const citizenLoginForm = document.getElementById("citizenLoginForm");
const loginEmailInput = document.getElementById("loginEmailInput");
const loginPasswordInput = document.getElementById("loginPasswordInput");
const inlineAdminConfirmField = document.getElementById("inlineAdminConfirmField");
const loginAdminConfirmInput = document.getElementById("loginAdminConfirmInput");
const switchToRegisterBtn = document.getElementById("switchToRegisterBtn");
const citizenRegisterForm = document.getElementById("citizenRegisterForm");
const regNameInput = document.getElementById("regNameInput");
const regEmailInput = document.getElementById("regEmailInput");
const regWardSelect = document.getElementById("regWardSelect");
const regPasswordInput = document.getElementById("regPasswordInput");
const regConfirmInput = document.getElementById("regConfirmInput");
const switchToLoginBtn = document.getElementById("switchToLoginBtn");

// Admin Console elements
const adminLogoutBtn = document.getElementById("adminLogoutBtn");
const adminRefreshBtn = document.getElementById("adminRefreshBtn");
const adminSignedInAs = document.getElementById("adminSignedInAs");
const adminStatusBox = document.getElementById("adminStatusBox");
const adminStatCitizens = document.getElementById("adminStatCitizens");
const adminStatDecodes = document.getElementById("adminStatDecodes");
const adminStatAlerts = document.getElementById("adminStatAlerts");
const adminAnnouncementForm = document.getElementById("adminAnnouncementForm");
const adminAnnouncementInput = document.getElementById("adminAnnouncementInput");
const adminClearAlertBtn = document.getElementById("adminClearAlertBtn");
const adminRulesList = document.getElementById("adminRulesList");
const adminCitizensBadge = document.getElementById("adminCitizensBadge");
const adminCitizensList = document.getElementById("adminCitizensList");
const adminEventsList = document.getElementById("adminEventsList");

const searchInput = document.getElementById("searchInput");
const bellBtn = document.getElementById("bellBtn");
const categoryStrip = document.getElementById("categoryStrip");
const quickSampleLink = document.getElementById("quickSampleLink");
const preloadedList = document.getElementById("preloadedList");
const seeAllPreloadedBtn = document.getElementById("seeAllPreloadedBtn");
const seeAllRecentBtn = document.getElementById("seeAllRecentBtn");
const recentList = document.getElementById("recentList");
const langButtons = document.querySelectorAll(".lang-btn");
const docInput = document.getElementById("docInput");
const vfStatusLabel = document.getElementById("vfStatusLabel");
const canvasWrap = document.getElementById("canvasWrap");
const redactCanvas = document.getElementById("redactCanvas");
const resetCanvasBtn = document.getElementById("resetCanvasBtn");
const decodeForm = document.getElementById("decodeForm");
const decodeBtn = document.getElementById("decodeBtn");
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

const resultsLangStatus = document.getElementById("resultsLangStatus");

const DOC_TYPE_LABELS_BY_LANG = {
  en: {
    property_tax_notice: "PMC Property Tax",
    e_challan: "Traffic e-Challan",
    land_record_7_12: "7/12 Satbara",
    electricity_bill_msedcl: "MSEDCL Electricity Bill",
    water_tax_notice: "PMC/PCMC Water Tax",
    other: "Official Notice",
  },
  mr: {
    property_tax_notice: "पुणे मनपा मालमत्ता कर",
    e_challan: "वाहतूक ई-चलन",
    land_record_7_12: "७/१२ सातबारा उतारा",
    electricity_bill_msedcl: "महावितरण वीज बिल",
    water_tax_notice: "पाणीपट्टी देयक",
    other: "अधिकृत नोटीस",
  },
  hi: {
    property_tax_notice: "पुणे संपत्ति कर नोटिस",
    e_challan: "ट्रैफिक ई-चालान",
    land_record_7_12: "७/१२ सातबारा खतौनी",
    electricity_bill_msedcl: "महावितरण बिजली बिल",
    water_tax_notice: "पानी कर नोटिस",
    other: "आधिकारिक नोटिस",
  },
};

function getDocTypeLabel(docType) {
  const dict = DOC_TYPE_LABELS_BY_LANG[currentLang] || DOC_TYPE_LABELS_BY_LANG.en;
  return dict[docType] || DOC_TYPE_LABELS_BY_LANG.en[docType] || docType || dict.other;
}

const PRESET_NOTES_BY_LANG = {
  en: {
    paid: "I have already paid this amount earlier. Please verify and update the record.",
    wrongId: "The vehicle or property ID on this notice does not match my record.",
    extension: "Please grant a 15-day extension to submit documents and clear dues.",
  },
  mr: {
    paid: "मी ही रक्कम यापूर्वीच भरली आहे. कृपया तपासून नोंदी अद्ययावत कराव्यात.",
    wrongId: "या नोटिसीवरील वाहन किंवा मालमत्ता क्रमांक माझ्या नोंदीशी जुळत नाही.",
    extension: "कृपया कागदपत्रे सादर करण्यासाठी व थकबाकी भरण्यासाठी १५ दिवसांची मुदतवाढ द्यावी.",
  },
  hi: {
    paid: "मैंने यह राशि पहले ही जमा कर दी है। कृपया जांच कर रिकॉर्ड अपडेट करें।",
    wrongId: "इस नोटिस पर दिया गया वाहन या संपत्ति नंबर मेरे रिकॉर्ड से मेल नहीं खाता।",
    extension: "कृपया दस्तावेज़ जमा करने और भुगतान के लिए 15 दिनों की मोहलत दें।",
  },
};

const DEFAULT_DEMO_CARDS_BY_LANG = {
  en: [
    { sample: "satbara", badge: "7/12", badgeClass: "badge-land", title: "7/12 Satbara Extract", sub: "Baner • Boja / Lien check" },
    { sample: "pmc", badge: "TAX", badgeClass: "badge-tax", title: "PMC Property Tax", sub: "Kothrud Ward • ₹8,450" },
    { sample: "challan", badge: "RTO", badgeClass: "badge-traffic", title: "Vehicle e-Challan", sub: "MH12AB1234 • ₹1,000" },
    { sample: "water", badge: "H₂O", badgeClass: "badge-water", title: "PMC Water Bill", sub: "Aundh Ward • ₹2,180" },
    { sample: "msedcl", badge: "PWR", badgeClass: "badge-power", title: "MSEDCL Electricity Bill", sub: "Shivajinagar • ₹3,420" },
    { sample: "scam", badge: "SCAM", badgeClass: "badge-scam", title: "Fake e-Challan Alert", sub: "Scam-Shield • ₹2,000" },
  ],
  mr: [
    { sample: "satbara", badge: "7/12", badgeClass: "badge-land", title: "७/१२ सातबारा उतारा", sub: "बाणेर • बोजा / कर्ज तपासणी" },
    { sample: "pmc", badge: "TAX", badgeClass: "badge-tax", title: "पुणे मनपा मालमत्ता कर", sub: "कोथरूड प्रभाग • ₹8,450" },
    { sample: "challan", badge: "RTO", badgeClass: "badge-traffic", title: "वाहन ई-चलन", sub: "MH12AB1234 • ₹1,000" },
    { sample: "water", badge: "H₂O", badgeClass: "badge-water", title: "पुणे मनपा पाणीपट्टी", sub: "औंध प्रभाग • ₹2,180" },
    { sample: "msedcl", badge: "PWR", badgeClass: "badge-power", title: "महावितरण वीज बिल", sub: "शिवाजीनगर • ₹3,420" },
    { sample: "scam", badge: "SCAM", badgeClass: "badge-scam", title: "बनावट ई-चलन तपासणी", sub: "स्कॅम-शील्ड • ₹2,000" },
  ],
  hi: [
    { sample: "satbara", badge: "7/12", badgeClass: "badge-land", title: "७/१२ सातबारा खतौनी", sub: "बाणेर • बोजा / ऋण जांच" },
    { sample: "pmc", badge: "TAX", badgeClass: "badge-tax", title: "पुणे संपत्ति कर नोटिस", sub: "कोथरूड वार्ड • ₹8,450" },
    { sample: "challan", badge: "RTO", badgeClass: "badge-traffic", title: "वाहन ई-चालान", sub: "MH12AB1234 • ₹1,000" },
    { sample: "water", badge: "H₂O", badgeClass: "badge-water", title: "पुणे पानी बिल (पाणीपट्टी)", sub: "औंध वार्ड • ₹2,180" },
    { sample: "msedcl", badge: "PWR", badgeClass: "badge-power", title: "महावितरण बिजली बिल", sub: "शिवाजीनगर • ₹3,420" },
    { sample: "scam", badge: "SCAM", badgeClass: "badge-scam", title: "फर्जी ई-चालान अलर्ट", sub: "स्कैम-शील्ड • ₹2,000" },
  ],
};

const TOOL_DISPLAY_LABELS_BY_LANG = {
  en: {
    verify_official_links_and_scam_risk: "Verify Official Links & Scam Shield",
    calculate_penalty_and_urgency: "Calculate Deadline & Penalty Risk",
    lookup_office_and_checklist: "Ground Office & Citizen Helpline",
    generate_calendar_reminder_ics: "Build Calendar Reminder (.ics)",
    prepare_whatsapp_family_summary: "Prepare WhatsApp Family Alert",
    auto_draft_escalation_letter: "Auto-Draft Formal Letter",
  },
  mr: {
    verify_official_links_and_scam_risk: "अधिकृत लिंक व फसवणूक तपासणी",
    calculate_penalty_and_urgency: "अंतिम मुदत व दंड गणना",
    lookup_office_and_checklist: "कार्यालय व नागरिक हेल्पलाइन माहिती",
    generate_calendar_reminder_ics: "कॅलेंडर रिमाइंडर (.ics) तयार करा",
    prepare_whatsapp_family_summary: "कुटुंबासाठी व्हॉट्सअ‍ॅप संदेश",
    auto_draft_escalation_letter: "औपचारिक अर्ज आपोआप लिहा",
  },
  hi: {
    verify_official_links_and_scam_risk: "आधिकारिक लिंक व धोखाधड़ी जांच",
    calculate_penalty_and_urgency: "अंतिम तिथि व जुर्माना गणना",
    lookup_office_and_checklist: "कार्यालय व नागरिक हेल्पलाइन जानकारी",
    generate_calendar_reminder_ics: "कैलेंडर रिमाइंडर (.ics) बनाएं",
    prepare_whatsapp_family_summary: "परिवार के लिए व्हाट्सऐप संदेश",
    auto_draft_escalation_letter: "औपचारिक पत्र ऑटो-ड्राफ्ट करें",
  },
};

function setResultsLangStatus(message, isError = false) {
  if (!resultsLangStatus) return;
  if (!message) {
    resultsLangStatus.classList.add("hidden");
    resultsLangStatus.classList.remove("error");
    return;
  }
  resultsLangStatus.textContent = message;
  resultsLangStatus.classList.toggle("error", isError);
  resultsLangStatus.classList.remove("hidden");
}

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
    listenBtn.textContent = t("listenBtn");
  }
}

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "CZ";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function loadProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") {
      userProfile = {
        name: String(raw.name || DEFAULT_PROFILE.name).trim() || DEFAULT_PROFILE.name,
        ward: String(raw.ward || DEFAULT_PROFILE.ward).trim() || DEFAULT_PROFILE.ward,
        language: ["mr", "hi", "en"].includes(raw.language) ? raw.language : DEFAULT_PROFILE.language,
      };
    }
  } catch {
    userProfile = { ...DEFAULT_PROFILE };
  }
  currentLang = userProfile.language;
}

function saveProfile() {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(userProfile));
  } catch {
    // Ignore storage quota errors
  }
}

function setProfileStatus(message, isError = false) {
  if (!profileStatusBox) return;
  if (!message) {
    profileStatusBox.classList.add("hidden");
    profileStatusBox.classList.remove("error");
    return;
  }
  profileStatusBox.textContent = message;
  profileStatusBox.classList.toggle("error", isError);
  profileStatusBox.classList.remove("hidden");
}

function authHeaders() {
  return authSession.token ? { Authorization: `Bearer ${authSession.token}` } : {};
}

function setAuthStatus(message, isError = false) {
  if (!authStatusBox) return;
  if (!message) {
    authStatusBox.classList.add("hidden");
    authStatusBox.classList.remove("error");
    return;
  }
  authStatusBox.textContent = message;
  authStatusBox.classList.toggle("error", isError);
  authStatusBox.classList.remove("hidden");
}

function setAdminStatus(message, isError = false) {
  if (!adminStatusBox) return;
  if (!message) {
    adminStatusBox.classList.add("hidden");
    adminStatusBox.classList.remove("error");
    return;
  }
  adminStatusBox.textContent = message;
  adminStatusBox.classList.toggle("error", isError);
  adminStatusBox.classList.remove("hidden");
}

function applyTranslations() {
  if (document.documentElement) {
    document.documentElement.lang = currentLang;
  }
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (!key) return;
    const translated = t(key);
    if (translated) {
      el.textContent = translated;
    }
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    const translated = t(key);
    if (translated) {
      el.placeholder = translated;
    }
  });

  if (quickSampleLink && categoryStrip) {
    quickSampleLink.textContent = categoryStrip.classList.contains("expanded") ? t("showLess") : t("seeAll");
  }
  if (seeAllPreloadedBtn && preloadedList) {
    seeAllPreloadedBtn.textContent = preloadedList.classList.contains("expanded") ? t("showLess") : t("seeAll");
  }
  if (seeAllRecentBtn && recentList) {
    seeAllRecentBtn.textContent = recentList.classList.contains("expanded") ? t("showLess") : t("seeAll");
  }
  if (listenBtn && !isSpeaking) {
    listenBtn.textContent = t("listenBtn");
  }
  syncReportToggleLabel();
  syncProfileUI();

  if (isShowingSamplePreview && lastDecodedDoc) {
    const localizedSample = DEFAULT_PREVIEW_DOC_BY_LANG[currentLang] || DEFAULT_PREVIEW_DOC_BY_LANG.en;
    renderResult(localizedSample, { isSamplePreview: true });
  } else if (lastDecodedDoc) {
    renderResult(lastDecodedDoc, { isSamplePreview: false, preserveAgent: true });
  }
  if (typeof renderPreloadedForms === "function") {
    renderPreloadedForms();
  }
  if (typeof renderRecentScans === "function") {
    renderRecentScans();
  }
}

function syncLanguageButtons() {
  langButtons.forEach((b) => b.classList.toggle("active", b.dataset.lang === currentLang));
  profileLangButtons.forEach((b) => b.classList.toggle("active", b.dataset.lang === currentLang));
  if (profileLangSummary) {
    profileLangSummary.textContent = LANG_LABELS[currentLang] || "मराठी (MR)";
  }
}

function setLanguage(lang, persist = true, announce = false) {
  if (!["mr", "hi", "en"].includes(lang)) return;
  currentLang = lang;
  userProfile.language = lang;
  syncLanguageButtons();
  applyTranslations();
  if (persist) {
    saveProfile();
    if (authSession.role === "citizen" && authSession.token) {
      fetch("/api/auth/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ language: lang }),
      }).catch(() => {});
    }
  }
  if (announce && !scannerScreen.classList.contains("hidden")) {
    isBellOpen = false;
    setStatus(t("langSwitched"));
  }
  if (!resultsSection.classList.contains("hidden") && !isShowingSamplePreview && lastDecodedDoc) {
    ensureResultMatchesLanguage(lastDecodedDoc);
  }
}

function syncAuthUI() {
  const isSignedIn = Boolean(authSession.token && authSession.role);
  const isAdmin = authSession.role === "admin";
  const isCitizen = authSession.role === "citizen";

  if (guestAuthButtons) guestAuthButtons.classList.toggle("hidden", isSignedIn);
  if (signedInBar) signedInBar.classList.toggle("hidden", !isSignedIn);
  if (dashOpenAdminBtn) dashOpenAdminBtn.classList.toggle("hidden", !isAdmin);

  if (signedInBadgeText) {
    if (isAdmin) {
      signedInBadgeText.textContent = `🛡️ Admin • ${authSession.adminId}`;
    } else if (isCitizen && authSession.user) {
      signedInBadgeText.textContent = `✓ ${authSession.user.email}`;
    }
  }

  if (profileRoleBadge) {
    profileRoleBadge.textContent = isAdmin ? "Admin" : isCitizen ? "Citizen" : "Guest";
  }
  if (profileAccountEmail) {
    profileAccountEmail.textContent = isAdmin
      ? `🛡️ ${authSession.adminId}`
      : isCitizen && authSession.user
        ? `✉️ ${authSession.user.email}`
        : "📱 +91 98XXX XX412";
  }
  if (profileGuestActions) profileGuestActions.classList.toggle("hidden", isSignedIn);
  if (profileSignedInActions) profileSignedInActions.classList.toggle("hidden", !isSignedIn);
  if (profileOpenAdminBtn) profileOpenAdminBtn.classList.toggle("hidden", !isAdmin);
  if (profileSaveHint) {
    profileSaveHint.textContent = isCitizen ? t("savedAccount") : t("savedLocally");
  }
}

function syncProfileUI() {
  const initials = getInitials(userProfile.name);
  const firstName = userProfile.name.split(/\s+/)[0] || "Citizen";

  if (headerAvatar) headerAvatar.textContent = initials;
  if (headerGreeting) headerGreeting.textContent = `${t("greetingPrefix")}, ${firstName}`;
  if (headerWardText) headerWardText.textContent = `${userProfile.ward} • ${t("privateSuffix")}`;

  if (profileAvatarLg) profileAvatarLg.textContent = initials;
  if (profileDisplayName) profileDisplayName.textContent = userProfile.name;
  if (profileWardLine) profileWardLine.textContent = `${userProfile.ward}, Pune • Maharashtra`;
  if (profileNameInput) profileNameInput.value = userProfile.name;
  if (profileWardSelect) {
    const hasOption = Array.from(profileWardSelect.options).some((opt) => opt.value === userProfile.ward);
    if (hasOption) profileWardSelect.value = userProfile.ward;
  }
  if (profileScanCount) {
    profileScanCount.textContent = recentScans.length ? `${recentScans.length} Saved` : "6 Forms";
  }
  syncLanguageButtons();
  syncAuthUI();
}

function syncReportToggleLabel() {
  if (!toggleReportBtn || !escalationDrawer) return;
  const isOpen = !escalationDrawer.classList.contains("hidden");
  toggleReportBtn.textContent = isOpen ? t("hideReport") : t("viewReport");
}

function ensureActiveDecodedDoc() {
  if (lastDecodedDoc) {
    if (!isShowingSamplePreview) {
      ensureResultMatchesLanguage(lastDecodedDoc);
    }
    return lastDecodedDoc;
  }
  if (recentScans.length > 0) {
    lastPreviewDataUrl = null;
    renderResult(recentScans[0]);
    ensureResultMatchesLanguage(recentScans[0]);
    return lastDecodedDoc;
  }
  lastPreviewDataUrl = null;
  const sample = DEFAULT_PREVIEW_DOC_BY_LANG[currentLang] || DEFAULT_PREVIEW_DOC_BY_LANG.en;
  renderResult(sample, { isSamplePreview: true });
  return lastDecodedDoc;
}

function setActiveNavTab(navName) {
  navTabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.nav === navName);
  });
}

function showScreen(target) {
  if (target === "admin" && authSession.role !== "admin") {
    openAuthScreen("login");
    return;
  }

  const isGrievance = target === "grievance";
  const screenKey = isGrievance ? "results" : target;

  if (screenKey !== "results") {
    stopTtsPlayback();
  }
  if (screenKey === "profile") {
    syncProfileUI();
    setProfileStatus("");
  }
  if (screenKey === "admin") {
    loadAdminOverview();
  }

  splashScreen.classList.toggle("hidden", screenKey !== "splash");
  scannerScreen.classList.toggle("hidden", screenKey !== "scanner");
  resultsSection.classList.toggle("hidden", screenKey !== "results");
  if (profileScreen) profileScreen.classList.toggle("hidden", screenKey !== "profile");
  if (authScreen) authScreen.classList.toggle("hidden", screenKey !== "auth");
  if (adminScreen) adminScreen.classList.toggle("hidden", screenKey !== "admin");

  if (bottomBar) {
    bottomBar.classList.toggle("hidden", screenKey === "splash" || screenKey === "auth" || screenKey === "admin");
  }

  setActiveNavTab(isGrievance ? "grievance" : screenKey);

  if (isGrievance && escalationDrawer) {
    escalationDrawer.classList.remove("hidden");
    syncReportToggleLabel();
    requestAnimationFrame(() => {
      escalationDrawer.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return;
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetPendingAdminClaim() {
  pendingAdminClaim = false;
  if (inlineAdminConfirmField) inlineAdminConfirmField.classList.add("hidden");
  if (loginAdminConfirmInput) loginAdminConfirmInput.value = "";
}

function setAuthTab(tabName) {
  const safeTab = tabName === "register" ? "register" : "login";
  activeAuthTab = safeTab;
  resetPendingAdminClaim();
  setAuthStatus("");
  authTabs.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.authTab === safeTab);
  });
  if (authModeTag) {
    authModeTag.textContent = safeTab === "register" ? "New Citizen" : "Account";
  }
  if (citizenLoginForm) citizenLoginForm.classList.toggle("hidden", safeTab !== "login");
  if (citizenRegisterForm) citizenRegisterForm.classList.toggle("hidden", safeTab !== "register");
}

function openAuthScreen(tabName = "login") {
  if (!splashScreen.classList.contains("hidden")) {
    lastScreenBeforeAuth = "splash";
  } else if (!profileScreen.classList.contains("hidden")) {
    lastScreenBeforeAuth = "profile";
  } else {
    lastScreenBeforeAuth = "scanner";
  }
  showScreen("auth");
  setAuthTab(tabName);
}

async function signOutSession() {
  const wasOnProfile = profileScreen && !profileScreen.classList.contains("hidden");
  const token = authSession.token;
  authSession = { token: null, role: null, user: null, adminId: null };
  if (token) {
    fetch("/api/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  syncProfileUI();
  if (wasOnProfile) {
    setProfileStatus("Signed out successfully.");
  } else {
    showScreen("scanner");
    setStatus("Signed out successfully.");
  }
}

async function loadPublicAnnouncement() {
  if (!civicBroadcastBanner || !civicBroadcastText) return;
  try {
    const res = await fetch("/api/announcement");
    const data = await res.json();
    const text = (data?.announcement || "").trim();
    if (text) {
      civicBroadcastText.textContent = text;
      civicBroadcastBanner.classList.remove("hidden");
    } else {
      civicBroadcastBanner.classList.add("hidden");
    }
  } catch {
    // Ignore transient network errors
  }
}

async function loadAdminOverview() {
  if (authSession.role !== "admin" || !authSession.token) {
    openAuthScreen("login");
    return;
  }
  if (adminSignedInAs) {
    adminSignedInAs.textContent = `Signed in as ${authSession.adminId}`;
  }
  setAdminStatus("");

  try {
    const res = await fetch("/api/admin/overview", { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        authSession = { token: null, role: null, user: null, adminId: null };
        syncAuthUI();
        openAuthScreen("login");
        setAuthStatus(data.error || "Admin session expired. Please sign in again.", true);
        return;
      }
      throw new Error(data.error || "Failed to load admin overview.");
    }

    if (adminStatCitizens) adminStatCitizens.textContent = String(data.stats?.registeredCitizens ?? 0);
    if (adminStatDecodes) adminStatDecodes.textContent = String(data.stats?.totalDecodes ?? 0);
    if (adminStatAlerts) {
      adminStatAlerts.textContent = `${data.stats?.scamAlertsDetected ?? 0} / ${data.stats?.grievancesDrafted ?? 0}`;
    }
    if (adminAnnouncementInput) adminAnnouncementInput.value = data.announcement || "";

    // Render grounded rules registry
    if (adminRulesList) {
      adminRulesList.innerHTML = "";
      (data.rules || []).forEach((rule) => {
        const row = document.createElement("div");
        row.className = "admin-item";
        const info = document.createElement("div");
        info.className = "admin-item-info";
        const title = document.createElement("div");
        title.className = "admin-item-title";
        title.textContent = rule.labelEn || rule.key;
        const sub = document.createElement("div");
        sub.className = "admin-item-sub";
        sub.textContent = `Verified: ${rule.last_verified} • ${rule.issuer}`;
        info.append(title, sub);

        const verifyBtn = document.createElement("button");
        verifyBtn.type = "button";
        verifyBtn.className = "btn-mini";
        verifyBtn.textContent = "Verify Today";
        verifyBtn.addEventListener("click", async () => {
          verifyBtn.disabled = true;
          try {
            const vRes = await fetch("/api/admin/rules/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json", ...authHeaders() },
              body: JSON.stringify({ ruleKey: rule.key }),
            });
            const vData = await vRes.json();
            if (!vRes.ok) throw new Error(vData.error || "Verification failed.");
            setAdminStatus(`Rule "${rule.labelEn}" verified for ${vData.last_verified}.`);
            loadAdminOverview();
          } catch (err) {
            setAdminStatus(err.message || "Failed to update rule verification.", true);
          } finally {
            verifyBtn.disabled = false;
          }
        });

        row.append(info, verifyBtn);
        adminRulesList.appendChild(row);
      });
    }

    // Render registered citizens
    const citizens = Array.isArray(data.citizens) ? data.citizens : [];
    if (adminCitizensBadge) {
      adminCitizensBadge.textContent = `${citizens.length} account${citizens.length === 1 ? "" : "s"}`;
    }
    if (adminCitizensList) {
      adminCitizensList.innerHTML = "";
      if (!citizens.length) {
        const empty = document.createElement("div");
        empty.className = "admin-empty";
        empty.textContent = "No citizens registered yet. Use the Register button to create an account.";
        adminCitizensList.appendChild(empty);
      } else {
        citizens.forEach((citizen) => {
          const row = document.createElement("div");
          row.className = "admin-item";
          const info = document.createElement("div");
          info.className = "admin-item-info";
          const title = document.createElement("div");
          title.className = "admin-item-title";
          title.textContent = `${citizen.name} (${citizen.language.toUpperCase()})`;
          const sub = document.createElement("div");
          sub.className = "admin-item-sub";
          sub.textContent = `${citizen.email} • ${citizen.ward}`;
          info.append(title, sub);

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn-mini danger-mini";
          delBtn.textContent = "Remove";
          delBtn.addEventListener("click", async () => {
            delBtn.disabled = true;
            try {
              const dRes = await fetch(`/api/admin/users/${encodeURIComponent(citizen.id)}`, {
                method: "DELETE",
                headers: authHeaders(),
              });
              const dData = await dRes.json();
              if (!dRes.ok) throw new Error(dData.error || "Failed to remove citizen.");
              setAdminStatus(`Removed citizen account ${citizen.email}.`);
              loadAdminOverview();
            } catch (err) {
              setAdminStatus(err.message || "Failed to remove citizen.", true);
              delBtn.disabled = false;
            }
          });

          row.append(info, delBtn);
          adminCitizensList.appendChild(row);
        });
      }
    }

    // Render privacy-safe event log
    if (adminEventsList) {
      adminEventsList.innerHTML = "";
      const events = Array.isArray(data.recentEvents) ? data.recentEvents : [];
      if (!events.length) {
        const empty = document.createElement("div");
        empty.className = "admin-empty";
        empty.textContent = "No server activity recorded yet.";
        adminEventsList.appendChild(empty);
      } else {
        events.forEach((ev) => {
          const row = document.createElement("div");
          row.className = "admin-item";
          const info = document.createElement("div");
          info.className = "admin-item-info";
          const title = document.createElement("div");
          title.className = "admin-item-title";
          title.textContent = ev.type;
          const sub = document.createElement("div");
          sub.className = "admin-item-sub";
          sub.textContent = `${ev.detail} • ${new Date(ev.at).toLocaleTimeString()}`;
          info.append(title, sub);
          row.appendChild(info);
          adminEventsList.appendChild(row);
        });
      }
    }
  } catch (err) {
    setAdminStatus(err.message || "Failed to load admin console.", true);
  }
}

loadProfile();
applyTranslations();
loadPublicAnnouncement();

if (sessionStorage.getItem("docudecode_onboarded") === "1") {
  showScreen("scanner");
} else {
  showScreen("splash");
}

getStartedBtn.addEventListener("click", () => {
  sessionStorage.setItem("docudecode_onboarded", "1");
  showScreen("scanner");
});

if (splashLoginBtn) splashLoginBtn.addEventListener("click", () => openAuthScreen("login"));
if (splashRegisterBtn) splashRegisterBtn.addEventListener("click", () => openAuthScreen("register"));

if (dashLoginBtn) dashLoginBtn.addEventListener("click", () => openAuthScreen("login"));
if (dashRegisterBtn) dashRegisterBtn.addEventListener("click", () => openAuthScreen("register"));
if (dashOpenAdminBtn) dashOpenAdminBtn.addEventListener("click", () => showScreen("admin"));
if (dashLogoutBtn) dashLogoutBtn.addEventListener("click", signOutSession);

if (profileLoginBtn) profileLoginBtn.addEventListener("click", () => openAuthScreen("login"));
if (profileRegisterBtn) profileRegisterBtn.addEventListener("click", () => openAuthScreen("register"));
if (profileOpenAdminBtn) profileOpenAdminBtn.addEventListener("click", () => showScreen("admin"));
if (profileLogoutBtn) profileLogoutBtn.addEventListener("click", signOutSession);

backToScannerBtn.addEventListener("click", () => showScreen("scanner"));
if (backFromProfileBtn) backFromProfileBtn.addEventListener("click", () => showScreen("scanner"));
if (backFromAuthBtn) backFromAuthBtn.addEventListener("click", () => showScreen(lastScreenBeforeAuth || "scanner"));
if (backFromAdminBtn) backFromAdminBtn.addEventListener("click", () => showScreen("scanner"));
if (adminLogoutBtn) adminLogoutBtn.addEventListener("click", signOutSession);
if (adminRefreshBtn) adminRefreshBtn.addEventListener("click", loadAdminOverview);
if (headerProfileBtn) {
  headerProfileBtn.addEventListener("click", () => showScreen("profile"));
}

authTabs.forEach((btn) => {
  btn.addEventListener("click", () => setAuthTab(btn.dataset.authTab || "login"));
});
if (switchToRegisterBtn) switchToRegisterBtn.addEventListener("click", () => setAuthTab("register"));
if (switchToLoginBtn) switchToLoginBtn.addEventListener("click", () => setAuthTab("login"));

if (loginEmailInput) {
  loginEmailInput.addEventListener("input", () => {
    if (pendingAdminClaim) {
      resetPendingAdminClaim();
      setAuthStatus("");
    }
  });
}

if (citizenLoginForm) {
  citizenLoginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setAuthStatus("");
    const emailVal = loginEmailInput?.value || "";
    const passwordVal = loginPasswordInput?.value || "";

    try {
      // First-run inline admin claim completion inside the unified Login form
      if (pendingAdminClaim) {
        const confirmVal = loginAdminConfirmInput?.value || "";
        if (confirmVal !== passwordVal) {
          setAuthStatus("Admin passcodes do not match.", true);
          return;
        }
        const setupRes = await fetch("/api/admin/setup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            adminId: emailVal,
            passcode: passwordVal,
          }),
        });
        const setupData = await setupRes.json();
        if (!setupRes.ok) throw new Error(setupData.error || "Admin setup failed.");

        authSession = { token: setupData.token, role: "admin", user: null, adminId: setupData.admin.adminId };
        sessionStorage.setItem("docudecode_onboarded", "1");
        if (loginPasswordInput) loginPasswordInput.value = "";
        resetPendingAdminClaim();
        syncAuthUI();
        showScreen("admin");
        setAdminStatus("Admin account claimed and locked. Welcome to the Admin Console.");
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailVal,
          password: passwordVal,
        }),
      });
      const data = await res.json();

      // First-time Admin setup prompt inline inside the normal Login form
      if (res.status === 202 && data.needsAdminSetup) {
        pendingAdminClaim = true;
        if (inlineAdminConfirmField) inlineAdminConfirmField.classList.remove("hidden");
        if (loginAdminConfirmInput) {
          loginAdminConfirmInput.value = "";
          loginAdminConfirmInput.focus();
        }
        setAuthStatus(
          data.error ||
            "First-time Admin setup: re-enter your passcode below and tap Sign In to claim Admin Console access."
        );
        return;
      }

      if (!res.ok) throw new Error(data.error || "Sign in failed.");

      if (data.role === "admin") {
        authSession = { token: data.token, role: "admin", user: null, adminId: data.admin.adminId };
        sessionStorage.setItem("docudecode_onboarded", "1");
        if (loginPasswordInput) loginPasswordInput.value = "";
        resetPendingAdminClaim();
        syncAuthUI();
        showScreen("admin");
        return;
      }

      authSession = { token: data.token, role: "citizen", user: data.user, adminId: null };
      userProfile = {
        name: data.user.name,
        ward: data.user.ward,
        language: data.user.language || currentLang,
      };
      currentLang = userProfile.language;
      saveProfile();
      sessionStorage.setItem("docudecode_onboarded", "1");
      if (loginPasswordInput) loginPasswordInput.value = "";
      resetPendingAdminClaim();
      applyTranslations();
      showScreen("scanner");
      setStatus(`Welcome back, ${data.user.name}!`);
    } catch (err) {
      setAuthStatus(err.message || "Unable to sign in.", true);
    }
  });
}

if (citizenRegisterForm) {
  citizenRegisterForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setAuthStatus("");
    const pass = regPasswordInput?.value || "";
    const confirm = regConfirmInput?.value || "";
    if (pass !== confirm) {
      setAuthStatus("Passwords do not match.", true);
      return;
    }
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regNameInput?.value || "",
          email: regEmailInput?.value || "",
          ward: regWardSelect?.value || "Kothrud Ward",
          language: currentLang,
          password: pass,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed.");

      authSession = { token: data.token, role: "citizen", user: data.user, adminId: null };
      userProfile = {
        name: data.user.name,
        ward: data.user.ward,
        language: data.user.language || currentLang,
      };
      saveProfile();
      sessionStorage.setItem("docudecode_onboarded", "1");
      if (regPasswordInput) regPasswordInput.value = "";
      if (regConfirmInput) regConfirmInput.value = "";
      applyTranslations();
      showScreen("scanner");
      setStatus(`Account registered! Welcome, ${data.user.name}.`);
    } catch (err) {
      setAuthStatus(err.message || "Unable to register.", true);
    }
  });
}

if (adminAnnouncementForm) {
  adminAnnouncementForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/announcement", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ announcement: adminAnnouncementInput?.value || "" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to publish alert.");
      await loadPublicAnnouncement();
      setAdminStatus(data.announcement ? "Civic alert broadcast published live." : "Civic alert cleared.");
      loadAdminOverview();
    } catch (err) {
      setAdminStatus(err.message || "Failed to publish alert.", true);
    }
  });
}

if (adminClearAlertBtn) {
  adminClearAlertBtn.addEventListener("click", async () => {
    if (adminAnnouncementInput) adminAnnouncementInput.value = "";
    try {
      const res = await fetch("/api/admin/announcement", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ announcement: "" }),
      });
      if (!res.ok) throw new Error("Failed to clear alert.");
      await loadPublicAnnouncement();
      setAdminStatus("Civic alert cleared.");
      loadAdminOverview();
    } catch (err) {
      setAdminStatus(err.message || "Failed to clear alert.", true);
    }
  });
}

printTopBtn.addEventListener("click", () => {
  document.body.classList.remove("print-letter-only");
  window.print();
});

navTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.nav;
    if (target === "grievance") {
      ensureActiveDecodedDoc();
      showScreen("grievance");
      return;
    }
    if (target === "results") {
      ensureActiveDecodedDoc();
      showScreen("results");
      return;
    }
    showScreen(target);
  });
});

langButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    setLanguage(btn.dataset.lang || "mr", true, true);
  });
});

profileLangButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    setLanguage(btn.dataset.lang || "mr", true, false);
    setProfileStatus(t("langSwitched"));
  });
});

if (profileForm) {
  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const cleanedName = (profileNameInput?.value || "").trim();
    if (!cleanedName) {
      setProfileStatus("Please enter a display name before saving.", true);
      return;
    }
    userProfile.name = cleanedName;
    if (profileWardSelect?.value) {
      userProfile.ward = profileWardSelect.value;
    }
    userProfile.language = currentLang;
    saveProfile();

    if (authSession.role === "citizen" && authSession.token) {
      try {
        const res = await fetch("/api/auth/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...authHeaders() },
          body: JSON.stringify(userProfile),
        });
        const data = await res.json();
        if (res.ok && data.user) {
          authSession.user = data.user;
        }
      } catch {
        // Keep local preference if offline
      }
    }

    syncProfileUI();
    setProfileStatus(
      authSession.role === "citizen"
        ? "Profile preferences saved to your citizen account."
        : "Profile preferences saved on this device."
    );
  });
}

if (profileOpenLatestBtn) {
  profileOpenLatestBtn.addEventListener("click", () => {
    ensureActiveDecodedDoc();
    showScreen("results");
  });
}

if (profileOpenGrievanceBtn) {
  profileOpenGrievanceBtn.addEventListener("click", () => {
    ensureActiveDecodedDoc();
    showScreen("grievance");
  });
}

if (replaySplashBtn) {
  replaySplashBtn.addEventListener("click", () => {
    showScreen("splash");
  });
}

if (quickSampleLink && categoryStrip) {
  quickSampleLink.addEventListener("click", () => {
    const isExpanded = categoryStrip.classList.toggle("expanded");
    quickSampleLink.setAttribute("aria-expanded", String(isExpanded));
    quickSampleLink.textContent = isExpanded ? t("showLess") : t("seeAll");
  });
}

if (seeAllPreloadedBtn && preloadedList) {
  seeAllPreloadedBtn.addEventListener("click", () => {
    const isExpanded = preloadedList.classList.toggle("expanded");
    seeAllPreloadedBtn.setAttribute("aria-expanded", String(isExpanded));
    seeAllPreloadedBtn.textContent = isExpanded ? t("showLess") : t("seeAll");
  });
}

if (seeAllRecentBtn && recentList) {
  seeAllRecentBtn.addEventListener("click", () => {
    const isExpanded = recentList.classList.toggle("expanded");
    seeAllRecentBtn.setAttribute("aria-expanded", String(isExpanded));
    seeAllRecentBtn.textContent = isExpanded ? t("showLess") : t("seeAll");
  });
}

searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim().toLowerCase();
  let visibleCount = 0;

  document.querySelectorAll("#categoryStrip .cat-chip").forEach((chip) => {
    const kw = SAMPLE_SEARCH_KEYWORDS[chip.dataset.sample] || "";
    const hay = `${chip.textContent} ${kw}`.toLowerCase();
    const match = !q || hay.includes(q);
    chip.classList.toggle("hidden", !match);
    if (match) visibleCount += 1;
  });

  document.querySelectorAll("#preloadedList .recent-mini, #recentList .recent-mini").forEach((card) => {
    const kw = SAMPLE_SEARCH_KEYWORDS[card.dataset.sample] || "";
    const hay = `${card.textContent} ${kw}`.toLowerCase();
    const match = !q || hay.includes(q);
    card.classList.toggle("hidden", !match);
    if (match) visibleCount += 1;
  });

  if (q && visibleCount === 0) {
    setStatus(`No document types or recent scans matched "${searchInput.value.trim()}".`);
  } else if (!isBellOpen) {
    setStatus("");
  }
});

if (bellBtn) {
  bellBtn.addEventListener("click", () => {
    isBellOpen = !isBellOpen;
    if (!isBellOpen) {
      setStatus("");
      return;
    }
    const scanSummary = recentScans.length
      ? `${recentScans.length} decoded notice${recentScans.length === 1 ? "" : "s"} saved locally.`
      : "No saved notices yet — tap any sample chip to test.";
    setStatus(
      `🔔 ${scanSummary} Privacy active: photos stay in memory only, Aadhaar & PAN are auto-masked, and Scam-Shield checks payment links.`
    );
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
      setStatus("");
    };
    img.onerror = () => {
      originalImageObj = null;
      canvasWrap.classList.add("hidden");
      docInput.value = "";
      setStatus("Could not read this image file. Please select a JPG, PNG, or WebP photo.", true);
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
redactCanvas.addEventListener("touchstart", (e) => { isDrawing = true; paintRedaction(e); }, { passive: false });
redactCanvas.addEventListener("touchmove", paintRedaction, { passive: false });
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
  const strong = document.createElement("strong");
  strong.textContent = `${label}: `;
  const val = document.createTextNode(text);
  body.append(strong, val);
  li.append(ico, body);
  guidanceChecklist.appendChild(li);
}

async function triggerSampleDecode(key) {
  const text = SAMPLES[key];
  if (!text) return;
  lastPreviewDataUrl = null;
  lastScanSource = { type: "sample", key };
  const fd = new FormData();
  fd.append("language", currentLang);
  fd.append("textOverride", text);
  await runDecode(fd);
}

function detectDocLanguage(doc) {
  if (!doc || typeof doc !== "object") return "en";
  if (["mr", "hi", "en"].includes(doc._lang)) return doc._lang;
  const sampleText = [
    doc.summary_simple || "",
    ...(Array.isArray(doc.next_steps) ? doc.next_steps : []),
    doc.penalty?.description || "",
  ].join(" ");
  if (/[\u0900-\u097F]/.test(sampleText)) {
    if (/(आहे|आहेत|करा|करावे|नाही|साठी|तुमचे|तुमच्या|पायरी|बोजा|हक्क|मिळकत|सातबारा|दंड|येईल)/.test(sampleText)) {
      return "mr";
    }
    return "hi";
  }
  return "en";
}

function stripDocCache(doc) {
  if (!doc || typeof doc !== "object") return doc;
  const { _translations, ...clean } = doc;
  return clean;
}

async function ensureResultMatchesLanguage(doc) {
  if (!doc || isShowingSamplePreview) return;
  const targetLang = currentLang;
  const detectedLang = detectDocLanguage(doc);
  if (!doc._lang) doc._lang = detectedLang;

  const cache = doc._translations && typeof doc._translations === "object" ? doc._translations : {};
  cache[detectedLang] = stripDocCache(doc);
  doc._translations = cache;

  // Instant switch if we already have this language cached
  if (cache[targetLang]) {
    const cachedDoc = { ...cache[targetLang], _lang: targetLang, _translations: cache };
    setResultsLangStatus("");
    renderResult(cachedDoc, { isSamplePreview: false, preserveAgent: true });
    return;
  }

  if (isRetranslatingResult) return;
  isRetranslatingResult = true;
  setResultsLangStatus(t("translatingResultStatus"));

  try {
    const res = await fetch("/api/translate-doc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decodedDoc: stripDocCache(doc),
        language: targetLang,
      }),
    });
    const translated = await res.json();
    if (!res.ok) throw new Error(translated.error || "Failed to translate notice.");
    translated._lang = targetLang;
    cache[targetLang] = stripDocCache(translated);
    const hydrated = { ...translated, _lang: targetLang, _translations: cache };

    // Update matching recent scan entry in storage so future opens remember the latest language
    const idx = recentScans.findIndex(
      (s) =>
        s === doc ||
        (s.doc_type === doc.doc_type &&
          s.key_fields?.notice_number === doc.key_fields?.notice_number &&
          s.key_fields?.property_or_vehicle_id === doc.key_fields?.property_or_vehicle_id)
    );
    if (idx !== -1) {
      recentScans[idx] = stripDocCache(hydrated);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentScans));
      } catch {
        // Ignore storage errors
      }
    }

    setResultsLangStatus("");
    // Only apply if user is still on targetLang
    if (currentLang === targetLang) {
      renderResult(hydrated, { isSamplePreview: false, preserveAgent: true });
    } else {
      isRetranslatingResult = false;
      ensureResultMatchesLanguage(hydrated);
      return;
    }
  } catch (err) {
    setResultsLangStatus(err.message || "Unable to translate guidance.", true);
  } finally {
    isRetranslatingResult = false;
  }
}

function createDemoFormCard(demo) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "recent-mini sample-trigger";
  card.dataset.sample = demo.sample;
  card.innerHTML = `<div class="mini-thumb"><span class="mini-badge"></span><div class="mini-doc"><div class="p-line w-80"></div><div class="p-line w-65"></div><div class="p-line w-90"></div></div></div><div class="mini-title"></div><div class="mini-sub"></div>`;
  const badgeEl = card.querySelector(".mini-badge");
  badgeEl.textContent = demo.badge || "DOC";
  if (demo.badgeClass) badgeEl.classList.add(demo.badgeClass);
  card.querySelector(".mini-title").textContent = demo.title;
  card.querySelector(".mini-sub").textContent = demo.sub;
  card.dataset.sampleBound = "1";
  card.addEventListener("click", () => triggerSampleDecode(demo.sample));
  return card;
}

function renderPreloadedForms() {
  if (!preloadedList) return;
  preloadedList.innerHTML = "";
  const cards = DEFAULT_DEMO_CARDS_BY_LANG[currentLang] || DEFAULT_DEMO_CARDS_BY_LANG.en;
  cards.forEach((demo) => {
    preloadedList.appendChild(createDemoFormCard(demo));
  });
}

function renderDefaultDemoCards() {
  if (!recentList) return;
  recentList.innerHTML = "";
  const cards = DEFAULT_DEMO_CARDS_BY_LANG[currentLang] || DEFAULT_DEMO_CARDS_BY_LANG.en;
  cards.forEach((demo) => {
    recentList.appendChild(createDemoFormCard(demo));
  });
}

function renderRecentScans() {
  if (!recentScans.length) {
    renderDefaultDemoCards();
    syncProfileUI();
    return;
  }
  recentList.innerHTML = "";
  recentScans.forEach((item) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "recent-mini";
    const label = getDocTypeLabel(item.doc_type);
    const ref = item.key_fields?.notice_number || item.key_fields?.property_or_vehicle_id || t("statusVerified");
    card.innerHTML = `<div class="mini-thumb"><div class="mini-doc"><div class="p-line w-80"></div><div class="p-line w-65"></div><div class="p-line w-90"></div></div></div><div class="mini-title"></div><div class="mini-sub"></div>`;
    card.querySelector(".mini-title").textContent = label;
    card.querySelector(".mini-sub").textContent = `${t("decodedPrefix")} • ${ref}`;
    card.addEventListener("click", () => {
      lastPreviewDataUrl = null;
      lastScanSource = null;
      renderResult(item);
      showScreen("results");
      ensureResultMatchesLanguage(item);
    });
    recentList.appendChild(card);
  });
  syncProfileUI();
}

function addRecentScan(data) {
  recentScans.unshift(stripDocCache(data));
  if (recentScans.length > 5) recentScans.pop();
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentScans));
  } catch {
    // Ignore storage quota errors
  }
  renderRecentScans();
}

if (clearHistoryBtn) {
  clearHistoryBtn.addEventListener("click", () => {
    recentScans = [];
    lastDecodedDoc = null;
    try {
      localStorage.removeItem(RECENT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    renderRecentScans();
    setProfileStatus("Saved scan history cleared. Default sample notices restored.");
  });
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

function localizeSourceTag(source) {
  const s = String(source || "rules").toLowerCase();
  if (s === "document") return t("sourceDocument");
  if (s === "notice") return t("sourceNotice");
  return t("sourceRules");
}

function renderResult(data, options = {}) {
  const preserveAgent = Boolean(options.preserveAgent);
  if (!preserveAgent) {
    stopTtsPlayback();
    resetAgentPanel();
    setResultsLangStatus("");
    escalationDrawer.classList.add("hidden");
    grievanceResult.classList.add("hidden");
    setGrievanceStatus("");
    recordedAudioBase64 = null;
    recordedAudioMime = null;
    voiceNote.value = "";
    audioStatus.classList.add("hidden");
  }
  lastDecodedDoc = data;
  isShowingSamplePreview = Boolean(options.isSamplePreview);
  syncReportToggleLabel();

  const label = getDocTypeLabel(data.doc_type);
  detailTopTitle.textContent = options.isSamplePreview
    ? `${label} ${t("sampleSuffix")}`
    : `${label} • ${t("decoderSuffix")}`;
  detailHeroTitle.textContent = label;
  docTypeBadge.textContent = options.isSamplePreview ? t("samplePreviewBadge") : t("officialGuidanceBadge");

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
    scamReason.textContent = data.scam_shield.reason || t("scamAlertHeading");
    scamLinks.textContent = (data.scam_shield.detected_links_or_upi || []).length
      ? `${t("flaggedPrefix")}: ${data.scam_shield.detected_links_or_upi.join(", ")}`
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
  confidenceBadge.textContent = `${t("decodedPrefix")} • ${pct}%`;
  confidenceBadge.classList.toggle("low", pct < 75);

  const kf = data.key_fields || {};
  const numericAmt = kf.amount_inr != null && Number.isFinite(Number(kf.amount_inr)) ? Number(kf.amount_inr) : null;
  heroAmount.textContent = numericAmt != null ? `₹${numericAmt.toLocaleString("en-IN")}` : "₹0.00";
  metaType.textContent = label;
  metaAuth.textContent = data.scam_shield?.is_suspicious ? t("statusSuspicious") : t("statusVerified");
  metaDeadline.textContent = data.deadline?.date || t("checkOfficeFallback");

  summaryText.textContent = data.summary_simple || "";

  if (Array.isArray(data.unclear_fields) && data.unclear_fields.length > 0) {
    unclearList.textContent = data.unclear_fields.join(", ");
    unclearBox.classList.remove("hidden");
  } else {
    unclearBox.classList.add("hidden");
  }

  guidanceChecklist.innerHTML = "";
  addChecklistRow("✓", "ico-ok", t("verifiedNoticeLabel"), kf.notice_number || kf.property_or_vehicle_id || t("groundedFallback"));
  if (data.penalty?.description) {
    addChecklistRow("▲", "ico-warn", `${t("penaltyLabel")} (${localizeSourceTag(data.penalty.source)})`, data.penalty.description);
  }
  if (data.deadline?.date) {
    addChecklistRow("ⓘ", "ico-info", `${t("deadlineLabel")} (${localizeSourceTag(data.deadline.source)})`, data.deadline.date);
  }
  (data.next_steps || []).forEach((step, idx) => {
    addChecklistRow("✦", "ico-doc", `${t("stepLabel")} ${idx + 1}`, step);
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

  officeName.textContent = data.office?.name || t("defaultOfficeName");
  const rawUrl = data.office?.source_url || data.office?.portal_or_address || "";
  const safeUrl = safeHttpUrl(rawUrl);
  if (safeUrl) {
    officeLink.href = safeUrl;
    officeLink.textContent = safeUrl;
  } else {
    officeLink.removeAttribute("href");
    officeLink.textContent = rawUrl || t("checkLocalOffice");
  }

  const cit = data.legal_citation || {};
  legalCitation.textContent = cit.source_act_or_gr
    ? `${cit.source_act_or_gr} • ${t("verifiedDatePrefix")}: ${cit.last_verified || "2026-12-03"}`
    : (data.verify_note || "");

  grievanceSuggestion.textContent = data.grievance_suggestion || "";
}

function getSampleTriggerButtons() {
  return document.querySelectorAll(".sample-trigger");
}

async function runDecode(formData) {
  if (isDecoding) return;
  isDecoding = true;
  isBellOpen = false;
  const decodeLang = currentLang;
  setStatus(t("decodingStatus"));
  decodeBtn.disabled = true;
  getSampleTriggerButtons().forEach((b) => (b.disabled = true));

  try {
    const res = await fetch("/api/decode", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to decode document.");
    data._lang = decodeLang;
    setStatus("");
    renderResult(data);
    addRecentScan(data);
    showScreen("results");
  } catch (err) {
    setStatus(err.message || "Something went wrong.", true);
  } finally {
    isDecoding = false;
    decodeBtn.disabled = false;
    getSampleTriggerButtons().forEach((b) => (b.disabled = false));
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
  if (!blob) {
    setStatus("Could not prepare document image. Please re-select the photo.", true);
    return;
  }
  lastScanSource = { type: "blob", blob };
  const fd = new FormData();
  fd.append("document", blob, "redacted-document.jpg");
  fd.append("language", currentLang);
  await runDecode(fd);
});

getSampleTriggerButtons().forEach((btn) => {
  if (btn.dataset.sampleBound) return;
  btn.dataset.sampleBound = "1";
  btn.addEventListener("click", () => triggerSampleDecode(btn.dataset.sample));
});

toggleReportBtn.addEventListener("click", () => {
  const isNowHidden = escalationDrawer.classList.toggle("hidden");
  syncReportToggleLabel();
  setActiveNavTab(isNowHidden ? "results" : "grievance");
  if (!isNowHidden) {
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
    listenBtn.textContent = t("loadingAudioBtn");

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
      listenBtn.textContent = t("stopBtn");

      audio.onended = () => stopTtsPlayback();
      audio.onerror = () => stopTtsPlayback();
      await audio.play();
    } catch {
      // Fallback to browser SpeechSynthesis if Gemini TTS is unavailable
      if (window.speechSynthesis && typeof SpeechSynthesisUtterance !== "undefined") {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(script);
          utter.lang = currentLang === "hi" ? "hi-IN" : currentLang === "en" ? "en-IN" : "mr-IN";
          isSpeaking = true;
          listenBtn.disabled = false;
          listenBtn.classList.add("playing");
          listenBtn.textContent = t("stopBtn");
          utter.onend = () => stopTtsPlayback();
          utter.onerror = () => stopTtsPlayback();
          window.speechSynthesis.speak(utter);
          // Guard against browsers where speechSynthesis never starts speaking
          setTimeout(() => {
            if (isSpeaking && !activeTtsAudio && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
              stopTtsPlayback();
            }
          }, 1200);
        } catch {
          stopTtsPlayback();
        }
      } else {
        stopTtsPlayback();
      }
    }
  });
}

presetChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const presetKey = chip.dataset.preset;
    const langPresets = PRESET_NOTES_BY_LANG[currentLang] || PRESET_NOTES_BY_LANG.en;
    const note = (presetKey && langPresets[presetKey]) || chip.dataset.note || "";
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
      recordAudioBtn.textContent = t("recordAudioBtn");
      const blob = new Blob(audioChunks, { type: mimeType });
      const reader = new FileReader();
      reader.onloadend = () => {
        recordedAudioBase64 = String(reader.result || "").split(",")[1] || null;
        recordedAudioMime = mimeType;
        audioStatus.textContent = "✅ Audio recorded.";
        audioStatus.classList.remove("hidden");
      };
      reader.readAsDataURL(blob);
    };
    mediaRecorder.start();
    recordAudioBtn.classList.add("listening");
    recordAudioBtn.textContent = t("stopBtn");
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
  recognition.onstart = () => { isListening = true; micBtn.textContent = t("stopBtn"); };
  recognition.onresult = (e) => {
    const transcript = e.results?.[0]?.[0]?.transcript || "";
    if (transcript) voiceNote.value = voiceNote.value ? `${voiceNote.value} ${transcript}` : transcript;
  };
  recognition.onend = () => { isListening = false; micBtn.textContent = t("dictateBtn"); };
  recognition.start();
});

draftGrievanceBtn.addEventListener("click", async () => {
  if (!lastDecodedDoc) return;
  const applicationType = document.querySelector('input[name="appType"]:checked')?.value || "grievance";
  draftGrievanceBtn.disabled = true;
  draftGrievanceBtn.textContent = t("generatingBtn");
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
    grievanceSubject.textContent = `${t("subjectPrefix")}: ${data.subject}`;
    grievanceAddressedTo.textContent = `${t("toPrefix")}: ${data.addressed_to}`;
    grievanceDraftText.textContent = data.draft_text;
    grievanceChannel.textContent = `${t("submitViaPrefix")}: ${data.submission_channel}`;
    grievanceVerify.textContent = data.verify_note;
    grievanceResult.classList.remove("hidden");
  } catch (err) {
    setGrievanceStatus(err.message || "Failed to draft.", true);
  } finally {
    draftGrievanceBtn.disabled = false;
    draftGrievanceBtn.textContent = t("generateLetterBtn");
  }
});

copyDraftBtn.addEventListener("click", async () => {
  const text = grievanceDraftText.textContent || "";
  if (!text) return;
  const copied = await copyTextSafely(text);
  copyDraftBtn.textContent = copied ? t("copiedBtn") : t("copyBtn");
  if (copied) {
    setTimeout(() => { copyDraftBtn.textContent = t("copyBtn"); }, 1500);
  }
});

printDraftBtn.addEventListener("click", () => {
  document.body.classList.add("print-letter-only");
  window.print();
  setTimeout(() => document.body.classList.remove("print-letter-only"), 300);
});

/* ---- Autonomous Civic Agentic AI Automation ---- */
function getToolDisplayLabel(tool) {
  const dict = TOOL_DISPLAY_LABELS_BY_LANG[currentLang] || TOOL_DISPLAY_LABELS_BY_LANG.en;
  return dict[tool] || TOOL_DISPLAY_LABELS_BY_LANG.en[tool] || tool;
}

function formatToolOutcome(tool, result) {
  if (!result || result.error) return result?.error || t("completedStatus");
  if (tool === "verify_official_links_and_scam_risk") {
    return result.trust_verdict === "SCAM_SUSPECTED"
      ? `${t("statusSuspicious")} — 1930`
      : `${t("statusVerified")} • ${result.official_portal || t("officialPortalLabel")}`;
  }
  if (tool === "calculate_penalty_and_urgency") {
    const days = result.days_remaining != null ? `${result.days_remaining}d` : t("checkOfficeFallback");
    const pen = result.estimated_monthly_penalty_inr ? ` • ~₹${result.estimated_monthly_penalty_inr}/mo` : "";
    return `${result.urgency} (${days}${pen})`;
  }
  if (tool === "lookup_office_and_checklist") {
    return result.helpline || result.office_name || t("groundedFallback");
  }
  if (tool === "generate_calendar_reminder_ics") {
    return `${t("saveCalendarBtn")} • ${result.scheduled_date || ""}`;
  }
  if (tool === "prepare_whatsapp_family_summary") {
    return t("copyWhatsappBtn");
  }
  if (tool === "auto_draft_escalation_letter") {
    return result.subject ? `${t("subjectPrefix")}: ${result.subject}` : t("viewAutoDraftBtn");
  }
  return t("completedStatus");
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
  li.querySelector(".step-name").textContent = getToolDisplayLabel(tool);
  li.querySelector(".step-detail").textContent = detailText;
}

function populateGrievanceDraft(draft) {
  if (!draft) return;
  grievanceSubject.textContent = `${t("subjectPrefix")}: ${draft.subject || ""}`;
  grievanceAddressedTo.textContent = `${t("toPrefix")}: ${draft.addressed_to || ""}`;
  grievanceDraftText.textContent = draft.draft_text || "";
  grievanceChannel.textContent = `${t("submitViaPrefix")}: ${draft.submission_channel || ""}`;
  grievanceVerify.textContent = draft.verify_note || "";
  grievanceResult.classList.remove("hidden");
}

function applyAgentPayload(payload) {
  const artifacts = payload?.artifacts || {};
  lastAgentArtifacts = artifacts;

  if (artifacts.urgency?.urgency && agentUrgencyPill) {
    const u = String(artifacts.urgency.urgency).toLowerCase();
    agentUrgencyPill.className = `urgency-pill ${u}`;
    agentUrgencyPill.textContent = `${artifacts.urgency.urgency} ${t("prioritySuffix")}`;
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
    runAgentBtn.textContent = t("agentRunningBtn");
    setAgentStatusMsg(t("agentStartingStatus"));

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
              upsertAgentStep(evt.tool, "running", t("executingToolStatus"));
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
      runAgentBtn.textContent = t("reRunAgentBtn");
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
    const copied = await copyTextSafely(msg);
    if (copied) {
      copyWhatsappBtn.textContent = t("copiedBtn");
      setTimeout(() => { copyWhatsappBtn.textContent = t("copyWhatsappBtn"); }, 1800);
    }
  });
}

if (openAutoDraftBtn) {
  openAutoDraftBtn.addEventListener("click", () => {
    escalationDrawer.classList.remove("hidden");
    syncReportToggleLabel();
    setActiveNavTab("grievance");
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
    findOfficesBtn.textContent = t("locatingBtn");
    setMapsStatusMsg(t("mapsFindingStatus"));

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
        const safeFallback = safeHttpUrl(data.fallbackMapsUrl);
        if (safeFallback && mapsLinksList) {
          mapsLinksList.innerHTML = "";
          const a = document.createElement("a");
          a.className = "map-place-link";
          a.href = safeFallback;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          const lblSpan = document.createElement("span");
          lblSpan.textContent = t("openMapsFallback");
          const arrSpan = document.createElement("span");
          arrSpan.className = "map-place-arrow";
          arrSpan.textContent = t("directionsLabel");
          a.append(lblSpan, arrSpan);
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
        let renderedPlaces = 0;
        places.forEach((place) => {
          const safePlaceUrl = safeHttpUrl(place.uri);
          if (!safePlaceUrl) return;
          const a = document.createElement("a");
          a.className = "map-place-link";
          a.href = safePlaceUrl;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          const nameSpan = document.createElement("span");
          nameSpan.textContent = `📍 ${place.title}`;
          const dirSpan = document.createElement("span");
          dirSpan.className = "map-place-arrow";
          dirSpan.textContent = t("directionsLabel");
          a.append(nameSpan, dirSpan);
          mapsLinksList.appendChild(a);
          renderedPlaces += 1;
        });
        if (renderedPlaces > 0) {
          mapsLinksList.classList.remove("hidden");
        }
      }
    } catch (err) {
      setMapsStatusMsg(err.message || "Maps lookup failed.", true);
    } finally {
      findOfficesBtn.disabled = false;
      findOfficesBtn.textContent = t("findNearbyBtn");
    }
  });
}

/* ---- PWA Service Worker, In-App Install Prompt & Offline Indicator ---- */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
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
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());

  if (pwaInstallBtn && !isStandalone && isIOS) {
    pwaInstallBtn.classList.remove("hidden");
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (pwaInstallBtn && !isStandalone) pwaInstallBtn.classList.remove("hidden");
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if (pwaInstallBtn) pwaInstallBtn.classList.add("hidden");
  });

  async function triggerPwaInstall(fromProfile = false) {
    if (deferredInstallPrompt) {
      await deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === "accepted") {
        deferredInstallPrompt = null;
        if (pwaInstallBtn) pwaInstallBtn.classList.add("hidden");
        if (fromProfile) setProfileStatus("DocuDecode installed on your home screen.");
      }
      return;
    }
    if (isIOS && iosInstallModal) {
      iosInstallModal.classList.remove("hidden");
      return;
    }
    if (fromProfile) {
      if (isStandalone) {
        setProfileStatus("DocuDecode is already installed as an app on this device.");
      } else {
        setProfileStatus("Use your browser menu (⋮ or Share) → Add to Home Screen to install DocuDecode.");
      }
    }
  }

  if (pwaInstallBtn) {
    pwaInstallBtn.addEventListener("click", () => triggerPwaInstall(false));
  }
  if (profileInstallBtn) {
    profileInstallBtn.addEventListener("click", () => triggerPwaInstall(true));
  }

  if (closeIosModalBtn && iosInstallModal) {
    closeIosModalBtn.addEventListener("click", () => {
      iosInstallModal.classList.add("hidden");
    });
  }
})();
