export const professions = [
  "Doctor",
  "Plumber",
  "Electrician",
  "Maintenance technician",
  "Site inspector",
  "Field operator",
  "Other field work",
] as const;
export type Profession = (typeof professions)[number];
export const questions = [
  {
    key: "profession",
    title: "What do you do?",
    hint: "This sets the kind of work your companion helps you record.",
    choices: professions,
  },
  {
    key: "ageBand",
    title: "What’s your age group?",
    hint: "We use a broad range for display preferences. No date of birth needed.",
    choices: ["Under 18", "18–34", "35–54", "55 or older", "Prefer not to say"],
  },
  {
    key: "character",
    title: "Who would you like to work with?",
    hint: "Meet your voice companion. You can switch at any time.",
    choices: ["Mira", "Arin"],
  },
  {
    key: "voice",
    title: "Which voice feels right?",
    hint: "Listen to a short sample before you decide.",
    choices: ["Zira", "Mark", "David"],
  },
  {
    key: "guidance",
    title: "How should I guide you?",
    hint: "Choose how much detail you want to hear.",
    choices: ["Guide me step by step", "Keep it brief"],
  },
] as const;
export type Profile = Record<(typeof questions)[number]["key"], string> & {
  displayName?: string;
  language: string;
  input: string;
};
export const completeProfile = (p?: Partial<Profile> | null) =>
  !!p &&
  questions.every((q) =>
    (q.choices as readonly string[]).includes(p[q.key] ?? ""),
  );
export function professionOf(value: string): Profession {
  return professions.find((p) => p === value) ?? "Other field work";
}
export function answers(data: FormData): Profile {
  const entries = questions.map((q) => {
    const answer = String(data.get(q.key) ?? "");
    if (!(q.choices as readonly string[]).includes(answer))
      throw Error("Choose a valid answer for " + q.title);
    return [q.key, answer];
  });
  const language = String(data.get("language") || "English"),
    input = String(data.get("input") || "Speak a note");
  if (
    !["English", "Hindi", "Tamil", "Telugu"].includes(language) ||
    !["Speak a note", "Type a note"].includes(input)
  )
    throw Error("Invalid preferences");
  return { ...Object.fromEntries(entries), language, input } as Profile;
}
