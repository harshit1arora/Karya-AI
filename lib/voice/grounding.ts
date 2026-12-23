import { normalizeDigits, wordsToNumbers } from "../nlu";

// Match a complete contiguous span. Keep signs, decimal points and ID separators.
function plain(text:string) {
  return wordsToNumbers(normalizeDigits(text.normalize("NFC").toLowerCase()))
    .replace(/[.!?।]+(?=\s|$)/gu," ")
    .replace(/[,،;:!?।"'“”‘’()]/gu," ").replace(/\s+/g," ").trim();
}
export function quoteIsGrounded(quote:string, transcript:string) {
  const q=plain(quote);
  return !!q && (" "+plain(transcript)+" ").includes(" "+q+" ");
}
export function quotedNumber(quote:string,n:number) {
  return (plain(quote).match(/(?<![\p{L}\d.+-])[+-]?(?:\d*\.)?\d+(?![\d.])/gu)??[]).some(x=>Number(x)===n);
}
