"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AppHeader } from "../components/app-header";
import { useCorpus } from "@/lib/corpus-context";
import type { AnalysisResult, KeywordTotal } from "@/lib/types";

export default function VisualizePage() {
  const { corpus } = useCorpus();

  const maxMentions = useMemo(
    () => Math.max(1, ...(corpus?.totals.map((row) => row.mentions) || [1])),
    [corpus],
  );
  const maxResumeCount = Math.max(1, corpus?.resumes.length || 1);
  const chartRows = corpus?.totals.slice(0, 24) || [];

  return (
    <>
      <AppHeader />
      <div className="wrap">
        <div className="page-head">
          <div>
            <h1>Visualize</h1>
            <p>
              {corpus
                ? `${corpus.resumes.length} resume${corpus.resumes.length === 1 ? "" : "s"} · keywords ${corpus.keywordSource}`
                : "Analyze resumes on Workspace first, then come back here for charts."}
            </p>
          </div>
        </div>

        {!corpus && (
          <div className="box">
            <div className="box-body">
              <p>No analysis yet. Upload one or more resumes, click Analyze, then open this page.</p>
              <Link className="empty-link" href="/">Go to Workspace</Link>
            </div>
          </div>
        )}

        {corpus && (
          <>
            <div className="viz-grid">
              <div className="box">
                <div className="box-title">Mentions across all resumes</div>
                <div className="box-body">
                  <p className="hint">How often each keyword appears in the combined corpus.</p>
                  <div className="bar-list">
                    {chartRows.map((row) => (
                      <BarRow
                        key={row.keyword}
                        label={row.keyword}
                        value={row.mentions}
                        max={maxMentions}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div className="box">
                <div className="box-title">Resumes that contain the keyword</div>
                <div className="box-body">
                  <p className="hint">How many of the uploaded resumes mention each term at least once.</p>
                  <div className="bar-list">
                    {chartRows.map((row) => (
                      <BarRow
                        key={row.keyword}
                        label={row.keyword}
                        value={row.resumeCount}
                        max={maxResumeCount}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="box" style={{ marginTop: 16 }}>
              <div className="box-title">Keyword × resume</div>
              <div className="box-body">
                <p className="hint">Cell color is based on mention count in that resume. Darker blue means more mentions.</p>
                <Heatmap resumes={corpus.resumes} totals={chartRows} />
              </div>
            </div>

            <div className="box" style={{ marginTop: 16 }}>
              <div className="box-title">Combined counts</div>
              <div className="box-body">
                <div style={{ overflowX: "auto" }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Keyword</th>
                        {corpus.resumes.map((resume) => (
                          <th key={resume.resumeName}>{shortName(resume.resumeName)}</th>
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
          </>
        )}
      </div>
    </>
  );
}

function BarRow({ label, value, max }: { label: string; value: number; max: number }) {
  const width = Math.max(value > 0 ? 4 : 0, Math.round((value / max) * 100));
  return (
    <div className="bar-row">
      <b title={label}>{label}</b>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${width}%` }} />
      </div>
      <span>{value}</span>
    </div>
  );
}

function Heatmap({ resumes, totals }: { resumes: AnalysisResult[]; totals: KeywordTotal[] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="heat">
        <thead>
          <tr>
            <th>Keyword</th>
            {resumes.map((resume) => (
              <th key={resume.resumeName} title={resume.resumeName}>{shortName(resume.resumeName)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {totals.map((row) => (
            <tr key={row.keyword}>
              <td>{row.keyword}</td>
              {resumes.map((resume) => {
                const n = resume.rows.find((r) => r.keyword.toLowerCase() === row.keyword.toLowerCase())?.total || 0;
                return (
                  <td key={resume.resumeName} className={`heat-cell ${heatClass(n)}`}>
                    {n}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Num({ n }: { n: number }) {
  const cls = n <= 0 ? "zero" : n === 1 ? "one" : "many";
  return <td className={`num ${cls}`}>{n}</td>;
}

function heatClass(n: number) {
  if (n <= 0) return "h0";
  if (n === 1) return "h1";
  if (n <= 3) return "h2";
  return "h3";
}

function shortName(name: string) {
  return name.replace(/\.(pdf|docx|txt)$/i, "");
}
