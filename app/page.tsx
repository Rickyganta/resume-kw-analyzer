"use client";

import Link from "next/link";
import { useMemo, useState, Fragment } from "react";
import { REC_GROUPS, analyzeCorpus, planNinety } from "@/lib/analyze";
import { useCorpus } from "@/lib/corpus-context";
import { extractFileText, parseResumeFile } from "@/lib/extract";
import type { AnalysisResult, Corpus } from "@/lib/types";
import { AppHeader } from "./components/app-header";

type Tab = "frequency" | "across" | "match" | "recs" | "parsed";

export default function HomePage() {
  const { corpus, setCorpus, selected, selectedName, setSelectedName } = useCorpus();
  const [resumeFiles, setResumeFiles] = useState<File[]>([]);
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [jdPaste, setJdPaste] = useState("");
  const [keywords, setKeywords] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("frequency");
  const [picked, setPicked] = useState<string | null>(null);
  const [recFilter, setRecFilter] = useState("missing_jd");
  const [termView, setTermView] = useState<"matched" | "missing" | "underused">("missing");

  async function analyze() {
    setError("");
    if (!resumeFiles.length) {
      setError("Upload at least one resume PDF or DOCX first.");
      return;
    }
    setBusy(true);
    try {
      const items = await Promise.all(
        resumeFiles.map(async (file) => ({ parsed: await parseResumeFile(file), name: file.name })),
      );
      let jdText = jdPaste.trim();
      if (jdFile) jdText = (await extractFileText(jdFile)).trim() || jdText;
      const next = analyzeCorpus(items, keywords, jdText);
      setCorpus(next);
      setTab(next.resumes.length > 1 ? "across" : "frequency");
      setPicked(next.keywords[0] || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze the resumes.");
    } finally {
      setBusy(false);
    }
  }

  const result = selected;
  const selectedRow = useMemo(
    () => result?.rows.find((row) => row.keyword === picked) || null,
    [result, picked],
  );

  return (
    <>
      <AppHeader onAnalyze={analyze} busy={busy} />

      <div className="wrap">
        <div className="page-head">
          <div>
            <h1>{result ? result.resumeName : "Resume keyword analysis"}</h1>
            <p>
              Upload one or more resumes. Leave keywords blank to collect tools from every file, then union them.
            </p>
          </div>
          {corpus && (
            <button className="btn btn-danger" type="button" onClick={() => setCorpus(null)}>
              Clear results
            </button>
          )}
        </div>

        <div className="layout">
          <aside className="box" style={{ position: "sticky", top: 80 }}>
            <div className="box-title">Inputs</div>
            <div className="box-body">
              <ResumeDrop files={resumeFiles} onFiles={setResumeFiles} />
              <FileDrop label="Job description" hint="Optional PDF or DOCX" file={jdFile} onFile={setJdFile} />
              <div>
                <label className="field" htmlFor="jd">Paste JD text</label>
                <textarea id="jd" rows={5} value={jdPaste} onChange={(e) => setJdPaste(e.target.value)} />
              </div>
              <div>
                <label className="field" htmlFor="kw">
                  Keywords / tools <span className="hint">comma-separated, or leave blank to pick from resumes</span>
                </label>
                <textarea id="kw" rows={4} value={keywords} onChange={(e) => setKeywords(e.target.value)} />
              </div>
              <button className="btn btn-primary btn-block" type="button" onClick={analyze} disabled={busy}>
                {busy ? "Analyzing…" : resumeFiles.length > 1 ? "Analyze resumes" : "Analyze resume"}
              </button>
              {error && <div className="flash">{error}</div>}
            </div>
          </aside>

          <section>
            {!corpus && <EmptyState />}
            {corpus && result && (
              <>
                <div className="stats">
                  <div className="box stat">
                    <span>Keywords</span>
                    <strong>{corpus.keywords.length}</strong>
                    <em>{corpus.keywordSource}</em>
                  </div>
                  <div className="box stat">
                    <span>Resumes</span>
                    <strong>{corpus.resumes.length}</strong>
                    <em>
                      {corpus.resumes.length > 1 ? (
                        <select value={selectedName} onChange={(e) => setSelectedName(e.target.value)}>
                          {corpus.resumes.map((item) => (
                            <option key={item.resumeName} value={item.resumeName}>{item.resumeName}</option>
                          ))}
                        </select>
                      ) : result.resumeName}
                    </em>
                  </div>
                  <div className="box stat">
                    <span>JD match</span>
                    <strong>{result.jdMatch?.score ?? "n/a"}{result.jdMatch?.score != null ? "/100" : ""}</strong>
                    <em>{result.jdMatch ? "aim for 90+" : "Add a JD to score"}</em>
                  </div>
                  <div className="box stat">
                    <span>Gaps</span>
                    <strong>{recCount(result)}</strong>
                    <em><Link href="/visualize">Open Visualize</Link></em>
                  </div>
                </div>
                <div className="underline">
                  {corpus.resumes.length > 1 && (
                    <TabBtn id="across" tab={tab} setTab={setTab} label="Across resumes" count={corpus.keywords.length} />
                  )}
                  <TabBtn id="frequency" tab={tab} setTab={setTab} label="Frequency" count={result.rows.length} />
                  <TabBtn id="match" tab={tab} setTab={setTab} label="JD match" count={result.jdMatch?.missing.length} />
                  <TabBtn id="recs" tab={tab} setTab={setTab} label="Recommendations" count={recCount(result)} />
                  <TabBtn id="parsed" tab={tab} setTab={setTab} label="Parsed text" />
                </div>
                {tab === "across" && <AcrossPanel corpus={corpus} />}
                {tab === "frequency" && <FrequencyPanel result={result} picked={picked} setPicked={setPicked} selectedRow={selectedRow} />}
                {tab === "match" && <MatchPanel result={result} termView={termView} setTermView={setTermView} />}
                {tab === "recs" && <RecsPanel result={result} recFilter={recFilter} setRecFilter={setRecFilter} />}
                {tab === "parsed" && <ParsedPanel result={result} />}
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function TabBtn({ id, tab, setTab, label, count }: { id: Tab; tab: Tab; setTab: (t: Tab) => void; label: string; count?: number }) {
  return (
    <button className={tab === id ? "on" : ""} type="button" onClick={() => setTab(id)}>
      {label}
      {typeof count === "number" && <span className="counter">{count}</span>}
    </button>
  );
}

function EmptyState() {
  return (
    <div className="howto">
      <article className="box">
        <div className="num-badge">1</div>
        <h3>Upload resumes</h3>
        <p>Add one file or several for different roles. PDF or DOCX. Summary, jobs, Environment, and Skills are split per resume.</p>
      </article>
      <article className="box">
        <div className="num-badge">2</div>
        <h3>Add a job description</h3>
        <p>Optional. Upload a file or paste the description. The same JD is scored against each resume.</p>
      </article>
      <article className="box">
        <div className="num-badge">3</div>
        <h3>Analyze</h3>
        <p>Leave keywords blank to pick tools from every resume and union them. Open Visualize for charts across files.</p>
      </article>
    </div>
  );
}

function ResumeDrop({ files, onFiles }: { files: File[]; onFiles: (files: File[]) => void }) {
  const [drag, setDrag] = useState(false);

  function merge(added: File[]) {
    const map = new Map(files.map((file) => [file.name, file]));
    for (const file of added) map.set(file.name, file);
    onFiles([...map.values()]);
  }

  return (
    <div>
      <label className="field">Resumes <span className="hint">PDF or DOCX · one or more</span></label>
      <label
        className={`drop${drag ? " drag" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          merge(Array.from(e.dataTransfer.files));
        }}
      >
        <span className="ico"><FileIcon /></span>
        <span>
          <b>{files.length ? `${files.length} file${files.length === 1 ? "" : "s"} selected` : "Choose files"}</b>
          {files.length ? "Add more or drop to replace by name" : "Click or drop PDF / DOCX"}
        </span>
        <input
          type="file"
          multiple
          accept=".pdf,.docx,.txt"
          onChange={(e) => {
            merge(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
      </label>
      {files.length > 0 && (
        <div className="file-list" style={{ marginTop: 8 }}>
          {files.map((file) => (
            <div className="file-row" key={file.name}>
              <span>{file.name} · {Math.round(file.size / 1024)} KB</span>
              <button type="button" aria-label={`Remove ${file.name}`} onClick={() => onFiles(files.filter((item) => item.name !== file.name))}>
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function FileDrop({
  label,
  hint,
  file,
  onFile,
}: {
  label: string;
  hint: string;
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  const [drag, setDrag] = useState(false);
  return (
    <div>
      <label className="field">{label} <span className="hint">{hint}</span></label>
      <label
        className={`drop${drag ? " drag" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const next = e.dataTransfer.files[0];
          if (next) onFile(next);
        }}
      >
        <span className="ico"><FileIcon /></span>
        <span>
          <b>{file ? file.name : "Choose a file"}</b>
          {file ? `${Math.round(file.size / 1024)} KB` : "Click or drop PDF / DOCX"}
        </span>
        <input type="file" accept=".pdf,.docx,.txt" onChange={(e) => onFile(e.target.files?.[0] || null)} />
      </label>
    </div>
  );
}

function AcrossPanel({ corpus }: { corpus: Corpus }) {
  return (
    <div className="box">
      <div className="box-title">Counts across resumes</div>
      <div className="box-body">
        <p className="hint">Same keyword list on every file. Open Visualize for charts.</p>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Keyword</th>
                {corpus.resumes.map((resume) => (
                  <th key={resume.resumeName}>{resume.resumeName.replace(/\.(pdf|docx|txt)$/i, "")}</th>
                ))}
                <th>Total</th>
                <th>In # resumes</th>
              </tr>
            </thead>
            <tbody>
              {corpus.totals.map((row) => (
                <tr key={row.keyword}>
                  <td>{row.keyword}</td>
                  {corpus.resumes.map((resume) => {
                    const n = resume.rows.find((r) => r.keyword.toLowerCase() === row.keyword.toLowerCase())?.total || 0;
                    return <Num key={resume.resumeName} n={n} />;
                  })}
                  <Num n={row.mentions} />
                  <td className="num">{row.resumeCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function FrequencyPanel({
  result,
  picked,
  setPicked,
  selectedRow,
}: {
  result: AnalysisResult;
  picked: string | null;
  setPicked: (value: string | null) => void;
  selectedRow: AnalysisResult["rows"][number] | null;
}) {
  if (!result.rows.length) return <div className="box"><div className="box-body">No keywords to count.</div></div>;
  const expCount = result.parsed.experiences.length;
  return (
    <div className="box">
      <div className="box-title">Counts by section</div>
      <div className="box-body">
        <p className="hint">
          Green is 2+, yellow is 1, muted is 0. Env N is that job&apos;s Environment line. Years is the union of dated jobs where the keyword appears in that job (body or Env).
        </p>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Keyword</th>
                <th>Summary</th>
                {Array.from({ length: expCount }, (_, i) => (
                  <Fragment key={i}>
                    <th>Exp {i + 1}</th>
                    <th>Env {i + 1}</th>
                  </Fragment>
                ))}
                <th>Skills</th>
                <th>Years</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.keyword}>
                  <td>{row.keyword}</td>
                  <Num n={row.summary} />
                  {row.experiences.map((n, i) => (
                    <Fragment key={i}>
                      <Num n={n} />
                      <Num n={row.environments[i] || 0} />
                    </Fragment>
                  ))}
                  <Num n={row.skills} />
                  <YearsCell years={row.years} />
                  <Num n={row.total} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="labels">
          {result.keywords.map((keyword) => (
            <button key={keyword} className={`label${picked === keyword ? " on" : ""}`} type="button" onClick={() => setPicked(keyword)}>
              {keyword}
            </button>
          ))}
        </div>
        {selectedRow && (
          <p className="hint">
            <b style={{ color: "var(--fg)" }}>{selectedRow.keyword}</b> — Summary {selectedRow.summary}
            {selectedRow.environments.map((n, i) => `, Env ${i + 1} ${n}`).join("")}
            , Skills {selectedRow.skills}
            , Years {selectedRow.years == null ? "n/a" : `${selectedRow.years}`}
            , Total {selectedRow.total}.
          </p>
        )}
      </div>
    </div>
  );
}

function YearsCell({ years }: { years: number | null }) {
  if (years == null) return <td className="num zero">—</td>;
  const cls = years < 1 ? "one" : "many";
  return <td className={`num ${cls}`}>{years % 1 === 0 ? years : years.toFixed(1)}</td>;
}

function Num({ n }: { n: number }) {
  const cls = n <= 0 ? "zero" : n === 1 ? "one" : "many";
  return <td className={`num ${cls}`}>{n}</td>;
}

function MatchPanel({
  result,
  termView,
  setTermView,
}: {
  result: AnalysisResult;
  termView: "matched" | "missing" | "underused";
  setTermView: (value: "matched" | "missing" | "underused") => void;
}) {
  const match = result.jdMatch;
  if (!match) return <div className="box"><div className="box-body">No job description yet. Paste one or upload a file, then Analyze.</div></div>;
  if (match.score == null) return <div className="box"><div className="box-body">No usable keywords were extracted from the job description.</div></div>;
  const plan = planNinety(match);
  const items = match[termView];
  return (
    <div className="box">
      <div className="box-title">JD match score</div>
      <div className="box-body">
        <div className="score-grid">
          <div>
            <div className="ring" style={{ ["--p" as string]: match.score }}><span>{match.score}</span></div>
            <p className="hint" style={{ textAlign: "center" }}>out of 100 · aim for 90+</p>
          </div>
          <div>
            <div className="score-meters">
              <ScoreMeter
                label="Keywords found in resume"
                detail={`${plan.matched} of ${plan.total}`}
                value={plan.matched}
                max={plan.total}
              />
              <ScoreMeter
                label="Keywords used 2+ times"
                detail={`${plan.usedTwice} of ${plan.total}`}
                value={plan.usedTwice}
                max={plan.total}
              />
              <ScoreMeter
                label="In Summary or Environment"
                detail={`${plan.wellPlaced} of ${plan.total}`}
                value={plan.wellPlaced}
                max={plan.total}
              />
            </div>
            <div className="underline" style={{ marginBottom: 12, marginTop: 8 }}>
              {(["missing", "matched", "underused"] as const).map((id) => (
                <button key={id} className={termView === id ? "on" : ""} type="button" onClick={() => setTermView(id)}>
                  {id[0].toUpperCase() + id.slice(1)}
                  <span className="counter">{match[id].length}</span>
                </button>
              ))}
            </div>
            <div className="labels">
              {items.length ? items.map((item) => (
                <span key={item} className={`label ${termView === "missing" ? "missing" : termView === "underused" ? "warn" : "ok"}`}>{item}</span>
              )) : <span className="hint">None</span>}
            </div>
          </div>
        </div>
        <HowToNinety match={match} plan={plan} />
      </div>
    </div>
  );
}

function ScoreMeter({
  label,
  detail,
  value,
  max,
}: {
  label: string;
  detail: string;
  value: number;
  max: number;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="score-meter">
      <div className="score-meter-head">
        <span>{label}</span>
        <strong>{detail}</strong>
      </div>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function HowToNinety({
  match,
  plan,
}: {
  match: NonNullable<AnalysisResult["jdMatch"]>;
  plan: ReturnType<typeof planNinety>;
}) {
  if (plan.already) {
    return (
      <div className="reach90">
        <h3>You are at 90+</h3>
        <p>Keep JD keywords in your Summary, Environment line, and at least two experience bullets.</p>
      </div>
    );
  }
  return (
    <div className="reach90">
      <h3>How to reach 90+</h3>
      <p>
        You are at <b>{match.score}</b>. Use the <b>exact</b> words from the job description (not close variants).
      </p>
      <ol>
        <li>
          <b>1. Put missing keywords in the resume</b>
          {plan.missing.length ? (
            <>
              {" "}Add these {plan.missing.length} terms into experience bullets. This is the biggest score gain.
              <TermList terms={plan.missing} kind="missing" />
            </>
          ) : (
            <> All JD keywords already appear in the resume.</>
          )}
        </li>
        <li>
          <b>2. Mention each keyword at least twice</b>
          {plan.underused.length ? (
            <>
              {" "}These show up only once — add them again in Summary or another bullet.
              <TermList terms={plan.underused} kind="warn" />
            </>
          ) : plan.missing.length ? (
            <> After you add missing terms, use each of them in two places.</>
          ) : (
            <> Every matched keyword already appears 2+ times.</>
          )}
        </li>
        <li>
          <b>3. Put keywords in Summary or Environment</b>
          {plan.notPlaced.length ? (
            <>
              {" "}These are in the resume but not in Summary or an Environment / Tech Stack line — move them there too.
              <TermList terms={plan.notPlaced} kind="warn" />
            </>
          ) : plan.missing.length ? (
            <> When you add missing terms, also list them in Summary or Environment.</>
          ) : (
            <> Matched keywords are already in Summary or Environment.</>
          )}
        </li>
      </ol>
    </div>
  );
}

function TermList({ terms, kind }: { terms: string[]; kind: "missing" | "warn" | "ok" }) {
  return (
    <div className="labels">
      {terms.map((term) => (
        <span key={term} className={`label ${kind}`}>{term}</span>
      ))}
    </div>
  );
}

function RecsPanel({
  result,
  recFilter,
  setRecFilter,
}: {
  result: AnalysisResult;
  recFilter: string;
  setRecFilter: (value: string) => void;
}) {
  const recs = result.recommendations;
  if (recCount(result) === 0) return <div className="box"><div className="box-body">No obvious gaps for the keywords being tracked.</div></div>;
  const filters = REC_GROUPS.filter(([key]) => ["missing_jd", "environment_only", "skills_not_in_experience"].includes(key));
  const items = recs.groups[recFilter] || [];
  const meta = REC_GROUPS.find(([key]) => key === recFilter);
  return (
    <div className="box">
      <div className="box-title">Placement gaps</div>
      <div className="box-body">
        <div className="underline" style={{ marginBottom: 8 }}>
          {filters.map(([key, title]) => (
            <button key={key} className={recFilter === key ? "on" : ""} type="button" onClick={() => setRecFilter(key)}>
              {title}
              <span className="counter">{recs.groups[key]?.length || 0}</span>
            </button>
          ))}
        </div>
        <p className="hint">{meta?.[2]}</p>
        {items.length ? items.map((item) => <div className="issue" key={item}>{item}</div>) : <p className="hint">None for this resume.</p>}
        {recs.notes.map((note) => <div className="flash" key={note}>{note}</div>)}
      </div>
    </div>
  );
}

function ParsedPanel({ result }: { result: AnalysisResult }) {
  const { parsed } = result;
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <details open>
        <summary>Professional Summary</summary>
        <pre>{parsed.summary || "(section not found)"}</pre>
      </details>
      {parsed.experiences.length ? parsed.experiences.map((job, i) => (
        <details key={i}>
          <summary>Exp {i + 1}{job.title ? ` — ${job.title}` : ""}{job.company ? `, ${job.company}` : ""}{formatJobDates(job)}</summary>
          {job.environment && <pre>Environment: {job.environment}</pre>}
          <pre>{job.body || "(empty)"}</pre>
        </details>
      )) : (
        <details>
          <summary>Professional Experience</summary>
          <pre>{parsed.experienceText || "(section not found)"}</pre>
        </details>
      )}
      <details>
        <summary>Skills</summary>
        <pre>{parsed.skills || "(section not found)"}</pre>
      </details>
      <details>
        <summary>Full extracted text</summary>
        <pre>{parsed.fullText || "(no text)"}</pre>
      </details>
    </div>
  );
}

function formatJobDates(job: AnalysisResult["parsed"]["experiences"][number]): string {
  if (!job.start || !job.end) return "";
  const fmt = (d: Date) => d.toLocaleString("en-US", { month: "short", year: "numeric" });
  return ` · ${fmt(job.start)} – ${fmt(job.end)}`;
}

function recCount(result: AnalysisResult): number {
  return Object.values(result.recommendations.groups).reduce((n, items) => n + items.length, 0) + result.recommendations.notes.length;
}

function FileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M2 1.75C2 .784 2.784 0 3.75 0h6.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5Zm6.75.062V4.25c0 .138.112.25.25.25h2.688Z" />
    </svg>
  );
}
