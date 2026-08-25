"use client";

import { AppHeader } from "../components/app-header";

export default function GuidePage() {
  return (
    <>
      <AppHeader />
      <div className="wrap">
        <div className="page-head">
          <div>
            <h1>How it works</h1>
            <p>Whole-phrase counts, a transparent JD score, and placement recommendations.</p>
          </div>
        </div>
        <div className="box">
          <div className="box-title">Keywords and scoring</div>
          <div className="box-body">
            <p className="hint" style={{ fontSize: 14, fontWeight: 400 }}>
              If you type a comma-separated list, those exact phrases are counted across every resume.
              If you leave the box blank, keywords are picked from the uploaded resumes — tools and
              skills already in the documents — then combined into one list. Nothing is invented.
            </p>
            <p className="hint" style={{ fontSize: 14, fontWeight: 400 }}>
              Matching is case-insensitive and phrase-based. <b>Spring Boot</b> does not match a lone Spring. <b>Java</b> does not match JavaScript.
            </p>
            <div className="issue"><b>Keywords found</b>Most of the score. How many JD keywords appear in the resume.</div>
            <div className="issue"><b>Used 2+ times</b>Extra credit when a keyword shows up more than once.</div>
            <div className="issue"><b>Summary or Environment</b>Extra credit when a keyword is easy for ATS to see in those sections.</div>
          </div>
        </div>
      </div>
    </>
  );
}
