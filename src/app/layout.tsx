import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "katex/dist/katex.min.css";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

const SITE = "https://unggaslabs.tech";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: "UnggasLabs Poultry Calculator",
    template: "%s | UnggasLabs",
  },
  description:
    "Scientific poultry calculators for growth, egg production, nutrition, hatchery, population, housing, water and economics. Free, transparent, no account required.",
  applicationName: "UnggasLabs Poultry Calculator",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE,
    siteName: "UnggasLabs",
    title: "UnggasLabs Poultry Calculator",
    description: "Scientific calculations for the poultry industry.",
  },
  twitter: {
    card: "summary",
    title: "UnggasLabs Poultry Calculator",
    description: "Scientific calculations for the poultry industry.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7faf8" },
    { media: "(prefers-color-scheme: dark)", color: "#08110f" },
  ],
};

const themeScript = `try{var s=localStorage.getItem('ul-theme');var d=s?s==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark')}catch(e){}`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-foreground"
        >
          Skip to content
        </a>
        <SiteHeader locale={locale} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
            <div>
              <p className="font-semibold text-foreground">{t(locale, "brand")}</p>
              <p className="mt-1 text-sm text-muted">{t(locale, "tagline")}</p>
              <p className="mt-3 text-xs text-muted">{t(locale, "footerNote")}</p>
            </div>
            <nav aria-label="Calculators" className="text-sm">
              <p className="font-medium text-foreground">{t(locale, "navCalculators")}</p>
              <ul className="mt-2 space-y-1.5 text-muted">
                <li><Link className="hover:text-foreground" href="/calculators">Directory</Link></li>
                <li><Link className="hover:text-foreground" href="/feed-formulation">Feed Formulation</Link></li>
                <li><Link className="hover:text-foreground" href="/methodology">Methodology</Link></li>
                <li><Link className="hover:text-foreground" href="/references">References</Link></li>
                <li><Link className="hover:text-foreground" href="/documentation">Documentation</Link></li>
              </ul>
            </nav>
            <nav aria-label="Company" className="text-sm">
              <p className="font-medium text-foreground">{t(locale, "navAbout")}</p>
              <ul className="mt-2 space-y-1.5 text-muted">
                <li><Link className="hover:text-foreground" href="/about">About UnggasLabs</Link></li>
                <li><Link className="hover:text-foreground" href="/contact">Contact</Link></li>
                <li><Link className="hover:text-foreground" href="/changelog">Changelog</Link></li>
                <li><Link className="hover:text-foreground" href="/privacy">Privacy</Link></li>
                <li><Link className="hover:text-foreground" href="/terms">Terms</Link></li>
                <li><Link className="hover:text-foreground" href="/disclaimer">Scientific disclaimer</Link></li>
              </ul>
            </nav>
          </div>
          <div className="border-t border-line px-4 py-4 text-center text-xs text-muted">
            © {new Date().getFullYear()} UnggasLabs. {t(locale, "productTagline")}
          </div>
        </footer>
      </body>
    </html>
  );
}
