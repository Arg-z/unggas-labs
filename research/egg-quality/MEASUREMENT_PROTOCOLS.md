# Product 004 — Measurement Protocols (Egg Quality Laboratory)

**Status:** Checkpoint A foundation — for principal review
**Version:** 1.0.0 (2026-12-06)
**Branch:** `mission-004-egg-quality-laboratory` (HEAD `579d857`)

This document defines how each measurement is taken, the instruments and precision floors the
product assumes, the known protocol variations, and how each variation affects comparability.
The product records a **protocol field per observation** for every measurement with more than one
published variant; two series measured under different protocols are not silently pooled.

Sources are the registry references (`SCIENTIFIC_FORMULA_REGISTRY.md` §3): USDA AMS 56 and the
USDA Egg-Grading Manual (AH 75) for the grading-line conventions; the peer-reviewed methods
sections cited per protocol below.

## E. External measurements

### E1. Egg weight
- **Instrument:** balance. Precision floors observed in sources: ±0.01 g (`samli-2026`;
  `hacisalihoglu-2026`), ±0.1 g (`calil-2026`). Product floor: record the balance's precision;
  0.1 g is acceptable, 0.01 g preferred for component work.
- **Protocol:** weigh the whole egg before breakout; for specific-density work weigh in air and
  (separately) submerged (see D3).
- **Variations & comparability:** negligible for the weight itself, but the *timing* matters —
  weight declines during storage through shell water loss (`bermudez-2026`: weight loss >21% at
  35 °C storage). Record the observation date and storage history.

### E2. Egg length and width
- **Instrument:** caliper (digital Vernier, 0.01 mm). Observed: `wang-2021` (caliper),
  `boenkum-2026` (0.01 mm digital Vernier), `pashaei-2026` (Mitutoyo digital calliper).
- **Protocol:** length = the longest axis of the egg; width = the maximum transverse (equatorial)
  diameter (`zhang-2026` uses "longitudinal diameter and maximum transverse diameter").
- **Variations & comparability:** shape-index instruments exist that report the ratio directly;
  digital image analysis is an alternative (`calil-2026` used it for shape index and found it
  adequate). Differences between manual caliper and instrument/image methods are small but real;
  record the instrument type.

## I. Interior (breakout) measurements

### I1. Albumen height — measurement point convention (authoritative)
From the USDA Egg-Grading Manual (AH 75), the breakout convention the product documents:

- Eggs are broken onto a **flat, level glass surface** (≈30.5 × 45.7 cm or larger) on a stand with
  adjustable legs for levelling, with a mirror below for viewing the underside.
- Egg internal temperature must be **45–60 °F (7.2–15.6 °C)** and uniform across the sample
  (`usda-ams-56`, `usda-ah75`).
- One egg at a time; measure **immediately** after breaking — "a delay of a few minutes can make
  a significant difference in the Haugh unit reading" (`usda-ah75`).
- **Measurement point:** "select a flat area in the surface of the widest expanse of the thick
  albumen"; if the albumen is very high and has no flat surface, choose "a point about halfway
  between the yolk and the edge of the widest expanse of thick albumen"; **avoid** measuring over
  an air bubble or a chalaza. (`usda-ah75`)
- The micrometer must be zeroed against the glass before use and re-checked periodically.
- Do not measure or record HU when the thick albumen or yolk membrane has ruptured
  (`usda-ah75`).

### I2. Albumen height — instruments and variants
- **Instruments:** tripod micrometer (classic; `pashaei-2026` used an FHK tripod micrometer for
  quail), micrometer per `usda-ah75`, dedicated digital albumen-height gauges (`zhang-2026` used
  a digital gauge), automatic Haugh meters that take the egg weight and read HU directly
  (`usda-ah75`), all-in-one digital egg testers (DET 6500; `bermudez-2026`).
