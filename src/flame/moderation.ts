/**
 * Foul Language Guard
 * Strictly detects genuine foul language (profanity, curse words, and severe slurs)
 * so opusAi only ends and locks a chat when the user uses foul language.
 */

const FOUL_LANGUAGE_PATTERNS: RegExp[] = [
  // Explicit profanity & curse words (strict word boundaries, avoiding innocent/medical/proper-noun false positives)
  /\b(?:f+[\W_]*u+[\W_]*c+[\W_]*k+(?:er|ers|ing|ed|s|face|head|wit|off)?|m+o+t+h+e+r+f+u+c+k+(?:er|ers|ing)?|b+u+l+l+s+h+i+t+(?:s|ting|ted)?|h+o+r+s+e+s+h+i+t+|d+i+p+s+h+i+t+s?|a+p+e+s+h+i+t+|b+a+t+s+h+i+t+|s+h+i+t+(?:s|ty|ting|head|face|stain|hole|show)?|b+i+t+c+h+(?:es|ing|y)?|a+s+s+h+o+l+e+s?|a+s+s+h+a+t+s?|d+u+m+b+a+s+s+(?:es)?|j+a+c+k+a+s+s+(?:es)?|d+o+u+c+h+e+b+a+g+s?|c+u+n+t+s?|d+i+c+k+(?:head|heads|wad|wads|sucker|suckers)|c+o+c+k+s*u+c+k+(?:er|ers|ing)?|w+h+o+r+e+s?|s+l+u+t+s?|b+a+s+t+a+r+d+s?|t+w+a+t+s?|w+a+n+k+e+r+s?|b+o+l+l+o+c+k+s?)\b/i,
  // Common censored / leetspeak profanity variants
  /\b(?:f[\W_]*\*+[\W_]*(?:c+[\W_]*)?k|f[\W_]*u+[\W_]*k+(?:ing|ed|er|s)?|s[\W_]*h[\W_]*[\*1!]+[\W_]*t+(?:s|ty)?|b[\W_]*[\*1!]+[\W_]*t+c+h+(?:es)?|a[\W_]*s+[\W_]*s+[\W_]*h+[\W_]*[0o]+[\W_]*l+[\W_]*e+s?|s+t+f+u|g+t+f+o)\b/i,
  // Severe racial, ethnic, LGBTQ+, or ableist slurs
  /\b(?:n+[\W_]*[i1!]+[\W_]*g+[\W_]*g+[\W_]*(?:a|er|ers|as)|f+a+g+g*(?:o|0)?t+s?|r+e+t+a+r+d+(?:ed|s)?|k+i+k+e+s?|s+p+i+c+s?|c+h+i+n+k+s?|t+r+a+n+n+(?:y|ies)|w+e+t+b+a+c+k+s?)\b/i,
];

export function containsInappropriateLanguage(text: string): boolean {
  const normalized = (text || "").trim();
  if (!normalized) return false;
  return FOUL_LANGUAGE_PATTERNS.some((pattern) => pattern.test(normalized));
}

export const ENDED_CHAT_KIND_NOTICE =
  "I want to keep every conversation kind and respectful for everyone. Because foul language was used here, I have ended and locked this chat right away. You are always welcome to start a fresh chat whenever you are ready, and I will gladly help you warmly and kindly.";
