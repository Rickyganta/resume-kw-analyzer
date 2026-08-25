"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { AnalysisResult, Corpus } from "./types";

type CorpusContextValue = {
  corpus: Corpus | null;
  setCorpus: (corpus: Corpus | null) => void;
  selectedName: string;
  setSelectedName: (name: string) => void;
  selected: AnalysisResult | null;
};

const CorpusContext = createContext<CorpusContextValue | null>(null);

export function CorpusProvider({ children }: { children: React.ReactNode }) {
  const [corpus, setCorpus] = useState<Corpus | null>(null);
  const [selectedName, setSelectedName] = useState("");

  const value = useMemo(() => {
    const selected = corpus?.resumes.find((item) => item.resumeName === selectedName) || corpus?.resumes[0] || null;
    return {
      corpus,
      setCorpus: (next: Corpus | null) => {
        setCorpus(next);
        setSelectedName(next?.resumes[0]?.resumeName || "");
      },
      selectedName: selected?.resumeName || selectedName,
      setSelectedName,
      selected,
    };
  }, [corpus, selectedName]);

  return <CorpusContext.Provider value={value}>{children}</CorpusContext.Provider>;
}

export function useCorpus() {
  const ctx = useContext(CorpusContext);
  if (!ctx) throw new Error("useCorpus must be used inside CorpusProvider");
  return ctx;
}
