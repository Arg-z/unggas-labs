import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { PageHeader, Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact UnggasLabs about Poultry Calculator, methodology corrections or reference suggestions.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const locale = await getLocale();

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <PageHeader
        eyebrow={t(locale, "contactTitle")}
        title="Contact UnggasLabs"
        lead="Questions about a formula, a suspected error, or a reference we should read — corrections take priority over feature requests."
      />
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold text-foreground">Methodology and corrections</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Open an issue on{" "}
            <a
              className="text-accent hover:underline"
              href="https://github.com/Arg-z/unggas-labs/issues"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub Issues
            </a>{" "}
            with the calculator slug, the input values and the output you expected. Public issues keep the
            correction traceable.
          </p>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold text-foreground">General enquiries</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Email{" "}
            <a className="text-accent hover:underline" href="mailto:hello@unggaslabs.tech">
              hello@unggaslabs.tech
            </a>
            . There is no support SLA; this is a free, independently maintained tool.
          </p>
        </Card>
      </div>
      <div className="mt-8 space-y-3 text-sm leading-relaxed text-muted">
        <p>
          Do not send farm-identifying or commercially sensitive data. Calculations are local, but email and GitHub
          are not private channels.
        </p>
        <p>
          For animal-health emergencies, contact a licensed veterinarian. UnggasLabs does not provide diagnosis or
          treatment advice.
        </p>
      </div>
    </div>
  );
}
