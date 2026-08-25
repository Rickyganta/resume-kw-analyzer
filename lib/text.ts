import {
  DISPLAY_NAMES,
  GENERIC_WORDS,
  ROLE_LOOKUP,
  TECH_LOOKUP,
  TECH_TERMS,
} from "./catalogs";
import type { ParsedResume } from "./types";

export function countPhrase(text: string, phrase: string): number {
  if (!text || !phrase.trim()) return 0;
  const re = phraseRegex(phrase.trim());
  return (text.match(re) || []).length;
}

export function phraseRegex(phrase: string): RegExp {
  const escaped = phrase.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, "gi");
}

export function stripToken(token: string): string {
  let text = (token || "").replace(/\s+/g, " ").trim();
  text = text.replace(/^(?:and|or|with|including|include)\s+/i, "");
  return text.replace(/^[\s.:;,()[\]{}•*-]+|[\s.:;,()[\]{}•*-]+$/g, "");
}

export function parseKeywordList(raw: string): string[] {
  if (!raw.trim()) return [];
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const part of raw.split(",")) {
    const phrase = part.replace(/\s+/g, " ").trim();
    if (!phrase) continue;
    const key = phrase.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    keywords.push(phrase);
  }
  return keywords;
}

export function catalogHits(text: string, catalog: string[]): [string, number][] {
  if (!text) return [];
  let masked = text;
  const hits: [string, number][] = [];
  for (const term of catalog) {
    const n = countPhrase(masked, term);
    if (!n) continue;
    hits.push([term, n]);
    masked = masked.replace(phraseRegex(term), (m) => " ".repeat(m.length));
  }
  return hits;
}

export function splitSkillTokens(text: string): string[] {
  if (!text) return [];
  const tokens: string[] = [];
  for (const chunk of text.split(/[,;|•·\n]+/)) {
    let phrase = stripToken(chunk);
    phrase = phrase.replace(/^\(?\d+\)?\s*/, "");
    if (phrase.length > 1 && phrase.length <= 40) tokens.push(phrase);
  }
  return tokens;
}

export function isTechnicalToken(token: string): boolean {
  const text = stripToken(token);
  if (text.length < 2 || text.length > 40) return false;
  const lower = text.toLowerCase();
  if (GENERIC_WORDS.has(lower) || ROLE_LOOKUP[lower]) return false;
  if (TECH_LOOKUP[lower]) return true;
  if (/^[A-Z]{2,6}$/.test(text)) return true;
  if (/[+#]/.test(text) || /\d/.test(text)) return true;
  if (text.startsWith(".") || /\.[A-Za-z]/.test(text)) return true;
  if (/(?:js|sql|db|api|cloud|stack|boot)$/.test(lower)) return true;
  if (/[a-z][A-Z]/.test(text)) return true;
  return false;
}

export function displayTerm(term: string): string {
  const known = TECH_LOOKUP[term.toLowerCase()];
  if (!known) return term;
  return DISPLAY_NAMES[known.toLowerCase()] || (known === known.toLowerCase() ? titleCase(known) : known);
}

export function combinedEnvironments(parsed: ParsedResume): string {
  return parsed.experiences.map((exp) => exp.environment || "").join("\n");
}

export function extractKeywordsFromResume(parsed: ParsedResume, limit = 80): string[] {
  return suggestKeywords(parsed, limit);
}

export function suggestKeywords(parsed: ParsedResume, limit = 40): string[] {
  const counts = new Map<string, number>();
  const display = new Map<string, string>();
  for (const [term, n] of catalogHits(parsed.fullText, TECH_TERMS)) {
    const key = term.toLowerCase();
    counts.set(key, (counts.get(key) || 0) + n);
    display.set(key, displayTerm(term));
  }
  const envText = combinedEnvironments(parsed);
  for (const token of [...splitSkillTokens(parsed.skills), ...splitSkillTokens(envText)]) {
    const cleaned = stripToken(token);
    const key = cleaned.toLowerCase();
    if (!isTechnicalToken(cleaned) || counts.has(key)) continue;
    const n = countPhrase(parsed.fullText, cleaned);
    counts.set(key, Math.max(n, 1));
    display.set(key, TECH_LOOKUP[key] ? displayTerm(cleaned) : cleaned);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([key]) => display.get(key) || key);
}

function titleCase(value: string): string {
  return value.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1));
}
