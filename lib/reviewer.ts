export function isReviewer(verifiedEmail?: string, configured?: string) {
  const emails = (configured ?? "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return !!verifiedEmail && emails.includes(verifiedEmail.toLowerCase());
}
