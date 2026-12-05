import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { PriceHistory } from "@/features/feed-formulation/price-history";

export const metadata: Metadata = { title: "Ingredient price history", alternates: { canonical: "/feed-formulation/price-history" } };

export default function PriceHistoryPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageHeader eyebrow="Feed Formulation Engine" title="Ingredient price history" lead="User-entered planning prices in IDR per kg. These are not market quotes and do not change historical formulation snapshots." />
      <div className="mt-8"><PriceHistory /></div>
    </div>
  );
}
