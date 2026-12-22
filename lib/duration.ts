// Recognition is separate from the original worker transcript. Never replace evidence.
const weights = [1, 60, 3600, 86400, 604800, 1, 12];
const labels = ["second", "minute", "hour", "day", "week", "month", "year"];
const hindi = ["सेकंड", "मिनट", "घंटे", "दिन", "हफ़्ते", "महीने", "साल"];
const units = new Map<string, number>();
[
  "second seconds sec secs सेकंड सेकेंड सेकण्ड",
  "minute minutes min mins நிமிடம் நிமிடங்கள் నిమిషం నిమిషాలు ನಿಮಿಷ ನಿಮಿಷಗಳು ਮਿੰਟ মিনিট મિનિટ മിനിറ്റ് منٹ منٽ मिनेट निमेषाः मिनट मिनिट मिनित मिनटों मिनट्स मिनिट्स minat minut minit",
  "hour hours hr hrs மணி மணிநேரம் நேரம் గంట గంటలు ಗಂಟೆ ಗಂಟೆಗಳು ਘੰਟਾ ਘੰਟੇ तास ঘণ্টা ઘંટા કલાક മണിക്കൂർ گھنٹے گھنٹہ घण्टा घण्टाद्वयम् ڪلاڪ घंटा घण्टा घंटे घण्टे घण्टो घंटो घंटों घन्टे घण्टों घन्टा गन्टा गन्टे गन्ता गंता गंते गंटे गनते आवर आवर्स ghanta ghante ghanton ghantey gante",
  "day days நாள் நாட்கள் நாட்களாக రోజు రోజులు రోజులుగా ದಿನ ದಿನಗಳು ದಿನಗಳಿಂದ ਦਿਨ दिवस दिवसांपासून দিন દિવસ ദിവസം ദിവസമായി دن ڏينهن दिनम् दिनानि दिन दिनों दिनो डे डेज डेज़ din dino dinon",
  "week weeks வாரம் வாரங்கள் వారం వారాలు ವಾರ ವಾರಗಳು ਹਫ਼ਤੇ आठवडे সপ্তাহ અઠવાડિયા ആഴ്ച ہفتے हप्ता هفتا सप्ताहाः wk wks हफ्ता हफ्ते हफ़्ते हफ़्ता हफ़्तों हफ्तों सप्ताह वीक वीक्स hafta hafte haftay hafton saptah",
  "month months மாதம் மாதங்கள் నెల నెలలు ತಿಂಗಳು ತಿಂಗಳುಗಳು ਮਹੀਨੇ महिने महिना মাস મહિનો મહિના മാസം മാസങ്ങൾ ماہ مہینے مهينا मासाः महीना महीने महीनों माह mahina mahine maheene",
  "year years yr yrs ஆண்டு ஆண்டுகள் வருடம் வருடங்கள் సంవత్సరం సంవత్సరాలు ವರ್ಷ ವರ್ಷಗಳು ਸਾਲ वर्षे বছর বছৰ વર્ષ വർഷം سال वर्षाणि साल वर्ष saal",
].forEach((v, i) =>
  v.split(" ").forEach((k) => units.set(k.normalize("NFC"), i)),
);
const values = new Map<string, number>();
function sequence(words: string, start = 0, step = 1) {
  words
    .split(" ")
    .forEach((w, i) =>
      w
        .split("/")
        .forEach((x) => values.set(x.normalize("NFC"), start + i * step)),
    );
}
sequence(
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
);
sequence("twenty thirty forty fifty sixty seventy eighty ninety", 20, 10);
sequence(
  "शून्य/जीरो/ज़ीरो एक दो तीन चार पांच/पाँच/पाच छह/छः/छे सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह/पन्द्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्नासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे सौ",
);
sequence(
  "shunya ek/aik do teen/tin chaar/char paanch/panch chhe/chhah/che saat aath/ath nau das gyarah barah/baarah terah chaudah pandrah/pandra solah satrah atharah unnis bees/bis ikkis bais teis chaubis pachis/pachchis",
);
sequence(
  "tees/tis chaalis/chalis pachas/pachaas saath sattar assi nabbe sau",
  30,
  10,
);

