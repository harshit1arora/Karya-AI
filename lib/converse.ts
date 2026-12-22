import { durations, durationText } from "./duration";
import type { Task } from "./types";
import type { Line } from "./dialogue";
import type { Language } from "./liveVoice";
import lines from "./lines.json";
import indic from "./indic.json";

const fields = [
  [
    "the main concern",
    "when it started",
    "what you observed",
    "your question for the reviewer",
  ],
  ["मुख्य परेशानी", "शुरुआत का समय", "आपने क्या देखा", "डॉक्टर के लिए सवाल"],
  ["मेन प्रॉब्लम", "स्टार्ट टाइम", "ऑब्ज़र्वेशन", "रिव्यू के लिए सवाल"],
];
export function languageOf(s: string, previous: Language = "en"): Language {
  const devanagari = /[अ-ह]/.test(s);
  const latin = /[a-z]/i.test(s);
  if (devanagari)
    return latin ||
      /प्रॉब्लम|फीवर|फ़ीवर|स्टार्ट|चेंज|डेज़?|वीक्स?|आवर्स?|मिनिट्स|रिपोर्ट्स|पेशेंट|पेशेन्ट|टाइमलाइन|ऑब्ज़र्वेशन/.test(
        s,
      )
      ? "mix"
      : "hi";
  if (!latin) return previous === "auto" ? "en" : previous;
  if (
    /\b(kya|bukhaar|khaansi|dard|sardi|thoda|aaj|mujhko|pichle|pichhle|hain|hai|kaise|mujhe|kab|din|nahi|batao|mera|chahiye|kaun|kiya|karo|hindi|raha|tha|thi|phir|dinon|se|pehle|pahle|ghant[ae]|haft[ae]|mahine|saal|dedh|dhai|sawa|saadhe|matlab|aage|baaki|teen|paanch|baje|bukhar|khansi|kal|abhi|sahi|haan|bilkul)\b/i.test(
      s,
    )
  )
    return "mix";
  if (/^(confirm|okay|ok|retry|yes|no|stop|cancel)[.!?]*$/i.test(s.trim()))
    return previous === "auto" ? "en" : previous;
  return "en";
}
export function correction(words: string) {
  const match = words.match(
    /^(?:no[, ]+i meant|i meant|correction|actually|नहीं[, ]+मेरा मतलब|मेरा मतलब|मेर मतलब|सुधार|nahi[, ]+mera matlab|mera matlab)[,: ]+(.+)$/i,
  );
  if (match) return match[1].trim();
  const revised = words.replace(/^(?:no|नहीं|नही|nahi|nahin|गलत)[,ः: ]+/i, "");
  return revised !== words && durations(revised).parts.length === 1
    ? revised
    : "";
}
export function compose(
  key: Line,
  language: Language,
  task: Task,
  index: number,
  input = "",
  pending = "",
  name = "",
) {
  const l = language === "hi" ? 1 : language === "mix" ? 2 : 0;
  const pick = (en: string, hi: string, mix: string) => [en, hi, mix][l];
  const missing = fields[l].filter((_, j) => !task.fields["entry" + j]);
  const saved = fields[l].filter((_, j) => task.fields["entry" + j]);
  const topic = ["concern", "timeline", "observation", "review"][index];
  const next = fields[l][index];
  let text = pick(lines[key], indic[key][0], indic[key][0]),
    generate = false;
  const parsed = durations(pending || input);
  if (
    key === "unclear" &&
    (parsed.needsUnit ||
      parsed.ambiguous ||
      parsed.partial ||
      parsed.parts.length > 1)
  ) {
    text = pick(
      "Please repeat the duration with a number and unit, like hours or days.",
      "कितनी देर से? संख्या के साथ मिनट, घंटे या दिन भी बताइए।",
      "ड्यूरेशन फिर से बताइए। नंबर के साथ मिनट, घंटे या दिन भी बोलें।",
    );
  } else if (key === "confirm" && pending) {
    const note = pending.trim().replace(/[.!।]+$/, "");
    text =
      note.length > 105
        ? pick(
            "Check the full transcript below. Say confirm or retry.",
            "नीचे पूरी बात पढ़ लें। सही है तो कन्फर्म बोलें, नहीं तो दोबारा।",
            "ट्रांसक्रिप्ट चेक कर लें। कन्फर्म या रीट्राई बोलें।",
          )
        : pick(
            "“" + note + "”. Is that right?",
            "“" + note + "”। मैंने सही सुना?",
            "“" + note + "”। सही है ना?",
          );
    if (!parsed.ambiguous && parsed.parts.length === 1 && note.length <= 85) {
      const amount = durationText(parsed.parts[0], language);
      text = pick(
        "“" + note + "”. Did I get that right?",
        note.length < 14
          ? "“" + note + "”, यानी " + amount + "। सही है?"
          : "“" + note + "”। ठीक सुना?",
        "“" + note + "”। सही सुना मैंने?",
      );
    }
  } else if (key === "who")
    text = pick(
      "Hi, I'm " + name + ". Want to talk through " + next + "?",
      "नमस्ते, मेरा नाम " +
        (name === "Mira" ? "मीरा" : "अरिन") +
        " है। चलिए, " +
        next +
        " के बारे में बात करें।",
      "हाय, मैं " +
        (name === "Mira" ? "मीरा" : "अरिन") +
        " हूँ। चलिए, " +
        next +
        " से स्टार्ट करें।",
    );
  else if (
    key === "notes" &&
    /last|did i say|read back|आखिरी|मैंने क्या|maine kya/i.test(input)
  ) {
    const source = task.evidence
      .filter((e) => e.transcript && !e.supersededBy)
      .at(-1)?.transcript;
    if (source && source.length < 140)
      text = pick(
        "Your last confirmed note was “" + source + "”.",
        "आपने पिछली बार ये दर्ज किया था, “" + source + "”।",
        "आपका लास्ट कन्फर्म नोट था, “" + source + "”।",
      );
  } else if (key === "notes")
    text = pick(
      "We have " + saved.join(", ") + ".",
      "अभी तक ये दर्ज हुआ है, " + saved.join(", ") + "।",
      "केस नोट्स में ये सेव है, " + saved.join(", ") + "।",
    );
  else if (key === "photo")
    text = pick(
      "Tap the camera beside the mic. Keep names out of frame. Want to try it?",
      "माइक के पास कैमरा दबाएँ। नाम या चेहरा फ़ोटो में न आए।",
      "माइक के पास कैमरा टैप करें। नेम और फेस फ़्रेम से बाहर रखें।",
    );
  else if (key === "attached")
    text = pick(
      "The photo is clear enough to attach. What should I record with it?",
      "फ़ोटो मिल गई। इसके साथ क्या लिखें?",
      "फ़ोटो मिल गई। इसके साथ क्या नोट करें?",
    );
  else if (key === "repeat")
    text = pick(
      "Open Case notes and choose Edit beside the detail you want to change.",
      "केस नोट्स में जिस बात को बदलना है, उसके पास एडिट चुनें।",
      "केस नोट्स खोलें, फिर एडिट पर टैप करें।",
    );
  else if (
    key === "guide" ||
    key === "missing" ||
    (input &&
      /left|missing|remaining|बाकी|baaki|baki/i.test(input) &&
      !["boundary", "refuse", "privacy", "conflict", "hold"].includes(key))
  ) {
    text = pick(
      "We still need " + missing.join(", ") + ".",
      "अभी ये बातें बाकी हैं, " + missing.join(", ") + "।",
      "अभी ये डिटेल्स पेंडिंग हैं, " + missing.join(", ") + "।",
    );
  } else if (
    input &&
    next &&
    [
      "hello",
      "brief",
      "time",
      "timeBrief",
      "observe",
      "observeBrief",
      "ask",
      "uncertain",
    ].includes(key) &&
    /next|what else|what now|tell you|need from me|आगे|अगला|ab kya|aage|agla|और क्या/i.test(
      input,
    )
  ) {
    generate = true;
    text = pick(
      "Let's talk about " + next + ".",
      "अगली बात है, " + next + "।",
      "अब " + next + " पर बात करते हैं।",
    );
  } else if (l === 2) {
    const mixed: Partial<Record<Line, string>> = {
      hello: "हाय डॉक्टर। आज क्या प्रॉब्लम नोट करनी है?",
      brief: "मेन प्रॉब्लम क्या है?",
      time: "ओके, ये कब स्टार्ट हुआ? तब से क्या चेंज हुआ है?",
      timeBrief: "ये कब स्टार्ट हुआ?",
      observe: "आपने क्या नोटिस किया? चाहें तो फ़ोटो भी शेयर करें।",
      observeBrief: "क्या नोटिस किया?",
      ask: "रिव्यू करने वाले डॉक्टर से क्या पूछना है?",
      review: "सेंड करने से पहले एक बार नोट्स चेक कर लें।",
      unclear: "सॉरी, आवाज़ क्लियर नहीं थी। फिर से बोलेंगे?",
      boundary: "ट्रीटमेंट का फ़ैसला डॉक्टर करेंगे। मेरा काम सिर्फ़ नोट्स बनाना है।",
      conflict: "दो टाइम अलग हैं। एक बार टाइमलाइन चेक कर लें।",
      uncertain: "मुझे पक्का नहीं पता। केस नोट्स या फ़ोटो के बारे में पूछ सकते हैं।",
    };
    text = mixed[key] ?? text;
  }
  if (language === "en" && key === "hello" && !input)
    text = "Hi, doctor. What would you like to note down today?";
  if (language === "en" && key === "time" && !input)
    text = "When did it start? Has anything changed since then?";
  if (input === "after-confirm") {
    if (key === "observe" || key === "observeBrief") {
      const timing = durations(String(task.fields.entry1?.value ?? ""));
      const amount =
        !timing.ambiguous && timing.parts.length === 1
          ? durationText(timing.parts[0], language)
          : "";
      text = amount
        ? pick(
            "Got it, " + amount + ". What did you notice?",
            "ठीक है, " + amount + "। आपने क्या देखा?",
            "ओके, " + amount + "। आपने क्या नोटिस किया?",
          )
        : pick(
            "Thanks. What did you observe?",
            "अच्छा, आपने क्या देखा?",
            "ओके, क्या नोटिस किया?",
          );
    } else if (key === "time" || key === "timeBrief") {
      text = pick(
        "When did you first notice it?",
        "ये पहली बार कब महसूस हुआ?",
        "ये कब से हो रहा है?",
      );
    } else if (key === "ask") {
      text = pick(
        "What would you like the clinician to check?",
        "डॉक्टर से क्या जाँचने को कहें?",
        "डॉक्टर से क्या चेक करवाना है?",
      );
    }
  }
  return { text, topic: generate ? topic : undefined };
}
