import type { Corpus, FrequencyRow, JdMatch, ParsedResume, RecommendationSet, AnalysisResult } from "./types";
import { GENERIC_WORDS, ROLE_TERMS, TECH_LOOKUP, TECH_TERMS } from "./catalogs";
import {
  catalogHits,
  combinedEnvironments,
  countPhrase,
  displayTerm,
  extractKeywordsFromResume,
  isTechnicalToken,
  parseKeywordList,
  phraseRegex,
  splitSkillTokens,
  stripToken,
  suggestKeywords,
} from "./text";

export const COVERAGE_WEIGHT = 70;
export const FREQUENCY_WEIGHT = 20;
export const PLACEMENT_WEIGHT = 10;

export const REC_GROUPS: [string, string, string][] = [
  ["missing_jd", "Missing JD terms", "In the job description, not in the resume."],
  ["environment_only", "Environment only", "In Environment / Tech Stack, missing from Summary and experience bullets."],
  ["skills_not_in_experience", "Skills not backed by experience", "In Skills, but not in experience bullets or Environment."],
  ["underused_jd", "Underused JD terms", "In the JD and resume, but only once."],
  ["summary_not_in_experience", "Summary not backed by experience", "In Summary without a matching experience bullet."],
  ["experience_missing_environment", "Strong in experience, missing from Environment", "Used often in bullets, never on an Environment line."],
  ["experience_missing_skills", "In experience, missing from Skills", "In job bullets but absent from Skills and Environment."],
  ["not_in_resume", "Tracked terms not in the resume", "You asked to track these, but they do not appear."],
];

export function buildFrequencyRows(parsed: ParsedResume, keywords: string[]): FrequencyRow[] {
  return keywords.map((keyword) => {
    const experiences = parsed.experiences.map((exp) => countPhrase(exp.body || "", keyword));
    const environments = parsed.experiences.map((exp) => countPhrase(exp.environment || "", keyword));
    const allEnvironments = environments.reduce((a, b) => a + b, 0);
    return {
      keyword,
      summary: countPhrase(parsed.summary, keyword),
      experiences,
      environments,
      allEnvironments,
      skills: countPhrase(parsed.skills, keyword),
      total: countPhrase(parsed.fullText, keyword),
      years: estimateKeywordYears(parsed, keyword),
    };
  });
}

/** Union of dated jobs where the keyword appears in that job's body or Environment. */
export function estimateKeywordYears(parsed: ParsedResume, keyword: string): number | null {
  const intervals: { start: Date; end: Date }[] = [];
  for (const exp of parsed.experiences) {
    if (!exp.start || !exp.end) continue;
    const inJob =
      countPhrase(exp.body || "", keyword) > 0 || countPhrase(exp.environment || "", keyword) > 0;
    if (!inJob) continue;
    intervals.push({ start: exp.start, end: exp.end });
  }
  if (!intervals.length) return null;
  return round1(unionYears(intervals));
}

function unionYears(intervals: { start: Date; end: Date }[]): number {
  const sorted = [...intervals].sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: { start: Date; end: Date }[] = [];
  for (const next of sorted) {
    const last = merged[merged.length - 1];
    if (!last || next.start > last.end) {
      merged.push({ start: next.start, end: next.end });
      continue;
    }
    if (next.end > last.end) last.end = next.end;
  }
  const ms = merged.reduce((sum, span) => sum + Math.max(0, span.end.getTime() - span.start.getTime()), 0);
  return ms / (1000 * 60 * 60 * 24 * 365.25);
}

