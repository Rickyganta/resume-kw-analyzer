import {
  COMPANY_HINTS,
  EXPERIENCE_HEADINGS,
  JOB_TITLE_WORDS,
  SKILLS_HEADINGS,
  SUMMARY_HEADINGS,
} from "./catalogs";
import type { Experience, ParsedResume } from "./types";

const OTHER_HEADING =
  /^(education|academic background|certifications?|certificates?|licenses?|projects?|personal projects?|awards?|honors?|publications?|volunteer(?:ing)?|community|affiliations?|interests?|hobbies|references?|activities|achievements?|professional development|training)\b/i;

const MONTH =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const DATE_TOKEN = `(?:${MONTH}\\.?\\s*['/]?\\s*\\d{2,4}|\\d{1,2}[/\\-]\\d{4}|(?:19|20)\\d{2})`;
const DATE_RANGE = new RegExp(
  `${DATE_TOKEN}\\s*[\\-–—~/to]+\\s*(?:${DATE_TOKEN}|Present|Current|Now|Till\\s+Date)`,
  "i",
);
const ENV_LABEL =
  /^\s*(?:environment|technologies|tech\s*stack|tools|technical\s*(?:environment|stack)|software)\s*[:\-]\s*(.*)$/i;

export function parseResumeText(fullRaw: string): ParsedResume {
  const fullText = normalizeText(fullRaw);
  const sections = splitSections(fullText);
  const experienceText = (sections.experience || "").trim();
  return {
    summary: (sections.summary || "").trim(),
    experiences: experienceText ? splitExperiences(experienceText) : [],
    skills: (sections.skills || "").trim(),
    fullText,
    experienceText,
  };
}

export function normalizeText(text: string): string {
  const lines = text
    .replace(/\x00/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/\u200b/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim());
  const cleaned: string[] = [];
  let blank = 0;
  for (const line of lines) {
    if (!line) {
      blank += 1;
      if (blank <= 1) cleaned.push("");
    } else {
      blank = 0;
      cleaned.push(line);
    }
  }
  return cleaned.join("\n").trim();
}

function splitSections(text: string): Record<string, string> {
  const lines = text.split("\n");
  const buckets: Record<string, string[]> = { summary: [], experience: [], skills: [] };
  let current: string | null = null;
  for (const line of lines) {
    const heading = classifyHeading(line);
    if (heading !== null) {
      current = heading in buckets ? heading : null;
      continue;
    }
    if (current && current in buckets) buckets[current].push(line);
  }
  const sections = Object.fromEntries(
    Object.entries(buckets).map(([key, vals]) => [key, vals.join("\n").trim()]),
  );
  if (!Object.values(sections).some(Boolean)) return splitSectionsRegex(text);
  return sections;
}

function splitExperiences(experienceText: string): Experience[] {
  const lines = experienceText.split("\n");
  const starts = lines.map((_, i) => i).filter((i) => looksLikeJobStart(lines[i], lines, i));
  if (!starts.length) {
    const [env, body] = extractEnvironment(lines.join("\n"));
    return [job("", "", body, env)];
  }
  return starts.map((start, idx) => {
    const end = idx + 1 < starts.length ? starts[idx + 1] : lines.length;
    let block = lines.slice(start, end);
    if (idx === 0 && start > 0) block = [...lines.slice(0, start), ...block];
    return parseJobBlock(block);
  });
}

function cleanHeading(line: string): string {
  let text = line.trim().replace(/^[:\-]+|[:\-]+$/g, "").trim();
  text = text.replace(/^[\d.]+\s+/, "");
  return text.replace(/\s+/g, " ").toLowerCase();
}

function looksLikeHeadingLine(line: string): boolean {
  const text = line.trim();
  if (!text || text.length > 60 || text.endsWith(".")) return false;
  const letters = [...text].filter((c) => /[A-Za-z]/.test(c));
  if (letters.length < 4) return false;
  const title = text.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  if (text !== text.toUpperCase() && text !== title && text.split(" ").length > 4) return false;
  return true;
}

function headingKey(cleaned: string): string | null {
  if (SUMMARY_HEADINGS.has(cleaned)) return "summary";
  if (EXPERIENCE_HEADINGS.has(cleaned)) return "experience";
  if (SKILLS_HEADINGS.has(cleaned)) return "skills";
  return null;
}

function classifyHeading(line: string): string | null {
  const cleaned = cleanHeading(line);
  const known = headingKey(cleaned);
  if (!looksLikeHeadingLine(line)) return known;
  if (known) return known;
  if (OTHER_HEADING.test(cleaned)) return "other";
  return null;
}

function splitSectionsRegex(text: string): Record<string, string> {
  const headingRe =
    /^(professional\s+summary|career\s+summary|summary|profile|objective|professional\s+experience|work\s+experience|experience|employment\s+history|technical\s+skills|skills)\s*:?\s*$/im;
  const pattern =
    /(?=^(?:professional\s+summary|career\s+summary|summary|profile|objective|professional\s+experience|work\s+experience|experience|employment\s+history|technical\s+skills|skills)\s*:?\s*$)/gim;
  const sections = { summary: "", experience: "", skills: "" };
  let current: keyof typeof sections | null = null;
  for (const part of text.split(pattern)) {
    const match = part.trim().match(headingRe);
    if (match) {
      const label = match[1].toLowerCase();
      if (["summary", "profile", "objective"].some((w) => label.includes(w))) current = "summary";
      else if (label.includes("skill")) current = "skills";
      else current = "experience";
      const body = part.trim().replace(headingRe, "").trim();
      if (current) sections[current] = `${sections[current]}\n${body}`.trim();
    } else if (current) {
      sections[current] = `${sections[current]}\n${part}`.trim();
    }
  }
  return sections;
}

