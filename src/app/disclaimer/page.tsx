import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Scientific disclaimer", alternates: { canonical: "/disclaimer" } };

export default function DisclaimerPage() {
  return (
    <LegalPage title="Scientific disclaimer" lead="Every calculator documents its method. None replaces a strain guideline, a laboratory analysis or professional judgement.">
      <section>
        <h2 className="text-base font-semibold text-foreground">Results depend on context</h2>
        <p className="mt-2">
          Poultry performance depends on strain, age, sex, climate, housing, feed form, health status and management.
          A number that is correct arithmetic can still be the wrong basis for a decision.
        </p>
      </section>
      <section>
        <h2 className="text-base font-semibold text-foreground">Validation status</h2>
        <p className="mt-2">
          <strong>Verified</strong> means the equation follows a published definition with traceable references.{" "}
          <strong>Experimental</strong> means an industry or empirical convention that is useful for comparison but is
          not presented as validated biology. No calculator is labelled as a universal recommendation.
        </p>
      </section>
      <section>
        <h2 className="text-base font-semibold text-foreground">No invented sources</h2>
        <p className="mt-2">
          References are real publications listed on the references page. If a primary source cannot be verified, the
          method is marked accordingly rather than attributed to an unverifiable paper.
        </p>
      </section>
      <section>
        <h2 className="text-base font-semibold text-foreground">Animal health and welfare</h2>
        <p className="mt-2">
          Calculations do not diagnose disease and do not set welfare limits. Follow the regulation and the
          veterinarian that apply where you operate.
        </p>
      </section>
    </LegalPage>
  );
}
