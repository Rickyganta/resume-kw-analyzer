"use client";

import { CorpusProvider } from "@/lib/corpus-context";

export function Providers({ children }: { children: React.ReactNode }) {
  return <CorpusProvider>{children}</CorpusProvider>;
}
