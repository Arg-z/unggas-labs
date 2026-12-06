import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { CALCULATORS, CATEGORIES, SEARCH_INDEX, SPECIES, popularCalculators } from "@/lib/calculations";
import { QuickSearch } from "@/components/quick-search";
import { Badge, Card } from "@/components/ui";

export default async function HomePage() {
  const locale = await getLocale();
  const popular = popularCalculators();

  return (
    <div>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{t(locale, "tagline")}</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {t(locale, "product")}
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
            {t(locale, "productTagline")} {CALCULATORS.length} calculators across {CATEGORIES.length} categories,
            each with its formula, assumptions, limitations and references.
          </p>
          <div className="mt-8">
            <QuickSearch entries={SEARCH_INDEX} locale={locale} />
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/calculators"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover"
            >
              Browse calculators <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href="/methodology"
              className="inline-flex h-10 items-center rounded-md border border-line px-4 text-sm font-medium hover:bg-surface-2"
            >
              Read the methodology
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Products</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <Link href="/calculators">
            <Card className="h-full p-5 hover:border-accent/50">
              <p className="text-xs font-semibold uppercase tracking-widest text-accent">Product 001</p>
              <h3 className="mt-2 text-lg font-semibold">Poultry Calculator</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{CALCULATORS.length} scientific calculators for performance, eggs, nutrition, hatchery, housing, water and economics.</p>
            </Card>
          </Link>
          <Link href="/feed-formulation">
            <Card className="h-full p-5 hover:border-accent/50">
              <p className="text-xs font-semibold uppercase tracking-widest text-accent">Product 002</p>
              <h3 className="mt-2 text-lg font-semibold">Feed Formulation Engine</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">Least-cost ration optimization with HiGHS, transparent constraints, independent verification and sensitivity analysis.</p>
            </Card>
          </Link>
          <Link href="/poultry-prediction">
            <Card className="h-full p-5 hover:border-accent/50">
              <p className="text-xs font-semibold uppercase tracking-widest text-accent">Product 003</p>
              <h3 className="mt-2 text-lg font-semibold">Poultry Prediction Engine</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">Local-first dataset foundation for no-code scientific modeling, statistics and supervised regression.</p>
            </Card>
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "categories")}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORIES.map((category) => (
            <Link key={category.id} href={`/calculators/${category.slug}`}>
              <Card className="h-full p-4 transition-colors hover:border-accent/50">
                <h3 className="font-medium text-foreground">{category.name[locale]}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{category.description[locale]}</p>
                <p className="mt-3 text-xs text-accent">
                  {CALCULATORS.filter((calculator) => calculator.category === category.id).length}{" "}
                  {t(locale, "calculatorCount")}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "popular")}</h2>
            <Link href="/calculators" className="text-sm text-accent hover:underline">
              {t(locale, "allCalculators")}
            </Link>
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {popular.map((calculator) => (
              <li key={calculator.id}>
                <Link
                  href={`/calculators/${calculator.slug}`}
                  className="flex items-center justify-between gap-4 rounded-lg border border-line bg-background px-4 py-3 hover:border-accent/50"
                >
                  <span>
                    <span className="block text-sm font-medium text-foreground">{calculator.title[locale]}</span>
                    <span className="block text-xs text-muted">{calculator.summary[locale]}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-14 lg:grid-cols-2">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Built for scientific transparency</h2>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
            <li>Every calculator states its formula, variables, units and method version.</li>
            <li>Assumptions and limitations are listed instead of hidden behind a single number.</li>
            <li>Validation status distinguishes verified definitions from empirical and experimental methods.</li>
            <li>Sources are cited directly; anything unverifiable is marked as such, not invented.</li>
            <li>No performance rating is shown without a benchmark that can be verified.</li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <Badge tone="accent">{t(locale, "verified")}</Badge>
            <Badge tone="warn">{t(locale, "experimental")}</Badge>
            <Link href="/methodology" className="text-sm text-accent hover:underline">
              {t(locale, "navMethodology")}
            </Link>
          </div>
        </div>
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{t(locale, "species")}</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {SPECIES.map((species) => (
              <div key={species.id} className="rounded-lg border border-line bg-surface px-4 py-3">
                <p className="text-sm font-medium">{species.label[locale]}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Calculators are shared, but standards and biological parameters are never assumed to be identical
            between species. Strain-specific references are used only where they apply.
          </p>
        </div>
      </section>
    </div>
  );
}
