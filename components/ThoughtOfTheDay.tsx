"use client";

import { useI18n } from "@/components/LanguageProvider";
import { fetchActiveQuote } from "@/lib/api";
import { useEffect, useState } from "react";

export function ThoughtOfTheDay() {
  const { t, locale } = useI18n();
  const [text, setText] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const quote = await fetchActiveQuote(locale);
        if (!cancelled) {
          setText(quote?.text?.trim() || null);
        }
      } catch {
        if (!cancelled) setText(null);
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [locale]);

  if (!ready || !text) return null;

  return (
    <aside className="thought-of-day" aria-label={t("thought.label")}>
      <p className="thought-label">{t("thought.label")}</p>
      <p className="thought-quote">{text}</p>
    </aside>
  );
}
