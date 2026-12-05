import type { CalculatorDefinition } from "@/types/calculator";
import { define, fail, input as i, ok, output as o } from "./engine";

const r = String.raw;
const pct = (a: number, b: number, _id: string, inputId: string, key: string) =>
  b === 0 ? fail("division-by-zero", "Denominator must be greater than zero.", inputId) : ok({ [key]: (a / b) * 100 });

export const reproductionCalculators: CalculatorDefinition[] = [
  define({
    id: "fertility",
    slug: "egg-fertility",
    category: "hatchery-reproduction",
    title: { en: "Egg Fertility", id: "Fertilitas Telur" },
    summary: { en: "Share of incubated eggs that are fertile.", id: "Proporsi telur tetas yang fertil." },
    description: "Fertility is fertile eggs divided by all eggs incubated, from candling or breakout.",
    purpose: "Separate fertility problems from incubation problems.",
    inputs: [
      i("fertile", "Fertile eggs", "Telur fertil", ["egg"], { integer: true }),
      i("set", "Eggs incubated", "Telur ditetaskan", ["egg"], { integer: true }),
    ],
    outputs: [o("fertility", "Fertility", "Fertilitas", "%", 2)],
    formulaLatex: r`\text{Fertility} = \frac{n_{fertile}}{n_{set}} \times 100`,
    formulaExplanation: "Fertile eggs are those with a visible embryo at candling or breakout.",
    interpretation: "Reads as breeder management quality. Hatchery conditions cannot raise fertility.",
    formulaClass: "definitional",
    assumptions: ["Candling is done at a consistent day and by trained staff."],
    limitations: ["Early embryonic deaths are sometimes misclassified as infertile."],
    referenceIds: ["kingori-2011", "wilson-1991"],
    example: { inputs: { fertile: 900, set: 1000 } },
    compute: ({ fertile, set }) => {
      if (fertile > set) return fail("biologically-impossible", "Fertile eggs cannot exceed eggs incubated.", "fertile");
      return pct(fertile, set, "fertility", "set", "fertility");
    },
  }),
  define({
    id: "hatch-of-fertile",
    slug: "hatchability-of-fertile-eggs",
    category: "hatchery-reproduction",
    title: { en: "Hatchability of Fertile Eggs", id: "Daya Tetas Telur Fertil" },
    summary: { en: "Chicks hatched per fertile egg set.", id: "Anak tetas per telur fertil." },
    description: "Divides saleable chicks by fertile eggs incubated.",
    purpose: "Isolate incubation and embryo quality from fertility.",
    inputs: [
      i("chicks", "Chicks hatched", "Anak tetas", ["bird"], { integer: true }),
      i("fertile", "Fertile eggs", "Telur fertil", ["egg"], { integer: true }),
    ],
    outputs: [o("rate", "Hatch of fertile", "Daya tetas fertil", "%", 2)],
    formulaLatex: r`H_f = \frac{n_{chicks}}{n_{fertile}} \times 100`,
    formulaExplanation: "Chicks counted at pull, fertile eggs from candling or breakout.",
    interpretation: "Below-standard values point to incubation, storage or breeder nutrition issues.",
    formulaClass: "definitional",
    assumptions: ["Candling and hatch counts cover the same set."],
    limitations: ["Cull chicks are excluded, so the value is saleable-chick hatchability."],
    referenceIds: ["kingori-2011"],
    example: { inputs: { chicks: 765, fertile: 900 } },
    compute: ({ chicks, fertile }) => {
      if (chicks > fertile) return fail("biologically-impossible", "Chicks cannot exceed fertile eggs.", "chicks");
      return pct(chicks, fertile, "rate", "fertile", "rate");
    },
  }),
  define({
    id: "hatch-of-set",
    slug: "hatchability-of-total-eggs-set",
    category: "hatchery-reproduction",
    title: { en: "Hatchability of Total Eggs Set", id: "Daya Tetas Total Telur" },
    summary: { en: "Chicks hatched per egg incubated.", id: "Anak tetas per telur yang ditetaskan." },
    description: "Divides saleable chicks by all eggs placed in the incubator.",
    purpose: "Measure overall hatchery yield including infertile eggs.",
    inputs: [
      i("chicks", "Chicks hatched", "Anak tetas", ["bird"], { integer: true }),
      i("set", "Eggs incubated", "Telur ditetaskan", ["egg"], { integer: true }),
    ],
    outputs: [o("rate", "Hatch of set", "Daya tetas total", "%", 2)],
    formulaLatex: r`H_s = \frac{n_{chicks}}{n_{set}} \times 100`,
    formulaExplanation: "Denominator includes infertile eggs, unlike hatch of fertile.",
    interpretation: "Equals fertility × hatch of fertile. Use the pair to locate the loss.",
    formulaClass: "definitional",
    assumptions: ["Single set, single pull."],
    limitations: ["Mixes fertility and incubation losses."],
    referenceIds: ["kingori-2011", "wilson-1991"],
    example: { inputs: { chicks: 765, set: 1000 } },
    compute: ({ chicks, set }) => {
      if (chicks > set) return fail("biologically-impossible", "Chicks cannot exceed eggs incubated.", "chicks");
      return pct(chicks, set, "rate", "set", "rate");
    },
  }),
  define({
    id: "embryonic-mortality",
    slug: "embryonic-mortality",
    category: "hatchery-reproduction",
    title: { en: "Embryonic Mortality", id: "Mortalitas Embrio" },
    summary: { en: "Share of fertile eggs that fail to hatch.", id: "Proporsi telur fertil yang gagal menetas." },
    description: "Embryonic mortality is fertile eggs minus chicks hatched, over fertile eggs.",
    purpose: "Quantify embryo losses separately from infertility.",
    inputs: [
      i("fertile", "Fertile eggs", "Telur fertil", ["egg"], { integer: true }),
      i("chicks", "Chicks hatched", "Anak tetas", ["bird"], { integer: true }),
    ],
    outputs: [o("rate", "Embryonic mortality", "Mortalitas embrio", "%", 2)],
    formulaLatex: r`M_e = \frac{n_{fertile} - n_{chicks}}{n_{fertile}} \times 100`,
    formulaExplanation: "The complement of hatch of fertile.",
    interpretation: "High early mortality suggests storage or breeder issues; late mortality suggests incubation conditions.",
    formulaClass: "definitional",
    assumptions: ["All fertile eggs are accounted for at pull."],
    limitations: ["Without breakout data, timing of death is unknown."],
    referenceIds: ["kingori-2011", "tona-2001"],
    example: { inputs: { fertile: 900, chicks: 765 } },
    compute: ({ fertile, chicks }) => {
      if (chicks > fertile) return fail("biologically-impossible", "Chicks cannot exceed fertile eggs.", "chicks");
      return fertile === 0 ? fail("division-by-zero", "Fertile eggs must be greater than zero.", "fertile") : ok({ rate: ((fertile - chicks) / fertile) * 100 });
    },
  }),
  define({
    id: "hatching-egg-eligibility",
    slug: "hatching-egg-eligibility",
    category: "hatchery-reproduction",
    title: { en: "Hatching Egg Eligibility", id: "Kelayakan Telur Tetas" },
    summary: { en: "Share of collected eggs suitable for incubation.", id: "Proporsi telur yang layak ditetaskan." },
    description: "Divides eggs selected as hatching eggs by all eggs collected.",
    purpose: "Track egg selection losses before incubation.",
    inputs: [
      i("eligible", "Eggs selected", "Telur layak", ["egg"], { integer: true }),
      i("collected", "Eggs collected", "Telur terkumpul", ["egg"], { integer: true }),
    ],
    outputs: [o("rate", "Eligibility", "Kelayakan", "%", 2)],
    formulaLatex: r`E = \frac{n_{eligible}}{n_{collected}} \times 100`,
    formulaExplanation: "Eligible eggs meet size, shape, shell and cleanliness criteria.",
    interpretation: "Low values mean more eggs diverted to table sales; criteria are farm- and market-specific.",
    formulaClass: "definitional",
    assumptions: ["One stable set of selection criteria."],
    limitations: ["No single universal eligibility standard exists."],
    referenceIds: ["north-bell-1990"],
    example: { inputs: { eligible: 950, collected: 1000 } },
    compute: ({ eligible, collected }) => {
      if (eligible > collected) return fail("biologically-impossible", "Selected eggs cannot exceed collected eggs.", "eligible");
      return pct(eligible, collected, "rate", "collected", "rate");
    },
  }),
  define({
    id: "sex-ratio",
    slug: "male-to-female-ratio",
    category: "hatchery-reproduction",
    title: { en: "Male-to-Female Ratio", id: "Rasio Jantan-Betina" },
    summary: { en: "Females per male in a breeder flock.", id: "Jumlah betina per jantan pada flock breeder." },
    description: "Divides the number of females by the number of males, reported as females per male.",
    purpose: "Check breeder mating ratio against the strain guide.",
    inputs: [
      i("females", "Females", "Betina", ["bird"], { integer: true }),
      i("males", "Males", "Jantan", ["bird"], { integer: true }),
    ],
    outputs: [o("ratio", "Females per male", "Betina per jantan", "females/male", 2)],
    formulaLatex: r`R = \frac{N_f}{N_m}`,
    formulaExplanation: "N_f females, N_m males. Report as 1 : R or R : 1 depending on convention.",
    interpretation: "Compare with the breeder guide for the strain and age; too few males reduce fertility.",
    formulaClass: "definitional",
    assumptions: ["Counts exclude non-breeding replacements."],
    limitations: ["Head count does not measure mating activity."],
    referenceIds: ["north-bell-1990"],
    example: { inputs: { females: 100, males: 10 } },
    compute: ({ females, males }) => (males === 0 ? fail("division-by-zero", "Males must be greater than zero.", "males") : ok({ ratio: females / males })),
  }),
];

