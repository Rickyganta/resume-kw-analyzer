# resume-kw-analyzer

Small Next.js tool I built to check how well a resume lines up with a job description.

You upload one or more resumes (PDF/DOCX), optionally paste a JD, and it counts tools/keywords by section. Runs in the browser — nothing gets uploaded to a server.

## Features

- Multi-resume upload
- Frequency table (summary, each job, each env line, skills)
- Rough "years with this tool" based on job date ranges
- JD match score (0–100) with a simple path to improve it
- Charts on the Visualize page
- Placement tips (missing JD terms, env-only, skills with no experience backup)

Matching is whole-phrase. So `Java` won't hit `JavaScript`, and `Spring Boot` won't count as just `Spring`.

## Stack

- Next.js 15 / React 19 / TypeScript
- pdfjs-dist for PDFs
- mammoth for DOCX

No backend, no API keys.

## Setup

Need Node 18+.

```bash
npm install
npm run dev
```

Then open http://localhost:3000

```bash
npm run build
npm start
```

## How I use it

1. Drop resume(s) in the left panel
2. Paste or upload a JD if you have one
3. Leave keywords blank to pull tools from the resumes, or type a comma-separated list
4. Hit Analyze
5. Check Frequency / JD match / Recommendations, or open Visualize

Image-only scanned PDFs usually fail (no text layer). Use a real text PDF or DOCX.

## Notes

- Results sit in memory for now — refresh clears them
- Scoring weights are in `lib/analyze.ts` if you want to tweak them

## Live

GitHub Pages: https://rickyganta.github.io/resume-kw-analyzer/

Local `npm run dev` has no base path. The Pages build sets `GITHUB_PAGES=true` so assets load under `/resume-kw-analyzer/`.