- **Averaging variant:** `zhang-2026` measures albumen height at **three locations in the thick
  albumen and averages**; the USDA convention is the single conventional point above. The product
  stores the number of points and the averaging rule used.
- **Comparability effect:** caliper-based height (as in `samli-2026`, which used a digital caliper
  for all dimensions) is not interchangeable with tripod-micrometer or gauge readings at the same
  albumen; series with different instruments/point conventions are compared only with their
  protocol fields displayed. This is the single most protocol-sensitive interior measurement.

### I3. Albumen dimensions (for albumen index)
- **Protocol:** after breakout on the flat surface, measure the outer extent of the thick
  albumen: length (longest) and width (widest perpendicular) with a caliper or rule
  (`samli-2026`).
- **Comparability:** the thick-albumen boundary is judged by eye; boundary judgement and breakout
  gentleness (avoid rupturing the thick albumen — `usda-ah75`) dominate the variation.

### I4. Yolk height and diameter (for yolk index)
- **Protocol:** height at the **highest point of the yolk**; diameter as the widest spread of the
  yolk on the flat surface (`zhang-2026`; `samli-2026`).
- **Variations:** some studies measure height with the same tripod micrometer, others with the
  albumen gauge; vitelline-membrane rupture invalidates the measurement (yolk flattens).

### I5. Component weights (albumen, yolk)
- **Protocol A (direct weighing):** separate the components and weigh each to 0.01 g
  (`samli-2026`).
- **Protocol B (albumen by difference):** weigh egg, yolk and shell; albumen = egg − yolk − shell
  (`hacisalihoglu-2026`). The product labels values from this protocol `by difference` and never
  pools them silently with Protocol A values.
- **Comparability effect:** Protocol B absorbs spillage and membrane ambiguity into "albumen";
  cross-study percentage differences of a point or two can be protocol, not biology.

## S. Shell measurements

### S1. Shell weight — membrane inclusion/exclusion (the decisive protocol choice)
Observed protocols, all legitimate, none interchangeable:

| Variant | What is weighed | Source example |
|---|---|---|
| **With membranes, rinsed and dried** | Shell + shell membranes after contents removal, rinse, overnight dry | `konca-2026` (washed, dried overnight at 70 °C) |
| **Membrane-removed (calcified shell only)** | Membranes manually stripped (e.g. after EDTA rinse), shell dried at 40 °C, weighed separately from the membranes | `wang-2021` (shell membrane weight and calcified shell weight reported separately) |

- **Comparability effect:** membrane mass is a systematic additive difference; shell %, SWUSA and
  albumen-by-difference all shift with the variant. The protocol field is **mandatory**; mixing
  variants inside one series is a data error the product flags.
- Drying temperature/time also changes residual moisture (70 °C overnight vs 40 °C): record the
  drying protocol.

### S2. Shell thickness
- **Instrument:** micrometer with a ball/spherical anvil contacting the curved shell surface
  (digital micrometer, 0.01 mm in `konca-2026`; dedicated shell thickness gauge in `zhang-2026`).
- **Standard locations:** three — **blunt end, equator (middle), sharp end**; avoid the air-cell
  area when sampling the blunt end (`zhang-2026`; `konca-2026` uses sharp/blunt/equatorial regions;
  `pashaei-2026` uses air cell, equator, sharp end). The mean of the three is the reported
  thickness (`konca-2026`, `zhang-2026`).
- **Extended variant:** `wang-2021` divides the longitudinal axis into 5 zones × 6 circumferential
  pieces = 30 measurements, and reports thickness uniformity (1/CV). Optional; recorded as
  `30-point` if used.
- **Membrane inclusion:** thickness measured **with membranes included** is systematically larger
  than calcified-shell-only thickness (`wang-2021` measures calcified shell thickness on
  membrane-stripped pieces). Record `membrane-inclusive` vs `calcified-only`.
- **Comparability effect:** blunt-end thickness differs from equatorial thickness; a "mean
  thickness" without its location list and membrane state is not comparable across studies.

