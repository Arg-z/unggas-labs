"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { SearchEntry } from "@/lib/calculations";
import type { Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { Badge, Card, Input } from "@/components/ui";

const HISTORY_KEY = "ul-history";

export function CalculatorDirectory({
  entries,
  locale,
  initialQuery = "",
}: {
  entries: SearchEntry[];
  locale: Locale;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [recent, setRecent] = useState<SearchEntry[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const slugs: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(slugs)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrating recent list after mount
        setRecent(
          slugs
            .map((slug) => entries.find((entry) => entry.slug === slug))
            .filter((entry): entry is SearchEntry => Boolean(entry))
            .slice(0, 4),
        );
      }
    } catch {
      setRecent([]);
    }
  }, [entries]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return entries;
    return entries.filter((entry) =>
      `${entry.name} ${entry.summary} ${entry.category}`.toLowerCase().includes(needle),
    );
  }, [entries, query]);

  return (
    <div className="space-y-6">
      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(locale, "searchPlaceholder")}
          aria-label={t(locale, "search")}
          className="pl-9"
        />
      </div>

      {recent.length > 0 ? (
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "recent")}</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {recent.map((entry) => (
              <Link
                key={entry.slug}
                href={`/calculators/${entry.slug}`}
                className="rounded-full border border-line bg-surface px-3 py-1 text-sm hover:bg-surface-2"
              >
                {entry.name}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {filtered.map((entry) => (
          <Card key={entry.slug} className="p-4 transition-colors hover:border-accent/50">
            <Link href={`/calculators/${entry.slug}`} className="block">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-medium leading-snug text-foreground">{entry.name}</h3>
                <Badge>{entry.category}</Badge>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted">{entry.summary}</p>
            </Link>
          </Card>
        ))}
      </div>

      {filtered.length === 0 ? <p className="text-sm text-muted">{t(locale, "noResults")}</p> : null}
    </div>
  );
}
