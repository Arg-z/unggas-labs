import type { ReactNode } from "react";
import { Badge, Card, cn } from "@/components/ui";
import type { Locale } from "@/lib/i18n";
import type { ObservationType } from "@/lib/egg-quality/schema";
import { translate } from "./format";

/**
 * Small presentational primitives shared by the Egg Quality workspace.
 *
 * They exist so the instrument surfaces read as one system: a bordered section
 * with a plain heading, an explicit state line, and a monospace provenance
 * stamp. The stamp is the product's identity motif: a formula id and version
 * travel with every number, so provenance is visible rather than decorative.
 */

export function SectionCard({
  id,
  title,
  lead,
  actions,
  children,
}: {
  id: string;
  title: string;
  lead?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0 scroll-mt-24 p-4 sm:p-5" id={id}>
      <section aria-labelledby={`${id}-heading`} className="min-w-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 id={`${id}-heading`} className="text-lg font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            {lead ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{lead}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
        <div className="mt-4 min-w-0">{children}</div>
      </section>
    </Card>
  );
}

/**
 * Observation-type badge. The tone carries the contract (A8): an individual
 * egg is the only type a per-egg formula or statistic may read, an aggregate is
 * a summary that never enters them, and a synthetic fixture is excluded from
 * every evidence view. The tone is functional, not ornamental.
 */
export function ObjectBadge({ type, locale }: { type: ObservationType; locale: Locale }) {
  const label = translate(locale)(
    type === "individual" ? "eqIndividual" : type === "aggregate" ? "eqAggregate" : "eqSynthetic",
  );
  const tone = type === "individual" ? "accent" : type === "aggregate" ? "neutral" : "warn";
  return <Badge tone={tone}>{label}</Badge>;
}

/** Monospace provenance stamp: formula id plus version, the product's identity motif. */
export function Stamp({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1 rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] leading-5 break-all text-muted">
      {children}
    </span>
  );
}

export function MetaRow({ items }: { items: readonly { readonly label: string; readonly value: string }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <div key={`${item.label}:${item.value}`} className="min-w-0">
          <dt className="text-xs uppercase tracking-wide text-muted">{item.label}</dt>
          <dd className="mt-0.5 break-words text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const NOTE_TONES = {
  info: "border-line bg-surface-2 text-muted",
  warn: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200",
  error: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300",
  ok: "border-accent/40 bg-accent/10 text-accent",
} as const;

export function Note({
  tone = "info",
  title,
  className,
  children,
}: {
  tone?: keyof typeof NOTE_TONES;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("rounded-md border px-3 py-2 text-sm leading-relaxed", NOTE_TONES[tone], className)}>
      {title ? <p className="font-medium">{title}</p> : null}
      <div className={title ? "mt-1" : undefined}>{children}</div>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-sm text-muted">{children}</p>;
}

export function LoadingState({ label }: { label: string }) {
  return (
    <p role="status" aria-live="polite" className="rounded-md border border-line bg-surface-2 px-3 py-6 text-center text-sm text-muted">
      {label}
    </p>
  );
}

export function ErrorState({ message, onRetry, retryLabel }: { message: string; onRetry: () => void; retryLabel: string }) {
  return (
    <div role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-4 text-sm text-red-700 dark:text-red-300">
      <p>{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 inline-flex min-h-11 items-center rounded-md border border-red-500/40 px-3 text-sm font-medium hover:bg-red-500/10"
      >
        {retryLabel}
      </button>
    </div>
  );
}

/**
 * Wide tables scroll inside their own region instead of forcing the page to
 * overflow at 320 px. The region is focusable and labelled so a keyboard user
 * can scroll it without a pointer.
 */
export function ScrollArea({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="min-w-0 overflow-x-auto rounded-md border border-line focus-visible:outline-2">
      {children}
    </div>
  );
}

/** Header row shared by the workspace tables: 11px uppercase is the system's label size. */
export function Th({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn("whitespace-nowrap px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted", className)}
    >
      {children}
    </th>
  );
}

export function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn("px-3 py-2 align-top text-sm text-foreground", className)}>{children}</td>;
}

export function SectionLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="inline-flex min-h-11 items-center rounded-md border border-line bg-surface px-3 text-sm text-foreground transition-colors hover:bg-surface-2"
    >
      {label}
    </a>
  );
}
