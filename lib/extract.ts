import { parseResumeText } from "./parser";
import type { ParsedResume } from "./types";

export async function extractFileText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();
  if (name.endsWith(".pdf")) return extractPdf(buffer);
  if (name.endsWith(".docx")) return extractDocx(buffer);
  if (name.endsWith(".txt")) return new TextDecoder().decode(buffer);
  throw new Error("Unsupported file type. Use PDF or DOCX.");
}

export async function parseResumeFile(file: File): Promise<ParsedResume> {
  const text = await extractFileText(file);
  const parsed = parseResumeText(text);
  if (!parsed.fullText.trim()) {
    throw new Error("No text found in the resume. Try another file (scanned-image PDFs need a text layer).");
  }
  return parsed;
}

async function extractPdf(data: ArrayBuffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  const pdf = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let current: string[] = [];
    let lastY: number | null = null;
    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const y = "transform" in item ? Number(item.transform[5]) : 0;
      if (lastY !== null && Math.abs(y - lastY) > 3) {
        lines.push(current.join(" ").trim());
        current = [];
      }
      current.push(item.str);
      lastY = y;
    }
    if (current.length) lines.push(current.join(" ").trim());
    const pageText = lines.filter(Boolean).join("\n");
    if (pageText.trim()) pages.push(pageText);
  }
  return pages.join("\n");
}

async function extractDocx(data: ArrayBuffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ arrayBuffer: data });
  return result.value || "";
}
