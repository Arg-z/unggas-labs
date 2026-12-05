import type { CalculatorDefinition, SpeciesId } from "@/types/calculator";
import { define, divide, input as i, ok, output as o } from "./engine";

const r = String.raw;
const ALL: SpeciesId[] = ["broiler", "layer", "native", "quail", "duck"];

export const growthCalculators: CalculatorDefinition[] = [
  define({
    id: "fcr",
    slug: "feed-conversion-ratio",
    category: "growth-performance",
    title: { en: "Feed Conversion Ratio (FCR)", id: "Rasio Konversi Pakan (FCR)" },
    summary: {
      en: "Feed consumed per unit of live-weight gain.",
      id: "Pakan terpakai per satuan pertambahan bobot hidup.",
    },
    description:
      "FCR compares the mass of feed consumed with the body mass gained by the same birds over the same period.",
    purpose: "Benchmark feed efficiency between flocks, houses or feeding periods.",
    inputs: [
      i("feed", "Total feed consumed", "Total pakan dikonsumsi", ["g", "kg"]),
      i("gain", "Body weight gain", "Pertambahan bobot", ["g", "kg"]),
    ],
    outputs: [o("fcr", "Feed conversion ratio", "Rasio konversi pakan", "g feed / g gain", 3)],
    formulaLatex: r`\mathrm{FCR} = \frac{F}{G}`,
    formulaExplanation:
      "F is total feed mass and G is total body-weight gain over the identical period and birds.",
    interpretation:
      "Lower values mean less feed per kilogram of gain. Only compare values computed over the same age range and with the same feed basis.",
    formulaClass: "definitional",
    assumptions: [
      "Feed and gain refer to the same birds and days.",
      "Feed refusals and spillage are already excluded from F.",
    ],
    limitations: [
      "FCR is not corrected for mortality, so it can improve when birds die.",
      "Comparing FCR across different final weights or strains is invalid.",
    ],
    referenceIds: ["ross-308-2022", "cobb-500-2022", "leeson-summers-2005"],
    example: { inputs: { feed: 12000, gain: 6000 } },
    related: ["epef", "adg", "feed-conversion-ratio-layer"],
    compute: ({ feed, gain }) => divide(feed, gain, "fcr", "gain"),
  }),
  define({
    id: "adg",
    slug: "average-daily-gain",
    category: "growth-performance",
    title: { en: "Average Daily Gain (ADG)", id: "Pertambahan Bobot Harian (ADG)" },
    summary: {
      en: "Mean live-weight gain per bird per day.",
      id: "Rata-rata pertambahan bobot per ekor per hari.",
    },
    description:
      "ADG divides the change in mean body weight between two weighings by the number of days between them.",
    purpose: "Track growth rate and detect deviations from the expected curve.",
    inputs: [
      i("initial", "Initial body weight", "Bobot awal", ["g", "kg"]),
      i("final", "Final body weight", "Bobot akhir", ["g", "kg"]),
      i("days", "Interval length", "Lama interval", ["day", "week"], { integer: false, min: 0 }),
    ],
    outputs: [o("adg", "Average daily gain", "Pertambahan bobot harian", "g/bird/day", 2)],
    formulaLatex: r`\mathrm{ADG} = \frac{W_f - W_i}{d}`,
    formulaExplanation: "Wf and Wi are mean body weights at the end and start, d is days elapsed.",
    interpretation:
      "A higher ADG means faster growth for the same age. Interpret against the strain's own performance objectives, not a universal target.",
    formulaClass: "definitional",
    assumptions: ["Mean weights come from representative samples of the same flock.", "Days are counted consistently."],
    limitations: ["Sample size and weighing time affect the estimate.", "ADG hides variation between individual birds."],
    referenceIds: ["ross-308-2022", "cobb-500-2022"],
    example: { inputs: { initial: 42, final: 2400, days: 35 } },
    related: ["bwg", "fcr", "epef"],
    compute: ({ initial, final, days }) => {
      if (final < initial) return { ok: false, errors: [{ code: "biologically-impossible", message: "Final weight is below initial weight.", inputId: "final" }] };
      return divide(final - initial, days, "adg", "days");
    },
  }),
  define({
    id: "bwg",
    slug: "body-weight-gain",
    category: "growth-performance",
    title: { en: "Body Weight Gain (BWG)", id: "Pertambahan Bobot Tubuh (BWG)" },
    summary: { en: "Absolute weight gained between two weighings.", id: "Selisih bobot mutlak antara dua penimbangan." },
    description: "BWG is the arithmetic difference between final and initial mean body weight.",
    purpose: "Express growth as a mass rather than a rate.",
    inputs: [
      i("initial", "Initial body weight", "Bobot awal", ["g", "kg"]),
      i("final", "Final body weight", "Bobot akhir", ["g", "kg"]),
    ],
    outputs: [o("gain", "Body weight gain", "Pertambahan bobot", "g", 1)],
    formulaLatex: r`\mathrm{BWG} = W_f - W_i`,
    formulaExplanation: "Wf minus Wi, both from the same flock and weighing method.",
    interpretation: "Read together with age and feed intake; gain alone does not indicate efficiency.",
    formulaClass: "definitional",
    assumptions: ["Both weights are measured on comparable samples."],
    limitations: ["Does not account for gut fill or weighing-time differences."],
    referenceIds: ["ross-308-2022"],
    example: { inputs: { initial: 42, final: 2400 } },
    related: ["adg", "fcr"],
    compute: ({ initial, final }) => {
      if (final < initial) return { ok: false, errors: [{ code: "biologically-impossible", message: "Final weight is below initial weight.", inputId: "final" }] };
      return ok({ gain: final - initial });
    },
  }),
  define({
    id: "ip",
    slug: "performance-index",
    category: "growth-performance",
    title: { en: "Performance Index (IP)", id: "Indeks Performa (IP)" },
    summary: {
      en: "Composite index combining livability, weight and feed efficiency.",
      id: "Indeks gabungan livability, bobot, dan efisiensi pakan.",
    },
    description:
      "The Performance Index is an industry composite: livability (%) multiplied by mean body weight (kg), divided by FCR and age, scaled by 100.",
    purpose: "Summarise broiler flock performance in a single comparative number.",
    inputs: [
      i("livability", "Livability", "Livability", ["pct"], { max: 100 }),
      i("weight", "Mean body weight", "Bobot rata-rata", ["g", "kg"]),
      i("fcr", "Feed conversion ratio", "Rasio konversi pakan", ["ratio"]),
      i("age", "Age at weighing", "Umur saat timbang", ["day"], { min: 0 }),
    ],
    outputs: [o("index", "Performance index", "Indeks performa", "index points", 1)],
    formulaLatex: r`\mathrm{IP} = \frac{\text{Livability} \times W_{kg}}{\mathrm{FCR} \times \text{Age}} \times 100`,
    formulaExplanation:
      "Uses body weight in kilograms, FCR as a dimensionless ratio and age in days. Same equation as EPEF.",
    interpretation:
      "Higher is better within one farm's own history. There is no single validated cross-strain threshold, so no qualitative rating is shown.",
    validationStatus: "experimental",
    formulaClass: "empirical",
    assumptions: ["All inputs describe the same flock and the same age.", "Livability is expressed in percent."],
    limitations: [
      "Weights FCR and livability with arbitrary coefficients.",
      "Not a peer-reviewed biological quantity; keep only for internal comparisons.",
    ],
    referenceIds: ["ross-308-2022", "cobb-500-2022"],
    example: { inputs: { livability: 96, weight: 2400, fcr: 1.6, age: 35 } },
    related: ["epef", "fcr"],
    compute: ({ livability, weight, fcr, age }) => {
      if (fcr === 0 || age === 0) return { ok: false, errors: [{ code: "division-by-zero", message: "FCR and age must be greater than zero." }] };
      return ok({ index: (livability * (weight / 1000)) / (fcr * age) * 100 });
    },
  }),
  define({
    id: "epef",
    slug: "european-production-efficiency-factor",
    category: "growth-performance",
    title: { en: "European Production Efficiency Factor (EPEF)", id: "European Production Efficiency Factor (EPEF)" },
    summary: {
      en: "European broiler efficiency index, mathematically identical to IP.",
      id: "Indeks efisiensi broiler Eropa, secara matematis identik dengan IP.",
    },
    description:
      "EPEF uses the same equation as the Performance Index: livability × weight (kg) ÷ (FCR × age) × 100.",
    purpose: "Report broiler performance in the form used by European integrators.",
    inputs: [
      i("livability", "Livability", "Livability", ["pct"], { max: 100 }),
      i("weight", "Mean body weight", "Bobot rata-rata", ["g", "kg"]),
      i("fcr", "Feed conversion ratio", "Rasio konversi pakan", ["ratio"]),
      i("age", "Age at weighing", "Umur saat timbang", ["day"], { min: 0 }),
    ],
    outputs: [o("epef", "EPEF", "EPEF", "index points", 1)],
    formulaLatex: r`\mathrm{EPEF} = \frac{\text{Livability} \times W_{kg}}{\mathrm{FCR} \times \text{Age}} \times 100`,
    formulaExplanation:
      "Identical to IP. The two names are regional conventions over one shared equation, so this build uses one implementation.",
    interpretation:
      "Higher means better aggregate efficiency. Compare only within the same strain, age and management system.",
    validationStatus: "experimental",
    formulaClass: "empirical",
    assumptions: ["Inputs describe one flock at one age."],
    limitations: ["Composite weighting is conventional, not biological.", "Sensitive to small FCR and age errors."],
    referenceIds: ["ross-308-2022", "cobb-500-2022"],
    example: { inputs: { livability: 96, weight: 2400, fcr: 1.6, age: 35 } },
    related: ["ip", "fcr", "livability-rate"],
    compute: ({ livability, weight, fcr, age }) => {
      if (fcr === 0 || age === 0) return { ok: false, errors: [{ code: "division-by-zero", message: "FCR and age must be greater than zero." }] };
      return ok({ epef: (livability * (weight / 1000)) / (fcr * age) * 100 });
    },
  }),
  define({
    id: "uniformity",
    slug: "flock-uniformity",
    category: "growth-performance",
    title: { en: "Flock Uniformity", id: "Keseragaman Flock" },
    summary: {
      en: "Share of birds within a defined weight band.",
      id: "Proporsi ayam dalam rentang bobot tertentu.",
    },
    description:
      "Uniformity is the percentage of weighed birds whose body weight falls inside a chosen band, commonly ±10% of the flock mean.",
    purpose: "Assess how evenly a flock will respond to management and processing.",
    inputs: [
      i("inBand", "Birds inside the band", "Ayam dalam rentang", ["bird"], { integer: true }),
      i("sampled", "Birds weighed", "Ayam ditimbang", ["bird"], { integer: true }),
    ],
    outputs: [o("uniformity", "Flock uniformity", "Keseragaman flock", "%", 1)],
    formulaLatex: r`U = \frac{n_{band}}{n_{total}} \times 100`,
    formulaExplanation: "n_band is the count inside the band, n_total the number weighed.",
    interpretation:
      "Higher percentages mean a more even flock. The band width must be stated, otherwise the number is not comparable.",
    formulaClass: "definitional",
    assumptions: ["The sample is random and representative.", "The weight band is defined before weighing."],
    limitations: ["Sensitive to band width.", "Small samples produce unstable percentages."],
    referenceIds: ["aviagen-broiler-handbook-2018"],
    example: { inputs: { inBand: 900, sampled: 1000 } },
    related: ["coefficient-of-variation", "bwg"],
    compute: ({ inBand, sampled }) => {
      if (inBand > sampled) return { ok: false, errors: [{ code: "biologically-impossible", message: "Birds inside the band cannot exceed birds weighed.", inputId: "inBand" }] };
      return divide(inBand, sampled, "uniformity", "sampled").ok
        ? ok({ uniformity: (inBand / sampled) * 100 })
        : divide(inBand, sampled, "uniformity", "sampled");
    },
  }),
  define({
    id: "cv",
    slug: "coefficient-of-variation",
    category: "growth-performance",
    title: { en: "Coefficient of Variation (CV)", id: "Koefisien Variasi (CV)" },
    summary: { en: "Relative spread of body weight.", id: "Sebaran relatif bobot tubuh." },
    description: "CV expresses the standard deviation as a percentage of the mean body weight.",
    purpose: "Compare variability between flocks with different mean weights.",
    inputs: [
      i("sd", "Standard deviation", "Simpangan baku", ["g", "kg"]),
      i("mean", "Mean body weight", "Bobot rata-rata", ["g", "kg"]),
    ],
    outputs: [o("cv", "Coefficient of variation", "Koefisien variasi", "%", 2)],
    formulaLatex: r`\mathrm{CV} = \frac{s}{\bar{x}} \times 100`,
    formulaExplanation: "s is the sample standard deviation and x̄ the arithmetic mean.",
    interpretation: "Lower CV means a more uniform flock. A CV above roughly 10% is commonly treated as uneven, but the threshold is a management convention, not a law.",
    formulaClass: "definitional",
    assumptions: ["Standard deviation is computed on the same sample as the mean."],
    limitations: ["Assumes an approximately normal weight distribution.", "Not meaningful for very small samples."],
    referenceIds: ["aviagen-broiler-handbook-2018"],
    example: { inputs: { sd: 120, mean: 1500 } },
    related: ["uniformity"],
    compute: ({ sd, mean }) => {
      if (mean === 0) return { ok: false, errors: [{ code: "division-by-zero", message: "Mean must be greater than zero.", inputId: "mean" }] };
      return ok({ cv: (sd / mean) * 100 });
    },
  }),
];

export const GROWTH_SPECIES = ALL;
