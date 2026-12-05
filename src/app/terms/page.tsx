import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Terms of use", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" lead="Free scientific calculators, provided as-is, without warranty of fitness for a particular decision.">
      <section>
        <h2 className="text-base font-semibold text-foreground">Use of the service</h2>
        <p className="mt-2">
          Poultry Calculator is provided free of charge for educational, research and operational use. You may use the
          results in your own work, including commercial work, but you remain responsible for the inputs and for the
          decisions you take from them.
        </p>
      </section>
      <section>
        <h2 className="text-base font-semibold text-foreground">No professional advice</h2>
        <p className="mt-2">
          Outputs are calculations, not veterinary, nutritional or business advice. Consult a qualified professional
          for decisions that affect animal health, welfare or significant financial exposure.
        </p>
      </section>
      <section>
        <h2 className="text-base font-semibold text-foreground">Availability and changes</h2>
        <p className="mt-2">
          Calculators and formulas may change as methodology is reviewed. Each page states its method version.
          Breaking changes are recorded in the changelog.
        </p>
      </section>
      <section>
        <h2 className="text-base font-semibold text-foreground">Liability</h2>
        <p className="mt-2">
          To the extent permitted by law, UnggasLabs is not liable for losses arising from use of the calculators.
          See the scientific disclaimer for method limits.
        </p>
      </section>
    </LegalPage>
  );
}
