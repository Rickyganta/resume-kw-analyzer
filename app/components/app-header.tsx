"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCorpus } from "@/lib/corpus-context";

export function AppHeader({ onAnalyze, busy }: { onAnalyze?: () => void; busy?: boolean }) {
  const path = usePathname();
  const { corpus } = useCorpus();
  return (
    <header className="header">
      <Link className="brand" href="/">Keyword Analyzer</Link>
      <nav className="nav">
        <Link className={path === "/" ? "on" : ""} href="/">Workspace</Link>
        <Link className={path === "/visualize" ? "on" : ""} href="/visualize">Visualize</Link>
        <Link className={path === "/guide" ? "on" : ""} href="/guide">How it works</Link>
      </nav>
      <div className="header-actions">
        {corpus && <span className="badge">{corpus.resumes.length} resume{corpus.resumes.length === 1 ? "" : "s"}</span>}
        {onAnalyze && (
          <button className="btn btn-primary" type="button" onClick={onAnalyze} disabled={busy}>
            {busy ? "Analyzing…" : "Analyze"}
          </button>
        )}
      </div>
    </header>
  );
}
