export type Experience = {
  title: string;
  company: string;
  body: string;
  environment: string;
  /** Inclusive job start, if a date range was found on the role. */
  start: Date | null;
  /** Inclusive job end (Present → today), if a date range was found. */
  end: Date | null;
};

export type ParsedResume = {
  summary: string;
  experiences: Experience[];
  skills: string;
  fullText: string;
  experienceText: string;
};

export type FrequencyRow = {
  keyword: string;
  summary: number;
  experiences: number[];
  /** Mentions in each job's Environment / Tech Stack line (same order as experiences). */
  environments: number[];
  /** Sum of environments[] — kept for recommendations / placement logic. */
  allEnvironments: number;
  skills: number;
  total: number;
  /**
   * Estimated years the keyword was in use: union of dated jobs where it appears
   * in that job's body or Environment. null when no dated job mentions it.
   */
  years: number | null;
};

export type JdMatch = {
  jdKeywords: string[];
  matched: string[];
  missing: string[];
  underused: string[];
  notPlaced: string[];
  score: number | null;
  parts: { coverage: number; frequency: number; placement: number };
};

export type RecommendationSet = {
  groups: Record<string, string[]>;
  notes: string[];
};

export type AnalysisResult = {
  parsed: ParsedResume;
  rows: FrequencyRow[];
  jdMatch: JdMatch | null;
  recommendations: RecommendationSet;
  keywords: string[];
  keywordSource: string;
  resumeName: string;
};

export type KeywordTotal = {
  keyword: string;
  mentions: number;
  resumeCount: number;
};

export type Corpus = {
  resumes: AnalysisResult[];
  keywords: string[];
  keywordSource: string;
  totals: KeywordTotal[];
};