export const populationCalculators: CalculatorDefinition[] = [
  define({
    id: "mortality-rate",
    slug: "mortality-rate",
    category: "mortality-population",
    title: { en: "Mortality Rate", id: "Angka Mortalitas" },
    summary: { en: "Deaths as a share of starting population.", id: "Kematian terhadap populasi awal." },
    description: "Mortality rate divides deaths in a period by the population at its start.",
    purpose: "Track flock losses over a defined period.",
    inputs: [
      i("dead", "Birds that died", "Ayam mati", ["bird"], { integer: true }),
      i("initial", "Population at start", "Populasi awal", ["bird"], { integer: true }),
    ],
    outputs: [o("rate", "Mortality", "Mortalitas", "%", 2)],
    formulaLatex: r`M = \frac{n_{dead}}{N_0} \times 100`,
    formulaExplanation: "Deaths during the period over population at its start.",
    interpretation: "State the period: daily and cumulative mortality are not interchangeable.",
    formulaClass: "definitional",
    assumptions: ["Population at start is known and stable apart from deaths."],
    limitations: ["Ignores culls and transfers unless accounted separately."],
    referenceIds: ["ross-308-2022", "fao-2013"],
    example: { inputs: { dead: 12, initial: 600 } },
    compute: ({ dead, initial }) => {
      if (dead > initial) return fail("biologically-impossible", "Deaths cannot exceed the starting population.", "dead");
      return pct(dead, initial, "rate", "initial", "rate");
    },
  }),
  define({
    id: "livability-rate",
    slug: "livability-rate",
    category: "mortality-population",
    title: { en: "Livability Rate", id: "Tingkat Livability" },
    summary: { en: "Share of the starting flock still alive.", id: "Proporsi populasi awal yang masih hidup." },
    description: "Livability is the complement of mortality: survivors over starting population.",
    purpose: "Report survival for performance indices.",
    inputs: [
      i("initial", "Population at start", "Populasi awal", ["bird"], { integer: true }),
      i("dead", "Birds that died", "Ayam mati", ["bird"], { integer: true }),
    ],
    outputs: [o("rate", "Livability", "Livability", "%", 2)],
    formulaLatex: r`L = \frac{N_0 - n_{dead}}{N_0} \times 100`,
    formulaExplanation: "Survivors over starting population.",
    interpretation: "Livability plus mortality equals 100% only when culls are excluded from both.",
    formulaClass: "definitional",
    assumptions: ["Same period and population basis as mortality."],
    limitations: ["Does not include culled birds unless they are counted as removals."],
    referenceIds: ["ross-308-2022"],
    example: { inputs: { initial: 600, dead: 12 } },
    compute: ({ initial, dead }) => {
      if (dead > initial) return fail("biologically-impossible", "Deaths cannot exceed the starting population.", "dead");
      return initial === 0 ? fail("division-by-zero", "Population must be greater than zero.", "initial") : ok({ rate: ((initial - dead) / initial) * 100 });
    },
  }),
  define({
    id: "culling-rate",
    slug: "culling-rate",
    category: "mortality-population",
    title: { en: "Culling Rate", id: "Angka Afkir" },
    summary: { en: "Culled birds as a share of the flock.", id: "Ayam afkir terhadap populasi." },
    description: "Culling rate divides birds removed by management decision by the starting population.",
    purpose: "Separate deliberate removals from deaths.",
    inputs: [
      i("culled", "Birds culled", "Ayam afkir", ["bird"], { integer: true }),
      i("initial", "Population at start", "Populasi awal", ["bird"], { integer: true }),
    ],
    outputs: [o("rate", "Culling rate", "Angka afkir", "%", 2)],
    formulaLatex: r`C = \frac{n_{culled}}{N_0} \times 100`,
    formulaExplanation: "Culls are birds removed for health, welfare or productivity reasons.",
    interpretation: "High culling shifts the flock age structure and biases later performance figures.",
    formulaClass: "definitional",
    assumptions: ["Culls are recorded separately from deaths."],
    limitations: ["Criteria for culling differ between farms."],
    referenceIds: ["fao-2013"],
    example: { inputs: { culled: 6, initial: 600 } },
    compute: ({ culled, initial }) => {
      if (culled > initial) return fail("biologically-impossible", "Culls cannot exceed the starting population.", "culled");
      return pct(culled, initial, "rate", "initial", "rate");
    },
  }),
  define({
    id: "final-population",
    slug: "final-population",
    category: "mortality-population",
    title: { en: "Final Population", id: "Populasi Akhir" },
    summary: { en: "Remaining birds after deaths and culls.", id: "Sisa ayam setelah kematian dan afkir." },
    description: "Subtracts deaths and culls from the starting population.",
    purpose: "Reconcile stock records at the end of a period.",
    inputs: [
      i("initial", "Population at start", "Populasi awal", ["bird"], { integer: true }),
      i("dead", "Birds that died", "Ayam mati", ["bird"], { integer: true }),
      i("culled", "Birds culled", "Ayam afkir", ["bird"], { integer: true }),
    ],
    outputs: [o("final", "Final population", "Populasi akhir", "birds", 0)],
    formulaLatex: r`N_1 = N_0 - n_{dead} - n_{culled}`,
    formulaExplanation: "Additions or transfers are not included in this version.",
    interpretation: "A negative result means the records are inconsistent, not that birds were created.",
    formulaClass: "definitional",
    assumptions: ["No birds were added or transferred during the period."],
    limitations: ["Ignoring transfers biases the result in multi-house operations."],
    referenceIds: ["fao-2013"],
    example: { inputs: { initial: 600, dead: 12, culled: 6 } },
    compute: ({ initial, dead, culled }) => {
      const remaining = initial - dead - culled;
      return remaining < 0 ? fail("biologically-impossible", "Removals exceed the starting population.", "initial") : ok({ final: remaining });
    },
  }),
];
