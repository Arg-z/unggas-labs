import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import katex from "katex";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import {
  CALCULATOR_BY_SLUG,
  CALCULATORS,
  CATEGORY_BY_ID,
  CATEGORY_BY_SLUG,
  SPECIES,
  calculatorsInCategory,
  relatedCalculators,
} from "@/lib/calculations";
import { REFERENCE_BY_ID } from "@/data/references";
import { CalculatorForm } from "@/components/calculator-form";
import { Badge, Card, PageHeader } from "@/components/ui";

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const calculator = CALCULATOR_BY_SLUG[slug];
  if (calculator) {
    return {
      title: calculator.title.en,
      description: `${calculator.summary.en} Formula, assumptions, worked example and references.`,
      alternates: { canonical: `/calculators/${slug}` },
      openGraph: { title: `${calculator.title.en} | UnggasLabs`, description: calculator.summary.en },
    };
  }
  const category = CATEGORY_BY_SLUG[slug];
  if (!category) return { title: "Not found" };
  return {
    title: category.name.en,
    description: category.description.en,
    alternates: { canonical: `/calculators/${slug}` },
  };
}

export default async function CalculatorOrCategoryPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const locale = await getLocale();
  const calculator = CALCULATOR_BY_SLUG[slug];

  if (!calculator) {
    const category = CATEGORY_BY_SLUG[slug];
    if (!category) notFound();
    const items = calculatorsInCategory(category.id);
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <PageHeader eyebrow={t(locale, "categories")} title={category.name[locale]} lead={category.description[locale]} />
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/calculators/${item.slug}`}>
                <Card className="h-full p-4 hover:border-accent/50">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-medium">{item.title[locale]}</h2>
                    <Badge>{item.outputs[0]?.unit ?? "—"}</Badge>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.summary[locale]}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const category = CATEGORY_BY_ID[calculator.category];
  const formulaHtml = katex.renderToString(calculator.formulaLatex, {
    displayMode: true,
    throwOnError: false,
    strict: "ignore",
  });
  const related = relatedCalculators(calculator);
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Calculators", item: "https://unggaslabs.tech/calculators" },
      { "@type": "ListItem", position: 2, name: category.name.en, item: `https://unggaslabs.tech/calculators/${category.slug}` },
      { "@type": "ListItem", position: 3, name: calculator.title.en },
    ],
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />

      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link className="hover:text-foreground" href="/calculators">{t(locale, "navCalculators")}</Link></li>
          <li aria-hidden>/</li>
          <li><Link className="hover:text-foreground" href={`/calculators/${category.slug}`}>{category.name[locale]}</Link></li>
        </ol>
      </nav>

      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{calculator.title[locale]}</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">{calculator.summary[locale]}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge tone={calculator.validationStatus === "verified" ? "accent" : "warn"}>
            {t(locale, calculator.validationStatus)}
          </Badge>
          <Badge>{calculator.formulaClass}</Badge>
          <Badge>{category.name[locale]}</Badge>
          <span className="text-xs text-muted">{t(locale, "version")}: {calculator.methodVersion}</span>
        </div>
      </header>

      <div className="mt-8">
        <CalculatorForm id={calculator.slug} locale={locale} />
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section className="space-y-6">
          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "formula")}</h2>
            <div className="mt-2 overflow-x-auto" dangerouslySetInnerHTML={{ __html: formulaHtml }} />
            <p className="mt-2 text-sm leading-relaxed text-muted">{calculator.formulaExplanation}</p>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Scientific description</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{calculator.description}</p>
            <p className="mt-3 text-sm leading-relaxed text-muted">{calculator.purpose}</p>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "interpretation")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{calculator.interpretation}</p>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "example")}</h2>
            <dl className="mt-2 space-y-1.5 text-sm">
              {calculator.inputs.map((input) => (
                <div key={input.id} className="flex justify-between gap-4">
                  <dt className="text-muted">{input.label.en}</dt>
                  <dd className="font-mono">
                    {calculator.example.inputs[input.id] ?? "—"} {input.defaultUnit}
                  </dd>
                </div>
              ))}
            </dl>
            <Link
              href={`/calculators/${calculator.slug}`}
              className="mt-3 inline-block text-xs text-accent hover:underline"
            >
              {t(locale, "exampleValues")}
            </Link>
          </Card>
        </section>

        <section className="space-y-6">
          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "assumptions")}</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
              {calculator.assumptions.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "limitations")}</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
              {calculator.limitations.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "species")}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {SPECIES.filter((species) => calculator.species.includes(species.id)).map((species) => (
                <Badge key={species.id}>{species.label[locale]}</Badge>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "references")}</h2>
            <ol className="mt-2 space-y-2 text-sm leading-relaxed text-muted">
              {calculator.referenceIds.map((id, index) => {
                const reference = REFERENCE_BY_ID[id];
                if (!reference) return null;
                return (
                  <li key={id}>
                    [{index + 1}] {reference.authors} ({reference.year}). {reference.title}. {reference.source}.
                    {reference.url ? (
                      <a className="ml-1 text-accent hover:underline" href={reference.url} rel="noopener noreferrer" target="_blank">
                        Link
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{t(locale, "related")}</h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {related.map((item) => (
                <li key={item.id}>
                  <Link className="text-accent hover:underline" href={`/calculators/${item.slug}`}>
                    {item.title[locale]}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      </div>

      <p className="mt-10 border-t border-line pt-4 text-xs text-muted">
        {CALCULATORS.length} calculators. {t(locale, "scientificNote")}
      </p>
    </div>
  );
}