function looksLikeJobStart(line: string, lines: string[], index: number): boolean {
  if (DATE_RANGE.test(line)) return true;
  if (index + 1 < lines.length && DATE_RANGE.test(lines[index + 1]) && looksLikeTitleOrCompany(line)) {
    return true;
  }
  return false;
}

function looksLikeTitleOrCompany(line: string): boolean {
  const text = line.trim();
  if (!text || /^[•\-*●]/.test(text)) return false;
  const words = new Set((text.toLowerCase().match(/[a-z]+/g) || []));
  return [...words].some((w) => JOB_TITLE_WORDS.has(w) || COMPANY_HINTS.has(w));
}

function parseJobBlock(blockLines: string[]): Experience {
  const headerLines: string[] = [];
  let bodyStart = 0;
  for (let i = 0; i < blockLines.length; i++) {
    const stripped = blockLines[i].trim();
    if (!stripped) {
      if (headerLines.length) {
        bodyStart = i + 1;
        break;
      }
      continue;
    }
    if (/^[•\-*●]/.test(stripped) || i >= 4) {
      bodyStart = i;
      break;
    }
    headerLines.push(stripped);
    bodyStart = i + 1;
  }
  const [title, company] = splitTitleCompany(headerLines);
  const rawBody = blockLines.slice(bodyStart).join("\n").trim();
  const [env, body] = extractEnvironment(rawBody);
  const combined = [headerLines.join("\n"), body].filter(Boolean).join("\n").trim();
  const { start, end } = extractJobDates(blockLines.join("\n"));
  return job(title, company, combined, env, start, end);
}

function splitTitleCompany(headerLines: string[]): [string, string] {
  if (!headerLines.length) return ["", ""];
  const pieces: string[] = [];
  for (const line of headerLines) {
    const withoutDates = line.replace(DATE_RANGE, " ").replace(/\s+/g, " ").replace(/^[ |\-–—,]+|[ |\-–—,]+$/g, "");
    if (withoutDates) pieces.push(withoutDates);
  }
  if (!pieces.length) return ["", ""];
  const parts = pieces.join(" | ").split(/[|•·–—]/).map((p) => p.trim()).filter(Boolean);
  let title = "";
  let company = "";
  for (const part of parts) {
    const words = new Set((part.toLowerCase().match(/[a-z]+/g) || []));
    const hasTitle = [...words].some((w) => JOB_TITLE_WORDS.has(w));
    const hasCo = [...words].some((w) => COMPANY_HINTS.has(w));
    if (!title && hasTitle) title = part;
    else if (!company && (hasCo || (title && !company))) company = part;
    else if (!title) title = part;
    else if (!company) company = part;
  }
  if (!title) title = parts[0];
  if (!company && parts.length > 1) company = parts[1];
  return [title, company];
}

function extractEnvironment(text: string): [string, string] {
  if (!text) return ["", ""];
  const envChunks: string[] = [];
  const bodyLines: string[] = [];
  let capturing = false;
  for (const line of text.split("\n")) {
    const match = line.match(ENV_LABEL);
    if (match) {
      capturing = true;
      if (match[1].trim()) envChunks.push(match[1].trim());
      continue;
    }
    if (capturing) {
      const stripped = line.trim();
      if (!stripped || /^[•\-*●]/.test(stripped) || DATE_RANGE.test(line)) {
        capturing = false;
        bodyLines.push(line);
        continue;
      }
      envChunks.push(stripped);
      continue;
    }
    bodyLines.push(line);
  }
  return [envChunks.join(", ").replace(/^[, ]+|[, ]+$/g, ""), bodyLines.join("\n").trim()];
}

function job(
  title: string,
  company: string,
  body: string,
  environment: string,
  start: Date | null = null,
  end: Date | null = null,
): Experience {
  return {
    title: title.trim(),
    company: company.trim(),
    body: body.trim(),
    environment: environment.trim(),
    start,
    end,
  };
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function extractJobDates(text: string): { start: Date | null; end: Date | null } {
  const match = text.match(DATE_RANGE);
  if (!match) return { start: null, end: null };
  const parts = match[0].split(/\s*[\-–—~/to]+\s*/i).filter(Boolean);
  if (parts.length < 2) return { start: null, end: null };
  const start = parseDateToken(parts[0]);
  const endRaw = parts[1];
  const end = /^(present|current|now|till\s+date)$/i.test(endRaw.trim())
    ? new Date()
    : parseDateToken(endRaw);
  if (!start || !end || end < start) return { start: null, end: null };
  return { start, end };
}

function parseDateToken(raw: string): Date | null {
  const text = raw.trim().replace(/\.$/, "");
  if (!text) return null;

  let m = text.match(new RegExp(`^(${MONTH})\\.?\\s*['/]?\\s*(\\d{2,4})$`, "i"));
  if (m) {
    const monthName = m[1].replace(/\./g, "").toLowerCase();
    const month = MONTH_INDEX[monthName] ?? MONTH_INDEX[monthName.slice(0, 3)];
    const year = normalizeYear(m[2]);
    if (month == null || year == null) return null;
    return new Date(year, month, 1);
  }

  m = text.match(/^(\d{1,2})[/\-](\d{4})$/);
  if (m) {
    const month = Number(m[1]) - 1;
    const year = Number(m[2]);
    if (month < 0 || month > 11) return null;
    return new Date(year, month, 1);
  }

  m = text.match(/^((?:19|20)\d{2})$/);
  if (m) return new Date(Number(m[1]), 0, 1);

  return null;
}

function normalizeYear(value: string): number | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (value.length <= 2) return n >= 70 ? 1900 + n : 2000 + n;
  return n;
}