### S3. Breaking strength (destructive)
- **Instruments observed:** universal testing machine (Instron 4301, `konca-2026`, reported in N;
  Instron 3345, `pashaei-2026`), dedicated eggshell strength gauge (Fujihara, `wang-2021`),
  integrated digital egg tester (DET 6500, ±0.2 kgf, `bermudez-2026`).
- **Loading orientation variants (materially different numbers):**
  - vertical, sharp end down, **blunt end bears the load** — chicken and duck (`wang-2021`);
  - horizontal at the **maximum-width annulus** — goose (eggs too tall for the gauge, `wang-2021`);
  - horizontal on the instrument platform, low-speed pressing (DET 6500, `bermudez-2026`);
  - equatorial quasi-static compression between plates (universal tester practice).
- **Units:** N and kgf both occur in the literature; the product records the unit with the value
  and never converts silently (9.80665 N/kgf is documented if the user elects a conversion).
- **Comparability effect:** orientation, contact geometry, and loading speed change the result by
  large factors; instrument, orientation, speed and unit are **all mandatory protocol fields**.

## D. Density and volume

### D1. Direct volume (displacement)
- Measured by water displacement in a graduated vessel or by submersion in a known-volume
  vessel; precision realistically 0.1 cm³. Recorded as the measured value it is (no geometry
  assumed). Compare with the geometric estimate (EQ-F-004): a divergence flags either a
  measurement error or an unusual shape — the product shows both, labelled.

### D2. Saline-flotation specific gravity
- Series of NaCl solutions of stepped density; the solution in which the egg floats (suspends)
  gives the egg's specific gravity (`pashaei-2026` used the saline flotation method for quail;
  `calil-2026` describes the hatchery routine form).
- **Comparability effect (severe):** `calil-2026` measured a systematic Archimedes-vs-saline
  bias (Bland–Altman −5.07 units, r = 0.466) — an egg can fall into adjacent categories under
  the two methods; the saline method is operator-sensitive (densimeter, eye height, transfer
  altering the solutions). The method field is mandatory; methods are never pooled.

### D3. Archimedes underwater weighing (preferred where a balance is available)
- `calil-2026` protocol: weigh the egg in air; suspend it (strings + egg cup, tare removed by
  zeroing with the apparatus submerged) in fresh water at 20 °C; weigh submerged; density =
  (air weight / submerged weight) × water density at the measurement temperature (0.998 factor
  at 20 °C). Classical comparison of the two methods: `thompson-hamilton-1982`
  (bibliographic verification only).

## C. Candling (non-destructive, qualitative + air cell)

- Any candling light that lets the grader make consistent determinations is acceptable
  (`usda-ams-56` §56.200(b)); the egg is twirled before the light. Record: shell cleanliness,
  cracks/checks, air-cell depth (AMS 56: AA air cell ≤ 1/8 in; A ≤ 3/16 in — chicken-only
  reference values), blood/meat spots and their size class, yolk outline definition
  (`usda-ams-56` §56.201–56.203, §56.205–56.212).
- Candling quality factors are **regulatory reference context for chicken** only; the product
  stores candling observations for any species as raw qualitative data without applying grade
  thresholds.

## Protocol recording contract (product level)

1. Every measurement carries the fields: instrument type, precision, protocol variant id,
   unit, operator note (optional), timestamp.
2. Series statistics group by protocol variant where the variant can move the value (albumen
   height point count, shell membrane state, thickness location set, strength orientation,
   density method).
3. Imports must declare their protocol fields or accept the `unspecified` label, which excludes
   the series from cross-protocol comparisons by default.
4. Nothing in this document authorizes discarding a measured value because its protocol is
   unusual — unusual protocols are labelled, not deleted.

**No protocol here is claimed validated for any species' real flocks.** All conventions are as
published in the cited sources; the product's obligation is to compute faithfully and label
honestly, not to certify.
