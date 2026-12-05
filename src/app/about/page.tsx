import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { CALCULATORS } from "@/lib/calculations";
import { PageHeader, Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "About UnggasLabs",
  description: "UnggasLabs builds scientific software for the poultry industry. Poultry Calculator is the first product.",
  alternates: { canonical: "/about" },
};

export default async function AboutPage() {
  const locale = await getLocale();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <PageHeader
        eyebrow={t(locale, "navAbout")}
        title="Engineering the future of poultry"
        lead="UnggasLabs is a PoultryTech startup building scientific software for calculations, analysis and decision support in poultry production."
      />
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">What Poultry Calculator is</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            A free, local-first calculator platform. {CALCULATORS.length} calculators across eight categories,
            each with its formula, variables, units, worked example, assumptions, limitations and references.
            No account, no farm data uploaded, no AI.
          </p>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">What it is not</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Not a source of universal recommendations. Results depend on strain, age, climate, housing and
            management. Where a method is empirical or an estimate, the calculator says so.
          </p>
        </Card>
      </div>

      <section className="mt-8 text-sm leading-relaxed text-muted">
        <h2 className="text-lg font-semibold text-foreground">Principles</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Scientific accuracy before feature count.</li>
          <li>Transparency: show the formula, the assumptions and the validation status.</li>
          <li>Minimal infrastructure: computation runs in the browser.</li>
          <li>Privacy by default: no tracking, no calculation history on a server.</li>
          <li>Maintainability: registry-driven calculators, pure calculation functions, typed contracts.</li>
        </ul>
      </section>

      <section className="mt-8 text-sm leading-relaxed text-muted">
        <h2 className="text-lg font-semibold text-foreground">Roadmap</h2>
        <p className="mt-2">
          Feed formulation, prediction, egg-quality laboratory, business simulation and research tooling are
          planned products. They are not implemented and are not promised here.
        </p>
        <p className="mt-2">
          <Link className="text-accent hover:underline" href="/documentation">Documentation</Link>{" "}
          · <Link className="text-accent hover:underline" href="/changelog">Changelog</Link>{" "}
          · <Link className="text-accent hover:underline" href="/contact">Contact</Link>
        </p>
      </section>
    </div>
  );
}
