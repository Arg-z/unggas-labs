import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" lead="Calculations run in your browser. There is no account, no analytics and no farm data upload.">
      <section>
        <h2 className="text-base font-semibold text-foreground">Data you enter</h2>
        <p className="mt-2">
          Calculator inputs are processed locally in your browser. They are never sent to a server by UnggasLabs.
          The only persistence is browser localStorage for favorites and recent calculators, which you can clear at
          any time from the calculator pages or your browser settings.
        </p>
      </section>
      <section>
        <h2 className="text-base font-semibold text-foreground">Cookies</h2>
        <p className="mt-2">
          Two functional cookies are used: <code>ul-theme</code> for light or dark preference and{" "}
          <code>ul-lang</code> for the interface language. No advertising or analytics cookies are set.
        </p>
      </section>
      <section>
        <h2 className="text-base font-semibold text-foreground">Server logs</h2>
        <p className="mt-2">
          The hosting server records standard access logs (IP address, timestamp, requested path) for security and
          operation. They are not linked to calculation inputs, which never reach the server.
        </p>
      </section>
      <section>
        <h2 className="text-base font-semibold text-foreground">Third parties</h2>
        <p className="mt-2">
          No third-party analytics, advertising or AI services are integrated. Fonts and scripts are served from the
          same origin.
        </p>
      </section>
    </LegalPage>
  );
}
