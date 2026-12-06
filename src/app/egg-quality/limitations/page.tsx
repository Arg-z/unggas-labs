import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { allFormulaProvenance } from "@/lib/egg-quality/provenance";
import { DEFERRED_FORMULAS } from "@/lib/egg-quality/registry";

export const metadata: Metadata = {
  title: "Egg quality scientific limitations",
  description:
    "Standing limitations of the Egg Quality Laboratory: species scope, missing data, estimate classes and the absence of any grade or threshold.",
};

/**
 * Scientific prose is English only, per docs/I18N.md: the corpus stays
 * reviewable by one author instead of publishing unreviewed translations. The
 * chrome around it (headings, navigation, labels) is bilingual.
 */
const STATEMENTS: readonly { readonly titleKey: Parameters<typeof t>[1]; readonly body: string }[] = [
  {
    titleKey: "eqLimitationsScope",
    body: "USDA Haugh reference bands and consumer weight classes are transcription of AMS 56 for chicken hen eggs only. The gate is hard: an observation of quail, duck, goose or other poultry receives a typed refusal and never a label, and there is no override. A formula the registry marks outside its validated species scope is computed only when the operator elects it, and the value then carries a permanent outside-scope warning.",
  },
  {
    titleKey: "eqNoThreshold",
    body: "No grade, score, rating or benchmark threshold is produced. The registry's empirical equations are approximations of a fitted sample, not laws: the Haugh unit is a 1937-era chicken regression whose constants are not physical constants, and the geometric volume and surface-area equations model the egg as a sphere-equivalent. Every value in those classes is labelled estimate, and display precision is a formatting choice, not an accuracy claim.",
  },
  {
    titleKey: "eqMissingNotZero",
    body: "A blank measurement is missing. It is never read as zero, never imputed, never replaced by a group mean. A derived value whose input is missing is stored as missing with the field named, and each statistic reports the n of the non-missing values it actually used, so n differs between parameters of the same series.",
  },
  {
    titleKey: "eqSyntheticExcluded",
    body: "Synthetic observations exist so the engineering can be exercised without inventing field data. They are labelled at entry, excluded from every evidence view and from per-egg statistics, and no report may present them as measurements of real eggs.",
  },
];

export default async function EggQualityLimitationsPage() {
  const locale = await getLocale();
  const formulas = allFormulaProvenance();
  const referenceCount = new Set(formulas.flatMap((formula) => formula.referenceIds)).size;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow={t(locale, "eqEyebrow")} title={t(locale, "eqLimitationsTitle")} lead={t(locale, "eqLimitationsLead")} />
        <Link
          href="/egg-quality/projects"
          className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-line px-3 text-sm text-foreground transition-colors hover:bg-surface-2"
        >
          {t(locale, "eqOpenProjects")}
        </Link>
      </div>

      <div className="mt-6 space-y-3">
        {STATEMENTS.map((statement) => (
          <Card key={statement.titleKey} className="p-5">
            <h2 className="text-base font-semibold tracking-tight text-foreground">{t(locale, statement.titleKey)}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{statement.body}</p>
          </Card>
        ))}

        <Card className="p-5">
          <h2 className="text-base font-semibold tracking-tight text-foreground">{t(locale, "eqSpeciesHardGate")}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t(locale, "eqInterpretationChickenOnly")}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t(locale, "eqScientificStatement")}</p>
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-semibold tracking-tight text-foreground">{t(locale, "eqRegistryVersion")}</h2>
          <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{t(locale, "eqFormulaId")}</dt>
              <dd className="font-mono text-foreground">{formulas.length}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{t(locale, "references")}</dt>
              <dd className="font-mono text-foreground">{referenceCount}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{t(locale, "eqDeferred")}</dt>
              <dd className="font-mono text-foreground">{DEFERRED_FORMULAS.length}</dd>
            </div>
          </dl>
          <ul className="mt-3 space-y-1 text-xs leading-relaxed text-muted">
            {formulas.map((formula) => (
              <li key={formula.formulaId} className="break-words">
                <span className="font-mono text-foreground">{`${formula.formulaId} v${formula.version}`}</span>
                {` · ${formula.title} · ${formula.estimateLabelled ? "estimate" : formula.status}`}
                {` · ${formula.references.map((citation) => citation.id).join(", ")}`}
              </li>
            ))}
          </ul>
          <ul className="mt-3 space-y-1 text-xs leading-relaxed text-muted">
            {DEFERRED_FORMULAS.map((formula) => (
              <li key={formula.formulaId} className="break-words">
                <span className="font-mono text-foreground">{formula.formulaId}</span>
                {` · ${formula.title} · ${formula.reason}`}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
