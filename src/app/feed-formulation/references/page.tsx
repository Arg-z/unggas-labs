import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Card } from "@/components/ui";
import { FEED_REFERENCES } from "@/data/feed/references";

export const metadata: Metadata = {
  title: "Feed formulation references",
  description: "Sources used by the UnggasLabs Feed Formulation Engine.",
  alternates: { canonical: "/feed-formulation/references" },
};

export default function FeedReferencesPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <PageHeader eyebrow="Feed Formulation Engine" title="Scientific references" lead="Only sources that can be checked are listed. Where a value is a secondary transcription rather than a laboratory result, the interface says so." />
      <ol className="mt-8 space-y-3">
        {FEED_REFERENCES.map((reference, index) => (
          <li key={reference.id}>
            <Card className="p-4">
              <p className="text-sm font-medium">[{index + 1}] {reference.authors} ({reference.year})</p>
              <p className="mt-1 text-sm text-muted">{reference.title}. {reference.source}.</p>
              {reference.note ? <p className="mt-2 text-xs leading-relaxed text-muted">{reference.note}</p> : null}
              {reference.url ? <a className="mt-2 inline-block text-xs text-accent hover:underline" href={reference.url} target="_blank" rel="noopener noreferrer">Source link</a> : null}
            </Card>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-muted"><Link className="text-accent hover:underline" href="/feed-formulation/methodology">Read the methodology</Link>.</p>
    </div>
  );
}
