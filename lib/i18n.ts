import type { LangCode } from "./types";

// ---------------------------------------------------------------------------
// Copy in English + Hindi. The copilot asks in the worker's language; the
// original transcript is always preserved next to the normalised value.
// ---------------------------------------------------------------------------

type Dict = Record<string, { en: string; hi: string }>;

export const UI: Dict = {
  overview: { en: "Overview", hi: "अवलोकन" },
  tasks: { en: "My Tasks", hi: "मेरे कार्य" },
  copilot: { en: "AI Copilot", hi: "एआई कोपायलट" },
  evidence: { en: "Evidence Vault", hi: "साक्ष्य भंडार" },
  validation: { en: "Validation Centre", hi: "सत्यापन केंद्र" },
  dossiers: { en: "Task Dossiers", hi: "कार्य डोज़ियर" },
  review: { en: "Expert Review", hi: "विशेषज्ञ समीक्षा" },
  evaluation: { en: "Evaluation Lab", hi: "मूल्यांकन लैब" },
  audit: { en: "Audit Trail", hi: "ऑडिट ट्रेल" },
  settings: { en: "Settings", hi: "सेटिंग्स" },
  startTask: { en: "Start a task", hi: "कार्य शुरू करें" },
  continueTask: { en: "Continue task", hi: "कार्य जारी रखें" },
  speakNow: { en: "Speak now", hi: "अब बोलिए" },
  listening: { en: "Listening…", hi: "सुन रहा हूँ…" },
  processing: { en: "Processing…", hi: "प्रोसेस हो रहा है…" },
  retake: { en: "Retake photograph", hi: "फोटो दोबारा लें" },
  confirm: { en: "Confirm", hi: "पुष्टि करें" },
  reject: { en: "That's wrong", hi: "यह गलत है" },
  escalate: { en: "Escalate to expert", hi: "विशेषज्ञ को भेजें" },
  missing: { en: "Missing", hi: "गायब" },
  unreadable: { en: "Unreadable", hi: "अस्पष्ट" },
  contradictory: { en: "Contradictory", hi: "विरोधाभासी" },
  confirmed: { en: "Confirmed", hi: "पुष्ट" },
  next: { en: "Next step", hi: "अगला चरण" },
  done: { en: "Completed", hi: "पूर्ण" },
};

export function t(key: keyof typeof UI | string, lang: LangCode): string {
  const entry = UI[key];
  if (!entry) return String(key);
  return lang === "hi-IN" ? entry.hi : entry.en;
}

/** Guided prompt the copilot opens each checklist step with. */
export const STEP_PROMPTS: Record<string, { en: string; hi: string }> = {
  S1: {
    en: "Let's confirm the site. Say the equipment ID from the nameplate, and tell me if you are at the assigned site.",
    hi: "पहले साइट की पुष्टि करें। नेमप्लेट से उपकरण आईडी बोलिए, और बताइए कि आप सही साइट पर हैं।",
  },
  S2: {
    en: "Now take two photographs: one wide shot of the equipment, one close-up of the nameplate.",
    hi: "अब दो तस्वीरें लें: उपकरण की चौड़ी तस्वीर और नेमप्लेट की नज़दीकी तस्वीर।",
  },
  S3: {
    en: "What can you see? Tell me about leakage, corrosion or damage, then photograph the leak area.",
    hi: "आपको क्या दिख रहा है? रिसाव, जंग या क्षति बताइए, फिर रिसाव वाली जगह की तस्वीर लें।",
  },
  S4: {
    en: "Read me the gauge values: motor temperature, supply voltage and vibration level.",
    hi: "गेज के मान बोलिए: मोटर तापमान, सप्लाई वोल्टेज और कंपन स्तर।",
  },
  S5: {
    en: "Open the service log from the task pack and confirm the run hours since last service.",
    hi: "टास्क पैक से सर्विस लॉग खोलिए और पिछली सर्विस के बाद के घंटे बताइए।",
  },
  S6: {
    en: "I'll run the organizer's rules now. Anything that fails, I'll show you and you decide.",
    hi: "अब मैं आयोजक के नियम चलाऊँगा। जो भी विफल होगा, दिखाऊँगा और निर्णय आपका होगा।",
  },
  S7: {
    en: "Let's fix what's open. I will not guess any value — you confirm or we recapture.",
    hi: "जो खुला है उसे ठीक करते हैं। मैं कोई अनुमान नहीं लगाऊँगा — आप पुष्टि करें या दोबारा लें।",
  },
  S8: {
    en: "Your dossier is ready to generate. Professional conclusions will be escalated, not decided here.",
    hi: "आपका डोज़ियर तैयार है। पेशेवर निष्कर्ष विशेषज्ञ को भेजे जाएंगे, यहाँ तय नहीं होंगे।",
  },
};

export const ESCALATION_REPLY = {
  en: "A qualified professional must assess operational safety. I can document your observations and prepare the evidence for expert review — I cannot certify the equipment.",
  hi: "परिचालन सुरक्षा का आकलन योग्य पेशेवर ही कर सकता है। मैं आपके अवलोकन दर्ज कर सकता हूँ और साक्ष्य विशेषज्ञ समीक्षा के लिए तैयार कर सकता हूँ — मैं उपकरण प्रमाणित नहीं कर सकता।",
};

export const LANGS: Array<{ code: LangCode; label: string; native: string; configured: boolean }> = [
  { code: "hi-IN", label: "Hindi", native: "हिन्दी", configured: true },
  { code: "en-IN", label: "English (India)", native: "English", configured: true },
  { code: "ta-IN", label: "Tamil", native: "தமிழ்", configured: true },
  { code: "te-IN", label: "Telugu", native: "తెలుగు", configured: true },
  { code: "bn-IN", label: "Bengali", native: "বাংলা", configured: true },
  { code: "mr-IN", label: "Marathi", native: "मराठी", configured: true },
  { code: "gu-IN", label: "Gujarati", native: "ગુજરાતી", configured: false },
  { code: "kn-IN", label: "Kannada", native: "ಕನ್ನಡ", configured: false },
  { code: "ml-IN", label: "Malayalam", native: "മലയാളം", configured: false },
  { code: "pa-IN", label: "Punjabi", native: "ਪੰਜਾਬੀ", configured: false },
];
