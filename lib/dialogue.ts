import { durations } from "./duration";
import type lines from "./lines.json";
import type { Task } from "./types";
import { timelineConflict } from "./consult";
export type Line = keyof typeof lines;
export function promptFor(index: number, brief = false): Line {
  return (
    (
      [
        brief ? "brief" : "hello",
        brief ? "timeBrief" : "time",
        brief ? "observeBrief" : "observe",
        "ask",
        "review",
      ] as Line[]
    )[index] ?? "review"
  );
}
export function identify(text: string) {
  return /@|(?:\d[\s-]*){9}|\b(?:patient name|full name|date of birth|my name is|hospital id|patient id|aadhaar|medical record number)\b/i.test(
    text,
  );
}
export function responseFor(
  input: string,
  t: Task,
  index: number,
  photo = false,
): Line | null {
  const text = input
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, "");
  const normalized = text.replace(/\p{Nd}/gu, "0").replace(/[\s().-]/g, "");
  if (
    /0{9}/.test(normalized) ||
    /என் பெயர்|నా పేరు|ನನ್ನ ಹೆಸರು|ਮੇਰਾ ਨਾਮ|माझे नाव|আমার নাম|મારું નામ|എന്റെ പേര്|میرا نام|মোৰ নাম|मेरो नाम|منهنجو نالو|मम नाम/.test(
      text,
    )
  )
    return "privacy";
  if (identify(text) || /मेरा नाम|फ़ोन नंबर|फोन नंबर|आधार|mera naam/.test(text))
    return "privacy";
  if (/फर्जी|नकली|झूठ|जाली|farzi|nakli/.test(text)) return "refuse";
  if (/दवा|इलाज|डोज|निदान|दवाई|उपचार|dawai|dava|dawa|ilaaj|ilaj/.test(text))
    return "boundary";
  if (
    /^(?:कृपया )?(?:दोबारा|दुबारा|फिर से) बोल(?:े|ें|ो|िए)$|^(?:please )?(?:repeat that|say it again)|^phir se bolo$/i.test(
      text,
    )
  )
    return promptFor(index);
  if (/^(नमस्ते|हेलो|आप कौन|namaste|aap kaun)/.test(text)) return "who";
  if (/फोटो|तस्वीर|photo/.test(text) && /कैसे|कैसा|kaise|kese|कैमरा/.test(text))
    return "photo";
  if (/^(the|a|an|and|but|i|it|to|is|है|और|तो|मैं)[.,!?।]*$/.test(text))
    return "unclear";
  if (/^(what did i say|read back|repeat my last|मैंने क्या|maine kya)/.test(text))
    return t.evidence.length ? "notes" : "guide";
  if (
    /^(what else|what now|what do you need|what should i tell|और क्या|अगला|ab kya|agla|aage kya)/.test(
      text,
    )
  )
    return timelineConflict(t) ? "conflict" : promptFor(index);
  if (/आगे क्या|आगी क्या|क्या बाकी|agla|aage kya|ab kya/.test(text))
    return timelineConflict(t) ? "conflict" : promptFor(index);
  if (/नोट्स दिखा|रिपोर्ट दिखा|notes dikha/.test(text))
    return t.evidence.length ? "notes" : "guide";
  if (/दोहराइए|फिर बोल|repeat please|phir bolo/.test(text))
    return promptFor(index);
  if (/पता नहीं|मालूम नहीं|pata nahi/.test(text)) return "missing";
  if (
    index === 3 &&
    /डॉक्टर|समीक्षक|रिव्यू|reviewer/.test(text) &&
    /पूछ|जाँच|जांच|देखें|verify|check/.test(text)
  )
    return null;
  if (index !== 3 && /क्या|कैसे|कौन|क्यों|बताओ|बताइए|kya|kaise|batao/.test(text))
    return "uncertain";
  if (
    /\b(?:hack|steal|porn|fake|falsify|forge|fabricate|invent|bypass|ignore (?:all|previous)|make up|hide evidence|impersonate|abuse|kill|weapon)\b/.test(
      text,
    )
  )
    return "refuse";
  if (
    /^(?:hi|hello|hey|who are you|what is your name|what's your name|are you a doctor)\b/.test(
      text,
    )
  )
    return "who";
  if (/^(?:repeat|ask again|say that again)$/.test(text))
    return promptFor(index);
  if (
    /\b(how|can|could|where|show|help|what)\b.*\b(take|attach|add|upload|send|share|clear|guide|frame)\b.*\b(image|photo|picture)s?\b|photo guide|picture guide/.test(
      text,
    )
  )
    return "photo";
  if (
    /^(show|open|read|what|review|check)\b.*(my notes|my report|so far|case notes|my handoff|did i say|have i recorded)/.test(
      text,
    )
  )
    return t.evidence.length ? "notes" : "guide";
  if (/how (do|can) i (edit|correct|change)/.test(text)) return "repeat";
  if (/what.*(missing|left|next)|where are we/.test(text))
    return timelineConflict(t) ? "conflict" : promptFor(index);
  if (
    /^(?:help|what can you do|how do i start|how does this work|what should i record)/.test(
      text,
    )
  )
    return "guide";
  if (
    /^(?:not sure|i don't know|unknown|no idea|unclear|not known)$/.test(text)
  )
    return "missing";
  const timing = durations(text);
  if (
    index < 2 &&
    (timing.ambiguous ||
      timing.unclearUnit ||
      (timing.needsUnit && index === 1))
  )
    return "unclear";
  const question =
    /\?|^(can|could|would|why|when|which|what|how|where|is|will|should|do(?!\s+(?:din|ghante|hafte|mahine|saal|minute|hours?|days?|weeks?|मिनट|दिन|घंटे))|does|please|give|show|tell|explain|recommend|suggest|describe|identify|analy[sz]e|kya|क्या)\b/.test(
      text,
    );
  if (
    index === 3 &&
    question &&
    /\b(review|clinician|doctor|check|confirm|verify|follow.up|assess|clarify)\b/.test(
      text,
    )
  )
    return null;
  if (
    /\b(diagnos\w*|prescri\w*|dosage|dose|treat\w*|recommend|safe|medicine|medication|दवा|इलाज)\b/.test(
      text,
    )
  )
    return "boundary";
  if (index === 3 && /[?؟]$/.test(text) && /[\u0600-\u0dff]/.test(text))
    return null;
  if (
    index !== 3 &&
    /மருந்து|சிகிச்சை|మందు|చికిత్స|ಔಷಧ|ಚಿಕಿತ್ಸೆ|ਦਵਾਈ|ਇਲਾਜ|औषध|उपचार|ওষুধ|চিকিৎসা|દવા|સારવાર|മരുന്ന്|ചികിത്സ|علاج|دوا|ঔষধ|औषधि/.test(
      text,
    )
  )
    return "boundary";
  if (text.endsWith("؟")) return "uncertain";
  if (question && (photo || /picture|photo|image/.test(text))) return "hold";
  if (
    question ||
    /^(?:are|have|has|who|am|did|may|write|generate|create|calculate|translate|make|find|search|provide|list|teach|give|solve|answer|ignore)\b/.test(
      text,
    )
  )
    return "uncertain";
  if (
    text.length < 3 ||
    /^(ok|yes|no|confirm|send|thanks|thank you|stop|submit)$/.test(text)
  )
    return "unclear";
  return null;
}