export function extractJdKeywords(jdText: string, limit = 40): string[] {
  if (!jdText.trim()) return [];
  const found: string[] = [];
  const seen = new Set<string>();

  const add = (phrase: string, role = false) => {
    phrase = stripToken(phrase);
    const key = phrase.toLowerCase();
    if (!key || seen.has(key) || GENERIC_WORDS.has(key)) return;
    if (!role && !isTechnicalToken(phrase) && !TECH_LOOKUP[key]) return;
    seen.add(key);
    if (role) found.push(titleCase(phrase));
    else if (TECH_LOOKUP[key]) found.push(displayTerm(phrase));
    else found.push(phrase);
  };

  for (const [term] of catalogHits(jdText, TECH_TERMS)) add(term);

  let leftoverRoles = jdText;
  for (const term of [...ROLE_TERMS].sort((a, b) => b.length - a.length)) {
    if (countPhrase(leftoverRoles, term)) {
      add(term, true);
      leftoverRoles = leftoverRoles.replace(phraseRegex(term), " ");
    }
  }

  let leftover = jdText;
  for (const phrase of found) leftover = leftover.replace(phraseRegex(phrase), " ");
  const tokens = leftover.match(/[.A-Za-z][A-Za-z0-9+#./-]{0,30}/g) || [];
  for (const token of tokens) {
    const cleaned = stripToken(token);
    if (isTechnicalToken(cleaned)) add(cleaned);
  }
  for (const token of splitSkillTokens(jdText)) add(token);
  return found.slice(0, limit);
}

export function matchJobDescription(parsed: ParsedResume, jdText: string): JdMatch {
  const jdKeywords = extractJdKeywords(jdText);
  const allEnv = combinedEnvironments(parsed);
  const matched: string[] = [];
  const missing: string[] = [];
  const underused: string[] = [];
  const notPlaced: string[] = [];
  let freqHits = 0;
  let placementHits = 0;

  for (const keyword of jdKeywords) {
    const total = countPhrase(parsed.fullText, keyword);
    if (total <= 0) {
      missing.push(keyword);
      continue;
    }
    matched.push(keyword);
    if (total >= 2) freqHits += 1;
    else underused.push(keyword);
    if (countPhrase(parsed.summary, keyword) || countPhrase(allEnv, keyword)) placementHits += 1;
    else notPlaced.push(keyword);
  }

  const n = jdKeywords.length;
  let coverage = 0;
  let frequency = 0;
  let placement = 0;
  let score: number | null = null;
  if (n > 0) {
    coverage = round1((COVERAGE_WEIGHT * matched.length) / n);
    frequency = round1((FREQUENCY_WEIGHT * freqHits) / n);
    placement = round1((PLACEMENT_WEIGHT * placementHits) / n);
    score = Math.round(Math.min(100, Math.max(0, coverage + frequency + placement)));
  }
  return { jdKeywords, matched, missing, underused, notPlaced, score, parts: { coverage, frequency, placement } };
}

export function planNinety(match: JdMatch) {
  const total = match.jdKeywords.length;
  const score = match.score ?? 0;
  const missing = match.missing || [];
  const underused = match.underused || [];
  const notPlaced = match.notPlaced || [];
  const matched = match.matched.length;
  const usedTwice = Math.max(0, matched - underused.length);
  const wellPlaced = Math.max(0, matched - notPlaced.length);
  return {
    need: Math.max(0, 90 - score),
    already: score >= 90,
    total,
    matched,
    usedTwice,
    wellPlaced,
    missing,
    underused,
    notPlaced,
  };
}

export function buildRecommendations(
  parsed: ParsedResume,
  rows: FrequencyRow[],
  jdMatch: JdMatch | null,
): RecommendationSet {
  const groups: Record<string, string[]> = {};
  for (const [key] of REC_GROUPS) groups[key] = [];
  const notes: string[] = [];
  const seen = new Set<string>();
  const add = (group: string, text: string) => {
    if (!seen.has(text)) {
      seen.add(text);
      groups[group].push(text);
    }
  };

  if (jdMatch) {
    for (const keyword of jdMatch.missing) add("missing_jd", `${keyword} is in the JD but missing from the resume.`);
    for (const keyword of jdMatch.underused) {
      add(
        "underused_jd",
        `${keyword} is in the JD but appears only 1 time. Repeat it in Summary and at least one experience bullet.`,
      );
    }
  }

  if (!rows.length) {
    if (!Object.values(groups).some((g) => g.length)) {
      notes.push("No keywords to score. Enter tools or upload a resume with a Skills section.");
    }
    return { groups, notes };
  }

  const jdMissing = new Set((jdMatch?.missing || []).map((k) => k.toLowerCase()));
  for (const row of rows) {
    const bodyOnly = row.experiences.reduce((a, b) => a + b, 0);
    if (row.total === 0) {
      if (!jdMissing.has(row.keyword.toLowerCase())) add("not_in_resume", `${row.keyword} does not appear in the resume.`);
      continue;
    }
    const envOnly =
      row.allEnvironments > 0 && row.summary === 0 && bodyOnly === 0 && row.skills === 0;
    const envOnce = row.total === 1 && row.allEnvironments === 1 && row.summary === 0 && row.skills === 0;
    if (envOnly || envOnce) {
      const times = row.allEnvironments || 1;
      add(
        "environment_only",
        `${row.keyword} appears ${times} time${times === 1 ? "" : "s"} in Environment only. Add it to Summary and at least 2 experience bullets.`,
      );
    }
    if (row.skills > 0 && bodyOnly === 0 && row.allEnvironments === 0 && row.summary === 0) {
      add("skills_not_in_experience", `${row.keyword} is listed in Skills but not in Experience or Environment.`);
    }
    if (row.allEnvironments > 0 && row.skills > 0 && row.summary === 0 && bodyOnly === 0) {
      add(
        "skills_not_in_experience",
        `${row.keyword} is in Skills and Environment but never in Summary or experience bullets.`,
      );
    }
    if (row.summary > 0 && bodyOnly === 0 && row.allEnvironments === 0) {
      add("summary_not_in_experience", `${row.keyword} is in Summary but not backed up in Experience.`);
    }
    if (bodyOnly >= 3 && row.allEnvironments === 0) {
      add("experience_missing_environment", `${row.keyword} is strong in Experience but never listed in Environment.`);
    }
    if (bodyOnly > 0 && row.skills === 0 && row.allEnvironments === 0) {
      add("experience_missing_skills", `${row.keyword} shows up in Experience but is missing from Skills and Environment.`);
    }
  }

  if (parsed.experiences.length && !parsed.experiences.some((exp) => (exp.environment || "").trim())) {
    notes.push("No Environment / Tech Stack line was found. Add one under each job so tools are easy for ATS to see.");
  }
  return { groups, notes };
}

export function runAnalysis(parsed: ParsedResume, keywordRaw: string, jdText: string, resumeName: string) {
  const custom = parseKeywordList(keywordRaw);
  const keywords = custom.length ? custom : suggestKeywords(parsed);
  const keywordSource = custom.length ? "your keyword list" : "picked from this resume";
  return runAnalysisWithKeywords(parsed, keywords, jdText, resumeName, keywordSource);
}

export function runAnalysisWithKeywords(
  parsed: ParsedResume,
  keywords: string[],
  jdText: string,
  resumeName: string,
  keywordSource: string,
): AnalysisResult {
  const rows = buildFrequencyRows(parsed, keywords);
  const jdMatch = jdText.trim() ? matchJobDescription(parsed, jdText) : null;
  const recommendations = buildRecommendations(parsed, rows, jdMatch);
  return { parsed, rows, jdMatch, recommendations, keywords, keywordSource, resumeName };
}

export function analyzeCorpus(
  items: { parsed: ParsedResume; name: string }[],
  keywordRaw: string,
  jdText: string,
): Corpus {
  const custom = parseKeywordList(keywordRaw);
  const extracted = items.map((item) => ({
    ...item,
    found: custom.length ? custom : extractKeywordsFromResume(item.parsed, 80),
  }));

  const seen = new Set<string>();
  const union: string[] = [];
  for (const item of extracted) {
    for (const keyword of item.found) {
      const key = keyword.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      union.push(keyword);
    }
  }

  const totals = union
    .map((keyword) => ({
      keyword,
      mentions: items.reduce((n, item) => n + countPhrase(item.parsed.fullText, keyword), 0),
      resumeCount: items.filter((item) => countPhrase(item.parsed.fullText, keyword) > 0).length,
    }))
    .sort((a, b) => b.mentions - a.mentions || b.resumeCount - a.resumeCount || a.keyword.localeCompare(b.keyword));

  const keywords = custom.length ? custom : totals.map((row) => row.keyword);
  const keywordSource = custom.length
    ? "your keyword list"
    : "picked from uploaded resumes";

  const resumes = items.map((item) =>
    runAnalysisWithKeywords(item.parsed, keywords, jdText, item.name, keywordSource),
  );

  return { resumes, keywords, keywordSource, totals };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function titleCase(value: string): string {
  return value.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1));
}