sequence("पैंतालिस/paintalis/paintalees", 45);
sequence("ज़ीरो वन टू थ्री फोर फाइव सिक्स सेवन एट नाइन टेन इलेवन ट्वेल्व");
for (const row of [
  "ஆறு ஏழு எட்டு ஒன்பது பத்து",
  "ఆరు ఏడు ఎనిమిది తొమ్మిది పది",
  "ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು",
  "ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ ਦਸ",
  "सहा सात आठ नऊ दहा",
  "ছয়/ছয় সাত/সাতটা আট/আঠ নয়/নয়/ন দহ/দশ",
  "છ સાત આઠ નવ દસ",
  "ആറ് ഏഴ് എട്ട് ഒമ്പത് പത്ത്",
  "چھ سات آٹھ نو دس",
  "छ सात आठ नौ दस",
  "ڇهه ست اٺ نو ڏهه",
  "षट् सप्त अष्ट नव दश",
])
  sequence(row, 6);
sequence("a/an", 1);
for (const words of [
  "ஒன்று/ஒரு இரண்டு/இரு மூன்று நான்கு ஐந்து",
  "ఒకటి/ఒక రెండు మూడు నాలుగు ఐదు",
  "ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು",
  "ਇੱਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ",
  "एक दोन तीन चार पाच",
  "এক দুই/দু তিন/তিনি চার/চাৰি পাঁচ",
  "એક બે ત્રણ ચાર પાંચ",
  "ഒരു രണ്ട് മൂന്ന് നാല് അഞ്ച്",
  "ایک دو تین چار پانچ",
  "एक दुई तीन चार पाँच",
  "هڪ ٻه ٽي چار پنج",
  "एकम् द्वे त्रीणि चत्वारि पञ्च",
])
  sequence(words, 1);
sequence("आधा/आधे/aadha/adha/aadhe/half", 0.5);
sequence("सवा/sava/sawa", 1.25);
sequence("डेढ़/डेढ/dedh/derh", 1.5);
sequence("ढाई/dhai", 2.5);
const num = (s: string) =>
  /^\d+(?:\.\d+)?$/.test(s) ? Number(s) : values.get(s);
