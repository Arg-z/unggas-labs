"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { SearchEntry } from "@/lib/calculations";
import type { Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { Input } from "@/components/ui";

export function QuickSearch({ entries, locale }: { entries: SearchEntry[]; locale: Locale }) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return entries
      .filter((entry) => `${entry.name} ${entry.summary} ${entry.category}`.toLowerCase().includes(needle))
      .slice(0, 6);
  }, [entries, query]);

  return (
    <div className="relative mx-auto w-full max-w-xl">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t(locale, "searchPlaceholder")}
        aria-label={t(locale, "search")}
        className="h-12 pl-9 pr-3 text-base"
      />
      {query.trim() ? (
        <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-lg border border-line bg-surface shadow-lg">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">{t(locale, "noResults")}</p>
          ) : (
            <ul>
              {results.map((entry) => (
                <li key={entry.slug}>
                  <Link
                    href={`/calculators/${entry.slug}`}
                    className="block px-4 py-2.5 hover:bg-surface-2"
                    onClick={() => setQuery("")}
                  >
                    <span className="block text-sm font-medium">{entry.name}</span>
                    <span className="block text-xs text-muted">{entry.category}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
