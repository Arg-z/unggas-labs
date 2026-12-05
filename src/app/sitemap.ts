import type { MetadataRoute } from "next";
import { CALCULATORS, CATEGORIES } from "@/lib/calculations";

const SITE = "https://unggaslabs.tech";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const staticRoutes = [
    "",
    "/calculators",
    "/feed-formulation",
    "/feed-formulation/workspace",
    "/feed-formulation/ingredients",
    "/feed-formulation/nutrient-requirements",
    "/feed-formulation/saved-formulas",
    "/feed-formulation/comparison",
    "/feed-formulation/sensitivity",
    "/feed-formulation/methodology",
    "/feed-formulation/references",
    "/feed-formulation/documentation",
    "/methodology",
    "/references",
    "/about",
    "/documentation",
    "/changelog",
    "/contact",
    "/privacy",
    "/terms",
    "/disclaimer",
  ].map((path) => ({
    url: `${SITE}${path}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: path === "" ? 1 : 0.7,
  }));

  const categoryRoutes = CATEGORIES.map((category) => ({
    url: `${SITE}/calculators/${category.slug}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  const calculatorRoutes = CALCULATORS.map((calculator) => ({
    url: `${SITE}/calculators/${calculator.slug}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  return [...staticRoutes, ...categoryRoutes, ...calculatorRoutes];
}