export type Duration = { amount: number; unit: number };
export function durationText(d: Duration, lang: string) {
  const { amount: n, unit: u } = d;
  return (
    n +
    " " +
    (lang === "en"
      ? labels[u] + (n === 1 ? "" : "s")
      : n === 1
        ? ["सेकंड", "मिनट", "घंटा", "दिन", "हफ़्ता", "महीना", "साल"][u]
        : hindi[u])
  );
}
export function durations(raw: string) {
  const s = raw
    .normalize("NFC")
    .toLowerCase()
    .replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/gu, (d) =>
      String((d.charCodeAt(0) & 15) - 6),
    )
    .replace(/[٠-٩۰-۹]/gu, (d) => String(d.charCodeAt(0) & 15))
    .replace(
      /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -](one|two|three|four|five|six|seven|eight|nine)\b/g,
      (_, a, b) => String(values.get(a)! + values.get(b)!),
    )
    .replace(
      /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+) and (?:a )?quarter\b/g,
      (_, x) => String(Number(num(x)) + 0.25),
    )
    .replace(/\b(?:a )?quarter of an hour\b/g, "0.25 hour")
    .replace(/\bhalf an?\b/g, "half")
    .replace(/(\d)\s*[-–]\s*(?=[a-z])/g, "$1 ")
    .replace(
      /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+) and a half\b/g,
      (_, x) => String(Number(num(x)) + 0.5),
    )
    .replace(/(\d+)\s*(?:point|दशमलव)\s*(\d+)/g, "$1.$2");
  const tokens = s.match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+|[-–/,:]/gu) ?? [];
  const parts: Duration[] = [];
  let ambiguous = false,
    last = -1;
  for (let j = 1; j < tokens.length; j++) {
    const unit = units.get(tokens[j]);
    if (unit === undefined) continue;
    let i = j - 1,
      n = num(tokens[i]);
    if (n === undefined) continue;
    if (tokens[i] === "a" && tokens[i - 1] === "twice") continue;
    if (tokens[i] === "do" && /^(?:how|what|when|why)$/.test(tokens[i - 1]))
      continue;
    if (
      tokens[i] === "half" &&
      tokens[i - 1] === "and" &&
      num(tokens[i - 2]) !== undefined
    ) {
      n += num(tokens[i - 2])!;
      i -= 2;
    }
    const pre = tokens[i - 1];
    if (
      [
        "साढ़े",
        "साढे",
        "साढ़ी",
        "साड़े",
        "साडे",
        "saadhe",
        "sadhe",
        "saade",
        "sade",
        "saadhey",
      ].includes(pre)
    ) {
      n += 0.5;
      i--;
    } else if (["सवा", "sava", "sawa"].includes(pre)) {
      n += 0.25;
      i--;
    } else if (["पौने", "paune", "pauney"].includes(pre)) {
      n -= 0.25;
      i--;
    } else if (
      [
        "point",
        "दशमलव",
        "hundred",
        "सौ",
        "thousand",
        "हजार",
        "minus",
        "negative",
      ].includes(pre) ||
      num(pre) !== undefined ||
      ([
        "-",
        "–",
        "/",
        "to",
        "or",
        "या",
        "से",
        "देखि",
        "முதல்",
        "నుంచి",
        "ರಿಂದ",
        "ਤੋਂ",
        "ਤੇ",
        "ते",
        "থেকে",
        "થી",
        "മുതൽ",
        "سے",
        "کان",
        ":",
        ",",
      ].includes(pre) &&
        num(tokens[i - 2]) !== undefined)
    )
      ambiguous = true;
    if (!Number.isFinite(n) || n < 0 || n > 1e6) {
      ambiguous = true;
      continue;
    }
    const previous = parts.at(-1);
    if (
      previous &&
      previous.unit > unit &&
      previous.unit <= 4 &&
      i - last <= 2 &&
      (i - last === 1 ||
        [
          "and",
          "और",
          "aur",
          "மற்றும்",
          "మరియు",
          "ಮತ್ತು",
          "ਅਤੇ",
          "आणि",
          "এবং",
          "અને",
          "और",
          "اور",
          "আৰু",
          "र",
          "۽",
          "च",
          ",",
        ].includes(tokens[last + 1]))
    ) {
      previous.amount =
        (previous.amount * weights[previous.unit]) / weights[unit] + n;
      previous.unit = unit;
    } else parts.push({ amount: n, unit });
    last = j;
  }
  const bare = tokens.filter(
    (w) => !["से", "पहले", "ago", "pehle", "se", "since", "for"].includes(w),
  );
  const needsUnit =
    parts.length === 0 &&
    bare.length > 0 &&
    bare.every(
      (w) =>
        num(w) !== undefined ||
        ["साढ़े", "सवा", "saadhe", "-", "to", "or", "या"].includes(w),
    );
  // Ask for a repeat when only a unit or only a quantity survived ASR.
  const partial =
    parts.length === 0 &&
    (bare.some((t) => units.has(t)) ||
      (tokens.some(
        (t) => num(t) !== undefined && t !== "a" && t !== "an" && t !== "do",
      ) &&
        tokens.some((t) =>
          ["पहले", "पहली", "से", "ago", "pehle", "se", "since", "for"].includes(
            t,
          ),
        )));
  const unclearUnit = bare.some(
    (w, j) =>
      num(w) !== undefined &&
      /^(?:देसी|देसे|देशे|हबते|हवते|गनते|अडे|अगन्ते|देन)$/.test(bare[j + 1]),
  );
  return {
    parts,
    ambiguous,
    needsUnit,
    unclearUnit,
    partial: partial || (unclearUnit && parts.length === 0),
  };
}
export function conflictBetween(a: string, b: string) {
  const x = durations(a),
    y = durations(b);
  if (x.ambiguous || y.ambiguous) return true;
  if (x.parts.length !== 1 || y.parts.length !== 1) return false;
  const [m, n] = [x.parts[0], y.parts[0]];
  return (
    m.unit < 5 === n.unit < 5 &&
    Math.abs(m.amount * weights[m.unit] - n.amount * weights[n.unit]) > 1e-6
  );
}
