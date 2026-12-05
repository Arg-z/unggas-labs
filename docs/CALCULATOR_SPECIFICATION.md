# Calculator specification

The registry is the specification. This file records the contract every entry must satisfy and
the category inventory. Slugs are stable; renaming one is a breaking change.

## Contract

```ts
interface CalculatorDefinition {
  id: string;                 // stable internal id
  slug: string;               // URL segment, unique
  category: CategoryId;       // one of eight
  title: { en; id };
  summary: { en; id };
  description: string;        // scientific prose, English
  purpose: string;
  inputs: CalculatorInput[];  // units[0] is the default unit
  outputs: CalculatorResultField[];
  formulaLatex: string;
  formulaExplanation: string;
  interpretation: string;
  methodVersion: string;      // semver, default 1.0.0
  validationStatus: "verified" | "experimental" | "unverified";
  formulaClass: "definitional" | "empirical" | "technical-estimate" | "strain-standard";
  species: SpeciesId[];       // default: all five
  assumptions: string[];      // non-empty in practice
  limitations: string[];      // non-empty in practice
  referenceIds: string[];     // must resolve in data/references.ts
  example: { inputs: Record<string, number> };  // in default units
  related?: string[];
  compute: (input: Record<string, number>) => CalculationOutcome;
}
```

## Inventory

| Category | Slug prefix group | Count | Calculators |
|----------|-------------------|-------|-------------|
| Growth & Performance | `growth-performance` | 7 | FCR, ADG, BWG, Performance Index, EPEF, Uniformity, CV |
| Egg Production | `egg-production` | 6 | Hen-day, hen-house, egg mass, layer FCR, average egg weight, abnormal eggs |
| Feed & Nutrition | `feed-nutrition` | 7 | Daily intake, total requirement, protein, ME, calcium, phosphorus, ME:CP |
| Hatchery & Reproduction | `hatchery-reproduction` | 6 | Fertility, hatch of fertile, hatch of set, embryonic mortality, egg eligibility, sex ratio |
| Mortality & Population | `mortality-population` | 4 | Mortality, livability, culling, final population |
| Housing & Environment | `housing-environment` | 5 | Density birds/m², density kg/m², required area, ventilation estimate, litter mass |
| Water Management | `water-management` | 3 | Daily intake, water:feed, total requirement |
| Economics | `economics` | 2 | IOFC, feed cost per kg product |

## Unit model

Mass g, population bird, eggs egg, count pcs, time day, length cm, area m², volume L, energy kcal,
ratio, percent, currency. Conversion happens once, in `evaluate`, using `UNITS[unit].factor`.

## Validation rules

- Empty string is missing, never zero.
- `Number(raw.replace(",", "."))`, then finiteness.
- Negative rejected for all inputs.
- `integer: true` rejects fractions after conversion.
- Optional `min`/`max` bounds.
- Compute-level guards: zero denominator and impossible counts.
- Declared outputs must be finite.

## Status assignments

- `experimental`: Performance Index, EPEF, ventilation estimate, litter estimate.
- `verified`: definitional arithmetic and nutrient-intake identities.
- `unverified`: none.
